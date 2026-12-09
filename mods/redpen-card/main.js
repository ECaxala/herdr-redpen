// Redpen's note card: a popup beside the selection where a note is written.
// Props: { space, id, kind, quote, text, where }. It answers through shared
// "redpen.card" = { space, id, action: "save" | "cancel", text, at } and
// closes itself. Enter saves, shift-enter inserts a newline, escape cancels.
import { View, div } from "gpui-kit";
import { h_flex, v_flex, TextareaState, Textarea } from "gpui-base";
import { closeOverlay, props, setShared, theme } from "herdr";
import { button, icon, kindLook } from "./ui.js";

export default class RedpenCard extends View {
  init(p, cx) {
    this.p = p ?? props() ?? {};
    this.kind = this.p.kind ?? "comment";
    this.answered = false;
    const placeholder = { file: "Note on the whole file…", overall: "Overall note on the review…" }[this.kind] ?? "Your note…";
    this.text = TextareaState.new({ placeholder, rows: 4, value: this.p.text ?? "" });
    this.text.on("change", (_e, cx) => cx.notify());
    this.text.on("submit", (e) => {
      if (!e?.shift && (this.kind === "overall" || this.text.value().trim())) this.answer("save");
    });
    this.text.focus();
  }

  answer(action) {
    if (this.answered) return;
    this.answered = true;
    setShared("redpen.card", { space: this.p.space, id: this.p.id, action, text: this.text.value(), at: Date.now() });
    closeOverlay(this.p.overlay ?? props()?.overlay);
  }

  close() { this.answer("cancel"); }

  render() {
    const t = theme();
    const look = this.kind === "overall" ? { color: t.ansi1, icon: "notebook-pen" } : kindLook(this.kind, t);
    const title = this.kind === "comment" ? "Comment" : this.p.where;
    const ready = this.kind === "overall" || Boolean(this.text.value().trim());
    return v_flex().id("card").size_full().p(10).gap(8).bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => {
        if (e.key === "escape") { this.answer("cancel"); cx.stop_propagation(); }
      })
      .child(h_flex().gap(6).items_center()
        .child(div().text_color(look.color).child(icon(look.icon, 14)))
        .child(div().min_w(0).truncate().text_size(12).font_semibold().child(title ?? "Note"))
        .when(this.kind === "comment" && Boolean(this.p.quote), (e) => e.child(div().flex_1().min_w(0).truncate()
          .text_size(11.5).text_color(t.dim).child(this.p.quote.replace(/\s+/g, " ")))))
      .child(Textarea.new(this.text).w_full().flex_1().px(8).py(6).rounded(6).border_1().border_color(t.input).bg(t.background).text_size(12.5))
      .child(h_flex().gap(6).justify_end().items_center()
        .child(button("cancel", t, { label: "Cancel", cap: "esc", onClick: () => this.answer("cancel") }))
        .child(button("save", t, { label: this.p.text || this.kind === "overall" ? "Save" : "Add", primary: true, cap: "Enter", disabled: !ready, onClick: () => this.answer("save") })));
  }
}
