// One-off: render the app icons as PNGs with the pre-installed Playwright Chromium (kept for reproducibility).
// Usage: node scripts/make-icons.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
const icons = [["icon-192.png", 192, 0.6], ["icon-512.png", 512, 0.6], ["maskable-512.png", 512, 0.45], ["apple-touch-icon-180.png", 180, 0.6]];
for (const [file, size, sun] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<body style="margin:0"><div style="width:${size}px;height:${size}px;background:linear-gradient(#0a6b94 0 62%,#f5d9a3 62%);display:grid;place-items:center">
    <div style="width:${size * sun}px;height:${size * sun}px;border-radius:50%;background:#ffd166;box-shadow:0 0 0 ${size * 0.03}px rgba(255,255,255,.35)"></div></div></body>`);
  await page.screenshot({ path: new URL(`../public/icons/${file}`, import.meta.url).pathname });
  await page.close();
}
await browser.close();
console.log("icons written");
