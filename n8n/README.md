# n8n Workspace

This folder is reserved for versioned n8n assets for the in-app chatbot.

Recommended contents:

- `workflows/chatbot-ingest.json`
- `workflows/chatbot-chat.json`

Suggested team workflow:

1. Build or update the workflow in the n8n UI.
2. Export the workflow as JSON.
3. Save the JSON file into `n8n/workflows/`.
4. Commit the exported workflow together with any related knowledge base updates.

Why this matters:

- Workflow logic becomes reviewable in Git.
- Teammates can import the same workflow without rebuilding it from memory.
- Prompt changes, retriever changes, and response schema changes stay traceable.
