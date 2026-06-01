# n8n RAG Setup Guide

This guide explains how to run a local n8n instance for the in-app chatbot and connect it to the markdown knowledge base in `docs/chatbot-knowledge/*.md`.

## Goal

Build a chatbot that:

- Receives questions from the in-app FloatingChatbot.
- Retrieves relevant knowledge chunks from the markdown corpus.
- Answers in Indonesian or English based on user language.
- Returns a stable JSON response to the frontend.

Recommended local stack for a low-cost setup:

- n8n via Docker Compose.
- Ollama for local chat model and embeddings.
- Supabase pgvector for persistent vector storage.

## Local URLs And Paths

When using the repository Docker Compose setup:

- n8n UI: `http://localhost:5678`
- Backend API: `http://localhost:8000`
- Frontend UI: `http://localhost:5173`
- Chatbot knowledge path inside n8n container: `/data/chatbot-knowledge`

Important:

- The repository mounts `docs/chatbot-knowledge` into the n8n container as a read-only folder.
- In n8n file nodes, use `/data/chatbot-knowledge`, not the host machine path.

## Start n8n Locally From Zero

Prerequisites:

- Docker Desktop or Docker Engine is installed.
- Docker Compose is available.
- The repository has a frontend `.env` file with `VITE_CHATBOT_WEBHOOK_URL`.

Recommended steps:

1. Copy `.env.example` to `.env` if you do not have a local env file yet.
2. Make sure this frontend variable exists:

```text
VITE_CHATBOT_WEBHOOK_URL=http://localhost:5678/webhook/chatbot-help
```

3. Start the stack:

```bash
docker compose up -d n8n
```

If you want the app stack too:

```bash
docker compose up -d frontend backend optimization-worker n8n
```

4. Open `http://localhost:5678`.
5. Complete the first n8n owner setup screen.
6. Confirm the n8n editor opens successfully.

If the page does not open:

- Check `docker compose ps`.
- Check `docker compose logs n8n`.
- Confirm port `5678` is not used by another app.

## Frontend Webhook Contract

The frontend sends:

```json
{
  "message": "How do I assign a driver?",
  "role": "admin",
  "pathname": "/admin/route/123",
  "pageScope": "admin_route_detail",
  "pageLabel": "Admin Route Detail",
  "pageHint": "Focus on route detail review, driver recommendations, and assign driver actions.",
  "language": "id"
}
```

Fields:

- `message`: user question.
- `role`: current app role such as admin, driver, vendor, or procurement.
- `pathname`: current frontend route.
- `pageScope`: normalized page context such as `admin_route_detail` or `driver_dashboard`.
- `pageLabel`: readable page name for the assistant prompt.
- `pageHint`: short operational hint about what the current page is mainly used for.
- `language`: current UI language.

## Recommended Webhook Response

Minimum response supported today:

```json
{
  "reply": "Buka Route Detail, pilih driver aktif, lalu assign driver ke route."
}
```

Recommended production-shaped response:

```json
{
  "reply": "Buka Route Detail, review route, lalu assign driver aktif yang tidak bentrok.",
  "sources": [
    {
      "file": "03-admin-workflows.md",
      "section": "Route Detail And Assign Driver"
    }
  ],
  "confidence": "high"
}
```

Current frontend definitely reads:

- plain text response
- `{ "reply": "..." }`
- `{ "text": "..." }`
- `{ "output": "..." }`

`sources` and `confidence` are recommended for future UI improvements and debugging even if they are not rendered yet.

## Recommended Local Free Architecture

Recommended path if the goal is low cost:

```text
Frontend Chatbot
→ n8n Webhook
→ Retriever
→ Ollama Chat Model
→ Respond to Webhook
```

For ingestion:

```text
n8n Manual Trigger
→ Read markdown files from /data/chatbot-knowledge
→ Extract metadata
→ Split text into chunks
→ Create embeddings with Ollama
→ Insert chunks into Supabase pgvector
```

Why this stack fits the repository:

- Supabase is already part of the app architecture.
- Ollama can run locally without paid API calls.
- n8n gives a visual workflow layer for ingestion, chat, logging, and future tools.

## Ollama Setup Notes

Ollama is optional for opening n8n, but needed if the chatbot must stay free and run local models.

Typical local flow:

1. Install Ollama on the machine that runs n8n.
2. Start Ollama.
3. Pull the chat model you want.
4. Pull the embedding model you want.
5. In n8n, create:
   - an Ollama Chat Model credential
   - an Ollama Embeddings credential

Example local Ollama endpoint:

```text
http://host.docker.internal:11434
```

If `host.docker.internal` does not work in your environment, use the host machine IP that the n8n container can reach.

## Supabase pgvector Notes

For a persistent RAG store, prefer Supabase pgvector over the simple in-memory vector store.

Benefits:

- Persistent data across restarts.
- Better fit with the current app stack.
- Easier future expansion for metadata filtering and analytics.

Recommended metadata per chunk:

- `file_name`
- `source_path`
- `section`
- `topic`
- `module_status`
- `role_scope`
- `language`

Important:

- The chatbot still should not claim it has live operational data unless a live database or API tool is added separately.
- Vector search over documentation is not the same as querying the current production database state.

## Ingest Workflow

Suggested n8n ingest workflow:

```text
Manual Trigger
→ Read files from /data/chatbot-knowledge/*.md
→ Extract text
→ Normalize metadata
→ Recursive Character Text Splitter
→ Ollama Embeddings
→ Supabase Vector Store Insert Documents
```

### Ingest Steps

1. Use Manual Trigger for initial local testing.
2. Read all markdown files from `/data/chatbot-knowledge`.
3. Extract plain text content.
4. Add metadata:
   - file name
   - source path
   - topic
   - module status
   - role scope
   - language
5. Split text into chunks.
6. Generate embeddings.
7. Insert documents into the vector store.

### Suggested Chunk Settings

Recommended:

- Chunk size: 700-1000 characters.
- Chunk overlap: 100-150 characters.

Why:

- Small enough for focused retrieval.
- Large enough to preserve workflow context.
- Overlap helps keep headings and answer context together.

### Suggested Metadata Extraction Rules

Practical conventions:

- `topic`: derive from file name or section heading such as `driver`, `admin`, `osrm`, `troubleshooting`, `faq`.
- `module_status`: use `production`, `prototype`, or `in_development`.
- `role_scope`: use `admin`, `driver`, `vendor`, `procurement`, or `global`.
- `language`: use `id`, `en`, or `mixed`.

This metadata helps retrieval feel smarter without paying for extra tools.

## Chat Workflow

Suggested n8n chat workflow:

```text
Webhook
→ Validate body.message
→ Set fields: question, role, pathname, pageScope, pageLabel, pageHint, language
→ Retrieve top knowledge chunks
→ Build answer prompt
→ Ollama Chat Model
→ Format JSON response
→ Respond to Webhook
```

Alternative agent-style flow:

```text
Webhook
→ Set fields
→ AI Agent
   → Chat Model
   → Vector Store Retriever Tool
→ Respond to Webhook
```

### Retrieval Guidance

Use `role`, `pathname`, `pageScope`, `pageHint`, and `language` as extra prompt context:

```text
User role: {{$json.role}}
Current path: {{$json.pathname}}
Current page scope: {{$json.pageScope}}
Current page hint: {{$json.pageHint}}
Language: {{$json.language}}
Question: {{$json.message}}
```

This helps the model answer differently for admin versus driver questions and also distinguish between admin pickup, admin route optimization, and admin route detail contexts.

Recommended retrieval behavior:

- Prefer chunks with matching `role_scope`.
- Prefer chunks that match the current page workflow, such as route detail versus pickup data.
- Prefer troubleshooting chunks when the question sounds like an error report.
- Prefer FAQ chunks for short direct questions.
- Prefer workflow chunks for how-to questions.
- Down-rank vendor and procurement chunks unless the question is explicitly about those modules.

## System Prompt Suggestion

Use a prompt like:

```text
You are Waste4Change Assistant.
Answer only from retrieved knowledge base context.
Use Indonesian if the user's language is id or the question is in Indonesian.
If the answer is not in the knowledge base, say you do not have that information.
Do not invent unfinished features.
Vendor and procurement modules are In development unless the context says otherwise.
Driver map progress is manual/event-based after Confirm Pickup, not live GPS.
The chatbot cannot query live database data unless a database or API tool is provided.
If the answer depends on service date, route status, assignment, or approval state, tell the user to check those fields.
Keep answers concise, practical, and operational.
```

## Recommended Fallback Behavior

If context is weak or missing:

- Say the information is not available in the knowledge base.
- Do not guess.
- Suggest the most relevant next check, such as service date, assignment state, route status, or admin review.

If the question is about vendor or procurement:

- Explicitly mention that those modules are still **In development** if the retrieved context shows prototype status.

If the question asks for live data:

- State that the chatbot currently explains workflow and troubleshooting only.
- Do not pretend to know current route count, real assigned driver, or latest database status.

## Versioning Workflows In The Repo

The workflows should be exported from n8n and committed into the repository.

Recommended paths:

- `n8n/workflows/chatbot-ingest.json`
- `n8n/workflows/chatbot-chat.json`

Reason:

- Workflow logic becomes reviewable.
- Team members can import the same flow.
- Changes to prompts, retrievers, and response shape become trackable.

## Suggested Maintenance

Update or re-run ingestion when:

- `docs/chatbot-knowledge/*.md` changes.
- Routes or pages change.
- Backend endpoints change.
- Driver flow changes.
- OSRM behavior changes.
- Vendor or procurement status changes.
- The chatbot adds live tools later.

Recommended operational habit:

- Re-export workflow JSON after every meaningful n8n workflow edit.
- Re-ingest the docs after knowledge file changes.
