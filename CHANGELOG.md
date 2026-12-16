# Changelog

## 0.6.0

- Tables: the document cursor stops on a table, then on each row (`j`/`k`) and cell (`h`/`l`); `c` `a` `d`
  mark that row or cell and `V` selects the row. Notes in a table say where they are
  (`table row "alpha", column "Value"`), in the notes pane and in the feedback the agent gets, also for
  mouse selections. Selecting with `v`/`V` and `j`/`k` no longer sticks at a table's `|---|` line.
- Keys with Herdr: `keys.json` `"mod:redpen"` bindings (`"ctrl-s": "redpen.send"`) show in the key card
  next to Redpen's own and run only where their action applies. Redpen keys that Herdr's `global` or
  `layout:<name>` take first are struck out in the card, with the command that takes them; hints show
  a key that still works. Mistakes in `mod:redpen` are reported. README and keymap.js say how the
  two files layer.
- Quick annotation no longer hangs on "Reading its replies…" when opened again (the replaced window
  cancelled the new one's first read).
- The key card wraps its columns to fit a narrow document pane, with its notes inside the card.
- The Redpen logo replaces the pen icon and plain "Redpen" in the review header and the quick annotation
  window, and heads the key card (`?`), with `esc` to close.
- README and website pictures show the new header; `tools/screenshots` is faster (plain shots while the
  demo window is in front), can redo only the GIFs (`FROM=gifs`) and makes the website pictures too.

## 0.5.0

- Windows with WSL: Redpen runs when Herdr's terminals are in a WSL distro. The mod reaches the Linux engine
  through the Windows app home's path in the distro, and the installer, run in WSL, finds that home
  (`%USERPROFILE%\.config\herdr-app`). README and website say how.
- Copying uses Herdr's clipboard, so it also works in WSL and without pbcopy, wl-copy, xclip or xsel.
- Toward native Windows (no WSL): CI builds and tests the engine and the mod's tests on Windows. The engine
  finds the home folder from `USERPROFILE` when `HOME` isn't set, and reads `config.toml` from
  `%APPDATA%\redpen\` on Windows (`XDG_CONFIG_HOME` still wins everywhere). Without any home folder it
  reports that instead of using `/`.
- Sessions on this computer are found in Rust instead of a `sh` script (`sed`, `ls`), and a session's end is
  read without `tail`: the same rules, faster, and ready for Windows. Claude Code's long project folders
  (over 200 characters, cut and hashed by Claude) are found too. Other machines still use `sh`.
- Paths in Files mode reach the mod with `/` on every system; `file:///C:/…` images and Windows drive paths
  in Markdown are read as absolute paths.
- Long texts (a review, a draft, the feedback over 8000 characters) reach the engine through a file in
  `<home>/data/redpen/in/` instead of the command line, which Windows caps at 32 767 characters. The engine
  reads only files there and deletes them. On Windows, sending is refused above 30 000 characters
  (Copy is offered), as above 100 KB elsewhere.
- On native Windows the mod runs `mods\redpen\bin\redpen.exe`; the engine's own clipboard fallback says
  that Herdr copies there.
- Windows without WSL (preview): `install.ps1` installs from PowerShell (`irm …/install.ps1 | iex`, same
  options as install.sh), the release has `redpen-x86_64-pc-windows-msvc.zip`, CI tests the installer on
  Windows. Files is bound to `alt-shift-a` on Windows, also from WSL (`ctrl-alt-a` is AltGr there).
  `install.sh` under Git Bash or MSYS points to `install.ps1`.
- `ctrl-enter` sends too (`cmd-enter` is the Windows key on Windows and unused on Linux).

## 0.4.1

- Quick annotation is now Redpen's own Review pane in a large overlay, run by keyboard: choose a reply with `j`/`k`,
  `enter` opens it, then the cursor, inline comments, looks good, delete, selection and search work as in the tab.
  `esc` goes back to the replies, `esc` again closes it. Sending goes to the agent it was opened from.
  Opening it again replaces the open one instead of stacking windows.
- README, recipe and website show quick annotation (new picture, key, installer option).

## 0.4.0

- Document search highlights all matches as you type, in Markdown and source, with a live count.

- Quick annotation (`ctrl-shift-.`) opens over the current agent pane; choose a recent reply and send a note without switching tabs.
- Leaving document search for the file list releases `/` back to the file finder.

- Find a file is now `f` (was `cmd-p` / `ctrl-p`): Herdr keeps `cmd-p` for its space picker, so Redpen's never arrived.
  Rebind it under `[keys]` as `find_file`.
- The file finder opens in the file list (from any pane), as wide as the list, and the keys stay there:
  after `esc`, `/` finds a file again instead of starting a document search while the list shows as focused.
  Moving to another pane closes it.
- With nothing open (no reply or file chosen yet), the document pane shows the Redpen logo in the theme's colours
  with a short hint, instead of a bare line of text. A folder has nothing to show either: moving onto one in the
  file list (keys or click) shows the logo, unless a comment is being written.
- Added the Redpen wordmark to the README and website: pink brackets, the original pen icon, and light and dark SVG variants.
- Switching panes quickly (`pane.go`) away from Redpen and back no longer leaves no pane with the keyboard:
  Redpen only takes the keyboard while Herdr has its pane focused, and an older attempt stops retrying.

## 0.3.5

- A comment opens a wide, growing editor below the last selected line or rendered Markdown block,
  without a second choice of annotation type. Enter saves the comment to the review,
  Shift+Enter inserts a newline, and Esc cancels.
- Looks good and Delete mark the selection immediately. Clicking an existing mark selects it in Notes instead of opening a text box.

## 0.3.4

- Markdown files have a **Preview** / **Source** button in the document header (`o`).
  Annotations appear in both views without duplicating notes or changing the original anchor.

## 0.3.3

- File and folder icons take the theme's colours: each icon is drawn as its colour layers, each tinted with the theme's
  ANSI colour for its hue (red, yellow, green, cyan, blue, magenta); greys sit between the theme's background and
  foreground, light tints stay light. A theme switch recolours them at once. `icons = "original"` keeps Material's
  colours, `icons = "mono"` draws them in `muted`. (`tools/icon-layers.mjs` makes the layers from the icons.)
- Code blocks in replies and Markdown files are coloured like the code view, from the theme (fenced blocks in a language
  Redpen knows). A block with a note on part of it, a selection or a search match shows as text, as before.
  `code_blocks = "plain"` keeps them all as text.
- Syntax colours stay readable: on a light theme, pale colours (yellow, the dim comment colour) are darkened until they
  reach a contrast of 3 (2.5 for comments and punctuation) against the background.
- `[colors]` in config.toml sets a token class's colour: a theme colour (`keyword = "ansi1"`) or `#rrggbb`.
- Fixed: marking lines of a code file (`.tsx`, `.rs`, any file shown in the code view) as looks good or delete left
  the document pane empty. The mark icons at the line ends were clickable elements inside the code view's virtual
  list, which Herdr refuses; they are drawn plain now and the list's click finds them (`marks.js`), so a click on a
  mark (or right of a marked line's text) still edits it.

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
