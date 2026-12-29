const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const createApp = require("./server");

async function start(t, send) {
  const server = createApp({ apiKey: "test-only", send }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  return {
    url,
    chat: (body, origin = "https://ronpicard.github.io") => fetch(url + "/chat", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify(body),
    }),
  };
}
const question = { messages: [{ role: "user", content: "How does UCI work?" }] };

test("returns a grounded response and controls provider parameters", async t => {
  let payload;
  const { chat, url } = await start(t, async (_, options) => {
    payload = JSON.parse(options.body);
    return Response.json({ choices: [{ message: { content: "Example" } }] });
  });
  assert.equal((await (await fetch(url + "/health")).json()).status, "ok");
  const result = await chat({ ...question, model: "other", max_tokens: 5000 });
  assert.equal(result.headers.get("access-control-allow-origin"), "https://ronpicard.github.io");
  assert.equal(payload.max_tokens, 256);
  assert.notEqual(payload.model, "other");
  assert.match(payload.messages[0].content, /uci\.cpp/i);
  const body = await result.json();
  assert.equal(body.completion.choices[0].message.content, "Example");
  assert.equal(body.retrieved.length, 3);
});

test("rejects invalid requests and throttles repeated calls before contacting Mistral", async t => {
  let calls = 0;
  const { chat } = await start(t, () => { calls++; });
  assert.equal((await chat(question, "https://example.org")).status, 403);
  assert.equal((await chat({ messages: [{ role: "system", content: "x" }] })).status, 400);
  assert.equal((await chat({ messages: [{ role: "user", content: "a".repeat(2001) }] })).status, 400);
  assert.equal((await chat({ text: "a".repeat(66000) })).status, 413);
  for (let i = 0; i < 9; i++) assert.equal((await chat({})).status, 400);
  assert.equal((await chat(question)).status, 429);
  assert.equal(calls, 0);
});

test("does not relay provider errors", async t => {
  const log = t.mock.method(console, "error", () => {});
  const { chat } = await start(t, async () => Response.json({ message: "private details" }, { status: 401 }));
  const res = await chat(question);
  assert.equal(res.status, 502);
  assert.doesNotMatch(await res.text(), /private details/);
  assert.deepEqual(log.mock.calls[0].arguments, ["Chat provider failed:", 401, "authentication"]);
});
