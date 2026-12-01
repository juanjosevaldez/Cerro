// App shell logic: register the service worker, show the forecast, and offer install the right way per platform.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");

async function showForecast() {
  const res = await fetch("/data/forecast.json");      // in production: Open-Meteo URLs
  const data = await res.json();
  document.querySelector("#verdict").textContent = `${data.beach}: ${data.verdict}`;
  document.querySelector("#stale").hidden = res.headers.get("x-from-cache") !== "1";
}
showForecast().catch(() => { document.querySelector("#verdict").textContent = "Can't load the forecast."; });

// Android / Chromium: keep the event and show our own button (web.dev pattern).
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.querySelector("#install").hidden = false;
});
document.querySelector("#install").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  window.__installOutcome = outcome;
  deferredPrompt = null;
  document.querySelector("#install").hidden = true;
});

// iOS / iPadOS: no beforeinstallprompt -> show manual instructions once, only when not installed.
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let dismissed = false;
try { dismissed = localStorage.getItem("ios-hint-dismissed") === "1"; } catch {}
document.querySelector("#ios-hint").hidden = !(isIOS && !standalone && !dismissed);
