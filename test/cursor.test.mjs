import { test } from "node:test";
import assert from "node:assert/strict";
import { move, visibleText } from "../mods/redpen/cursor.js";

// "Some **bold** words\nnext line": visible spans skip the asterisks.
const md = "Some **bold** words\nnext line";
const spans = [[0, 5], [7, 11], [13, 19], [20, 29]];

test("moving right steps over markup", () => {
  assert.equal(move(md, spans, 4, "right"), 7);
  assert.equal(move(md, spans, 7, "left"), 4);
});

test("word motions follow vim's w, b and e", () => {
  assert.equal(move(md, spans, 0, "word"), 7);
  assert.equal(move(md, spans, 7, "word"), 14);
  assert.equal(move(md, spans, 14, "back"), 7);
  assert.equal(move(md, spans, 7, "end"), 10);
});

test("lines: start, end, down keep the column", () => {
  assert.equal(move(md, spans, 9, "line_start"), 0);
  assert.equal(move(md, spans, 9, "line_end"), 18);
  assert.equal(move(md, spans, 2, "down"), 22);
  assert.equal(move(md, spans, 22, "up"), 2);
});

test("the selected text reads without markup, lines kept", () => {
  assert.equal(visibleText(md, spans, 0, 10), "Some bold");
  assert.equal(visibleText(md, spans, 14, 23), "words\nnext");
});

test("table cells read apart", () => {
  const md = "| a | b |\n|---|---|\n| c | d |";
  const spans = [[2, 3], [6, 7], [22, 23], [26, 27]];
  assert.equal(visibleText(md, spans, 0, md.length), "a b\nc d");
});

test("down and up step over a table's |---| row", () => {
  const md = "| a | b |\n|---|---|\n| c | d |";
  const spans = [[2, 3], [6, 7], [22, 23], [26, 27]];
  assert.equal(move(md, spans, 2, "down"), 22);
  assert.equal(move(md, spans, 26, "up"), 6);
  // At the edges it stays.
  assert.equal(move(md, spans, 22, "down"), 22);
});
