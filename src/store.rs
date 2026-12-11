//! Redpen's own files under `<home>/data/redpen/`: drafts of reply reviews
//! (`drafts/`) and file reviews (`reviews/`). Written atomically (a
//! temporary file, then a rename); only the engine writes them.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use anyhow::{Context, Result};
use serde_json::{Value, json};

/// Drafts nobody sent are dropped after this long.
const DRAFT_DAYS: u64 = 14;

/// A file name for any key: 16 hex digits of its FNV-1a hash.
pub fn file_name(key: &str) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in key.bytes() {
        h ^= u64::from(b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    format!("{h:016x}.json")
}

pub fn write_atomic(path: &Path, text: &str) -> Result<()> {
    let dir = path.parent().context("no folder")?;
    std::fs::create_dir_all(dir).with_context(|| format!("creating {}", dir.display()))?;
    let tmp = dir.join(format!(
        ".{}.{}.tmp",
        path.file_name().and_then(|n| n.to_str()).unwrap_or("f"),
        std::process::id()
    ));
    std::fs::write(&tmp, text).with_context(|| format!("writing {}", tmp.display()))?;
    std::fs::rename(&tmp, path).with_context(|| format!("saving {}", path.display()))
}

fn drafts() -> PathBuf {
    crate::apphost::data_dir().join("drafts")
}

pub fn draft_get(key: &str) -> Result<Value> {
    let path = drafts().join(file_name(key));
    let draft = std::fs::read_to_string(&path)
        .ok()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok());
    Ok(json!({ "draft": draft.and_then(|d| d.get("value").cloned()) }))
}

pub fn draft_put(key: &str, value: &str) -> Result<Value> {
    let value: Value = serde_json::from_str(value).context("the draft isn't JSON")?;
    let path = drafts().join(file_name(key));
    write_atomic(&path, &json!({ "key": key, "value": value }).to_string())?;
    prune(&drafts(), Duration::from_secs(DRAFT_DAYS * 24 * 3600));
    Ok(json!({ "ok": true }))
}

pub fn draft_drop(key: &str) -> Result<Value> {
    let path = drafts().join(file_name(key));
    if path.exists() {
        std::fs::remove_file(&path).with_context(|| format!("removing {}", path.display()))?;
    }
    Ok(json!({ "ok": true }))
}

/// Removes files in `dir` older than `age`.
pub fn prune(dir: &Path, age: Duration) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let now = SystemTime::now();
    for entry in entries.flatten() {
        let old = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| now.duration_since(t).ok())
            .is_some_and(|d| d > age);
        if old {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

fn review_path(root: &str) -> PathBuf {
    crate::apphost::data_dir()
        .join("reviews")
        .join(file_name(root))
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(0))
}

fn load_review(root: &str) -> Value {
    std::fs::read_to_string(review_path(root))
        .ok()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .unwrap_or_else(|| json!({ "root": root, "round": { "n": 1, "started": now_ms(), "overall": "", "notes": [] }, "archive": [], "last": null }))
}

/// The review of a folder: `{round: {n, started, overall, notes}, archived, last}`.
pub fn review_get(root: &str) -> Result<Value> {
    let r = load_review(root);
    let archived = r
        .get("archive")
        .and_then(Value::as_array)
        .map_or(0, Vec::len);
    Ok(json!({ "round": r["round"], "archived": archived, "last": r["last"] }))
}

/// Saves the current round (and the last file opened); the archive stays.
pub fn review_put(root: &str, value: &str) -> Result<Value> {
    let given: Value = serde_json::from_str(value).context("the review isn't JSON")?;
    let mut r = load_review(root);
    if let Some(round) = given.get("round") {
        r["round"] = round.clone();
    }
    if let Some(last) = given.get("last") {
        r["last"] = last.clone();
    }
    write_atomic(&review_path(root), &r.to_string())?;
    Ok(json!({ "ok": true }))
}

/// Puts the current round in the archive and starts the next one.
pub fn review_new_round(root: &str) -> Result<Value> {
    let mut r = load_review(root);
    let mut round = r["round"].clone();
    let n = round.get("n").and_then(Value::as_u64).unwrap_or(1);
    let has = round
        .get("notes")
        .and_then(Value::as_array)
        .is_some_and(|n| !n.is_empty())
        || round
            .get("overall")
            .and_then(Value::as_str)
            .is_some_and(|o| !o.trim().is_empty());
    if has {
        round["ended"] = json!(now_ms());
        if let Some(archive) = r.get_mut("archive").and_then(Value::as_array_mut) {
            archive.push(round);
        } else {
            r["archive"] = json!([round]);
        }
    }
    r["round"] = json!({ "n": n + 1, "started": now_ms(), "overall": "", "notes": [] });
    write_atomic(&review_path(root), &r.to_string())?;
    review_get(root)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_stable_and_distinct() {
        assert_eq!(file_name("t7:abc"), file_name("t7:abc"));
        assert_ne!(file_name("t7:abc"), file_name("t7:abd"));
    }

    #[test]
    fn an_atomic_write_leaves_only_the_file() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("a.json");
        write_atomic(&path, "{}")?;
        write_atomic(&path, "{\"x\":1}")?;
        assert_eq!(std::fs::read_to_string(&path)?, "{\"x\":1}");
        assert_eq!(std::fs::read_dir(dir.path())?.count(), 1);
        Ok(())
    }
}
