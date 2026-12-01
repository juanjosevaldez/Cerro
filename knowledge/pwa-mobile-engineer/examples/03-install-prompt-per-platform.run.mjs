// Example 3: install UX per platform. Android/Chromium: capture beforeinstallprompt and show our button.
// iPhone: no event exists, so show the Share -> Add to Home Screen hint instead.
import assert from "node:assert/strict";
import { chromium, devices } from "../../playwright.mjs";
import { serve } from "./serve.mjs";

const s = await serve(new URL("./app/", import.meta.url).pathname);
const browser = await chromium.launch();
try {
  // Android: simulate the browser deciding the app is installable.
  const android = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage();
  await android.goto(s.url);
  assert.equal(await android.locator("#install").isHidden(), true);   // nothing until the event fires
  await android.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true });
    e.prompt = () => { window.__prompted = true; };
    e.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });
    window.dispatchEvent(e);
    window.__defaultPrevented = e.defaultPrevented;
  });
  assert.equal(await android.evaluate(() => window.__defaultPrevented), true);   // mini-infobar suppressed
  await android.getByRole("button", { name: "Install app" }).click();
  await android.waitForFunction(() => window.__installOutcome === "accepted");
  assert.equal(await android.evaluate(() => window.__prompted), true);
  assert.equal(await android.locator("#ios-hint").isHidden(), true);

  // iPhone (Chromium engine with the iPhone 13 descriptor's user agent and viewport).
  const ios = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
  await ios.goto(s.url);
  await ios.getByText("Add to Home Screen").waitFor();
  assert.equal(await ios.locator("#install").isHidden(), true);
  const box = await ios.getByText("Add to Home Screen").boundingBox();
  assert.ok(box && box.x >= 16);                                      // respects the side padding
  console.log("ok: Android shows Install button via beforeinstallprompt; iPhone shows the Share-menu hint");
} finally {
  await browser.close();
  await s.close();
}
