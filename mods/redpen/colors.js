// Colours from the theme: syntax classes, readable text on the theme's
// background, file icons' colours moved onto the theme, and the person's
// [colors] from config.toml. Pure: no Herdr imports, so node tests
// load it.

/** Token classes, by index, as the engine sends them (src/highlight.rs). */
export const CLASSES = ["plain", "keyword", "string", "comment", "function", "type", "number", "constant",
  "operator", "punctuation", "tag", "attr", "variable", "heading"];

/** Which theme colour each token class takes, by default. */
export const SYNTAX = {
  plain: "foreground", keyword: "ansi5", string: "ansi2", comment: "dim", function: "ansi4", type: "ansi6",
  number: "ansi3", constant: "ansi3", operator: "muted", punctuation: "muted", tag: "ansi1", attr: "ansi3",
  variable: "foreground", heading: "ansi4",
};

/** config.toml's `icons`: theme colours, Material's own colours, or one tinted colour. */
export const ICON_STYLES = ["theme", "original", "mono"];
/** config.toml's `code_blocks`: Markdown code coloured by the theme, or plain text. */
export const CODE_BLOCK_STYLES = ["color", "plain"];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function rgb(hex) {
  if (typeof hex !== "string" || !HEX.test(hex)) return null;
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

const toHex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("")}`;

export function luminance(hex) {
  const c = rgb(hex);
  if (!c) return 0;
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

/** WCAG contrast ratio of two colours, 1–21. */
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** `fg`, moved toward white or black (away from `bg`) until it reaches `min` against `bg`. */
export function readable(fg, bg, min = 3) {
  const c = rgb(fg);
  if (!c || !rgb(bg) || contrast(fg, bg) >= min) return fg;
  const target = luminance(bg) > 0.4 ? [0, 0, 0] : [1, 1, 1];
  let out = fg;
  for (let i = 1; i <= 20; i++) {
    const t = i / 20;
    out = toHex(c.map((v, k) => v + (target[k] - v) * t));
    if (contrast(out, bg) >= min) break;
  }
  return out;
}

/** A config colour: "#rrggbb" or the name of a theme colour ("ansi5", "accent"). */
export function resolve(value, t) {
  if (typeof value !== "string") return null;
  if (HEX.test(value)) return value.length === 9 ? value.slice(0, 7) : value;
  return typeof t?.[value] === "string" ? t[value] : null;
}

/**
 * The person's `[colors]` table: token classes (keyword, string, …) to colours.
 * Returns `{ colors, problems }`; unknown keys and bad values are problems.
 */
export function parseColors(table) {
  const colors = {};
  const problems = [];
  if (table == null) return { colors, problems };
  if (typeof table !== "object" || Array.isArray(table)) return { colors, problems: ["[colors] should be a table"] };
  const known = new Set(CLASSES);
  for (const [k, v] of Object.entries(table)) {
    if (!known.has(k)) problems.push(`[colors] ${k}: not a colour Redpen uses`);
    else if (typeof v !== "string" || !(HEX.test(v) || /^[a-z_][a-z0-9_]*$/.test(v))) problems.push(`[colors] ${k}: "${v}" is not #rrggbb or a theme colour`);
    else colors[k] = v;
  }
  return { colors, problems };
}

/** Token class → colour, readable on `bg` (default: the theme's background). */
export function palette(t, overrides = {}, bg = t.background) {
  const out = {};
  for (const c of CLASSES) {
    const want = resolve(overrides[c], t) ?? t[SYNTAX[c]] ?? t.foreground;
    out[c] = readable(want, bg, c === "comment" || c === "punctuation" || c === "operator" ? 2.5 : 3);
  }
  return out;
}

const mix = (a, b, t) => toHex(a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t))));

/** Hue (degrees), saturation and lightness (0–1) of an [r, g, b]. */
export function hsl([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d < 1e-9) return [0, 0, l];
  const s = Math.min(1, d / Math.max(1e-9, 1 - Math.abs(2 * l - 1)));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

/**
 * The hue each of ANSI 1–6 stands for: red, green, yellow, blue, magenta,
 * cyan. Blue and cyan sit so Material's light blues land on blue and its
 * teals on cyan.
 */
const SLOT_HUES = [0, 120, 50, 225, 295, 170];
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

/**
 * A file icon's Material colour moved onto the theme: greys keep their
 * lightness on the line between the theme's background and foreground,
 * colours take the theme's ANSI colour for their hue, light tints and dark
 * shades stay light and dark. Null when the theme lacks a colour it needs.
 */
export function iconColor(material, t) {
  const c = rgb(material);
  const bg = rgb(resolve(t?.background, t)), fg = rgb(resolve(t?.foreground, t));
  if (!c || !bg || !fg) return null;
  const [dark, light] = luminance(toHex(bg)) <= luminance(toHex(fg)) ? [bg, fg] : [fg, bg];
  const [h, s, l] = hsl(c);
  if (s < 0.18) return mix(dark, light, 0.15 + 0.85 * l);
  let slot = 0;
  SLOT_HUES.forEach((sh, i) => { if (hueGap(sh, h) < hueGap(SLOT_HUES[slot], h)) slot = i; });
  const base = rgb(resolve(t[`ansi${slot + 1}`], t));
  if (!base) return null;
  if (l > 0.68) return mix(base, light, ((l - 0.55) / 0.45) * 0.85);
  if (l < 0.32) return mix(base, dark, ((0.32 - l) / 0.32) * 0.6);
  return toHex(base);
}
