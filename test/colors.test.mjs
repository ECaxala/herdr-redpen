import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, iconColor, luminance, palette, parseColors, readable, resolve } from "../mods/redpen/colors.js";

const dark = {
  background: "#1e1e2e", foreground: "#cdd6f4", surface: "#24273a", muted: "#a6adc8", dim: "#6c7086",
  ansi1: "#f38ba8", ansi2: "#a6e3a1", ansi3: "#f9e2af", ansi4: "#89b4fa", ansi5: "#f5c2e7", ansi6: "#94e2d5",
};
const light = { ...dark, background: "#fafafa", foreground: "#1f2328", dim: "#d0d7de", ansi3: "#ffe08a" };

test("syntax colours come from the theme", () => {
  const p = palette(dark);
  assert.equal(p.keyword, dark.ansi5);
  assert.equal(p.string, dark.ansi2);
  assert.equal(p.plain, dark.foreground);
});

test("pale colours on a light theme are darkened until readable", () => {
  const p = palette(light);
  assert.ok(contrast(p.number, light.background) >= 3, p.number);
  assert.ok(contrast(p.comment, light.background) >= 2.5, p.comment);
  assert.notEqual(p.number, light.ansi3);
  assert.equal(readable("#000000", "#ffffff"), "#000000");
});

test("[colors] takes hex or theme colour names, and says what it doesn't know", () => {
  const { colors, problems } = parseColors({ keyword: "ansi1", string: "#ff8800", nope: "#fff", type: "not a colour" });
  assert.deepEqual(colors, { keyword: "ansi1", string: "#ff8800" });
  assert.equal(problems.length, 2);
  assert.equal(palette(dark, colors).keyword, dark.ansi1);
  assert.equal(resolve("#ff880080", dark), "#ff8800");
  assert.equal(resolve("missing", dark), null);
  assert.deepEqual(parseColors("x").problems, ["[colors] should be a table"]);
});

test("icon colours take the theme's ANSI colour for their hue", () => {
  assert.equal(iconColor("#0288d1", dark), dark.ansi4); // light blue → blue
  assert.equal(iconColor("#4caf50", dark), dark.ansi2); // green
  assert.equal(iconColor("#f44336", dark), dark.ansi1); // red
  assert.equal(iconColor("#ffca28", dark), dark.ansi3); // amber → yellow
  assert.equal(iconColor("#26a69a", dark), dark.ansi6); // teal → cyan
  // A theme whose green is bluish still gives green icons its green.
  assert.equal(iconColor("#4caf50", { ...dark, ansi2: "#31748f" }), "#31748f");
});

test("icon greys and tints keep their lightness", () => {
  assert.ok(luminance(iconColor("#c8e6c9", dark)) > luminance(iconColor("#4caf50", dark)));
  assert.ok(luminance(iconColor("#fafafa", dark)) > luminance(iconColor("#37474f", dark)));
  assert.ok(luminance(iconColor("#fafafa", light)) > luminance(iconColor("#37474f", light)));
  assert.equal(iconColor("#0288d1", { background: "#000000" }), null);
});

test("every icon layer is listed with its colours", async () => {
  const { LAYERS } = await import("../mods/redpen/icon-layers.js");
  const { existsSync } = await import("node:fs");
  for (const [name, colors] of Object.entries(LAYERS)) {
    colors.forEach((c, i) => assert.ok(existsSync(new URL(`../mods/redpen/filetypes/layers/${name}.${i}.svg`, import.meta.url)), `${name}.${i}`));
  }
  assert.ok(LAYERS["folder-src"].length >= 2);
});
