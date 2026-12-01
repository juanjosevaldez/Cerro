// Example 2: render the glass tab bar on a phone in light and dark, and verify the HIG/WCAG rules:
// glass only on navigation, labelled tabs, 44 px targets, reduced motion honoured, axe-clean.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium, devices } from "../../playwright.mjs";

const url = new URL("./tab-bar.html", import.meta.url).href;
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const browser = await chromium.launch();
try {
  for (const colorScheme of ["light", "dark"]) {
    const page = await (await browser.newContext({ ...devices["iPhone 13"], colorScheme, reducedMotion: "reduce" })).newPage();
    await page.goto(url);
    const tabs = page.getByRole("navigation", { name: "Main" }).getByRole("link");
    assert.deepEqual(await tabs.allInnerTexts(), ["Today", "Week", "Compare", "Settings"]);     // HIG: include tab labels
    for (const box of await Promise.all((await tabs.all()).map((t) => t.boundingBox()))) {
      assert.ok(box.width >= 44 && box.height >= 44, `tab target ${box.width}x${box.height}`);   // HIG 44x44 pt
    }
    const styles = await page.evaluate(() => ({
      nav: getComputedStyle(document.querySelector("nav")).backdropFilter,
      card: getComputedStyle(document.querySelector(".card")).backdropFilter,
      transition: getComputedStyle(document.querySelector("nav a")).transitionDuration,
    }));
    assert.match(styles.nav, /blur\(20px\)/);       // glass on the functional layer
    assert.equal(styles.card, "none");              // never glass in the content layer
    assert.equal(styles.transition, "0s");          // reduced motion -> no animation
    await page.addScriptTag({ path: axePath });
    const res = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } }));
    assert.deepEqual(res.violations.map((v) => v.id), [], colorScheme);
    await page.screenshot({ path: new URL(`./out/tab-bar-${colorScheme}.png`, import.meta.url).pathname });
  }
  console.log("ok: glass tab bar passes in light and dark (screenshots in out/; reference copies in screenshots/)");
} finally {
  await browser.close();
}
