// One-off: render the app icons as real PNGs with Playwright (already generated; kept for reproducibility).
import { chromium } from "../../playwright.mjs";
const browser = await chromium.launch();
for (const [file, size, pad] of [["icon-192.png", 192, 0], ["icon-512.png", 512, 0], ["maskable-512.png", 512, 0.1]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<body style="margin:0"><div style="width:${size}px;height:${size}px;background:#0b6e99;display:grid;place-items:center">
    <div style="width:${size * (0.6 - pad)}px;height:${size * (0.6 - pad)}px;border-radius:50%;background:#ffd166"></div></div></body>`);
  await page.screenshot({ path: new URL(`./app/icons/${file}`, import.meta.url).pathname });
  await page.close();
}
await browser.close();
