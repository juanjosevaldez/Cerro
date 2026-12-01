// WCAG 2.x relative luminance and contrast ratio (https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio).
export function parseColor(c) {
  c = c.trim();
  if (c.startsWith("#")) { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
  const m = c.match(/rgba?\(([^)]+)\)/); const [r, g, b, a = 1] = m[1].split(",").map(Number); return [r, g, b, a];
}
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Composite a translucent colour over an opaque background (alpha blending). */
export const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
export function tokens(css, block) {
  const out = {}; for (const m of block(css).matchAll(/--([\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim(); return out;
}
