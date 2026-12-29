const express = require("express");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
const fs = require("node:fs");
const path = require("node:path");
const buildSearch = require("./retrieve");

const origins = ["https://ronpicard.github.io"];
if (!process.env.RENDER && process.env.NODE_ENV !== "production") {
  origins.push("http://localhost:3000", "http://127.0.0.1:3000");
}

// Do not log response bodies, which may include user text or credentials.
function providerFailure(status, details) {
  const message = typeof details?.message === "string" ? details.message : "";
  if (status === 401) return "authentication";
  if (/quota|billing|credit|spending/i.test(message) || status === 402) return "quota";
  if (/model/i.test(message) || status === 404) return "model";
  if (status === 403) return "access";
  if (status === 429) return "rate limit";
  return status >= 500 ? "provider" : "request";
}

function createApp({ apiKey = process.env.MISTRAL_API_KEY?.trim(), send = fetch } = {}) {
  const retrieve = buildSearch(JSON.parse(fs.readFileSync(path.join(__dirname, "stockfish_docs.json"), "utf8")));
  const app = express();
  app.disable("x-powered-by");
  if (process.env.RENDER) app.set("trust proxy", 1);
  app.use(cors({ origin: origins, methods: ["GET", "POST"], allowedHeaders: ["Content-Type"] }));
  app.get("/", (_, res) => res.send("✅ Stockfish LLM backend is running!"));
  app.get("/health", (_, res) => {
    res.set("Cache-Control", "no-store").json({
      status: "ok",
      revision: process.env.RENDER_GIT_COMMIT || "local",
    });
  });

  app.post("/chat", (req, res, next) => {
    const origin = req.get("Origin");
    if (origin && !origins.includes(origin)) return res.sendStatus(403);
    if (!req.is("application/json")) return res.sendStatus(415);
    next();
  }, rateLimit({ windowMs: 60000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false }),
  express.json({ limit: "64kb", inflate: false }), async (req, res) => {
    const messages = req.body?.messages;
    if (!Array.isArray(messages) || !messages.length || messages.length > 12 ||
        messages.at(-1)?.role !== "user" ||
        messages.some(m => !["user", "assistant"].includes(m?.role) ||
          typeof m.content !== "string" || !m.content.trim() ||
          m.content.length > (m.role === "user" ? 2000 : 6000))) {
      return res.status(400).json({ error: "Invalid chat history" });
    }
    if (!apiKey) return res.status(503).json({ error: "Chat is unavailable" });
    const retrieved = retrieve(messages.at(-1).content);
    const context = "Answer questions about Stockfish. Cite relevant source paths and line numbers. " +
      "If these excerpts are insufficient, say so.\n\n" + retrieved.join("\n\n");
    try {
      const response = await send("https://api.mistral.ai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        redirect: "error",
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          model: process.env.MISTRAL_MODEL || "mistral-small-latest",
          messages: [{ role: "system", content: context }, ...messages.map(({ role, content }) => ({ role, content }))],
          max_tokens: 256,
        }),
      });
      if (!response.ok) {
        const details = await response.json().catch(() => null);
        console.error("Chat provider failed:", response.status, providerFailure(response.status, details));
        return res.status(502).json({ error: "Chat provider unavailable" });
      }
      const content = (await response.json()).choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) throw new Error("Empty reply");
      res.set("Cache-Control", "no-store").json({
        retrieved, completion: { choices: [{ message: { role: "assistant", content } }] },
      });
    } catch (err) {
      console.error("Chat provider failed:", err.name);
      res.status(502).json({ error: "Chat provider unavailable" });
    }
  });
  app.use((err, req, res, next) => {
    const status = [400, 413, 415].includes(err.status) ? err.status : 500;
    res.status(status).json({ error: status === 500 ? "Internal error" : "Invalid request" });
  });
  return app;
}

if (require.main === module) {
  const env = path.join(__dirname, ".env");
  if (fs.existsSync(env)) process.loadEnvFile(env);
  const port = Number(process.env.PORT || 8000);
  createApp().listen(port, "0.0.0.0", () => console.log("Stockfish backend listening on", port));
}
module.exports = createApp;
