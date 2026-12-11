//! An agent's replies: which session it is in, and what it answered.
//!
//! `hc get` names the agent (`status.app`), its process (`foreground.pid`)
//! and its folder. Claude Code and Pi are read from their own session files
//! ([`claude`], [`pi`]); for any other agent, or when no session can be
//! found, the terminal's recent text stands in as one reply.
//!
//! A reply is what the agent wrote at the end of one turn: the text after its
//! last tool call, up to the next prompt. Commentary between tool calls is
//! left out on purpose.

pub mod claude;
mod locate;
pub mod pi;

use anyhow::{Context, Result, bail};
use serde::Serialize;
use serde_json::Value;

use crate::machine::{self, Machine};

/// How much of a session file is read (its end): enough for many turns.
const TAIL_BYTES: usize = 16 * 1024 * 1024;
/// Lines of terminal history read when there is no session.
const SCREEN_LINES: &str = "300";

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Reply {
    /// Stable within its session: the id of the reply's first entry.
    pub id: String,
    /// ISO 8601, as the session wrote it.
    pub at: Option<String>,
    /// The prompt the reply answers (first 300 characters).
    pub prompt: String,
    pub markdown: String,
    /// The markdown cut into blocks (filled when replies are handed out).
    pub blocks: Vec<crate::blocks::Block>,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Discovery {
    /// The session is known for this process.
    Exact,
    /// The newest session in the agent's folder: a guess when several share it.
    Folder,
    /// No session: the terminal's text.
    Screen,
}

#[derive(Debug, Serialize)]
pub struct Found {
    /// `claude-code`, `pi`, or what the agent reported.
    pub app: Option<String>,
    pub discovery: Discovery,
    pub session: Option<String>,
    /// Why the terminal's text is shown instead of a session.
    pub reason: Option<String>,
    /// Newest first.
    pub replies: Vec<Reply>,
}

/// A session file, and how it was found.
pub struct Session {
    pub path: String,
    pub discovery: Discovery,
    /// Pi: the entry the session is at now, when the Redpen extension said so.
    pub leaf: Option<String>,
}

/// The newest `limit` replies of the agent in terminal `address`.
pub fn replies(address: &str, limit: usize) -> Result<Found> {
    let mut found = find_replies(address, limit)?;
    for reply in &mut found.replies {
        reply.blocks = crate::blocks::blocks(&reply.markdown);
    }
    Ok(found)
}

fn find_replies(address: &str, limit: usize) -> Result<Found> {
    let out = machine::hc(&["get", address, "--json"])?;
    if !out.status.success() {
        bail!("hc get {address}: {}", machine::first_line(&out.stderr));
    }
    let term: Value = serde_json::from_slice(&out.stdout).context("hc get: not JSON")?;
    let app = term
        .pointer("/status/app")
        .and_then(Value::as_str)
        .map(str::to_owned);
    let pid = term.pointer("/foreground/pid").and_then(Value::as_u64);
    let cwd = term
        .pointer("/foreground/cwd")
        .or_else(|| term.get("cwd"))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned();
    let on = Machine::of_address(address);

    let from_session = match (app.as_deref(), pid) {
        (Some("claude-code"), Some(pid)) => Some(read_session(
            &on,
            claude::find(&on, pid, &cwd),
            |text, leaf| claude::replies(text, leaf, limit),
        )),
        (Some("pi"), Some(pid)) => {
            Some(read_session(&on, pi::find(&on, pid, &cwd), |text, leaf| {
                pi::replies(text, leaf, limit)
            }))
        }
        _ => None,
    };
    let reason = match from_session {
        Some(Ok((session, replies))) if !replies.is_empty() => {
            return Ok(Found {
                app,
                discovery: session.discovery,
                session: Some(session.path),
                reason: None,
                replies,
            });
        }
        Some(Ok((session, _))) => format!("{} has no reply yet", session.path),
        Some(Err(err)) => format!("{err:#}"),
        None => format!(
            "Redpen can't read {}'s sessions",
            app.as_deref().unwrap_or("this program")
        ),
    };
    let replies = vec![screen(address)?];
    Ok(Found {
        app,
        discovery: Discovery::Screen,
        session: None,
        reason: Some(reason),
        replies,
    })
}

fn read_session(
    on: &Machine,
    found: Result<Option<Session>>,
    parse: impl Fn(&str, Option<&str>) -> Vec<Reply>,
) -> Result<(Session, Vec<Reply>)> {
    let session = found?.context("no session found")?;
    let bytes = on.read_tail(&session.path, TAIL_BYTES)?;
    let text = String::from_utf8_lossy(&bytes);
    let replies = parse(&text, session.leaf.as_deref());
    Ok((session, replies))
}

/// The terminal's recent text as one reply, in a code block.
fn screen(address: &str) -> Result<Reply> {
    let out = machine::hc(&["read", address, "--lines", SCREEN_LINES])?;
    if !out.status.success() {
        bail!("hc read {address}: {}", machine::first_line(&out.stderr));
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let text = text.trim_end();
    if text.is_empty() {
        bail!("{address} shows no text");
    }
    let fence = "`".repeat(longest_backtick_run(text).max(2) + 1);
    Ok(Reply {
        id: "screen".into(),
        at: None,
        prompt: String::new(),
        markdown: format!("{fence}text\n{text}\n{fence}"),
        blocks: Vec::new(),
    })
}

fn longest_backtick_run(text: &str) -> usize {
    text.split(|c| c != '`').map(str::len).max().unwrap_or(0)
}

/// One step of a conversation's active path, in order: what both session
/// formats come down to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Step {
    /// The person's prompt: starts a turn.
    Prompt { text: String },
    /// Text the agent wrote. Consecutive texts of one message share `id`.
    Text {
        id: String,
        at: Option<String>,
        text: String,
    },
    /// The agent called a tool: text before it was commentary.
    Tool,
}

/// The newest `limit` replies, newest first: per turn, the texts after its last tool call.
pub fn replies_of(steps: &[Step], limit: usize) -> Vec<Reply> {
    let mut out = Vec::new();
    let mut prompt = String::new();
    let mut texts: Vec<(&str, &Option<String>, &str)> = Vec::new();
    let flush =
        |prompt: &str, texts: &mut Vec<(&str, &Option<String>, &str)>, out: &mut Vec<Reply>| {
            if let Some(&(id, at, _)) = texts.first() {
                let markdown = texts
                    .iter()
                    .map(|t| t.2.trim())
                    .filter(|t| !t.is_empty())
                    .collect::<Vec<_>>()
                    .join("\n\n");
                if !markdown.is_empty() {
                    out.push(Reply {
                        id: id.to_owned(),
                        at: at.clone(),
                        prompt: short(prompt),
                        markdown,
                        blocks: Vec::new(),
                    });
                }
            }
            texts.clear();
        };
    for step in steps {
        match step {
            Step::Prompt { text } => {
                flush(&prompt, &mut texts, &mut out);
                prompt.clone_from(text);
            }
            Step::Text { id, at, text } => texts.push((id, at, text)),
            Step::Tool => texts.clear(),
        }
    }
    flush(&prompt, &mut texts, &mut out);
    out.reverse();
    out.truncate(limit);
    out
}

/// A prompt's text, shortened for the list.
pub fn short(text: &str) -> String {
    let flat = text.split_whitespace().collect::<Vec<_>>().join(" ");
    match flat.char_indices().nth(300) {
        Some((cut, _)) => format!("{}…", &flat[..cut]),
        None => flat,
    }
}

/// One line of a JSONL file, `None` for a cut or broken one.
pub fn parse_line(line: &str) -> Option<Value> {
    let line = line.trim();
    if line.is_empty() {
        return None;
    }
    serde_json::from_str(line).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(id: &str, t: &str) -> Step {
        Step::Text {
            id: id.into(),
            at: None,
            text: t.into(),
        }
    }

    #[test]
    fn a_reply_is_the_text_after_the_last_tool_call_of_its_turn() {
        let steps = vec![
            Step::Prompt {
                text: "first".into(),
            },
            text("a", "Let me look."),
            Step::Tool,
            text("b", "Done."),
            text("b", "More."),
            Step::Prompt {
                text: "second".into(),
            },
            text("c", "Sure."),
            Step::Prompt {
                text: "third, interrupted".into(),
            },
            Step::Tool,
        ];
        let got = replies_of(&steps, 10);
        assert_eq!(got.len(), 2);
        assert_eq!(
            (
                got[0].id.as_str(),
                got[0].prompt.as_str(),
                got[0].markdown.as_str()
            ),
            ("c", "second", "Sure.")
        );
        assert_eq!(
            (got[1].id.as_str(), got[1].markdown.as_str()),
            ("b", "Done.\n\nMore.")
        );
        assert_eq!(replies_of(&steps, 1).len(), 1);
    }

    #[test]
    fn the_fence_is_longer_than_any_backtick_run_inside() {
        assert_eq!(longest_backtick_run("a ``` b `` c"), 3);
    }

    #[test]
    fn a_long_prompt_is_cut_on_a_character() {
        let long = "ä".repeat(400);
        assert_eq!(short(&long).chars().count(), 301);
        assert_eq!(short("a\n  b"), "a b");
    }
}
