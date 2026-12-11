//! Files mode: the review's folder (a repository's top level), its tree one
//! folder at a time, finding files by name, and reading one file for the
//! mod: Markdown as blocks, code as coloured lines, images as a picture.
//! Paths given to and returned by these ops are relative to the root.

use std::path::{Component, Path, PathBuf};

use anyhow::{Context, Result, bail};
use ignore::WalkBuilder;
use serde_json::{Value, json};

use crate::{blocks, highlight, icons, images, machine::Machine};

/// Folders never listed or searched, ignored by git or not.
const SKIP: &[&str] = &[
    ".git",
    ".hg",
    ".svn",
    ".jj",
    "node_modules",
    ".DS_Store",
    "__pycache__",
    ".venv",
    ".direnv",
    ".cache",
];
/// Code larger than this isn't coloured, only shown.
const MAX_CODE: usize = 2 * 1024 * 1024;
/// Markdown larger than this opens as source.
const MAX_RENDERED: usize = 300 * 1024;
/// Files larger than this aren't opened.
const MAX_FILE: u64 = 8 * 1024 * 1024;
/// How many files `find` looks at.
const MAX_FIND: usize = 60_000;

const IMAGES: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "ico"];
const MARKDOWN: &[&str] = &["md", "markdown", "mdx", "mdc"];

/// The repository's top level of `dir`, else `dir` itself.
pub fn root(dir: &str) -> Result<Value> {
    let out = Machine::default().run(
        "git",
        &["-C", dir, "rev-parse", "--show-toplevel"],
        None,
        None,
    )?;
    let top = String::from_utf8_lossy(&out.stdout).trim().to_owned();
    let root = if out.status.success() && !top.is_empty() {
        top
    } else {
        dir.to_owned()
    };
    let name = Path::new(&root)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| root.clone());
    Ok(json!({ "root": root, "name": name }))
}

/// `path` relative to `root` (itself when outside), with `/` between folders on
/// every system: the mod and [`score`] split paths at `/`.
pub fn rel_slash(path: &Path, root: &Path) -> String {
    let rel = path.strip_prefix(root).unwrap_or(path).to_string_lossy();
    to_slash(&rel, cfg!(windows))
}

/// Windows' `\` as `/`; elsewhere `\` is part of a name and stays.
pub fn to_slash(path: &str, windows: bool) -> String {
    if windows {
        path.replace('\\', "/")
    } else {
        path.to_owned()
    }
}

/// `rel` inside `root`, refusing `..` and absolute paths (`/x`, `C:\x`, `\\server\x`).
fn inside(root: &str, rel: &str) -> Result<PathBuf> {
    let rel = Path::new(rel);
    if rel
        .components()
        .any(|c| !matches!(c, Component::Normal(_) | Component::CurDir))
    {
        bail!("{} is outside the review's folder", rel.display());
    }
    Ok(Path::new(root).join(rel))
}

fn walker(dir: &Path, hidden: bool) -> WalkBuilder {
    let mut w = WalkBuilder::new(dir);
    w.hidden(!hidden)
        .git_ignore(true)
        .git_global(true)
        .git_exclude(true)
        .parents(true)
        .require_git(false);
    w.filter_entry(|e| !SKIP.contains(&e.file_name().to_string_lossy().as_ref()));
    w
}

/// One folder's entries: folders first, then files, by name.
pub fn tree(root: &str, rel: &str, hidden: bool) -> Result<Value> {
    let dir = inside(root, rel)?;
    let mut entries = Vec::new();
    for entry in walker(&dir, hidden).max_depth(Some(1)).build().flatten() {
        if entry.depth() == 0 {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        let is_dir = entry.file_type().is_some_and(|t| t.is_dir());
        let path = rel_slash(entry.path(), Path::new(root));
        let icon = if is_dir {
            icons::for_folder(&name)
        } else {
            icons::for_file(&name)
        };
        entries.push((
            is_dir,
            name.to_lowercase(),
            json!({ "name": name, "path": path, "dir": is_dir, "icon": icon }),
        ));
    }
    entries.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    Ok(json!({ "entries": entries.into_iter().map(|e| e.2).collect::<Vec<_>>() }))
}

/// Files whose path matches `query` (its letters in order), best first.
pub fn find(root: &str, query: &str, hidden: bool, limit: usize) -> Result<Value> {
    let q: Vec<char> = query
        .to_lowercase()
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect();
    let mut hits: Vec<(i64, String)> = Vec::new();
    for entry in walker(Path::new(root), hidden)
        .build()
        .flatten()
        .take(MAX_FIND)
    {
        if !entry.file_type().is_some_and(|t| t.is_file()) {
            continue;
        }
        let rel = rel_slash(entry.path(), Path::new(root));
        if let Some(score) = score(&q, &rel) {
            hits.push((score, rel));
        }
    }
    hits.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| a.1.len().cmp(&b.1.len()))
            .then_with(|| a.1.cmp(&b.1))
    });
    let files: Vec<Value> = hits
        .into_iter()
        .take(limit)
        .map(|(_, path)| {
            let name = path.rsplit('/').next().unwrap_or(&path).to_owned();
            json!({ "path": path, "icon": icons::for_file(&name) })
        })
        .collect();
    Ok(json!({ "files": files }))
}

/// Higher is better; `None` when the letters aren't all there in order.
/// Letters in the file name, at word starts and next to each other count more.
fn score(q: &[char], path: &str) -> Option<i64> {
    if q.is_empty() {
        return Some(0);
    }
    let lower: Vec<char> = path.to_lowercase().chars().collect();
    let name_start = lower.iter().rposition(|c| *c == '/').map_or(0, |i| i + 1);
    let mut score = 0i64;
    let mut qi = 0;
    let mut prev: Option<usize> = None;
    for (i, c) in lower.iter().enumerate() {
        if qi < q.len() && *c == q[qi] {
            score += 1;
            if i >= name_start {
                score += 3;
            }
            if prev.is_some_and(|p| p + 1 == i) {
                score += 5;
            }
            if i == 0 || matches!(lower.get(i - 1), Some('/' | '-' | '_' | '.' | ' ')) {
                score += 4;
            }
            prev = Some(i);
            qi += 1;
        }
    }
    (qi == q.len()).then_some(score - i64::try_from(lower.len()).unwrap_or(0) / 8)
}

/// One file for the mod: `{path, name, icon, kind, …}` where kind is
/// `markdown` (with `blocks` and `images`), `code` (with `lang` and `lines`),
/// `image` (with `image`, a path in the app home) or `binary`/`too_large`.
/// `source` opens Markdown as code.
pub fn file(root: &str, rel: &str, source: bool) -> Result<Value> {
    let path = inside(root, rel)?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let ext = name
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    let meta = std::fs::metadata(&path).with_context(|| format!("reading {rel}"))?;
    let base =
        json!({ "path": rel, "name": name, "icon": icons::for_file(&name), "size": meta.len() });
    let with = |extra: Value| {
        let mut v = base.clone();
        if let (Some(o), Value::Object(e)) = (v.as_object_mut(), extra) {
            o.extend(e);
        }
        v
    };
    if IMAGES.contains(&ext.as_str()) {
        let image = images::cache_file(&path)?;
        return Ok(with(json!({ "kind": "image", "image": image })));
    }
    if meta.len() > MAX_FILE {
        return Ok(with(json!({ "kind": "too_large" })));
    }
    let bytes = std::fs::read(&path).with_context(|| format!("reading {rel}"))?;
    if bytes.iter().take(8000).any(|b| *b == 0) {
        return Ok(with(json!({ "kind": "binary" })));
    }
    let text = String::from_utf8_lossy(&bytes).into_owned();
    let can_preview = MARKDOWN.contains(&ext.as_str()) && text.len() <= MAX_RENDERED;
    if can_preview && !source {
        let blocks = blocks::blocks(&text);
        let dir = path.parent().unwrap_or(Path::new(root));
        let pictures: serde_json::Map<String, Value> = blocks
            .iter()
            .flat_map(|b| b.images.iter())
            .filter_map(|i| {
                images::cache_src(&i.src, dir).map(|p| (i.src.clone(), Value::String(p)))
            })
            .collect();
        return Ok(with(
            json!({ "kind": "markdown", "blocks": blocks, "images": pictures, "text": text }),
        ));
    }
    let (lang, lines) = if text.len() <= MAX_CODE {
        highlight::highlight(&name, &text)?
    } else {
        (
            "Plain Text".to_owned(),
            text.lines().map(|l| vec![(l.to_owned(), 0u8)]).collect(),
        )
    };
    Ok(with(
        json!({ "kind": "code", "lang": lang, "lines": lines, "classes": highlight::CLASSES, "text": text, "can_preview": can_preview }),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letters_in_the_file_name_score_higher() {
        let q: Vec<char> = "plan".chars().collect();
        let name = score(&q, "docs/plan.md").unwrap_or(0);
        let spread = score(&q, "packages/lib/a/n.md").unwrap_or(0);
        assert!(name > spread, "{name} > {spread}");
        assert_eq!(score(&q, "docs/readme.md"), None);
    }

    #[test]
    fn only_renderable_markdown_offers_a_preview_in_source() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().to_string_lossy();
        let root = path.as_ref();
        std::fs::write(dir.path().join("notes.mdc"), "# Notes")?;
        std::fs::write(dir.path().join("large.md"), "x".repeat(MAX_RENDERED + 1))?;
        std::fs::write(dir.path().join("notes.txt"), "# Notes")?;

        assert_eq!(file(root, "notes.mdc", false)?["kind"], "markdown");
        let source = file(root, "notes.mdc", true)?;
        assert_eq!(source["kind"], "code");
        assert_eq!(source["can_preview"], true);
        assert_eq!(file(root, "large.md", false)?["can_preview"], false);
        assert_eq!(file(root, "notes.txt", true)?["can_preview"], false);
        Ok(())
    }

    #[test]
    fn paths_may_not_leave_the_root() {
        assert!(inside("/r", "../etc/passwd").is_err());
        assert!(inside("/r", "/etc/passwd").is_err());
        assert!(inside("/r", "docs/a.md").is_ok());
    }

    #[test]
    fn paths_reach_the_mod_with_slashes() {
        assert_eq!(to_slash(r"docs\a.md", true), "docs/a.md");
        assert_eq!(to_slash(r"odd\name.md", false), r"odd\name.md");
        let root = Path::new("r");
        assert_eq!(
            rel_slash(&root.join("docs").join("a.md"), root),
            "docs/a.md"
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_drive_and_share_paths_may_not_leave_the_root() {
        assert!(inside(r"C:\r", r"C:\Windows\win.ini").is_err());
        assert!(inside(r"C:\r", r"\\server\share\x").is_err());
        assert!(inside(r"C:\r", r"\Windows").is_err());
        assert!(inside(r"C:\r", "D:x").is_err());
        assert!(inside(r"C:\r", "docs/a.md").is_ok());
    }

    #[test]
    fn found_and_listed_paths_use_slashes() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let root = dir.path().to_string_lossy().into_owned();
        std::fs::create_dir_all(dir.path().join("docs").join("plans"))?;
        std::fs::write(dir.path().join("docs").join("plans").join("x.md"), "# x")?;
        let found = find(&root, "x.md", false, 5)?;
        assert_eq!(found["files"][0]["path"], "docs/plans/x.md");
        let listed = tree(&root, "docs/plans", false)?;
        assert_eq!(listed["entries"][0]["path"], "docs/plans/x.md");
        Ok(())
    }

    #[test]
    fn a_folder_lists_folders_first_and_skips_ignored_files() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let root = dir.path().to_string_lossy().into_owned();
        std::fs::create_dir_all(dir.path().join("src"))?;
        std::fs::create_dir_all(dir.path().join("node_modules/x"))?;
        std::fs::write(dir.path().join("b.md"), "# b")?;
        std::fs::write(dir.path().join("a.log"), "")?;
        std::fs::write(dir.path().join(".gitignore"), "*.log\n")?;
        let got = tree(&root, "", false)?;
        let names: Vec<_> = got["entries"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|e| e["name"].as_str())
            .collect();
        assert_eq!(names, vec!["src", "b.md"]);
        Ok(())
    }
}
