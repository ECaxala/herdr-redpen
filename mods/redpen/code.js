// The code view: a file (or a Markdown file's source) as coloured lines in a
// virtual list, with line numbers. Notes are on lines: a click puts the
// cursor on a line, shift-click (or V and j/k) selects lines; saved notes
// are rows of their own under their last line.
import { div } from "gpui-kit";
import { h_flex, v_flex, v_virtual_list, Scrollbar } from "gpui-base";
import { alpha, icon, isMark, kindLook, markGlyph } from "./ui.js";
import { MARK_GAP, MARK_STEP } from "./marks.js";
import { noteColor } from "./doc.js";
import { KINDS } from "./feedback.js";
import { CLASSES, palette } from "./colors.js";
import { sourceNotes } from "./markdown.js";

const LINE = 20;
const NOTE = 44;
const TEXT = 13;
/** A monospace column at TEXT px (the usual mono fonts advance 0.6 em). */
export const CHAR_WIDTH = TEXT * 0.6;

/** One highlighted line's runs, `[text, class index]`, as coloured text. */
export function runsView(runs, colors, { strike = null, classes = CLASSES } = {}) {
  return runs.map(([text, c]) => div().flex_none().text_color(strike ?? colors[classes[c]] ?? colors.plain)
    .when(!!strike, (e) => e.line_through()).child(text.replace(/\t/g, "    ")));
}

/** A Markdown code block the engine highlighted (`b.code.lines`), coloured by the theme. */
export function codeBlockView(v, t, b, { strike = null } = {}) {
  const colors = palette(t, v.syntaxColors, t.surface);
  return v_flex().w_full().px(12).py(8).rounded(6).bg(t.surface).border_1().border_color(t.border)
    .font_family(v.monoFont()).text_size(12.5).overflow_hidden()
    .children(b.code.lines.map((runs) => h_flex().min_w(0).whitespace_nowrap()
      .children(runs.length ? runsView(runs, colors, { strike }) : [div().child(" ")])));
}

/** The rows: every line, and after a note's last line the note. */
export function codeRows(doc, notes) {
  const after = new Map();
  for (const n of notes) {
    if (n.kind === "file" || n.view !== "code" || n.lost || isMark(n)) continue;
    const at = (n.end_line ?? n.line) - 1;
    if (!after.has(at)) after.set(at, []);
    after.get(at).push(n);
  }
  const rows = [];
  doc.lines.forEach((_, i) => {
    rows.push({ line: i });
    for (const n of after.get(i) ?? []) rows.push({ note: n });
  });
  return rows;
}

export function codeBody(v, t) {
  const doc = v.doc;
  const notes = sourceNotes(doc, v.docNotes());
  const rows = codeRows(doc, notes);
  v.codeRowsCache = rows;
  const colors = palette(t, v.syntaxColors);
  const classes = doc.file.classes ?? [];
  const width = String(doc.lines.length).length * 8 + 16;
  const shaded = new Map();
  const struck = new Set();
  const ends = new Map(); // last line → marks drawn at its end
  for (const n of notes) {
    if (n.view !== "code" || n.kind === "file" || n.lost) continue;
    for (let l = n.line; l <= (n.end_line ?? n.line); l++) {
      if (n.kind === "strike") struck.add(l - 1);
      else if (!shaded.has(l - 1)) shaded.set(l - 1, noteColor(n.kind, t));
    }
    if (isMark(n)) {
      const at = (n.end_line ?? n.line) - 1;
      if (!ends.has(at)) ends.set(at, []);
      ends.get(at).push(n);
    }
  }
  // Rows can't take handlers: the list's click finds the marks from this (main.js codeClick).
  v.codeMarks = { gutter: width, charWidth: CHAR_WIDTH, ends };
  const sel = v.visual ? [Math.min(v.visual.anchor, v.visual.head), Math.max(v.visual.anchor, v.visual.head)] : null;
  const fileNotes = notes.filter((n) => n.kind === "file");
  return v_flex().size_full()
    .children(fileNotes.map((n) => div().px(10).pt(6).child(noteRow(v, t, n))))
    .when(!!doc.banner, (e) => e.child(div().m(8).px(8).py(5).rounded(5).bg(alpha(t.ansi3, "1f")).text_size(11.5).text_color(t.muted).child(doc.banner)))
    .child(div().relative().flex_1().min_h(0).font_family(v.monoFont()).text_size(TEXT)
      .on_mouse_down("left", (e) => { v.lastMouse = e; })
      .child(v_virtual_list("code", rows.length, rows.map((r) => (r.note ? NOTE : LINE)), (i) => (rows[i].note ? `n-${rows[i].note.id}` : `l-${rows[i].line}`), (range) => {
        const out = [];
        for (let i = range.start; i < range.end; i++) {
          const r = rows[i];
          if (r.note) { out.push(div().h(NOTE).pl(width).pr(10).py(3).child(noteRow(v, t, r.note))); continue; }
          const l = r.line;
          const cursor = v.focus === 3 && v.cursor === l;
          const inSel = sel && l >= sel[0] && l <= sel[1];
          const strike = struck.has(l);
          const marks = ends.get(l) ?? [];
          out.push(h_flex().h(LINE).items_center()
            .bg(inSel ? alpha(t.accent, "40") : shaded.get(l) ?? (cursor ? alpha(t.accent, "1c") : "#00000000"))
            .child(div().w(width).flex_none().pr(8).text_right().text_color(cursor ? t.foreground : t.dim).text_size(11.5).child(String(l + 1)))
            .child(h_flex().min_w(0).overflow_hidden().whitespace_nowrap()
              .when(strike, (e) => e.line_through().opacity(0.75))
              .children(runsView(doc.lines[l], colors, { strike: strike ? t.ansi1 : null, classes: classes.length ? classes : CLASSES })))
            .when(marks.length > 0, (e) => e.child(h_flex().ml(MARK_GAP).gap(MARK_STEP - 13).flex_none().children(marks.map((n) => markGlyph(t, n)))))
            .child(div().flex_1()));
        }
        return out;
      }).track_scroll(v.codeScroll).on_item_click((key, cx) => v.codeClick(key, cx)))
      .child(Scrollbar.vertical("code").absolute().inset_0()));
}

function noteRow(v, t, n) {
  const look = kindLook(n.kind, t);
  return h_flex().id(`cn-${n.id}`).h_full().px(8).gap(8).items_center().rounded(6).font_family(v.uiFont())
    .border_1().border_color(alpha(look.color, "66")).bg(alpha(look.color, "12"))
    .child(div().text_color(look.color).child(icon(look.icon, 13)))
    .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(n.text?.trim() ? t.foreground : t.muted).child(n.text?.trim() || KINDS[n.kind]?.label || ""))
    .when(n.state === "sent", (e) => e.child(div().text_size(10.5).text_color(t.dim).child("sent")))
    .child(div().text_color(t.dim).child(icon("pencil", 12)));
}

/** The row index of a line, for scrolling. */
export function rowOfLine(v, line, fresh = false) {
  const rows = fresh ? codeRows(v.doc, sourceNotes(v.doc, v.docNotes())) : v.codeRowsCache ?? [];
  const i = rows.findIndex((r) => r.line === line);
  return i < 0 ? line : i;
}

/** The quote and lines of a line selection. */
export function linesNote(doc, a, b) {
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  const quote = doc.plain.slice(lo, hi + 1).join("\n");
  return { view: "code", line: lo + 1, end_line: hi + 1, quote: quote.length > 4000 ? `${quote.slice(0, 3999)}…` : quote };
}

/** The next/previous blank-line-separated paragraph start (vim's { }). */
export function paragraph(doc, from, dir) {
  const blank = (i) => !doc.plain[i]?.trim();
  let i = from + dir;
  while (i > 0 && i < doc.plain.length - 1 && blank(i)) i += dir;
  while (i > 0 && i < doc.plain.length - 1 && !blank(i)) i += dir;
  return Math.max(0, Math.min(doc.plain.length - 1, i));
}
