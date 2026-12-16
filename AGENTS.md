# Redpen

A Herdr desktop mod with a Rust engine. `RECIPE.md` is the full brief; `README.md` is for people.

- `mods/redpen/` the view (JavaScript, Herdr's mod API), `mods/redpen-messages/`,
  `mods/redpen-files/`, `mods/redpen-quick/` the key launchers (quick: the Review pane alone in a window), `mods/redpen-card/` the note popup. Shared files
  are links into `mods/redpen/`; the installer and the release copy them with links followed.
- `src/` the `redpen` engine: `redpen json <op>` (see `src/json.rs` for every op).
- `pi/redpen-pi.ts` the optional Pi extension.
- `tools/icon-layers.mjs` splits `mods/redpen/filetypes/*.svg` into colour layers (`filetypes/layers/`,
  `icon-layers.js`) so icons tint with the theme; rerun it after changing an icon.
- `test/` node tests of the mod's pure modules; `tests/fixtures/` session samples for the
  engine's tests (synthetic, no real conversations).

To add it to someone's Herdr: follow `~/.config/herdr-app/AGENTS.md` ("Layouts and mods
other people made"), or run `install.sh` (it downloads the release with the engine for
the machine; on Windows without WSL, `install.ps1` in PowerShell). Before adding, tell the person: it runs `hc` (reads agents' terminals,
sends text to them), `git`, `sh` and a clipboard tool, reads Claude Code and Pi session
files and the repository they open, and downloads images a Markdown file links to.
When Pi is installed, the installer also adds Redpen's Pi extension to
`~/.pi/agent/extensions/` (tell the person; `--no-pi` skips it).

When changing it:

- Keep `version` in step in `Cargo.toml` and every `mods/*/mod.json`; add a CHANGELOG entry.
- `cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`,
  `node --test test/*.test.mjs`, then `REDPEN_SRC=$PWD sh install.sh` (builds, installs, runs
  `herdr-app check` on every mod). `install.ps1` is the PowerShell twin of `install.sh`: change
  both together (`pwsh` runs it on macOS too, with `REDPEN_SRC`); CI tests both.
- Try it in the app; `herdr-app do redpen.key:<key>` presses keys in a shown Redpen tab,
  `herdr-app shot` shows the window.
- Redpen is its own product: no other annotation tool is named in code, docs or UI.
- Screenshots: `assets/` (README) and `preview.png` (herdr.dev) are made by `tools/screenshots/`
  (1-setup, 2-capture, 3-compose, 4-stop; see its README). It runs a throwaway Herdr with its own
  core and home, so no personal spaces show. Rerun it when the UI changes visibly.

## Backlog

`.agents/BACKLOG.md` (local, gitignored) is the owner's checklist of open requests and bugs. When asked to "add to the list", append an unchecked item there; don't implement it unless asked.
