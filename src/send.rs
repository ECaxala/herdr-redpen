//! Typing the feedback into an agent: `hc send`, after checking the agent can
//! take it. `hc send` pastes the text and presses Enter, so the agent must
//! still be the terminal's program and must have said what it is doing: Enter
//! at a dialog would answer the dialog.

use anyhow::{Context, Result, bail};
use serde_json::{Value, json};

use crate::machine;

/// One argument to `hc send`: the OS caps its size (128 KiB on Linux).
const MAX_BYTES: usize = 100 * 1024;
/// Windows caps a whole command line at 32 767 UTF-16 units; leave room for the rest.
const MAX_UTF16_WINDOWS: usize = 30_000;

/// Why `text` can't be one argument to `hc send`, if it can't.
fn too_long(text: &str, windows: bool) -> Option<String> {
    if windows {
        let units = text.encode_utf16().count();
        (units > MAX_UTF16_WINDOWS).then(|| {
            format!(
                "The feedback is {units} characters; it can be sent up to {MAX_UTF16_WINDOWS}. Copy it instead."
            )
        })
    } else {
        (text.len() > MAX_BYTES).then(|| {
            format!(
                "The feedback is {} KB; it can be sent up to 100 KB. Copy it instead.",
                text.len() / 1024
            )
        })
    }
}

pub fn send(address: &str, text: &str, force: bool) -> Result<Value> {
    if let Some(why) = too_long(text, cfg!(windows)) {
        return Ok(refused("too_long", &why));
    }
    let out = machine::hc(&["get", address, "--json"])?;
    if !out.status.success() {
        return Ok(refused("gone", &format!("{address} is gone.")));
    }
    let term: Value = serde_json::from_slice(&out.stdout).context("hc get: not JSON")?;
    if term.get("state").and_then(Value::as_str) != Some("live") {
        return Ok(refused("gone", &format!("{address} has finished.")));
    }
    match term.pointer("/status/state").and_then(Value::as_str) {
        None => {
            return Ok(refused(
                "no_agent",
                &format!("No agent reports its state in {address}."),
            ));
        }
        Some("blocked") if !force => {
            return Ok(refused("blocked", "The agent is waiting at a question."));
        }
        Some("working") if !force => return Ok(refused("busy", "The agent is working.")),
        _ => {}
    }
    let mut args = vec!["send"];
    if force {
        args.push("--force");
    }
    args.extend(["--", address, text]);
    let out = machine::hc(&args)?;
    if !out.status.success() {
        let why = machine::first_line(&out.stderr);
        bail!(
            "hc send {address}: {}",
            if why.is_empty() {
                machine::first_line(&out.stdout)
            } else {
                why
            }
        );
    }
    Ok(json!({ "sent": true }))
}

fn refused(why: &str, message: &str) -> Value {
    json!({ "sent": false, "why": why, "message": message })
}

/// Puts `text` on this computer's clipboard: the first of pbcopy, wl-copy,
/// xclip and xsel that is there. The mod copies through Herdr; this is only its
/// fallback, and there is none on Windows.
pub fn copy(text: &str) -> Result<Value> {
    if cfg!(windows) {
        bail!("Redpen copies through Herdr on Windows; this Herdr can't write the clipboard");
    }
    let tools: [(&str, &[&str]); 4] = [
        ("pbcopy", &[]),
        ("wl-copy", &[]),
        ("xclip", &["-selection", "clipboard"]),
        ("xsel", &["-ib"]),
    ];
    for (program, args) in tools {
        let Ok(out) =
            crate::machine::Machine::default().run(program, args, None, Some(text.as_bytes()))
        else {
            continue;
        };
        if out.status.success() {
            return Ok(json!({ "copied": true }));
        }
    }
    bail!("no clipboard tool found (pbcopy, wl-copy, xclip, xsel)")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_counts_utf16_units_and_others_bytes() {
        let short = "a".repeat(MAX_UTF16_WINDOWS);
        assert!(too_long(&short, true).is_none());
        assert!(too_long(&(short.clone() + "a"), true).is_some());
        // An emoji is two UTF-16 units.
        let emoji = "😀".repeat(MAX_UTF16_WINDOWS / 2 + 1);
        assert!(too_long(&emoji, true).is_some());
        assert!(too_long(&emoji, false).is_none(), "{} bytes", emoji.len());
        assert!(too_long(&"a".repeat(MAX_BYTES + 1), false).is_some());
    }
}
