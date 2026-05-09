# n8n RAG Setup Guide

This guide explains how to use `docs/chatbot-knowledge/*.md` as a knowledge base for an n8n RAG chatbot.

## Goal

Build an n8n chatbot that receives questions from the in-app FloatingChatbot, retrieves relevant markdown knowledge chunks, asks a chat model to answer, and returns:

```json
{
  "reply": "answer text"
}
```

## Expected Frontend Webhook Body

The frontend sends:

```json
{
  "message": "How do I assign a driver?",
  "role": "admin",
  "pathname": "/admin/route/123",
  "language": "id"
}
```

Fields:

- `message`: user question.
- `role`: current user role, such as admin, driver, vendor, procurement.
- `pathname`: current frontend route.
- `language`: current UI language.

## Expected Webhook Response

Recommended:

```json
{
  "reply": "Buka Route Detail, pilih driver aktif, lalu assign driver ke route."
}
```

The frontend also supports:

- Plain text response.
- `{ "text": "..." }`
- `{ "output": "..." }`

## Ingest Workflow

Suggested n8n ingest workflow:

```text
Manual Trigger
→ Read files from docs/chatbot-knowledge/*.md
→ Extract text
→ Recursive Character Text Splitter
→ Embeddings
→ Simple Vector Store Insert Documents
```

### Ingest Steps

1. Use Manual Trigger for local ingestion.
2. Read all markdown files from `docs/chatbot-knowledge/*.md`.
3. Extract text content.
4. Add metadata:
   - file name
   - source path
   - topic if possible
5. Split text into chunks.
6. Generate embeddings.
7. Insert documents into vector store.

### Suggested Chunk Settings

Recommended:

- Chunk size: 700-1000 characters.
- Chunk overlap: 100-150 characters.

Why:

- Small enough for focused retrieval.
- Large enough to preserve workflow context.
- Overlap helps keep headings and answer context together.

## Chat Workflow

Suggested n8n chat workflow:

```text
Webhook
→ Validate body.message
→ Question and Answer Chain or AI Agent
→ Vector Store Retriever/Tool
→ Chat Model
→ Respond to Webhook
```

Alternative agent workflow:

```text
Webhook
→ Set fields: question, role, pathname, language
→ AI Agent
   → Chat Model
   → Vector Store Retriever Tool
→ Respond to Webhook
```

## System Prompt Suggestion

Use a prompt like:

```text
You are Waste4Change Assistant. Answer only from retrieved knowledge base context.
Use Indonesian if the user's language is id or the question is in Indonesian.
If the answer is not in the knowledge base, say you do not have that information.
Do not invent unfinished features.
Vendor and procurement modules are In development unless context says otherwise.
Driver map progress is manual/event-based after Confirm Pickup, not live GPS.
The chatbot cannot query live database data unless a database/API tool is provided.
Keep answers concise and practical.
```

## Retrieval Tips

Use role and pathname as extra context in the user prompt:

```text
User role: {{$json.role}}
Current path: {{$json.pathname}}
Language: {{$json.language}}
Question: {{$json.message}}
```

This helps the model answer differently for admin vs driver questions.

## Vector Store Options

### Simple Vector Store

Good for:

- Local demo.
- Quick testing.
- Small knowledge base.

Limitations:

- Not ideal for persistence.
- Not ideal for production.
- May need re-ingestion if n8n data resets.

### Production Alternatives

Use a persistent vector database for production:

- Supabase pgvector.
- Qdrant.
- Pinecone.
- Redis vector store.
- Weaviate.
- Postgres with vector extension.

Recommendation:

- For this app, Supabase pgvector can be a natural production option because the app already uses Supabase/Postgres.

## Handling Missing Or Bad Webhook Config

Frontend behavior:

- If `VITE_CHATBOT_WEBHOOK_URL` is missing, the UI shows: `Chatbot webhook is not configured.`

n8n checks:

- Confirm webhook path is correct.
- Confirm workflow is active for production webhook.
- Confirm CORS/network access from frontend to n8n.
- Restart frontend dev server after env changes.

## Handling Model Or Quota Errors

Common causes:

- Missing LLM credential in n8n.
- Wrong model name.
- Provider quota exhausted.
- Rate limit.
- Embedding model not configured.
- Vector store is empty.

Suggested response:

```json
{
  "reply": "Maaf, chatbot sedang tidak tersedia karena konfigurasi model atau kuota. Silakan coba lagi nanti atau hubungi admin."
}
```

## Important Limitations To Tell Users

- Chatbot answers from docs/RAG context.
- Chatbot cannot access live route counts, live assigned driver, or live database records unless a future database/API tool is connected.
- Vendor and procurement modules are In development.
- Driver map demo is manual/event-based, not live GPS.
- Backend location endpoint exists, but current driver UI does not send periodic GPS.

## Suggested Maintenance

Update these docs when:

- Routes/pages change.
- Backend endpoints change.
- Driver workflow changes.
- OSRM behavior changes.
- Vendor/procurement modules become production-ready.
- Chatbot gains live database/API tools.
