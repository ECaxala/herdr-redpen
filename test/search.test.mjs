import { test } from "node:test";
import assert from "node:assert/strict";
import { markedRuns, searchIndex } from "../mods/redpen/search.js";

test("live results use literal smart-case matching at original source offsets", () => {
  const doc = { blocks: [{ md: "İ A.b a.b" }, { md: "a.b" }] };
  assert.deepEqual(searchIndex(doc, "a.b").hits.map(h => [h.block, h.start]), [[0, 2], [0, 6], [1, 0]]);
  assert.equal(searchIndex(doc, "A.b").hits.length, 1);
  assert.equal(searchIndex(doc, "  ").byBlock.size, 0);
});

test("source highlights overlap and span syntax tokens without losing text or colours", () => {
  const hits = searchIndex({ view: "code", plain: ["baaa!"] }, "aa").byBlock.get(0);
  assert.equal(hits.length, 2);
  assert.deepEqual(markedRuns([["ba", 2], ["aa!", 4]], hits), [
    ["b", 2, false], ["a", 2, true], ["a", 4, true], ["a", 4, true], ["!", 4, false],
  ]);
});
