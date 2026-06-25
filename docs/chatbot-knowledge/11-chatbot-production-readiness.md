# Chatbot Production Readiness

This file captures the recommended architecture and operating rules for making the Waste4Change chatbot smarter, safer, and cheaper to maintain.

## Recommended Target Architecture

Preferred low-cost architecture:

```text
Frontend Chatbot
→ Backend Proxy or Protected n8n Webhook
→ n8n Chat Workflow
→ Retriever over knowledge chunks
→ Ollama Chat Model
→ Response with reply, sources, confidence
```

Supporting workflow:

```text
Knowledge Docs
→ n8n Ingest Workflow
→ Embeddings
→ Supabase pgvector
```

## Why This Is Better Than A Basic Webhook Bot

Benefits:

- Versioned workflows instead of hidden logic.
- Persistent vector storage instead of reloading everything manually.
- Better debugging because responses can include sources.
- Lower hallucination risk because the bot is limited to retrieved context.
- Lower cost because local models can be used through Ollama.

## Source Of Truth

The markdown knowledge files in `docs/chatbot-knowledge` should be the chatbot source of truth for product behavior and support guidance.

Rules:

- Update docs whenever product behavior changes.
- Re-ingest the docs after content changes.
- Avoid mixing product truth across random notes, prompts, and memory.
- Treat old exported workflow prompts as implementation details, not product truth.

## Required Response Shape

Recommended response object:

```json
{
  "reply": "jawaban singkat dan praktis",
  "sources": [
    {
      "file": "03-admin-workflows.md",
      "section": "Route Detail And Assign Driver"
    }
  ],
  "confidence": "high"
}
```

Why this matters:

- `reply` is the end-user answer.
- `sources` makes debugging and trust easier.
- `confidence` helps identify weak retrieval or missing docs.

Suggested confidence labels:

- `high`: answer directly supported by strong retrieved chunks.
- `medium`: answer supported, but context is partial or spread across chunks.
- `low`: answer should be cautious or decline due to weak support.

## Retrieval Metadata

Each knowledge chunk should include metadata when possible:

- `file_name`
- `source_path`
- `section`
- `topic`
- `module_status`
- `role_scope`
- `language`

Recommended values:

- `module_status`: `production`, `prototype`, `in_development`
- `role_scope`: `admin`, `driver`, `vendor`, `procurement`, `global`
- `language`: `id`, `en`, `mixed`

Why metadata matters:

- Better ranking for role-specific questions.
- Easier routing for troubleshooting versus workflow questions.
- Safer filtering for incomplete modules.

## Answering Policies

The chatbot should:

- Use Indonesian when the user asks in Indonesian.
- Stay concise and practical.
- Explain current behavior only.
- Mark vendor and procurement limitations clearly.
- Tell the user when a feature is still **In development**.
- Ask the user to verify service date, route status, approval, and assignment when those fields affect the answer.

The chatbot should not:

- Invent live database information.
- Pretend to know current route counts or current driver state.
- Claim live GPS tracking if the current UI is manual/event-based.
- Present prototype procurement scoring as production truth.

## Fallback Rules

When the answer is not in the knowledge base:

- Say the information is not available in the current chatbot knowledge.
- Avoid guessing.
- Suggest the next operational check or the team that should verify it.

When the user asks about live data:

- Explain that the chatbot is document-based today.
- Mention that live data would need a future backend API or database tool.

When the user asks about incomplete modules:

- State that the module is **In development**.
- Separate existing UI/demo capability from production-ready capability.

## Security And Access

For local development, a direct frontend-to-n8n webhook is acceptable.

For shared or public environments, improve this:

- Put the webhook behind a backend proxy, or
- Protect the webhook with authentication and environment-specific access rules.

Reason:

- A public unauthenticated webhook is easy to abuse.
- It is harder to rate-limit, log, and validate centrally.

## Logging And Observability

Current implementation:

- `public.chatbot_question_logs` stores unanswered/low-confidence chatbot cases.
- The active n8n chat workflow inserts a log when `confidence` is `low`, `status` is `degraded`, retrieval fails, or generation fails.
- Logging is best-effort: a failed log insert must not block the chatbot response.
- The log stores question, reply, role, path, page scope, confidence, retrieval count, sources, next actions, errors, and review fields.

The chatbot should log at least:

- question text
- role
- pathname
- selected workflow
- latency
- model/provider errors
- retrieval result count
- low-confidence answers
- unanswered question themes

Why this matters:

- Helps improve the docs and prompts.
- Shows which workflows confuse users most often.
- Makes production support easier.

## Ingestion And Update Strategy

Minimum acceptable process:

- Re-run ingestion every time the chatbot docs change.

Better process:

- Track doc updates in Git.
- Re-export n8n workflow JSON after edits.
- Add a repeatable ingestion workflow that can be triggered whenever docs change.

## Cost Control Strategy

If the team wants to stay as free as possible:

- Use n8n self-hosted.
- Use Ollama for local chat and embeddings.
- Use Supabase pgvector if already covered by the existing project setup.
- Keep prompts compact.
- Keep chunk size efficient.
- Use retrieval before generation instead of long direct prompts.

## Versioning Rules

The following files should be committed to the repository:

- exported n8n workflow JSON files
- prompt notes if separated
- schema/setup docs for vector store
- knowledge base markdown files

Recommended workflow file names:

- `n8n/workflows/chatbot-ingest.json`
- `n8n/workflows/chatbot-chat.json`

## Suggested Operational Checklist

Before calling the chatbot production-ready, confirm:

- n8n workflow is exported and versioned.
- Knowledge docs are current.
- Retrieval returns relevant chunks.
- Answers decline gracefully when context is missing.
- Sources are available in the response.
- Low-confidence answers can be monitored.
- Webhook access is protected in non-local environments.
- Re-ingestion is repeatable.
