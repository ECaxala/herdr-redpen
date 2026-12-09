import { test } from "node:test";
import assert from "node:assert/strict";
import { lineColumns, markHit } from "../mods/redpen/marks.js";

test("a line's columns count tabs as four and characters, not UTF-16 units", () => {
  assert.equal(lineColumns([["\tfn", 1], [" a😀", 0]]), 9);
  assert.equal(lineColumns([]), 0);
  assert.equal(lineColumns(undefined), 0);
});

test("a press right of the text lands on the line's marks, the text keeps the cursor", () => {
  const geo = { gutter: 24, cols: 10, charWidth: 8, count: 2 }; // text ends at 104, icons from 108
  assert.equal(markHit(50, geo), -1);
  assert.equal(markHit(103, geo), -1);
  assert.equal(markHit(110, geo), 0);
  assert.equal(markHit(130, geo), 1);
  assert.equal(markHit(900, geo), 1);
  assert.equal(markHit(110, { ...geo, count: 0 }), -1);
  assert.equal(markHit(null, geo), -1);
});
