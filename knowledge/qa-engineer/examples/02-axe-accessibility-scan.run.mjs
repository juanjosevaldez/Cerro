// Example 2: WCAG A/AA scan with axe-core in a real browser. A good day card passes; a bad one
// (colour-only verdict, unlabeled input, low contrast, tiny target) is caught.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium, devices } from "../../playwright.mjs";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function scan(page, html) {
  await page.setContent(html);
  await page.addScriptTag({ path: axePath });
  return page.evaluate((tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } }), TAGS);
}

const GOOD = `<!doctype html><html lang="en"><head><title>Today</title></head><body><main>
  <h1>South Beach</h1>
  <article aria-labelledby="v"><h2 id="v">☀️ <span>Great beach day</span></h2>
    <p style="color:#1d1d1f;background:#fff">Best 9 am–12 pm. Calm 1 ft waves, 78 °F water.</p></article>
  <label for="beach">Beach</label><select id="beach"><option>South Beach</option></select>
  <button style="min-width:44px;min-height:44px">Refresh</button>
</main></body></html>`;

const BAD = `<!doctype html><html lang="en"><head><title>Today</title></head><body><main>
  <h1>South Beach</h1>
  <div style="width:40px;height:40px;background:#2e7d32"></div>
  <p style="color:#bbb;background:#fff">Best 9 am–12 pm.</p>
  <input type="text">
  <a href="#" style="display:inline-block;width:12px;height:12px;line-height:12px;font-size:8px">x</a>
  <a href="#" style="display:inline-block;width:12px;height:12px;line-height:12px;font-size:8px">y</a>
</main></body></html>`;

const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
  const good = await scan(page, GOOD);
  assert.deepEqual(good.violations.map((v) => v.id), []);
  const bad = await scan(page, BAD);
  const ids = bad.violations.map((v) => v.id).sort();
  for (const expected of ["color-contrast", "label", "target-size"]) assert.ok(ids.includes(expected), `expected ${expected} in ${ids}`);
  // Note: axe accepts a placeholder as an accessible name, so <input placeholder="Search"> alone is NOT flagged;
  // our design rule still requires a visible <label>. Review catches that, not axe.
  // Note: axe cannot see that the green square was meant as a "verdict" (colour alone, WCAG 1.4.1):
  // that is why the manual checklist and design review still matter.
  console.log("ok: good page 0 violations; bad page caught:", ids.join(", "));
} finally {
  await browser.close();
}
