// src/copy.ts is the shipped copy; Wren's deck (knowledge/.../copy-deck.json) is the source. They must not drift.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { COPY } from "../../src/copy.ts";

const deck = JSON.parse(readFileSync(new URL("../../knowledge/ux-designer-apple-hig/examples/copy-deck.json", import.meta.url), "utf8")) as Record<string, string>;

describe("copy deck and src/copy.ts", () => {
  it("have exactly the same keys", () => {
    const a = Object.keys(deck).sort(), b = Object.keys(COPY).sort();
    expect({ onlyInDeck: a.filter((k) => !b.includes(k)), onlyInCopy: b.filter((k) => !a.includes(k)) }).toEqual({ onlyInDeck: [], onlyInCopy: [] });
  });
  it("have the same text for every key", () => {
    const diff = Object.keys(COPY).filter((k) => (deck as Record<string, string>)[k] !== (COPY as Record<string, string>)[k]);
    expect(diff).toEqual([]);
  });
  it("no value is empty", () => {
    for (const [k, v] of Object.entries(COPY)) expect(v.trim().length, k).toBeGreaterThan(0);
  });
});
