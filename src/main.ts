// Beach Day screen: pick a beach, see today's score with reasons and the next few days.
import beachesJson from "./data/beaches.json";
import type { Beach, DayResult } from "./scoring/types.ts";
import { scoreDay } from "./scoring/score.ts";
import { loadForecast, toDays, type LoadResult } from "./api/open-meteo.ts";
import { renderDays, renderToday } from "./ui/day-view.ts";
import { registerServiceWorker, setupInstallHint, setupNavFocus } from "./pwa.ts";
import { t } from "./copy.ts";

const beaches = beachesJson as Beach[];
const BEACH_KEY = "beachday.beach";
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const select = $<HTMLSelectElement>("beach");
const status = $("status");
const errorBox = $("error");
const todaySection = $("today");
const weekSection = $("week");
const install = setupInstallHint();
let last: LoadResult | null = null;

/** Today's date in Florida, whatever the device time zone is. */
export function floridaToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function agoText(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} ${min === 1 ? "minute" : "minutes"} ago`;
  const h = Math.round(min / 60);
  return `${h} ${h === 1 ? "hour" : "hours"} ago`;
}
function timeText(ts: number): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).format(new Date(ts)).toLowerCase();
}

for (const b of beaches) select.append(new Option(b.name, b.id));
let saved: string | null = null;
try { saved = localStorage.getItem(BEACH_KEY); } catch { /* private mode */ }
const fromUrl = new URLSearchParams(location.search).get("beach");
select.value = beaches.some((b) => b.id === fromUrl) ? fromUrl! : beaches.some((b) => b.id === saved) ? saved! : beaches[0]!.id;

function render(): boolean {
  if (!last) return false;
  const idx = beaches.findIndex((b) => b.id === select.value);
  const beach = beaches[idx];
  const weather = last.bundle.weather[idx];
  if (!beach || !weather) { showError(t("state.error")); return false; }
  const today = floridaToday();
  const days = toDays(weather, last.bundle.marine?.[idx]).filter((d) => d.date >= today);
  const results: DayResult[] = days.map((d, i) => scoreDay(d, beach, i));
  if (!results.length) { showError(t("state.error")); return false; }
  const first = results[0];
  if (!first) { showError(t("state.error")); return false; }
  renderToday(todaySection, first, beach.name, today);
  renderDays($("days"), results.slice(1), today);
  weekSection.hidden = results.length < 2;
  const age = Date.now() - last.bundle.fetchedAt;
  const time = timeText(last.bundle.fetchedAt);
  status.textContent = !navigator.onLine ? t("state.offline", { time })
    : last.stale ? t("state.stale", { time })
    : t("state.updated", { ago: agoText(age) });
  errorBox.hidden = true;   // a successful render clears an earlier error
  install.onEngaged();
  return true;
}

function showError(msg: string, focusRetry = false): void {
  errorBox.hidden = false;
  $("error-text").textContent = msg;
  status.textContent = "";
  todaySection.removeAttribute("aria-busy");
  todaySection.querySelector(".skeleton")?.remove();
  // Move focus only after the user acted (pressed Try again); never steal it on first load.
  if (focusRetry) $("retry").focus();
}

async function load(force = false, userAction = false): Promise<void> {
  status.textContent = t("state.loading");   // #error stays visible during a retry so focus on Try again isn't lost
  try {
    last = await loadForecast(beaches, { force });
    if (render() && userAction) $("today-title").focus();
  } catch {
    showError(t("state.error"), userAction);
  }
}

select.addEventListener("change", () => {
  try { localStorage.setItem(BEACH_KEY, select.value); } catch { /* ignore */ }
  render();
});
$("retry").addEventListener("click", () => void load(true, true));
window.addEventListener("online", () => { render(); void load(); });
window.addEventListener("offline", () => render());

registerServiceWorker();
setupNavFocus();
void load();
