import { Router } from "express";
import { pool } from "./db.js";
import { trimToBudget } from "./context.js";
import { toUserError } from "./errors.js";
import type { ChatMessage, Provider } from "./llm.js";

const MAX_CONTEXT_TOKENS = 20000;

export function chatRouter(provider: Provider) {
  const router = Router();

  // POST /conversations/:id/messages   body: { content: string }
  router.post("/:id/messages", async (req, res) => {
    const id = Number(req.params.id);
    const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
    if (!Number.isInteger(id) || content === "") {
      res.status(400).json({ error: "Invalid id or empty message" });
      return;
    }

    const conv = await pool.query("SELECT system_prompt FROM conversations WHERE id = $1", [id]);
    if (conv.rowCount === 0) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    const system: string = conv.rows[0].system_prompt;

    // Save the user message first so it is never lost
    await pool.query(
      "INSERT INTO messages (conversation_id, role, content) VALUES ($1, 'user', $2)",
      [id, content],
    );

    // Load the history and trim it to fit the model's context window
    const history = await pool.query(
      "SELECT role, content FROM messages WHERE conversation_id = $1 ORDER BY id",
      [id],
    );
    const messages = trimToBudget(system, history.rows as ChatMessage[], MAX_CONTEXT_TOKENS);

    // SSE headers: keep the connection open and send events as they happen
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const send = (event: string, data: unknown) =>
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

    // Abort the provider call if the browser disconnects (stop button later)
    const controller = new AbortController();
    res.on("close", () => controller.abort());

    let reply = "";
    try {
      for await (const ev of provider.stream(system, messages, controller.signal)) {
        if (ev.type === "text") {
          reply += ev.text;
          send("token", { text: ev.text });
        } else {
          // Log token usage for every request
          console.log(
            `[usage] conv=${id} model=${provider.model} in=${ev.inputTokens} out=${ev.outputTokens}`,
          );
          await pool.query(
            "INSERT INTO usage_logs (conversation_id, model, input_tokens, output_tokens) VALUES ($1, $2, $3, $4)",
            [id, provider.model, ev.inputTokens, ev.outputTokens],
          );
        }
      }
      if (reply !== "") {
        await pool.query(
          "INSERT INTO messages (conversation_id, role, content) VALUES ($1, 'assistant', $2)",
          [id, reply],
        );
      }
      send("done", {});
    } catch (err) {
      console.error(err);
      send("error", toUserError(err));
    }
    res.end();
  });

  return router;
}