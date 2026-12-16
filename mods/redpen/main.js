// Redpen: mark up an agent's replies and a repository's files, and send the
// notes back to an agent.
//
// One tab per space (launch.js opens it), split into three Herdr panes, one
// copy of this mod each (props.part): "list" [1] (and [2]), "doc" [3],
// "notes" [4]. Herdr frames them and rings the focused one, so they feel
// like panes side by side; ctrl-alt-h/l and clicks move between them as
// between any panes. The copies share one Session per space (module scope):
// its state, keys and engine work; every copy redraws when it changes.
// Replies mode: [1] the space's
// agents, [2] the chosen agent's replies, [3] the reply, [4] the notes.
// Files mode: [1] the repository's tree, [3] the file, [4] the notes of the
// review across files. The digits jump between sections, Tab cycles; every
// action has keys (keymap.js, `?` shows them, ~/.config/redpen/config.toml
// changes them). Selecting text opens the comment editor inline.
// The engine (`bin/redpen`) reads, keeps notes and sends.
import { View, div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle, VirtualListScrollHandle, InputState, Input, TextareaState } from "gpui-base";
import { agents, checking, closeOverlay, focused, keys, nextCommand, notify, openOverlay, panes, props, run, settings, setShared, shared, spaces, theme, watchFolder } from "herdr";
import { copyText, engine, errorText } from "./engine.js";
import { ACTIONS, capOf, feed, keymap, keyOf, MOD_SECTION, takenText, withHerdr } from "./keymap.js";
import { filesFeedback, KINDS, replyFeedback } from "./feedback.js";
import { first, move, positions, visibleText } from "./cursor.js";
import { tablePlace, tableRows, tableSpot } from "./table.js";
import { documentBody, wholeBlock } from "./doc.js";
import { composerView } from "./composer.js";
import { blockAtLine, blockRange, codeComposerLine, markdownLines, previewComposerBlock } from "./markdown.js";
import { codeBody, linesNote, paragraph, rowOfLine } from "./code.js";
import { searchIndex } from "./search.js";
import { agentName, agentsBody, loadReplies, repliesBody, spaceAgents } from "./messages.js";
import { fileIcon, finder, loadDir, openFile, openFolder, reveal, rows as treeRows, saveReview as saveFilesReview, startFolder, treeBody } from "./files.js";
import { keyCard, notesBody, picker } from "./notes.js";
import { block, brand, button, emptyDoc, icon, keyCap, showKey } from "./ui.js";
import { lineColumns, markHit } from "./marks.js";
import { CODE_BLOCK_STYLES, ICON_STYLES, parseColors } from "./colors.js";
import { ensurePanes, MODES, paneName, ORIGINS, paneOf, PANES, PARTS, redpenTab, REQUEST } from "./launch.js";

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

/** The pane part holding a section (1 agents/files, 2 replies, 3 document, 4 notes). */
const partOf = (n) => (n === 3 ? "doc" : n === 4 ? "notes" : "list");
const NO_HANDLE = { focus() {}, is_focused: () => false };
const NO_SCROLL = { scroll_to_item() {} };
const NO_INPUT = { value: () => "", set_value() {}, focus() {}, blur() {} };

/**
 * A `cx` that also redraws the other panes: its `notify` wakes every copy of
 * the session, and tasks it spawns get one too. Every Session method gets its
 * `cx` wrapped this way (below the class), so state changed in one pane shows
 * in all three.
 */
function wrapCx(cx, session) {
  if (cx.__redpen) return cx;
  return new Proxy(cx, {
    get(target, key) {
      if (key === "__redpen") return true;
      if (key === "notify") return () => { target.notify(); session.redraw(); };
      if (key === "spawn") return (work) => target.spawn((c) => work(wrapCx(c, session)));
      const value = target[key];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
const isCx = (a) => !!a && typeof a === "object" && !a.__redpen && typeof a.notify === "function" && typeof a.spawn === "function";

/** One Session per space, shared by its Redpen panes. */
const sessions = new Map();
function sessionFor(space, quick = null) {
  // Quick mode: a session of its own per overlay copy, apart from the space's tab.
  if (quick) return new Session(space, quick);
  let s = sessions.get(space);
  if (!s) sessions.set(space, (s = new Session(space)));
  return s;
}

class Session {
  constructor(space, quick = null) {
    this.space = space;
    // Quick mode: one agent's replies in an overlay, no list or notes panes.
    this.quick = quick;
    this.quickStage = "pick";
    this.quickCursor = 0;
    this.mode = quick ? "messages" : shared(MODES)?.[this.space] ?? "messages";
    this._focus = 3;
    this.listFocus = 1;
    this.views = new Set();
    this.booted = false;
    this.listCursor = { 1: 0, 2: 0 };
    this.noteCursor = 0;
    this.agent = null;
    this.replies = new Map();
    this.draftCounts = new Map();
    this.docs = { messages: null, files: null };
    this.reviews = { messages: null, files: null };
    this.files = null;
    this.cursor = 0;
    this.visual = null;
    this.match = null;
    this.picking = false;
    this.pickCursor = 0;
    this.help = false;
    this.peek = null; // the pane whose keys show while `?` is held
    this.pending = "";
    this.flash = null;
    this.confirm = false;
    this.roundConfirm = false;
    this.clearConfirm = false;
    this.settings = { replies: 25 };
    // Looks from config.toml: file icons, Markdown code blocks, syntax colours.
    this.icons = "theme";
    this.codeBlocks = "color";
    this.syntaxColors = {};
    this.ownMap = keymap();
    this.tcur = null; // the cursor inside a table block: { doc, block, row, cell }
    this.configProblems = [];
    this.configPath = "~/.config/redpen/config.toml";
    this.searching = false;
    this.finding = null;
    const req = shared(REQUEST);
    // A request made just before this tab opened is for it.
    this.seenRequest = req && req.space === this.space && Date.now() - req.at < 10000 ? 0 : (req?.at ?? 0);
    this.seenCard = shared(CARD)?.at ?? 0;
    this.cardOpen = null;
    this.composer = null;
    this.started = false;
  }

  /** Once, from the first pane's cx: the engine's config. */
  start(cx) {
    if (this.booted || checking()) return;
    this.booted = true;
    this.watchFiles(cx);
    cx.spawn(async (cx) => {
      try {
        const c = await engine("config");
        this.configPath = c.path;
        const s = c.settings ?? {};
        if (c.error) this.configProblems.push(c.error);
        if (Number.isInteger(s.replies) && s.replies > 0) this.settings.replies = Math.min(s.replies, 200);
        this.ownMap = keymap(s.keys ?? {});
        this.configProblems.push(...this.ownMap.problems);
        this.readLooks(s);
        if (this.configProblems.length) this.say(`config.toml: ${this.configProblems[0]}`, "warning", cx);
      } catch (e) {
        this.say(`Redpen's engine didn't answer: ${errorText(e)}`, "error", cx);
      }
      cx.notify();
    });
  }

  /** config.toml's `icons`, `code_blocks` and `[colors]`; mistakes go to configProblems. */
  readLooks(s) {
    const pick = (key, allowed, fallback) => {
      if (s[key] == null) return fallback;
      if (allowed.includes(s[key])) return s[key];
      this.configProblems.push(`${key} = "${s[key]}": use ${allowed.map((a) => `"${a}"`).join(", ")}`);
      return fallback;
    };
    this.icons = pick("icons", ICON_STYLES, "theme");
    this.codeBlocks = pick("code_blocks", CODE_BLOCK_STYLES, "color");
    const c = parseColors(s.colors);
    this.syntaxColors = c.colors;
    this.configProblems.push(...c.problems);
  }

  // ---- the panes ----

  attach(view) { this.views.add(view); }
  detach(view) { this.views.delete(view); }
  viewOf(part) { for (const v of this.views) if (v.part === part) return v; return null; }
  /** Redraw every pane (each from its own task: a cx redraws only its copy). */
  redraw() { for (const v of this.views) v.wake?.(); }
  /** Read requests and card answers, in any pane's task. */
  kick() { for (const v of this.views) { v.kickInbox?.(); return; } }
  /** Key commands reach every shown copy: one of them handles them. */
  commandOwner() { return this.viewOf("doc") ?? this.viewOf("list") ?? this.viewOf("notes"); }

  /** The section with the keys. Setting it to another pane's moves Herdr's focus there. */
  get focus() { return this._focus; }
  set focus(n) {
    const before = partOf(this._focus);
    this.leaveSearch(partOf(n));
    this._focus = n;
    if (n === 1 || n === 2) this.listFocus = n;
    if (partOf(n) !== before) this.movePane(partOf(n));
  }

  /** The focus handle of the pane with the keys. */
  get handle() { return this.viewOf(partOf(this._focus))?.handle ?? NO_HANDLE; }

  /** Herdr's focus onto a part's pane (its copy then takes the keyboard). */
  movePane(part) {
    if (this.quick) return;
    const pane = paneOf(this.space, part);
    if (pane && focused()?.pane !== pane) run("pane.focus", { pane });
  }

  /** Herdr's focus came to a part's pane (a click, ctrl-alt-h/l, a tab switch). */
  paneFocused(part) {
    if (this.peek && this.peek !== part) this.peek = null;
    if (partOf(this._focus) === part) return;
    this.leaveSearch(part);
    this._focus = part === "list" ? (this.mode === "messages" ? this.listFocus : 1) : part === "doc" ? 3 : 4;
    this.visual = null;
    this.redraw();
  }

  // Don't let an inactive pane's search field consume the next pane's keys.
  leaveSearch(part) {
    if (part !== "doc") this.searching = false;
    if (part !== "list") this.finding = null;
  }

  // Native handles belong to the pane copy that draws them (a handle made in
  // another copy is released when that copy closes): the document pane's
  // scroll areas and fields, the list pane's tree.
  get docScroll() { return this.viewOf("doc")?.docScroll ?? NO_SCROLL; }
  get codeScroll() { return this.viewOf("doc")?.codeScroll ?? NO_SCROLL; }
  get treeScroll() { return this.viewOf("list")?.treeScroll ?? NO_SCROLL; }
  get search() { return this.viewOf("doc")?.search ?? NO_INPUT; }
  get findInput() { return this.viewOf("list")?.findInput ?? NO_INPUT; }

  // The open document and its review, for the mode shown.
  get doc() { return this.docs[this.mode]; }
  set doc(d) { this.docs[this.mode] = d; }
  get review() { return this.mode === "files" ? this.reviews.files?.round ?? null : this.reviews.messages; }
  set review(r) { if (this.mode === "files") { if (this.reviews.files) this.reviews.files.round = r; } else this.reviews.messages = r; }

  monoFont() { const s = settings(); return s.font_family || s.font || "JetBrains Mono"; }
  uiFont() { return settings().ui_font || "Geist"; }

  // ---- requests from the launchers and answers from the note card ----

  async inbox(cx) {
    const req = this.quick ? null : shared(REQUEST);
    if (req && req.space === this.space && req.at > this.seenRequest) {
      this.seenRequest = req.at;
      this.started = true;
      await this.applyRequest(req, cx);
    }
    if (this.repliesDue) { this.repliesDue = false; await this.refreshReplies(cx); }
    const card = shared(CARD);
    if (card && card.space === this.space && card.at > this.seenCard) {
      this.seenCard = card.at;
      if (this.cardOpen?.id === card.id) this.cardAnswered(card, cx);
    }
    if (!this.started) {
      this.started = true;
      if (this.quick) {
        this.chooseAgent(this.quick.terminal, cx, { openNewest: false });
      }
      else if (this.mode === "files") await openFolder(this, startFolder(this, null), cx);
      else {
        const list = spaceAgents(this.space);
        if (list.length && !this.agent) this.chooseAgent(list[0].address, cx);
      }
    }
    cx.notify();
  }

  /**
   * The open agent stopped working: read its replies again (from render, via
   * the inbox). The newest reply follows along while it has no notes.
   */
  noticeAgents() {
    const status = this.agent ? agents().find((a) => a.address === this.agent)?.status ?? null : null;
    const was = this.agentStatus;
    this.agentStatus = status;
    if (this.agent && this.agentWas === this.agent && was === "working" && status !== "working") { this.repliesDue = true; this.kick(); }
    this.agentWas = this.agent;
  }

  async refreshReplies(cx) {
    const address = this.agent;
    if (!address) return;
    const doc = this.docs.messages;
    const newest = this.replies.get(address)?.found?.replies?.[0];
    const following = doc?.address === address && newest && doc.reply.id === newest.id;
    const review = this.reviews.messages;
    const quiet = !review?.notes?.length && !review?.overall?.trim() && !this.cardOpen && !this.composer && !this.visual;
    const entry = await loadReplies(this, address, cx, { force: true });
    const list = entry.found?.replies ?? [];
    if (following && quiet && list[0] && list[0].id !== doc.reply.id) {
      this.listCursor[2] = 0;
      this.openReply(address, entry.found, list[0], cx);
    } else if (doc?.address === address) {
      const i = list.findIndex((r) => r.id === doc.reply.id);
      if (i >= 0) this.listCursor[2] = i;
    }
    this.countDrafts(address, entry.found, cx);
    cx.notify();
  }

  /** Files mode: the tree and the open file follow the folder (watchFolder). */
  watchFiles(cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        const root = this.mode === "files" ? this.files?.root : null;
        if (!root) { await cx.sleep(1000); continue; }
        let paths;
        try { paths = await watchFolder(root); } catch { await cx.sleep(5000); continue; }
        if (!paths?.length || this.files?.root !== root) continue;
        await cx.sleep(300); // a burst (a save, a checkout) settles
        try { await this.refreshFiles(root, paths, cx); } catch (e) { console.error(`redpen: ${errorText(e)}`); }
      }
    });
  }

  async refreshFiles(root, paths, cx) {
    const f = this.files;
    if (!f?.children) return;
    const rels = paths.map((p) => (p === root ? "" : p.startsWith(`${root}/`) ? p.slice(root.length + 1) : null)).filter((r) => r !== null && !/^\.git(\/|$)/.test(r));
    if (!rels.length) return;
    const all = rels.includes("");
    const dirs = new Set();
    for (const rel of rels) {
      const parent = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
      if (all || f.children.has(parent)) dirs.add(parent);
      if (f.children.has(rel)) dirs.add(rel);
    }
    for (const dir of all ? [...f.children.keys()] : dirs) if (f.children.has(dir)) await loadDir(this, dir, cx);
    const open = this.docs.files;
    if (open?.path && (all || rels.includes(open.path)) && !this.cardOpen && !this.composer && !this.visual) await openFile(this, open.path, cx, { source: open.source, keep: true });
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
      this.origin = req.terminal ?? this.origin;
      await openFolder(this, startFolder(this, req), cx);
    }
    this.takeKeyboard(cx);
  }

  /** The keyboard to the pane of the focused section. */
  takeKeyboard(cx) {
    const part = partOf(this._focus);
    this.movePane(part);
    this.viewOf(part)?.takeKeyboard(cx);
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.closeComposer();
    this.mode = mode;
    this.visual = null;
    this.match = null;
    this.confirm = false;
    this.cursor = 0;
    setShared(MODES, { ...(shared(MODES) ?? {}), [this.space]: mode });
    const list = paneOf(this.space, "list");
    if (list) run("pane.rename", { pane: list, name: paneName("list", mode) });
  }

  switchMode(mode, cx) {
    this.setMode(mode);
    this.focus = 1; // the switch is in the list pane: the keys stay there
    if (mode === "files" && !this.files) cx.spawn(async (cx) => openFolder(this, startFolder(this, null), cx));
    if (mode === "messages" && !this.agent) {
      const list = spaceAgents(this.space);
      if (list.length) this.chooseAgent(list[0].address, cx);
    }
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
      const doc = this.docs.messages;
      if (openNewest && newest && (changed || !doc || doc.address !== address)) this.openReply(address, entry.found, newest, cx);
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
    if (this.mode === "messages") this.closeComposer();
    const key = this.draftKey(address, found, reply);
    const banner = found.discovery === "folder" ? "Session guessed: the newest one in the agent's folder." :
      found.discovery === "screen" ? `The terminal's text${found.reason ? ` (${found.reason})` : ""}.` : null;
    this.docs.messages = { kind: "reply", view: "md", address, found, reply, blocks: reply.blocks ?? [], key, banner };
    this.reviews.messages = { notes: [], overall: "" };
    if (this.mode === "messages") {
      this.docKey = key.replace(/[^a-z0-9]/gi, "").slice(-24);
      this.cursor = 0;
      this.visual = null;
      this.match = null;
      this.confirm = false;
      this.docScroll.scroll_to_item(0);
    }
    cx.spawn(async (cx) => {
      try {
        const d = (await engine("draft-get", ["--key", key])).draft;
        if (d && this.docs.messages?.key === key) this.reviews.messages = { notes: d.notes ?? [], overall: d.overall ?? "" };
      } catch (e) { this.say(errorText(e), "error", cx); }
      cx.notify();
    });
    cx.notify();
  }

  saveReview(cx) {
    if (this.mode === "files") { saveFilesReview(this, cx); return; }
    const key = this.docs.messages?.key;
    if (!key) return;
    const review = this.reviews.messages;
    const empty = !review.notes.length && !review.overall.trim();
    this.draftCounts.set(key, review.notes.length);
    cx.spawn(async (cx) => {
      try {
        if (empty) await engine("draft-drop", ["--key", key]);
        else await engine("draft-put", ["--key", key], { text: JSON.stringify(review) });
      } catch (e) { this.say(`Couldn't save the notes: ${errorText(e)}`, "error", cx); cx.notify(); }
    });
  }

  // ---- files mode ----

  treeClick(key, cx) {
    const list = treeRows(this);
    const i = list.findIndex((r) => r.path === key);
    if (i < 0) return;
    this.files.cursor = i;
    this.focus = 1;
    if (list[i].dir) this.showFolder();
    this.treeOpen(list[i], cx, { toggle: true });
    cx.notify();
  }

  /** A folder has nothing to show: the document pane goes back to the logo (unless a comment is being written). */
  showFolder() {
    if (this.composer || !this.docs.files) return;
    this.docs.files = null;
    this.visual = null;
    this.match = null;
    this.cursor = 0;
  }

  treeOpen(row, cx, { toggle = false } = {}) {
    if (row.broken) return;
    if (row.dir) {
      const f = this.files;
      if (f.expanded.has(row.path) && toggle) f.expanded.delete(row.path);
      else {
        f.expanded.add(row.path);
        if (!f.children.has(row.path)) cx.spawn(async (cx) => loadDir(this, row.path, cx));
      }
    } else if (this.docs.files?.path !== row.path) {
      cx.spawn(async (cx) => openFile(this, row.path, cx));
    }
  }

  codeClick(key, cx) {
    if (this.composer) return;
    if (key.startsWith("n-")) {
      const n = this.docNotes().find((x) => `n-${x.id}` === key);
      if (n) this.editNote(n, cx);
      return;
    }
    const line = Number(key.slice(2));
    const mark = this.markAtClick(line);
    if (mark) return this.editNote(mark, cx);
    this.focus = 3;
    if (this.lastMouse?.modifiers?.shift) this.visual = { lines: true, anchor: this.visual?.anchor ?? this.cursor, head: line };
    else this.visual = null;
    this.cursor = line;
    cx.notify();
  }

  /** The mark icon a press on code line `line` landed on (see marks.js), if any. */
  markAtClick(line) {
    const geo = this.codeMarks;
    const marks = geo?.ends.get(line);
    const x = this.lastMouse?.local_position?.x;
    if (!marks?.length || x == null || this.lastMouse?.modifiers?.shift) return null;
    const zoom = settings()?.zoom || 1;
    const i = markHit(x / zoom, { gutter: geo.gutter, cols: lineColumns(this.doc?.lines?.[line]), charWidth: geo.charWidth, count: marks.length });
    return i < 0 ? null : marks[i];
  }

  openFinder(cx) {
    if (this.mode !== "files" || !this.files?.root) return;
    this.focus = 1;
    this.visual = null;
    this.finding = { query: "", results: [], cursor: 0 };
    this.findInput.set_value("");
    this.findInput.focus();
    this.findFiles(cx);
  }

  closeFinder(cx) {
    this.finding = null;
    this.handle.focus();
    cx.notify();
  }

  findFiles(cx) {
    if (!this.finding) return;
    const query = this.findInput.value();
    const ask = (this.finding.ask = {});
    cx.spawn(async (cx) => {
      try {
        const r = await engine("find", ["--root", this.files.root, "--limit", "40", ...(this.files.hidden ? ["--hidden"] : [])], { text: query });
        if (this.finding?.ask !== ask) return;
        this.finding.query = query;
        this.finding.results = r.files;
        this.finding.cursor = 0;
      } catch (e) { this.say(errorText(e), "error", cx); }
      cx.notify();
    });
  }

  pickFound(cx) {
    const hit = this.finding?.results?.[this.finding.cursor];
    this.closeFinder(cx);
    if (!hit) return;
    this.focus = 3;
    cx.spawn(async (cx) => {
      await reveal(this, hit.path, cx);
      await openFile(this, hit.path, cx);
    });
  }

  // ---- notes ----

  /** Notes of the whole review, in reading order (files: by path). */
  notes() {
    const order = (a, b) => (a.kind === "file" ? -1 : 0) - (b.kind === "file" ? -1 : 0)
      || (a.line ?? 0) - (b.line ?? 0) || (a.block ?? -1) - (b.block ?? -1) || (a.start ?? -1) - (b.start ?? -1);
    const all = [...(this.review?.notes ?? [])];
    if (this.mode !== "files") return all.sort(order);
    return all.sort((a, b) => a.file.localeCompare(b.file) || order(a, b));
  }

  /** Notes on the open document. */
  docNotes() {
    const doc = this.doc;
    if (this.mode !== "files") return this.notes();
    return doc ? this.notes().filter((n) => n.file === doc.path) : [];
  }

  overall() { return this.review?.overall ?? ""; }

  noteWhere(n) {
    const what = KINDS[n.kind]?.label ?? "Note";
    const place = n.place ? ` · ${n.place}` : "";
    if (this.mode !== "files") return what + place;
    const lines = n.line == null ? "" : n.end_line && n.end_line !== n.line ? ` · lines ${n.line}–${n.end_line}` : ` · line ${n.line}`;
    return `${n.file}${n.kind === "file" ? "" : lines}${place}${n.lost ? " · place not found" : ""}`;
  }

  /** Fields every note of the open document carries. */
  noteBase() {
    return this.mode === "files" ? { file: this.doc.path } : {};
  }

  /** A selection settled in block `i`: open the card beside it. */
  selected(i, s, cx) {
    if (!s?.text?.trim() || !this.doc || this.composer) return;
    this.cursor = i;
    this.focus = 3;
    this.visual = null;
    this.tcur = null;
    const b = this.doc.blocks[i];
    let start = s.range?.start ?? null;
    let end = s.range?.end ?? null;
    if (start == null) {
      const at = b.md.indexOf(s.text);
      if (at >= 0) { start = at; end = at + s.text.length; }
    }
    this.openComposer({ id: newId(), kind: "comment", ...this.mdNote(b, i, start, end, s.text.trim()) }, cx);
  }

  /** A note on part of a rendered block (or all of it, start null); in a table it says its row and cell. */
  mdNote(b, i, start, end, quote) {
    let place = null;
    if (b.kind === "table" && start != null) {
      const rows = tableRows(b.md);
      place = tablePlace(b.md, b.spans, rows, tableSpot(rows, start, end));
    }
    return { ...this.noteBase(), view: "md", block: i, start, end, quote,
      src: start == null ? b.md : b.md.slice(start, end), ...markdownLines(b, start, end), ...(place ? { place } : {}) };
  }

  /** The table cursor if block `b` (the cursor's) is a table: { rows, row, cell }, row null for the whole table. */
  tableAt(b) {
    if (b?.kind !== "table" || this.doc?.view !== "md") return null;
    const rows = tableRows(b.md);
    if (!rows.length) return null;
    const t = this.tcur;
    const here = t && t.doc === this.docKey && t.block === this.cursor;
    return { rows, row: here ? t.row : null, cell: here ? t.cell : null };
  }

  setTable(row, cell = null) {
    this.tcur = row == null ? null : { doc: this.docKey, block: this.cursor, row, cell };
  }

  /** What the table cursor in block `i` covers, [start, end) in its source, or null. */
  tableRange(i) {
    if (i !== this.cursor || this.visual) return null;
    const tb = this.tableAt(this.doc?.blocks?.[i]);
    if (tb?.row == null) return null;
    const row = tb.rows[tb.row];
    const cell = tb.cell == null ? null : row.cells[tb.cell];
    return cell && cell.end > cell.start ? cell : row;
  }

  openComposer(note, cx) {
    if (!this.doc || !this.review || this.cardOpen || this.composer) return;
    const text = TextareaState.new({ placeholder: note.kind === "file" ? "Note on the whole file…" : "Write a comment…", value: note.text ?? "" });
    text.set_auto_grow(1, 16);
    const draft = { note, text, doc: this.doc, reveal: true };
    this.composer = draft;
    text.on("change", (_e, cx) => this.composerChanged(draft, cx));
    text.on("submit", (e, cx) => { if (!e?.shift && this.composer === draft) this.finishComposer(true, cx); });
    this.focus = 3;
    this.visual = null;
    this.match = null;
    text.focus();
    if (this.doc.view === "code") {
      const line = codeComposerLine(this.doc, note);
      if (line != null) {
        this.cursor = line;
        this.codeScroll.scroll_to_item(rowOfLine(this, line, true) + 1, "center");
        cx.spawn(async (cx) => {
          while (this.composer === draft) {
            await cx.sleep(33);
            if (this.composer !== draft) break;
            const y = this.codeScroll.offset?.().y;
            if (y !== draft.scrollY) { draft.scrollY = y; this.viewOf("doc")?.wake(); }
          }
        });
      }
    } else if (this.doc.view === "md") {
      const block = this.composerBlock();
      if (block != null) this.cursor = block;
      this.docScroll.scroll_to_item(block == null ? 0 : (this.docOffset ?? 0) + block + 1);
    }
    cx.notify();
  }

  composerChanged(draft, cx) {
    if (this.composer !== draft) return;
    draft.reveal = true;
    cx.notify();
  }

  codePaneWidth() { return (this.viewOf("doc")?.size?.width ?? 660) / (settings().zoom || 1); }

  revealCodeComposer(draft, row, top, height, cx) {
    if (this.composer !== draft || !draft.reveal) return;
    draft.reveal = false;
    const scroll = this.codeScroll;
    const bottom = (scroll.offset?.().y ?? 0) + (scroll.viewport_size?.().height ?? 0);
    if (top + height > bottom) {
      scroll.scroll_to_item(row, "center");
      cx.notify();
    }
  }

  resizePreviewComposer(draft, size) {
    if (this.composer !== draft) return;
    const grew = size.height > (draft.previewHeight ?? 0);
    draft.previewHeight = size.height;
    if (!draft.reveal) return;
    draft.reveal = false;
    const block = this.composerBlock();
    if (grew && block != null) this.docScroll.scroll_to_item(this.docRowOfBlock(block) + 1);
  }

  composerBlock() { return previewComposerBlock(this.doc?.blocks, this.composer?.note); }

  docRowOfBlock(block) {
    const anchor = this.composerBlock();
    return (this.docOffset ?? 0) + block + (anchor != null && anchor < block ? 1 : 0);
  }

  closeComposer() {
    const draft = this.composer;
    if (!draft) return;
    this.composer = null;
    draft.text.blur();
    draft.text.release();
  }

  finishComposer(save, cx) {
    const draft = this.composer;
    if (!draft) return;
    const text = draft.text.value().trim();
    if (save && !text) return;
    this.closeComposer();
    if (save && this.doc === draft.doc && this.review) {
      const saved = { ...draft.note, text, state: "open", updated: Date.now() };
      const i = this.review.notes.findIndex((n) => n.id === saved.id);
      if (i >= 0) this.review.notes[i] = saved;
      else this.review.notes.push(saved);
      this.saveReview(cx);
    }
    this.takeKeyboard(cx);
    cx.notify();
  }

  editOverall(at, cx) {
    if (!this.review || this.composer) return;
    const note = { id: newId(), text: this.review.overall ?? "" };
    this.cardOpen = note;
    openOverlay({
      mod: "redpen-card", kind: at ? "popup" : "dialog", ...(at ? { at } : {}), width: 380, height: 230,
      props: { space: this.space, id: note.id, kind: "overall", text: note.text, where: "Overall note" },
    });
    cx?.notify?.();
  }

  cardAnswered(card, cx) {
    this.cardOpen = null;
    if (card.action === "save" && this.review) {
      this.review.overall = card.text.trim();
      this.visual = null;
      this.saveReview(cx);
    }
    this.takeKeyboard(cx);
  }

  addQuick(kind, note, cx) {
    const review = this.review;
    if (!review) return;
    review.notes.push({ ...note, id: newId(), kind, text: "", state: "open", updated: Date.now() });
    this.visual = null;
    this.saveReview(cx);
  }

  editNote(n, cx) {
    const notes = this.notes();
    const i = notes.findIndex((x) => x.id === n.id);
    if (i < 0) return;
    const saved = notes[i];
    if (saved.kind === "approve" || saved.kind === "strike") {
      this.noteCursor = i;
      this.focus = 4;
      this.visual = null;
      this.takeKeyboard(cx);
      return;
    }
    if (this.mode === "files" && saved.file !== this.doc?.path) {
      cx.spawn(async (cx) => {
        await reveal(this, saved.file, cx);
        if (await openFile(this, saved.file, cx, { source: saved.view === "code" }) && this.mode === "files") {
          const note = this.notes().find((n) => n.id === saved.id);
          if (note) this.openComposer(note, cx);
        }
      });
      return;
    }
    this.openComposer(saved, cx);
  }

  fileNote(cx) {
    if (this.mode !== "files" || !this.doc) return this.say("Notes on a whole file are for file reviews.", "info", cx);
    const have = this.docNotes().find((n) => n.kind === "file");
    this.openComposer(have ?? { id: newId(), kind: "file", file: this.doc.path, view: "file", quote: "" }, cx);
  }

  removeNote(n, cx) {
    const review = this.review;
    if (!review) return;
    review.notes = review.notes.filter((x) => x.id !== n.id);
    this.noteCursor = Math.max(0, Math.min(this.noteCursor, review.notes.length - 1));
    this.saveReview(cx);
    cx.notify();
  }

  /** Clear all: every note and the overall note of this review. The first click asks. */
  clearNotes(cx) {
    const review = this.review;
    if (!review || (!review.notes.length && !review.overall?.trim())) return;
    if (!this.clearConfirm) {
      this.clearConfirm = true;
      return this.say("Click again to delete every note of this review (Esc keeps them).", "warning", cx);
    }
    this.clearConfirm = false;
    review.notes = [];
    review.overall = "";
    this.noteCursor = 0;
    this.saveReview(cx);
    this.say("Notes cleared.", "success", cx);
  }

  goToNote(n, cx) {
    if (this.mode === "files") {
      const needsFile = this.doc?.path !== n.file;
      const needsSource = this.doc?.view === "md" && n.view === "code" && !n.lost
        && !this.doc.blocks.some((b) => blockRange(b, n.line, n.end_line ?? n.line));
      if (needsFile || needsSource) {
        cx.spawn(async (cx) => {
          if (needsFile) await reveal(this, n.file, cx);
          if (await openFile(this, n.file, cx, { source: n.view === "code" }) && this.mode === "files") {
            this.scrollToNote(n);
            cx.notify();
          }
        });
        return;
      }
    }
    this.scrollToNote(n);
    cx.notify();
  }

  scrollToNote(n) {
    if (n.lost) return;
    if (this.doc?.view === "code" && n.line != null) this.scrollToLine(n.line);
    else if (n.view === "code" && n.line != null) this.scrollToLine(n.line);
    else if (n.block != null && this.doc?.blocks?.[n.block]) this.scrollToBlock(n.block);
  }

  scrollToLine(line) {
    const doc = this.doc;
    if (doc?.view === "code" && doc.lines.length) {
      this.cursor = Math.max(0, Math.min(doc.lines.length - 1, line - 1));
      this.codeScroll.scroll_to_item(rowOfLine(this, this.cursor, true));
    } else if (doc?.view === "md" && doc.blocks.length) {
      this.scrollToBlock(blockAtLine(doc.blocks, line));
    }
  }

  scrollToBlock(block) {
    this.cursor = block;
    this.docScroll.scroll_to_item(this.docRowOfBlock(block));
  }

  toggleSource(cx) {
    const doc = this.doc;
    if (this.mode !== "files" || !doc?.canPreview) {
      return this.say("Preview isn't available for this file.", "info", cx);
    }
    const source = doc.view === "md";
    const line = source ? doc.blocks[this.cursor]?.line ?? 1 : this.cursor + 1;
    cx.spawn(async (cx) => {
      if (await openFile(this, doc.path, cx, { source }) && this.mode === "files") {
        this.scrollToLine(line);
        cx.notify();
      }
    });
  }

  // ---- sending ----

  /** What Send sends: in files mode the notes not sent yet, unless `all`. */
  outgoing(all) {
    const review = this.review;
    if (!review) return { text: "", notes: [] };
    const notes = this.notes().filter((n) => all || this.mode !== "files" || n.state !== "sent");
    const overall = review.overall?.trim() && (all || this.mode !== "files" || review.overall_sent !== review.overall) ? review.overall : "";
    if (!notes.length && !overall) return { text: "", notes };
    if (this.mode !== "files") return { text: replyFeedback(this.doc?.reply, notes, overall), notes };
    const byFile = new Map();
    for (const n of notes) { if (!byFile.has(n.file)) byFile.set(n.file, []); byFile.get(n.file).push(n); }
    return { text: filesFeedback([...byFile].map(([file, list]) => ({ file, notes: list })), overall, this.files?.root), notes };
  }

  recipients() { return [...spaceAgents(this.space), null]; }

  recipient() {
    if (this.quick) return this.quick.terminal;
    const chosen = shared(RECIPIENTS)?.[this.space]?.[this.mode];
    const list = spaceAgents(this.space);
    if (chosen === "copy") return null;
    if (chosen && list.some((a) => a.address === chosen)) return chosen;
    if (this.mode === "messages" && this.docs.messages?.address && list.some((a) => a.address === this.docs.messages.address)) return this.docs.messages.address;
    const origin = this.origin ?? (shared(REQUEST)?.space === this.space ? shared(REQUEST)?.terminal : null);
    if (origin && list.some((a) => a.address === origin)) return origin;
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

  send(cx, { all = false } = {}) {
    const { text, notes } = this.outgoing(all);
    if (!text) { this.say(this.mode === "files" && this.notes().length ? "Nothing new to send (A sends all again)." : "No notes yet.", "info", cx); return; }
    const to = this.recipient();
    if (!to) { this.copy(cx, { all }); return; }
    const force = this.confirm;
    const mode = this.mode;
    cx.spawn(async (cx) => {
      try {
        const r = await engine("send", ["--terminal", to, ...(force ? ["--force"] : [])], { text });
        if (r.sent) {
          const a = spaceAgents(this.space).find((x) => x.address === to);
          notify({ title: `Sent to ${agentName(a)}`, body: `${notes.length} note${notes.length === 1 ? "" : "s"}`, level: "success" });
          this.confirm = false;
          this.delivered(mode, notes, cx);
          this.say("Sent.", "success", cx);
        } else if (r.why === "busy" || r.why === "blocked") {
          this.confirm = true;
          this.say(`${r.message} Send again to send anyway.`, "warning", cx);
        } else {
          await copyText(text, cx);
          this.say(`${r.message} Copied instead.`, "warning", cx);
        }
      } catch (e) { this.say(`Send failed: ${errorText(e)}`, "error", cx); }
      cx.notify();
    });
  }

  /** After a send: a reply's draft is done; file notes are marked sent. */
  delivered(mode, notes, cx) {
    if (this.quick) closeOverlay(this.quick.overlay);
    if (mode === "messages") {
      const key = this.docs.messages?.key;
      if (key) engine("draft-drop", ["--key", key]).catch(() => {});
      this.reviews.messages = { notes: [], overall: "" };
      if (key) this.draftCounts.set(key, 0);
      return;
    }
    const round = this.reviews.files?.round;
    if (!round) return;
    const sent = new Set(notes.map((n) => n.id));
    for (const n of round.notes) if (sent.has(n.id)) { n.state = "sent"; n.sent_at = Date.now(); }
    round.overall_sent = round.overall;
    saveFilesReview(this, cx);
  }

  copy(cx, { all = false } = {}) {
    const { text } = this.outgoing(all || this.mode === "files");
    if (!text) { this.say("No notes yet.", "info", cx); return; }
    cx.spawn(async (cx) => {
      try { await copyText(text, cx); this.say("Feedback copied.", "success", cx); }
      catch (e) { this.say(errorText(e), "error", cx); }
      cx.notify();
    });
  }

  newRound(cx) {
    if (this.mode !== "files" || !this.files?.root) return this.say("A new round is for file reviews.", "info", cx);
    const unsent = (this.review?.notes ?? []).filter((n) => n.state !== "sent").length;
    if (unsent && !this.roundConfirm) {
      this.roundConfirm = true;
      return this.say(`${unsent} note${unsent === 1 ? " is" : "s are"} not sent. ${this.cap("new_round")} again starts a new round anyway.`, "warning", cx);
    }
    this.roundConfirm = false;
    cx.spawn(async (cx) => {
      try {
        const r = await engine("review-new-round", ["--root", this.files.root]);
        this.reviews.files = { round: r.round, archived: r.archived, last: this.docs.files?.path ?? null };
        this.say(`Round ${r.round.n} started; the last one is archived.`, "success", cx);
      } catch (e) { this.say(errorText(e), "error", cx); }
      cx.notify();
    });
  }

  // ---- keys ----

  /**
   * Commands from keys.json or `herdr-app do redpen.<command>`: `focus`, an
   * action name (`redpen.send`), or `key:<key>` as if the key were pressed.
   */
  command(c, cx) {
    if (c === "focus") return this.takeKeyboard(cx);
    if (c.startsWith("key:")) {
      const key = c.slice(4);
      const one = [...key].length === 1;
      const e = { key, keystroke: key, key_char: one ? key : undefined, modifiers: {} };
      if (this.quick && this.quickStage === "pick") return this.quickPickKey(e, cx);
      return this.onKey(e, cx);
    }
    // keys.json's "redpen.<action>": only where that action applies, as its key would.
    if (ACTIONS[c]) {
      const scope = ACTIONS[c].scope;
      if (scope !== "global" && !this.scopes().includes(scope)) return;
      return this.act(c, cx);
    }
  }

  cap(action) { return capOf(this.map, action); }

  /**
   * The keys in force: Redpen's table (defaults, config.toml) with Herdr's
   * keys.json on top. Rebuilt when keys.json or the shown layout changes.
   */
  get map() {
    // Read keys.json at most every 300 ms: hints and the key card ask for every key.
    const now = Date.now();
    if (this._map && this._mapOwn === this.ownMap && now - (this._mapAt ?? 0) < 300) return this._map;
    this._mapAt = now;
    let hk = [];
    try { hk = keys() ?? []; } catch { /* no window (herdr-app check) */ }
    const layout = shared("layout") ?? "";
    const used = new Set([MOD_SECTION, "global", `layout:${layout}`]);
    const sig = `${layout}\n${hk.filter((k) => used.has(k.section)).map((k) => `${k.section} ${k.keys} ${k.action}`).join("\n")}`;
    if (this._mapOwn !== this.ownMap || this._mapSig !== sig) {
      this._mapOwn = this.ownMap;
      this._mapSig = sig;
      this._map = withHerdr(this.ownMap, hk, layout);
    }
    return this._map;
  }

  configNote() {
    return this.configProblems.length ? `${this.configPath}: ${this.configProblems.join("; ")}` : `Change keys in ${this.configPath} under [keys], or in Herdr's keys.json under "${MOD_SECTION}" (that one wins).`;
  }

  /** keys.json's part in the key card: its mistakes and the keys Herdr takes first. */
  herdrNote() {
    const map = this.map;
    const mistakes = map.problems.slice(this.ownMap.problems.length);
    const taken = map.taken.size ? `Struck out: Herdr takes ${takenText(map)} first.` : "";
    return [...mistakes.map((m) => `${m}.`), taken].filter(Boolean).join(" ");
  }

  sections() { if (this.quick) return [3]; return this.mode === "messages" ? [1, 2, 3, 4] : [1, 3, 4]; }

  scopes() {
    if (this.visual) return ["visual", "doc", "global"];
    if (this.focus === 3) return ["doc", "global"];
    if (this.focus === 4) return ["notes", "list", "global"];
    return ["list", "global"];
  }

  onKey(e, cx) {
    const key = keyOf(e);
    if (this.composer && this.focus === 3) {
      if (key === "escape") { cx.stop_propagation?.(); this.finishComposer(false, cx); }
      return;
    }
    if (this.help) {
      if (["escape", "?", "q"].includes(key)) { this.help = false; cx.notify(); }
      cx.stop_propagation?.();
      return;
    }
    if (this.finding) {
      const n = this.finding.results.length;
      if (key === "escape") this.closeFinder(cx);
      else if (key === "down" || key === "ctrl-n") this.finding.cursor = Math.min(n - 1, this.finding.cursor + 1);
      else if (key === "up" || key === "ctrl-p") this.finding.cursor = Math.max(0, this.finding.cursor - 1);
      else return;
      cx.stop_propagation?.();
      cx.notify();
      return;
    }
    if (this.searching) {
      if (key === "escape") { this.searching = false; this.handle.focus(); cx.notify(); cx.stop_propagation?.(); }
      return;
    }
    if (this.picking) {
      const n = this.recipients().length;
      if (key === "j" || key === "down") this.pickCursor = Math.min(n - 1, this.pickCursor + 1);
      else if (key === "k" || key === "up") this.pickCursor = Math.max(0, this.pickCursor - 1);
      else if (key === "enter") this.pickRecipient(this.pickCursor, cx);
      else if (key === "escape" || key === this.cap("pick_recipient")) this.picking = false;
      cx.stop_propagation?.();
      cx.notify();
      return;
    }
    if (key === "escape" && !this.visual) {
      if (this.pending || this.match || this.confirm || this.roundConfirm || this.clearConfirm) {
        this.pending = ""; this.match = null; this.confirm = false; this.roundConfirm = false; this.clearConfirm = false;
        cx.notify(); cx.stop_propagation?.();
      } else if (this.quick) {
        this.quickStage = "pick";
        cx.notify(); cx.stop_propagation?.();
      }
      return;
    }
    const r = feed(this.map, this.scopes(), this.pending, key);
    if (r.pending) { this.pending = r.pending; cx.stop_propagation?.(); cx.notify(); return; }
    this.pending = "";
    if (!r.action) return;
    cx.stop_propagation?.();
    if (r.action !== "new_round") this.roundConfirm = false;
    this.clearConfirm = false;
    this.act(r.action, cx);
    cx.notify();
  }

  act(action, cx) {
    const sections = this.sections();
    if (action.startsWith("section_")) { const n = Number(action.slice(8)); if (sections.includes(n)) { this.focus = n; this.visual = null; } return; }
    switch (action) {
      // The list pane of replies mode: agents ⇄ replies.
      case "toggle_list": if (this.mode === "messages" && (this.focus === 1 || this.focus === 2)) this.focus = this.focus === 1 ? 2 : 1; return;
      case "switch_mode": if (partOf(this.focus) !== "list") return; return this.switchMode(this.mode === "messages" ? "files" : "messages", cx);
      case "pick_recipient": this.picking = true; this.pickCursor = Math.max(0, this.recipients().findIndex((a) => (a?.address ?? null) === this.recipient())); return;
      case "send": return this.send(cx);
      case "send_all": return this.send(cx, { all: true });
      case "copy_feedback": return this.copy(cx);
      case "overall_note": return this.editOverall(null, cx);
      case "new_round": return this.newRound(cx);
      case "find_file": return this.openFinder(cx);
      case "reload": return this.reload(cx);
      case "help": this.help = true; return;
      case "back": {
        const back = shared(ORIGINS)?.[this.space];
        if (back && spaces().find((s) => s.id === this.space)?.tabs.some((t) => t.id === back)) run("tab.select", { id: back });
        return;
      }
    }
    if (this.focus === 1 && this.mode === "files") return this.treeAction(action, cx);
    if (this.focus === 1 || this.focus === 2) return this.listAction(action, cx);
    if (this.focus === 4) return this.notesAction(action, cx);
    if (this.focus === 3) return this.doc?.view === "code" ? this.codeAction(action, cx) : this.docAction(action, cx);
  }

  reload(cx) {
    if (this.mode === "files") {
      const path = this.docs.files?.path;
      const source = this.docs.files?.source;
      cx.spawn(async (cx) => {
        if (this.files?.root) {
          this.files.children = new Map();
          await loadDir(this, "", cx);
          for (const dir of this.files.expanded) if (dir) await loadDir(this, dir, cx);
        }
        if (path) await openFile(this, path, cx, { source });
        this.say("Read again.", "info", cx);
      });
      return;
    }
    if (!this.agent) return;
    const address = this.agent;
    cx.spawn(async (cx) => {
      const entry = await loadReplies(this, address, cx, { force: true });
      const doc = this.docs.messages;
      const open = doc?.address === address ? entry.found?.replies.find((r) => r.id === doc.reply.id) : null;
      const target = open ?? entry.found?.replies?.[0];
      if (target) this.openReply(address, entry.found, target, cx);
      this.say("Read again.", "info", cx);
    });
  }

  treeAction(action, cx) {
    const f = this.files;
    if (!f?.children) return;
    const list = treeRows(this);
    if (!list.length) return;
    const go = (i) => {
      f.cursor = Math.max(0, Math.min(list.length - 1, i));
      this.treeScroll.scroll_to_item(f.cursor);
      const row = list[f.cursor];
      if (row.dir) this.showFolder();
      else this.treeOpen(row, cx);
    };
    const row = list[Math.min(f.cursor, list.length - 1)];
    switch (action) {
      case "down": return go(f.cursor + 1);
      case "up": return go(f.cursor - 1);
      case "top": return go(0);
      case "bottom": return go(list.length - 1);
      case "page_down": return go(f.cursor + 15);
      case "page_up": return go(f.cursor - 15);
      case "expand": if (row.dir) this.treeOpen(row, cx); else { this.treeOpen(row, cx); this.focus = 3; } return;
      case "open": if (row.dir) this.treeOpen(row, cx, { toggle: true }); else { this.treeOpen(row, cx); this.focus = 3; } return;
      case "collapse": {
        if (row.dir && f.expanded.has(row.path)) { f.expanded.delete(row.path); return; }
        const parent = row.path.includes("/") ? row.path.slice(0, row.path.lastIndexOf("/")) : null;
        const at = parent == null ? -1 : list.findIndex((r) => r.path === parent);
        if (at >= 0) go(at);
        return;
      }
      case "filter": return this.openFinder(cx);
      case "hidden":
        f.hidden = !f.hidden;
        f.children = new Map();
        cx.spawn(async (cx) => { await loadDir(this, "", cx); for (const d of f.expanded) if (d) await loadDir(this, d, cx); });
        return this.say(f.hidden ? "Showing hidden files." : "Hiding hidden files.", "info", cx);
    }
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
      case "note_edit": return this.editNote(n, cx);
      case "note_delete": return this.removeNote(n, cx);
    }
  }

  /** Actions both views share. True when handled. */
  commonDocAction(action, cx) {
    switch (action) {
      case "search": this.searching = true; this.search.focus(); return true;
      case "match_next": this.findNext(1, cx); return true;
      case "match_prev": this.findNext(-1, cx); return true;
      case "file_note": this.fileNote(cx); return true;
      case "toggle_source": this.toggleSource(cx); return true;
    }
    return false;
  }

  codeAction(action, cx) {
    const doc = this.doc;
    if (this.commonDocAction(action, cx) || !doc?.lines?.length) return;
    const last = doc.lines.length - 1;
    const go = (l) => {
      this.cursor = Math.max(0, Math.min(last, l));
      if (this.visual) this.visual.head = this.cursor;
      this.codeScroll.scroll_to_item(rowOfLine(this, this.cursor));
    };
    const sel = () => (this.visual ? [this.visual.anchor, this.visual.head] : [this.cursor, this.cursor]);
    const note = () => ({ ...this.noteBase(), ...linesNote(doc, ...sel()) });
    switch (action) {
      case "doc_down": case "sel_down": return go(this.cursor + 1);
      case "doc_up": case "sel_up": return go(this.cursor - 1);
      case "doc_top": return go(0);
      case "doc_bottom": return go(last);
      case "doc_page_down": return go(this.cursor + 20);
      case "doc_page_up": return go(this.cursor - 20);
      case "heading_next": return go(paragraph(doc, this.cursor, 1));
      case "heading_prev": return go(paragraph(doc, this.cursor, -1));
      case "visual": case "visual_line": this.visual = { lines: true, anchor: this.cursor, head: this.cursor }; return;
      case "comment": case "sel_comment": return this.openComposer({ id: newId(), kind: "comment", ...note() }, cx);
      case "approve": case "sel_approve": return this.addQuick("approve", note(), cx);
      case "strike": case "sel_strike": return this.addQuick("strike", note(), cx);
      case "sel_copy": {
        const quote = note().quote;
        this.visual = null;
        cx.spawn(async (cx) => { try { await copyText(quote, cx); this.say("Copied.", "success", cx); } catch (e) { this.say(errorText(e), "error", cx); } cx.notify(); });
        return;
      }
      case "sel_cancel": this.visual = null; return;
    }
  }

  docAction(action, cx) {
    const blocks = this.doc?.blocks ?? [];
    if (this.commonDocAction(action, cx) || !blocks.length) return;
    const go = (i) => {
      this.tcur = null;
      this.cursor = Math.max(0, Math.min(blocks.length - 1, i));
      this.docScroll.scroll_to_item(this.docRowOfBlock(this.cursor));
    };
    const b = blocks[Math.min(this.cursor, blocks.length - 1)];
    const vis = this.visual;
    // In a table, j/k go through its rows and h/l through a row's cells before leaving it.
    const tb = this.tableAt(b);
    const cellIn = (row, cell) => (cell == null ? null : Math.min(cell, tb.rows[row].cells.length - 1));
    switch (action) {
      case "doc_down":
        if (tb && tb.row == null) return this.setTable(0, null);
        if (tb && tb.row < tb.rows.length - 1) return this.setTable(tb.row + 1, cellIn(tb.row + 1, tb.cell));
        return go(this.cursor + 1);
      case "doc_up":
        if (tb && tb.row != null) return tb.row === 0 ? this.setTable(null) : this.setTable(tb.row - 1, cellIn(tb.row - 1, tb.cell));
        go(this.cursor - 1);
        // Into a table from below: its last row, so k walks back through it.
        if (blocks[this.cursor] !== b) { const up = this.tableAt(blocks[this.cursor]); if (up) this.setTable(up.rows.length - 1, null); }
        return;
      case "cell_next": {
        if (!tb) return;
        const row = tb.row ?? 0;
        return this.setTable(row, Math.min(tb.rows[row].cells.length - 1, (tb.cell ?? -1) + 1));
      }
      case "cell_prev":
        if (!tb || tb.row == null) return;
        return this.setTable(tb.row, tb.cell ? tb.cell - 1 : null);
      case "doc_top": return go(0);
      case "doc_bottom": return go(blocks.length - 1);
      case "doc_page_down": return go(this.cursor + 8);
      case "doc_page_up": return go(this.cursor - 8);
      case "heading_next": { const i = blocks.findIndex((x, k) => k > this.cursor && x.kind === "heading"); if (i >= 0) go(i); return; }
      case "heading_prev": { const i = blocks.map((x, k) => (k < this.cursor && x.kind === "heading" ? k : -1)).filter((k) => k >= 0).pop(); if (i != null) go(i); return; }
      case "comment": return this.openComposer({ id: newId(), kind: "comment", ...this.matchOrBlock(b) }, cx);
      case "approve": return this.addQuick("approve", this.matchOrBlock(b), cx);
      case "strike": return this.addQuick("strike", this.matchOrBlock(b), cx);
      case "visual": {
        if (b.kind === "image" || !b.spans.length) return;
        const here = this.tableRange(this.cursor);
        const shown = here && positions(b.spans).filter((p) => p >= here.start && p < here.end);
        const at = this.match?.block === this.cursor ? this.match.start : shown?.length ? shown[0] : first(b.spans);
        this.visual = { block: this.cursor, anchor: at, head: at };
        return;
      }
      case "visual_line": {
        if (b.kind === "image" || !b.spans.length) return;
        // On a table row (or cell): that row; else the whole block.
        const row = tb?.row != null ? tb.rows[tb.row] : null;
        const shown = row && positions(b.spans).filter((p) => p >= row.start && p < row.end);
        if (shown?.length) { this.visual = { block: this.cursor, anchor: shown[0], head: shown[shown.length - 1] }; return; }
        const end = b.spans[b.spans.length - 1][1] - 1;
        this.visual = { block: this.cursor, anchor: first(b.spans), head: end };
        return;
      }
    }
    if (!vis) return;
    const vb = blocks[vis.block];
    const motions = { sel_left: "left", sel_right: "right", sel_down: "down", sel_up: "up", sel_word: "word", sel_back: "back", sel_end: "end", sel_line_start: "line_start", sel_line_end: "line_end" };
    if (motions[action]) { vis.head = move(vb.md, vb.spans, vis.head, motions[action]); return; }
    const lo = Math.min(vis.anchor, vis.head);
    const hi = Math.max(vis.anchor, vis.head);
    const note = this.mdNote(vb, vis.block, lo, hi + 1, visibleText(vb.md, vb.spans, lo, hi).trim());
    switch (action) {
      case "sel_comment": return this.openComposer({ id: newId(), kind: "comment", ...note }, cx);
      case "sel_approve": return this.addQuick("approve", note, cx);
      case "sel_strike": return this.addQuick("strike", note, cx);
      case "sel_copy":
        this.visual = null;
        cx.spawn(async (cx) => { try { await copyText(note.quote, cx); this.say("Copied.", "success", cx); } catch (e) { this.say(errorText(e), "error", cx); } cx.notify(); });
        return;
      case "sel_cancel": this.visual = null; return;
    }
  }

  /** The search match in the cursor block, else the whole block. */
  matchOrBlock(b) {
    const i = this.cursor;
    if (this.match?.block === i) {
      const m = this.match;
      this.match = null;
      return this.mdNote(b, i, m.start, m.end, b.md.slice(m.start, m.end));
    }
    // The table row or cell the cursor is on.
    const tb = this.tableAt(b);
    if (tb?.row != null) {
      const row = tb.rows[tb.row];
      const words = (c) => (c.end > c.start ? visibleText(b.md, b.spans, c.start, c.end - 1).trim() : "");
      const cell = tb.cell == null ? null : row.cells[tb.cell];
      if (cell && cell.end > cell.start) return this.mdNote(b, i, cell.start, cell.end, words(cell));
      return this.mdNote(b, i, row.start, row.end, row.cells.map(words).join(" | "));
    }
    const whole = wholeBlock(b);
    return this.mdNote(b, i, null, null, whole.quote);
  }

  searchResults() {
    const doc = this.doc, query = this.search.value();
    if (this.searchCache?.doc !== doc || this.searchCache?.query !== query || this.searchCache?.view !== doc?.view) {
      this.searchCache = { doc, query, view: doc?.view, ...searchIndex(doc, query) };
    }
    return this.searchCache;
  }

  findNext(dir, cx) {
    const q = this.search.value().trim();
    const doc = this.doc;
    if (!q || !doc) return;
    const { hits } = this.searchResults();
    if (!hits.length) { this.match = null; this.say(`"${q}" isn't in the document.`, "info", cx); return; }
    const here = this.match ?? { block: this.cursor, start: dir > 0 ? -1 : Infinity };
    const after = (h) => h.block > here.block || (h.block === here.block && h.start > here.start);
    const before = (h) => h.block < here.block || (h.block === here.block && h.start < here.start);
    const next = dir > 0 ? (hits.find(after) ?? hits[0]) : ([...hits].reverse().find(before) ?? hits[hits.length - 1]);
    this.match = next;
    this.cursor = next.block;
    if (doc.view === "code") this.codeScroll.scroll_to_item(rowOfLine(this, next.block));
    else this.docScroll.scroll_to_item(this.docRowOfBlock(next.block));
    this.say(`${hits.indexOf(next) + 1}/${hits.length}`, "info", cx);
  }

  // ---- drawing ----

  /** One pane: `view.part` says which. */
  /** Quick mode, choosing a reply: j/k or arrows, g/G, enter opens it, esc closes. */
  quickPickKey(e, cx) {
    const key = keyOf(e);
    const list = this.replies.get(this.agent)?.found?.replies ?? [];
    const last = Math.max(0, list.length - 1);
    if (key === "j" || key === "down") this.quickCursor = Math.min(last, this.quickCursor + 1);
    else if (key === "k" || key === "up") this.quickCursor = Math.max(0, this.quickCursor - 1);
    else if (key === "g") this.quickCursor = 0;
    else if (key === "G") this.quickCursor = last;
    else if (key === "enter" || key === "l" || key === "right") this.quickOpen(this.quickCursor, cx);
    else if (key === "escape" || key === "q") closeOverlay(this.quick.overlay);
    else if (key === "r") { loadReplies(this, this.agent, cx, { force: true }); }
    else return;
    this.viewOf("doc")?.quickScroll?.scroll_to_item(this.quickCursor);
    cx.stop_propagation?.();
    cx.notify();
  }

  quickOpen(i, cx) {
    const found = this.replies.get(this.agent)?.found;
    const reply = found?.replies?.[i];
    if (!reply) return;
    this.quickCursor = i;
    const doc = this.docs.messages;
    if (doc?.address !== this.agent || doc.reply.id !== reply.id) this.openReply(this.agent, found, reply, cx);
    this.quickStage = "doc";
    this._focus = 3;
    this.handle.focus();
  }

  /** Quick mode: the Review pane alone, over the agent's pane. */
  renderQuick(view, root, t) {
    const a = spaceAgents(this.space).find((x) => x.address === this.agent);
    if (this.quickStage === "doc") {
      return root
        .child(this.header(t))
        .child(block("q3", t, { title: `${agentName(a)} · ${this.docTitle()}`, active: true, extra: this.docExtra(t), body: this.docBody(t) }))
        .when(this.searching, (e) => e.child(h_flex().h(30).mx(6).mb(6).px(8).gap(6).items_center().rounded(6).border_1().border_color(t.accent)
          .child(div().text_size(12).text_color(t.dim).child("/"))
          .child(Input.new(this.search).flex_1().text_size(12.5))
          .when(!!this.search.value().trim(), (bar) => bar.child(div().text_size(11).text_color(t.muted).child(`${this.searchResults().hits.length} matches`)))))
        .child(this.footer(t, "doc"))
        .when(this.help, (e) => e.child(keyCard(this, t)));
    }
    const chip = (k, label) => h_flex().gap(4).items_center().child(keyCap(k, t)).child(div().text_size(11).text_color(t.dim).child(label));
    return root
      .child(h_flex().h(40).px(10).gap(6).items_center().flex_none().border_b_1().border_color(t.border).bg(t.chrome)
        .child(brand(t))
        .child(div().text_size(12).text_color(t.muted).child(agentName(a))))
      .child(block("q2", t, { title: "Replies", active: true, body: repliesBody(this, t, {
        active: true, cursor: this.quickCursor, scroll: view.quickScroll, onPick: (i, cx) => this.quickOpen(i, cx) }) }))
      .child(h_flex().min_h(28).px(10).py(4).gap(12).items_center().flex_none().border_t_1().border_color(t.border).bg(t.chrome)
        .child(chip("↑ k ↓ j", "choose")).child(chip("enter", "annotate")).child(chip("r", "reload")).child(chip("esc", "close")));
  }

  renderPart(view) {
    const t = theme();
    const focusOn = (n) => (cx) => { if (this.focus !== n) { this.focus = n; this.visual = null; } cx.notify(); };
    const root = v_flex().id(`redpen-${view.part}`).size_full().min_h(0).relative().bg(t.background).text_color(t.foreground)
      .track_focus(view.handle)
      .on_key_down((e, cx) => this.key(view, e, cx))
      .on_key_up((e, cx) => this.keyUp(view, e, cx))
      .on_mouse_down("left", (_e, cx) => { this.paneFocused(view.part); if (!this.cardOpen && !this.composer && !this.searching && !this.finding) view.handle.focus(); cx.notify(); })
      .on_size_change((size, cx) => view.resized(size, cx));
    if (this.quick) return this.renderQuick(view, root, t);
    if (view.part === "list") {
      const list = root.child(this.modeBar(t));
      if (this.mode === "messages") {
        return list
          .child(block("s1", t, { title: "Agents", active: this.focus === 1, extra: this.peek === "list" && this.focus === 2 ? keyCap(showKey(this.cap("toggle_list")), t) : null, body: agentsBody(this, t), onFocus: focusOn(1), grow: false, height: Math.min(260, 40 + Math.max(1, spaceAgents(this.space).length) * 30) }))
          .child(block("s2", t, { title: "Replies", active: this.focus === 2, extra: this.peek === "list" && this.focus === 1 ? keyCap(showKey(this.cap("toggle_list")), t) : null, body: repliesBody(this, t), onFocus: focusOn(2), divided: true }))
          .child(this.footer(t, "list"));
      }
      return list.child(block("s1", t, { title: this.files?.name ? `Files · ${this.files.name}` : "Files", active: this.focus === 1, body: treeBody(this, t), onFocus: focusOn(1) }))
        .child(this.footer(t, "list"))
        .when(!!this.finding, (e) => e.child(finder(this, t, Input)));
    }
    if (view.part === "notes") {
      return root.child(this.notesBar(t))
        .child(block("s4", t, { title: this.notesTitle(), active: this.focus === 4, body: notesBody(this, t), onFocus: focusOn(4) }))
        .child(this.footer(t, "notes"));
    }
    return root
      .child(this.header(t))
      .child(block("s3", t, { title: this.docTitle(), active: this.focus === 3, extra: this.docExtra(t) ?? (this.peek === "doc" ? h_flex().gap(4).items_center().child(keyCap(showKey(this.cap("search")), t)).child(div().text_size(11).text_color(t.dim).child("search")) : null), body: this.docBody(t), onFocus: focusOn(3) }))
      .when(this.searching, (e) => e.child(h_flex().h(30).mx(6).mb(6).px(8).gap(6).items_center().rounded(6).border_1().border_color(t.accent)
        .child(div().text_size(12).text_color(t.dim).child("/"))
        .child(Input.new(this.search).flex_1().text_size(12.5))
        .when(!!this.search.value().trim(), bar => bar.child(div().text_size(11).text_color(t.muted).child(`${this.searchResults().hits.length} matches`)))))
      .child(this.footer(t, "doc"))
      .when(this.picking, (e) => e.child(picker(this, t)))
      .when(this.help, (e) => e.child(keyCard(this, t)));
  }

  /** A key in a pane: its section first, if the keys were elsewhere. */
  key(view, e, cx) {
    if (this.quick && this.quickStage === "pick" && !this.help) return this.quickPickKey(e, cx);
    this.paneFocused(view.part);
    if (view.part === "doc" && this.composer) return this.onKey(e, cx);
    if (!this.help && !this.picking && !this.finding && !this.searching && !this.pending && this.map.tables.global?.get(keyOf(e)) === "help") {
      // Held `?`: this pane shows its keys where they apply, until it's let go.
      if (!e.is_held && this.peek !== view.part) { this.peek = view.part; cx.notify(); }
      cx.stop_propagation?.();
      return;
    }
    this.onKey(e, cx);
  }

  keyUp(_view, e, cx) {
    if (!this.peek || ["shift", "control", "alt", "platform", "function"].includes(e.key)) return;
    this.peek = null;
    cx.notify();
  }

  docTitle() {
    const doc = this.doc;
    if (!doc) return "Document";
    if (doc.kind === "reply") {
      const at = doc.reply.at ? new Date(doc.reply.at).toLocaleString([], { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "";
      return `Reply${at ? ` · ${at}` : ""}`;
    }
    const how = doc.view === "code" && !doc.canPreview && doc.lang ? ` · ${doc.lang}` : "";
    return `${doc.path}${how}`;
  }

  /** The view toggle, or the actions for an active selection. */
  docExtra(t) {
    if (!this.visual) {
      if (!this.doc?.canPreview) return null;
      return button("markdown-view", t, {
        label: this.doc.view === "md" ? "Source" : "Preview",
        cap: showKey(this.cap("toggle_source")),
        onClick: (cx) => this.toggleSource(cx),
      });
    }
    const v = this.visual;
    const what = v.lines ? `lines ${Math.min(v.anchor, v.head) + 1}–${Math.max(v.anchor, v.head) + 1}` : "selection";
    const chip = (action, label, kind) => h_flex().id(`vx-${action}`).gap(4).items_center().cursor_pointer()
      .on_click((_e, cx) => { this.act(action, cx); cx.notify(); })
      .child(keyCap(showKey(this.cap(action)), t)).child(div().text_size(11).text_color(t.muted).child(label));
    return h_flex().gap(10).items_center()
      .child(div().text_size(11).text_color(t.accent).child(what))
      .child(chip("sel_comment", "comment"))
      .child(chip("sel_approve", "looks good"))
      .child(chip("sel_strike", "delete"))
      .child(chip("sel_cancel", "cancel"));
  }

  docBody(t) {
    const doc = this.doc;
    if (this.mode === "files" && !doc) return emptyDoc(t, this.files?.root ? `Choose a file on the left, or press ${this.cap("find_file")}.` : "");
    if (doc?.view === "code" && !doc.error) return codeBody(this, t);
    if (doc?.view === "image") {
      return v_flex().id("img-scroll").size_full().overflow_y_scrollbar().p(16).gap(8)
        .when(!!this.composer, (e) => e.child(composerView(this, t, this.composer)))
        .children(this.docNotes().filter((n) => n.kind === "file" && n.id !== this.composer?.note.id).map((n) => div().child(n.text)))
        .child(image(doc.image).max_w(900).max_h(700))
        .child(div().text_size(11.5).text_color(t.dim).child(`An image: add a note on the whole file (${showKey(this.cap("file_note"))}).`));
    }
    return documentBody(this, t);
  }

  notesTitle() {
    const n = this.notes().length;
    const round = this.mode === "files" && this.reviews.files?.round ? ` · round ${this.reviews.files.round.n}` : "";
    return `Notes${n ? ` · ${n}` : ""}${round}`;
  }

  header(t) {
    const to = this.recipient();
    const agent = spaceAgents(this.space).find((a) => a.address === to);
    const review = this.review;
    const overallPending = !!(review?.overall?.trim() && (this.mode !== "files" || review.overall_sent !== review.overall));
    const count = this.outgoing(false).notes.length + (overallPending ? 1 : 0);
    const sendLabel = this.confirm ? "Send anyway" : count ? `Send ${count}${this.mode === "files" ? " new" : ""}` : "Send";
    return h_flex().h(40).px(10).gap(10).items_center().flex_none().border_b_1().border_color(t.border).bg(t.chrome)
      .child(brand(t))
      .when(this.mode === "files" && !!this.doc?.icon, (e) => e.child(h_flex().gap(6).items_center().min_w(0)
        .child(fileIcon(this, this.doc.icon, t)).child(div().truncate().text_size(12).text_color(t.muted).child(this.doc.path))))
      .child(div().flex_1())
      .child(h_flex().id("to").h(26).px(8).gap(6).items_center().rounded(6).cursor_pointer().border_1().border_color(this.picking ? t.accent : t.input)
        .on_click((_e, cx) => { this.act("pick_recipient", cx); cx.notify(); })
        .child(div().text_size(11.5).text_color(t.dim).child("to"))
        .child(div().text_size(12.5).child(agent ? `${agentName(agent)} · ${agent.tab_name}` : "clipboard"))
        .child(icon("chevron-down", 12))
        .when(this.peek === "doc", (e) => e.child(keyCap(showKey(this.cap("pick_recipient")), t))))
      .child(button("copy", t, { label: "Copy", iconName: "copy", cap: this.peek === "doc" ? showKey(this.cap("copy_feedback")) : null, disabled: !this.notes().length && !this.overall().trim(), onClick: (cx) => this.copy(cx) }))
      .child(button("send", t, { label: sendLabel, iconName: "send", primary: true, cap: this.peek === "doc" ? showKey(this.cap("send")) : null, disabled: !count && !this.confirm, onClick: (cx) => this.send(cx) }));
  }

  /** Top of the notes pane: the same banner as the other two panes. */
  notesBar(t) {
    return h_flex().h(40).px(10).gap(6).items_center().flex_none().border_b_1().border_color(t.border).bg(t.chrome)
      .child(div().text_color(t.ansi1).child(icon("pen-line", 15)))
      .child(div().flex_1())
      .child(this.clearConfirm
        ? h_flex().id("clear").h(26).px(10).gap(6).items_center().rounded(6).text_size(12.5).flex_none().cursor_pointer()
          .bg(t.blocked).text_color(t.background).hover((s) => s.opacity(0.85))
          .on_click((_e, cx) => { this.clearNotes(cx); cx.notify(); })
          .child(icon("trash-2", 13)).child("Clear all?")
        : button("clear", t, { label: "Clear all", iconName: "trash-2", disabled: !this.notes().length && !this.overall().trim(), onClick: (cx) => { this.clearNotes(cx); cx.notify(); } }));
  }

  /** Top of the list pane: Replies | Files, as tall as the document's header. */
  modeBar(t) {
    const tab = (mode, label) => h_flex().id(`mode-${mode}`).h(24).px(10).items_center().rounded(5).cursor_pointer().text_size(12)
      .when(this.mode === mode, (e) => e.bg(t.selected).text_color(t.foreground))
      .when(this.mode !== mode, (e) => e.text_color(t.muted).hover((s) => s.bg(t.hover)))
      .on_click((_e, cx) => { this.switchMode(mode, cx); cx.notify(); })
      .child(label);
    return h_flex().h(40).px(10).gap(8).items_center().flex_none().border_b_1().border_color(t.border).bg(t.chrome)
      .child(div().text_color(t.ansi1).child(icon("pen-line", 15)))
      .child(h_flex().gap(2).p(2).rounded(6).border_1().border_color(t.border)
        .child(tab("messages", "Replies"))
        .child(tab("files", "Files")))
      .when(this.peek === "list", (e) => e.child(keyCap(showKey(this.cap("switch_mode")), t)));
  }

  /**
   * A pane's bottom row: the keys of that pane, shown only while it has them
   * (with a pending key sequence and Redpen's messages); empty otherwise.
   */
  footer(t, part) {
    const row = h_flex().min_h(28).px(10).py(4).gap_x(12).gap_y(4).flex_wrap().items_center().flex_none().border_t_1().border_color(t.border).bg(t.chrome);
    const hint = h_flex().gap(4).items_center().child(keyCap(showKey(this.cap("help")), t)).child(div().text_size(11).text_color(t.dim).child("hold for keys"));
    const active = partOf(this.focus) === part;
    const colors = { error: t.blocked, warning: t.ansi3, success: t.ansi2, info: t.muted };
    const messages = (e) => e
      .when(active && !!this.pending, (e) => e.child(keyCap(this.pending, t)))
      .when(active && !!this.flash, (e) => e.child(div().max_w(560).truncate().text_size(11.5).text_color(colors[this.flash.level] ?? t.muted).child(this.flash.text)));
    // While selecting, the selection's keys always show (in the title row too).
    if (!active) return row; // inactive panes: an empty row
    if (this.peek !== part && !(part === "doc" && this.visual)) return messages(row.child(hint));
    const files = this.mode === "files";
    // A pair [up, down] shows as "↑ k ↓ j".
    const chips = part === "doc"
      ? (this.visual
        ? (this.visual.lines ? ["sel_down", "sel_comment", "sel_approve", "sel_strike", "sel_copy", "sel_cancel"] : ["sel_word", "sel_line_end", "sel_comment", "sel_approve", "sel_strike", "sel_copy", "sel_cancel"])
        : [["doc_up", "doc_down"], ...(this.tableAt(this.doc?.blocks?.[this.cursor]) ? ["cell_next"] : []), "comment", "approve", "strike", "visual", "search", ...(files ? ["file_note", "find_file"] : [])])
      : part === "notes" ? [["note_up", "note_down"], "note_open", "note_edit", "note_delete", "overall_note", ...(files ? ["new_round"] : [])]
      : files ? [["up", "down"], "expand", "collapse", "find_file", "hidden", "switch_mode"]
      : [["up", "down"], "open", "toggle_list", "switch_mode"];
    return messages(row
      .children(chips.map((a) => Array.isArray(a)
        ? h_flex().gap(4).items_center()
          .child(div().text_size(11).text_color(t.dim).child("↑")).child(keyCap(showKey(this.cap(a[0])), t))
          .child(div().pl(2).text_size(11).text_color(t.dim).child("↓")).child(keyCap(showKey(this.cap(a[1])), t))
        : h_flex().gap(4).items_center()
          .child(keyCap(showKey(this.cap(a)), t))
          .child(div().text_size(11).text_color(t.dim).child(this.labelOf(a)))))
    );
  }

  labelOf(action) {
    const labels = { doc_down: "next", cell_next: "cells", note_down: "next note", sel_word: "word", sel_line_end: "line end", sel_down: "extend", expand: "open", find_file: "find file",
      toggle_list: this.focus === 1 ? "replies" : "agents" };
    return labels[action] ?? ACTIONS[action]?.label ?? action;
  }
}

// Every Session method gets its cx wrapped (wrapCx): a change redraws all panes.
for (const name of Object.getOwnPropertyNames(Session.prototype)) {
  const d = Object.getOwnPropertyDescriptor(Session.prototype, name);
  if (name === "constructor" || typeof d.value !== "function") continue;
  const f = d.value;
  Session.prototype[name] = function (...args) {
    for (let i = 0; i < args.length; i++) if (isCx(args[i])) args[i] = wrapCx(args[i], this);
    return f.apply(this, args);
  };
}

const WIDTH = { list: 300, notes: 300 };

/** One of the Redpen tab's panes. Thin: the Session does the work. */
export default class RedpenPane extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.space = p.space ?? focused()?.space;
    // A Redpen tab from before the split (props without a part): its pane is the list.
    this.quick = !!p.quick;
    this.part = this.quick ? "doc" : PARTS.includes(p.part) ? p.part : "list";
    this.handle = cx.focus_handle();
    this.s = sessionFor(this.space, this.quick ? { terminal: p.terminal, overlay: p.overlay } : null);
    this.quickScroll = ScrollHandle.new();
    const s = this.s;
    this.docScroll = ScrollHandle.new();
    this.codeScroll = VirtualListScrollHandle.new();
    this.treeScroll = VirtualListScrollHandle.new();
    this.search = InputState.new({ placeholder: "Search the document…" });
    this.search.on("change", (_e, cx) => { if (s.searching) { s.match = null; cx.notify(); } });
    this.search.on("submit", (_e, cx) => { s.findNext(1, cx); s.searching = false; s.handle.focus(); cx.notify(); });
    this.findInput = InputState.new({ placeholder: "File name…" });
    this.findInput.on("change", (_e, cx) => s.findFiles(cx));
    this.findInput.on("submit", (_e, cx) => s.pickFound(cx));
    this.wake = waker(cx, (cx) => cx.notify());
    this.kickInbox = waker(cx, (cx) => this.s.inbox(cx));
    // Herdr gives a mod pane no keyboard when its tab is shown again: take it
    // back when this pane becomes the focused one. A hidden copy isn't drawn,
    // so a cheap timer (no redraw) notices it leave; render or the timer
    // notices it return.
    this.shown = false;
    this.refocus = waker(cx, (cx) => { if (!this.s.cardOpen && !this.s.searching && !this.s.finding && !this.handle.is_focused()) this.takeKeyboard(cx); });
    this.size = null;
    this.s.attach(this);
    if (checking()) return;
    this.s.start(cx);
    if (!this.quick) cx.timer.every(250, (cx) => { this.watchShown(); this.fitWidth(); this.keepPanes(cx); });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        try { this.command(c, cx); } catch (e) { this.s.say(errorText(e), "error", cx); }
        cx.notify();
      }
    });
    if (!this.quick && !PARTS.includes(p.part)) {
      cx.spawn(async (cx) => {
        const space = spaces().find((x) => x.id === this.space);
        const tab = space && redpenTab(space);
        if (tab) { try { await ensurePanes(this.space, tab, cx); } catch (e) { this.s.say(errorText(e), "error", cx); } }
      });
    }
    // Quick mode has no launcher request to wait for, but waits a moment: opening it
    // again replaces the window with the same key, and the old copy closing would
    // cancel this copy's first engine call (it then never settles: "Reading its replies…").
    if (this.quick) cx.spawn(async (cx) => { await cx.sleep(250); this.s.inbox(cx); });
    else this.s.kick();
  }

  close() {
    if (this.part === "doc") this.s.closeComposer();
    this.s.detach(this);
  }

  pane() { return this.quick ? null : paneOf(this.space, this.part); }

  /** Is this copy's pane the focused one? On becoming so, take the keyboard. */
  watchShown() {
    if (this.quick) { if (!this.shown) { this.shown = true; this.refocus(); } return; }
    const f = focused();
    const mine = this.pane();
    const shown = !!f?.pane && f.space === this.space && (mine ? f.pane === mine : this.handle.is_focused());
    if (shown && !this.shown) { this.s.paneFocused(this.part); this.refocus(); }
    this.shown = shown;
  }

  takeKeyboard(cx) {
    // Only the newest attempt (across the space's panes) keeps trying, and only
    // while Herdr still has this pane focused: a retry after the person moved on
    // (pane.go away within a second) would pull the keyboard into Redpen while
    // Herdr shows the other pane focused, leaving no pane with the keyboard.
    const gen = (this.s.keyGen = (this.s.keyGen ?? 0) + 1);
    const busy = () => this.s.cardOpen || this.s.searching || this.s.finding;
    const grab = () => {
      if (this.part === "doc" && this.s.composer) { this.s.composer.text.focus(); return true; }
      if (this.part === "list" && this.s.finding) { this.findInput.focus(); return true; }
      if (this.part === "doc" && this.s.searching) { this.search.focus(); return true; }
      if (this.handle.is_focused()) return true;
      try { this.handle.focus(); } catch { /* not drawn yet */ }
      return false;
    };
    if (this.ownsFocus() && grab()) return;
    cx.spawn(async (cx) => {
      for (let i = 0; i < 8; i++) {
        await cx.sleep(120);
        if (gen !== this.s.keyGen || busy()) break;
        if (this.ownsFocus() && grab()) break;
      }
    });
  }

  /** Herdr's focused pane is this copy's (or, before its id is known, a Redpen pane of this space). */
  ownsFocus() {
    if (this.quick) return true;
    const f = focused();
    if (!f?.pane || f.space !== this.space) return false;
    const mine = this.pane();
    if (mine) return f.pane === mine;
    return panes().some((p) => p.pane === f.pane && p.mod === "redpen");
  }

  command(c, cx) {
    if (c === "focus") {
      const mine = this.pane();
      if (mine && focused()?.pane !== mine) return;
      this.s.paneFocused(this.part);
      return this.takeKeyboard(cx);
    }
    if (this.s.commandOwner() === this) this.s.command(c, cx);
  }

  resized(size, cx) {
    const changed = this.size?.width !== size.width;
    this.size = size;
    this.fitWidth();
    if (changed && this.part === "doc" && this.s.composer) cx.notify();
  }

  /** The side panes go to their width after the panes change, once (launch.js marks them). */
  fitWidth() {
    const want = WIDTH[this.part];
    const rec = shared(PANES)?.[this.space];
    if (!want || !this.size || !rec?.list || !rec.doc || !rec.notes || rec.sized?.[this.part] !== false) return;
    const pane = this.pane();
    if (!pane) return;
    setShared(PANES, { ...(shared(PANES) ?? {}), [this.space]: { ...rec, sized: { ...rec.sized, [this.part]: true } } });
    const px = Math.round(this.size.width / (settings().zoom || 1) - want);
    // Too wide: pull the inner border in; too narrow: push it out.
    const inward = this.part === "list" ? "left" : "right";
    const outward = this.part === "list" ? "right" : "left";
    if (Math.abs(px) > 8) run("pane.resize", { pane, direction: px > 0 ? inward : outward, px: Math.abs(px) });
  }

  /** A closed Redpen pane comes back (one copy looks: the command owner). */
  keepPanes(cx) {
    if (this.s.commandOwner() !== this) return;
    const rec = shared(PANES)?.[this.space];
    if (!rec?.tab || !rec.list || !rec.doc || !rec.notes) return;
    const named = (part) => panes().find((x) => x.pane === paneOf(this.space, part))?.name === paneName(part, this.s.mode);
    if (PARTS.every((part) => paneOf(this.space, part) && named(part))) return;
    if (!spaces().some((s) => s.tabs.some((t) => t.id === rec.tab))) return;
    const was = focused()?.pane;
    cx.spawn(async (cx) => {
      try {
        await ensurePanes(this.space, rec.tab, cx);
        if (was && focused()?.pane !== was) run("pane.focus", { pane: was });
      } catch (e) { this.s.say(errorText(e), "error", cx); }
    });
  }

  render() {
    const s = this.s;
    const req = shared(REQUEST);
    const card = shared(CARD);
    if ((req && req.space === s.space && req.at > s.seenRequest) || (card && card.space === s.space && card.at > s.seenCard) || (!s.started && !s.quick)) s.kick();
    this.watchShown();
    if (s.commandOwner() === this) s.noticeAgents();
    return s.renderPart(this);
  }
}
