// Redpen: mark up an agent's replies (and files) and send the notes back.
//
// One tab per space (launch.js opens it). Replies mode: [1] the space's
// agents, [2] the chosen agent's replies, [3] the reply as a document,
// [4] the notes. The digits jump between sections, Tab cycles; every action
// has keys (keymap.js, `?` shows them, ~/.config/redpen/config.toml changes
// them). Selecting text opens the note card (mod redpen-card) beside it.
// The engine (`bin/redpen`) reads sessions, keeps drafts and sends.
import { View, div } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle, InputState, Input } from "gpui-base";
import { checking, focused, nextCommand, notify, openOverlay, props, run, setShared, shared, spaces, theme } from "herdr";
import { engine, errorText } from "./engine.js";
import { ACTIONS, feed, keymap, keyOf, capOf } from "./keymap.js";
import { replyFeedback, KINDS } from "./feedback.js";
import { first, move, visibleText } from "./cursor.js";
import { documentBody, wholeBlock } from "./doc.js";
import { agentName, agentsBody, loadReplies, repliesBody, spaceAgents } from "./messages.js";
import { keyCard, notesBody, picker } from "./notes.js";
import { button, icon, keyCap, section, showKey } from "./ui.js";
import { MODES, ORIGINS, REQUEST } from "./launch.js";

const CARD = "redpen.card";
const RECIPIENTS = "redpen.recipients"; // { space: { mode: address | "copy" } }
let ids = 0;
const newId = () => `n${Date.now().toString(36)}${(ids++).toString(36)}`;

/** A task that runs `work` whenever kicked (from render, where cx can't be used). */
function waker(cx, work) {
  let wake = null;
  let due = false;
  cx.spawn(async (cx) => {
    for (;;) {
      if (!due) await new Promise((resolve) => (wake = resolve));
      due = false;
      wake = null;
      try { await work(cx); } catch (e) { console.error(`redpen: ${errorText(e)}`); }
    }
  });
  return () => { due = true; if (wake) wake(); };
}

export default class Redpen extends View {
  init(p, cx) {
    this.space = p?.space ?? props()?.space ?? focused()?.space;
    this.mode = "messages";
    this.focus = 3;
    this.listCursor = { 1: 0, 2: 0 };
    this.noteCursor = 0;
    this.agent = null;
    this.replies = new Map();
    this.draftCounts = new Map();
    this.doc = null;
    this.review = null;
    this.cursor = 0;
    this.visual = null;
    this.match = null;
    this.picking = false;
    this.pickCursor = 0;
    this.help = false;
    this.pending = "";
    this.flash = null;
    this.confirm = false;
    this.settings = { replies: 25 };
    this.map = keymap();
    this.configProblems = [];
    this.configPath = "~/.config/redpen/config.toml";
    this.docScroll = ScrollHandle.new();
    this.search = InputState.new({ placeholder: "Search the document…" });
    this.search.on("submit", (_e, cx) => { this.findNext(1, cx); this.searching = false; this.handle.focus(); cx.notify(); });
    this.searching = false;
    this.handle = cx.focus_handle();
    const req = shared(REQUEST);
    // A request made just before this tab opened is for it.
    this.seenRequest = req && req.space === this.space && Date.now() - req.at < 10000 ? 0 : (req?.at ?? 0);
    this.seenCard = shared(CARD)?.at ?? 0;
    this.cardOpen = null;
    this.started = false;
    this.kick = waker(cx, (cx) => this.inbox(cx));
    if (checking()) return;
    cx.spawn(async (cx) => {
      try {
        const c = await engine("config");
        this.configPath = c.path;
        const s = c.settings ?? {};
        if (c.error) this.configProblems.push(c.error);
        if (Number.isInteger(s.replies) && s.replies > 0) this.settings.replies = Math.min(s.replies, 200);
        this.map = keymap(s.keys ?? {});
        this.configProblems.push(...this.map.problems);
        if (this.configProblems.length) this.say(`config.toml: ${this.configProblems[0]}`, "warning", cx);
      } catch (e) {
        this.say(`Redpen's engine didn't answer: ${errorText(e)}`, "error", cx);
      }
      cx.notify();
    });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "focus") this.takeKeyboard(cx);
        cx.notify();
      }
    });
    this.kick();
  }

  // ---- requests from the launchers and answers from the note card ----

  async inbox(cx) {
    const req = shared(REQUEST);
    if (req && req.space === this.space && req.at > this.seenRequest) {
      this.seenRequest = req.at;
      this.started = true;
      await this.applyRequest(req, cx);
    }
    const card = shared(CARD);
    if (card && card.space === this.space && card.at > this.seenCard) {
      this.seenCard = card.at;
      if (this.cardOpen?.id === card.id) this.cardAnswered(card, cx);
    }
    if (!this.started) {
      this.started = true;
      const list = spaceAgents(this.space);
      if (list.length && !this.agent) this.chooseAgent(list[0].address, cx);
    }
    cx.notify();
  }

  async applyRequest(req, cx) {
    this.setMode(req.mode ?? "messages");
    if (this.mode === "messages") {
      const list = spaceAgents(this.space);
      const mine = list.find((a) => a.address === req.terminal) ?? list.find((a) => a.address === this.agent) ?? list[0];
      if (mine) {
        this.listCursor[1] = list.indexOf(mine);
        this.chooseAgent(mine.address, cx, { openNewest: true });
      }
      this.focus = 3;
    } else {
      this.focus = 1;
    }
    this.takeKeyboard(cx);
  }

  takeKeyboard(cx) {
    try { this.handle.focus(); } catch { /* not drawn yet */ }
    cx.spawn(async (cx) => {
      for (let i = 0; i < 8; i++) {
        await cx.sleep(120);
        if (this.handle.is_focused() || this.cardOpen || this.searching) break;
        try { this.handle.focus(); } catch { /* not drawn yet */ }
      }
    });
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.visual = null;
    this.match = null;
    setShared(MODES, { ...(shared(MODES) ?? {}), [this.space]: mode });
  }

  say(text, level = "info", cx) {
    const flash = (this.flash = { text, level, at: Date.now() });
    cx?.spawn?.(async (cx) => { await cx.sleep(7000); if (this.flash === flash) { this.flash = null; cx.notify(); } });
  }

  // ---- replies mode ----

  chooseAgent(address, cx, { openNewest = true } = {}) {
    const changed = this.agent !== address;
    this.agent = address;
    if (changed) this.listCursor[2] = 0;
    cx.spawn(async (cx) => {
      const entry = await loadReplies(this, address, cx);
      const newest = entry.found?.replies?.[0];
      if (openNewest && newest && (changed || !this.doc || this.doc.address !== address)) this.openReply(address, entry.found, newest, cx);
      this.countDrafts(address, entry.found, cx);
    });
  }

  draftKey(address, found, reply) {
    return reply?.id === "screen" ? `screen|${address}` : `reply|${found?.session ?? address}|${reply?.id}`;
  }

  countDrafts(address, found, cx) {
    if (!found) return;
    cx.spawn(async (cx) => {
      for (const r of found.replies.slice(0, 50)) {
        const key = this.draftKey(address, found, r);
        if (this.draftCounts.has(key)) continue;
        try {
          const d = (await engine("draft-get", ["--key", key])).draft;
          this.draftCounts.set(key, d?.notes?.length ?? 0);
        } catch { this.draftCounts.set(key, 0); }
      }
      cx.notify();
    });
  }

  openReply(address, found, reply, cx) {
    const key = this.draftKey(address, found, reply);
    const banner = found.discovery === "folder" ? "Session guessed: the newest one in the agent's folder." :
      found.discovery === "screen" ? `The terminal's text${found.reason ? ` (${found.reason})` : ""}.` : null;
    this.doc = { kind: "reply", address, found, reply, blocks: reply.blocks ?? [], key, banner };
    this.docKey = key.replace(/[^a-z0-9]/gi, "").slice(-24);
    this.review = { notes: [], overall: "" };
    this.cursor = 0;
    this.visual = null;
    this.match = null;
    this.confirm = false;
    this.docScroll.scroll_to_item(0);
    cx.spawn(async (cx) => {
      try {
        const d = (await engine("draft-get", ["--key", key])).draft;
        if (d && this.doc?.key === key) this.review = { notes: d.notes ?? [], overall: d.overall ?? "" };
      } catch (e) { this.say(errorText(e), "error", cx); }
      cx.notify();
    });
    cx.notify();
  }

  saveReview(cx) {
    const key = this.doc?.key;
    if (!key) return;
    const review = this.review;
    const empty = !review.notes.length && !review.overall.trim();
    this.draftCounts.set(key, review.notes.length);
    cx.spawn(async (cx) => {
      try {
        if (empty) await engine("draft-drop", ["--key", key]);
        else await engine("draft-put", ["--key", key, "--", JSON.stringify(review)]);
      } catch (e) { this.say(`Couldn't save the notes: ${errorText(e)}`, "error", cx); cx.notify(); }
    });
  }

  // ---- notes ----

  notes() {
    return [...(this.review?.notes ?? [])].sort((a, b) => (a.kind === "file" ? -1 : 0) - (b.kind === "file" ? -1 : 0) || (a.block ?? -1) - (b.block ?? -1) || (a.start ?? -1) - (b.start ?? -1));
  }

  overall() { return this.review?.overall ?? ""; }

  noteWhere(n) {
    if (n.kind === "file") return "Whole file";
    const b = this.doc?.blocks?.[n.block];
    const what = KINDS[n.kind]?.label ?? "Note";
    return this.doc?.kind === "file" && b ? `${what} · line ${b.line}` : what;
  }

  /** A selection settled in block `i`: open the card beside it. */
  selected(i, s, cx) {
    if (!s?.text?.trim() || !this.doc) return;
    this.cursor = i;
    this.focus = 3;
    this.visual = null;
    const b = this.doc.blocks[i];
    let start = s.range?.start ?? null;
    let end = s.range?.end ?? null;
    if (start == null) {
      const at = b.md.indexOf(s.text);
      if (at >= 0) { start = at; end = at + s.text.length; }
    }
    this.openCard({ id: newId(), kind: "comment", block: i, start, end, quote: s.text.trim() }, s.position, cx);
  }

  openCard(note, at, cx) {
    this.cardOpen = note;
    const where = note.kind === "overall" ? "Overall note" : note.kind === "file" ? "Note on the whole file" : null;
    openOverlay({
      mod: "redpen-card", kind: at ? "popup" : "dialog", ...(at ? { at } : {}), width: 380, height: 230,
      props: { space: this.space, id: note.id, kind: note.kind, quote: note.quote ?? "", text: note.text ?? "", where },
    });
    cx?.notify?.();
  }

  cardAnswered(card, cx) {
    const note = this.cardOpen;
    this.cardOpen = null;
    if (card.action === "save" && this.review) {
      if (note.kind === "overall") this.review.overall = card.text.trim();
      else {
        const saved = { ...note, kind: card.kind, text: card.text.trim(), state: "open", updated: Date.now() };
        const i = this.review.notes.findIndex((n) => n.id === note.id);
        if (i >= 0) this.review.notes[i] = saved;
        else this.review.notes.push(saved);
      }
      this.visual = null;
      this.saveReview(cx);
    }
    this.takeKeyboard(cx);
  }

  addQuick(kind, note, cx) {
    if (!this.review) return;
    this.review.notes.push({ ...note, id: newId(), kind, text: "", state: "open", updated: Date.now() });
    this.visual = null;
    this.saveReview(cx);
  }

  editNote(n, at, cx) { this.openCard({ ...n }, at, cx); }

  editOverall(at, cx) {
    if (!this.review) return;
    this.openCard({ id: newId(), kind: "overall", text: this.review.overall }, at, cx);
  }

  removeNote(n, cx) {
    if (!this.review) return;
    this.review.notes = this.review.notes.filter((x) => x.id !== n.id);
    this.noteCursor = Math.max(0, Math.min(this.noteCursor, this.review.notes.length - 1));
    this.saveReview(cx);
    cx.notify();
  }

  goToNote(n, cx) {
    if (n.block != null) {
      this.cursor = n.block;
      this.docScroll.scroll_to_item((this.docOffset ?? 0) + n.block);
    }
    cx.notify();
  }

  // ---- sending ----

  feedbackText() {
    if (!this.doc || !this.review) return "";
    const notes = this.notes();
    if (!notes.length && !this.review.overall.trim()) return "";
    return replyFeedback(this.doc.reply, notes, this.review.overall);
  }

  recipients() { return [...spaceAgents(this.space), null]; }

  recipient() {
    const chosen = shared(RECIPIENTS)?.[this.space]?.[this.mode];
    const list = spaceAgents(this.space);
    if (chosen === "copy") return null;
    if (chosen && list.some((a) => a.address === chosen)) return chosen;
    if (this.mode === "messages" && this.doc?.address && list.some((a) => a.address === this.doc.address)) return this.doc.address;
    return list[0]?.address ?? null;
  }

  pickRecipient(i, cx) {
    const a = this.recipients()[i];
    const all = shared(RECIPIENTS) ?? {};
    setShared(RECIPIENTS, { ...all, [this.space]: { ...(all[this.space] ?? {}), [this.mode]: a?.address ?? "copy" } });
    this.picking = false;
    this.confirm = false;
    cx.notify();
  }

  send(cx) {
    const text = this.feedbackText();
    if (!text) { this.say("No notes yet.", "info", cx); return; }
    const to = this.recipient();
    if (!to) { this.copy(cx); return; }
    const force = this.confirm;
    cx.spawn(async (cx) => {
      try {
        const r = await engine("send", ["--terminal", to, ...(force ? ["--force"] : []), "--", text]);
        if (r.sent) {
          const a = spaceAgents(this.space).find((x) => x.address === to);
          notify({ title: `Sent to ${agentName(a)}`, body: `${this.notes().length} notes`, level: "success" });
          this.confirm = false;
          await engine("draft-drop", ["--key", this.doc.key]).catch(() => {});
          this.review = { notes: [], overall: "" };
          this.draftCounts.set(this.doc.key, 0);
          this.say("Sent.", "success", cx);
        } else if (r.why === "busy" || r.why === "blocked") {
          this.confirm = true;
          this.say(`${r.message} Send again to send anyway.`, "warning", cx);
        } else {
          this.say(`${r.message} Copied instead.`, "warning", cx);
          await engine("copy", ["--", text]);
        }
      } catch (e) { this.say(`Send failed: ${errorText(e)}`, "error", cx); }
      cx.notify();
    });
  }

  copy(cx) {
    const text = this.feedbackText();
    if (!text) { this.say("No notes yet.", "info", cx); return; }
    cx.spawn(async (cx) => {
      try { await engine("copy", ["--", text]); this.say("Feedback copied.", "success", cx); }
      catch (e) { this.say(errorText(e), "error", cx); }
      cx.notify();
    });
  }

  // ---- keys ----

  cap(action) { return capOf(this.map, action); }

  configNote() {
    return this.configProblems.length ? `${this.configPath}: ${this.configProblems.join("; ")}` : `Change keys in ${this.configPath} under [keys].`;
  }

  sections() { return this.mode === "messages" ? [1, 2, 3, 4] : [1, 3, 4]; }

  scopes() {
    if (this.visual) return ["visual", "doc", "global"];
    if (this.focus === 3) return ["doc", "global"];
    if (this.focus === 4) return ["notes", "list", "global"];
    return ["list", "global"];
  }

  onKey(e, cx) {
    const key = keyOf(e);
    if (this.help) {
      if (["escape", "?", "q"].includes(key)) { this.help = false; cx.notify(); }
      cx.stop_propagation();
      return;
    }
    if (this.searching) {
      if (key === "escape") { this.searching = false; this.handle.focus(); cx.notify(); cx.stop_propagation(); }
      return;
    }
    if (this.picking) {
      const n = this.recipients().length;
      if (key === "j" || key === "down") this.pickCursor = Math.min(n - 1, this.pickCursor + 1);
      else if (key === "k" || key === "up") this.pickCursor = Math.max(0, this.pickCursor - 1);
      else if (key === "enter") this.pickRecipient(this.pickCursor, cx);
      else if (key === "escape" || key === this.cap("pick_recipient")) this.picking = false;
      cx.stop_propagation();
      cx.notify();
      return;
    }
    if (key === "escape" && !this.visual) {
      if (this.pending || this.match || this.confirm) { this.pending = ""; this.match = null; this.confirm = false; cx.notify(); cx.stop_propagation(); }
      return;
    }
    const r = feed(this.map, this.scopes(), this.pending, key);
    if (r.pending) { this.pending = r.pending; cx.stop_propagation(); cx.notify(); return; }
    this.pending = "";
    if (!r.action) return;
    cx.stop_propagation();
    this.act(r.action, cx);
    cx.notify();
  }

  act(action, cx) {
    const sections = this.sections();
    const step = (n) => { const i = sections.indexOf(this.focus); this.focus = sections[(i + n + sections.length) % sections.length]; this.visual = null; };
    if (action.startsWith("section_")) { const n = Number(action.slice(8)); if (sections.includes(n)) { this.focus = n; this.visual = null; } return; }
    switch (action) {
      case "next_section": return step(1);
      case "prev_section": return step(-1);
      case "switch_mode": this.setMode(this.mode === "messages" ? "files" : "messages"); this.focus = this.mode === "files" ? 1 : 3; return;
      case "pick_recipient": this.picking = true; this.pickCursor = Math.max(0, this.recipients().findIndex((a) => (a?.address ?? null) === this.recipient())); return;
      case "send": return this.send(cx);
      case "copy_feedback": return this.copy(cx);
      case "overall_note": return this.editOverall(null, cx);
      case "new_round": return this.say("A new round is for file reviews.", "info", cx);
      case "reload": if (this.agent) this.reloadAgent(cx); return;
      case "help": this.help = true; return;
      case "back": {
        const back = shared(ORIGINS)?.[this.space];
        if (back && spaces().find((s) => s.id === this.space)?.tabs.some((t) => t.id === back)) run("tab.select", { id: back });
        return;
      }
    }
    if (this.focus === 1 || this.focus === 2) return this.listAction(action, cx);
    if (this.focus === 4) return this.notesAction(action, cx);
    if (this.focus === 3) return this.docAction(action, cx);
  }

  reloadAgent(cx) {
    const address = this.agent;
    cx.spawn(async (cx) => {
      const entry = await loadReplies(this, address, cx, { force: true });
      const open = this.doc?.address === address ? entry.found?.replies.find((r) => r.id === this.doc.reply.id) : null;
      const target = open ?? entry.found?.replies?.[0];
      if (target) this.openReply(address, entry.found, target, cx);
      this.say("Read again.", "info", cx);
    });
  }

  listAction(action, cx) {
    const s = this.focus;
    const items = s === 1 ? spaceAgents(this.space) : (this.replies.get(this.agent)?.found?.replies ?? []);
    if (!items.length) return;
    const at = this.listCursor[s];
    const moveTo = (i) => {
      this.listCursor[s] = Math.max(0, Math.min(items.length - 1, i));
      const item = items[this.listCursor[s]];
      if (s === 1) this.chooseAgent(item.address, cx);
      else this.openReply(this.agent, this.replies.get(this.agent).found, item, cx);
    };
    switch (action) {
      case "down": return moveTo(at + 1);
      case "up": return moveTo(at - 1);
      case "top": return moveTo(0);
      case "bottom": return moveTo(items.length - 1);
      case "page_down": return moveTo(at + 10);
      case "page_up": return moveTo(at - 10);
      case "open": case "expand": moveTo(at); this.focus = s === 1 ? 2 : 3; return;
    }
  }

  notesAction(action, cx) {
    const notes = this.notes();
    if (!notes.length) { if (action === "note_open" || action === "open") this.editOverall(null, cx); return; }
    const n = notes[Math.min(this.noteCursor, notes.length - 1)];
    switch (action) {
      case "note_down": case "down": this.noteCursor = Math.min(notes.length - 1, this.noteCursor + 1); return this.goToNote(notes[this.noteCursor], cx);
      case "note_up": case "up": this.noteCursor = Math.max(0, this.noteCursor - 1); return this.goToNote(notes[this.noteCursor], cx);
      case "top": this.noteCursor = 0; return;
      case "bottom": this.noteCursor = notes.length - 1; return;
      case "note_open": case "open": this.goToNote(n, cx); this.focus = 3; return;
      case "note_edit": return this.editNote(n, null, cx);
      case "note_delete": return this.removeNote(n, cx);
    }
  }

  docAction(action, cx) {
    const blocks = this.doc?.blocks ?? [];
    if (!blocks.length) return;
    const go = (i) => {
      this.cursor = Math.max(0, Math.min(blocks.length - 1, i));
      this.docScroll.scroll_to_item((this.docOffset ?? 0) + this.cursor);
    };
    const b = blocks[this.cursor];
    const vis = this.visual;
    switch (action) {
      case "doc_down": return go(this.cursor + 1);
      case "doc_up": return go(this.cursor - 1);
      case "doc_top": return go(0);
      case "doc_bottom": return go(blocks.length - 1);
      case "doc_page_down": return go(this.cursor + 8);
      case "doc_page_up": return go(this.cursor - 8);
      case "heading_next": { const i = blocks.findIndex((x, k) => k > this.cursor && x.kind === "heading"); if (i >= 0) go(i); return; }
      case "heading_prev": { const i = blocks.map((x, k) => (k < this.cursor && x.kind === "heading" ? k : -1)).filter((k) => k >= 0).pop(); if (i != null) go(i); return; }
      case "search": this.searching = true; this.search.focus(); return;
      case "match_next": return this.findNext(1, cx);
      case "match_prev": return this.findNext(-1, cx);
      case "comment": return this.openCard({ id: newId(), kind: "comment", block: this.cursor, ...this.matchOrBlock(b) }, null, cx);
      case "approve": return this.addQuick("approve", { block: this.cursor, ...this.matchOrBlock(b) }, cx);
      case "strike": return this.addQuick("strike", { block: this.cursor, ...this.matchOrBlock(b) }, cx);
      case "file_note": return this.say("Notes on a whole file are for file reviews.", "info", cx);
      case "toggle_source": return this.say("Source view is for file reviews.", "info", cx);
      case "visual": {
        if (b.kind === "image" || !b.spans.length) return;
        const at = this.match?.block === this.cursor ? this.match.start : first(b.spans);
        this.visual = { block: this.cursor, anchor: at, head: at };
        return;
      }
      case "visual_line": {
        if (b.kind === "image" || !b.spans.length) return;
        const last = b.spans[b.spans.length - 1][1] - 1;
        this.visual = { block: this.cursor, anchor: first(b.spans), head: last };
        return;
      }
    }
    if (!vis) return;
    const vb = blocks[vis.block];
    const motions = { sel_left: "left", sel_right: "right", sel_down: "down", sel_up: "up", sel_word: "word", sel_back: "back", sel_end: "end", sel_line_start: "line_start", sel_line_end: "line_end" };
    if (motions[action]) { vis.head = move(vb.md, vb.spans, vis.head, motions[action]); return; }
    const lo = Math.min(vis.anchor, vis.head);
    const hi = Math.max(vis.anchor, vis.head);
    const note = { block: vis.block, start: lo, end: hi + 1, quote: visibleText(vb.md, vb.spans, lo, hi).trim() };
    switch (action) {
      case "sel_comment": return this.openCard({ id: newId(), kind: "comment", ...note }, null, cx);
      case "sel_approve": return this.addQuick("approve", note, cx);
      case "sel_strike": return this.addQuick("strike", note, cx);
      case "sel_copy":
        this.visual = null;
        cx.spawn(async (cx) => { try { await engine("copy", ["--", note.quote]); this.say("Copied.", "success", cx); } catch (e) { this.say(errorText(e), "error", cx); } cx.notify(); });
        return;
      case "sel_cancel": this.visual = null; return;
    }
  }

  /** The search match in the cursor block, else the whole block. */
  matchOrBlock(b) {
    if (this.match?.block === this.cursor) {
      const m = this.match;
      this.match = null;
      return { start: m.start, end: m.end, quote: b.md.slice(m.start, m.end) };
    }
    return wholeBlock(b);
  }

  findNext(dir, cx) {
    const q = this.search.value().trim();
    const blocks = this.doc?.blocks ?? [];
    if (!q || !blocks.length) return;
    const smart = q !== q.toLowerCase();
    const norm = (s) => (smart ? s : s.toLowerCase());
    const needle = norm(q);
    const hits = [];
    blocks.forEach((b, i) => {
      const hay = norm(b.md);
      for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + 1)) hits.push({ block: i, start: at, end: at + q.length });
    });
    if (!hits.length) { this.match = null; this.say(`"${q}" isn't in the document.`, "info", cx); return; }
    const here = this.match ?? { block: this.cursor, start: dir > 0 ? -1 : Infinity };
    const after = (h) => h.block > here.block || (h.block === here.block && h.start > here.start);
    const before = (h) => h.block < here.block || (h.block === here.block && h.start < here.start);
    const next = dir > 0 ? (hits.find(after) ?? hits[0]) : ([...hits].reverse().find(before) ?? hits[hits.length - 1]);
    this.match = next;
    this.cursor = next.block;
    this.docScroll.scroll_to_item((this.docOffset ?? 0) + next.block);
    this.say(`${hits.indexOf(next) + 1}/${hits.length}`, "info", cx);
  }

  // ---- drawing ----

  render() {
    const req = shared(REQUEST);
    const card = shared(CARD);
    if ((req && req.space === this.space && req.at > this.seenRequest) || (card && card.space === this.space && card.at > this.seenCard) || !this.started) this.kick();
    const t = theme();
    const focusOn = (n) => (cx) => { if (this.focus !== n) { this.focus = n; this.visual = null; cx.notify(); } };
    const left = this.mode === "messages"
      ? v_flex().w(300).flex_none().h_full().gap(6)
        .child(section("s1", t, { n: 1, title: "Agents", focused: this.focus === 1, body: agentsBody(this, t), onFocus: focusOn(1), grow: false, height: Math.min(260, 40 + Math.max(1, spaceAgents(this.space).length) * 30) }))
        .child(section("s2", t, { n: 2, title: "Replies", focused: this.focus === 2, body: repliesBody(this, t), onFocus: focusOn(2) }))
      : v_flex().w(300).flex_none().h_full()
        .child(section("s1", t, { n: 1, title: "Files", focused: this.focus === 1, body: div().p(10).text_size(12).text_color(t.dim).child("Files mode is being built."), onFocus: focusOn(1) }));
    const title = this.doc?.reply ? `Reply${this.doc.reply.at ? ` · ${new Date(this.doc.reply.at).toLocaleString([], { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}` : ""}` : "Document";
    return v_flex().id("redpen").size_full().min_h(0).relative().bg(t.background).text_color(t.foreground)
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.onKey(e, cx))
      .on_mouse_down("left", (_e, cx) => { if (!this.cardOpen && !this.searching) this.handle.focus(); cx.notify(); })
      .child(this.header(t))
      .child(h_flex().flex_1().min_h(0).p(6).gap(6)
        .child(left)
        .child(v_flex().flex_1().min_w(0).h_full().gap(6)
          .child(section("s3", t, { n: 3, title, focused: this.focus === 3, body: documentBody(this, t), onFocus: focusOn(3) }))
          .when(this.searching, (e) => e.child(h_flex().h(30).px(8).gap(6).items_center().rounded(6).border_1().border_color(t.accent)
            .child(div().text_size(12).text_color(t.dim).child("/"))
            .child(Input.new(this.search).flex_1().text_size(12.5)))))
        .child(section("s4", t, { n: 4, title: `Notes${this.notes().length ? ` · ${this.notes().length}` : ""}`, focused: this.focus === 4, body: notesBody(this, t), onFocus: focusOn(4), grow: false, width: 300 })))
      .child(this.footer(t))
      .when(this.picking, (e) => e.child(picker(this, t)))
      .when(this.help, (e) => e.child(keyCard(this, t)));
  }

  header(t) {
    const to = this.recipient();
    const agent = spaceAgents(this.space).find((a) => a.address === to);
    const count = this.notes().length + (this.overall().trim() ? 1 : 0);
    const tab = (mode, label) => h_flex().id(`mode-${mode}`).h(24).px(10).items_center().rounded(5).cursor_pointer().text_size(12)
      .when(this.mode === mode, (e) => e.bg(t.selected).text_color(t.foreground))
      .when(this.mode !== mode, (e) => e.text_color(t.muted).hover((s) => s.bg(t.hover)))
      .on_click((_e, cx) => { this.setMode(mode); this.focus = mode === "files" ? 1 : 3; cx.notify(); })
      .child(label);
    return h_flex().h(40).px(10).gap(10).items_center().flex_none().border_b_1().border_color(t.border).bg(t.chrome)
      .child(h_flex().gap(6).items_center().text_color(t.ansi1).child(icon("pen-line", 15))
        .child(div().text_size(13.5).font_semibold().text_color(t.foreground).child("Redpen")))
      .child(h_flex().gap(2).p(2).rounded(6).bg(t.surface)
        .child(tab("messages", "Replies"))
        .child(tab("files", "Files"))
        .child(div().pl(4).pr(2).child(keyCap(showKey(this.cap("switch_mode")), t))))
      .child(div().flex_1())
      .child(h_flex().id("to").h(26).px(8).gap(6).items_center().rounded(6).cursor_pointer().border_1().border_color(this.picking ? t.accent : t.input)
        .on_click((_e, cx) => { this.act("pick_recipient", cx); cx.notify(); })
        .child(div().text_size(11.5).text_color(t.dim).child("to"))
        .child(div().text_size(12.5).child(agent ? `${agentName(agent)} · ${agent.tab_name}` : "clipboard"))
        .child(icon("chevron-down", 12))
        .child(keyCap(showKey(this.cap("pick_recipient")), t)))
      .child(button("copy", t, { label: "Copy", iconName: "copy", cap: showKey(this.cap("copy_feedback")), disabled: !count, onClick: (cx) => this.copy(cx) }))
      .child(button("send", t, { label: this.confirm ? "Send anyway" : count ? `Send ${count}` : "Send", iconName: "send", primary: true, cap: showKey(this.cap("send")), disabled: !count, onClick: (cx) => this.send(cx) }));
  }

  footer(t) {
    const chips = this.visual
      ? ["sel_word", "sel_line_end", "sel_comment", "sel_approve", "sel_strike", "sel_copy", "sel_cancel"]
      : this.focus === 3 ? ["doc_down", "comment", "approve", "strike", "visual", "search", "send", "help"]
      : this.focus === 4 ? ["note_down", "note_open", "note_edit", "note_delete", "overall_note", "send", "help"]
      : ["down", "open", "reload", "pick_recipient", "send", "help"];
    const colors = { error: t.blocked, warning: t.ansi3, success: t.ansi2, info: t.muted };
    return h_flex().h(28).px(10).gap(12).items_center().flex_none().border_t_1().border_color(t.border).bg(t.chrome)
      .children(chips.map((a) => h_flex().gap(4).items_center()
        .child(keyCap(showKey(this.cap(a)), t))
        .child(div().text_size(11).text_color(t.dim).child(this.labelOf(a)))))
      .child(div().flex_1())
      .when(!!this.pending, (e) => e.child(keyCap(this.pending, t)))
      .when(!!this.flash, (e) => e.child(div().max_w(520).truncate().text_size(11.5).text_color(colors[this.flash.level] ?? t.muted).child(this.flash.text)));
  }

  labelOf(action) {
    const labels = { doc_down: "next block", note_down: "next note", sel_word: "word", sel_line_end: "line end" };
    return labels[action] ?? ACTIONS[action]?.label ?? action;
  }
}
