// cmd-shift-a: the space's Redpen tab, showing the focused agent's replies.
// Pressed again in that tab: back to where you were. Draws nothing.
import { View, div } from "gpui-kit";
import { launch } from "./launch.js";

export default class RedpenMessages extends View {
  init(_props, cx) { launch("messages", cx); }
  render() { return div(); }
}
