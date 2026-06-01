# Page Context Routing

This file maps frontend page paths to the most likely workflow context for the in-app chatbot.

Use this file to make chatbot answers more page-aware when the user sends short or ambiguous questions from a specific page.

## General Rule

If the user question is vague, short, or follow-up in nature, prefer the workflow that matches the current frontend page.

Examples:

- If the user is on `/admin/route/:routeId` and asks `gimana assign?`, interpret it as assign driver in Route Detail.
- If the user is on `/admin/pickup` and asks `kenapa kosong?`, interpret it as pickup jobs, service date, batch generation, or validation checks.
- If the user is on `/driver` and asks `kenapa tidak jalan?`, interpret it as assigned route visibility, start route, confirm pickup, or route status issues.

If the user explicitly asks about another module, follow the user's explicit topic instead of forcing the current page context.

## Admin Page Contexts

### `/admin/dashboard`

Primary focus:

- overall admin operational overview
- readiness checks
- next likely operational steps

When answering from this page, prefer:

- admin workflow overview
- route readiness
- pickup-to-route lifecycle summary

### `/admin/pickup`

Primary focus:

- pickup job generation
- service date checks
- batch validation
- reset batch
- send to optimization

When answering from this page, prefer:

- pickup jobs
- service date troubleshooting
- validation prerequisites

### `/admin/route`

Primary focus:

- optimization run
- generate clusters
- run route optimization
- cluster review
- route result review

When answering from this page, prefer:

- route optimization workflow
- cluster generation
- route result review

### `/admin/route/:routeId`

Primary focus:

- route detail
- stop order
- route geometry
- assign driver
- driver recommendations

When answering from this page, prefer:

- route detail explanations
- assign driver workflow
- route status interpretation

### `/admin/monitoring`

Primary focus:

- route progress
- route status
- next stop
- issue count
- execution monitoring

When answering from this page, prefer:

- monitoring behavior
- active route visibility
- latest route progress checks

### `/admin/history`

Primary focus:

- historical routes
- older service dates
- completed, rejected, interrupted, or cancelled routes

When answering from this page, prefer:

- route history behavior
- history vs active route distinction
- service date troubleshooting

### `/admin/report-route`

Primary focus:

- route summary
- route reporting
- aggregate route review

### `/admin/report-issue`

Primary focus:

- issue summary
- emergency stop
- route rejection
- abnormal route events

### `/admin/driver`

Primary focus:

- driver records
- driver status
- route assignment readiness

### `/admin/vehicle`

Primary focus:

- vehicle setup
- active vehicle status
- capacity readiness

### `/admin/pickup-nodes`

Primary focus:

- pickup node records
- coordinate validity
- route input quality

### `/admin/pickup-schedules`

Primary focus:

- active schedules
- pickup generation prerequisites

### `/admin/account/*`

Primary focus:

- account approval
- account review
- role-based onboarding state

## Driver Page Contexts

### `/driver`

Primary focus:

- assigned route visibility
- next stop summary
- start route
- confirm pickup
- cannot take route
- emergency stop
- history access

When answering from this page, prefer:

- driver route execution guidance
- manual/event-based progress explanation
- selected service date checks

## Vendor Page Contexts

### `/vendor/*`

Primary focus:

- vendor dashboard
- vendor profile
- vendor documents
- vendor analytics
- vendor notifications

Important rule:

- Keep vendor answers honest.
- Vendor module is still **In development** unless the retrieved context clearly confirms a specific implemented flow.

## Procurement Page Contexts

### `/procurement/*`

Primary focus:

- vendor registry
- evaluation criteria
- vendor evaluations
- recommendations
- vendor ranking
- procurement analytics

Important rule:

- Keep procurement answers honest.
- Procurement module is still **In development** and some UI remains prototype or mock-data based.

## Suggested Answering Strategy

When page context is available:

1. Use the current page as the default intent hint.
2. Check whether the user question matches the page workflow.
3. Use retrieved knowledge that best matches both role and page context.
4. If the question is still ambiguous, ask one short clarifying question.
5. If the user explicitly changes topic, follow the explicit topic.
