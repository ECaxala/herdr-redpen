import { View, div } from "gpui-kit";
import { h_flex, v_flex, Textarea, TextareaState } from "gpui-base";
import { checking, agents, focused, closeOverlay, props, theme, notify } from "herdr";
import { engine, errorText } from "./engine.js";
import { replyFeedback } from "./feedback.js";
import { button } from "./ui.js";

export default class Quick extends View {
  init(_p, cx) {
    this.replies = [];
    this.drafts = new Map();
    this.note = TextareaState.new({ placeholder: "Your note on this reply…", rows: 3 });
    this.note.on("change", (_e, cx) => cx.notify());
    if (checking()) return;
    const terminal = focused()?.terminal;
    this.agent = agents().find(a => a.address === terminal);
    if (!this.agent) { this.status = "Open quick annotation from an agent pane."; return; }
    this.status = "Reading recent replies…";
    cx.spawn(async cx => {
      try {
        const found = await engine("replies", ["--terminal", terminal, "--limit", "5"]);
        this.replies = found.replies;
        this.status = !this.replies.length ? "No replies yet." : found.discovery === "folder" ? "Session guessed from the agent’s folder." : found.discovery === "screen" ? "Showing terminal text." : "";
      } catch (e) { this.status = errorText(e); }
      cx.notify();
    });
  }

  send(cx) {
    const text = this.note.value().trim();
    if (this.busy || !text || !this.reply) return;
    this.busy = true;
    cx.notify();
    cx.spawn(async cx => {
      try {
        const r = await engine("send", ["--terminal", this.agent.address, ...(this.confirm ? ["--force"] : []), "--", replyFeedback(this.reply, [], text)]);
        if (r.sent) {
          notify({ title: "Redpen", body: "Note sent to " + this.agent.address });
          closeOverlay(props().overlay);
          return;
        }
        this.confirm = ["busy", "blocked"].includes(r.why);
        this.status = r.message;
      } catch (e) { this.status = errorText(e); this.confirm = false; }
      this.busy = false;
      cx.notify();
    });
  }

  render() {
    const t = theme();
    const root = v_flex().size_full().p(14).gap(8).bg(t.popover).text_color(t.foreground)
      .child(div().font_semibold().child("Quick annotation" + (this.agent ? " · " + this.agent.address : "")));
    if (this.status) root.child(div().text_size(12).text_color(t.muted).child(this.status));
    if (!this.reply) {
      if (this.replies.length) root.child(div().text_size(12).child("Choose a recent reply"));
      return root.child(v_flex().id("recent").flex_1().overflow_y_scrollbar().gap(4).children(this.replies.map((r, i) =>
        div().id("reply-" + i).p(7).rounded(5).bg(t.surface).truncate().cursor_pointer()
          .child(r.markdown.trim().replace(/\s+/g, " ") || "(empty reply)")
          .on_click((_e, cx) => { this.reply = r; this.note.set_value(this.drafts.get(r.id) ?? ""); cx.notify(); }))));
    }
    return root.child(div().id("preview").flex_1().overflow_y_scrollbar().text_size(13).child(this.reply.markdown))
      .child(Textarea.new(this.note).h(84).w_full().p(6).bg(t.background))
      .child(h_flex().gap(6).justify_end()
        .child(button("back", t, { label: "Replies", disabled: this.busy, onClick: cx => {
          this.drafts.set(this.reply.id, this.note.value()); this.reply = null; this.confirm = false; this.status = ""; cx.notify();
        } }))
        .child(button("send", t, { label: this.confirm ? "Send anyway" : "Send note", primary: true,
          disabled: this.busy || !this.note.value().trim(), onClick: cx => this.send(cx) })));
  }
}
