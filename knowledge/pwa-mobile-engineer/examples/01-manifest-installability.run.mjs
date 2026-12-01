// Example 1: check the manifest and icons against MDN's Chromium installability criteria,
// and confirm the server sends the right content type.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { serve } from "./serve.mjs";

const app = new URL("./app/", import.meta.url).pathname;
const m = JSON.parse(readFileSync(app + "manifest.webmanifest", "utf8"));

assert.ok(m.name || m.short_name, "name or short_name");
assert.ok(m.start_url, "start_url");
assert.ok(m.display || m.display_override, "display or display_override");
assert.notEqual(m.prefer_related_applications, true);
const png = (src) => { const b = readFileSync(app + src.replace(/^\//, "")); assert.equal(b.toString("ascii", 1, 4), "PNG"); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
for (const size of ["192x192", "512x512"]) {
  const icon = m.icons.find((i) => i.sizes === size && (i.purpose ?? "any").includes("any"));
  assert.ok(icon, `needs a ${size} icon`);
  assert.equal(png(icon.src), size, `${icon.src} real pixel size`);   // declared size must match the file
}
assert.ok(m.icons.some((i) => i.purpose === "maskable"), "maskable icon for Android adaptive icons");

const html = readFileSync(app + "index.html", "utf8");
assert.match(html, /<link rel="manifest" href="\/manifest.webmanifest">/);
assert.match(html, /<link rel="apple-touch-icon"/);                  // iOS prefers this over manifest icons
assert.match(html, /viewport-fit=cover/);

const s = await serve(app);
const res = await fetch(s.url + "/manifest.webmanifest");
assert.equal(res.headers.get("content-type"), "application/manifest+json");
await s.close();
console.log("ok: manifest meets Chromium installability criteria; icons are real 192/512 PNGs");
