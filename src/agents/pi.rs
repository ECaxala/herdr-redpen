//! Pi sessions.
//!
//! Pi keeps one file per session: `<agent>/sessions/--<folder>--/<time>_<id>.jsonl`
//! (`<agent>` is `PI_CODING_AGENT_DIR`, else `~/.pi/agent`; `<folder>` is the
//! path without its leading `/`, with `/`, `\` and `:` turned into `-`). Its
//! entries form a tree through `id`/`parentId`; the session is at one leaf.
//!
//! Pi doesn't say which file a running process writes. Redpen's Pi extension
//! (`pi/redpen-pi.ts`) records it, with the leaf, in
//! `<state>/redpen/pi/<pid>.json` (`<state>` is `XDG_STATE_HOME`, else
//! `~/.local/state`). Without it the folder's newest session is taken.

use std::collections::HashMap;

use anyhow::Result;
use serde_json::Value;

use super::{Discovery, Reply, Session, Step, parse_line, replies_of};
use crate::machine::Machine;

/// For other machines: the same rules as [`super::locate`], in `sh`.
const FIND: &str = r#"
r="${XDG_STATE_HOME:-$HOME/.local/state}/redpen/pi/$1.json"
if [ -f "$r" ]; then
  t=$(sed -n 's/.*"transcript" *: *"\([^"]*\)".*/\1/p' "$r" | head -n 1)
  l=$(sed -n 's/.*"leaf" *: *"\([^"]*\)".*/\1/p' "$r" | head -n 1)
  if [ -n "$t" ] && [ -f "$t" ]; then printf 'exact\n%s\n%s\n' "$t" "$l"; exit 0; fi
fi
a="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
enc=$(printf '%s' "$2" | sed 's#^[/\\]##; s#[/\\:]#-#g')
f=$(ls -t "$a/sessions/--$enc--"/*.jsonl 2>/dev/null | head -n 1)
if [ -n "$f" ]; then printf 'folder\n%s\n' "$f"; fi
exit 0
"#;

/// This computer is searched in Rust ([`super::locate`]); another machine with `FIND`.
pub fn find(on: &Machine, pid: u64, cwd: &str) -> Result<Option<Session>> {
    if on.name.is_none() {
        return Ok(super::locate::pi(crate::apphost::env, pid, cwd));
    }
    let out = on.sh(FIND, &[&pid.to_string(), cwd])?;
    let mut lines = out.lines();
    let discovery = match lines.next() {
        Some("exact") => Discovery::Exact,
        Some("folder") => Discovery::Folder,
        _ => return Ok(None),
    };
    let Some(path) = lines.next() else {
        return Ok(None);
    };
    let leaf = lines.next().filter(|l| !l.is_empty()).map(str::to_owned);
    Ok(Some(Session {
        path: path.to_owned(),
        discovery,
        leaf,
    }))
}

pub fn replies(jsonl: &str, leaf: Option<&str>, limit: usize) -> Vec<Reply> {
    replies_of(&steps(&active_path(jsonl, leaf)), limit)
}

/// The entries from the root to the leaf (the given one, else the newest).
fn active_path(jsonl: &str, leaf: Option<&str>) -> Vec<Value> {
    let entries: Vec<Value> = jsonl
        .lines()
        .filter_map(parse_line)
        .filter(|e| {
            e.get("id").is_some() && e.get("type").and_then(Value::as_str) != Some("session")
        })
        .collect();
    let mut by_id: HashMap<&str, usize> = HashMap::new();
    for (i, e) in entries.iter().enumerate() {
        if let Some(id) = e.get("id").and_then(Value::as_str) {
            by_id.insert(id, i);
        }
    }
    let start = leaf
        .and_then(|l| by_id.get(l).copied())
        .or_else(|| entries.len().checked_sub(1));
    let mut path = Vec::new();
    let mut at = start;
    while let Some(i) = at {
        let Some(e) = entries.get(i) else { break };
        path.push(i);
        at = e
            .get("parentId")
            .and_then(Value::as_str)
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
        if e.get("type").and_then(Value::as_str) != Some("message") {
            continue;
        }
        let content = e.pointer("/message/content");
        match e.pointer("/message/role").and_then(Value::as_str) {
            Some("user") => {
                let text = match content {
                    Some(Value::String(s)) => s.clone(),
                    Some(Value::Array(blocks)) => blocks
                        .iter()
                        .filter(|b| b.get("type").and_then(Value::as_str) == Some("text"))
                        .filter_map(|b| b.get("text").and_then(Value::as_str))
                        .collect::<Vec<_>>()
                        .join("\n"),
                    _ => String::new(),
                };
                if !text.trim().is_empty() {
                    out.push(Step::Prompt { text });
                }
            }
            Some("assistant") => {
                let id = e.get("id").and_then(Value::as_str).unwrap_or_default();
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
                        Some("toolCall") => out.push(Step::Tool),
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const SESSION: &str = include_str!("../../tests/fixtures/pi.jsonl");

    #[test]
    fn replies_follow_the_newest_branch() {
        let got = replies(SESSION, None, 25);
        let texts: Vec<_> = got.iter().map(|r| r.markdown.as_str()).collect();
        assert_eq!(texts, vec!["Answer on branch B.", "First answer."]);
        assert_eq!(got[0].prompt, "prompt B");
    }

    #[test]
    fn a_recorded_leaf_picks_its_branch() {
        let got = replies(SESSION, Some("a3"), 25);
        assert_eq!(
            got.first().map(|r| r.markdown.as_str()),
            Some("Answer on branch A.")
        );
    }
}
