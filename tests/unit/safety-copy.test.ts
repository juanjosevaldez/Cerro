// Safety-copy guard (ADR 0005, option 2). Under D3 an Approve commit goes straight to production, so a change that
// deletes the Open-Meteo credit, the NWS rip-current link or the "not a safety service" note must fail the Netlify
// build, not only the e2e suite. D2: the app links to the NWS and shows no rip-current rating of its own.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { COPY, t } from "../../src/copy.ts";

const root = new URL("../../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), "utf8");
const pages = ["index.html", "console/index.html", "how-it-works/index.html", "resources/index.html", "guide/index.html"];

describe("safety copy keys", () => {
  it("the Open-Meteo credit names Open-Meteo.com", () => {
    expect(COPY["footer.attribution"]).toBe("Weather data by Open-Meteo.com");
  });
  it("the NWS link label says rip current and NWS", () => {
    expect(COPY["footer.ripLink"]).toMatch(/rip current/i);
    expect(COPY["footer.ripLink"]).toMatch(/NWS/);
  });
  it("the disclaimer says this is not a safety service and points to lifeguards and the NWS", () => {
    const d = COPY["footer.disclaimer"];
    expect(d).toMatch(/^Not a safety service\./);
    expect(d).toMatch(/lifeguard/i);
    expect(d).toMatch(/National Weather Service/);
  });
  it("t() returns them unchanged and non-empty", () => {
    for (const k of ["footer.attribution", "footer.ripLink", "footer.disclaimer"] as const) expect(t(k).trim().length).toBeGreaterThan(10);
  });
});

describe("static pages carry the safety copy (every page has the footer; the day view lives on index.html)", () => {
  for (const page of pages) {
    describe(page, () => {
      const html = read(page);
      const footer = /<footer[\s\S]*<\/footer>/.exec(html)?.[0] ?? "";
      it("has a footer", () => expect(footer).not.toBe(""));
      it("links Open-Meteo.com with the credit text and licence", () => {
        expect(footer).toMatch(new RegExp(`<a href="https://open-meteo\\.com/"[^>]*>${COPY["footer.attribution"].replace(/\./g, "\\.")}</a>`));
        expect(footer).toContain("CC BY 4.0");
      });
      it("links the NWS rip current page with the copy label", () => {
        expect(footer).toMatch(new RegExp(`<a href="https://www\\.weather\\.gov/safety/ripcurrent-forecasts"[^>]*>${COPY["footer.ripLink"].replace(/[()]/g, "\\$&")}</a>`));
      });
      it("shows the disclaimer text", () => expect(footer).toContain(COPY["footer.disclaimer"]));
    });
  }
});

describe("the app source does not build its own rip-current rating (D2)", () => {
  function walk(dir: string): string[] {
    return readdirSync(new URL(dir, root)).flatMap((n) => {
      const p = `${dir}${n}`;
      return statSync(new URL(p, root)).isDirectory() ? walk(`${p}/`) : [p];
    });
  }
  it("no source file shows a rip-current risk level or the words 'safe to swim'", () => {
    for (const f of walk("src/").filter((p) => /\.(ts|html|css)$/.test(p))) {
      const text = read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");   // comments may say what we never write
      expect(text, f).not.toMatch(/rip[- ]current (risk|rating|level|score)/i);
      expect(text, f).not.toMatch(/safe to swim/i);
    }
  });
});
