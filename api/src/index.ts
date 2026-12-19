import express from "express";
import { pool, initDb } from "./db.js";
import { conversationsRouter } from "./conversations.js";
import { chatRouter } from "./chat.js";
import { createAnthropicProvider } from "./llm.js";

const app = express();

// Parse JSON request bodies
app.use(express.json());

// Health check: confirms the API can reach PostgreSQL
app.get("/health", async (_req, res) => {
  const { rows } = await pool.query("SELECT now() AS now");
  res.json({ ok: true, dbTime: rows[0].now });
});

app.use("/conversations", conversationsRouter);

// Real LLM provider; needs ANTHROPIC_API_KEY in .env
app.use("/conversations", chatRouter(createAnthropicProvider()));

// Global error handler: Express 5 forwards errors from async handlers here.
// It must stay after all routes.
app.use(
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  },
);

const port = Number(process.env.PORT ?? 3001);

// Create tables first, then start accepting requests
await initDb();
app.listen(port, () => console.log(`API listening on ${port}`));