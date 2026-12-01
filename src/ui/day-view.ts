// Today card and day list (Lena, frontend-engineer). Text is set with textContent only.
import type { DayResult, Verdict } from "../scoring/types.ts";
import { formatHour } from "../scoring/score.ts";
import { t, type CopyKey } from "../copy.ts";

type ShapeSpec = [tag: "circle" | "path" | "line" | "polyline", attrs: Record<string, string>];
const CLOUD = "M7 19a4 4 0 0 1-.6-7.96A6 6 0 0 1 17.8 9.6 4.7 4.7 0 0 1 17 19z";
const RAYS_8 = ["12 2 12 4", "12 20 12 22", "2 12 4 12", "20 12 22 12", "4.9 4.9 6.3 6.3", "17.7 17.7 19.1 19.1", "4.9 19.1 6.3 17.7", "17.7 6.3 19.1 4.9"];
const ray = (pts: string): ShapeSpec => { const [x1, y1, x2, y2] = pts.split(" "); return ["line", { x1: x1!, y1: y1!, x2: x2!, y2: y2! }]; };
/** Original line icons (docs/design/verdict-badge.md). Shapes differ per verdict, so the icon never relies on colour. */
const ICON_SHAPES: Record<Verdict, ShapeSpec[]> = {
  great: [["circle", { cx: "12", cy: "12", r: "4" }], ...RAYS_8.map(ray)],
  good: [["circle", { cx: "12", cy: "12", r: "4" }], ...RAYS_8.slice(0, 4).map(ray)],
  fair: [["circle", { cx: "8", cy: "8", r: "3" }], ray("8 1.5 8 2.5"), ray("1.5 8 2.5 8"), ray("3.4 3.4 4.1 4.1"), ["path", { d: "M9 21a3.5 3.5 0 0 1-.5-6.96A5 5 0 0 1 18 12.8 4 4 0 0 1 17.5 21z" }]],
  poor: [["path", { d: CLOUD }]],
  "no-go": [["path", { d: "M17 15.5A4.7 4.7 0 0 0 17.8 9.6 6 6 0 0 0 6.4 11 4 4 0 0 0 7 15" }], ["polyline", { points: "13 12 10 16.5 14 16.5 11 21" }]],
};
const SVG_NS = "http://www.w3.org/2000/svg";
function verdictIcon(kind: Verdict): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: "1.25em", height: "1.25em", fill: "none", stroke: "currentColor", "stroke-width": "2",
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false" })) svg.setAttribute(k, v);
  for (const [tag, attrs] of ICON_SHAPES[kind]) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, v);
    svg.append(shape);
  }
  return svg;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: { className?: string; text?: string } = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.className) e.className = props.className;
  if (props.text !== undefined) e.textContent = props.text;
  e.append(...children);
  return e;
}

export function verdictBadge(v: Verdict, insufficientData = false): HTMLElement {
  const badge = el("span", { className: "badge" });
  // Neutral style for "not enough data": it is not a no-go verdict. 
  badge.dataset.verdict = insufficientData ? "insufficient" : v;
  // No verdict icon and no verdict colour: this is missing data, not a verdict.
  if (insufficientData) { badge.append(el("span", { text: t("day.insufficientData") })); return badge; }
  badge.append(verdictIcon(v), el("span", { text: t(`verdict.${v}` as CopyKey) }));
  return badge;
}

/** "2026-12-01" -> weekday name, independent of the device time zone. */
export function dayLabel(date: string, todayDate: string): string {
  if (date === todayDate) return "Today";
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
  const [ty = 0, tm = 1, td = 1] = todayDate.split("-").map(Number);
  const diff = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
  if (diff === 1) return "Tomorrow";
  return new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}
export function shortDate(date: string): string {
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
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
  title.tabIndex = -1;   // focus target after a successful retry
  const score = el("p", { className: "score" }, document.createTextNode(String(r.score)), el("span", { className: "visually-hidden", text: " out of 100" }));
  const none = r.insufficientData === true;
  const head = el("div", { className: "today-head" }, verdictBadge(r.verdict, none), ...(none ? [] : [score]));
  const reasons = none ? null : el("ul", { className: "reasons" }, ...r.reasons.map((x) => el("li", { text: x })));
  // Lead-in only on good and great days. A <p> keeps the heading order valid (h1 > h2 only).
  const lead = !none && (r.verdict === "good" || r.verdict === "great") ? el("p", { className: "reasons-lead small muted", text: t("day.thingsToKnow") }) : null;
  if (lead) lead.id = "reasons-lead";
  if (lead) reasons?.setAttribute("aria-labelledby", "reasons-lead");
  const hot = r.hours.length ? Math.round(Math.max(...r.hours.map((h) => h.feelsF))) : null;
  const facts = el("dl", { className: "facts" },
    fact("Waves", r.waveFtMax === null ? "No wave data" : `Up to ${r.waveFtMax} ft`),
    fact("Water", r.waterTempF === null ? "No data" : `${r.waterTempF} °F`),
    fact("Feels like", hot === null ? "No data" : `Up to ${hot} °F`),
    fact("UV", `${Math.round(r.uvMax)} max`));
  const card = el("div", { className: "card" },
    head,
    ...(none ? [] : [el("p", { className: "best", text: windowText(r) })]),
    ...(lead ? [lead] : []),
    ...(reasons ? [reasons] : []),
    el("p", { className: "small", text: r.uvAdvice }),
    facts,
    ...(none ? [] : [el("p", { className: "small muted", text: t(`confidence.${r.confidence}` as CopyKey) })]));
  section.replaceChildren(title, card);
  section.setAttribute("aria-labelledby", "today-title");
  section.removeAttribute("aria-busy");
}

export function renderDays(list: HTMLElement, days: DayResult[], todayDate: string): void {
  list.replaceChildren(...days.map((r) => {
    const h = el("h3", {}, document.createTextNode(dayLabel(r.date, todayDate)), el("span", { className: "muted small", text: ` · ${shortDate(r.date)}` }));
    const none = r.insufficientData === true;
    const right = verdictBadge(r.verdict, none);
    if (none) return el("li", { className: "card day" }, h, right);
    const detail = el("p", { className: "day-detail small", text: `${windowText(r)}. Score ${r.score}. ${r.reasons[0] ?? ""}${r.confidence === "low" ? " Low confidence." : ""}` });
    return el("li", { className: "card day" }, h, right, detail);
  }));
}
