// Redpen's keys: every action, what it's called and which keys run it, in one
// place, so key handling, the footer and the `?` card can't drift apart.
// Bindings can be changed in two places, which layer like this (first wins):
//
//   1. keys.json "mod:redpen" (Herdr's own file): while a Redpen pane has the
//      keys, Herdr runs these before Redpen sees the key. Values are
//      "redpen.<action>" (an action below), so it's for chords:
//        "mod:redpen": { "ctrl-s": "redpen.send" }
//   2. keys.json "layout:<name>" and "global": Herdr takes these keys first
//      too, so a Redpen key bound there never reaches Redpen (the `?` card
//      strikes it out). Rebind the action, or give the key back in "mod:redpen".
//   3. Redpen's own table: the defaults below, with ~/.config/redpen/config.toml on top.
//      Keys per pane (the same key does different things in the list and the
//      document) and sequences, which keys.json can't say:
//
//   [keys]
//   send = "S"                 # one key
//   down = ["j", "down"]       # or several
//   top = "g g"                # a sequence: keys separated by spaces
//
// A key is what it types ("j", "G", "?", "$") or a chord ("ctrl-d",
// "cmd-enter", "shift-tab", "escape").

/** Where an action applies; the most specific table is tried first. */
export const SCOPES = ["visual", "doc", "list", "notes", "global"];

/** action → { scope, label, keys } */
export const ACTIONS = {
  // Anywhere in the tab.
  section_3: { scope: "global", label: "document", keys: ["3"] },
  section_4: { scope: "global", label: "notes", keys: ["4"] },
  pick_recipient: { scope: "global", label: "choose the agent", keys: ["t"] },
  send: { scope: "global", label: "send (new notes)", keys: ["S", "cmd-enter", "ctrl-enter"] },
  send_all: { scope: "global", label: "send all notes again", keys: ["A"] },
  find_file: { scope: "global", label: "open a file by name", keys: ["f"] },
  copy_feedback: { scope: "global", label: "copy the feedback", keys: ["Y"] },
  overall_note: { scope: "global", label: "overall note", keys: ["O"] },
  new_round: { scope: "global", label: "new round", keys: ["R"] },
  reload: { scope: "global", label: "reload", keys: ["r"] },
  help: { scope: "global", label: "keys", keys: ["?"] },
  back: { scope: "global", label: "back to your tab", keys: ["q"] },
  // Lists: agents, replies, files, notes.
  down: { scope: "list", label: "down", keys: ["j", "down"] },
  up: { scope: "list", label: "up", keys: ["k", "up"] },
  top: { scope: "list", label: "first", keys: ["g g", "home"] },
  bottom: { scope: "list", label: "last", keys: ["G", "end"] },
  page_down: { scope: "list", label: "page down", keys: ["ctrl-d", "pagedown"] },
  page_up: { scope: "list", label: "page up", keys: ["ctrl-u", "pageup"] },
  open: { scope: "list", label: "open", keys: ["enter"] },
  collapse: { scope: "list", label: "close folder", keys: ["h", "left"] },
  expand: { scope: "list", label: "open folder", keys: ["l", "right"] },
  filter: { scope: "list", label: "find a file", keys: ["/"] },
  hidden: { scope: "list", label: "hidden files", keys: ["."] },
  switch_mode: { scope: "list", label: "replies / files", keys: ["m"] },
  toggle_list: { scope: "list", label: "agents / replies", keys: ["tab", "shift-tab"] },
  // The document.
  doc_down: { scope: "doc", label: "next block", keys: ["j", "down"] },
  doc_up: { scope: "doc", label: "previous block", keys: ["k", "up"] },
  // In a table: the cursor goes from the whole table to a row (j/k) and a cell (h/l).
  cell_prev: { scope: "doc", label: "previous cell", keys: ["h", "left"] },
  cell_next: { scope: "doc", label: "next cell", keys: ["l", "right"] },
  doc_top: { scope: "doc", label: "top", keys: ["g g", "home"] },
  doc_bottom: { scope: "doc", label: "bottom", keys: ["G", "end"] },
  doc_page_down: { scope: "doc", label: "page down", keys: ["ctrl-d", "pagedown"] },
  doc_page_up: { scope: "doc", label: "page up", keys: ["ctrl-u", "pageup"] },
  heading_next: { scope: "doc", label: "next heading", keys: ["}"] },
  heading_prev: { scope: "doc", label: "previous heading", keys: ["{"] },
  search: { scope: "doc", label: "search", keys: ["/"] },
  match_next: { scope: "doc", label: "next match", keys: ["n"] },
  match_prev: { scope: "doc", label: "previous match", keys: ["N"] },
  comment: { scope: "doc", label: "comment", keys: ["c"] },
  approve: { scope: "doc", label: "looks good", keys: ["a"] },
  strike: { scope: "doc", label: "delete", keys: ["d"] },
  file_note: { scope: "doc", label: "note on the file", keys: ["F"] },
  toggle_source: { scope: "doc", label: "rendered / source", keys: ["o"] },
  visual: { scope: "doc", label: "select", keys: ["v"] },
  visual_line: { scope: "doc", label: "select lines", keys: ["V"] },
  // Selecting with the keyboard.
  sel_left: { scope: "visual", label: "left", keys: ["h", "left"] },
  sel_right: { scope: "visual", label: "right", keys: ["l", "right"] },
  sel_down: { scope: "visual", label: "down", keys: ["j", "down"] },
  sel_up: { scope: "visual", label: "up", keys: ["k", "up"] },
  sel_word: { scope: "visual", label: "next word", keys: ["w"] },
  sel_back: { scope: "visual", label: "previous word", keys: ["b"] },
  sel_end: { scope: "visual", label: "end of word", keys: ["e"] },
  sel_line_start: { scope: "visual", label: "line start", keys: ["0"] },
  sel_line_end: { scope: "visual", label: "line end", keys: ["$"] },
  sel_comment: { scope: "visual", label: "comment", keys: ["c"] },
  sel_approve: { scope: "visual", label: "looks good", keys: ["a"] },
  sel_strike: { scope: "visual", label: "delete", keys: ["d"] },
  sel_copy: { scope: "visual", label: "copy", keys: ["y"] },
  sel_cancel: { scope: "visual", label: "cancel", keys: ["escape"] },
  // The notes overview.
  note_open: { scope: "notes", label: "go to", keys: ["enter"] },
  note_edit: { scope: "notes", label: "edit", keys: ["e"] },
  note_delete: { scope: "notes", label: "delete", keys: ["x"] },
  note_down: { scope: "notes", label: "down", keys: ["j", "down"] },
  note_up: { scope: "notes", label: "up", keys: ["k", "up"] },
};

/** The key an event stands for: what it types, else its chord. */
export function keyOf(e) {
  const m = e.modifiers ?? {};
  if (m.platform || m.control || m.alt || m.function) return e.keystroke;
  const c = e.key_char;
  if (c && c.length === 1 && c !== " " && c >= "!") return c;
  return e.keystroke;
}

const asList = (v) => (Array.isArray(v) ? v : [v]);

/**
 * The bindings in force: defaults with the person's [keys] on top.
 * Returns { tables: {scope: Map(sequence → action)}, problems: [text] }.
 */
export function keymap(overrides = {}) {
  const problems = [];
  const keysOf = {};
  for (const [action, def] of Object.entries(ACTIONS)) keysOf[action] = def.keys;
  for (const [action, value] of Object.entries(overrides ?? {})) {
    if (!ACTIONS[action]) { problems.push(`unknown action "${action}"`); continue; }
    const list = asList(value);
    if (!list.every((k) => typeof k === "string" && k.trim())) { problems.push(`keys of "${action}" must be text`); continue; }
    keysOf[action] = list.map((k) => k.trim().replace(/\s+/g, " "));
  }
  const tables = Object.fromEntries(SCOPES.map((s) => [s, new Map()]));
  for (const [action, keys] of Object.entries(keysOf)) {
    const table = tables[ACTIONS[action].scope];
    for (const k of keys) {
      if (table.has(k)) problems.push(`"${k}" is bound twice (${table.get(k)}, ${action})`);
      table.set(k, action);
    }
  }
  return { tables, keysOf, problems };
}

/**
 * Feeds one key into a sequence: returns { action } when the keys pressed so
 * far name one, { pending } while they're the start of one, else {}.
 */
export function feed(map, scopes, pending, key) {
  const typed = pending ? `${pending} ${key}` : key;
  for (const scope of scopes) {
    const action = map.tables[scope].get(typed);
    if (action) return { action };
  }
  for (const scope of scopes) {
    for (const seq of map.tables[scope].keys()) if (seq.startsWith(`${typed} `)) return { pending: typed };
  }
  // A dead sequence: start over with this key alone.
  return pending ? feed(map, scopes, "", key) : {};
}

/** The first key of an action, for chips and hints: one that reaches Redpen if there is one. */
export const capOf = (map, action) => {
  const keys = map.keysOf[action] ?? [];
  return keys.find((k) => !map.taken?.has(k.split(" ")[0])) ?? keys[0] ?? "";
};

export const MOD_SECTION = "mod:redpen";

/**
 * Herdr's keys.json on top of Redpen's table (`keys()` from herdr, the shown
 * layout's name): `mod:redpen` bindings join the actions they run, and
 * Redpen's keys that Herdr takes first go in `taken` (key → Herdr's action).
 * Returns a new map; `own` is left as it was.
 */
export function withHerdr(own, herdrKeys, layout) {
  const sections = [MOD_SECTION, `layout:${layout}`, "global"];
  const bound = new Map(); // key → action, the most specific section first
  for (const section of sections) {
    for (const k of herdrKeys ?? []) if (k.section === section && !bound.has(k.keys)) bound.set(k.keys, k.action);
  }
  const herdr = {};
  const problems = [...own.problems];
  for (const k of herdrKeys ?? []) {
    if (k.section !== MOD_SECTION || !k.action.startsWith("redpen.")) continue;
    const action = k.action.slice(7);
    if (action.startsWith("key:") || action === "focus") continue;
    if (!ACTIONS[action]) { problems.push(`keys.json: "${k.keys}" runs redpen.${action}, which isn't an action`); continue; }
    (herdr[action] ??= []).push(k.keys);
  }
  const taken = new Map();
  const keysOf = {};
  for (const [action, keys] of Object.entries(own.keysOf)) {
    for (const key of keys) {
      const first = key.split(" ")[0];
      const by = bound.get(first);
      if (by && by !== `redpen.${action}`) taken.set(first, by);
    }
    keysOf[action] = [...(herdr[action] ?? []), ...keys.filter((k) => !(herdr[action] ?? []).includes(k))];
  }
  return { ...own, keysOf, herdr, taken, problems };
}

/** Keys Herdr takes from Redpen, for the `?` card: "ctrl-d (tab.next)". */
export const takenText = (map) => [...(map.taken ?? new Map())].map(([k, by]) => `${k} (${by})`).join(", ");
