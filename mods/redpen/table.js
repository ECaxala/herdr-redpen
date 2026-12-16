// A Markdown table's rows and cells, as ranges in its block's source, so the
// document can put the cursor on one row or cell and a note can say where it
// is ("row "alpha", column "Value""). Pure: node tests load it.
import { visibleText } from "./cursor.js";

const SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** [start, end) of each cell's text in `line` (offsets into the line), pipes and padding left out. */
function cellRanges(line) {
  const pipes = [];
  let code = 0; // length of the backtick run that opened a code span, 0 outside one
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\") { i++; continue; }
    if (c === "`") {
      let n = 1;
      while (line[i + n] === "`") n++;
      if (!code) code = n;
      else if (code === n) code = 0;
      i += n - 1;
      continue;
    }
    if (c === "|" && !code) pipes.push(i);
  }
  const edges = [-1, ...pipes, line.length];
  const segs = [];
  for (let k = 0; k + 1 < edges.length; k++) segs.push([edges[k] + 1, edges[k + 1]]);
  // `| a | b |`: the pipes at either end open and close the row, they don't make empty cells.
  if (pipes.length && !line.slice(0, pipes[0]).trim()) segs.shift();
  if (pipes.length && segs.length && !line.slice(pipes[pipes.length - 1] + 1).trim()) segs.pop();
  return segs.map(([s, e]) => {
    while (s < e && /\s/.test(line[s])) s++;
    while (e > s && /\s/.test(line[e - 1])) e--;
    return { start: s, end: e };
  });
}

/**
 * The rows of a table block, header first, the `|---|` line left out:
 * `{ start, end, header, cells: [{start, end}] }`, offsets into `md`.
 */
export function tableRows(md) {
  const rows = [];
  let at = 0;
  md.split("\n").forEach((line, i) => {
    const start = at;
    at += line.length + 1;
    if (i === 1 && SEPARATOR.test(line)) return;
    if (!line.trim()) return;
    rows.push({
      start,
      end: start + line.length,
      header: i === 0,
      cells: cellRanges(line).map((c) => ({ start: start + c.start, end: start + c.end })),
    });
  });
  return rows;
}

/** The row and cell a range `[start, end)` lies in: `{row, cell}` (cell null across cells), or null across rows. */
export function tableSpot(rows, start, end) {
  const last = Math.max(start, end - 1);
  const row = rows.findIndex((r) => start >= r.start && last <= r.end);
  if (row < 0) return null;
  const cell = rows[row].cells.findIndex((c) => start >= c.start && last <= Math.max(c.start, c.end - 1));
  return { row, cell: cell < 0 ? null : cell };
}

const words = (md, spans, s, e) => (e > s ? visibleText(md, spans, s, e - 1).trim() : "");
const cut = (text) => (text.length > 40 ? `${text.slice(0, 39)}…` : text);

/** Where a spot is, for people and agents: `header, column "Value"`, `row "alpha", column "Value"`, `row "alpha"`. */
export function tablePlace(md, spans, rows, spot) {
  const row = rows[spot?.row];
  if (!row) return null;
  const head = rows[0]?.header ? rows[0] : null;
  const column = spot.cell == null ? "" : words(md, spans, head?.cells[spot.cell]?.start ?? 0, head?.cells[spot.cell]?.end ?? 0);
  const col = spot.cell == null ? "" : column ? `column "${cut(column)}"` : `column ${spot.cell + 1}`;
  if (row.header) return col ? `table header, ${col}` : "table header";
  // A row is named by its first cell with text, the way people read a table.
  const name = row.cells.map((c) => words(md, spans, c.start, c.end)).find(Boolean);
  const r = name ? `row "${cut(name)}"` : `row ${spot.row}`;
  return col ? `table ${r}, ${col}` : `table ${r}`;
}
