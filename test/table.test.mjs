import { test } from "node:test";
import assert from "node:assert/strict";
import { tablePlace, tableRows, tableSpot } from "../mods/redpen/table.js";

// `redpen json blocks` on this table gives these spans.
const MD = "| Name | Value |\n|---|---|\n| alpha | **one** |\n| beta | two |";
const SPANS = [[2, 6], [9, 14], [29, 34], [39, 42], [49, 53], [56, 59]];
const text = (r) => MD.slice(r.start, r.end);

test("a table's rows skip the separator and its cells leave pipes and padding out", () => {
  const rows = tableRows(MD);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.header), [true, false, false]);
  assert.deepEqual(rows.map((r) => r.cells.map(text)), [["Name", "Value"], ["alpha", "**one**"], ["beta", "two"]]);
  assert.equal(text(rows[1]), "| alpha | **one** |");
});

test("rows without outer pipes, escaped pipes and pipes in code stay in their cell", () => {
  const rows = tableRows("a | b\n--- | ---\n`x | y` | c \\| d");
  assert.deepEqual(rows.map((r) => r.cells.map((c) => "a | b\n--- | ---\n`x | y` | c \\| d".slice(c.start, c.end))),
    [["a", "b"], ["`x | y`", "c \\| d"]]);
});

test("a range is placed in its row and, inside one cell, in that cell", () => {
  const rows = tableRows(MD);
  assert.deepEqual(tableSpot(rows, 39, 42), { row: 1, cell: 1 });
  assert.deepEqual(tableSpot(rows, 29, 42), { row: 1, cell: null });
  assert.equal(tableSpot(rows, 2, 42), null);
});

test("a place names the row by its first cell and the column by its header", () => {
  const rows = tableRows(MD);
  assert.equal(tablePlace(MD, SPANS, rows, { row: 1, cell: 1 }), 'table row "alpha", column "Value"');
  assert.equal(tablePlace(MD, SPANS, rows, { row: 2, cell: null }), 'table row "beta"');
  assert.equal(tablePlace(MD, SPANS, rows, { row: 0, cell: 0 }), 'table header, column "Name"');
  assert.equal(tablePlace(MD, SPANS, rows, null), null);
});
