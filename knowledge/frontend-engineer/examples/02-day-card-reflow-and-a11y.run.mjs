// Example 2: render day cards from DayResult data at 320 px and at 200% text size: no horizontal
// page scroll (WCAG 1.4.10), axe-clean, verdict readable as text, hostile strings shown as text.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "../../playwright.mjs";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const mod = readFileSync(new URL("./day-card.js", import.meta.url), "utf8");
const days = [
  { date: "2026-12-01", verdict: "great", score: 92, bestWindow: { start: "09:00", end: "12:00" }, reasons: ["Mostly cloudy"], uvAdvice: "UV 4 – protection needed. Shade late morning to mid-afternoon, SPF 15+, hat and sunglasses." },
  { date: "2026-12-02", verdict: "no-go", score: 0, bestWindow: null, reasons: ["Thunderstorms likely after 2 pm", "<b>bold?</b>"], uvAdvice: "UV 5 – protection needed." },
];
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Week</title><style>
 body{margin:0;font:1.0625rem/1.4 system-ui,sans-serif;color:#1d1d1f;background:#f5f1e8}
 main{padding:16px} .day-card{background:#fff;border-radius:22px;padding:16px;margin-bottom:12px;overflow-wrap:anywhere}
 .day-card[data-verdict="great"] h2{border-left:6px solid #1f7a3a;padding-left:8px}
 .day-card[data-verdict="no-go"] h2{border-left:6px solid #3a3a3c;padding-left:8px}
</style></head><body><main><h1>South Beach this week</h1><div id="list"></div></main>
<script type="module">${mod}
const days = ${JSON.stringify(days)};
for (const d of days) document.querySelector("#list").append(dayCard(d, "South Beach"));
window.__ready = true;</script></body></html>`;

const browser = await chromium.launch();
try {
  for (const fontScale of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
    await page.setContent(PAGE);
    await page.waitForFunction(() => window.__ready);
    if (fontScale === 2) await page.addStyleTag({ content: "html{font-size:200%}" });   // simulate 200% text
    const { scrollW, clientW } = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
    assert.ok(scrollW <= clientW, `horizontal scroll at ${fontScale * 100}%: ${scrollW} > ${clientW}`);
    const headings = await page.getByRole("heading", { level: 2 }).allInnerTexts();
    assert.deepEqual(headings.map((h) => h.replace(/^\S+\s/, "")), ["South Beach: Great beach day", "South Beach: Not a beach day"]);
    assert.equal(await page.locator("b").count(), 0);                       // "<b>bold?</b>" rendered as text
    await page.addScriptTag({ path: axePath });
    const res = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } }));
    assert.deepEqual(res.violations.map((v) => v.id), [], `axe at ${fontScale * 100}%`);
    await page.close();
  }
  console.log("ok: day cards reflow at 320 px and 200% text, axe-clean, verdict as text, no HTML injection");
} finally { await browser.close(); }
