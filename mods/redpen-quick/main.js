// ctrl-shift-.: Redpen's Review pane for the focused agent, in a large
// overlay. Pick a reply with j/k, then annotate it inline as in the tab.
// Draws nothing itself: it opens the redpen mod in quick mode and closes.
import { View, div } from "gpui-kit";
import { agents, checking, closeOverlay, focused, notify, openOverlay, props } from "herdr";

export default class RedpenQuick extends View {
  init() {
    if (checking()) return;
    const f = focused();
    const agent = agents().find((a) => a.address === f?.terminal);
    // Close first: closing this copy later would cancel the new overlay's
    // first engine call, still in flight then.
    closeOverlay(props()?.overlay);
    if (!agent) notify({ title: "Redpen", body: "Focus an agent's pane, then open quick annotation.", level: "info" });
    else openOverlay({ mod: "redpen", kind: "window", key: "redpen-quick", width: 0.78, height: 0.88,
      props: { space: f.space, terminal: agent.address, quick: true } });
  }
  render() { return div(); }
}
