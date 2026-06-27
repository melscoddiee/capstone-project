# Chatbot Context Testing

Use this guide after importing the updated workflow and re-ingesting the knowledge docs.

## Quick Test Setup

1. Import the latest exported code-based chat workflow from `n8n/workflows/chatbot-chat-visual-branches-2026-05-27.json`.
2. Re-ingest `docs/chatbot-knowledge/*.md` if an ingest workflow is available and the knowledge docs changed.
3. Open the target page in the app.
4. Open the floating chatbot on that page.
5. Send one of the prompts below exactly as written.
6. Check whether the answer follows the current page workflow first.
7. If the answer ignores the page, verify that the webhook payload includes `pageScope`, `pageLabel`, `pageHint`, `currentPageContext`, and `pageTransition`.

## Re-Ingest Preflight

Before testing RAG quality:

- Confirm `docs/chatbot-knowledge` is mounted into n8n as `/data/chatbot-knowledge`.
- Confirm the ingest workflow exists. The recommended versioned path is `n8n/workflows/chatbot-ingest.json`.
- Run the ingest workflow after knowledge docs change.
- Confirm the chat workflow retrieves from the same Supabase pgvector table used by ingestion.
- If no ingest workflow exists yet, mark re-ingest as blocked and test only frontend contract plus active chat workflow behavior.

## Code-Based Workflow Shape

The current recommended workflow path is:

```text
Webhook
→ Normalize Request
→ Detect Intent
→ IF Explain Current Page / IF Troubleshooting
→ Prepare Explain Page / Prepare Troubleshooting / Prepare General Help
→ Prepare Runtime Config
→ Generate Chatbot Response
→ Respond Chatbot
```

The workflow intentionally does not depend on visual `Question and Answer` nodes. Ollama, embeddings, Supabase retrieval, confidence, sources, and fallback behavior are orchestrated inside `Generate Chatbot Response`.

Expected n8n canvas:

- No required `Model` or `Retriever` connection warnings.
- No `Question and Answer Explain/Troubleshooting/General` nodes are required.
- No visual `Supabase Vector Store` node is required for this code-based path.

## What Good Behavior Looks Like

- The chatbot uses the current page as a strong hint when the prompt is short or ambiguous.
- It gives workflow steps that match the current page.
- It does not hallucinate live database values.
- It still follows the user's explicit topic if the user asks about another module.
- Vendor and procurement answers remain honest about **In development** status.
- It keeps the conversation when the user changes pages.
- It returns and renders response metadata when available: `sources`, `confidence`, and optional `suggestedQuestions`.
- It scores close to the benchmark in `docs/chatbot-knowledge/19-expected-answers.md`.

## Expected Answer Benchmark

Use `docs/chatbot-knowledge/19-expected-answers.md` after every re-ingest as a lightweight evaluation set.
Use `n8n/CHATBOT_EVALUATION_SET.md` for the prompt matrix and curl payload examples.

Recommended scoring:

- `2`: all must-include points appear and no forbidden claim appears.
- `1`: mostly correct but missing one important point.
- `0`: hallucinated, contradicted docs/code, or ignored the page context.

If a test scores `0`, update the knowledge docs or workflow prompt before calling the chatbot improved.

## Session Persistence Tests

These tests confirm that chat history is user/role scoped, not page scoped.

Open page:

- `/admin/route`

Prompts:

- `halaman ini digunakan untuk apa?`

Then navigate to:

- `/admin/monitoring`

Follow-up prompts:

- `kalau di halaman baru ini apa yang harus dicek?`
- `lanjutkan dari pertanyaan tadi`

Expected direction:

- Previous chat messages should still be visible after navigation.
- The chatbot should use the latest page context for the new answer.
- The answer should not behave like a fresh page-only session.
- The webhook payload should include `currentPageContext` for `/admin/monitoring`.
- The first message after navigation should include `pageTransition.changed: true`.

## Response Metadata Tests

These tests confirm the frontend can consume production-shaped responses.

Use any page.

Expected response shape from n8n:

```json
{
  "reply": "jawaban utama",
  "sources": [
    {
      "file": "03-admin-workflows.md",
      "section": "Route Optimization"
    }
  ],
  "confidence": "high",
  "suggestedQuestions": [
    "Langkah berikutnya apa?"
  ]
}
```

Expected UI behavior:

- The answer bubble renders `Keyakinan` or `Confidence` when `confidence` is present.
- The answer bubble renders source chips when `sources` is present.
- Suggested question chips prefer `suggestedQuestions` from n8n when present.
- Plain text, `{ "reply": "..." }`, `{ "text": "..." }`, and `{ "output": "..." }` responses still work.

## Clear Chat Tests

Open any supported page and send at least one message.

Expected behavior:

- `Hapus chat` or `Clear chat` appears in the chatbot header.
- Clicking it clears the visible transcript.
- Refreshing the page should not restore the cleared transcript.
- Sending a new message should create a new chat session id in local storage.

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
- `Persistent across page change`: transcript remains visible after navigation.
- `Current-context aware`: follow-up after navigation uses the latest page context.
- `Metadata rendered`: confidence and sources appear when returned by n8n.
- `Clearable`: clear chat removes local transcript and starts a fresh session.
