# Changelog

## 0.3.2

- The notes pane has the same 40 px banner as the list and document panes (just the red pen), so the three line up.
- The list pane is named "Browse" in every mode (was "Replies"/"Files").
- Clear all, on the right of the notes banner, deletes every note and the overall note of the review (it asks with a second click; Esc keeps them).
- The Replies | Files switch sits on the banner's own colour (outlined) instead of a darker pill.

## 0.3.1

- "Delete" marks strike their lines through in red, with the red pen at the end of the line, instead of a card underneath.
- "Looks good" marks keep their lines green, with a check at the end of the line, instead of a card underneath.
  Click either icon to edit the mark (giving it text turns it back into a card).
- Comments are yellow (the theme's yellow): their highlight, card and pen icon.

## 0.3.0

- The installer adds the Pi extension by itself when Pi is on the machine (`--no-pi` skips it).
- The Redpen tab is three Herdr panes: the list ([1]/[2]), the document ([3]) and the notes ([4]).
  Herdr frames each one and rings the focused one, `ctrl-alt-h/l` and clicks move between them,
  and `3`/`4` move Herdr's focus too. An open Redpen tab is split when it loads, and a closed Redpen pane comes back.
- The active pane's bottom row shows "? hold for keys" (the others stay empty): holding `?` shows that pane's keys in the row and next to
  what they change (`m`, `tab`, `t`, `Y`, `S`, `O`, `/`); they hide again when it's let go. Up/down show as ↑ k ↓ j.
- Replies are read again when the agent stops working, and the newest reply follows along while it has no notes.
  In files mode the tree and the open file follow changes on disk.
- Replies | Files sits on top of the list pane (`m` works there only, and the keys stay there); section titles have no numbers; in the list
  pane `Tab` switches between agents and replies (`1`, `2` and pane cycling with `Tab` are gone).
- The panes are named "Replies"/"Files", "Review" and "Notes", each with the red pen at the top.
- A Redpen pane that was closed and came back scrolls and searches again (no more "this scroll handle has been released").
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
