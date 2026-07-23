# Route Optimization Evaluation

Read-only evaluation harness for the clustering + routing pipeline.

It calls `run_kmeans_clustering` and `run_ga_routing` directly, so the reported
numbers come from the same algorithms that serve live optimization runs. Nothing
is persisted: no optimization run, cluster, route, or `pickup_jobs` status change.
A service date can therefore be evaluated repeatedly and with multiple GA seeds.

## Running

Run inside the backend container so the OSRM travel matrix is used. On the host
the code silently falls back to haversine distances, which produces different
numbers.

```bash
# list available service dates
docker exec backend python -m evaluation.run_eval --list-dates

# evaluate one date
docker exec backend python -m evaluation.run_eval --service-date 2026-06-11

# several dates, ten GA seeds each
docker exec backend python -m evaluation.run_eval \
  --service-date 2026-06-11 --service-date 2026-05-18 --seeds 10
```

Confirm `Travel matrix source : osrm_table` in the output. If it reads
`haversine`, OSRM was not reachable and the run should not be reported as
road-distance based.

Results are written to `evaluation/results/evaluation_<timestamp>.csv`.

## Held-Karp Optimal Gap

Use `optimal_gap.py` to answer a narrower diagnostic question: after K-Means has
already assigned jobs into clusters, how far is the selected route from the exact
best possible route inside that cluster?

```bash
# exact gap for one date
docker exec backend python -m evaluation.optimal_gap --service-date 2026-06-11

# cap exact solving to small clusters; larger clusters are reported as skipped
docker exec backend python -m evaluation.optimal_gap \
  --service-date 2026-06-11 --seeds 10 --max-stops 16
```

Held-Karp is exponential, so `--max-stops` is a safety guard. A low selected gap
means per-cluster routing is already close to optimal, and future improvement
should focus on cross-cluster assignment rather than GA tuning. Results are
written to `evaluation/results/optimal_gap_<timestamp>.csv`.

## Metrics

**Clustering feasibility** — assignment coverage, capacity violations, capacity
utilization (avg/min/max), load balance (stdev of bags and jobs per cluster),
average cluster radius.

**Routing performance** — five scenarios over the same jobs:

| Scenario | Meaning |
|---|---|
| `*_no_clustering_*` | jobs split into contiguous blocks, one per vehicle, no geographic grouping; visited in submitted order |
| `*_input_order_*` | K-Means clusters, visited in submitted order |
| `*_plain_ga_*` | K-Means clusters, GA from a random population, no 2-opt — **ablation, not production code** |
| `*_nearest_neighbor_*` | K-Means clusters, nearest neighbour + 2-opt; this is also the GA's starting point |
| `*_selected_*` | what the pipeline actually returns |

Two scenarios need care when quoted:

- `no_clustering` is a deliberately unstructured algorithmic baseline. It is not a
  reconstruction of pre-system practice — no historical manual route records exist.
- `plain_ga` replicates the GA loop from `run_ga_routing` in `harness.py` with the
  same operators and constants, minus the nearest-neighbour seed and the 2-opt
  refinement. It isolates what the hybrid design contributes.

Note that production routing is a **hybrid**: nearest neighbour + 2-opt builds the
seed, GA explores globally, and the better candidate is intensified by Or-opt block
relocation, exact sliding-window permutations (up to six stops), and final 2-opt.
Every local move must lower the same in-memory objective matrix, so this stage adds
no OSRM calls and cannot make the selected matrix cost worse.

`ga_selected_routes` and `nn_fallback_routes` record how often the GA result was
kept versus the nearest-neighbour fallback.

**Stability** — mean, stdev, min and max across seeds, reported per service date.
Pooling dates would measure the spread between workloads rather than the spread
between seeds.

## Scalability experiment

`run_scalability.py` measures how the GA stage's contribution changes as routes
grow beyond today's workload (~10 stops per route). Instances of 10–50 stops are
sampled without replacement from the pool of real, coordinate-valid pickup
nodes, so the spatial distribution is real and every point is inside the OSRM
extract. Each instance is solved by input order, NN, NN + 2-opt, plain GA
(ablation) and the production hybrid over the same travel matrix; sampling is
seeded per (size, replicate) and therefore reproducible.

```bash
docker exec backend python -m evaluation.run_scalability
python evaluation/plot_scalability.py   # writes PNGs next to the CSV
```

Two built-in guards abort the run on inconsistency: the production call must
report the same travel-matrix source as the baselines, and the NN + 2-opt
duration computed by the experiment must equal the `nn_duration_min` reported
by `run_ga_routing`.

When quoting results, note the limits: each instance is a single route (no
clustering stage), and the GA budget (population, generations) stays at the
production constants for every size — the point is to observe the production
configuration under growth, not a retuned one.

## Balance experiment (assignment GA)

`run_balance_eval.py` evaluates the assignment-level GA
(`app/services/optimization/balance_ga.py`) that is allowed to move jobs
between routes — something the per-route GA structurally cannot do — with a
multi-criteria fitness:

```
fitness = estimated_total_duration_min + lambda * pstdev(bags per route)
```

Per service date it reports the production K-Means assignment as `baseline`
and one scenario per lambda in the sweep (default 0, 1, 2, 5, 10). Duration in
every scenario is recomputed by the production `run_ga_routing`, so numbers are
comparable with the main evaluation. Vehicle capacity is a hard constraint
(repair, not penalty); the GA population is seeded with the K-Means assignment
under elitism, so its fitness can never end worse than the assignment it
started from.

```bash
docker exec backend python -m evaluation.run_balance_eval --all-dates
```

The production pipeline applies this stage between clustering and routing via
`refine_clusters_for_balance`, gated by `ASSIGNMENT_GA_ENABLED` (default on).
The operational defaults are a 90% soft capacity target, a 100% hard capacity
limit, a 480-minute route limit, and small-cluster repair for routes containing
one through four pickups. Set the flag off only for a K-Means-only baseline.

## Charts

`route_optimization_evaluation.ipynb` plots the most recent CSV. Regenerate it
after changing the generator:

```bash
python evaluation/generate_notebook.py
```

Run the notebook from `backend/evaluation/` so it finds `results/`. It needs
`pandas` and `matplotlib`.

## Files

| File | Purpose |
|---|---|
| `data_source.py` | read-only fetches; jobs are read regardless of `optimization_status` |
| `harness.py` | runs clustering + routing in memory and computes metrics |
| `run_eval.py` | CLI, aggregation, CSV output |
| `optimal_gap.py` | Held-Karp exact optimality-gap diagnostics for small clusters |
| `generate_notebook.py` | builds the notebook below |
| `route_optimization_evaluation.ipynb` | charts: before/after, per-date spread, feasibility, stability, runtime |
