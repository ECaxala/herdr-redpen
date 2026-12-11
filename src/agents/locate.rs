//! Finds an agent's session file on this computer, in Rust: no `sh`, `sed` or
//! `ls`, so it works on Windows too. Remote machines keep the `sh` scripts in
//! [`super::claude`] and [`super::pi`]; both follow the same rules.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde_json::Value;

use super::{Discovery, Session};
use crate::apphost::user_home_in;

/// Claude Code cuts project folder names to this many characters and adds `-<hash>`.
const CLAUDE_SLUG_MAX: usize = 200;

/// Claude Code: `<config>/sessions/<pid>.json` names the session, found in any
/// `<config>/projects/*/`; else the newest session of the agent's folder.
pub fn claude(var: impl Fn(&str) -> Option<OsString>, pid: u64, cwd: &str) -> Option<Session> {
    let dir = var("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .or_else(|| user_home_in(&var).map(|h| h.join(".claude")))?;
    let projects = dir.join("projects");
    let id = read_json(&dir.join("sessions").join(format!("{pid}.json")))
        .and_then(|v| v.get("sessionId")?.as_str().map(str::to_owned))
        .filter(|id| !id.is_empty() && !id.contains(['/', '\\']));
    if let Some(id) = id {
        let name = format!("{id}.jsonl");
        let hit = sorted_dirs(&projects)
            .into_iter()
            .map(|d| d.join(&name))
            .find(|f| f.is_file());
        if let Some(path) = hit {
            return Some(session(&path, Discovery::Exact, None));
        }
    }
    let slug = claude_slug(cwd);
    let folders: Vec<PathBuf> = if slug.chars().count() > CLAUDE_SLUG_MAX {
        // The hash Claude adds isn't known here: any folder with the same start.
        let start: String = slug.chars().take(CLAUDE_SLUG_MAX).collect::<String>() + "-";
        sorted_dirs(&projects)
            .into_iter()
            .filter(|d| {
                d.file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|n| n.starts_with(&start))
            })
            .collect()
    } else {
        vec![projects.join(&slug)]
    };
    newest_jsonl(&folders).map(|path| session(&path, Discovery::Folder, None))
}

/// Pi: the record Redpen's Pi extension keeps for the process, else the newest
/// session of the agent's folder.
pub fn pi(var: impl Fn(&str) -> Option<OsString>, pid: u64, cwd: &str) -> Option<Session> {
    let state = var("XDG_STATE_HOME")
        .map(PathBuf::from)
        .or_else(|| user_home_in(&var).map(|h| h.join(".local").join("state")));
    let record =
        state.and_then(|s| read_json(&s.join("redpen").join("pi").join(format!("{pid}.json"))));
    if let Some(record) = record {
        let text = |key: &str| {
            record
                .get(key)
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(str::to_owned)
        };
        if let Some(transcript) = text("transcript").filter(|t| Path::new(t).is_file()) {
            return Some(Session {
                path: transcript,
                discovery: Discovery::Exact,
                leaf: text("leaf"),
            });
        }
    }
    let agent = var("PI_CODING_AGENT_DIR")
        .map(PathBuf::from)
        .or_else(|| user_home_in(&var).map(|h| h.join(".pi").join("agent")))?;
    let folder = agent
        .join("sessions")
        .join(format!("--{}--", pi_folder(cwd)));
    newest_jsonl(&[folder]).map(|path| session(&path, Discovery::Folder, None))
}

/// Claude Code's project folder name: every UTF-16 unit other than an ASCII
/// letter or digit becomes `-` (as Claude's `replace(/[^a-zA-Z0-9]/g, "-")`).
pub fn claude_slug(cwd: &str) -> String {
    cwd.chars()
        .flat_map(|c| {
            let n = if c.is_ascii_alphanumeric() {
                0
            } else {
                c.len_utf16()
            };
            std::iter::repeat_n('-', n).chain((n == 0).then_some(c))
        })
        .collect()
}

/// Pi's session folder name (without the `--` around it): a leading `/` or `\`
/// dropped, then `/`, `\` and `:` turned into `-`.
pub fn pi_folder(cwd: &str) -> String {
    let rest = cwd.strip_prefix(['/', '\\']).unwrap_or(cwd);
    rest.replace(['/', '\\', ':'], "-")
}

fn session(path: &Path, discovery: Discovery, leaf: Option<String>) -> Session {
    Session {
        path: path.to_string_lossy().into_owned(),
        discovery,
        leaf,
    }
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

/// The folders in `dir`, by name (as a shell glob lists them).
fn sorted_dirs(dir: &Path) -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_dir())
        .collect();
    dirs.sort();
    dirs
}

/// The most recently changed `*.jsonl` file in any of `dirs`.
fn newest_jsonl(dirs: &[PathBuf]) -> Option<PathBuf> {
    dirs.iter()
        .filter_map(|d| std::fs::read_dir(d).ok())
        .flatten()
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "jsonl"))
        .filter_map(|e| {
            let meta = e.metadata().ok().filter(std::fs::Metadata::is_file)?;
            let at = meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            Some((at, e.path()))
        })
        .max()
        .map(|(_, path)| path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use anyhow::{Context, Result};
    use std::time::Duration;

    fn vars(list: Vec<(&'static str, PathBuf)>) -> impl Fn(&str) -> Option<OsString> {
        move |name| {
            list.iter()
                .find(|(k, _)| *k == name)
                .map(|(_, v)| v.clone().into_os_string())
        }
    }

    fn touch(path: &Path, age_secs: u64) -> Result<()> {
        std::fs::create_dir_all(path.parent().unwrap_or(path))?;
        std::fs::write(path, "{}\n")?;
        let at = SystemTime::now() - Duration::from_secs(age_secs);
        std::fs::File::options()
            .write(true)
            .open(path)?
            .set_modified(at)?;
        Ok(())
    }

    #[test]
    fn slugs_follow_the_agents_rules() {
        assert_eq!(claude_slug("/Users/u/my.proj"), "-Users-u-my-proj");
        assert_eq!(claude_slug(r"C:\Users\u\proj"), "C--Users-u-proj");
        assert_eq!(claude_slug("/a/ü/😀"), "-a-----");
        assert_eq!(pi_folder("/Users/u/proj"), "Users-u-proj");
        assert_eq!(pi_folder(r"C:\Users\u\proj"), "C--Users-u-proj");
        assert_eq!(pi_folder(r"\\server\share"), "-server-share");
    }

    #[test]
    fn claude_exact_then_newest_in_folder_then_nothing() -> Result<()> {
        let tmp = tempfile::tempdir()?;
        let home = tmp.path().to_path_buf();
        let env = || vars(vec![("HOME", home.clone())]);
        let d = home.join(".claude");
        let cwd = "/w/proj";
        assert!(claude(env(), 7, cwd).is_none());

        let folder = d.join("projects").join("-w-proj");
        touch(&folder.join("old.jsonl"), 100)?;
        touch(&folder.join("new.jsonl"), 10)?;
        touch(&folder.join("notes.txt"), 0)?;
        let found = claude(env(), 7, cwd).context("folder guess")?;
        assert_eq!(found.discovery, Discovery::Folder);
        assert!(found.path.ends_with("new.jsonl"), "{}", found.path);

        // The session the process names wins, even in another project folder.
        touch(
            &d.join("projects").join("-elsewhere").join("abc.jsonl"),
            500,
        )?;
        std::fs::create_dir_all(d.join("sessions"))?;
        std::fs::write(
            d.join("sessions").join("7.json"),
            r#"{"pid":7,"sessionId":"abc","cwd":"/w/proj"}"#,
        )?;
        let found = claude(env(), 7, cwd).context("exact")?;
        assert_eq!(found.discovery, Discovery::Exact);
        assert!(found.path.ends_with("abc.jsonl"), "{}", found.path);

        // A named session that doesn't exist falls back to the folder.
        let found = claude(env(), 8, cwd).context("other pid")?;
        assert_eq!(found.discovery, Discovery::Folder);
        Ok(())
    }

    #[test]
    fn claude_config_dir_and_long_folders() -> Result<()> {
        let tmp = tempfile::tempdir()?;
        let cfg = tmp.path().join("cfg");
        let long = format!("/{}", "a".repeat(250));
        let start: String = claude_slug(&long).chars().take(CLAUDE_SLUG_MAX).collect();
        touch(
            &cfg.join("projects")
                .join(format!("{start}-k3x9"))
                .join("s.jsonl"),
            0,
        )?;
        let env = vars(vec![("CLAUDE_CONFIG_DIR", cfg)]);
        let found = claude(env, 1, &long).context("long folder")?;
        assert!(found.path.ends_with("s.jsonl"));
        Ok(())
    }

    #[test]
    fn pi_record_then_newest_in_folder() -> Result<()> {
        let tmp = tempfile::tempdir()?;
        let home = tmp.path().to_path_buf();
        let env = || vars(vec![("HOME", home.clone())]);
        let cwd = r"C:\Users\u\proj";
        assert!(pi(env(), 3, cwd).is_none());

        let sessions = home
            .join(".pi")
            .join("agent")
            .join("sessions")
            .join("--C--Users-u-proj--");
        touch(&sessions.join("1_a.jsonl"), 50)?;
        touch(&sessions.join("2_b.jsonl"), 5)?;
        let found = pi(env(), 3, cwd).context("folder guess")?;
        assert_eq!(found.discovery, Discovery::Folder);
        assert!(found.path.ends_with("2_b.jsonl"));
        assert_eq!(found.leaf, None);

        let record = home.join(".local").join("state").join("redpen").join("pi");
        std::fs::create_dir_all(&record)?;
        let transcript = sessions.join("1_a.jsonl");
        std::fs::write(
            record.join("3.json"),
            serde_json::json!({ "pid": 3, "transcript": transcript, "leaf": "e9" }).to_string(),
        )?;
        let found = pi(env(), 3, cwd).context("exact")?;
        assert_eq!(found.discovery, Discovery::Exact);
        assert!(found.path.ends_with("1_a.jsonl"));
        assert_eq!(found.leaf.as_deref(), Some("e9"));

        // A record naming a missing file is ignored.
        std::fs::remove_file(&transcript)?;
        let found = pi(env(), 3, cwd).context("folder again")?;
        assert_eq!(found.discovery, Discovery::Folder);
        Ok(())
    }
}
