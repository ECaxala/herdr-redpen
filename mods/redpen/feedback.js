// The feedback an agent gets: plain Markdown, numbered, with words for the
// kinds of note (no symbols), so any agent reads it the same way.

export const KINDS = {
  comment: { word: "Comment", label: "Comment" },
  approve: { word: "Looks good", label: "Looks good" },
  strike: { word: "Delete this", label: "Delete" },
  file: { word: "Note on the whole file", label: "File note" },
};

const quoted = (text) => text.replace(/\s+$/, "").split("\n").map((l) => `> ${l}`).join("\n");

/** " (line 4, table row "alpha", column "Value")": the lines and, in a table, the row and cell. */
const lines = (n) => {
  const at = n.line == null ? null : n.end_line != null && n.end_line !== n.line ? `lines ${n.line}–${n.end_line}` : `line ${n.line}`;
  const where = [at, n.place].filter(Boolean).join(", ");
  return where ? ` (${where})` : "";
};

/** One note as Markdown: "N. Kind (line L):", the quote, the text. */
function noteText(n, i) {
  const head = `${i}. ${KINDS[n.kind]?.word ?? "Comment"}${lines(n)}${n.quote ? ":" : ""}`;
  const parts = [head];
  if (n.quote) parts.push(quoted(n.quote));
  if (n.text?.trim()) parts.push(n.text.trim());
  return parts.join("\n");
}

const when = (at) => {
  const d = at ? new Date(at) : null;
  return d && !isNaN(d) ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;
};

/** Feedback on one reply: { at, prompt } names it; notes in reading order. */
export function replyFeedback(reply, notes, overall) {
  const time = when(reply?.at);
  const about = reply?.prompt ? ` to "${reply.prompt.length > 80 ? reply.prompt.slice(0, 79) + "…" : reply.prompt}"` : "";
  const parts = [`Redpen feedback on your reply${time ? ` from ${time}` : ""}${about}:`];
  notes.forEach((n, i) => parts.push(noteText(n, i + 1)));
  if (overall?.trim()) parts.push(`Overall:\n${overall.trim()}`);
  return parts.join("\n\n");
}

/** Feedback on files: [{ file, notes }] in tree order; file notes first in each. Paths are relative to `root`. */
export function filesFeedback(files, overall, root) {
  const shown = files.filter((f) => f.notes.length);
  const what = shown.length === 1 ? shown[0].file : `${shown.length} files`;
  const parts = [`Redpen feedback on ${what}${root ? ` (in ${root})` : ""}:`];
  let i = 0;
  for (const f of shown) {
    if (shown.length > 1) parts.push(`## ${f.file}`);
    const ordered = [...f.notes.filter((n) => n.kind === "file"), ...f.notes.filter((n) => n.kind !== "file")];
    for (const n of ordered) parts.push(noteText(n, ++i));
  }
  if (overall?.trim()) parts.push(`Overall:\n${overall.trim()}`);
  return parts.join("\n\n");
}

/** Notes in reading order: by position; those without one last. */
export const byPosition = (a, b) => (a.start ?? Infinity) - (b.start ?? Infinity) || (a.line ?? Infinity) - (b.line ?? Infinity);
