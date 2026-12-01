// Today card and day list (Lena, frontend-engineer). Text is set with textContent only.
import type { DayResult, Verdict } from "../scoring/types.ts";
import { formatHour } from "../scoring/score.ts";
import { t, type CopyKey } from "../copy.ts";

const ICON: Record<Verdict, string> = { great: "☀️", good: "🌤️", fair: "⛅", poor: "☁️", "no-go": "⛈️" };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: { className?: string; text?: string } = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.className) e.className = props.className;
  if (props.text !== undefined) e.textContent = props.text;
  e.append(...children);
  return e;
}

export function verdictBadge(v: Verdict): HTMLElement {
  const badge = el("span", { className: "badge" });
  badge.dataset.verdict = v;
  const icon = el("span", { text: ICON[v] });
  icon.setAttribute("aria-hidden", "true");
  badge.append(icon, el("span", { text: t(`verdict.${v}` as CopyKey) }));
  return badge;
}

/** "2026-12-01" -> weekday name, independent of the device time zone. */
export function dayLabel(date: string, todayDate: string): string {
  if (date === todayDate) return "Today";
  const [y, m, d] = date.split("-").map(Number);
  const [ty, tm, td] = todayDate.split("-").map(Number);
  const diff = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
  if (diff === 1) return "Tomorrow";
  return new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}
export function shortDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

function windowText(r: DayResult): string {
  return r.bestWindow ? t("bestWindow", { start: formatHour(r.bestWindow.start), end: formatHour(r.bestWindow.end) }) : t("noWindow");
}

function fact(label: string, value: string): HTMLElement {
  return el("div", {}, el("dt", { text: label }), el("dd", { text: value }));
}

export function renderToday(section: HTMLElement, r: DayResult, beachName: string, todayDate: string): void {
  const title = el("h2", { text: `${dayLabel(r.date, todayDate)} at ${beachName}` });
  title.id = "today-title";
  const score = el("p", { className: "score" }, document.createTextNode(String(r.score)), el("span", { className: "visually-hidden", text: " out of 100" }));
  score.setAttribute("aria-label", `Score ${r.score} out of 100`);
  const head = el("div", { className: "today-head" }, verdictBadge(r.verdict), score);
  const reasons = el("ul", { className: "reasons" }, ...r.reasons.map((x) => el("li", { text: x })));
  const hot = r.hours.length ? Math.round(Math.max(...r.hours.map((h) => h.feelsF))) : null;
  const facts = el("dl", { className: "facts" },
    fact("Waves", r.waveFtMax === null ? "No wave data" : `Up to ${r.waveFtMax} ft`),
    fact("Water", r.waterTempF === null ? "No data" : `${r.waterTempF} °F`),
    fact("Feels like", hot === null ? "No data" : `Up to ${hot} °F`),
    fact("UV", `${Math.round(r.uvMax)} max`));
  const card = el("div", { className: "card" },
    head,
    el("p", { className: "best", text: windowText(r) }),
    reasons,
    el("p", { className: "small", text: r.uvAdvice }),
    facts,
    el("p", { className: "small muted", text: t(`confidence.${r.confidence}` as CopyKey) }));
  section.replaceChildren(title, card);
  section.setAttribute("aria-labelledby", "today-title");
  section.removeAttribute("aria-busy");
}

export function renderDays(list: HTMLElement, days: DayResult[], todayDate: string): void {
  list.replaceChildren(...days.map((r) => {
    const h = el("h3", {}, document.createTextNode(dayLabel(r.date, todayDate)), el("span", { className: "muted small", text: ` · ${shortDate(r.date)}` }));
    const right = verdictBadge(r.verdict);
    const detail = el("p", { className: "day-detail small", text: `${windowText(r)}. Score ${r.score}. ${r.reasons[0] ?? ""}${r.confidence === "low" ? " Low confidence." : ""}` });
    return el("li", { className: "card day" }, h, right, detail);
  }));
}
