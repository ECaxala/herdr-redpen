// Redpen: mark up the agent's last reply and send the comments back.
// Opens as a dialog over the focused agent (else the space's
// focused or first agent) and shows its last reply as Markdown (reply.js).
// Select text, write a comment, Add (cmd-enter): the passage is highlighted and
// the comment listed on the right (click one to edit it, × drops it). An
// optional overall note goes last. Send types everything into the agent as one
// numbered message (asks first when it's working or blocked); Copy puts it on
// the clipboard. Drafts are kept per agent and reply until sent, so closing the
// dialog loses nothing. Keys: cmd-enter adds the comment (or sends), Esc cancels
// the comment (or closes).
import { View, div } from "gpui-kit";
import { v_flex, h_flex, TextView, TextareaState, Textarea } from "gpui-base";
import { agents, focused, hc, exec, notify, props, closeOverlay, theme, checking } from "herdr";
import { loadReply } from "./reply.js";

// The first clipboard tool this machine has (macOS, Wayland, X11).
const COPY = 'for c in pbcopy wl-copy "xclip -selection clipboard" "xsel -ib"; do command -v ${c%% *} >/dev/null && { printf %s "$1" | $c; exit; }; done; echo "no clipboard tool (pbcopy, wl-copy, xclip, xsel)" >&2; exit 1';

const agentName = (a) => a.pane_name || a.program?.name || a.app || a.address;

function targetAgent() {
  const f = focused() ?? {};
  const list = agents();
  return list.find((a) => a.address === f.terminal)
    ?? list.find((a) => a.space === f.space && a.focused)
    ?? list.find((a) => a.space === f.space)
    ?? null;
}

function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

const quoted = (text) => text.split("\n").map((l) => `> ${l}`).join("\n");

/** One numbered annotation per comment, then the overall note. */
export function feedback(annotations, note) {
  const parts = ["Feedback on your last reply:"];
  annotations.forEach((a, i) => parts.push(`## Annotation ${i + 1}\nComment on:\n${quoted(a.quote)}\n\n${a.comment}`));
  if (note.trim()) parts.push(`## Overall\n${note.trim()}`);
  return parts.join("\n\n");
}

// "#rrggbb" plus an alpha byte; theme names stay as they are.
const alpha = (color, aa) => (/^#[0-9a-f]{6}$/i.test(color) ? color + aa : color);

export default class Redpen extends View {
  init(_props, cx) {
    this.agent = targetAgent();
    this.reply = null;
    this.error = null;
    this.annotations = [];
    this.pending = null; // { start?, end?, quote } while a comment is written
    this.editing = -1;
    this.confirm = false;
    this.handle = cx.focus_handle();
    this.comment = TextareaState.new({ placeholder: "Your comment on the selected text…", rows: 3 });
    this.comment.on("change", (_e, cx) => cx.notify());
    this.note = TextareaState.new({ placeholder: "Overall note (optional)…", rows: 3 });
    this.note.on("change", (_e, cx) => { this.save(); cx.notify(); });
    this.handle.focus();
    if (checking() || !this.agent) return;
    cx.spawn(async (cx) => this.load(cx));
  }

  async load(cx) {
    this.error = null;
    try {
      this.reply = await loadReply(this.agent.address);
      this.annotations = [];
      this.restore();
    } catch (e) {
      this.error = String(e?.message ?? e);
    }
    cx.notify();
  }

  get key() { return `draft:${this.agent?.address}`; }

  restore() {
    try {
      const d = JSON.parse(localStorage.getItem(this.key) ?? "null");
      if (d && d.reply === hash(this.reply.markdown)) {
        this.annotations = d.annotations ?? [];
        this.note.set_value(d.note ?? "");
      }
    } catch { /* no draft */ }
  }

  save() {
    if (!this.reply) return;
    const note = this.note.value();
    if (!this.annotations.length && !note.trim()) localStorage.removeItem(this.key);
    else localStorage.setItem(this.key, JSON.stringify({ reply: hash(this.reply.markdown), annotations: this.annotations, note }));
  }

  close() { closeOverlay(props()?.overlay); }

  select(s, cx) {
    // A cleared selection (clicking into the comment box) keeps the comment going.
    if (!s?.text) return;
    this.pending = { quote: s.text, ...(s.range ? { start: s.range.start, end: s.range.end } : {}) };
    this.editing = -1;
    this.comment.set_value("");
    this.comment.focus();
    cx.notify();
  }

  edit(i, cx) {
    const a = this.annotations[i];
    this.pending = { quote: a.quote, start: a.start, end: a.end };
    this.editing = i;
    this.comment.set_value(a.comment);
    this.comment.focus();
    cx.notify();
  }

  cancel(cx) {
    this.pending = null;
    this.editing = -1;
    this.comment.set_value("");
    this.handle.focus();
    cx.notify();
  }

  add(cx) {
    const comment = this.comment.value().trim();
    if (!this.pending || !comment) return;
    const a = { ...this.pending, comment };
    if (this.editing >= 0) this.annotations[this.editing] = a;
    else {
      this.annotations.push(a);
      // In reading order, as the agent will go through them.
      this.annotations.sort((x, y) => (x.start ?? Infinity) - (y.start ?? Infinity));
    }
    this.save();
    this.cancel(cx);
  }

  remove(i, cx) {
    this.annotations.splice(i, 1);
    if (this.editing === i) this.cancel(cx);
    this.save();
    cx.notify();
  }

  get message() { return feedback(this.annotations, this.note.value()); }
  get empty() { return !this.annotations.length && !this.note.value().trim(); }

  async copy() {
    const r = await exec("sh", ["-c", COPY, "sh", this.message]);
    if (r.code === 0) notify({ title: "Feedback copied", body: `${this.annotations.length} comments`, level: "success" });
    else notify({ title: "Copy failed", body: r.stderr.trim().slice(0, 200), level: "error" });
  }

  async send(cx) {
    if (this.empty) return;
    const live = agents().find((a) => a.address === this.agent.address);
    if (!live) { notify({ title: "The agent is gone", body: "Copy the feedback instead.", level: "warning" }); return; }
    if ((live.status === "working" || live.status === "blocked") && !this.confirm) {
      this.confirm = true;
      cx.notify();
      return;
    }
    const r = await hc(["send", ...(this.confirm ? ["--force"] : []), "--", this.agent.address, this.message])
      .catch((e) => ({ code: 1, stdout: "", stderr: String(e) }));
    if (r.code !== 0) {
      notify({ title: "Send failed", body: (r.stderr || r.stdout).trim().slice(0, 200), level: "error" });
      return;
    }
    localStorage.removeItem(this.key);
    notify({ title: `Sent to ${agentName(live)}`, body: `${this.annotations.length} comments`, level: "success" });
    this.close();
  }

  button(id, label, t, { primary, disabled, onClick } = {}) {
    return div().id(id).h(28).px(12).flex().items_center().rounded(7).text_size(12.5)
      .when(primary, (e) => e.bg(t.solid).text_color(t.solid_foreground))
      .when(!primary, (e) => e.border_1().border_color(t.input).text_color(t.foreground))
      .when(disabled, (e) => e.opacity(0.45))
      .when(!disabled, (e) => e.cursor_pointer().hover((s) => s.opacity(0.85)).on_click((_e, cx) => onClick(cx)))
      .child(label);
  }

  renderReply(t) {
    if (!this.agent) return div().p(20).text_color(t.muted).child("No agent here. Focus an agent's pane and open this again.");
    if (this.error) return div().p(20).text_color(t.blocked).child(this.error);
    if (!this.reply) return div().p(20).text_color(t.muted).child("Reading the last reply…");
    let view = TextView.markdown("reply", this.reply.markdown).selectable(true)
      .on_selection_change((s, cx) => this.select(s, cx));
    for (const a of this.annotations) if (a.start != null) view = view.highlight_range(a.start, a.end, alpha(t.ansi1, "33"));
    if (this.pending?.start != null) view = view.highlight_range(this.pending.start, this.pending.end, alpha(t.ansi1, "66"));
    return div().id("reply-scroll").size_full().overflow_y_scrollbar().px(22).py(16).text_size(13.5).child(view);
  }

  renderSide(t) {
    const p = this.pending;
    const composer = p && v_flex().gap(6).p(10).rounded(9).border_1().border_color(t.ansi1).bg(t.surface)
      .child(div().text_size(11).text_color(t.dim).child(this.editing >= 0 ? `Edit comment ${this.editing + 1} on` : "Comment on"))
      .child(div().text_size(12).text_color(t.muted).max_h(72).overflow_hidden().child(p.quote))
      .child(Textarea.new(this.comment).w_full().px(8).py(6).rounded(7).border_1().border_color(t.input).bg(t.background).text_size(12.5).text_color(t.foreground))
      .child(h_flex().gap(6).justify_end()
        .child(this.button("cancel", "Cancel", t, { onClick: (cx) => this.cancel(cx) }))
        .child(this.button("add", this.editing >= 0 ? "Save" : "Add", t, { primary: true, disabled: !this.comment.value().trim(), onClick: (cx) => this.add(cx) })));
    const list = this.annotations.map((a, i) =>
      v_flex().id(`a-${i}`).gap(3).p(8).rounded(8).cursor_pointer()
        .bg(this.editing === i ? t.selected : t.surface).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => this.edit(i, cx))
        .child(h_flex().gap(6).items_start()
          .child(div().text_size(11).font_semibold().text_color(t.ansi1).child(String(i + 1)))
          .child(div().flex_1().min_w(0).text_size(11.5).text_color(t.dim).truncate().child(a.quote.replace(/\s+/g, " ")))
          .child(div().id(`x-${i}`).px(4).text_size(12).text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); this.remove(i, cx); }).child("×")))
        .child(div().text_size(12.5).text_color(t.foreground).child(a.comment)));
    return v_flex().w(320).h_full().min_h(0).border_l_1().border_color(t.border).bg(t.chrome)
      .child(v_flex().id("side-scroll").flex_1().min_h(0).overflow_y_scrollbar().p(10).gap(8)
        .when(!p && !this.annotations.length, (e) => e.child(div().text_size(12).text_color(t.dim).child("Select text in the reply to comment on it.")))
        .when(!!composer, (e) => e.child(composer))
        .children(list))
      .child(v_flex().p(10).gap(8).border_t_1().border_color(t.border)
        .child(Textarea.new(this.note).w_full().px(8).py(6).rounded(7).border_1().border_color(t.input).bg(t.background).text_size(12.5).text_color(t.foreground))
        .when(this.confirm, (e) => e.child(div().text_size(11.5).text_color(t.blocked).child(`${agentName(this.agent)} is busy. Send anyway?`)))
        .child(h_flex().gap(6).justify_end()
          .child(this.button("copy", "Copy", t, { disabled: this.empty, onClick: () => this.copy() }))
          .child(this.button("send", this.confirm ? "Send anyway" : "Send", t, { primary: true, disabled: this.empty || !this.agent, onClick: (cx) => this.send(cx) }))));
  }

  render() {
    const t = theme();
    const n = this.annotations.length;
    return v_flex().id("redpen").size_full().min_h(0).bg(t.popover).text_color(t.foreground).track_focus(this.handle)
      .on_key_down((e, cx) => {
        const mod = e.modifiers?.platform || e.modifiers?.control;
        if (e.key === "escape") { this.pending ? this.cancel(cx) : this.close(); cx.stop_propagation(); }
        else if (e.key === "enter" && mod) { this.pending ? this.add(cx) : this.send(cx); cx.stop_propagation(); }
      })
      .child(h_flex().h(44).px(16).gap(10).items_center().border_b_1().border_color(t.border)
        .child(div().text_size(14.5).font_semibold().child("Redpen"))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim)
          .child(this.agent ? `${agentName(this.agent)} · ${this.agent.tab_name || this.agent.space_name}${this.reply?.source === "screen" ? " · terminal text" : ""}${n ? ` · ${n} comment${n > 1 ? "s" : ""}` : ""}` : ""))
        .when(!!this.agent, (e) => e.child(this.button("reload", "Reload", t, { onClick: (cx) => { this.reply = null; cx.notify(); cx.spawn(async (cx) => this.load(cx)); } })))
        .child(div().text_size(11).text_color(t.dim).child("⌘Enter add / send · Esc")))
      .child(h_flex().flex_1().min_h(0)
        .child(div().flex_1().min_w(0).h_full().bg(t.background).child(this.renderReply(t)))
        .child(this.renderSide(t)));
  }
}
