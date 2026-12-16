import { test } from "node:test";
import assert from "node:assert/strict";
import { replyFeedback, filesFeedback } from "../mods/redpen/feedback.js";

test("reply feedback numbers the notes and names their kind in words", () => {
  const text = replyFeedback({ at: null, prompt: "fix the login" }, [
    { kind: "comment", quote: "TTL 24 h", text: "Keep 15 minutes." },
    { kind: "strike", quote: "step 4\nand 5" },
  ], "Otherwise fine.");
  assert.equal(text, [
    'Redpen feedback on your reply to "fix the login":',
    "1. Comment:\n> TTL 24 h\nKeep 15 minutes.",
    "2. Delete this:\n> step 4\n> and 5",
    "Overall:\nOtherwise fine.",
  ].join("\n\n"));
});

test("file feedback groups by file, file notes first, with lines", () => {
  const text = filesFeedback([
    { file: "docs/plan.md", notes: [
      { kind: "approve", quote: "Step 1", line: 3 },
      { kind: "file", text: "Too long overall." },
    ] },
    { file: "src/a.rs", notes: [{ kind: "comment", quote: "fn a()", line: 10, end_line: 12, text: "Rename." }] },
    { file: "empty.md", notes: [] },
  ], "", "/work/repo");
  assert.equal(text, [
    "Redpen feedback on 2 files (in /work/repo):",
    "## docs/plan.md",
    "1. Note on the whole file\nToo long overall.",
    "2. Looks good (line 3):\n> Step 1",
    "## src/a.rs",
    "3. Comment (lines 10–12):\n> fn a()\nRename.",
  ].join("\n\n"));
});

test("a note in a table says its row and cell", () => {
  const text = replyFeedback(null, [
    { kind: "comment", quote: "one", place: 'table row "alpha", column "Value"', text: "Two?" },
  ], "");
  assert.match(text, /1\. Comment \(table row "alpha", column "Value"\):\n> one\nTwo\?/);
  const files = filesFeedback([{ file: "a.md", notes: [{ kind: "strike", quote: "beta | two", line: 4, place: 'table row "beta"' }] }], "", null);
  assert.match(files, /1\. Delete this \(line 4, table row "beta"\):/);
});
