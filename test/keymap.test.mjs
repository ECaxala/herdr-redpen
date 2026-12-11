import { test } from "node:test";
import assert from "node:assert/strict";
import { keymap, feed, keyOf } from "../mods/redpen/keymap.js";

test("a typed character names the key, a chord keeps its spelling", () => {
  assert.equal(keyOf({ key: "g", keystroke: "shift-g", key_char: "G", modifiers: { shift: true } }), "G");
  assert.equal(keyOf({ key: "d", keystroke: "ctrl-d", key_char: "d", modifiers: { control: true } }), "ctrl-d");
  assert.equal(keyOf({ key: "escape", keystroke: "escape", modifiers: {} }), "escape");
  assert.equal(keyOf({ key: "tab", keystroke: "shift-tab", modifiers: { shift: true } }), "shift-tab");
});

test("the most specific scope wins and sequences wait for their next key", () => {
  const map = keymap();
  assert.deepEqual(feed(map, ["doc", "global"], "", "j"), { action: "doc_down" });
  assert.deepEqual(feed(map, ["list", "global"], "", "j"), { action: "down" });
  assert.deepEqual(feed(map, ["list", "global"], "", "g"), { pending: "g" });
  assert.deepEqual(feed(map, ["list", "global"], "g", "g"), { action: "top" });
  assert.deepEqual(feed(map, ["list", "global"], "", "/"), { action: "filter" });
  assert.deepEqual(feed(map, ["doc", "global"], "", "/"), { action: "search" });
  // A dead sequence starts over with the new key.
  assert.deepEqual(feed(map, ["list", "global"], "g", "j"), { action: "down" });
});

test("the person's keys replace the defaults and mistakes are reported", () => {
  const map = keymap({ send: "ctrl-s", nope: "x", down: ["n", "down"] });
  assert.deepEqual(feed(map, ["global"], "", "ctrl-s"), { action: "send" });
  assert.deepEqual(feed(map, ["global"], "", "S"), {});
  assert.deepEqual(feed(map, ["list"], "", "n"), { action: "down" });
  assert.match(map.problems.join("\n"), /unknown action "nope"/);
});

test("the defaults bind no key twice in one scope", () => {
  assert.deepEqual(keymap().problems, []);
});

test("no default key is one Herdr binds for the whole app", () => {
  // Herdr's global keys win over a mod's, so these would never reach Redpen.
  const herdr = ["cmd-p", "cmd-shift-p", "cmd-t", "cmd-w", "cmd-n", "cmd-d", "cmd-b", "cmd-f", "cmd-,", "cmd-/",
    "ctrl-shift-p", "ctrl-shift-t", "ctrl-shift-f", "ctrl-shift-b", "ctrl-shift-l"];
  const map = keymap();
  for (const k of herdr) for (const table of Object.values(map.tables)) assert.equal(table.get(k), undefined, k);
  assert.deepEqual(feed(map, ["doc", "global"], "", "f"), { action: "find_file" });
});
