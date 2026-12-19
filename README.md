# rwt_chat

A mini ChatGPT: a Next.js 16 frontend, an Express 5 API that talks to the LLM,
and PostgreSQL 17 for storage. Replies stream token by token.

## Run

1. Copy `.env.example` to `.env` and fill in `ANTHROPIC_API_KEY`.
2. `docker compose up --build`
3. Open http://localhost:3000

## How it works

Browser -> Next.js (:3000) -> Express (:3001) -> Anthropic API
                                   |
                              PostgreSQL

- The API key lives only in the Express container. The browser calls `/api/...`,
  and Next.js forwards it to Express (`rewrites` in `web/next.config.ts`).
- `POST /conversations/:id/messages` saves the user message, loads the history,
  trims it, streams the reply as Server-Sent Events (`token`, `error`, `done`),
  then saves the reply and logs token usage in `usage_logs`.
- Conversations and messages are stored in PostgreSQL. Each conversation has
  its own system prompt, sent in the `system` field of every request.

## Context handling

Strategy: **trim**. Before each request we keep the most recent messages that
fit in a token budget (20,000 tokens, estimated at about 4 characters per
token) and drop the oldest ones.

Why trim and not summarise: it is free, instant and predictable, while
summarising costs an extra LLM call per request and can lose or distort
details. The trade-off is that very old messages are forgotten by the model
(they stay in the database and on screen).

## Error handling

Provider errors are converted to clear messages and sent as an SSE `error`
event: 429 (rate limit), timeout (60 s) and 5xx/outage. The server does not crash.

## Token usage

Every request logs `[usage] conv=... model=... in=... out=...` and inserts a
row in the `usage_logs` table.
