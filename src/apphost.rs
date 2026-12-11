//! Where the engine runs from: the Herdr app home and the programs the
//! installer recorded. The mod runs `<home>/mods/redpen/bin/redpen` with no
//! environment of its own, so the binary finds the home from its own path
//! (`HERDR_APP_HOME` wins) and reads `<home>/mods/redpen/config.json`
//! (`{ "hc": …, "herdr_app": … }`, written by the installer).

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use serde::Deserialize;

#[derive(Debug, Default, Deserialize)]
pub struct Installed {
    pub hc: Option<PathBuf>,
}

/// The Herdr app home: `HERDR_APP_HOME`, else two folders above `mods/redpen/bin/`
/// (`redpen` or `redpen.exe`), else `~/.config/herdr-app` (relative to the working
/// folder when there's no home folder at all).
pub fn home() -> PathBuf {
    if let Some(dir) = std::env::var_os("HERDR_APP_HOME").filter(|v| !v.is_empty()) {
        return PathBuf::from(dir);
    }
    if let Some(home) = std::env::current_exe()
        .ok()
        .as_deref()
        .and_then(home_of_binary)
    {
        return home;
    }
    user_home()
        .unwrap_or_default()
        .join(".config")
        .join("herdr-app")
}

/// `<home>/mods/redpen/bin/redpen` → `<home>`.
fn home_of_binary(exe: &Path) -> Option<PathBuf> {
    let bin = exe.parent()?;
    let module = bin.parent()?;
    let mods = module.parent()?;
    (bin.file_name()? == "bin" && mods.file_name()? == "mods")
        .then(|| mods.parent().map(Path::to_path_buf))?
}

/// The person's home folder: `HOME`, else `USERPROFILE` (Windows), else none.
pub fn user_home() -> Option<PathBuf> {
    user_home_in(env)
}

/// `user_home` with the environment passed in, so tests don't change the process's.
pub fn user_home_in(var: impl Fn(&str) -> Option<OsString>) -> Option<PathBuf> {
    var("HOME")
        .or_else(|| var("USERPROFILE"))
        .map(PathBuf::from)
}

/// An environment variable, unset when empty.
pub fn env(name: &str) -> Option<OsString> {
    std::env::var_os(name).filter(|v| !v.is_empty())
}

/// Redpen's data folder: `<home>/data/redpen`.
pub fn data_dir() -> PathBuf {
    home().join("data/redpen")
}

pub fn installed() -> &'static Installed {
    static INSTALLED: OnceLock<Installed> = OnceLock::new();
    INSTALLED.get_or_init(|| {
        let path = home().join("mods/redpen/config.json");
        std::fs::read_to_string(path)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_home_is_found_from_the_installed_binary() {
        let exe = Path::new("/u/.config/herdr-app/mods/redpen/bin/redpen");
        assert_eq!(
            home_of_binary(exe),
            Some(PathBuf::from("/u/.config/herdr-app"))
        );
        assert_eq!(
            home_of_binary(Path::new("/u/project/target/debug/redpen")),
            None
        );
        let exe = Path::new("/u/.config/herdr-app/mods/redpen/bin/redpen.exe");
        assert_eq!(
            home_of_binary(exe),
            Some(PathBuf::from("/u/.config/herdr-app"))
        );
    }

    #[cfg(windows)]
    #[test]
    fn the_home_is_found_from_a_windows_binary() {
        let exe = Path::new(r"C:\Users\u\.config\herdr-app\mods\redpen\bin\redpen.exe");
        assert_eq!(
            home_of_binary(exe),
            Some(PathBuf::from(r"C:\Users\u\.config\herdr-app"))
        );
    }

    fn vars(list: &[(&str, &str)]) -> impl Fn(&str) -> Option<OsString> {
        let list: Vec<(String, String)> = list
            .iter()
            .map(|(k, v)| ((*k).to_owned(), (*v).to_owned()))
            .collect();
        move |name| {
            list.iter()
                .find(|(k, v)| k == name && !v.is_empty())
                .map(|(_, v)| OsString::from(v))
        }
    }

    #[test]
    fn the_user_home_is_home_then_userprofile_then_none() {
        let both = vars(&[("HOME", "/h"), ("USERPROFILE", r"C:\Users\u")]);
        assert_eq!(user_home_in(both), Some(PathBuf::from("/h")));
        let windows = vars(&[("HOME", ""), ("USERPROFILE", r"C:\Users\u")]);
        assert_eq!(user_home_in(windows), Some(PathBuf::from(r"C:\Users\u")));
        assert_eq!(user_home_in(vars(&[])), None);
    }
}
