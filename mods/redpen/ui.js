// Small drawing helpers shared by Redpen's views: buttons, icons, key caps
// and the numbered section frame (lazygit style: "[3] Reply").
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { keys } from "herdr";

let mac = null;
/** "⌘" on macOS (its keys use cmd), else "ctrl": for showing chords. */
export function platformKey() {
  if (mac === null) mac = keys().some((k) => k.keys.startsWith("cmd-"));
  return mac ? "⌘" : "ctrl";
}

/** A key as people read it: "cmd-enter" → "⌘ enter". */
export const showKey = (k) => k.replace(/^cmd-/, `${platformKey()} `).replace(/^ctrl-/, "ctrl ").replace("escape", "esc");

export const icon = (name, size = 14) => svg(`mods/redpen/icons/${name}.svg`).w(size).h(size).flex_none();

/** "#rrggbb" plus an alpha byte; theme names stay as they are. */
export const alpha = (color, aa) => (/^#[0-9a-f]{6}$/i.test(color) ? color + aa : color);

/** The colour and icon of each kind of note. */
export function kindLook(kind, t) {
  switch (kind) {
    case "approve": return { color: t.ansi2, icon: "check" };
    case "strike": return { color: t.dim, icon: "strikethrough" };
    case "file": return { color: t.ansi1, icon: "file-text" };
    default: return { color: t.ansi1, icon: "pen-line" };
  }
}

export function button(id, t, { label, iconName, primary, disabled, onClick, cap }) {
  return h_flex().id(id).h(26).px(10).gap(6).items_center().rounded(6).text_size(12.5).flex_none()
    .when(primary, (e) => e.bg(t.solid).text_color(t.solid_foreground))
    .when(!primary, (e) => e.border_1().border_color(t.input).text_color(t.foreground))
    .when(disabled, (e) => e.opacity(0.45))
    .when(!disabled, (e) => e.cursor_pointer().hover((s) => s.opacity(0.85)).on_click((_e, cx) => onClick(cx)))
    .when(!!iconName, (e) => e.child(icon(iconName, 13)))
    .when(!!label, (e) => e.child(label))
    .when(!!cap, (e) => e.child(keyCap(cap, t, primary)));
}

export function keyCap(text, t, onSolid = false) {
  return div().px(4).h(16).flex().items_center().rounded(4).text_size(10.5)
    .bg(onSolid ? alpha(t.solid_foreground, "22") : t.raised).text_color(onSolid ? t.solid_foreground : t.muted)
    .child(text);
}

/** A section with its number in the title; a coloured edge while it has the keys. */
export function section(id, t, { n, title, focused, extra, body, onFocus, grow = true, width, height }) {
  // A soft red (Redpen's ink), quieter than the pane's own focus line around it.
  const ink = t.ansi1 ?? t.accent;
  return v_flex().id(id).min_h(0).min_w(0).border_1().rounded(6)
    .border_color(focused ? alpha(ink, "73") : t.border)
    .when(grow, (e) => e.flex_1())
    .when(width != null, (e) => e.w(width).flex_none().h_full())
    .when(height != null, (e) => e.h(height).flex_none())
    .on_mouse_down("left", (_e, cx) => onFocus?.(cx))
    .child(h_flex().h(26).px(8).gap(6).items_center().flex_none().border_b_1().border_color(t.border)
      .child(div().text_size(11).font_semibold().text_color(focused ? alpha(ink, "cc") : t.dim).child(`[${n}]`))
      .child(div().flex_1().min_w(0).truncate().text_size(12).font_semibold().text_color(focused ? t.foreground : t.muted).child(title))
      .when(!!extra, (e) => e.child(extra)))
    .child(v_flex().flex_1().min_h(0).child(body));
}

/** A list row: selected rows use the selection colour, the cursor row an edge. */
export function row(id, t, { selected, cursor, onClick, children }) {
  return h_flex().id(id).px(8).py(4).gap(6).items_center().rounded(4).cursor_pointer()
    .when(selected, (e) => e.bg(t.selected))
    .when(cursor && !selected, (e) => e.bg(t.hover))
    .hover((s) => s.bg(t.hover))
    .on_click((_e, cx) => onClick(cx))
    .children(children);
}

export function statusDot(status, t) {
  const color = { working: t.working, blocked: t.blocked, done: t.done, idle: t.idle }[status] ?? t.dim;
  return div().w(7).h(7).rounded(4).flex_none().bg(color);
}

/** "14:32", or "Mon 14:32" when not today. */
export function clock(at) {
  const d = at ? new Date(at) : null;
  if (!d || isNaN(d)) return "";
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { weekday: "short" })} ${time}`;
}
