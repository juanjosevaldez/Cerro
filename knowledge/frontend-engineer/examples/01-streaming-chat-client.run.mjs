// Example 1: the chat UI reads a real streamed response (chunks split mid-event), shows text safely,
// and announces only once in a polite live region that exists in the initial markup.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { chromium } from "../../playwright.mjs";

const client = readFileSync(new URL("./sse-client.js", import.meta.url), "utf8");
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Chat</title></head><body>
<div id="log" aria-label="Conversation"></div><p id="status" role="status" aria-live="polite"></p>
<script type="module">
${client}
const log = document.querySelector("#log"), status = document.querySelector("#status");
const bubble = document.createElement("p"); log.append(bubble);
let announced = 0;
new MutationObserver(() => announced++).observe(status, { childList: true, characterData: true, subtree: true });
await readChat("/api/agents/chat", { agent: "beach-conditions-analyst", messages: [] }, {
  onText: (t) => { bubble.textContent += t; },                       // textContent: model output is untrusted
  onDone: () => { status.textContent = "Reply from beach-conditions-analyst is complete."; },
});
window.__result = { text: bubble.textContent, html: bubble.innerHTML, announced };
</script></body></html>`;

// Server streams SSE in awkward pieces with pauses, the way networks deliver it.
const frames = ['event: text\ndata: {"delta":"Saturday looks "}\n\n', 'event: ping\ndata: {}\n\n',
  'event: text\ndata: {"delta":"great <img src=x onerror=alert(1)> at Delray."}\n\n', 'event: done\ndata: {"stop_reason":"end_turn"}\n\n'];
const wire = frames.join("");
const server = createServer((req, res) => {
  if (req.url === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(PAGE); }
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
  const pieces = [wire.slice(0, 20), wire.slice(20, 61), wire.slice(61, 140), wire.slice(140)];   // split mid-event
  let i = 0; const t = setInterval(() => { res.write(pieces[i++]); if (i === pieces.length) { clearInterval(t); res.end(); } }, 30);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__result);
  const r = await page.evaluate(() => window.__result);
  assert.equal(r.text, "Saturday looks great <img src=x onerror=alert(1)> at Delray.");
  assert.ok(!r.html.includes("<img"), "markup must be escaped, not rendered");
  assert.equal(r.announced, 1);                                        // one announcement, not one per token
  assert.equal(await page.locator("img").count(), 0);
  console.log("ok: split SSE frames parsed, untrusted text escaped, one polite announcement");
} finally { await browser.close(); server.close(); }
