// A note keeps its original anchor. These projections are only for drawing
// and jumping in the other view; editing/sending still uses the saved note.

/** A line range clipped to its overlap with a rendered block. */
export function blockRange(b, line, endLine) {
  const lo = Math.max(line, b.line);
  const hi = Math.min(endLine, b.end_line);
  if (lo > hi) return null;
  if (lo === b.line && hi === b.end_line) return { start: null, end: null };
  const starts = [0];
  for (const match of b.md.matchAll(/\n/g)) starts.push(match.index + 1);
  return { start: starts[lo - b.line], end: starts[hi - b.line + 1] ?? b.md.length };
}

export function previewNotes(blocks, notes) {
  const byBlock = new Map();
  const add = (i, n) => {
    if (!byBlock.has(i)) byBlock.set(i, []);
    byBlock.get(i).push(n);
  };
  for (const n of notes) {
    if (n.kind === "file" || n.lost) continue;
    if (n.view !== "code") { if (blocks[n.block]) add(n.block, n); continue; }
    let continuation = false;
    blocks.forEach((b, i) => {
      const range = blockRange(b, n.line, n.end_line ?? n.line);
      if (!range) return;
      add(i, { ...n, ...range, continuation });
      continuation = true;
    });
  }
  return byBlock;
}

export function sourceNotes(doc, notes) {
  return notes.flatMap((n) => {
    if (n.kind === "file") return [n];
    if (n.lost || !Number.isInteger(n.line) || n.line < 1 || n.line > doc.lines.length) return [];
    return [{ ...n, view: "code", end_line: Math.min(n.end_line ?? n.line, doc.lines.length) }];
  });
}

export function blockAtLine(blocks, line) {
  const next = blocks.findIndex((b) => b.end_line >= line);
  return next < 0 ? Math.max(0, blocks.length - 1) : next;
}

/** Inline editors go after the last selected line or its rendered block. */
export function codeComposerLine(doc, note) {
  const end = note.end_line ?? note.line;
  return note.kind !== "file" && !note.lost && Number.isInteger(end) && end > 0 && doc.lines.length
    ? Math.min(end, doc.lines.length) - 1 : null;
}

export function previewComposerBlock(blocks, note) {
  if (!blocks?.length || !note || note.kind === "file" || note.lost) return null;
  if (note.view === "code") {
    const end = note.end_line ?? note.line;
    return Number.isInteger(end) && end > 0 ? blockAtLine(blocks, end) : null;
  }
  return blocks[note.block] ? note.block : null;
}

/** Approximate wrapped rows for a monospace textarea in a fixed-size virtual list. */
export function composerRows(text, columns, max = 16) {
  let total = 0;
  columns = Math.max(1, columns);
  for (const line of text.split("\n")) {
    let used = 0;
    for (const token of line.match(/\s+|\S+/gu) ?? []) {
      const length = [...token.replace(/\t/g, "    ")].length;
      if (used && used + length > columns && length <= columns && token.trim()) {
        total++;
        used = 0;
      }
      used += length;
      while (used > columns) { total++; used -= columns; }
      if (total >= max) return max;
    }
    if (++total >= max) return max;
  }
  return total;
}

/** File line coordinates for a Markdown block or a half-open selection in it. */
export function markdownLines(b, start, end) {
  if (start == null) return { line: b.line, end_line: b.end_line };
  const lineAt = (offset) => b.line + (b.md.slice(0, offset).match(/\n/g)?.length ?? 0);
  return { line: lineAt(start), end_line: lineAt(Math.max(start, end - 1)) };
}
