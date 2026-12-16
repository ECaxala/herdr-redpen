// A keyboard cursor in one rendered Markdown block. Positions are UTF-16
// offsets into the block's source (JavaScript string indexes), restricted to
// visible text: `spans` (from the engine) say where that is, so markup like
// `**` is stepped over. Pure functions; the view draws the result with
// highlight_range.

/** Every visible position, in order. */
export function positions(spans) {
  const out = [];
  for (const [s, e] of spans) for (let i = s; i < e; i++) out.push(i);
  return out;
}

const indexOf = (vis, pos) => {
  let i = vis.findIndex((p) => p >= pos);
  return i < 0 ? vis.length - 1 : i;
};

const charClass = (c) => (/\s/.test(c) ? 0 : /[\p{L}\p{N}_]/u.test(c) ? 1 : 2);

export function move(md, spans, pos, motion) {
  const vis = positions(spans);
  if (!vis.length) return pos;
  const i = indexOf(vis, pos);
  const at = (k) => md[vis[k]] ?? " ";
  switch (motion) {
    case "left": return vis[Math.max(0, i - 1)];
    case "right": return vis[Math.min(vis.length - 1, i + 1)];
    case "word": {
      // To the start of the next word (vim's w).
      let k = i;
      const cls = charClass(at(k));
      while (k < vis.length - 1 && charClass(at(k)) === cls && cls !== 0) k++;
      while (k < vis.length - 1 && charClass(at(k)) === 0) k++;
      return vis[k];
    }
    case "back": {
      let k = Math.max(0, i - 1);
      while (k > 0 && charClass(at(k)) === 0) k--;
      const cls = charClass(at(k));
      while (k > 0 && charClass(at(k - 1)) === cls) k--;
      return vis[k];
    }
    case "end": {
      let k = Math.min(vis.length - 1, i + 1);
      while (k < vis.length - 1 && charClass(at(k)) === 0) k++;
      const cls = charClass(at(k));
      while (k < vis.length - 1 && charClass(at(k + 1)) === cls) k++;
      return vis[k];
    }
    case "line_start":
    case "line_end":
    case "down":
    case "up": {
      const lines = lineBounds(md);
      const li = lines.findIndex(([s, e]) => pos >= s && pos <= e);
      const shown = (k) => vis.some((p) => p >= lines[k][0] && p < lines[k][1]);
      let target = motion === "down" ? li + 1 : motion === "up" ? li - 1 : li;
      // Lines without visible text (a table's |---| row, a blank line) are stepped over.
      const step = motion === "down" ? 1 : -1;
      if (motion === "down" || motion === "up") while (target >= 0 && target < lines.length && !shown(target)) target += step;
      const [s, e] = lines[Math.max(0, Math.min(lines.length - 1, target))] ?? [0, md.length];
      const inLine = vis.filter((p) => p >= s && p < e);
      if (!inLine.length) return pos;
      if (motion === "line_start") return inLine[0];
      if (motion === "line_end") return inLine[inLine.length - 1];
      const col = pos - (lines[li]?.[0] ?? 0);
      return inLine.reduce((best, p) => (Math.abs(p - s - col) < Math.abs(best - s - col) ? p : best), inLine[0]);
    }
    default: return pos;
  }
}

/** [start, end) of each source line. */
function lineBounds(md) {
  const out = [];
  let s = 0;
  for (let i = 0; i <= md.length; i++) {
    if (i === md.length || md[i] === "\n") { out.push([s, i]); s = i + 1; }
  }
  return out;
}

/** The visible text between two positions (inclusive), as it reads. */
export function visibleText(md, spans, a, b) {
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  let out = "";
  let last = null;
  for (const [s, e] of spans) {
    const from = Math.max(s, lo);
    const to = Math.min(e, hi + 1);
    if (from >= to) continue;
    if (last !== null) {
      const gap = md.slice(last, from);
      if (gap.includes("\n")) out += "\n";
      else if (/[\s|]/.test(gap) && !/\s$/.test(out) && !/^\s/.test(md.slice(from, to))) out += " ";
    }
    out += md.slice(from, to);
    last = to;
  }
  return out;
}

/** The first visible position, or 0. */
export const first = (spans) => spans[0]?.[0] ?? 0;
