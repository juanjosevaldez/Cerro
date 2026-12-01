// Service worker registration, "update available" toast, and install hints (Kai, pwa-mobile-engineer).
// Android/Chromium: stash beforeinstallprompt and show our own button. iOS: no prompt exists, show Share hint once.
import { t } from "./copy.ts";

export function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const toast = document.getElementById("update-toast");
      const region = document.getElementById("update-status");   // persistent live region, in the initial HTML
      const toastText = document.getElementById("update-text");
      const reloadButton = document.getElementById("update-reload");
      // Reload only after the user asked for the update. The first install also fires controllerchange
      // (clients.claim), and that must not reload the page under the user.
      let userAskedForUpdate = false;
      const showToast = (worker: ServiceWorker) => {
        if (!toast || !navigator.serviceWorker.controller) return;   // first install: nothing to update
        if (toastText) toastText.textContent = t("update.available");
        if (reloadButton) reloadButton.textContent = t("update.reload");
        toast.hidden = false;
        // Inject the text after the region exists so screen readers announce it reliably.
        if (region) region.textContent = t("update.available");
        reloadButton?.addEventListener("click", () => {
          userAskedForUpdate = true;
          worker.postMessage({ type: "SKIP_WAITING" });
        }, { once: true });
      };
      if (reg.waiting) showToast(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => { if (w.state === "installed") showToast(w); });
      });
      let reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (userAskedForUpdate && !reloaded) { reloaded = true; location.reload(); }
      });
    } catch { /* SW is an enhancement; the app works without it */ }
  });
}

type BeforeInstallPromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
const DISMISS_KEY = "beachday.install.dismissed";

export function isStandalone(): boolean {
  return matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function isIos(ua = navigator.userAgent): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

/** Show the install card after the user has seen a forecast (web.dev: prompt when engaged, not on first paint). */
export function setupInstallHint(): { onEngaged(): void } {
  const card = document.getElementById("install");
  const text = document.getElementById("install-text");
  const button = document.getElementById("install-button") as HTMLButtonElement | null;
  const heading = document.getElementById("install-title");
  const dismiss = document.getElementById("install-dismiss");
  if (heading) heading.textContent = t("install.heading");
  if (dismiss) dismiss.textContent = t("button.dismiss");
  if (button) button.textContent = t("button.install");
  /** Hide the card and move focus to the page, so it doesn't land on a hidden control (WCAG 2.4.3). */
  const hideCard = () => {
    if (card) card.hidden = true;
    const target = document.getElementById("beach") ?? document.getElementById("main");
    if (target) { if (target.id === "main") target.tabIndex = -1; target.focus(); }
  };
  let deferred: BeforeInstallPromptEvent | null = null;
  let engaged = false;
  const dismissed = () => { try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; } };
  const show = () => {
    if (!card || !text || !engaged || isStandalone() || dismissed()) return;
    if (deferred && button) { text.textContent = t("install.android"); button.hidden = false; card.hidden = false; }
    else if (isIos()) { text.textContent = t("install.ios"); card.hidden = false; }
  };
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as BeforeInstallPromptEvent; show(); });
  button?.addEventListener("click", async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice.catch(() => undefined);
    deferred = null; hideCard();
  });
  document.getElementById("install-dismiss")?.addEventListener("click", () => {
    try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ }
    hideCard();
  });
  window.addEventListener("appinstalled", () => { if (card) card.hidden = true; });
  return { onEngaged() { engaged = true; show(); } };
}

/** The phone nav is one row that scrolls sideways: keep a keyboard-focused link fully in view. */
export function setupNavFocus(): void {
  for (const a of document.querySelectorAll<HTMLElement>(".nav a")) {
    a.addEventListener("focus", () => a.scrollIntoView({ block: "nearest", inline: "nearest" }));
  }
}
