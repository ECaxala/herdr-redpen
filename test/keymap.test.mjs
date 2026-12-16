import { test } from "node:test";
import assert from "node:assert/strict";
import { capOf, keymap, feed, keyOf, withHerdr } from "../mods/redpen/keymap.js";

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

test("keys.json's mod:redpen joins the actions it runs and wins over Redpen's own keys", () => {
  const herdr = [
    { section: "mod:redpen", keys: "ctrl-s", action: "redpen.send" },
    { section: "mod:redpen", keys: "ctrl-x", action: "redpen.nope" },
    { section: "mod:redpen", keys: "ctrl-k", action: "redpen.key:j" },
  ];
  const map = withHerdr(keymap(), herdr, "main");
  assert.deepEqual(map.keysOf.send.slice(0, 2), ["ctrl-s", "S"]);
  assert.equal(map.taken.size, 0);
  assert.match(map.problems.join("\n"), /redpen\.nope/);
});

test("Redpen keys Herdr binds first are taken, unless mod:redpen gives them back", () => {
  const herdr = [
    { section: "global", keys: "ctrl-d", action: "pane.split:right" },
    { section: "layout:mine", keys: "ctrl-u", action: "tab.next" },
    { section: "layout:other", keys: "G", action: "tab.prev" },
    { section: "terminal", keys: "ctrl-enter", action: "send:x" },
  ];
  const map = withHerdr(keymap(), herdr, "mine");
  assert.deepEqual([...map.taken.keys()].sort(), ["ctrl-d", "ctrl-u"]);
  // Hints show a key that still works.
  assert.equal(capOf(map, "page_down"), "pagedown");
  const back = withHerdr(keymap(), [...herdr, { section: "mod:redpen", keys: "ctrl-d", action: "redpen.doc_page_down" }], "mine");
  assert.equal(back.taken.get("ctrl-d"), "redpen.doc_page_down"); // the list's ctrl-d now runs the document's
  assert.equal(back.taken.has("ctrl-u"), true);
  assert.equal(withHerdr(keymap(), [{ section: "mod:redpen", keys: "ctrl-d", action: "redpen.page_down" }], "x").taken.get("ctrl-d"), "redpen.page_down");
});

test("a sequence is taken when Herdr binds its first key", () => {
  const map = withHerdr(keymap(), [{ section: "global", keys: "g", action: "app.help" }], "main");
  assert.equal(map.taken.get("g"), "app.help");
});
