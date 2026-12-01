// Browser module: render a DayResult (docs/01 §1.5) as an accessible card. DOM APIs only, no innerHTML.
const ICON = { great: "☀️", good: "🌤️", fair: "⛅", poor: "☁️", "no-go": "⛈️" };
const LABEL = { great: "Great beach day", good: "Good beach day", fair: "Fair", poor: "Poor", "no-go": "Not a beach day" };
const fmt = (hhmm) => { const h = Number(hhmm.slice(0, 2)); return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`; };

export function dayCard(d, beachName) {
  const card = document.createElement("article");
  card.className = "day-card";
  const h = document.createElement("h2"); h.id = `day-${d.date}`; card.setAttribute("aria-labelledby", h.id);
  const icon = document.createElement("span"); icon.setAttribute("aria-hidden", "true"); icon.textContent = ICON[d.verdict] + " ";
  h.append(icon, `${beachName}: ${LABEL[d.verdict]}`);
  card.append(h);
  if (d.bestWindow) { const p = document.createElement("p"); p.textContent = `Best ${fmt(d.bestWindow.start)}–${fmt(d.bestWindow.end)}`; card.append(p); }
  const ul = document.createElement("ul");
  for (const r of d.reasons) { const li = document.createElement("li"); li.textContent = r; ul.append(li); }
  card.append(ul);
  const uv = document.createElement("p"); uv.textContent = d.uvAdvice; card.append(uv);
  card.dataset.verdict = d.verdict;      // styling hook for the verdict colour token
  return card;
}
