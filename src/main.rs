//! `redpen`: the engine of Redpen, a mod for the Herdr desktop app.
//!
//! The mod draws; this binary reads agents' sessions, files and folders, keeps
//! the notes and builds and sends the feedback. Every call is one process:
//! `redpen json <op> …` prints one JSON object (see [`json`]).

mod agents;
mod apphost;
mod blocks;
mod config;
mod files;
mod highlight;
mod icons;
mod images;
mod json;
mod machine;
mod send;
mod store;

use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        Some("json") => json::main(args.get(1..).unwrap_or_default()),
        Some("--version" | "-V" | "version") => {
            print_line(&format!("redpen {}", env!("CARGO_PKG_VERSION")));
            ExitCode::SUCCESS
        }
        _ => {
            print_err("usage: redpen json <op> [--key value]… [-- args…]\n       redpen --version");
            ExitCode::from(2)
        }
    }
}

#[allow(clippy::print_stdout, reason = "the CLI's output")]
pub(crate) fn print_line(text: &str) {
    println!("{text}");
}

#[allow(clippy::print_stderr, reason = "the CLI's errors")]
pub(crate) fn print_err(text: &str) {
    eprintln!("{text}");
}
