// The notes pane: every note of the review in reading order, the overall note,
// and the recipient picker and key card drawn over the tab.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { ACTIONS, SCOPES } from "./keymap.js";
import { KINDS } from "./feedback.js";
import { alpha, icon, kindLook, keyCap, logo, showKey, statusDot } from "./ui.js";
import { agentName } from "./messages.js";

export function notesBody(v, t) {
  const notes = v.notes();
  const overall = v.overall();
  return v_flex().id("notes-scroll").size_full().overflow_y_scrollbar().p(6).gap(4)
    .when(!notes.length, (e) => e.child(div().p(6).text_size(12).text_color(t.dim)
      .child(v.doc ? "Select text in the document (or press c, a, d on a block, a table row or cell) to add a note." : "")))
    .children(notes.map((n, i) => {
      const look = kindLook(n.kind, t);
      const where = v.noteWhere(n);
      return v_flex().id(`ov-${n.id}`).px(8).py(6).gap(2).rounded(6).cursor_pointer()
        .bg(v.focus === 4 && v.noteCursor === i ? t.selected : t.surface).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { v.noteCursor = i; v.goToNote(n, cx); })
        .child(h_flex().gap(6).items_center()
          .child(div().text_size(11).font_semibold().text_color(look.color).child(String(i + 1)))
          .child(div().text_color(look.color).child(icon(look.icon, 12)))
          .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(where))
          .when(n.state === "sent", (e) => e.child(div().text_size(10).text_color(t.dim).child("sent"))))
        .when(!!n.quote && n.kind !== "file", (e) => e.child(div().truncate().text_size(11.5).text_color(t.muted).child(n.quote.replace(/\s+/g, " "))))
        .child(div().text_size(12.5).text_color(t.foreground).child(n.text?.trim() || KINDS[n.kind]?.label || ""));
    }))
    .child(v_flex().id("overall").mt(6).px(8).py(6).gap(2).rounded(6).border_1().border_color(t.border).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (e, cx) => v.editOverall(e.position, cx))
      .child(h_flex().gap(6).items_center().text_color(t.ansi1).child(icon("notebook-pen", 12))
        .child(div().text_size(11).text_color(t.dim).child("Overall note"))
        .when(v.peek === "notes", (e) => e.child(keyCap(showKey(v.cap("overall_note")), t))))
      .child(div().text_size(12.5).text_color(overall ? t.foreground : t.dim).child(overall || "None")));
}

/** The recipient picker: the space's agents, j/k/enter/esc, or a click. */
export function picker(v, t) {
  const list = v.recipients();
  return v_flex().id("picker").absolute().top(40).right(12).w(360).p(6).gap(2).rounded(8)
    .bg(t.popover).border_1().border_color(t.border).shadow_lg()
    .on_mouse_down_out((_e, cx) => { v.picking = false; cx.notify(); })
    .child(div().px(6).py(4).text_size(11).text_color(t.dim).child("Send to which agent?"))
    .children(list.map((a, i) => h_flex().id(`pick-${i}`).px(8).py(5).gap(8).items_center().rounded(5).cursor_pointer()
      .bg(v.pickCursor === i ? t.selected : "#00000000").hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => v.pickRecipient(i, cx))
      .child(a ? statusDot(a.status, t) : div().text_color(t.dim).child(icon("copy", 12)))
      .child(div().flex_none().text_size(12.5).child(a ? agentName(a) : "Copy to the clipboard"))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(a ? `${a.tab_name}${a.status ? ` · ${a.status}` : ""}` : ""))
      .when(!!a && a.address === v.recipient(), (e) => e.child(div().text_color(t.accent).child(icon("check", 12))))));
}

const SCOPE_TITLES = { global: "Anywhere", list: "Lists", doc: "Document", visual: "Selecting (v, V)", notes: "Notes" };

/** The key card (`?`): every action and its keys, from the keymap in force. */
export function keyCard(v, t) {
  const map = v.map;
  const note = v.herdrNote();
  const groups = SCOPES.slice().reverse().map((scope) => ({
    title: SCOPE_TITLES[scope],
    rows: Object.entries(ACTIONS).filter(([, a]) => a.scope === scope).map(([name, a]) => ({ label: a.label, keys: map.keysOf[name] ?? [] })),
  }));
  return div().id("keycard").absolute().inset_0().flex().items_center().justify_center().bg(alpha(t.background, "aa"))
    .on_mouse_down("left", (_e, cx) => { v.help = false; cx.notify(); })
    .child(v_flex().id("keycard-panel").mx(16).max_w(1100).max_h(620).p(14).gap(14).rounded(10)
      .bg(t.popover).border_1().border_color(t.border).shadow_lg()
      .child(h_flex().gap(10).items_center().pb(10).border_b_1().border_color(t.border)
        .child(logo(t, 110, { word: t.foreground }))
        .child(div().flex_1().text_size(12).text_color(t.muted).child("Keys"))
        .child(h_flex().gap(4).items_center().child(keyCap("esc", t)).child(div().text_size(11).text_color(t.dim).child("close"))))
      .child(h_flex().id("keycard-keys").min_h(0).min_w(0).flex_wrap().gap_x(18).gap_y(14).items_start().overflow_y_scrollbar().children(groups.map((g) => v_flex().w(200).gap(3)
        .child(div().pb(4).text_size(11.5).font_semibold().text_color(t.foreground).child(g.title))
        .children(g.rows.map((r) => h_flex().gap(6).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.muted).child(r.label))
          .children(r.keys.slice(0, 2).map((k) => {
            // A key Herdr takes first never reaches Redpen: struck out.
            const cap = keyCap(showKey(k), t);
            return map.taken.has(k.split(" ")[0]) ? cap.line_through().opacity(0.5) : cap;
          })))))))
      // Where keys come from, and what keys.json changes.
      .child(v_flex().flex_none().pt(10).gap(2).border_t_1().border_color(t.border).text_size(11).text_color(t.dim)
        .child(div().whitespace_normal().child(v.configNote()))
        .when(!!note, (e) => e.child(div().whitespace_normal().text_color(t.ansi3).child(note)))));
}
