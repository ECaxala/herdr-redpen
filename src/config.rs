//! The person's settings: `$XDG_CONFIG_HOME/redpen/config.toml` when set (on every
//! system), else `%APPDATA%\\redpen\\config.toml` on Windows, else
//! `~/.config/redpen/config.toml`.
//! The engine only reads and parses it; the mod knows the keys and actions
//! and says what it doesn't understand.

use std::ffi::OsString;
use std::path::PathBuf;

use anyhow::{Context, Result};
use serde_json::{Value, json};

pub fn path() -> Result<PathBuf> {
    path_in(crate::apphost::env, cfg!(windows))
}

/// `path` with the environment and the system passed in, for tests.
fn path_in(var: impl Fn(&str) -> Option<OsString>, windows: bool) -> Result<PathBuf> {
    let dir = match var("XDG_CONFIG_HOME") {
        Some(dir) => PathBuf::from(dir),
        None if windows => match var("APPDATA") {
            Some(dir) => PathBuf::from(dir),
            None => crate::apphost::user_home_in(&var)
                .context("no home folder: set USERPROFILE or APPDATA")?
                .join("AppData")
                .join("Roaming"),
        },
        None => crate::apphost::user_home_in(&var)
            .context("no home folder: set HOME")?
            .join(".config"),
    };
    Ok(dir.join("redpen").join("config.toml"))
}

/// `{path, settings, error}`: `settings` is the file as JSON (`{}` without one).
pub fn read() -> Result<Value> {
    let path = match path() {
        Ok(path) => path,
        Err(err) => return Ok(json!({ "path": null, "settings": {}, "error": err.to_string() })),
    };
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

#[cfg(test)]
mod tests {
    use super::*;

    fn vars(list: &[(&'static str, &'static str)]) -> impl Fn(&str) -> Option<OsString> {
        let list = list.to_vec();
        move |name| {
            list.iter()
                .find(|(k, _)| *k == name)
                .map(|(_, v)| OsString::from(v))
        }
    }

    #[test]
    fn xdg_config_home_wins_everywhere() -> Result<()> {
        let env = vars(&[("XDG_CONFIG_HOME", "/x"), ("APPDATA", "/a"), ("HOME", "/h")]);
        let want = PathBuf::from("/x").join("redpen").join("config.toml");
        assert_eq!(path_in(&env, false)?, want);
        assert_eq!(path_in(&env, true)?, want);
        Ok(())
    }

    #[test]
    fn unix_uses_dot_config_and_windows_appdata() -> Result<()> {
        let env = vars(&[("APPDATA", "/a"), ("HOME", "/h")]);
        let unix = PathBuf::from("/h")
            .join(".config")
            .join("redpen")
            .join("config.toml");
        assert_eq!(path_in(&env, false)?, unix);
        let windows = PathBuf::from("/a").join("redpen").join("config.toml");
        assert_eq!(path_in(&env, true)?, windows);
        let profile_only = vars(&[("USERPROFILE", "/u")]);
        let roaming = PathBuf::from("/u").join("AppData").join("Roaming");
        assert_eq!(
            path_in(&profile_only, true)?,
            roaming.join("redpen").join("config.toml")
        );
        Ok(())
    }

    #[test]
    fn no_home_is_an_error_not_the_root() {
        assert!(path_in(vars(&[]), false).is_err());
        assert!(path_in(vars(&[]), true).is_err());
    }
}
