# Changelog

## Unreleased

- The installer adds the Pi extension by itself when Pi is on the machine (`--no-pi` skips it).
- The Redpen tab is three Herdr panes: the list ([1]/[2]), the document ([3]) and the notes ([4]).
  Herdr frames each one and rings the focused one, `ctrl-alt-h/l` and clicks move between them,
  and the digits and `Tab` move Herdr's focus too. An open Redpen tab is split when it loads, and a closed Redpen pane comes back.
- Replies | Files sits on top of the list pane (`m` works there only, and the keys stay there); section titles have no numbers, and the footer
  shows the keys to the other sections (`1` agents, `2` replies, `tab` next section).
- Coming back to the Redpen tab gives it the keyboard again.
- The installer stages its copies outside `mods/`, so Herdr doesn't dock them into the layout.

## 0.2.0

- Redpen opens as a tab of its own, one per space, instead of a dialog.
- Replies: choose any agent of the space and any of its last 25 replies (Claude Code and Pi from their sessions; other agents from the terminal text).
- Notes can be comments, "looks good" or "delete", on a selection or a whole block, written in a card beside the selection.
- Choose which agent gets the feedback.
- Everything works from the keyboard, vim style, with numbered sections; keys can be changed in `~/.config/redpen/config.toml`.
- A Rust engine (`bin/redpen`) reads sessions, keeps drafts and sends.
- Optional Pi extension for exact Pi sessions (`install.sh --pi`).

## 0.1.0

- First release: comment on the agent's last reply (Claude Code from its transcript,
  other agents from the terminal text) and send the comments back as one message, or copy them.
- Installer with `--key`, `--no-key`, `--ref` and `--uninstall`.
