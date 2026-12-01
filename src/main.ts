// Beach Day screen: pick a beach, see today's score with reasons and the next few days.
import beachesJson from "./data/beaches.json";
import type { Beach, DayResult } from "./scoring/types.ts";
import { scoreDay } from "./scoring/score.ts";
import { loadForecast, toDays, type LoadResult } from "./api/open-meteo.ts";
import { renderDays, renderToday } from "./ui/day-view.ts";
import { registerServiceWorker, setupInstallHint } from "./pwa.ts";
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
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return `${h} h ago`;
}
function timeText(ts: number): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).format(new Date(ts)).toLowerCase();
}

for (const b of beaches) select.append(new Option(b.name, b.id));
let saved: string | null = null;
try { saved = localStorage.getItem(BEACH_KEY); } catch { /* private mode */ }
const fromUrl = new URLSearchParams(location.search).get("beach");
select.value = beaches.some((b) => b.id === fromUrl) ? fromUrl! : beaches.some((b) => b.id === saved) ? saved! : beaches[0].id;

function render(): void {
  if (!last) return;
  const idx = beaches.findIndex((b) => b.id === select.value);
  const beach = beaches[idx];
  const today = floridaToday();
  const days = toDays(last.bundle.weather[idx], last.bundle.marine?.[idx]).filter((d) => d.date >= today);
  const results: DayResult[] = days.map((d, i) => scoreDay(d, beach, i));
  if (!results.length) { showError(t("state.error")); return; }
  renderToday(todaySection, results[0], beach.name, today);
  renderDays($("days"), results.slice(1), today);
  weekSection.hidden = results.length < 2;
  const age = Date.now() - last.bundle.fetchedAt;
  status.textContent = last.stale || !navigator.onLine
    ? t("state.offline", { time: timeText(last.bundle.fetchedAt) })
    : t("state.updated", { ago: agoText(age) });
  install.onEngaged();
}

function showError(msg: string): void {
  errorBox.hidden = false;
  $("error-text").textContent = msg;
  status.textContent = "";
  todaySection.removeAttribute("aria-busy");
  todaySection.querySelector(".skeleton")?.remove();
}

async function load(force = false): Promise<void> {
  errorBox.hidden = true;
  status.textContent = t("state.loading");
  try {
    last = await loadForecast(beaches, { force });
    render();
  } catch {
    showError(t("state.error"));
  }
}

select.addEventListener("change", () => {
  try { localStorage.setItem(BEACH_KEY, select.value); } catch { /* ignore */ }
  render();
});
$("retry").addEventListener("click", () => void load(true));
window.addEventListener("online", () => void load());

registerServiceWorker();
void load();
