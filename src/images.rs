//! Pictures the mod can show: Herdr's `image()` reads only from the app
//! home, so images are copied to `<home>/data/redpen/img/<hash>.<ext>` and
//! the mod gets that path, relative to the home.

use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};

use crate::store::file_name;

/// Bigger images aren't copied.
const MAX_IMAGE: u64 = 20 * 1024 * 1024;

fn cache_dir() -> PathBuf {
    crate::apphost::data_dir().join("img")
}

fn ext_of(name: &str) -> String {
    let ext = name
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    let ext: String = ext
        .chars()
        .take_while(char::is_ascii_alphanumeric)
        .collect();
    if ext.is_empty() { "png".into() } else { ext }
}

fn relative(path: &Path) -> String {
    let home = crate::apphost::home();
    path.strip_prefix(&home)
        .unwrap_or(path)
        .to_string_lossy()
        .into_owned()
}

/// A local image file, copied in (once per content).
pub fn cache_file(path: &Path) -> Result<String> {
    let meta = std::fs::metadata(path).with_context(|| format!("reading {}", path.display()))?;
    if meta.len() > MAX_IMAGE {
        anyhow::bail!("{} is too large to show", path.display());
    }
    let modified = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs());
    let key = format!("{}|{}|{modified}", path.display(), meta.len());
    let target = cache_dir()
        .join(file_name(&key).replace(".json", &format!(".{}", ext_of(&path.to_string_lossy()))));
    if !target.exists() {
        std::fs::create_dir_all(cache_dir())?;
        std::fs::copy(path, &target).with_context(|| format!("copying {}", path.display()))?;
    }
    Ok(relative(&target))
}

/// An image a document refers to: a URL (downloaded), an absolute path or a
/// path relative to the document's folder. `None` when it can't be had.
pub fn cache_src(src: &str, dir: &Path) -> Option<String> {
    let src = src.trim();
    if src.starts_with("http://") || src.starts_with("https://") {
        let target = cache_dir().join(file_name(src).replace(
            ".json",
            &format!(".{}", ext_of(src.split(['?', '#']).next()?)),
        ));
        if !target.exists() {
            std::fs::create_dir_all(cache_dir()).ok()?;
            let ok = Command::new("curl")
                .args([
                    "-fsSL",
                    "--max-time",
                    "10",
                    "--max-filesize",
                    &MAX_IMAGE.to_string(),
                    "-o",
                ])
                .arg(&target)
                .arg(src)
                .status()
                .ok()?
                .success();
            if !ok {
                let _ = std::fs::remove_file(&target);
                return None;
            }
        }
        return Some(relative(&target));
    }
    let clean = src.strip_prefix("file://").unwrap_or(src);
    let path = if Path::new(clean).is_absolute() {
        PathBuf::from(clean)
    } else {
        dir.join(clean)
    };
    cache_file(&path).ok()
}
