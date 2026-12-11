//! Claude Code sessions.
//!
//! A running Claude Code writes `<config>/sessions/<pid>.json` naming its
//! `sessionId`; the conversation is `<config>/projects/<folder>/<sessionId>.jsonl`
//! (`<config>` is `CLAUDE_CONFIG_DIR`, else `~/.claude`). Without that file
//! the newest session of the agent's folder is taken: `<folder>` is the path
//! with every character other than a letter, digit or `-` turned into `-`.
//!
//! Each line is an entry with `uuid` and `parentUuid`; rewinding forks the
//! chain, so the active path is walked back from the last entry. One message
//! is spread over several entries, one per content block.

use std::collections::HashMap;

use anyhow::Result;
use serde_json::Value;

use super::{Discovery, Reply, Session, Step, parse_line, replies_of};
use crate::machine::Machine;

/// For other machines: the same rules as [`super::locate`], in `sh`.
const FIND: &str = r#"
d="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
id=$(sed -n 's/.*"sessionId" *: *"\([^"]*\)".*/\1/p' "$d/sessions/$1.json" 2>/dev/null | head -n 1)
if [ -n "$id" ]; then
  for f in "$d"/projects/*/"$id".jsonl; do
    if [ -f "$f" ]; then printf 'exact\n%s\n' "$f"; exit 0; fi
  done
fi
slug=$(printf '%s' "$2" | sed 's/[^A-Za-z0-9-]/-/g')
f=$(ls -t "$d/projects/$slug"/*.jsonl 2>/dev/null | head -n 1)
if [ -n "$f" ]; then printf 'folder\n%s\n' "$f"; fi
exit 0
"#;

/// This computer is searched in Rust ([`super::locate`]); another machine with `FIND`.
pub fn find(on: &Machine, pid: u64, cwd: &str) -> Result<Option<Session>> {
    if on.name.is_none() {
        return Ok(super::locate::claude(crate::apphost::env, pid, cwd));
    }
    let out = on.sh(FIND, &[&pid.to_string(), cwd])?;
    let mut lines = out.lines();
    let discovery = match lines.next() {
        Some("exact") => Discovery::Exact,
        Some("folder") => Discovery::Folder,
        _ => return Ok(None),
    };
    Ok(lines.next().map(|path| Session {
        path: path.to_owned(),
        discovery,
        leaf: None,
    }))
}

pub fn replies(jsonl: &str, _leaf: Option<&str>, limit: usize) -> Vec<Reply> {
    replies_of(&steps(&active_path(jsonl)), limit)
}

/// The entries from the root to the newest one, following `parentUuid`.
fn active_path(jsonl: &str) -> Vec<Value> {
    let entries: Vec<Value> = jsonl.lines().filter_map(parse_line).collect();
    let mut by_id: HashMap<&str, usize> = HashMap::new();
    for (i, e) in entries.iter().enumerate() {
        if let Some(id) = e.get("uuid").and_then(Value::as_str) {
            by_id.insert(id, i);
        }
    }
    let leaf = entries.iter().rposition(|e| {
        e.get("uuid").is_some()
            && !flag(e, "isSidechain")
            && matches!(
                e.get("type").and_then(Value::as_str),
                Some("user" | "assistant" | "system" | "attachment")
            )
    });
    let mut path = Vec::new();
    let mut at = leaf;
    while let Some(i) = at {
        let Some(e) = entries.get(i) else { break };
        path.push(i);
        let parent = e
            .get("parentUuid")
            .and_then(Value::as_str)
            .or_else(|| e.get("logicalParentUuid").and_then(Value::as_str));
        at = parent
            .and_then(|p| by_id.get(p).copied())
            .filter(|p| !path.contains(p));
    }
    path.iter()
        .rev()
        .filter_map(|&i| entries.get(i).cloned())
        .collect()
}

fn steps(path: &[Value]) -> Vec<Step> {
    let mut out = Vec::new();
    for e in path {
        if flag(e, "isSidechain") || flag(e, "isMeta") {
            continue;
        }
        let content = e.pointer("/message/content");
        match e.get("type").and_then(Value::as_str) {
            Some("user") => {
                if let Some(text) = prompt_text(content) {
                    out.push(Step::Prompt { text });
                }
            }
            Some("assistant") => {
                let id = e.get("uuid").and_then(Value::as_str).unwrap_or_default();
                let at = e
                    .get("timestamp")
                    .and_then(Value::as_str)
                    .map(str::to_owned);
                for block in content.and_then(Value::as_array).into_iter().flatten() {
                    match block.get("type").and_then(Value::as_str) {
                        Some("text") => {
                            let text = block
                                .get("text")
                                .and_then(Value::as_str)
                                .unwrap_or_default();
                            if !text.trim().is_empty() {
                                out.push(Step::Text {
                                    id: id.to_owned(),
                                    at: at.clone(),
                                    text: text.to_owned(),
                                });
                            }
                        }
                        Some("tool_use") => out.push(Step::Tool),
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }
    out
}

/// What the person typed, or `None` for tool results and the wrappers
/// Claude Code puts around commands and reminders.
fn prompt_text(content: Option<&Value>) -> Option<String> {
    let text = match content? {
        Value::String(s) => s.clone(),
        Value::Array(blocks) => blocks
            .iter()
            .filter(|b| b.get("type").and_then(Value::as_str) == Some("text"))
            .filter_map(|b| b.get("text").and_then(Value::as_str))
            .collect::<Vec<_>>()
            .join("\n"),
        _ => return None,
    };
    let trimmed = text.trim_start();
    let noise = [
        "<command-",
        "<local-command-",
        "<system-reminder>",
        "<system-notification>",
        "Caveat:",
    ];
    (!trimmed.is_empty() && !noise.iter().any(|n| trimmed.starts_with(n))).then_some(text)
}

fn flag(e: &Value, key: &str) -> bool {
    e.get(key).and_then(Value::as_bool).unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SESSION: &str = include_str!("../../tests/fixtures/claude.jsonl");

    #[test]
    fn replies_follow_the_active_branch_and_skip_commentary() {
        let got = replies(SESSION, None, 25);
        let texts: Vec<_> = got.iter().map(|r| r.markdown.as_str()).collect();
        // Newest first; the rewound reply and the sidechain are gone.
        assert_eq!(
            texts,
            vec!["Second answer.", "First answer, part one.\n\nPart two."]
        );
        assert_eq!(got[0].prompt, "second prompt (after a rewind)");
        assert_eq!(got[1].prompt, "first prompt");
        assert_eq!(got[1].at.as_deref(), Some("2026-12-07T10:00:05.000Z"));
    }
}
