//! Syntax colours for code: TextMate grammars (syntect, with the extra set
//! two-face bundles, ~200 languages) turn each line into runs of text and a
//! token class. The mod maps classes to the theme's colours, so code follows
//! the person's theme, light or dark.

use std::collections::HashMap;
use std::sync::OnceLock;

use anyhow::Result;
use syntect::parsing::{ParseState, Scope, ScopeStack, SyntaxReference, SyntaxSet};
use syntect::util::LinesWithEndings;

/// Token classes, by index; the mod knows the same list.
pub const CLASSES: [&str; 14] = [
    "plain",
    "keyword",
    "string",
    "comment",
    "function",
    "type",
    "number",
    "constant",
    "operator",
    "punctuation",
    "tag",
    "attr",
    "variable",
    "heading",
];

/// One line: runs of `(text, class index)`.
pub type Line = Vec<(String, u8)>;

fn syntaxes() -> &'static SyntaxSet {
    static SET: OnceLock<SyntaxSet> = OnceLock::new();
    SET.get_or_init(two_face::syntax::extra_newlines)
}

/// The grammar for a file: by its name (`Dockerfile`), its extension, its first line.
pub fn syntax_for(name: &str, text: &str) -> &'static SyntaxReference {
    let set = syntaxes();
    let ext = name.rsplit_once('.').map(|(_, e)| e);
    set.find_syntax_by_extension(name)
        .or_else(|| ext.and_then(|e| set.find_syntax_by_extension(e)))
        .or_else(|| ext.and_then(|e| set.find_syntax_by_extension(&e.to_ascii_lowercase())))
        .or_else(|| set.find_syntax_by_first_line(text.lines().next().unwrap_or_default()))
        .unwrap_or_else(|| set.find_syntax_plain_text())
}

/// The grammar for a fenced code block's language (`rust`, `ts`, `sh`); `None`
/// when it names none Redpen knows.
pub fn syntax_for_lang(lang: &str) -> Option<&'static SyntaxReference> {
    let set = syntaxes();
    let lang = lang.trim();
    if lang.is_empty() {
        return None;
    }
    set.find_syntax_by_token(lang)
        .or_else(|| set.find_syntax_by_token(&lang.to_ascii_lowercase()))
        .filter(|s| s.name != "Plain Text")
}

pub fn highlight(name: &str, text: &str) -> Result<(String, Vec<Line>)> {
    let syntax = syntax_for(name, text);
    Ok((syntax.name.clone(), highlight_with(syntax, text)?))
}

/// Code in a known language, line by line; no trailing empty line.
pub fn highlight_lang(lang: &str, text: &str) -> Option<Vec<Line>> {
    let syntax = syntax_for_lang(lang)?;
    let mut lines = highlight_with(syntax, text).ok()?;
    if lines.last().is_some_and(Vec::is_empty) {
        lines.pop();
    }
    Some(lines)
}

fn highlight_with(syntax: &SyntaxReference, text: &str) -> Result<Vec<Line>> {
    let set = syntaxes();
    let mut state = ParseState::new(syntax);
    let mut stack = ScopeStack::new();
    let mut classes: HashMap<Scope, Option<u8>> = HashMap::new();
    let mut out = Vec::new();
    for line in LinesWithEndings::from(text) {
        let ops = state.parse_line(line, set)?;
        let body = line.trim_end_matches(['\n', '\r']);
        let mut runs: Line = Vec::new();
        let mut last = 0;
        for (at, op) in ops {
            let at = at.min(body.len());
            if at > last {
                push(&mut runs, &body[last..at], class_of(&stack, &mut classes));
                last = at;
            }
            stack.apply(&op)?;
        }
        if body.len() > last {
            push(&mut runs, &body[last..], class_of(&stack, &mut classes));
        }
        out.push(runs);
    }
    if text.ends_with('\n') || text.is_empty() {
        out.push(Vec::new());
    }
    Ok(out)
}

fn push(runs: &mut Line, text: &str, class: u8) {
    if text.is_empty() {
        return;
    }
    match runs.last_mut() {
        Some((t, c)) if *c == class => t.push_str(text),
        _ => runs.push((text.to_owned(), class)),
    }
}

/// The class of the innermost scope that has one; punctuation inside a
/// string, comment or tag takes the enclosing class (the quotes are string).
fn class_of(stack: &ScopeStack, cache: &mut HashMap<Scope, Option<u8>>) -> u8 {
    const PUNCTUATION: u8 = 9;
    let mut found = None;
    for scope in stack.as_slice().iter().rev() {
        let Some(c) = *cache
            .entry(*scope)
            .or_insert_with(|| classify(&scope.build_string()))
        else {
            continue;
        };
        match found {
            None if c != PUNCTUATION => return c,
            None => found = Some(c),
            Some(_)
                if matches!(
                    CLASSES.get(c as usize),
                    Some(&("string" | "comment" | "tag"))
                ) =>
            {
                return c;
            }
            Some(_) => {}
        }
    }
    found.unwrap_or(0)
}

fn classify(scope: &str) -> Option<u8> {
    let starts = |p: &str| scope == p || scope.starts_with(&format!("{p}."));
    let class = if starts("comment") {
        "comment"
    } else if starts("string") || starts("constant.character") || starts("markup.raw") {
        "string"
    } else if starts("constant.numeric") {
        "number"
    } else if starts("constant") || starts("support.constant") {
        "constant"
    } else if starts("keyword.operator") {
        "operator"
    } else if starts("keyword")
        || starts("storage.modifier")
        || starts("storage.type.function")
        || starts("variable.language")
    {
        "keyword"
    } else if starts("storage.type")
        || starts("entity.name.type")
        || starts("entity.name.class")
        || starts("entity.name.struct")
        || starts("entity.name.enum")
        || starts("entity.name.trait")
        || starts("support.type")
        || starts("support.class")
        || starts("entity.other.inherited-class")
    {
        "type"
    } else if starts("entity.name.function")
        || starts("support.function")
        || starts("variable.function")
        || starts("meta.function-call.identifier")
    {
        "function"
    } else if starts("entity.name.tag") {
        "tag"
    } else if starts("entity.other.attribute-name")
        || starts("support.type.property-name")
        || starts("meta.object-literal.key")
    {
        "attr"
    } else if starts("variable.parameter") || starts("variable.other.member") {
        "variable"
    } else if starts("markup.heading") || starts("entity.name.section") {
        "heading"
    } else if starts("punctuation") {
        "punctuation"
    } else {
        return None;
    };
    CLASSES
        .iter()
        .position(|c| *c == class)
        .and_then(|i| u8::try_from(i).ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rust_gets_keywords_strings_and_comments() -> Result<()> {
        let (lang, lines) = highlight("main.rs", "fn main() {\n    let s = \"hi\"; // greet\n}\n")?;
        assert_eq!(lang, "Rust");
        let class = |line: usize, text: &str| {
            lines[line]
                .iter()
                .find(|(t, _)| t.contains(text))
                .map(|(_, c)| CLASSES[*c as usize])
        };
        assert_eq!(class(0, "fn"), Some("keyword"));
        assert_eq!(class(0, "main"), Some("function"));
        assert_eq!(class(1, "hi"), Some("string"));
        assert_eq!(class(1, "// greet"), Some("comment"));
        assert_eq!(lines.len(), 4);
        Ok(())
    }

    #[test]
    fn fence_languages_are_found_by_name_or_extension() {
        assert!(highlight_lang("rust", "fn a() {}\n").is_some());
        assert!(highlight_lang("ts", "let a = 1;").is_some());
        assert!(highlight_lang("Python", "x = 1").is_some());
        assert!(highlight_lang("", "x").is_none());
        assert!(highlight_lang("nosuchlang", "x").is_none());
        assert_eq!(
            highlight_lang("rust", "fn a() {}\n").map(|l| l.len()),
            Some(1)
        );
    }

    #[test]
    fn languages_are_found_by_name_extension_and_shebang() {
        assert_eq!(syntax_for("Dockerfile", "").name, "Dockerfile");
        assert_eq!(syntax_for("app.tsx", "").name, "TypeScriptReact");
        assert_eq!(
            syntax_for("run", "#!/bin/bash\necho").name,
            "Bourne Again Shell (bash)"
        );
        assert_eq!(syntax_for("x.unknownext", "plain").name, "Plain Text");
    }
}
