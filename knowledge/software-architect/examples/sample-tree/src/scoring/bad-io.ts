// BAD: the scorer must be pure — no fetch, no Date.now, no DOM.
export async function score() { const r = await fetch("https://api.open-meteo.com/v1/forecast"); return Date.now() + (await r.json()).x; }
