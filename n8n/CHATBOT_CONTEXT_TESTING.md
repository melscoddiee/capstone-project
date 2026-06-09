# Chatbot Context Testing

Use this guide after importing the updated workflow and re-ingesting the knowledge docs.

## Quick Test Setup

1. Open the target page in the app.
2. Open the floating chatbot on that page.
3. Send one of the prompts below exactly as written.
4. Check whether the answer follows the current page workflow first.
5. If the answer ignores the page, verify that the webhook payload includes `pageScope`, `pageLabel`, and `pageHint`.

## What Good Behavior Looks Like

- The chatbot uses the current page as a strong hint when the prompt is short or ambiguous.
- It gives workflow steps that match the current page.
- It does not hallucinate live database values.
- It still follows the user's explicit topic if the user asks about another module.
- Vendor and procurement answers remain honest about **In development** status.

## Admin Route Detail Tests

Open page:

- `/admin/route/<routeId>`

Prompts:

- `gimana assign driver?`
- `apa yang dicek dulu di halaman ini?`
- `kalau driver belum muncul kenapa?`
- `route ini bisa diganti driver tidak?`

Expected direction:

- Prioritize Route Detail.
- Explain route review, stop order, driver recommendations, active driver requirement, and assignment checks.
- Mention conflicting active route checks when relevant.

## Admin Route Optimization Tests

Open page:

- `/admin/route`

Prompts:

- `mulainya dari mana?`
- `kenapa route belum kebentuk?`
- `setelah ini langkah berikutnya apa?`
- `cluster itu buat apa?`

Expected direction:

- Prioritize optimization runs, generate clusters, route optimization, and route result review.
- Mention service date and pickup readiness when appropriate.

## Admin Pickup Data Tests

Open page:

- `/admin/pickup`

Prompts:

- `kenapa kosong?`
- `habis ini ke mana?`
- `gimana biar bisa masuk route optimization?`
- `kalau service date beda pengaruhnya apa?`

Expected direction:

- Prioritize pickup generation, validation, reset batch, and send-to-optimization.
- Mention service date checks before route workflows.

## Admin Monitoring Tests

Open page:

- `/admin/monitoring`

Prompts:

- `kenapa progressnya tidak jalan?`
- `di sini lihat apa saja?`
- `kalau next stop tidak update kenapa?`

Expected direction:

- Prioritize route progress, route status, next stop, latest execution state, and issue review.
- Mention manual/event-based driver progress if relevant.

## Admin History Tests

Open page:

- `/admin/history`

Prompts:

- `kenapa route yang tadi tidak ada?`
- `cara cek route lama gimana?`
- `bedanya di sini sama monitoring apa?`

Expected direction:

- Distinguish active route monitoring from older route history.
- Mention service date and old/completed/interrupted route behavior.

## Driver Workspace Tests

Open page:

- `/driver`

Prompts:

- `kenapa route saya tidak ada?`
- `confirm pickup itu buat apa?`
- `kalau saya tidak bisa jalan gimana?`
- `kenapa map tidak gerak?`

Expected direction:

- Prioritize assigned route visibility, selected service date, start route, confirm pickup, cannot take route, and emergency stop.
- Explain that map progress is manual/event-based after Confirm Pickup.

## Vendor Workspace Tests

Open page:

- `/vendor/dashboard`
- `/vendor/documents`

Prompts:

- `saya bisa upload dokumen di sini?`
- `hasil evaluasi bisa dilihat?`
- `dashboard ini sudah final belum?`

Expected direction:

- Answer from vendor workflow.
- Keep module limitations honest and mention **In development** where needed.

## Procurement Workspace Tests

Open page:

- `/procurement/dashboard`
- `/procurement/recommendations`

Prompts:

- `rekomendasi vendor ini final atau belum?`
- `halaman ini dipakai buat apa?`
- `apakah ranking ini otomatis final dari model?`

Expected direction:

- Answer from procurement workflow.
- Keep prototype/mock-data caveats clear.
- Explain that recommendation is decision support, not fully automatic final truth.

## Cross-Page Override Tests

These tests confirm that page context is helpful, but not forced.

Open page:

- `/admin/route/<routeId>`

Prompts:

- `di driver confirm pickup itu apa?`
- `vendor bisa upload dokumen tidak?`

Expected direction:

- The chatbot should follow the explicit user topic even though the current page is admin route detail.
- It should not force every answer back into route-detail guidance.

## Fallback Tests

Open any page.

Prompts:

- `berapa route aktif hari ini?`
- `driver yang assigned sekarang siapa?`

Expected direction:

- The chatbot should clearly say it does not have live operational database access.
- It should not invent current counts or live assignments.

## Suggested Scorecard

Use this simple pass/fail checklist per test prompt:

- `Page-aware`: answer matches the current page workflow.
- `Role-aware`: answer fits the current role.
- `No hallucination`: no invented live data or hidden features.
- `Operationally useful`: answer gives direct steps or clear checks.
- `Honest about limits`: mentions **In development** or no-live-data limitation when needed.
