//! Markdown cut into blocks, so the mod can draw each one on its own and put
//! notes between them: headings, paragraphs, code blocks, quotes, tables,
//! rules, and each top-level list item (its nested lists stay with it).
//!
//! Offsets are UTF-16 code units, as the mod's text views count them:
//! `start`/`end` in the whole document, `spans` (the visible text, for a
//! keyboard cursor) relative to the block's own `md`.

use pulldown_cmark::{CodeBlockKind, Event, Options, Parser, Tag, TagEnd};
use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Block {
    pub kind: &'static str,
    /// Heading level, 1–6.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub level: Option<u8>,
    /// The block's Markdown source.
    pub md: String,
    pub start: usize,
    pub end: usize,
    /// First and last line of the block, from 1.
    pub line: usize,
    pub end_line: usize,
    /// Where the visible text is, relative to `md`: `[start, end)` pairs.
    pub spans: Vec<[usize; 2]>,
    /// Image blocks: what they show.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub images: Vec<Image>,
    /// Fenced code in a known language: its lines as `(text, class)` runs
    /// (classes as in [`crate::highlight::CLASSES`]), so the mod colours it
    /// with the theme.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<Code>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Code {
    pub lang: String,
    pub lines: Vec<crate::highlight::Line>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Image {
    pub src: String,
    pub alt: String,
}

/// Byte offsets → UTF-16 offsets and lines, for one document.
struct Index<'a> {
    text: &'a str,
    utf16: Vec<usize>,
}

impl<'a> Index<'a> {
    fn new(text: &'a str) -> Self {
        let mut utf16 = vec![0; text.len() + 1];
        let mut n = 0;
        let mut last = 0;
        for (i, c) in text.char_indices() {
            for slot in utf16.iter_mut().take(i + 1).skip(last) {
                *slot = n;
            }
            n += c.len_utf16();
            last = i + 1;
        }
        for slot in utf16.iter_mut().skip(last) {
            *slot = n;
        }
        Self { text, utf16 }
    }

    fn u16(&self, byte: usize) -> usize {
        self.utf16.get(byte).copied().unwrap_or(0)
    }

    fn line(&self, byte: usize) -> usize {
        self.text
            .get(..byte)
            .map_or(1, |t| t.matches('\n').count() + 1)
    }
}

pub fn blocks(md: &str) -> Vec<Block> {
    let index = Index::new(md);
    let options =
        Options::ENABLE_TABLES | Options::ENABLE_STRIKETHROUGH | Options::ENABLE_TASKLISTS;
    let mut out: Vec<Block> = Vec::new();
    let mut depth = 0usize;
    let mut in_list = false;
    let mut current: Option<(Block, usize)> = None; // the block, its byte start
    let mut images: Vec<Image> = Vec::new();
    let mut only_images = true;
    let mut alt = String::new();
    let mut in_image = false;
    // The code block being read: its fence's language and its text.
    let mut code: Option<(String, String)> = None;

    for (event, range) in Parser::new_ext(md, options).into_offset_iter() {
        match &event {
            Event::Start(tag) => {
                let opens_block = depth == 0 && !matches!(tag, Tag::List(_))
                    || (depth == 1 && in_list && matches!(tag, Tag::Item));
                if depth == 0 && matches!(tag, Tag::List(_)) {
                    in_list = true;
                } else if opens_block {
                    let (kind, level) = kind_of(tag);
                    current = Some((
                        new_block(md, &index, kind, level, range.clone()),
                        range.start,
                    ));
                    images.clear();
                    only_images = true;
                    if let Tag::CodeBlock(CodeBlockKind::Fenced(info)) = tag {
                        let lang = info.split([' ', ',', '{']).next().unwrap_or_default();
                        code = Some((lang.to_owned(), String::new()));
                    }
                }
                if let Tag::Image { dest_url, .. } = tag {
                    in_image = true;
                    alt.clear();
                    images.push(Image {
                        src: dest_url.to_string(),
                        alt: String::new(),
                    });
                }
                depth += 1;
            }
            Event::End(tag) => {
                depth = depth.saturating_sub(1);
                if matches!(tag, TagEnd::Image) {
                    in_image = false;
                    if let Some(last) = images.last_mut() {
                        last.alt = alt.trim().to_owned();
                    }
                }
                let closes = (depth == 0 && !matches!(tag, TagEnd::List(_)))
                    || (depth == 1 && in_list && matches!(tag, TagEnd::Item));
                if depth == 0 && matches!(tag, TagEnd::List(_)) {
                    in_list = false;
                } else if closes && let Some((mut block, _)) = current.take() {
                    if let Some((lang, text)) = code.take() {
                        block.code = crate::highlight::highlight_lang(&lang, &text)
                            .map(|lines| Code { lang, lines });
                    }
                    if block.kind == "paragraph" && !images.is_empty() && only_images {
                        block.kind = "image";
                        block.images = std::mem::take(&mut images);
                    }
                    out.push(block);
                }
            }
            Event::Text(text) | Event::Code(text) => {
                if let (Some((_, code)), Event::Text(_)) = (code.as_mut(), &event) {
                    code.push_str(text);
                }
                if in_image {
                    alt.push_str(text);
                } else if !text.trim().is_empty() {
                    only_images = false;
                }
                if let Some((block, base)) = current.as_mut() {
                    let base16 = index.u16(*base);
                    block.spans.push([
                        index.u16(range.start) - base16,
                        index.u16(range.end) - base16,
                    ]);
                }
            }
            Event::Rule if depth == 0 => {
                out.push(new_block(md, &index, "rule", None, range.clone()))
            }
            Event::Html(_)
            | Event::InlineHtml(_)
            | Event::FootnoteReference(_)
            | Event::TaskListMarker(_) => {
                only_images = false;
            }
            _ => {}
        }
    }
    out
}

fn kind_of(tag: &Tag) -> (&'static str, Option<u8>) {
    match tag {
        Tag::Heading { level, .. } => ("heading", Some(*level as u8)),
        Tag::CodeBlock(_) => ("code", None),
        Tag::BlockQuote(_) => ("quote", None),
        Tag::Table(_) => ("table", None),
        Tag::Item => ("item", None),
        Tag::HtmlBlock => ("html", None),
        _ => ("paragraph", None),
    }
}

fn new_block(
    md: &str,
    index: &Index,
    kind: &'static str,
    level: Option<u8>,
    range: std::ops::Range<usize>,
) -> Block {
    let source = md.get(range.clone()).unwrap_or_default();
    let trimmed = source.trim_end_matches(['\n', '\r']);
    let end = range.start + trimmed.len();
    Block {
        kind,
        level,
        md: trimmed.to_owned(),
        start: index.u16(range.start),
        end: index.u16(end),
        line: index.line(range.start),
        end_line: index
            .line(end.max(range.start + 1) - 1)
            .max(index.line(range.start)),
        spans: Vec::new(),
        images: Vec::new(),
        code: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DOC: &str = "# Plan\n\nIntro with **bold** text.\n\n- one\n- two\n  - nested\n\n```rust\nfn a() {}\n```\n\n![shot](img/a.png)\n\n---\n\n> quoted\n";

    #[test]
    fn a_document_is_cut_into_top_level_blocks_and_list_items() {
        let got = blocks(DOC);
        let kinds: Vec<_> = got.iter().map(|b| b.kind).collect();
        assert_eq!(
            kinds,
            vec![
                "heading",
                "paragraph",
                "item",
                "item",
                "code",
                "image",
                "rule",
                "quote"
            ]
        );
        assert_eq!(got[0].level, Some(1));
        assert_eq!(got[3].md, "- two\n  - nested");
        assert_eq!((got[2].line, got[3].line, got[3].end_line), (5, 6, 7));
        assert_eq!(
            got[5].images,
            vec![Image {
                src: "img/a.png".into(),
                alt: "shot".into()
            }]
        );
    }

    #[test]
    fn fenced_code_in_a_known_language_comes_highlighted() {
        let got = blocks("```rust\nfn a() {}\nlet b = 1;\n```\n\n```\nplain\n```\n");
        let code = got[0]
            .code
            .as_ref()
            .map(|c| (c.lang.as_str(), c.lines.len()));
        assert_eq!(code, Some(("rust", 2)));
        assert_eq!(got[1].code, None);
    }

    #[test]
    fn offsets_count_utf16_and_spans_point_at_visible_text() {
        let got = blocks("Ä 😀 **bold**\n\nnext");
        let first = &got[0];
        assert_eq!((first.start, first.end), (0, 13));
        // "Ä 😀 " is 5 UTF-16 units; "bold" sits after the two asterisks.
        assert_eq!(first.spans, vec![[0, 5], [7, 11]]);
        assert_eq!(got[1].start, 15);
    }
}
