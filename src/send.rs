//! Typing the feedback into an agent: `hc send`, after checking the agent can
//! take it. `hc send` pastes the text and presses Enter, so the agent must
//! still be the terminal's program and must have said what it is doing: Enter
//! at a dialog would answer the dialog.

use anyhow::{Context, Result, bail};
use serde_json::{Value, json};

use crate::machine;

/// One argument to `hc send`: the OS caps its size (128 KiB on Linux).
const MAX_BYTES: usize = 100 * 1024;

pub fn send(address: &str, text: &str, force: bool) -> Result<Value> {
    if text.len() > MAX_BYTES {
        return Ok(refused(
            "too_long",
            &format!(
                "The feedback is {} KB; it can be sent up to 100 KB. Copy it instead.",
                text.len() / 1024
            ),
        ));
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
/// xclip and xsel that is there.
pub fn copy(text: &str) -> Result<Value> {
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
