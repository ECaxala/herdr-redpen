// Redpen's note card: a popup beside the selection where a note is written.
// Props: { space, id, kind, quote, text, where }. It answers through shared
// "redpen.card" = { space, id, action: "save" | "cancel", kind, text, at } and
// closes itself. Keys: cmd-enter saves, escape cancels; 1/2/3 with alt pick
// the kind.
import { View, div } from "gpui-kit";
import { h_flex, v_flex, TextareaState, Textarea } from "gpui-base";
import { closeOverlay, props, setShared, theme } from "herdr";
import { alpha, button, icon, kindLook, showKey } from "./ui.js";

const KINDS = [["comment", "Comment"], ["approve", "Looks good"], ["strike", "Delete"]];

export default class RedpenCard extends View {
  init(p, cx) {
    this.p = p ?? props() ?? {};
    this.kind = this.p.kind ?? "comment";
    this.answered = false;
    const placeholder = { file: "Note on the whole file…", overall: "Overall note on the review…" }[this.kind] ?? "Your note…";
    this.text = TextareaState.new({ placeholder, rows: 4, value: this.p.text ?? "" });
    this.text.on("change", (_e, cx) => cx.notify());
    this.text.focus();
  }

  answer(action) {
    if (this.answered) return;
    this.answered = true;
    setShared("redpen.card", { space: this.p.space, id: this.p.id, action, kind: this.kind, text: this.text.value(), at: Date.now() });
    closeOverlay(this.p.overlay ?? props()?.overlay);
  }

  close() { this.answer("cancel"); }

  render() {
    const t = theme();
    const look = this.kind === "overall" ? { color: t.ansi1, icon: "notebook-pen" } : kindLook(this.kind, t);
    const fixed = this.kind === "file" || this.kind === "overall";
    const needsText = this.kind === "comment" || this.kind === "file";
    const ready = !needsText || this.text.value().trim();
    return v_flex().id("card").size_full().p(10).gap(8).bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => {
        const mod = e.modifiers?.platform || e.modifiers?.control;
        if (e.key === "enter" && mod) { if (ready) this.answer("save"); cx.stop_propagation(); }
        else if (e.key === "escape") { this.answer("cancel"); cx.stop_propagation(); }
        else if (e.modifiers?.alt && ["1", "2", "3"].includes(e.key) && !fixed) { this.kind = KINDS[Number(e.key) - 1][0]; cx.notify(); cx.stop_propagation(); }
      })
      .child(h_flex().gap(6).items_center()
        .child(div().text_color(look.color).child(icon(look.icon, 14)))
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(this.p.where ?? (this.p.quote ? this.p.quote.replace(/\s+/g, " ") : "")))
        .when(!fixed, (e) => e.children(KINDS.map(([k, label], i) => {
          const l = kindLook(k, t);
          const on = this.kind === k;
          return h_flex().id(`k-${k}`).h(22).px(6).gap(4).items_center().rounded(5).cursor_pointer().text_size(11)
            .text_color(on ? l.color : t.dim).when(on, (s) => s.bg(alpha(l.color === t.dim ? t.foreground : l.color, "1f")))
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => { this.kind = k; cx.notify(); })
            .child(icon(l.icon, 12)).child(`${label}`);
        }))))
      .child(Textarea.new(this.text).w_full().flex_1().px(8).py(6).rounded(6).border_1().border_color(t.input).bg(t.background).text_size(12.5))
      .child(h_flex().gap(6).justify_end().items_center()
        .child(div().flex_1().text_size(10.5).text_color(t.dim).child(needsText ? "" : "Text optional"))
        .child(button("cancel", t, { label: "Cancel", cap: "esc", onClick: () => this.answer("cancel") }))
        .child(button("save", t, { label: this.p.text || this.kind === "overall" ? "Save" : "Add", primary: true, cap: showKey("cmd-enter"), disabled: !ready, onClick: () => this.answer("save") })));
  }
}
