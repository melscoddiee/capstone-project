# Route Data Migration Plan

This plan corrects `pickup_jobs.service_date` generation without breaking the existing route optimization flow.

## Goal

Move from:

- one-time imported `pickup_jobs` all dated `2026-04-12`

To:

- `pickup_jobs` generated per `service_date`
- based on `pickup_nodes`
- based on `pickup_node_schedules`
- constrained by client master metadata (`Start date`, `Due Date`, `Paket Langganan (Bulan)`, `Freq/Week`)

## What Stays Untouched

These tables remain the route-engine output layer and should not be re-designed:

- `optimization_runs`
- `optimization_run_jobs`
- `clusters`
- `cluster_jobs`
- `routes`
- `route_stops`

## New Safe Layers

Migration `004_add_pickup_metadata_staging.sql` adds:

- `pickup_node_metadata`
- `stg_client_master_data`
- `stg_client_pickup_schedules`

These let us validate and sync client metadata without disturbing the live route flow.

## Execution Order

### Step 1. Apply migration 004

Run the SQL in:

- `/Users/mels/Documents/Uni/My Project/logistic-system/backend/db/migrations/004_add_pickup_metadata_staging.sql`

This creates metadata and staging tables only. It does not touch the route engine tables.

### Step 2. Dry-run the client reference sync

```bash
cd "/Users/mels/Documents/Uni/My Project/logistic-system/backend"
uv run python scripts/import_client_reference_data.py
```

This reads:

- `master_data.csv - Sheet1.csv`
- `pickup_node_schedules_final - pickup_node_schedules_final.csv`

And reports:

- rows ready for metadata sync
- master rows missing node matches
- ambiguous legacy-node matches
- invalid pickup days in the schedule file

No data is written in this mode.

### Step 3. Apply the reference sync

After the dry-run output looks acceptable:

```bash
cd "/Users/mels/Documents/Uni/My Project/logistic-system/backend"
uv run python scripts/import_client_reference_data.py --write
```

This will:

- insert raw client master rows into `stg_client_master_data`
- insert raw schedule rows into `stg_client_pickup_schedules`
- upsert cleaned metadata into `pickup_node_metadata`

### Step 4. Dry-run daily pickup job generation

Use the generator:

```bash
cd "/Users/mels/Documents/Uni/My Project/logistic-system/backend"
uv run python scripts/generate_pickup_jobs.py --service-date 2026-04-13
```

This reads:

- `pickup_node_schedules`
- `pickup_nodes`
- `pickup_node_metadata`

And determines which nodes are due on that date.

No rows are written in dry-run mode.

### Step 5. Generate real pickup jobs for a test date

```bash
cd "/Users/mels/Documents/Uni/My Project/logistic-system/backend"
uv run python scripts/generate_pickup_jobs.py --service-date 2026-04-13 --write
```

This safely creates new `pickup_jobs` only for due nodes and skips duplicates for the same `pickup_node_id + service_date`.

### Step 6. Run optimization on generated jobs

Once the test date has generated jobs:

1. Open the Pickup Data page
2. Review the generated batch
3. Send the jobs to optimization if needed
4. Generate clusters
5. Run route optimization

## Data Quality Checks

Before going fully live, check these issues:

### 1. Missing node mapping

`master_data.ID` may not exist in `pickup_nodes.legacy_node_id`.

Impact:

- metadata cannot sync
- those nodes will never generate jobs

### 2. Duplicate `legacy_node_id` in `pickup_nodes`

Impact:

- metadata becomes ambiguous
- one client row can map to multiple nodes

### 3. Invalid schedule values

Examples already found:

- `ecoBali`
- `No`
- `Thrusday`
- `5`

Impact:

- those rows should not generate jobs until normalized

### 4. Existing dummy jobs

Your imported `final_jobs_fixed.csv` is still useful for prototype history, but it should not be treated as the new source of truth.

Recommended approach:

- keep old dummy jobs for now
- generate real jobs on new `service_date` values
- validate the new flow
- only clean old dummy jobs after you are confident in the generator

## Recommended Cleanup Later

Once the generated-job flow is stable:

1. Archive or remove dummy `pickup_jobs`
2. Keep route history if needed for reporting
3. Stop importing `final_jobs_fixed.csv`
4. Generate `pickup_jobs` only from metadata + schedules

## Final Architecture

### Source of truth

- `pickup_nodes`
- `pickup_node_schedules`
- `pickup_node_metadata`

### Operational batch layer

- `pickup_jobs`

### Optimization output layer

- `optimization_runs`
- `optimization_run_jobs`
- `clusters`
- `cluster_jobs`
- `routes`
- `route_stops`

This is the clean separation you want for a production-quality route engine.
