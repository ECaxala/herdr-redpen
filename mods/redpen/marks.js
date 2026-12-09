// Where a quick mark's icon sits at the end of a code line, for clicks. Rows
// of the code view's virtual list can't carry their own handlers (Herdr
// refuses event handlers inside a virtual list's item renderer, and the whole
// list then draws nothing), so the icons are drawn plain and the list's one
// click handler asks here whether the press landed on them. Pure: node tests
// load it.

/** Columns a highlighted line takes on screen (tabs drawn as four spaces). */
export function lineColumns(runs) {
  let n = 0;
  for (const [text] of runs ?? []) n += [...text.replace(/\t/g, "    ")].length;
  return n;
}

export const MARK_GAP = 8; // space before the first icon
export const MARK_STEP = 17; // icon (13) plus gap (4)

/**
 * Which of a line's `count` mark icons a press at `x` (px from the list's
 * left edge) is on, or -1 for the line's text. The icons follow the text
 * (`gutter` px of line numbers, then `cols` columns of `charWidth` px); a
 * press anywhere right of the text counts, the last icon taking what's past
 * it, so a slightly wrong `charWidth` still lands on a mark.
 */
export function markHit(x, { gutter, cols, charWidth, count }) {
  if (!count || x == null) return -1;
  const start = gutter + cols * charWidth + MARK_GAP / 2;
  if (x < start) return -1;
  return Math.min(count - 1, Math.floor((x - start) / MARK_STEP));
}
