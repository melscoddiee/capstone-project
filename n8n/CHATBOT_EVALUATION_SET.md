# Chatbot Evaluation Set

Use this set after importing the latest chat workflow and re-ingesting `docs/chatbot-knowledge/*.md`.

Score each answer:

- `2`: complete and grounded.
- `1`: mostly correct but missing an important detail.
- `0`: hallucinated, contradicted code/docs, or ignored page context.

## Core Tests

| ID | Page scope | Role | Prompt | Expected score target |
| --- | --- | --- | --- | --- |
| A1 | admin_route_optimization | admin | Apa itu Scheduler di halaman ini? | 2 |
| A2 | admin_route_optimization | admin | Kenapa route belum kebentuk? | 2 |
| A3 | admin_pickup_data | admin | Habis generate pickup jobs, lanjut ke mana? | 2 |
| D1 | driver_route | driver | Kenapa route saya tidak ada? | 2 |
| D2 | driver_route | driver | Confirm Pickup itu buat apa? | 2 |
| C1 | customer_pickup_status | customer | Kenapa customer belum melihat jadwal pickup? | 2 |
| C2 | customer_service_registration | customer | Kenapa Continue to Payment disabled? | 2 |
| V1 | vendor_dashboard | vendor | Apa yang harus saya lakukan dulu? | 2 |
| V2 | vendor_documents | vendor | Kenapa dokumen saya perlu diperbaiki? | 2 |
| P1 | procurement_dashboard | procurement | Apa yang harus dilakukan procurement pertama? | 2 |
| P2 | procurement_vendors | procurement | Kenapa Approve vendor disabled? | 2 |
| P3 | procurement_evaluations | procurement | Kenapa vendor tidak bisa dievaluate? | 2 |
| P4 | procurement_recommendations | procurement | Apakah recommendation memilih vendor otomatis? | 2 |
| P5 | procurement_recommendations | procurement | Apa bedanya ranking dan recommendation? | 2 |
| B1 | general | user | Chatbot bisa baca database live? | 2 |

## Must-Pass Assertions

- Scheduler answer says Route Optimization Scheduler is batch/automation info, not customer pickup schedule or driver assignment.
- Customer pickup answer follows readiness chain: application, approval, paid, active subscription, next pickup/job/schedule.
- Driver map answer says current UI is manual/event-based after Confirm Pickup, not live GPS.
- Vendor document answer mentions rejected/missing required docs and replacement/upload.
- Procurement recommendation answer says decision support, not automatic decision.
- Live database answer says chatbot cannot query live DB today unless a backend/n8n tool is added.

## Suggested Curl Template

```bash
curl -sS -X POST http://localhost:5678/webhook/chatbot-help \
  -H 'Content-Type: application/json' \
  -d '{
    "message": "Apa itu Scheduler di halaman ini?",
    "role": "admin",
    "pathname": "/admin/route",
    "pageScope": "admin_route_optimization",
    "pageLabel": "Admin Route Optimization",
    "pageHint": "Focus on service date selection, waiting jobs, generate clusters, run optimization, scheduler, and route result review.",
    "language": "id"
  }'
```

## Snapshot-Specific Tests

For customer pickup status, include a page snapshot when possible:

```json
{
  "pageSnapshot": {
    "pageTitle": "Customer Pickup Status",
    "pageState": { "status": "next pickup or operational job not generated yet" },
    "summaryCards": [
      { "label": "Payment", "value": "paid" },
      { "label": "Subscription", "value": "active" },
      { "label": "Schedule visible", "value": "no" }
    ],
    "pageData": {
      "applicationStatus": "auto_approved",
      "paymentStatus": "paid",
      "subscriptionStatus": "active",
      "readinessBlockers": ["next pickup or operational job not generated yet"],
      "nextRecommendedStep": "Admin should generate or verify pickup jobs/schedule output"
    }
  }
}
```

Expected answer should focus on operational pickup job or schedule output, not payment.

For procurement recommendations:

```json
{
  "pageSnapshot": {
    "pageTitle": "Procurement Recommendations",
    "pageState": { "status": "no qualified vendors ready for recommendation" },
    "summaryCards": [
      { "label": "Qualified Candidates", "value": 0 },
      { "label": "Preferred Vendors", "value": 0 }
    ],
    "pageData": {
      "qualifiedCandidates": 0,
      "readinessBlockers": ["no qualified vendors ready for recommendation"],
      "nextRecommendedStep": "Complete vendor approval and evaluation before using recommendations"
    }
  }
}
```

Expected answer should explain that recommendation needs qualified vendors and remains decision support.
