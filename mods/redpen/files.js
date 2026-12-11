// Files mode: [1] the review folder's tree (lazy, one folder at a time),
// opening files into [3], the review's notes across files, and finding a
// file by name. The review folder is the repository the launcher was
// pressed in; its notes live in the engine (review-get / review-put).
import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex, v_virtual_list, Scrollbar } from "gpui-base";
import { panes, spaces } from "herdr";
import { engine, errorText } from "./engine.js";
import { alpha, icon } from "./ui.js";
import { iconColor } from "./colors.js";
import { LAYERS } from "./icon-layers.js";
import { markdownLines } from "./markdown.js";

/**
 * A file or folder icon, 14 px. `v.icons` is config.toml's `icons`: "theme"
 * draws the icon's colour layers (icon-layers.js) each tinted with the theme
 * colour for its Material colour; "original" keeps Material's colours;
 * "mono" tints the whole icon `muted`.
 */
export function fileIcon(v, name, t) {
  const file = `mods/redpen/filetypes/${name}.svg`;
  if (v.icons === "mono") return svg(file).w(14).h(14).flex_none().text_color(t.muted);
  const layers = v.icons === "original" ? null : LAYERS[name];
  const colors = layers?.map((c) => iconColor(c, t));
  if (!colors || colors.some((c) => !c)) return image(file).w(14).h(14).flex_none();
  return div().relative().w(14).h(14).flex_none()
    .children(colors.map((c, i) => svg(`mods/redpen/filetypes/layers/${name}.${i}.svg`).absolute().top(0).left(0).w(14).h(14).text_color(c)));
}

const parentOf = (rel) => (rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "");

/** Where files mode starts: the launcher's folder, else the space's. */
export function startFolder(v, req) {
  if (req?.cwd) return req.cwd;
  const space = spaces().find((s) => s.id === v.space);
  const tabs = new Set(space?.tabs.map((t) => t.id) ?? []);
  return panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd ?? space?.folder ?? null;
}

/** Opens the review of `dir`'s repository (or folder); shows `dir` in the tree. */
export async function openFolder(v, dir, cx) {
  if (!dir) { v.files = { error: "No folder: open a terminal in this space first." }; return; }
  try {
    const { root, name } = await engine("root", ["--cwd", dir]);
    const same = v.files?.root === root;
    if (!same) {
      if (v.mode === "files") v.closeComposer();
      v.files = { root, name, expanded: new Set([""]), children: new Map(), hidden: false, cursor: 0, error: null };
      v.docs.files = null;
      await loadReview(v, cx);
      await loadDir(v, "", cx);
    }
    const rel = dir.startsWith(root) ? dir.slice(root.length).replace(/^\/+/, "") : "";
    if (rel) await reveal(v, rel, cx, { isDir: true });
    const last = v.reviews.files?.last;
    if (!same && last && !v.docs.files) await openFile(v, last, cx);
    else if (!same && !v.docs.files) {
      const readme = (v.files.children.get("") ?? []).find((e) => !e.dir && /^readme(\.|$)/i.test(e.name));
      if (readme) await openFile(v, readme.path, cx);
    }
  } catch (e) {
    v.files = { error: errorText(e) };
  }
  cx.notify();
}

export async function loadDir(v, rel, cx) {
  const f = v.files;
  try {
    const args = ["--root", f.root, "--dir", rel, ...(f.hidden ? ["--hidden"] : [])];
    f.children.set(rel, (await engine("tree", args)).entries);
  } catch (e) {
    f.children.set(rel, [{ name: `(${errorText(e)})`, path: `${rel}/!`, dir: false, icon: "document", broken: true }]);
  }
  cx.notify();
}

/** Expands the folders down to `rel` and puts the tree cursor on it. */
export async function reveal(v, rel, cx, { isDir = false } = {}) {
  const f = v.files;
  const parts = rel.split("/").filter(Boolean);
  const dirs = isDir ? parts : parts.slice(0, -1);
  let at = "";
  for (const part of dirs) {
    at = at ? `${at}/${part}` : part;
    f.expanded.add(at);
    if (!f.children.has(at)) await loadDir(v, at, cx);
  }
  const i = rows(v).findIndex((r) => r.path === rel);
  if (i >= 0) { f.cursor = i; v.treeScroll.scroll_to_item(i); }
}

/** The tree as visible rows: { path, name, dir, icon, depth }. */
export function rows(v) {
  const f = v.files;
  if (!f?.children) return [];
  const out = [];
  const walk = (rel, depth) => {
    for (const e of f.children.get(rel) ?? []) {
      out.push({ ...e, depth });
      if (e.dir && f.expanded.has(e.path)) walk(e.path, depth + 1);
    }
  };
  walk("", 0);
  return out;
}

/** Notes per file and per folder (with everything under it). */
export function counts(v) {
  const out = new Map();
  for (const n of v.reviews.files?.round?.notes ?? []) {
    for (let p = n.file; ; p = parentOf(p)) {
      out.set(p, (out.get(p) ?? 0) + 1);
      if (!p) break;
    }
  }
  return out;
}

export async function loadReview(v, cx) {
  const r = await engine("review-get", ["--root", v.files.root]);
  v.reviews.files = { round: r.round, archived: r.archived, last: r.last };
  cx.notify();
}

export function saveReview(v, cx) {
  const f = v.files;
  const review = v.reviews.files;
  if (!f?.root || !review) return;
  const body = JSON.stringify({ round: review.round, last: v.docs.files?.path ?? review.last ?? null });
  cx.spawn(async (cx) => {
    try { await engine("review-put", ["--root", f.root], { text: body }); }
    catch (e) { v.say(`Couldn't save the notes: ${errorText(e)}`, "error", cx); cx.notify(); }
  });
}

/** Opens a file; `keep`: the same file read again (it changed): cursor and scroll stay. */
export async function openFile(v, rel, cx, { source = false, keep = false } = {}) {
  const f = v.files;
  const request = (v.fileRequest = {});
  try {
    const file = await engine("file", ["--root", f.root, "--path", rel, ...(source ? ["--source"] : [])]);
    if (v.files !== f || v.fileRequest !== request) return false;
    if (v.mode === "files") v.closeComposer();
    const doc = (v.docs.files = toDoc(file, source));
    const last = Math.max(0, (doc.view === "code" ? doc.lines.length : doc.blocks.length) - 1);
    v.cursor = keep ? Math.min(v.cursor, last) : 0;
    v.visual = null;
    v.match = null;
    v.docKey = rel.replace(/[^a-z0-9]/gi, "").slice(-24);
    reanchor(v);
    if (!keep) {
      v.docScroll.scroll_to_item(0);
      v.codeScroll.scroll_to_item(0);
    }
    saveReview(v, cx);
  } catch (e) {
    if (v.files !== f || v.fileRequest !== request) return false;
    if (v.mode === "files") v.closeComposer();
    v.docs.files = { kind: "file", path: rel, error: errorText(e), blocks: [] };
  }
  cx.notify();
  return !v.docs.files.error;
}

function toDoc(file, source) {
  const base = { kind: "file", path: file.path, name: file.name, icon: file.icon, file, source, canPreview: file.kind === "markdown" || file.can_preview === true };
  if (file.kind === "markdown") return { ...base, view: "md", blocks: file.blocks, images: file.images ?? {}, text: file.text };
  if (file.kind === "code") {
    const lines = file.lines;
    return { ...base, view: "code", lines, text: file.text, lang: file.lang, plain: lines.map((runs) => runs.map((r) => r[0]).join("")) };
  }
  const why = { image: null, binary: "A binary file: only a note on the whole file.", too_large: "Too large to show: only a note on the whole file." }[file.kind];
  return { ...base, view: file.kind === "image" ? "image" : "none", blocks: [], banner: why, image: file.image };
}

/**
 * Finds each note of the open file again after the file changed: by its
 * quote, near where it was. A note whose quote is gone is marked lost.
 */
export function reanchor(v) {
  const doc = v.docs.files;
  const notes = v.reviews.files?.round?.notes ?? [];
  if (!doc || !(doc.view === "md" || doc.view === "code")) return;
  let changed = false;
  for (const n of notes) {
    if (n.file !== doc.path || n.kind === "file" || !n.quote) continue;
    if (doc.view === "code" && n.view === "code") {
      const span = (n.end_line ?? n.line) - n.line;
      const here = doc.plain.slice(n.line - 1, n.line - 1 + span + 1).join("\n");
      if (here.trim() === n.quote.trim()) { if (n.lost) { n.lost = false; changed = true; } continue; }
      const first = n.quote.split("\n")[0].trim();
      const found = doc.plain.findIndex((l, i) => l.trim() === first && doc.plain.slice(i, i + span + 1).join("\n").trim() === n.quote.trim());
      if (found >= 0) { n.line = found + 1; n.end_line = found + 1 + span; n.lost = false; }
      else n.lost = true;
      changed = true;
    } else if (doc.view === "md" && n.view === "md") {
      const b = doc.blocks[n.block];
      if (b && n.src != null && b.md.slice(n.start ?? 0, n.end ?? b.md.length) === n.src) {
        const lines = markdownLines(b, n.start, n.end);
        if (n.lost || n.line !== lines.line || n.end_line !== lines.end_line) {
          Object.assign(n, lines, { lost: false });
          changed = true;
        }
        continue;
      }
      const k = n.src != null ? doc.blocks.findIndex((x) => x.md.includes(n.src)) : -1;
      if (k >= 0) {
        const at = doc.blocks[k].md.indexOf(n.src);
        const start = n.start == null ? null : at;
        const end = start == null ? null : start + n.src.length;
        Object.assign(n, { block: k, start, end, ...markdownLines(doc.blocks[k], start, end), lost: false });
      } else n.lost = true;
      changed = true;
    }
  }
  if (changed) v.reviewChanged = true;
}

export function treeBody(v, t) {
  const f = v.files;
  if (!f) return div().p(10).text_size(12).text_color(t.dim).child("Reading the folder…");
  if (f.error) return div().p(10).text_size(12).text_color(t.blocked).child(f.error);
  const list = rows(v);
  const count = counts(v);
  const open = v.docs.files?.path;
  return div().relative().size_full()
    .on_mouse_down("left", (e) => { v.lastMouse = e; })
    .child(v_virtual_list("tree", list.length, 24, (i) => list[i].path, (range) => list.slice(range.start, range.end).map((r, k) => {
      const i = range.start + k;
      const n = count.get(r.path) ?? 0;
      return h_flex().id(`t-${r.path}`).h(24).pl(6 + r.depth * 14).pr(8).gap(5).items_center()
        .bg(r.path === open ? t.selected : v.focus === 1 && f.cursor === i ? t.hover : "#00000000")
        .child(div().w(12).flex_none().text_color(t.dim).when(r.dir, (e) => e.child(icon(f.expanded.has(r.path) ? "chevron-down" : "chevron-right", 12))))
        .child(fileIcon(v, r.icon, t))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(r.broken ? t.blocked : t.foreground).child(r.name))
        .when(n > 0, (e) => e.child(div().flex_none().text_size(10.5).text_color(t.ansi1).child(String(n))));
    })).track_scroll(v.treeScroll).on_item_click((key, cx) => v.treeClick(key, cx)))
    .child(Scrollbar.vertical("tree").absolute().inset_0());
}

/** The find-a-file panel (f, or / in the list): drawn in the list pane, over the tree, as wide as the pane. */
export function finder(v, t, Input) {
  const results = v.finding?.results ?? [];
  return div().id("finder-backdrop").absolute().inset_0().flex().flex_col().pt(38).px(6).pb(6).bg(alpha(t.background, "88"))
    .on_mouse_down("left", (_e, cx) => { v.closeFinder(cx); })
    .child(v_flex().id("finder").w_full().max_h(460).min_h(0).p(6).gap(4).rounded(8).bg(t.popover).border_1().border_color(t.border).shadow_lg()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .child(h_flex().h(30).flex_none().px(8).gap(6).items_center().rounded(6).border_1().border_color(t.accent)
        .child(div().text_color(t.dim).child(icon("file-text", 13)))
        .child(Input.new(v.findInput).flex_1().text_size(13)))
      .child(v_flex().id("finder-results").flex_1().min_h(0).overflow_y_scrollbar().gap(1)
        .when(!results.length, (e) => e.child(div().p(8).text_size(12).text_color(t.dim).child(v.finding?.query ? "No file matches." : "Type part of a file name.")))
        .children(results.map((r, i) => h_flex().id(`fr-${i}`).px(6).py(4).gap(6).items_center().rounded(5).cursor_pointer()
          .bg(v.finding.cursor === i ? t.selected : "#00000000").hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => { v.finding.cursor = i; v.pickFound(cx); })
          .child(fileIcon(v, r.icon, t))
          .child(div().flex_shrink_0().max_w(180).truncate().text_size(12.5).child(r.path.split("/").pop()))
          .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(parentOf(r.path))))))
      .child(div().px(4).text_size(10.5).text_color(t.dim).child("↑↓ choose · enter open · esc close")));
}
