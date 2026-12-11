//! Where a command runs: this machine, or another one reached through
//! herdr-core (`hc exec --on <machine> …`). [`Machine`] is the one place
//! that tells the two apart; callers never check which machine they are on.

use std::io::Write;
use std::path::Path;
use std::process::{Command, Output, Stdio};

use anyhow::{Context, Result, bail};

/// Seconds a call on another machine may take (under the app's own 30 s).
const REMOTE_TIMEOUT: &str = "25";

/// The `hc` binary: `REDPEN_HC`, else the one the installer recorded, else `hc`.
pub fn hc_bin() -> std::ffi::OsString {
    std::env::var_os("REDPEN_HC")
        .filter(|v| !v.is_empty())
        .or_else(|| crate::apphost::installed().hc.clone().map(Into::into))
        .unwrap_or_else(|| "hc".into())
}

/// `hc <args>`, here. `hc` itself reaches other machines (`machine/t7`).
pub fn hc(args: &[&str]) -> Result<Output> {
    Command::new(hc_bin())
        .args(args)
        .stdin(Stdio::null())
        .output()
        .context("running hc")
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Machine {
    /// `None` is this computer.
    pub name: Option<String>,
}

impl Machine {
    pub fn new(name: Option<&str>) -> Self {
        Self {
            name: name.filter(|n| !n.is_empty()).map(str::to_owned),
        }
    }

    /// The machine of a terminal address: `vps/t7` runs on `vps`, `t7` here.
    pub fn of_address(address: &str) -> Self {
        Self::new(address.split_once('/').map(|(machine, _)| machine))
    }

    /// Runs `program args` there, with `stdin` piped in when given.
    pub fn run(
        &self,
        program: &str,
        args: &[&str],
        cwd: Option<&Path>,
        stdin: Option<&[u8]>,
    ) -> Result<Output> {
        let mut command = match &self.name {
            None => {
                let mut c = Command::new(program);
                c.args(args);
                if let Some(dir) = cwd {
                    c.current_dir(dir);
                }
                c
            }
            Some(machine) => {
                let mut c = Command::new(hc_bin());
                c.args(["exec", "--on", machine, "--timeout", REMOTE_TIMEOUT]);
                if let Some(dir) = cwd {
                    c.arg("--cwd").arg(dir);
                }
                if stdin.is_some() {
                    c.arg("-i");
                }
                c.arg("--").arg(program).args(args);
                c
            }
        };
        command.stdin(if stdin.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        });
        command.stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = command
            .spawn()
            .with_context(|| format!("starting {program}"))?;
        if let (Some(bytes), Some(mut pipe)) = (stdin, child.stdin.take()) {
            pipe.write_all(bytes)
                .with_context(|| format!("writing to {program}"))?;
        }
        child
            .wait_with_output()
            .with_context(|| format!("waiting for {program}"))
    }

    /// A file's bytes there.
    #[allow(dead_code, reason = "files mode reads through it")]
    pub fn read(&self, path: &Path) -> Result<Vec<u8>> {
        match &self.name {
            None => std::fs::read(path).with_context(|| format!("reading {}", path.display())),
            Some(machine) => {
                let out = self.run("cat", &["--", &path.to_string_lossy()], None, None)?;
                if !out.status.success() {
                    bail!(
                        "reading {} on {machine}: {}",
                        path.display(),
                        first_line(&out.stderr)
                    );
                }
                Ok(out.stdout)
            }
        }
    }

    /// Runs a `sh` script there with positional arguments; its stdout when it succeeds.
    pub fn sh(&self, script: &str, args: &[&str]) -> Result<String> {
        let mut all = vec!["-c", script, "sh"];
        all.extend_from_slice(args);
        let out = self.run("sh", &all, None, None)?;
        if !out.status.success() {
            bail!("{} on {}", first_line(&out.stderr), self.label());
        }
        Ok(String::from_utf8_lossy(&out.stdout).into_owned())
    }

    /// The last `max` bytes of a file there (all of a smaller one). Read in Rust
    /// here, with `tail` on another machine.
    pub fn read_tail(&self, path: &str, max: usize) -> Result<Vec<u8>> {
        if self.name.is_none() {
            return read_tail_local(Path::new(path), max)
                .with_context(|| format!("reading {path}"));
        }
        let out = self.run("tail", &["-c", &max.to_string(), "--", path], None, None)?;
        if !out.status.success() {
            bail!(
                "reading {path} on {}: {}",
                self.label(),
                first_line(&out.stderr)
            );
        }
        Ok(out.stdout)
    }

    pub fn label(&self) -> &str {
        self.name.as_deref().unwrap_or("this computer")
    }
}

/// The first non-empty line of a program's output, for error messages.
fn read_tail_local(path: &Path, max: usize) -> std::io::Result<Vec<u8>> {
    use std::io::{Read, Seek, SeekFrom};
    let mut file = std::fs::File::open(path)?;
    let len = file.metadata()?.len();
    let max = u64::try_from(max).unwrap_or(u64::MAX);
    file.seek(SeekFrom::Start(len.saturating_sub(max)))?;
    let mut out = Vec::new();
    file.take(max).read_to_end(&mut out)?;
    Ok(out)
}

pub fn first_line(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes)
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or("")
        .to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_address_names_its_machine() {
        assert_eq!(Machine::of_address("vps/t7").name.as_deref(), Some("vps"));
        assert_eq!(Machine::of_address("t7").name, None);
    }

    #[test]
    fn a_local_tail_is_the_files_end() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("s.jsonl");
        std::fs::write(&path, "0123456789")?;
        let here = Machine::default();
        let p = path.to_string_lossy();
        assert_eq!(here.read_tail(&p, 4)?, b"6789");
        assert_eq!(here.read_tail(&p, 10)?, b"0123456789");
        assert_eq!(here.read_tail(&p, 100)?, b"0123456789");
        assert_eq!(here.read_tail(&p, 0)?, b"");
        let big = "x".repeat(70_000) + "end";
        std::fs::write(&path, &big)?;
        assert_eq!(here.read_tail(&p, 3)?, b"end");
        assert_eq!(here.read_tail(&p, 1 << 20)?.len(), big.len());
        assert!(
            here.read_tail(&dir.path().join("none").to_string_lossy(), 4)
                .is_err()
        );
        Ok(())
    }

    #[cfg(unix)]
    #[test]
    fn a_local_run_feeds_stdin() -> Result<()> {
        let out = Machine::default().run("cat", &[], None, Some(b"hello"))?;
        assert_eq!(out.stdout, b"hello");
        Ok(())
    }
}
