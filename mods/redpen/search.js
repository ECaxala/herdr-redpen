// Literal, smart-case search. Offsets refer to the original Markdown or source
// line (UTF-16), including when a Unicode case fold would change its length.
export function searchIndex(doc, query) {
  const hits = [], byBlock = new Map();
  const q = query.trim();
  if (!q || !doc) return { hits, byBlock };
  const literal = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp("(?=(" + literal + "))", q === q.toLowerCase() ? "giu" : "gu");
  const units = doc.view === "code" ? doc.plain ?? [] : (doc.blocks ?? []).map(b => b.md);
  units.forEach((unit, block) => {
    for (const m of unit.matchAll(pattern)) {
      const hit = { block, start: m.index, end: m.index + m[1].length };
      hits.push(hit);
      if (!byBlock.has(block)) byBlock.set(block, []);
      byBlock.get(block).push(hit);
    }
  });
  return { hits, byBlock };
}

// Split syntax-coloured runs only where the highlight changes. A hit can
// cross tokens; overlapping hits share a single background.
export function markedRuns(runs, hits) {
  if (!hits?.length) return runs;
  const result = [];
  let at = 0, i = 0;
  for (const [text, cls] of runs) {
    const end = at + text.length;
    for (let p = at; p < end;) {
      while (i < hits.length && hits[i].end <= p) i++;
      const h = hits[i], on = !!h && h.start <= p;
      const next = Math.min(end, h ? (on ? h.end : h.start) : end);
      result.push([text.slice(p - at, next - at), cls, on]);
      p = next;
    }
    at = end;
  }
  return result;
}
