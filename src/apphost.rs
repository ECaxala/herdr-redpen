//! Where the engine runs from: the Herdr app home and the programs the
//! installer recorded. The mod runs `<home>/mods/redpen/bin/redpen` with no
//! environment of its own, so the binary finds the home from its own path
//! (`HERDR_APP_HOME` wins) and reads `<home>/mods/redpen/config.json`
//! (`{ "hc": …, "herdr_app": … }`, written by the installer).

use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use serde::Deserialize;

#[derive(Debug, Default, Deserialize)]
pub struct Installed {
    pub hc: Option<PathBuf>,
}

/// The Herdr app home: `HERDR_APP_HOME`, else two folders above `mods/redpen/bin/`,
/// else `~/.config/herdr-app`.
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
    user_home().join(".config/herdr-app")
}

/// `<home>/mods/redpen/bin/redpen` → `<home>`.
fn home_of_binary(exe: &Path) -> Option<PathBuf> {
    let bin = exe.parent()?;
    let module = bin.parent()?;
    let mods = module.parent()?;
    (bin.file_name()? == "bin" && mods.file_name()? == "mods")
        .then(|| mods.parent().map(Path::to_path_buf))?
}

pub fn user_home() -> PathBuf {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("/"))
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
    }
}
