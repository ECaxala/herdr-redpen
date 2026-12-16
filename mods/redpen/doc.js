// The document: a reply (or, in files mode, a file) cut into blocks by the
// engine, one selectable text view per block, saved notes shown under their
// block, the keyboard cursor on one block and, in visual mode, a selection
// inside it. Drawn into section [3].
import { div, image } from "gpui-kit";
import { h_flex, v_flex, TextView } from "gpui-base";
import { alpha, emptyDoc, icon, isMark, kindLook, markIcon } from "./ui.js";
import { visibleText } from "./cursor.js";
import { KINDS } from "./feedback.js";
import { codeBlockView } from "./code.js";
import { previewNotes } from "./markdown.js";
import { composerView } from "./composer.js";

export function noteColor(kind, t) {
  if (kind === "approve") return alpha(t.ansi2, "38");
  if (kind === "strike") return alpha(t.ansi1, "30");
  if (kind === "file") return alpha(t.ansi1, "38");
  return alpha(t.ansi3, "38");
}

/** Section [3]'s body: `v` is the Redpen view. */
export function documentBody(v, t) {
  const doc = v.doc;
  if (!doc) return emptyDoc(t, v.docHint ?? "Choose a reply on the left.");
  if (doc.error) return v_flex().p(16).gap(8).text_size(12.5)
    .child(div().text_color(t.blocked).child(doc.error))
    .when(!!v.composer, (e) => e.child(composerView(v, t, v.composer)));
  const draft = v.composer;
  const anchor = v.composerBlock();
  const notes = v.docNotes().filter((n) => n.id !== draft?.note.id);
  const fileNotes = notes.filter((n) => n.kind === "file");
  const byBlock = previewNotes(doc.blocks, draft ? [...notes, draft.note] : notes);
  // Direct scroll children, including the composer itself so it can be revealed.
  const lead = [
    ...(draft && anchor == null ? [composerView(v, t, draft)] : []),
    ...(doc.banner ? [div().mb(8).px(8).py(5).rounded(5).bg(alpha(t.ansi3, "1f")).text_size(11.5).text_color(t.muted).child(doc.banner)] : []),
    ...fileNotes.map((n) => noteCard(v, t, n)),
  ];
  v.docOffset = lead.length;
  return v_flex().id("doc-scroll").size_full().overflow_y_scrollbar().track_scroll(v.docScroll)
    .px(20).py(14).gap(2).text_size(13.5).max_w(980)
    .children(lead)
    .children(doc.blocks.flatMap((b, i) => {
      const row = blockView(v, t, b, i, byBlock.get(i) ?? []);
      return draft && anchor === i ? [row, composerView(v, t, draft).ml(11).w_auto()
        .on_size_change((size) => v.resizePreviewComposer(draft, size))] : [row];
    }));
}

function blockView(v, t, b, i, notes) {
  const cursor = v.cursor === i && v.focus === 3;
  const whole = notes.filter((n) => n.start == null);
  const struck = whole.some((n) => n.kind === "strike");
  const approved = !struck && whole.some((n) => n.kind === "approve");
  let body;
  const hits = v.searching ? v.searchResults().byBlock.get(i) : v.match?.block === i ? [v.match] : null;
  if (!hits?.length && coloredCode(v, b, i, notes)) {
    body = codeBlockView(v, t, b, { strike: struck ? t.ansi1 : null });
  } else if (b.kind === "image") {
    body = v_flex().gap(4).children(b.images.map((img, k) => {
      const local = v.doc?.images?.[img.src];
      return local
        ? image(local).max_w(560).max_h(420).rounded(4)
        : div().id(`img-${i}-${k}`).px(8).py(6).rounded(5).border_1().border_color(t.border).text_size(12).text_color(t.dim).child(`Image: ${img.alt || img.src}`);
    }));
  } else {
    let view = TextView.markdown(`b-${v.docKey}-${i}`, b.md).selectable(true)
      .on_selection_change((s, cx) => v.selected(i, s, cx));
    for (const n of notes) if (n.start != null) view = view.highlight_range(n.start, n.end, noteColor(n.kind, t));
    // The table cursor: the row or cell j/k and h/l are on.
    const here = cursor ? v.tableRange(i) : null;
    if (here) view = view.highlight_range(here.start, here.end, alpha(t.accent, "40"));
    const vis = v.visual?.block === i ? v.visual : null;
    if (vis) view = view.highlight_range(Math.min(vis.anchor, vis.head), Math.max(vis.anchor, vis.head) + 1, alpha(t.accent, "55"));
    for (const hit of hits ?? []) view = view.highlight_range(hit.start, hit.end, alpha(t.ansi3, "66"));
    body = view;
  }
  const marks = notes.filter((n) => !n.continuation && isMark(n));
  return v_flex().id(`blk-${i}`).relative()
    .child(h_flex().items_start().gap(8)
      .child(div().w(3).flex_none().self_stretch().rounded(2)
        .bg(cursor ? t.accent : whole.length ? (struck ? t.ansi1 : noteColor(whole[0].kind, t)) : "#00000000"))
      .child(div().flex_1().min_w(0).py(1).rounded(3)
        .when(struck, (e) => e.line_through().text_color(t.ansi1).opacity(0.7))
        .when(approved, (e) => e.bg(alpha(t.ansi2, "26")))
        .child(body))
      .when(marks.length > 0, (e) => e.child(h_flex().gap(4).pt(3).flex_none().children(marks.map((n) => markIcon(v, t, n))))))
    .children(notes.filter((n) => !n.continuation && !isMark(n) && n.id !== v.composer?.note.id).map((n) => noteCard(v, t, n)));
}

/**
 * A code block is drawn coloured (by the theme) unless something needs the
 * text view's offsets: a note on part of it, a visual selection or a search
 * match in it. `code_blocks = "plain"` in config.toml keeps the text view.
 */
export function coloredCode(v, b, i, notes) {
  return b.kind === "code" && !!b.code?.lines && v.codeBlocks !== "plain"
    && v.visual?.block !== i && v.match?.block !== i && !notes.some((n) => n.start != null);
}

/** A saved note under its block: kind icon, text, quote for whole-file notes. */
export function noteCard(v, t, n) {
  const look = kindLook(n.kind, t);
  const label = n.text?.trim() || KINDS[n.kind]?.label || "";
  const active = v.focus === 4 && v.notes()[v.noteCursor]?.id === n.id;
  return h_flex().id(`card-${n.id}`).ml(11).my(4).px(8).py(6).gap(8).items_start().rounded(6)
    .border_1().border_color(active ? t.accent : alpha(look.color, "66")).bg(alpha(look.color, "12"))
    .cursor_pointer().hover((s) => s.bg(alpha(look.color, "22")))
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); v.editNote(n, cx); })
    .child(div().mt(2).text_color(look.color).child(icon(look.icon, 13)))
    .child(v_flex().flex_1().min_w(0).gap(2)
      .when(n.kind === "file", (e) => e.child(div().text_size(10.5).text_color(t.dim).child("Note on the whole file")))
      .child(div().whitespace_normal().text_size(12.5).text_color(n.text?.trim() ? t.foreground : t.muted).child(label))
      .when(n.state === "sent", (e) => e.child(div().text_size(10.5).text_color(t.dim).child("sent"))))
    .child(div().id(`del-${n.id}`).px(2).text_color(t.dim).hover((s) => s.text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); v.removeNote(n, cx); })
      .child(icon("x", 12)));
}

/** The quote and position of a block-level note (no selection). */
export function wholeBlock(b) {
  const text = b.kind === "image" ? b.images.map((i) => i.alt || i.src).join(", ")
    : ["table", "code", "html"].includes(b.kind) ? b.md : visibleText(b.md, b.spans, 0, b.md.length);
  return { quote: text.length > 600 ? `${text.slice(0, 599)}…` : text, start: null, end: null };
}
