//! The person's settings: `${XDG_CONFIG_HOME:-~/.config}/redpen/config.toml`.
//! The engine only reads and parses it; the mod knows the keys and actions
//! and says what it doesn't understand.

use std::path::PathBuf;

use anyhow::Result;
use serde_json::{Value, json};

pub fn path() -> PathBuf {
    std::env::var_os("XDG_CONFIG_HOME")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| crate::apphost::user_home().join(".config"))
        .join("redpen/config.toml")
}

/// `{path, settings, error}`: `settings` is the file as JSON (`{}` without one).
pub fn read() -> Result<Value> {
    let path = path();
    let shown = path.display().to_string();
    let Ok(text) = std::fs::read_to_string(&path) else {
        return Ok(json!({ "path": shown, "settings": {}, "error": null }));
    };
    Ok(match toml::from_str::<toml::Table>(&text) {
        Ok(table) => {
            json!({ "path": shown, "settings": serde_json::to_value(table)?, "error": null })
        }
        Err(err) => json!({ "path": shown, "settings": {}, "error": err.to_string() }),
    })
}
