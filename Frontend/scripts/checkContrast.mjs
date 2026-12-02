// Verifies the design-token colour pairs against WCAG AA.
//   node scripts/checkContrast.mjs
// Keep the values in step with src/styles/index.css.
const tokens = {
  canvas: "#FAF9F5", surface: "#FFFFFF", "surface-subtle": "#F3F1EA", border: "#E4E0D6", "border-strong": "#8C8678",
  ink: "#171612", "ink-secondary": "#55524A", "ink-muted": "#6A665D",
  "accent-600": "#B5492F", "accent-700": "#8F3823", "accent-50": "#FBEEE8",
  critical: "#B42318", "critical-bg": "#FDECEA", high: "#9A4500", "high-bg": "#FDF1E2",
  medium: "#2F5E9E", "medium-bg": "#EAF1FA", success: "#2D6B45", "success-bg": "#E8F3EC", white: "#FFFFFF",
};

const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
const ratio = (a, b) => { const [x, y] = [lum(tokens[a]), lum(tokens[b])].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground, background, minimum ratio]
const pairs = [
  ["ink", "canvas", 7], ["ink", "surface", 7], ["ink-secondary", "canvas", 7], ["ink-secondary", "surface", 7],
  ["ink-secondary", "surface-subtle", 4.5], ["ink-muted", "canvas", 4.5], ["ink-muted", "surface", 4.5], ["ink-muted", "surface-subtle", 4.5],
  ["white", "accent-600", 4.5], ["accent-600", "canvas", 4.5], ["accent-600", "surface", 4.5], ["accent-600", "accent-50", 4.5],
  ["accent-700", "accent-50", 4.5], ["canvas", "ink", 7],
  ["critical", "critical-bg", 4.5], ["critical", "surface", 4.5], ["high", "high-bg", 4.5], ["high", "surface", 4.5],
  ["medium", "medium-bg", 4.5], ["medium", "surface", 4.5], ["success", "success-bg", 4.5], ["success", "surface", 4.5],
  ["white", "critical", 4.5],
  // Non-text UI: input borders need 3:1 against the surface.
  ["border-strong", "surface", 3], ["border-strong", "canvas", 3],
];

let failed = 0;
for (const [fg, bg, min] of pairs) {
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${fg.padEnd(15)} on ${bg.padEnd(15)} ${r.toFixed(2)} (min ${min})`);
}
process.exit(failed ? 1 : 0);
