// The launchers' work (`mod.open:redpen-messages`, `mod.open:redpen-files`):
// one Redpen tab per space. From another tab: remember it, ask the Redpen
// tab for the mode, select the tab (or make it) and give it the keyboard.
// From the Redpen tab in that mode: back to the tab you came from.
// The launcher folders link to this file; the installer copies it.
import { checking, closeOverlay, focused, notify, panes, props, run, setShared, shared, spaces } from "herdr";

export const TABS = "redpen.tabs"; // { space: tab }
export const ORIGINS = "redpen.origins"; // { space: tab }
export const REQUEST = "redpen.request"; // { space, mode, terminal, cwd, at }
export const MODES = "redpen.modes"; // { space: mode }, what each Redpen tab shows

const redpenPane = (tab) => panes().find((p) => p.mod === "redpen" && p.tab === tab) ?? null;

/** The space's Redpen tab, if it still exists. */
export function redpenTab(space) {
  const tabs = space.tabs.map((t) => t.id);
  const known = shared(TABS)?.[space.id];
  if (known && tabs.includes(known) && redpenPane(known)) return known;
  return tabs.find((t) => redpenPane(t)) ?? null;
}

const put = (key, space, value) => setShared(key, { ...(shared(key) ?? {}), [space]: value });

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
    run("tab.new", { name: "Redpen", space: space.id, mod: "redpen", props: { space: space.id } });
    for (let i = 0; i < 60 && !tab; i++) {
      tab = spaces().find((s) => s.id === space.id)?.tabs.find((t) => !before.has(t.id) && redpenPane(t.id))?.id ?? null;
      if (!tab) await cx.sleep(50);
    }
    if (!tab) throw new Error("The Redpen tab didn't open.");
  }
  put(TABS, space.id, tab);
  const pane = redpenPane(tab);
  if (pane) run("pane.focus", { pane: pane.pane });
}
