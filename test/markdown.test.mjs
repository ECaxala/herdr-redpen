import { test } from "node:test";
import assert from "node:assert/strict";
import { blockAtLine, codeComposerLine, composerRows, markdownLines, previewComposerBlock, previewNotes, sourceNotes } from "../mods/redpen/markdown.js";

const blocks = [
  { line: 1, end_line: 1, md: "# Heading" },
  { line: 3, end_line: 5, md: "😀 one\r\n**two**\r\nthree" },
  { line: 7, end_line: 7, md: "last" },
];

test("a preview selection maps to source lines without changing its saved anchor", () => {
  const b = blocks[1];
  const start = b.md.indexOf("**two**");
  const end = b.md.indexOf("three");
  const note = { id: "n1", view: "md", block: 1, start, end, ...markdownLines(b, start, end) };
  assert.deepEqual([note.line, note.end_line], [4, 4]);
  assert.deepEqual(sourceNotes({ lines: Array(7) }, [note]), [{ ...note, view: "code" }]);
  assert.equal(note.view, "md");
});

test("a source note is highlighted in each overlapping block but draws only one card", () => {
  const note = { id: "n2", view: "code", line: 4, end_line: 7 };
  const rendered = previewNotes(blocks, [note]);
  assert.equal(rendered.has(0), false);
  const [first] = rendered.get(1);
  assert.equal(blocks[1].md.slice(first.start, first.end), "**two**\r\nthree");
  assert.equal(first.continuation, false);
  assert.deepEqual(rendered.get(2), [{ ...note, start: null, end: null, continuation: true }]);
  assert.equal(note.start, undefined);
});

test("source-only blank lines and lost notes do not get fake preview highlights", () => {
  const notes = [{ view: "code", line: 2 }, { view: "md", lost: true, block: 0 }];
  assert.equal(previewNotes(blocks, notes).size, 0);
  assert.equal(blockAtLine(blocks, 2), 1);
  assert.equal(blockAtLine(blocks, 5), 1);
  assert.equal(blockAtLine(blocks, 99), 2);
});

test("preview notes and whole-file notes keep their original render targets", () => {
  const inline = { view: "md", block: 0, start: 2, end: 9 };
  const whole = { kind: "file" };
  assert.deepEqual(previewNotes(blocks, [inline, whole]).get(0), [inline]);
  assert.deepEqual(sourceNotes({ lines: [] }, [inline, whole]), [whole]);
});

test("inline editors follow the end of a selection and keep the original anchor", () => {
  const doc = { lines: Array(7) };
  const range = { kind: "comment", view: "code", line: 4, end_line: 7 };
  const preview = { ...range, view: "md", block: 1, end_line: 5 };
  assert.equal(codeComposerLine(doc, range), 6);
  assert.equal(previewComposerBlock(blocks, range), 2);
  assert.equal(codeComposerLine(doc, preview), 4);
  assert.equal(previewComposerBlock(blocks, preview), 1);
  assert.equal(range.line, 4);
});

test("an editor without a usable anchor can go at the top", () => {
  const doc = { lines: Array(7) };
  for (const note of [{ kind: "file" }, { lost: true, line: 4, block: 1 }, { view: "code", line: 0 }]) {
    assert.equal(codeComposerLine(doc, note), null);
    assert.equal(previewComposerBlock(blocks, note), null);
  }
  assert.equal(codeComposerLine({ lines: [] }, { line: 4 }), null);
  assert.equal(previewComposerBlock([], { block: 0 }), null);
});

test("code comment editor reserves room for explicit newlines and wrapping", () => {
  assert.equal(composerRows("", 10), 1);
  assert.equal(composerRows("one\n\ntwo\n", 10), 4);
  assert.equal(composerRows("a long word", 10), 2);
  assert.equal(composerRows("0123456789".repeat(20), 10), 16);
});
