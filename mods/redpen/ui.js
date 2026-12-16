// Small drawing helpers shared by Redpen's views: buttons, icons, key caps
// and the section title row.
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
    case "strike": return { color: t.ansi1, icon: "strikethrough" };
    case "file": return { color: t.ansi1, icon: "file-text" };
    default: return { color: t.ansi3, icon: "pen-line" };
  }
}

/** A quick mark (looks good / delete without text): drawn on its lines, not as a card. */
export const isMark = (n) => (n.kind === "approve" || n.kind === "strike") && !n.text?.trim();

/** A mark's icon, plain: for places that can't take a handler (virtual list rows). */
export function markGlyph(t, n, size = 13) {
  const strike = n.kind === "strike";
  return div().flex_none().text_color(strike ? t.ansi1 : t.ansi2).child(icon(strike ? "pen-line" : "check", size));
}

/** The small icon a mark leaves at the end of its lines: a click selects it in Notes. */
export function markIcon(v, t, n) {
  return markGlyph(t, n).id(`mk-${n.id}`).cursor_pointer()
    .hover((s) => s.opacity(0.7)).tooltip("Select in Notes")
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); v.editNote(n, cx); });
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

/**
 * A section inside one of the tab's panes: its title on top, accented while
 * it has the keys. Herdr frames the pane itself, so no border.
 */
export function block(id, t, { title, active, extra, body, onFocus, grow = true, height, divided = false, lead = null }) {
  return v_flex().id(id).min_h(0).min_w(0)
    .when(grow, (e) => e.flex_1())
    .when(height != null, (e) => e.h(height).flex_none())
    .when(divided, (e) => e.border_t_1().border_color(t.border))
    .on_mouse_down("left", (_e, cx) => onFocus?.(cx))
    .child(h_flex().h(28).px(10).gap(6).items_center().flex_none().border_b_1().border_color(t.border)
      .when(!!lead, (e) => e.child(div().flex_none().text_color(t.ansi1).child(lead)))
      .child(div().flex_1().min_w(0).truncate().text_size(12).font_semibold().text_color(active ? t.accent : t.muted).child(title))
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

/** The Redpen logo, drawn in the theme: the wordmark in `word`, brackets and pen in `mark`. */
export function logo(t, width = 240, { word = t.muted, mark = t.ansi1 } = {}) {
  const w = width, h = Math.round((width * 82) / 392);
  return div().relative().w(w).h(h).flex_none()
    .child(svg("mods/redpen/logo/word.svg").absolute().top(0).left(0).w(w).h(h).text_color(word))
    .child(svg("mods/redpen/logo/mark.svg").absolute().top(0).left(0).w(w).h(h).text_color(mark));
}

/** Redpen's name in a 40 px banner: the logo, small, its word in the text colour. */
export const brand = (t) => logo(t, 92, { word: t.foreground });

/** What the document pane shows with nothing open: the logo and a quiet hint. */
export function emptyDoc(t, hint) {
  return v_flex().id("doc-empty").size_full().items_center().justify_center().gap(14).p(24)
    .child(logo(t))
    .when(!!hint, (e) => e.child(div().max_w(360).text_center().text_size(12.5).text_color(t.dim).child(hint)));
}
