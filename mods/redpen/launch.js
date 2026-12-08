// The launchers' work (`mod.open:redpen-messages`, `mod.open:redpen-files`):
// one Redpen tab per space. From another tab: remember it, ask the Redpen
// tab for the mode, select the tab (or make it) and give it the keyboard.
// From the Redpen tab in that mode: back to the tab you came from.
// The tab holds three panes of the redpen mod (props.part): list, doc and
// notes, left to right; ensurePanes makes the missing ones.
// The launcher folders link to this file; the installer copies it.
import { checking, closeOverlay, focused, notify, panes, props, run, setShared, shared, spaces } from "herdr";

export const TABS = "redpen.tabs"; // { space: tab }
export const ORIGINS = "redpen.origins"; // { space: tab }
export const REQUEST = "redpen.request"; // { space, mode, terminal, cwd, at }
export const MODES = "redpen.modes"; // { space: mode }, what each Redpen tab shows
export const PANES = "redpen.panes"; // { space: { tab, list, doc, notes, sized } }: the tab's panes
export const PARTS = ["list", "doc", "notes"];
/** A pane's name in Herdr's pane header (the red pen inside ties the three together). */
export const paneName = (part, mode) => (part === "list" ? (mode === "files" ? "Files" : "Replies") : part === "doc" ? "Review" : "Notes");

const redpenPane = (tab) => panes().find((p) => p.mod === "redpen" && p.tab === tab) ?? null;

/** The space's Redpen tab, if it still exists. */
export function redpenTab(space) {
  const tabs = space.tabs.map((t) => t.id);
  const known = shared(TABS)?.[space.id];
  if (known && tabs.includes(known) && redpenPane(known)) return known;
  return tabs.find((t) => redpenPane(t)) ?? null;
}

const put = (key, space, value) => setShared(key, { ...(shared(key) ?? {}), [space]: value });

/** The pane showing a part of the space's Redpen tab, if it's there. */
export function paneOf(space, part) {
  const rec = shared(PANES)?.[space];
  const id = rec?.[part];
  return id && panes().some((p) => p.pane === id && p.mod === "redpen") ? id : null;
}

/**
 * Gives the space's Redpen tab its three panes, list | doc | notes: the
 * missing ones are split in (a tab from before the split has only its list;
 * a closed pane comes back, so the panes can't be closed one by one). Herdr
 * doesn't tell a mod which pane it is, so the ids are kept in PANES. After a
 * change the side panes are marked for their width (main.js fitWidth).
 */
export async function ensurePanes(space, tab, cx) {
  const busy = (globalThis.__redpenEnsuring ??= {});
  if (busy[space] && Date.now() - busy[space] < 5000) return shared(PANES)?.[space] ?? null;
  busy[space] = Date.now();
  try {
    const inTab = () => panes().filter((p) => p.tab === tab && p.mod === "redpen").map((p) => p.pane);
    const have = inTab();
    const old = shared(PANES)?.[space];
    const rec = old?.tab === tab ? { ...old } : { tab };
    for (const part of PARTS) if (rec[part] && !have.includes(rec[part])) delete rec[part];
    const unknown = have.filter((id) => !PARTS.some((part) => rec[part] === id));
    if (!rec.list && unknown.length) rec.list = unknown.shift();
    const split = async (from, part) => {
      const before = new Set(inTab());
      run("pane.split", { pane: from, direction: "right", mod: "redpen", props: { space, part } });
      for (let i = 0; i < 80; i++) {
        const made = inTab().find((id) => !before.has(id));
        if (made) return made;
        await cx.sleep(25);
      }
      throw new Error("Redpen's panes didn't open.");
    };
    let made = false;
    if (!rec.list) {
      // Splits go right only: split the leftmost pane, then swap the new one before it.
      const first = rec.doc ?? rec.notes;
      if (!first) return null;
      rec.list = await split(first, "list");
      run("pane.swap", { pane: rec.list, target: first });
      made = true;
    }
    if (!rec.doc) { rec.doc = await split(rec.list, "doc"); made = true; }
    if (!rec.notes) { rec.notes = await split(rec.doc, "notes"); made = true; }
    if (made) rec.sized = { list: false, notes: false };
    const mode = shared(MODES)?.[space] ?? "messages";
    for (const part of PARTS) {
      const name = paneName(part, mode);
      if (panes().find((p) => p.pane === rec[part])?.name !== name) run("pane.rename", { pane: rec[part], name });
    }
    put(PANES, space, rec);
    return rec;
  } finally {
    delete busy[space];
  }
}

export function launch(mode, cx) {
  if (checking()) return;
  const overlay = props()?.overlay;
  cx.spawn(async (cx) => {
    try {
      await open(mode, cx);
    } catch (e) {
      notify({ title: "Redpen", body: String(e?.message ?? e), level: "error" });
    } finally {
      if (overlay) closeOverlay(overlay);
    }
  });
}

async function open(mode, cx) {
  const f = focused();
  const space = spaces().find((s) => s.id === f?.space);
  if (!space) throw new Error("Open a space first.");
  if (space.machine) throw new Error("Redpen works on spaces on this computer for now.");
  const own = redpenTab(space);
  if (own && own === f.tab) {
    if ((shared(MODES)?.[space.id] ?? "messages") === mode) {
      const back = shared(ORIGINS)?.[space.id];
      if (back && space.tabs.some((t) => t.id === back)) run("tab.select", { id: back });
      return;
    }
    setShared(REQUEST, { space: space.id, mode, at: Date.now() });
    return;
  }
  put(ORIGINS, space.id, f.tab);
  setShared(REQUEST, { space: space.id, mode, terminal: f.terminal ?? null, cwd: f.cwd ?? null, at: Date.now() });
  let tab = own;
  if (tab) run("tab.select", { id: tab });
  else {
    const before = new Set(space.tabs.map((t) => t.id));
    run("tab.new", { name: "Redpen", space: space.id, mod: "redpen", props: { space: space.id, part: "list" } });
    for (let i = 0; i < 60 && !tab; i++) {
      tab = spaces().find((s) => s.id === space.id)?.tabs.find((t) => !before.has(t.id) && redpenPane(t.id))?.id ?? null;
      if (!tab) await cx.sleep(50);
    }
    if (!tab) throw new Error("The Redpen tab didn't open.");
  }
  put(TABS, space.id, tab);
  const rec = await ensurePanes(space.id, tab, cx);
  const pane = rec?.[mode === "files" ? "list" : "doc"] ?? redpenPane(tab)?.pane;
  if (pane) run("pane.focus", { pane });
}
