// Line diff for the proposal review (pure). Output lines carry text markers (+ / −), not colour alone.
export type DiffLine = { op: "same" | "add" | "del"; text: string; oldNo: number | null; newNo: number | null };

const MAX_CELLS = 4_000_000;

export function diffLines(before: string | null, after: string | null): DiffLine[] {
  const a = before === null || before === "" ? [] : before.replace(/\n$/, "").split("\n");
  const b = after === null || after === "" ? [] : after.replace(/\n$/, "").split("\n");
  const n = a.length, m = b.length;
  if (n * m > MAX_CELLS) {   // too large for LCS: show as full replacement
    return [...a.map((text, i) => ({ op: "del" as const, text, oldNo: i + 1, newNo: null })),
            ...b.map((text, j) => ({ op: "add" as const, text, oldNo: null, newNo: j + 1 }))];
  }
  // Flat (n+1) x (m+1) table; indices are in range by construction, hence the "?? 0" reads.
  const w = m + 1;
  const lcs = new Uint32Array((n + 1) * w);
  const at = (r: number, c: number): number => lcs[r * w + c] ?? 0;
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    lcs[i * w + j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ op: "same", text: a[i]!, oldNo: i + 1, newNo: j + 1 }); i++; j++; }
    else if (at(i + 1, j) >= at(i, j + 1)) { out.push({ op: "del", text: a[i]!, oldNo: i + 1, newNo: null }); i++; }
    else { out.push({ op: "add", text: b[j]!, oldNo: null, newNo: j + 1 }); j++; }
  }
  while (i < n) { out.push({ op: "del", text: a[i]!, oldNo: i + 1, newNo: null }); i++; }
  while (j < m) { out.push({ op: "add", text: b[j]!, oldNo: null, newNo: j + 1 }); j++; }
  return out;
}

/** Keep changed lines plus `context` unchanged lines around them; gaps become a "hunk" marker. */
export function withContext(lines: DiffLine[], context = 3): (DiffLine | { op: "hunk"; text: string })[] {
  const keep: boolean[] = new Array<boolean>(lines.length).fill(false);
  lines.forEach((l, k) => { if (l.op !== "same") for (let d = -context; d <= context; d++) if (lines[k + d]) keep[k + d] = true; });
  const out: (DiffLine | { op: "hunk"; text: string })[] = [];
  let skipped = 0;
  lines.forEach((l, k) => {
    if (keep[k]) { if (skipped) out.push({ op: "hunk", text: `… ${skipped} unchanged lines …` }); skipped = 0; out.push(l); }
    else skipped++;
  });
  if (skipped) out.push({ op: "hunk", text: `… ${skipped} unchanged lines …` });
  return out;
}

export function diffStats(lines: DiffLine[]): { added: number; removed: number } {
  return { added: lines.filter((l) => l.op === "add").length, removed: lines.filter((l) => l.op === "del").length };
}
