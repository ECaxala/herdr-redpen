//! `redpen json <op>`: the engine as JSON, for the Redpen mod.
//!
//! Every op prints one JSON object on stdout; on failure `{"error": "…"}` and
//! exit 1. Arguments are `--key value` and `--flag`; after `--` everything is
//! positional, so callers put `--` before paths and text. Text (Markdown, notes,
//! feedback) is the one argument after `--`.
//!
//! Ops:
//! - `version` → `{version}`
//! - `config` → `{path, settings, error}`: the person's config.toml as JSON
//! - `draft-get --key K` → `{draft}` (null when none) · `draft-put --key K -- JSON` ·
//!   `draft-drop --key K` → `{ok}`: drafts of reply reviews, dropped after 14 days
//! - `copy -- TEXT` → `{copied: true}`: onto this computer's clipboard
//! - `blocks -- MARKDOWN` → `[{kind, level?, md, start, end, line, end_line, spans, images?}]`
//! - `root --cwd DIR` → `{root, name}`: the repository's top level, else DIR
//! - `tree --root R [--dir REL] [--hidden]` → `{entries: [{name, path, dir, icon}]}`
//! - `find --root R [--hidden] [--limit 50] -- QUERY` → `{files: [{path, icon}]}`
//! - `file --root R --path REL [--source]` → `{path, name, icon, size, kind, …}` (see
//!   [`crate::files::file`])
//! - `review-get --root R` → `{round, archived, last}` · `review-put --root R -- JSON`
//!   (`{round?, last?}`) · `review-new-round --root R` → the new review
//! - `send --terminal T [--force] -- TEXT` → `{sent: true}`, or `{sent: false, why, message}`
//!   with `why` one of `busy`, `blocked`, `gone`, `no_agent`, `too_long` (nothing typed)
//! - `replies --terminal T [--limit 25]` → `{app, discovery: exact|folder|screen, session,
//!   reason, replies: [{id, at, prompt, markdown}]}`, newest first (see [`crate::agents`])

use std::collections::BTreeMap;
use std::process::ExitCode;

use anyhow::{Context, Result, bail};
use serde_json::{Value, json};

/// Flags that take no value.
const FLAGS: &[&str] = &["force", "hidden", "source"];

pub fn main(args: &[String]) -> ExitCode {
    let reply = match Args::parse(args).and_then(|a| run(&a)) {
        Ok(value) => value,
        Err(err) => {
            crate::print_line(&json!({ "error": format!("{err:#}") }).to_string());
            return ExitCode::from(1);
        }
    };
    crate::print_line(&reply.to_string());
    ExitCode::SUCCESS
}

fn run(a: &Args) -> Result<Value> {
    match a.op.as_str() {
        "version" => Ok(json!({ "version": env!("CARGO_PKG_VERSION") })),
        "config" => crate::config::read(),
        "draft-get" => crate::store::draft_get(a.need("key")?),
        "draft-put" => crate::store::draft_put(a.need("key")?, &a.text()?),
        "draft-drop" => crate::store::draft_drop(a.need("key")?),
        "copy" => crate::send::copy(&a.text()?),
        "blocks" => Ok(serde_json::to_value(crate::blocks::blocks(&a.text()?))?),
        "root" => crate::files::root(a.need("cwd")?),
        "tree" => crate::files::tree(
            a.need("root")?,
            a.get("dir").unwrap_or(""),
            a.flag("hidden"),
        ),
        "find" => crate::files::find(
            a.need("root")?,
            &a.text()?,
            a.flag("hidden"),
            a.number("limit", 50)?,
        ),
        "file" => crate::files::file(a.need("root")?, a.need("path")?, a.flag("source")),
        "review-get" => crate::store::review_get(a.need("root")?),
        "review-put" => crate::store::review_put(a.need("root")?, &a.text()?),
        "review-new-round" => crate::store::review_new_round(a.need("root")?),
        "send" => crate::send::send(a.need("terminal")?, &a.text()?, a.flag("force")),
        "replies" => Ok(serde_json::to_value(crate::agents::replies(
            a.need("terminal")?,
            a.number("limit", 25)?,
        )?)?),
        "" => bail!("json: which op?"),
        other => bail!("json: unknown op {other}"),
    }
}

#[derive(Debug, Default)]
pub struct Args {
    pub op: String,
    pairs: BTreeMap<String, Option<String>>,
    pub positional: Vec<String>,
}

impl Args {
    pub fn parse(args: &[String]) -> Result<Self> {
        let mut out = Args {
            op: args.first().cloned().unwrap_or_default(),
            ..Args::default()
        };
        let mut it = args.iter().skip(1);
        while let Some(arg) = it.next() {
            if arg == "--" {
                out.positional.extend(it.by_ref().cloned());
                break;
            }
            match arg.strip_prefix("--") {
                Some(key) if FLAGS.contains(&key) => {
                    out.pairs.insert(key.to_owned(), None);
                }
                Some(key) => {
                    let value = it
                        .next()
                        .with_context(|| format!("--{key} needs a value"))?;
                    out.pairs.insert(key.to_owned(), Some(value.clone()));
                }
                None => out.positional.push(arg.clone()),
            }
        }
        Ok(out)
    }

    pub fn get(&self, key: &str) -> Option<&str> {
        self.pairs.get(key).and_then(|v| v.as_deref())
    }

    pub fn need(&self, key: &str) -> Result<&str> {
        self.get(key)
            .filter(|v| !v.is_empty())
            .with_context(|| format!("{}: --{key} is required", self.op))
    }

    pub fn flag(&self, key: &str) -> bool {
        self.pairs.contains_key(key)
    }

    /// The one positional argument: text after `--`.
    pub fn text(&self) -> Result<String> {
        match self.positional.as_slice() {
            [one] => Ok(one.clone()),
            _ => bail!("{}: give the text as one argument after --", self.op),
        }
    }

    pub fn number(&self, key: &str, default: usize) -> Result<usize> {
        self.get(key).map_or(Ok(default), |v| {
            v.parse()
                .with_context(|| format!("--{key} {v}: not a number"))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Result<Args> {
        Args::parse(&list.iter().map(|s| (*s).to_owned()).collect::<Vec<_>>())
    }

    #[test]
    fn values_flags_and_positionals_are_told_apart() -> Result<()> {
        let a = args(&["send", "--terminal", "t7", "--force", "--", "--not-a-flag"])?;
        assert_eq!(a.op, "send");
        assert_eq!(a.get("terminal"), Some("t7"));
        assert!(a.flag("force"));
        assert_eq!(a.positional, vec!["--not-a-flag"]);
        Ok(())
    }

    #[test]
    fn a_key_without_its_value_is_refused() {
        assert!(args(&["messages", "--terminal"]).is_err());
    }
}
