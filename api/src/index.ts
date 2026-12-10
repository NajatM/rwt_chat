import express from "express";
import { pool, initDb } from "./db.js";

const app = express();
app.use(express.json());

app.get("/health", async (_req, res) => {
  const { rows } = await pool.query("SELECT now() AS now");
  res.json({ ok: true, dbTime: rows[0].now });
});

const port = Number(process.env.PORT ?? 3001);

await initDb();
app.listen(port, () => console.log(`API listening on ${port}`));