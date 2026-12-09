import { div } from "gpui-kit";
import { h_flex, v_flex, Textarea } from "gpui-base";
import { button, icon, keyCap, kindLook } from "./ui.js";

export function composerView(v, t, draft, fieldHeight = null) {
  const { note, text } = draft;
  const look = kindLook(note.kind, t);
  const title = note.kind === "file" ? "Note on the whole file" : note.text ? "Edit comment" : "Comment";
  return v_flex().id("inline-composer").w_full().min_w(0).flex_none().my(4).p(8).gap(6)
    .rounded(6).border_1().border_color(t.border).border_l(2).bg(t.surface)
    .on_key_down((e, cx) => {
      if (e.key === "escape") { cx.stop_propagation(); v.finishComposer(false, cx); }
    })
    .child(h_flex().gap(6).items_center().text_color(look.color)
      .child(icon(look.icon, 13))
      .child(div().text_size(12).font_semibold().child(title)))
    .child(Textarea.new(text).w_full().px(8).py(4).rounded(5).border_1().border_color(t.input)
      .bg(t.background).font_family(fieldHeight == null ? v.uiFont() : v.monoFont()).text_size(13)
      .when(fieldHeight != null, (e) => e.h(fieldHeight)))
    .child(h_flex().gap(6).items_center()
      .child(h_flex().gap(4).flex_1().min_w(0).overflow_hidden().items_center()
        .child(keyCap("⇧ Enter", t))
        .child(div().text_size(11).truncate().text_color(t.dim).child("New line")))
      .child(button("cancel-comment", t, { label: "Cancel", cap: "Esc", onClick: (cx) => v.finishComposer(false, cx) }))
      .child(button("save-comment", t, { label: note.text ? "Save" : "Add", cap: "Enter", primary: true,
        disabled: !text.value().trim(), onClick: (cx) => v.finishComposer(true, cx) })));
}
