import { Router } from "express";
import { pool } from "./db.js";

export const conversationsRouter = Router();

const DEFAULT_SYSTEM_PROMPT = "You are a helpful assistant.";

// List all conversations, newest first
conversationsRouter.get("/", async (_req, res) => {
  const { rows } = await pool.query(
    "SELECT id, title, system_prompt, created_at FROM conversations ORDER BY created_at DESC, id DESC",
  );
  res.json(rows);
});

// Create a new conversation with an optional title and system prompt
conversationsRouter.post("/", async (req, res) => {
  const title =
    typeof req.body?.title === "string" && req.body.title.trim() !== ""
      ? req.body.title.trim()
      : "New chat";
  const systemPrompt =
    typeof req.body?.system_prompt === "string" && req.body.system_prompt.trim() !== ""
      ? req.body.system_prompt.trim()
      : DEFAULT_SYSTEM_PROMPT;

  // Parameters ($1, $2) keep user input out of the SQL text (prevents SQL injection)
  const { rows } = await pool.query(
    "INSERT INTO conversations (title, system_prompt) VALUES ($1, $2) RETURNING *",
    [title, systemPrompt],
  );
  res.status(201).json(rows[0]);
});

// Get one conversation together with its messages
conversationsRouter.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const conv = await pool.query("SELECT * FROM conversations WHERE id = $1", [id]);
  if (conv.rowCount === 0) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  // Messages are returned in the order they were written
  const msgs = await pool.query(
    "SELECT id, role, content, created_at FROM messages WHERE conversation_id = $1 ORDER BY id",
    [id],
  );
  res.json({ ...conv.rows[0], messages: msgs.rows });
});

// Update the system prompt and/or the title of a conversation
conversationsRouter.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const systemPrompt =
    typeof req.body?.system_prompt === "string" ? req.body.system_prompt.trim() : null;
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : null;

  // COALESCE keeps the old value when the new one is NULL
  const { rows } = await pool.query(
    `UPDATE conversations
     SET system_prompt = COALESCE($1, system_prompt),
         title = COALESCE($2, title)
     WHERE id = $3
     RETURNING *`,
    [systemPrompt || null, title || null, id],
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  res.json(rows[0]);
});

// Delete a conversation (its messages are removed by ON DELETE CASCADE)
conversationsRouter.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const result = await pool.query("DELETE FROM conversations WHERE id = $1", [id]);
  if (result.rowCount === 0) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  res.status(204).end();
});