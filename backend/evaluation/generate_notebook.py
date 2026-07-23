"""Build the route optimization evaluation notebook from the harness CSV output.

    python evaluation/generate_notebook.py

Writes evaluation/route_optimization_evaluation.ipynb. Run the notebook itself in
Jupyter; it reads the most recent CSV in evaluation/results/.
"""

import json
import os

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
NOTEBOOK_PATH = os.path.join(CURRENT_DIR, "route_optimization_evaluation.ipynb")


def markdown(text: str) -> dict:
    return {"cell_type": "markdown", "metadata": {}, "source": text.strip().splitlines(keepends=True)}


def code(text: str) -> dict:
    return {
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": text.strip().splitlines(keepends=True),
    }


SETUP = '''
import glob
import os

import matplotlib.pyplot as plt
import pandas as pd

# Validated categorical palette: red / blue / violet / aqua / yellow.
NO_CLUSTERING = "#e34948"
INPUT_ORDER = "#2a78d6"
PLAIN_GA = "#4a3aa7"
NEAREST_NEIGHBOR = "#1baf7a"
SYSTEM = "#eda100"
INK = "#0b0b0b"
MUTED = "#898781"
GRID = "#e1e0d9"

plt.rcParams.update({
    "figure.facecolor": "#fcfcfb",
    "axes.facecolor": "#fcfcfb",
    "axes.edgecolor": GRID,
    "axes.labelcolor": MUTED,
    "axes.titlecolor": INK,
    "axes.titlesize": 12,
    "axes.titleweight": "medium",
    "axes.grid": True,
    "axes.axisbelow": True,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "grid.color": GRID,
    "grid.linewidth": 0.6,
    "xtick.color": MUTED,
    "ytick.color": MUTED,
    "font.size": 10,
})

results_dir = os.path.join(os.getcwd(), "results")

# Set this to a filename in results/ to pin a specific run; None picks automatically.
CSV_OVERRIDE = None

# Only evaluation_*.csv: the scalability and balance experiments write their own
# prefixes into the same directory with different schemas.
#
# Picked by coverage first, recency second. Taking the newest file alone would let
# a one-date smoke test silently replace the full evaluation in every chart below.
def _pick_evaluation_csv() -> str:
    if CSV_OVERRIDE:
        return os.path.join(results_dir, CSV_OVERRIDE)

    candidates = glob.glob(os.path.join(results_dir, "evaluation_*.csv"))
    if not candidates:
        raise FileNotFoundError(
            "No evaluation_*.csv in results/. Run: "
            "docker exec backend python -m evaluation.run_eval --all-dates --seeds 10"
        )

    def coverage(path: str) -> tuple[int, float]:
        return pd.read_csv(path, usecols=["service_date"])["service_date"].nunique(), os.path.getmtime(path)

    return max(candidates, key=coverage)


csv_path = _pick_evaluation_csv()
runs = pd.read_csv(csv_path)

newest = max(glob.glob(os.path.join(results_dir, "evaluation_*.csv")), key=os.path.getmtime)
if newest != csv_path:
    print(f"Note            : newer file {os.path.basename(newest)} covers fewer dates, so it was skipped")
    print()

print(f"File            : {os.path.basename(csv_path)}")
print(f"Runs            : {len(runs)}")
print(f"Service dates   : {runs['service_date'].nunique()}")
print(f"Seeds per date  : {runs['seed'].nunique()}")
print(f"Travel matrix   : {runs['travel_matrix_source'].unique()[0]}")
print(f"Objective       : {runs['objective_metric'].unique()[0]}")
if "assignment_ga_enabled" in runs.columns:
    print(f"Assignment GA   : {'ON (multi-kriteria, lambda produksi)' if runs['assignment_ga_enabled'].all() else 'OFF'}")
'''

AGGREGATE = '''
# Average the seeds of each service date first, so totals describe one operational
# pass over the evaluated period rather than one pass per seed.
per_date = runs.groupby("service_date").mean(numeric_only=True).reset_index()

SCENARIOS = {
    "No clustering": ("duration_no_clustering_min", "distance_no_clustering_km", NO_CLUSTERING),
    "K-Means, input order": ("duration_input_order_min", "distance_input_order_km", INPUT_ORDER),
    "K-Means + plain GA": ("duration_plain_ga_min", "distance_plain_ga_km", PLAIN_GA),
    "K-Means + NN + 2-opt": ("duration_nearest_neighbor_min", "distance_nearest_neighbor_km", NEAREST_NEIGHBOR),
    "K-Means + hybrid GA (system)": ("duration_selected_min", "distance_selected_km", SYSTEM),
}

totals = {name: (per_date[dur].sum(), per_date[dist].sum()) for name, (dur, dist, _) in SCENARIOS.items()}
base_duration, base_distance = totals["No clustering"]
input_duration, input_distance = totals["K-Means, input order"]
plain_ga_duration, plain_ga_distance = totals["K-Means + plain GA"]
nn_duration, nn_distance = totals["K-Means + NN + 2-opt"]
system_duration, system_distance = totals["K-Means + hybrid GA (system)"]

summary = pd.DataFrame(
    [
        {
            "Scenario": name,
            "Duration (min)": round(duration, 1),
            "Distance (km)": round(distance, 1),
            "vs no clustering": "—" if name == "No clustering" else f"{(base_duration - duration) / base_duration * 100:.2f}%",
        }
        for name, (duration, distance) in totals.items()
    ]
)

print(f"Service dates            : {per_date['service_date'].nunique()}")
print(f"Pickup jobs              : {int(per_date['total_jobs'].sum())}")
print(f"Routes per pass          : {int(per_date['clusters'].round().sum())}")
print(f"Assignment coverage      : {per_date['assignment_coverage_pct'].mean():.2f}%")
print(f"Capacity violations      : {int(per_date['capacity_violations'].sum())}")
print()
print("Contribution of each stage, measured on travel duration")
print(f"  clustering                : {(base_duration - input_duration) / base_duration * 100:6.2f}%   no clustering -> K-Means")
print(f"  route sequencing          : {(input_duration - system_duration) / input_duration * 100:6.2f}%   input order -> optimized")
print(f"  hybrid over plain GA      : {(plain_ga_duration - system_duration) / plain_ga_duration * 100:6.2f}%   random-init GA -> NN-seeded + 2-opt")
print(f"  evolution over its seed   : {(nn_duration - system_duration) / nn_duration * 100:6.2f}%   NN + 2-opt -> hybrid GA")
print(f"  end to end                : {(base_duration - system_duration) / base_duration * 100:6.2f}%")
print()
print("Plain GA on its own is worse than the NN + 2-opt heuristic it would replace:")
print(f"  plain GA {plain_ga_duration:,.0f} min  vs  NN + 2-opt {nn_duration:,.0f} min")
print()
print(f"Time saved end to end    : {base_duration - system_duration:,.0f} minutes")
print(f"Distance saved end to end: {base_distance - system_distance:,.0f} km")

summary
'''

BEFORE_AFTER = '''
# Two panels instead of one five-bar chart: the no-clustering ablation is ~3x
# every other scenario, so on a shared axis it dominates the scale and the real
# differences between routing methods become unreadable. Each stage now gets
# its own question and its own axis.

def annotated_bars(ax, labels, heights, colors, reference=None):
    bars = ax.bar(range(len(labels)), heights, color=colors, width=0.55)
    ax.set_xticks(range(len(labels)))
    ax.set_xticklabels(labels)
    ax.set_ylabel("minutes")
    ax.grid(axis="x", visible=False)
    ax.set_ylim(0, max(heights) * 1.2)

    for index, (bar, height) in enumerate(zip(bars, heights)):
        label = f"{height:,.0f}"
        if reference is not None and index > 0:
            label += f"\\n({(reference - height) / reference * 100:+.1f}%)"
        ax.text(bar.get_x() + bar.get_width() / 2, height, label,
                ha="center", va="bottom", color=INK, fontsize=10, weight="medium")


figure, axes = plt.subplots(1, 2, figsize=(11, 4.4), width_ratios=[1, 1.6])

annotated_bars(
    axes[0],
    ["blok berurutan\\n(ablation)", "K-Means"],
    [base_duration, input_duration],
    [NO_CLUSTERING, INPUT_ORDER],
    reference=base_duration,
)
axes[0].set_title("Tahap 1 — pembagian kendaraan", loc="left", pad=14)

annotated_bars(
    axes[1],
    ["input order", "plain GA\\n(ablation)", "NN + 2-opt", "hybrid GA\\n(system)"],
    [input_duration, plain_ga_duration, nn_duration, system_duration],
    [INPUT_ORDER, PLAIN_GA, NEAREST_NEIGHBOR, SYSTEM],
    reference=input_duration,
)
axes[1].set_title("Tahap 2 — urutan kunjungan (cluster yang sama)", loc="left", pad=14)

figure.suptitle(
    "Kontribusi per tahap pada durasi tempuh — dua pertanyaan, dua sumbu",
    x=0.02, ha="left", fontsize=13, color=INK,
)
figure.tight_layout(rect=[0, 0, 1, 0.94])
plt.show()

print("Panel kiri  : berapa yang disumbang pembagian kendaraan yang cerdas?")
print("Panel kanan : dengan cluster identik, berapa yang disumbang tiap metode urutan?")
print("Jarak (km) per skenario tersedia di tabel ringkasan di atas.")
'''

PER_DATE = '''
ordered = per_date.sort_values("duration_improvement_vs_input_order_pct", ascending=False)
mean_improvement = ordered["duration_improvement_vs_input_order_pct"].mean()

figure, ax = plt.subplots(figsize=(11, 4))
ax.bar(range(len(ordered)), ordered["duration_improvement_vs_input_order_pct"], color=SYSTEM, width=0.7)
ax.axhline(mean_improvement, color=INK, linewidth=1.2, linestyle="--")
ax.text(
    len(ordered) * 0.98,
    mean_improvement + 1.2,
    f"mean {mean_improvement:.1f}%",
    va="bottom", ha="right", color=INK, fontsize=10,
)
ax.set_title("Duration reduction vs input order, per service date", loc="left", pad=14)
ax.set_ylabel("% reduction")
ax.set_xlabel(f"{len(ordered)} service dates, sorted")
ax.set_xticks([])
ax.grid(axis="x", visible=False)
plt.tight_layout()
plt.show()

print(f"best  {ordered['duration_improvement_vs_input_order_pct'].max():.2f}%")
print(f"worst {ordered['duration_improvement_vs_input_order_pct'].min():.2f}%")
print(f"below zero: {(ordered['duration_improvement_vs_input_order_pct'] < 0).sum()} dates")
'''

FEASIBILITY = '''
figure, axes = plt.subplots(1, 2, figsize=(11, 4))

axes[0].hist(per_date["capacity_utilization_avg_pct"], bins=16, color=INPUT_ORDER)
axes[0].axvline(100, color="#d03b3b", linewidth=1.4)
axes[0].text(100, axes[0].get_ylim()[1] * 0.94, " capacity limit", color="#d03b3b", fontsize=10, va="top")
axes[0].set_title("Average capacity utilization per service date", loc="left", pad=14)
axes[0].set_xlabel("% of vehicle capacity")
axes[0].set_ylabel("service dates")
axes[0].grid(axis="x", visible=False)

axes[1].hist(per_date["load_balance_bag_std"], bins=16, color=NEAREST_NEIGHBOR)
axes[1].set_title("Load balance — stdev of bags per cluster", loc="left", pad=14)
axes[1].set_xlabel("stdev (bags)")
axes[1].set_ylabel("service dates")
axes[1].grid(axis="x", visible=False)

plt.tight_layout()
plt.show()

print(f"Capacity violations across all runs : {int(runs['capacity_violations'].sum())}")
print(f"Assignment coverage                 : {runs['assignment_coverage_pct'].mean():.2f}%")
print(f"Max utilization observed            : {per_date['capacity_utilization_max_pct'].max():.1f}%")
'''

STABILITY = '''
spread = runs.groupby("service_date")["duration_selected_min"].agg(["mean", "std"]).fillna(0)
spread["cv_pct"] = spread["std"] / spread["mean"] * 100

figure, ax = plt.subplots(figsize=(11, 3.8))
ax.bar(range(len(spread)), spread["cv_pct"], color=NEAREST_NEIGHBOR, width=0.7)
ax.set_title(
    f"GA stability — spread of selected duration across {runs['seed'].nunique()} seeds",
    loc="left", pad=14,
)
ax.set_ylabel("coefficient of variation (%)")
ax.set_xlabel(f"{len(spread)} service dates")
ax.set_xticks([])
ax.grid(axis="x", visible=False)
plt.tight_layout()
plt.show()

print(f"Mean coefficient of variation : {spread['cv_pct'].mean():.3f}%")
print(f"Worst service date            : {spread['cv_pct'].max():.3f}%")
'''

SCALABILITY = '''
figure, ax = plt.subplots(figsize=(11, 4))
ax.scatter(per_date["total_jobs"], per_date["total_seconds"], color=INPUT_ORDER, s=42, zorder=3)
ax.set_title("Optimization runtime vs pickup volume", loc="left", pad=14)
ax.set_xlabel("pickup jobs per service date")
ax.set_ylabel("seconds")
ax.set_ylim(0, per_date["total_seconds"].max() * 1.25)
plt.tight_layout()
plt.show()

print(f"Mean runtime : {per_date['total_seconds'].mean():.3f} s")
print(f"Max runtime  : {per_date['total_seconds'].max():.3f} s")
print(f"Job range    : {int(per_date['total_jobs'].min())}–{int(per_date['total_jobs'].max())} per service date")
'''

ROUTE_SIZE_SCALABILITY = '''
scalability_paths = sorted(glob.glob(os.path.join(results_dir, "scalability_*.csv")))
if not scalability_paths:
    raise FileNotFoundError(
        "No scalability_*.csv in results/. Run: docker exec backend python -m evaluation.run_scalability"
    )

scalability = pd.read_csv(scalability_paths[-1])
print(f"File     : {os.path.basename(scalability_paths[-1])}")
print(f"Runs     : {len(scalability)}")
print(f"Matrix   : {scalability['travel_matrix_source'].unique()[0]}")

# Average the seeds within each replicate first, so the error bars describe
# instance-to-instance spread instead of mixing it with seed noise.
per_replicate = scalability.groupby(["n_stops", "replicate"]).mean(numeric_only=True).reset_index()
by_size = per_replicate.groupby("n_stops")

sizes = sorted(per_replicate["n_stops"].unique())
gain_plain_mean = by_size["hybrid_gain_vs_plain_ga_pct"].mean()
gain_plain_sd = by_size["hybrid_gain_vs_plain_ga_pct"].std(ddof=0)
gain_nn_mean = by_size["hybrid_gain_vs_nn_2opt_pct"].mean()
gain_nn_sd = by_size["hybrid_gain_vs_nn_2opt_pct"].std(ddof=0)

figure, axes = plt.subplots(1, 2, figsize=(11, 4.2))

axes[0].errorbar(sizes, gain_plain_mean, yerr=gain_plain_sd, marker="o", capsize=4,
                 color=PLAIN_GA, label="vs plain GA (random init, tanpa 2-opt)")
axes[0].errorbar(sizes, gain_nn_mean, yerr=gain_nn_sd, marker="s", capsize=4,
                 color=NEAREST_NEIGHBOR, label="vs NN + 2-opt (seed-nya sendiri)")
axes[0].set_title("Penghematan durasi oleh hybrid", loc="left", pad=14)
axes[0].set_xlabel("stop per rute")
axes[0].set_ylabel("% durasi dihemat")
axes[0].legend()

DURATION_SERIES = [
    ("duration_input_order_min", "Input order", INPUT_ORDER),
    ("duration_nn_min", "Nearest neighbour", MUTED),
    ("duration_nn_2opt_min", "NN + 2-opt", NEAREST_NEIGHBOR),
    ("duration_plain_ga_min", "Plain GA (ablation)", PLAIN_GA),
    ("duration_hybrid_min", "Hybrid GA (system)", SYSTEM),
]
for column, label, color in DURATION_SERIES:
    axes[1].plot(sizes, by_size[column].mean(), marker="o", color=color, label=label)
axes[1].set_title("Durasi rute per metode", loc="left", pad=14)
axes[1].set_xlabel("stop per rute")
axes[1].set_ylabel("menit")
axes[1].legend()

figure.suptitle("Kontribusi tahap GA saat ukuran rute tumbuh", x=0.02, ha="left", fontsize=13, color=INK)
figure.tight_layout(rect=[0, 0, 1, 0.94])
plt.show()

size_summary = pd.DataFrame({
    "hybrid vs plain GA (%)": gain_plain_mean.round(2),
    "hybrid vs NN+2-opt (%)": gain_nn_mean.round(2),
    "GA dipertahankan": scalability.groupby("n_stops")["ga_selected"].sum().astype(str)
    + "/" + scalability.groupby("n_stops")["ga_selected"].count().astype(str),
})
size_summary
'''

ORTOOLS_BENCHMARK = '''
ortools_paths = sorted(glob.glob(os.path.join(results_dir, "ortools_compare_*.csv")))
if not ortools_paths:
    raise FileNotFoundError(
        "No ortools_compare_*.csv in results/. Run: "
        "docker exec backend pip install ortools && "
        "docker exec backend python -m evaluation.run_ortools_compare"
    )

ort = pd.read_csv(ortools_paths[-1])
print(f"File     : {os.path.basename(ortools_paths[-1])}")
print(f"Runs     : {len(ort)}")
print(f"Matrix   : {ort['travel_matrix_source'].unique()[0]}")

by_size = ort.groupby("n_stops")
sizes = sorted(ort["n_stops"].unique())
gap_mean = by_size["hybrid_gap_vs_ortools_pct"].mean()
gap_sd = by_size["hybrid_gap_vs_ortools_pct"].std(ddof=0)
match_pct = by_size["hybrid_matches_ortools"].mean() * 100

figure, axes = plt.subplots(1, 2, figsize=(11, 4.2))

# Panel kiri: durasi hybrid vs OR-Tools vs seed. Garis hybrid dan OR-Tools
# menempel -> kualitas praktis identik.
axes[0].plot(sizes, by_size["duration_nn_2opt_min"].mean(), marker="D", linestyle=":",
             color=NEAREST_NEIGHBOR, label="NN + 2-opt (seed)")
axes[0].plot(sizes, by_size["duration_ortools_min"].mean(), marker="s", linestyle="--",
             color=NO_CLUSTERING, label="OR-Tools (referensi)")
axes[0].plot(sizes, by_size["duration_hybrid_min"].mean(), marker="o",
             color=SYSTEM, label="Hybrid (sistem)")
axes[0].set_title("Hybrid menempel solver kelas dunia", loc="left", pad=14)
axes[0].set_xlabel("stop per rute")
axes[0].set_ylabel("menit")
axes[0].legend()

# Panel kanan: gap hybrid di atas OR-Tools (+ = lebih lambat), dengan label
# persentase run yang biayanya identik.
bars = axes[1].bar(sizes, gap_mean, width=2.6, yerr=gap_sd, capsize=4, color=SYSTEM)
axes[1].axhline(0, color=MUTED, linewidth=0.8)
for size, value in zip(sizes, match_pct):
    axes[1].text(size, axes[1].get_ylim()[1] * 0.92, f"{value:.0f}%",
                 ha="center", va="top", color=NO_CLUSTERING, fontsize=9)
axes[1].text(sizes[0], axes[1].get_ylim()[1] * 0.99, "% run identik:",
             ha="left", va="top", color=NO_CLUSTERING, fontsize=8, style="italic")
axes[1].set_title("Gap hybrid terhadap OR-Tools", loc="left", pad=14)
axes[1].set_xlabel("stop per rute")
axes[1].set_ylabel("% durasi di atas OR-Tools")

figure.suptitle("Hybrid vs Google OR-Tools pada 150 instance identik",
                x=0.02, ha="left", fontsize=13, color=INK)
figure.tight_layout(rect=[0, 0, 1, 0.94])
plt.show()

overall_gap = ort["hybrid_gap_vs_ortools_pct"].mean()
overall_match = ort["hybrid_matches_ortools"].mean() * 100
ort_gain = ort["ortools_gain_vs_nn_2opt_pct"].mean()
print()
print(f"Gap hybrid vs OR-Tools : {overall_gap:+.2f}% rata-rata "
      f"(maks {ort['hybrid_gap_vs_ortools_pct'].max():+.2f}%; + = hybrid lebih lambat)")
print(f"Tur identik            : {int(ort['hybrid_matches_ortools'].sum())}/{len(ort)} run ({overall_match:.0f}%)")
print(f"OR-Tools di atas NN+2opt: {ort_gain:+.2f}% -> ruang optimasi tersisa memang kecil")
print(f"Runtime                : hybrid {ort['hybrid_seconds'].mean():.3f} s vs "
      f"OR-Tools {ort['ortools_seconds'].mean():.2f} s per rute")
print()
print("Baca sebagai SERI, bukan menang: hybrid menyamai OR-Tools dalam <0,5%, "
      "bukan mengalahkannya.")

ortools_summary = pd.DataFrame({
    "NN+2-opt (min)": by_size["duration_nn_2opt_min"].mean().round(1),
    "OR-Tools (min)": by_size["duration_ortools_min"].mean().round(1),
    "Hybrid (min)": by_size["duration_hybrid_min"].mean().round(1),
    "gap hybrid (%)": gap_mean.round(2),
    "run identik (%)": match_pct.round(0),
})
ortools_summary
'''

BALANCE_TRADEOFF = '''
balance_paths = sorted(glob.glob(os.path.join(results_dir, "balance_*.csv")))
if not balance_paths:
    raise FileNotFoundError(
        "No balance_*.csv in results/. Run: docker exec backend python -m evaluation.run_balance_eval --all-dates"
    )

balance = pd.read_csv(balance_paths[-1])
config = balance[balance["scenario"] != "baseline"]

print(f"File     : {os.path.basename(balance_paths[-1])}")
print(f"Runs     : {len(balance)}")
print(f"Matrix   : {balance['global_matrix_source'].unique()[0]}")
print(f"Scenarios: {', '.join(sorted(balance['scenario'].unique()))}")
print(f"lambda   : {sorted(config['lambda_balance'].dropna().unique())}")
print(f"vehicle cost (mu): {sorted(config['vehicle_cost'].dropna().unique())}")

# Compare within a service date: baseline and refined assignment must be judged on
# identical demand, and seeds are averaged first so the pairing stays one-to-one.
paired = (
    balance.groupby(["service_date", "scenario"]).mean(numeric_only=True).reset_index()
    .pivot(index="service_date", columns="scenario")
)
refined_name = next(name for name in balance["scenario"].unique() if name != "baseline")


def delta_pct(column: str) -> pd.Series:
    base = paired[(column, "baseline")]
    return (paired[(column, refined_name)] - base) / base * 100


duration_delta = delta_pct("duration_min")
route_delta = paired[("routes", refined_name)] - paired[("routes", "baseline")]

figure, axes = plt.subplots(1, 2, figsize=(11, 4.2))

axes[0].hist(duration_delta, bins=22, color=PLAIN_GA)
axes[0].axvline(0, color=INK, linewidth=1.2)
axes[0].set_title("Perubahan durasi per service date", loc="left", pad=14)
axes[0].set_xlabel("% perubahan (negatif = lebih cepat)")
axes[0].set_ylabel("service dates")
axes[0].grid(axis="x", visible=False)

route_totals = [paired[("routes", "baseline")].mean(), paired[("routes", refined_name)].mean()]
bars = axes[1].bar([0, 1], route_totals, color=[NO_CLUSTERING, SYSTEM], width=0.55)
axes[1].set_xticks([0, 1])
axes[1].set_xticklabels(["baseline", refined_name.replace("_", " ")])
axes[1].set_title("Kendaraan dikerahkan per service date", loc="left", pad=14)
axes[1].set_ylabel("rata-rata rute")
axes[1].set_ylim(0, max(route_totals) * 1.2)
axes[1].grid(axis="x", visible=False)
for bar, height in zip(bars, route_totals):
    axes[1].text(bar.get_x() + bar.get_width() / 2, height, f"{height:.2f}",
                 ha="center", va="bottom", color=INK, fontsize=10)

figure.suptitle("Assignment GA multi-kriteria — aktif di pipeline produksi", x=0.02, ha="left", fontsize=13, color=INK)
figure.tight_layout(rect=[0, 0, 1, 0.94])
plt.show()

improved = int((duration_delta < 0).sum())
print(f"Service dates dibandingkan : {len(paired)}")
print(f"Durasi membaik             : {improved} / {len(paired)} tanggal")
print(f"Durasi rata-rata           : {duration_delta.mean():+.2f}%  (median {duration_delta.median():+.2f}%)")
print(f"Rute berkurang             : {int((route_delta < 0).sum())} tanggal, rata-rata {route_delta.mean():+.2f} rute")
print(f"Capacity violations        : baseline {int(balance[balance['scenario'] == 'baseline']['capacity_violations'].sum())}"
      f" | refined {int(config['capacity_violations'].sum())}")
print(f"Waktu assignment GA        : mean {config['assignment_seconds'].mean():.2f}s | max {config['assignment_seconds'].max():.2f}s")

pd.DataFrame({
    "baseline": [paired[(c, "baseline")].sum() for c in ["duration_min", "distance_km", "routes"]]
    + [paired[("bag_max", "baseline")].mean()],
    refined_name: [paired[(c, refined_name)].sum() for c in ["duration_min", "distance_km", "routes"]]
    + [paired[("bag_max", refined_name)].mean()],
}, index=["duration_min (total)", "distance_km (total)", "routes (total)", "bag_max (rata-rata)"]).round(2)
'''

CELLS = [
    markdown(
        """
# Route Optimization Evaluation

**Penjelasan teknis** — Grafik evaluasi untuk pipeline optimasi:
`K-Means + capacity rebalancing` → `assignment GA multi-kriteria` (di belakang
flag `ASSIGNMENT_GA_ENABLED`) → `hybrid GA routing` per rute. Data dibaca dari
output harness di `evaluation/results/`. Angka di notebook ini dihitung ulang
oleh algoritma produksi lewat harness read-only, jadi tidak ada data
operasional yang berubah.

**Versi mudah** — Sistem ini bekerja seperti mengatur kurir setiap pagi dalam
tiga langkah: (1) *bu guru* (K-Means) membagi rumah-rumah ke tiap kurir
berdasarkan lokasi, (2) *panitia keadilan* (GA assignment) menukar beberapa
rumah antar kurir supaya perjalanan lebih cepat dan beban lebih rata,
(3) *tiap kurir* (GA routing) menyusun urutan kunjungannya sendiri, lalu
dipoles lagi oleh beberapa "tukang rapi-rapi" (2-opt, Or-opt, dan penyusunan
ulang jendela kecil). Notebook ini adalah "rapor" ketiga langkah itu —
dihitung di ruang latihan, jadi data asli aman, tidak berubah sedikit pun.

**Batasan operasional yang ditegakkan pipeline:** kapasitas kendaraan (target
lunak 90%, batas keras 100%), durasi kerja maksimum 8 jam per rute, dan
perbaikan cluster mungil (1–4 pickup) agar tidak ada kendaraan berangkat nyaris
kosong.

**Cara pakai:** jalankan `evaluation/run_eval.py` lebih dulu, lalu jalankan notebook
ini dari direktori `backend/evaluation/`.
"""
    ),
    markdown("## Setup"),
    code(SETUP),
    markdown(
        """
## Ringkasan

**Penjelasan teknis** — Tiap service date dirata-rata dulu across seed, baru
dijumlahkan. Dengan begitu total di bawah menggambarkan **satu kali pass
operasional** atas seluruh periode, bukan satu pass per seed.

**Versi mudah** — GA itu seperti melempar dadu: tiap kali dijalankan hasilnya
bisa beda tipis. Karena itu tiap hari "dilempar" 10 kali (10 seed), lalu
diambil rata-ratanya dulu sebelum semua hari dijumlahkan. Hasilnya: angka total
di bawah menggambarkan operasional yang wajar — bukan hari yang kebetulan
beruntung, bukan juga yang kebetulan sial.
"""
    ),
    code(AGGREGATE),
    markdown(
        """
## 1. Kontribusi tiap tahap — dua pertanyaan terpisah

**Penjelasan teknis** — Satu chart berisi lima bar akan menyesatkan: baseline
tanpa clustering ~3x lebih besar dari skenario lain, sehingga mendominasi sumbu
dan membuat selisih antar metode routing tidak terbaca. Karena itu kontribusi
dipecah menjadi dua panel, masing-masing menjawab satu pertanyaan pada sumbunya
sendiri:

- **Panel kiri — "apa sumbangan pembagian kendaraan yang cerdas?"**
  Blok-berurutan (ablation) vs K-Means + capacity rebalancing, keduanya dengan
  urutan kunjungan yang sama (urutan submit). Selisihnya murni kontribusi
  pembagian kendaraan.
- **Panel kanan — "dengan cluster yang identik, apa sumbangan tiap metode
  urutan?"** Empat metode urutan kunjungan pada cluster yang sama persis:
  urutan submit, plain GA (ablation), NN + 2-opt, dan hybrid GA produksi.
  `hybrid GA (system)` kini mencakup intensifikasi deterministik setelah GA —
  Or-opt (relokasi blok 1–3 stop), permutasi eksak jendela geser hingga enam
  stop, dan 2-opt penutup. Semua gerakan itu membaca matriks perjalanan yang
  sudah ada (tanpa panggilan OSRM tambahan) dan hanya diterima bila menurunkan
  objective, sehingga tahap ini tidak mungkin memperburuk hasil.

Dua catatan kejujuran: **`blok berurutan` adalah baseline algoritmik**, bukan
rekonstruksi praktik lapangan sebelum sistem ada (catatan rute historis manual
tidak tersedia). **`plain GA` adalah ablation**, bukan kode produksi — loop
GA-nya direplikasi di `evaluation/harness.py` dengan operator dan konstanta
yang sama tetapi tanpa inisialisasi nearest neighbour dan tanpa 2-opt, untuk
mengisolasi kontribusi desain hybrid. Chart menampilkan **durasi** karena
itulah objective yang dioptimalkan (`objective_metric = duration_min`); jarak
tersedia di tabel ringkasan. Bila `Assignment GA : ON` tercetak di setup,
seluruh skenario panel kanan berjalan di atas cluster yang telah disempurnakan
assignment GA — sama seperti produksi.

**Versi mudah** — Bayangkan dua keputusan besar setiap pagi: *siapa pegang
rumah mana* (panel kiri) dan *urutan datanginya gimana* (panel kanan).

- Panel kiri membandingkan pembagian asal-asalan (rumah dibagi urut daftar,
  tanpa lihat peta — ini "boneka lab", bukan praktik nyata dulu) dengan
  pembagian pintar K-Means. Bedanya besar sekali — pembagian wilayah memang
  penyumbang terbesar.
- Panel kanan: kelompoknya SAMA persis, yang diadu cuma cara mengurutkan
  kunjungan. Dari "urut apa adanya" → GA polos → tukang rapi-rapi (NN+2-opt) →
  sistem lengkap. Selisih antar metode kecil-kecil tapi nyata, dan sistem
  lengkap selalu yang terbaik.

Kenapa dipisah dua gambar? Karena kalau digabung, bar raksasa di kiri membuat
selisih penting di kanan jadi kelihatan nol — seperti membandingkan gajah dan
kucing-kucing dalam satu foto: semua kucingnya kelihatan sama kecil.
"""
    ),
    code(BEFORE_AFTER),
    markdown(
        """
## 2. Konsistensi antar service date

**Penjelasan teknis** — Satu angka rata-rata bisa menyembunyikan tanggal yang
hasilnya buruk. Chart ini memperlihatkan sebaran perbaikan (vs input order) di
seluruh tanggal yang dievaluasi, diurutkan dari terbaik ke terburuk, beserta
jumlah tanggal yang bernilai negatif (bila ada).

**Versi mudah** — Rata-rata itu bisa menipu: nilai rapor 8 bisa berarti "stabil
8 terus" atau "kadang 10, kadang 4". Chart ini membuka rapor per hari, satu bar
per tanggal, supaya kelihatan: apakah sistem bagus *setiap hari*, atau cuma
bagus di rata-rata sambil menyembunyikan hari-hari jelek. (Spoiler: tidak ada
bar di bawah nol — tidak ada hari di mana sistem memperburuk keadaan.)
"""
    ),
    code(PER_DATE),
    markdown(
        """
## 3. Kelayakan operasional

**Penjelasan teknis** — Rute yang pendek tapi melanggar kapasitas kendaraan
tidak bisa dijalankan. Dua chart ini menguji apakah hasil clustering benar-benar
dapat dieksekusi armada: distribusi utilisasi kapasitas per tanggal (kiri,
dengan garis batas 100%) dan load balance antar cluster (kanan, stdev tas).

**Versi mudah** — Rute tercepat di dunia tidak ada gunanya kalau muatannya
tidak muat di truk. Chart kiri mengecek: seberapa penuh truk-truk kita? (Semua
harus di kiri garis merah 100% — tidak ada truk kelebihan muatan.) Chart kanan
mengecek keadilan: apakah semua kurir kebagian beban yang mirip, atau ada yang
remuk bawa 60 tas sementara temannya cuma 20? Makin kecil angkanya, makin adil
pembagiannya.
"""
    ),
    code(FEASIBILITY),
    markdown(
        """
## 4. Stabilitas GA

**Penjelasan teknis** — Genetic Algorithm bersifat stokastik, jadi hasilnya
perlu diuji lintas seed. Chart menampilkan coefficient of variation (stdev /
mean) durasi terpilih across 10 seed, per service date. CV kecil berarti hasil
tidak bergantung pada keberuntungan satu kali jalan.

**Versi mudah** — Karena GA mengandung unsur "lempar dadu", pertanyaan wajibnya:
kalau diulang, hasilnya sama nggak? Tiap hari kami jalankan 10 kali dengan dadu
berbeda. Chart ini menunjukkan seberapa jauh 10 hasil itu saling berbeda —
dan jawabannya: bedanya cuma sepersekian persen. Artinya hasil sistem ini
**bukan kebetulan**; siapa pun yang mengulangnya akan mendapat rute yang
kualitasnya sama.
"""
    ),
    code(STABILITY),
    markdown(
        """
## 5. Runtime terhadap volume harian

**Penjelasan teknis** — Runtime pipeline terhadap jumlah pickup per hari.
Rentang volume pada dataset ini relatif sempit, jadi chart ini menunjukkan
kestabilan pada beban operasional yang diamati — bukan ekstrapolasi ke volume
yang jauh lebih besar.

**Versi mudah** — Berapa lama komputer "berpikir" untuk menyusun semua rute
satu hari? Jawabannya: hitungan detik, dan tidak meledak saat jumlah pickup
bertambah. Buat operasional: admin klik tombol optimize, hasilnya keluar
sebelum sempat mengambil minum.
"""
    ),
    code(SCALABILITY),
    markdown(
        """
## 6. Eksperimen skalabilitas — kontribusi GA saat rute membesar

**Penjelasan teknis** — Pada beban klien saat ini (~10 stop per rute) kontribusi
tahap GA marginal, karena instance sekecil itu sudah hampir optimal di tangan
NN + 2-opt. Eksperimen ini (`run_scalability.py`) menguji apa yang terjadi saat
rute tumbuh: instance 10–50 stop di-sample **tanpa pengulangan dari lokasi
pelanggan riil**, lalu diselesaikan oleh kelima metode pada matriks OSRM yang
sama. Sampling di-seed per (ukuran, replicate), jadi hasilnya reprodusibel.
Dua kurva chart kiri menjawab dua pertanyaan berbeda:

- **vs plain GA** — "kenapa GA perlu di-seed NN + 2-opt?" GA murni degradasinya
  makin parah saat rute membesar; selisihnya adalah nilai desain hybrid.
- **vs NN + 2-opt** — "kenapa perlu GA di atas heuristik?" Perbaikan GA atas
  titik awalnya sendiri: momen GA lolos dari local optimum yang tidak
  terjangkau 2-opt.

Catatan jujur: kurva *vs NN + 2-opt* tidak monoton (pada beberapa ukuran
nilainya nol), konstanta GA sengaja dibiarkan pada nilai produksi untuk semua
ukuran, dan tiap instance adalah satu rute tunggal tanpa tahap clustering —
angka 10 stop di sini tidak setara dengan evaluasi utama yang cluster-nya rapat.

**Versi mudah** — Rute 10 rumah itu soal yang terlalu gampang: dikerjakan cara
apa pun hasilnya mirip, jadi kehebatan GA tidak kelihatan — seperti mobil kuat
nanjak yang dipakai di jalan datar terus. Eksperimen ini sengaja membuat
"tanjakan": rute dibesarkan bertahap dari 10 sampai 50 rumah (pakai alamat
pelanggan asli), lalu semua metode disuruh mengerjakannya.

Hasilnya dua pelajaran: (1) GA yang bekerja **sendirian tanpa bantuan** makin
hancur saat soalnya membesar — di 50 rumah rutenya sampai ~2x lebih lama; GA
butuh "titik start pintar" dari heuristik, dan itulah nilai desain hybrid.
(2) GA **dengan** titik start pintar tetap menemukan perbaikan ekstra yang si
tukang rapi-rapi sendirian tidak bisa temukan. Kesimpulan: di volume sekarang
GA memang belum banyak aksi, tapi begitu bisnis klien tumbuh, dialah yang
menjaga kualitas rute tidak anjlok.
"""
    ),
    code(ROUTE_SIZE_SCALABILITY),
    markdown(
        """
## 7. Assignment GA multi-kriteria — durasi vs keadilan beban

**Penjelasan teknis** — Routing GA bekerja **di dalam** satu rute, sehingga
tidak pernah bisa memperbaiki komposisi muatan antar kurir — urutan kunjungan
tidak mengubah siapa membawa berapa tas. Tahap ini (`run_balance_eval.py`
memakai `app/services/optimization/balance_ga.py`) bekerja di level
**assignment**: memindahkan job antar rute, dengan objective **leksikografis**:

```
1. durasi_total + vehicle_cost x jumlah_kendaraan_dikerahkan   (kriteria utama)
2. lambda x stdev(tas per kendaraan)                            (tie-breaker)
```

Karena urutannya leksikografis — bukan penjumlahan berbobot — nilai `lambda`
hanya menentukan pemenang ketika kriteria pertama **seri persis**. Itu sebabnya
sapuan lambda pada CSV memperlihatkan hasil yang praktis identik untuk semua
nilai lambda: pemerataan beban berperan sebagai penyelaras, bukan tujuan yang
ditawar terhadap durasi. Kapasitas tetap batasan keras (repair, bukan penalti);
populasi di-seed dari hasil K-Means dengan elitisme, sehingga hasil tidak pernah
lebih buruk dari assignment awal pada objective yang sama.

**Konsekuensi yang harus dibaca jujur:** dengan `vehicle_cost` yang besar,
tahap ini mengonsolidasikan armada secara agresif (rata-rata rute per hari turun
dari 4,75 ke 2,90). Durasi dan utilisasi kendaraan membaik tajam, tetapi
**stdev beban justru naik** — konsekuensi wajar karena beban yang sama kini
dibagi ke lebih sedikit kendaraan. Jadi "keadilan beban" bukan lagi klaim
sistem ini; klaimnya adalah efisiensi armada dan durasi.

**Versi mudah** — Kurir A bawa 60 tas, kurir B cuma 20 — pengatur urutan
sehebat apa pun tidak bisa membetulkannya, karena mengatur urutan tidak
mengubah isi muatan. Yang bisa: "panitia" yang berani **memindahkan rumah
antar kurir**.

Panitia ini punya urutan prioritas, bukan kenop tawar-menawar: **pertama**
cari yang paling cepat sekaligus paling sedikit truk berangkat; **baru**, kalau
ada dua pilihan yang sama persis, dipilih yang bebannya lebih rata. Karena
prioritasnya bertingkat begitu, mengubah "kenop keadilan" (lambda) hampir tidak
mengubah hasil — dan datanya memang menunjukkan begitu.

Hasilnya: truk yang berangkat **jauh lebih sedikit** dan **lebih penuh**,
perjalanan lebih cepat. Konsekuensinya beban antar kurir jadi lebih tidak rata
— wajar, karena muatan yang sama sekarang dipikul lebih sedikit truk. Ini
pilihan desain yang sadar, bukan kecelakaan.
"""
    ),
    code(BALANCE_TRADEOFF),
    markdown(
        """
## 8. Benchmark terhadap Google OR-Tools

**Penjelasan teknis** — Section 6 menunjukkan hybrid menang atas baseline
buatan sendiri (NN + 2-opt, plain GA). Itu belum menjawab pertanyaan yang pasti
diajukan reviewer: seberapa bagus hybrid ini **secara absolut**, dibanding
solver pengurutan rute kelas dunia? Eksperimen ini (`run_ortools_compare.py`)
memakai **150 instance yang identik** dengan section 6 (pool node & seed sampling
sama) lalu mengurutkan tiap instance dengan (a) hybrid produksi dan (b) Google
OR-Tools (`PATH_CHEAPEST_ARC` + guided local search, budget 5 detik) pada
matriks OSRM yang sama. Kedua tur diskor oleh fungsi biaya produksi yang sama,
sehingga angkanya sebanding dengan seluruh notebook.

**Cara membaca "gap":** positif berarti durasi hybrid **lebih panjang** (lebih
buruk) dari OR-Tools; 0 berarti hybrid mencapai biaya tur yang sama persis.

**Hasil jujur — ini SERI, bukan menang.** Hybrid rata-rata **0,49% lebih lambat**
dari OR-Tools (bukan lebih cepat), tidak pernah lebih buruk dari 3,07%, dan
menghasilkan tur berbiaya **identik** pada 84 dari 150 run (56%). Hybrid tidak
pernah mengalahkan OR-Tools — memang tidak bisa, karena OR-Tools sudah mendekati
optimal. Yang bernilai: hybrid **menyamai** solver kelas dunia dalam <0,5%
sambil berjalan ~45x lebih cepat (0,11 s vs 5 s). Dan OR-Tools sendiri cuma
~5,9% lebih baik dari NN + 2-opt — bukti bahwa pada ukuran rute ini pengurutan
memang sudah **near-optimal**, jadi margin kecil tahap GA (section 6) bukan
karena optimizer lemah, melainkan karena masalahnya nyaris habis dioptimasi.

**Versi mudah** — Ini seperti mengadu larimu dengan pelari juara dunia. Kamu
**tidak** mengalahkannya (tidak mungkin) — tapi kamu berlari **sama cepat**,
finis bersama di lebih dari separuh perlombaan, dan kamu melakukannya 45x lebih
hemat tenaga. Untuk sistem buatan sendiri, "seri" dengan juara dunia itulah
kemenangan yang sebenarnya. Jangan pernah bilang "sistem saya mengalahkan
OR-Tools" — bilang "sistem saya setara dengan OR-Tools".
"""
    ),
    code(ORTOOLS_BENCHMARK),
    markdown(
        """
## Catatan untuk pembacaan hasil

**Penjelasan teknis**

- Sistem mengoptimasi **durasi tempuh** (`objective_metric = duration_min`), bukan
  jarak. Jarak dilaporkan sebagai metrik pendamping — karenanya perbaikan jarak
  per rute sesekali bisa negatif (rute lebih cepat boleh saja lebih panjang).
- Perbaikan terhadap **input order** adalah klaim operasional: seberapa besar
  peningkatan dibanding praktik tanpa optimasi.
- Perbaikan terhadap **nearest neighbour + 2-opt** adalah kontribusi algoritmik GA
  routing di atas heuristik yang sudah kuat. Angkanya kecil dan memang seharusnya
  begitu; kontribusi GA yang lebih besar berada di level assignment (section 7)
  dan pada skala rute yang lebih besar (section 6).
- `trivial_routes` adalah cluster berisi satu pickup. Rute seperti ini hanya punya
  satu urutan yang mungkin, sehingga semua skenario bernilai sama.
- Estimasi durasi dan bahan bakar memakai konstanta sistem (28 km/jam, 8 km/liter).
  Persentase perubahan tidak terpengaruh nilai konstanta tersebut; angka absolut
  liter bergantung padanya.
- Matriks OSRM bersifat **asimetris** (A→B tidak selalu sama dengan B→A) karena
  memperhitungkan jalan satu arah dan larangan belok. Karena itu rute yang di
  peta tampak "bolak-balik" sering justru yang tercepat; verifikasi dengan
  permutasi eksak jendela enam stop menunjukkan urutan produksi umumnya sudah
  optimal secara lokal.

**Versi mudah**

- Yang dikejar sistem itu **menit**, bukan kilometer. Kadang rute agak memutar
  lewat jalan raya justru lebih cepat daripada nyelip jalan pendek yang macet —
  jadi jangan kaget kalau km sesekali "kalah" padahal menit menang.
- Angka besar (vs input order) = manfaat buat operasional sehari-hari. Angka
  kecil (vs NN+2-opt) = bukti ilmiah bahwa tiap komponen menyumbang — kecil itu
  wajar karena pembandingnya sudah pintar.
- Kalau ada rute isi satu rumah, semua metode otomatis "seri" — cuma ada satu
  cara mendatangi satu rumah.
- Kalau di peta rutenya kelihatan **bolak-balik**, itu belum tentu salah: banyak
  jalan di Bali satu arah, jadi jalur yang "kelihatan muter" bisa justru yang
  paling cepat. Mata kita tidak tahu arah jalan, OSRM tahu.
"""
    ),
]


def build_notebook() -> dict:
    return {
        "cells": CELLS,
        "metadata": {
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python", "version": "3.11"},
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }


def main():
    with open(NOTEBOOK_PATH, "w") as handle:
        json.dump(build_notebook(), handle, indent=1)
        handle.write("\n")

    print(f"Notebook written to {NOTEBOOK_PATH}")


if __name__ == "__main__":
    main()
