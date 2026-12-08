// cmd-alt-a: the space's Redpen tab, showing the files of the focused
// terminal's repository. Pressed again in that tab: back to where you were.
// Draws nothing.
import { View, div } from "gpui-kit";
import { launch } from "./launch.js";

export default class RedpenFiles extends View {
  init(_props, cx) { launch("files", cx); }
  render() { return div(); }
}
