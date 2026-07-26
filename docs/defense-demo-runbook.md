# SM4ILS Defense Demo Runbook

## Demo accounts and browser origins

All accounts use the temporary password stored in `backend/.env.demo.local`.

| Browser origin | Username | Initial state | Demo purpose |
| --- | --- | --- | --- |
| `http://localhost:5173` | `DEMOCUSTOMER2` | Approved | Customer service registration |
| `http://localhost:5174` | `DEMOOPS2` | Approved | Driver approval, pickup generation, optimization, assignment, monitoring |
| `http://localhost:5175` | `DEMODRIVER2` | Submitted | Waiting page before approval, then route execution |
| `http://localhost:5176` | `DEMOVENDOR2` | Submitted | Vendor onboarding and review status |
| `http://localhost:5177` | `DEMOPROCUREMENT2` | Approved | Vendor review, evaluation, ranking, and recommendation |
| `http://localhost:5178` | `DEMOADMIN2` | Approved | System-admin fallback and account management |

Different ports are deliberate: each port is a separate browser origin and
therefore keeps a separate Supabase login session.

## Before every rehearsal

1. Start the stack and confirm backend, frontend, worker, and OSRM are healthy.
2. Verify Mayar sandbox readiness with the command in the next section.
3. Run `python -m scripts.prepare_defense_demo_accounts` inside the backend container.
4. Open the six browser origins above and log in once on each port.
5. Keep the tabs in the same order as the presentation.
6. Confirm `DEMODRIVER2` is `Submitted` in Operational Admin > Account Management > Driver.
7. Confirm `DEMOVENDOR2` is present in the procurement vendor review queue.
8. Choose one service date and keep that same date from Pickup Data through Route Optimization and Driver Execution.
9. Keep one previously optimized route available as a fallback if live optimization is slow.

Current prepared date: **27 July 2026**. The final audit found 44 validated
pickup jobs in `waiting` optimization state (210 setara-M load), with six active
vehicles providing 660 setara-M of total capacity. A successful historical run
from **21 July 2026** can be used as the fallback result.

## Mayar sandbox readiness

The defense payment flow must continue to use Mayar sandbox, not the live
`mayar.id` API. Local rehearsal reads `.env.docker`; the deployed server reads
the untracked `.env.production` file.

Required local values:

```env
MAYAR_ENABLED=true
MAYAR_ENV=sandbox
MAYAR_API_BASE_URL=https://api.mayar.club/hl/v1
MAYAR_API_KEY=<read-write-key-from-web.mayar.club>
MAYAR_REDIRECT_URL=http://localhost:5173/customer/dashboard
```

Check the configuration and API key without creating an invoice or printing
customer data:

```bash
docker compose exec -T backend python -m scripts.check_mayar_sandbox
```

For the deployed defense server, temporarily use:

```env
MAYAR_ENABLED=true
MAYAR_ENV=sandbox
MAYAR_API_BASE_URL=https://api.mayar.club/hl/v1
MAYAR_API_KEY=<read-write-key-from-web.mayar.club>
MAYAR_REDIRECT_URL=https://sm4ils.com/customer/dashboard
```

Then recreate and verify the backend:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml \
  up -d --build --force-recreate backend
docker compose --env-file .env.production -f docker-compose.prod.yml \
  exec -T backend python -m scripts.check_mayar_sandbox
```

The expected final line is:

```text
READY: Mayar sandbox is reachable and the configured API key is accepted.
```

After the defense, restore `MAYAR_ENABLED=false` in `.env.production` and
recreate the backend. The API key must never be committed to Git.

### Payment rehearsal

1. Submit a fresh customer service application.
2. Continue to the Mayar sandbox checkout and complete the available sandbox payment flow.
3. Return to the customer dashboard and use Check Payment Status if automatic reconciliation has not run yet.
4. Confirm that payment becomes `paid` and the subscription becomes `active`.
5. If the Mayar sandbox does not produce a paid event, demonstrate the created sandbox invoice, then use Operational Admin > Customer Applications > Confirm Manual Payment as the explicit fallback.

The customer return flow verifies invoice status directly against Mayar, so the
payment demo does not depend exclusively on webhook delivery. Treat webhook
testing as a separate integration check until Mayar's actual request headers
have been confirmed against the backend signature verifier.

## Reset DEMODRIVER2 after a full rehearsal

Preview the exact account, routes, stops, and execution rows that would be reset:

```bash
docker compose exec -T backend \
  python -m scripts.reset_defense_demo_driver
```

Only after the dry-run lists `DEMODRIVER2` and the expected demo routes, apply it:

```bash
docker compose exec -T backend \
  python -m scripts.reset_defense_demo_driver --apply
```

For an additional guard, restrict the command to the defense service date:

```bash
docker compose exec -T backend \
  python -m scripts.reset_defense_demo_driver \
  --service-date 2026-07-27 --apply
```

The command keeps the Supabase auth account, password, profile information,
documents, and stable driver code. It removes only the demo driver's route
execution state, releases its assigned routes back to `optimized`, resets stops
to `pending`, marks the driver master `inactive`, and returns the profile to
`submitted`. A JSON archive is written before every applied reset.

If the route was generated after the backend process started, restart or reload
that backend process after reset so its in-memory route cache cannot display the
old assignment during the next rehearsal.

## Main operational rehearsal

### 1. Customer — 40 to 50 seconds

- Open the prepared household non-organic service form.
- Show the selected package, pickup address, and preferred pickup day.
- Submit only when testing the full payment/application integration.
- Say that the backend converts the selected package into operational demand.

Pass condition: the application is recorded and can be found by the operational admin.

### 2. Driver pending state — 20 to 30 seconds

- Switch to port 5175.
- Show that `DEMODRIVER2` has completed its profile and is waiting for approval.
- Do not edit the profile during the defense.

Pass condition: the driver cannot access route execution before approval.

### 3. Operational admin approval — 30 to 40 seconds

- Switch to port 5174.
- Open Account Management > Driver.
- Search for `DEMODRIVER2` and approve it.
- Return to port 5175 and confirm that the driver workspace becomes available.

Pass condition: the status changes to approved and the driver master record becomes active.

### 4. Pickup generation handoff — 45 to 60 seconds

- In Pickup Data, select the service date.
- Choose the eligible services and generate pickup jobs.
- Validate the generated jobs, then send them to optimization.
- Open Route Optimization and select the same service date.

Pass condition: the page shows the expected job count and allows cluster generation.

### 5. Clustering and optimization — 2 to 3 minutes

- Generate capacity-aware clusters and show the cluster load against vehicle capacity.
- Run Optimize Route.
- Open View Detail.
- Explain the numbered sequence: depot, ordered pickup stops, return to depot.
- Explain briefly that K-Means groups locations, OSRM supplies the road travel-time matrix, and the Genetic Algorithm improves route candidates across generations.

Pass condition: the run reaches `success`, route geometry is visible, and every route has an ordered stop list.

### 6. Assignment and execution — 1.5 to 2 minutes

- Review the driver recommendation and assign `DEMODRIVER2`.
- Switch to port 5175 and open the assigned route.
- Start the route and complete only one pickup stop.
- Do not complete every stop during the defense.

Pass condition: the route appears for the driver and one stop update is accepted.

### 7. Monitoring and operational close — 45 to 60 seconds

- Return to port 5174.
- Show the updated progress, completed stop, evidence, and issue area.
- Point briefly to History, Route Summary, Issue Summary, and Resource Management without opening every page.

Pass condition: the driver's update is visible to the admin.

## Vendor and procurement rehearsal

### 8. Vendor onboarding — 30 to 40 seconds

- Switch to port 5176.
- Show company, fleet, commercial, and document sections.
- Show that the submission is waiting for review.

Pass condition: all required documents are present and the profile is submitted.

### 9. Procurement review — 40 to 50 seconds

- Switch to port 5177.
- Open Vendor Review and search for `PT Demo Angkut Lestari`.
- Show document verification and approve the vendor profile.

Pass condition: the vendor becomes qualified and ready for evaluation.

### 10. Evaluation and recommendation — 60 to 90 seconds

- Open Vendor Evaluation and select the approved demo vendor.
- Use prepared scores; explain only one criterion rather than every input.
- Submit the evaluation and show the weighted result plus ML risk support.
- Open Recommendations or Ranking and show main, backup, and not-selected decisions.

Pass condition: an evaluation result is created and the vendor appears in decision support.

### 11. Vendor feedback — 20 to 30 seconds

- Return to port 5176.
- Show the published evaluation summary and downloadable report.
- State that the ML output is decision support and final authority remains with procurement.

## Failure-safe presentation rules

- Never wait silently for optimization. Continue explaining K-Means, OSRM, and GA while it runs.
- If a live run fails, open the prepared successful route and say, “I will continue with the prepared result to keep the demonstration within time.”
- Do not upload documents live; keep them pre-staged.
- Do not complete all route stops.
- Do not demonstrate every menu. Point to secondary modules and keep the main narrative moving.
- Keep screenshots of the cluster result, route detail, driver route, monitoring update, and vendor evaluation result in the deck as an offline backup.
