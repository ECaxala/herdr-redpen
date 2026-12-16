# Redpen

A tab in the Herdr window where you mark up an agent's replies or a repository's files
and send the notes back to an agent as one numbered message, like a reviewer with a red
pen. Everything works with the mouse and, vim style, from the keyboard.

![Redpen](preview.png)

## What you see

One tab named "Redpen" per space with three panes side by side, each a copy of the `redpen`
mod (background `background`) with `props.part`: **list** (300 px, named "Browse", whatever the
mode), **doc** (the rest, "Review") and **notes** (300 px, "Notes"): a red pen
(`pen-line`, `ansi1`) at the start of each pane's top row ties them together (Herdr's pane header shows no icon for mod panes). Herdr draws
their frames, headers and the focus ring on the focused pane; inside, no borders. Names are
set again when they drift.

- **Mode bar** (top of the list pane), 40 px, `chrome`, a `border` line beneath: a segmented
  switch **Replies | Files** outlined in `border` on the bar's `chrome` (the shown one `selected`) and the key cap `m`.
  `m` works only while the list pane has the keys, and the keys stay there after switching.
- **Header** (top of the doc pane), 40 px, background `chrome`, a `border` line beneath. Left to right: a pen icon
  in `ansi1` and "Redpen" (13.5 px, semibold); in files mode the open file's
  icon and path (12 px, `muted`); a spacer; the **recipient** button ("to Claude Code · 1 ⌄"
  with key cap `t`, 26 px, 1 px `input` border, `accent` while the picker is open); **Copy**
  (outlined, copy icon, cap `Y`); **Send N** (filled `solid`/`solid_foreground`, send icon,
  cap `S`; "Send N new" in files mode, "Send anyway" after a refusal). Disabled at opacity 0.45.
- **Notes bar** (top of the notes pane), 40 px, `chrome`, a `border` line beneath: only the pen
  icon in `ansi1` (no text), a spacer, and **Clear all** (outlined, `trash-2` icon; disabled
  without notes). The first click turns it into "Clear all?" filled `blocked` and says so in
  the footer; the second deletes every note and the overall note of the review (files: the
  current round). Esc or any key cancels. All three top bars are 40 px so they line up.
- **Sections**, one per pane ([1] and [2] stacked in the list pane, a `border` line between).
  Each has a 28 px title row with a `border` line beneath: the title (12 px semibold, `accent`
  while it has the keys, else `muted`). No numbers: `3` and `4` jump to the document and the
  notes; in the list pane `Tab`/`shift-tab` switch between agents and replies.
  - Replies mode, list pane: **[1] Agents** (height 40 + 30 per agent, at most
    260): status dot, agent name, tab name. **[2] Replies**: per reply the time (11 px,
    `dim`), "re: <prompt>" (11 px, `dim`, truncated), the reply's first line (12.5 px), and
    the number of draft notes in `ansi1`. A grey line says when the session was guessed or
    the terminal text is shown.
  - Files mode, list pane: **[1] Files · <repo>**: a virtual list, 24 px rows,
    indented 14 px per level: chevron for folders, a 14 px file-type icon
    (Material Icon Theme, drawn as colour layers tinted with the theme: `icons` in config.toml), the name, the number of notes in `ansi1`. The open file's row is
    `selected`, the cursor row `hover`.
  - **[3] Document** (title "Reply · 8 Dec, 10:11" or "docs/plan.md · rendered/source/<language>"):
    - Markdown (replies, `.md` files): one selectable text view per block (heading,
      paragraph, list item, code block, quote, table, rule), reading column at most 980 px,
      13.5 px text, padding 20×14. A 3 px bar left of each block: `accent` on the cursor
      block, else the colour of a whole-block note. Image paragraphs show the picture.
      Fenced code blocks in a known language are drawn as coloured lines (terminal font,
      12.5 px, `surface` card with a `border` line, padding 12×8, colours as in the code view)
      unless a part-of-block note, a visual selection or a search match is in them; then the
      text view. `code_blocks = "plain"` keeps the text view.
      Notes tint their passage: comment `ansi1`, looks good `ansi2` (alpha `38`), delete
      `dim` (alpha `40`); a whole-block delete fades the block to 0.55. Saved notes sit
      under their block as cards (kind icon, text, `×`), tinted with the kind's colour.
      Tables: `j` onto a table stops on the whole table, then on each row (the `|---|` line skipped),
      then leaves; `k` from below lands on the last row. `h`/`l` move between a row's cells, `j`/`k`
      keep the column. The row or cell is painted `accent` alpha `40`; `c` `a` `d` act on it, `V` selects
      the row. A note inside a table gets `place` (`table row "alpha", column "Value"`, `table header,
      column "Name"`, `table row "beta"`): the row named by its first cell with text, the column by its
      header. It shows in [4] and in the feedback's heading (`1. Comment (line 4, table row …):`).
    - Code (and Markdown source): a virtual list of 20 px lines in the terminal font:
      right-aligned line numbers (`dim`, the cursor line's `foreground`), the line in token
      colours mapped to the theme (keyword `ansi5`, string `ansi2`, comment `dim`, function
      `ansi4`, type `ansi6`, number and constant `ansi3`, tag `ansi1`, punctuation and
      operators `muted`), each made readable against the background (contrast 3; 2.5 for
      comments, punctuation and operators) and replaceable with `[colors]`. Noted lines are tinted, the selection `accent` alpha `40`, the
      cursor line `accent` alpha `1c`; each note is a 44 px row under its last line.
    - Images: the picture; binary or very large files: a note that only a file note is possible.
    - While selecting, the title row shows "lines 4–6" (or "selection") and clickable chips
      `c comment · a looks good · d delete · esc cancel`.
  - **[4] Notes · N · round R**, the notes pane: one card per note in reading order (files: by
    path): number and icon in the kind's colour, where it is ("docs/plan.md · line 12"),
    the quote (one line, `muted`), the text; "sent" in `dim`; "place not found" when its
    text is gone. Below: the overall note card.
- **Footer** (bottom of every pane), at least 28 px, `chrome`, wrapping, empty except in the pane with the keys:
  "`?` hold for keys", the pending key sequence and messages. While `?` is held in
  a pane (key down to key up), that pane shows its keys: in its footer (key cap and label;
  up/down as "↑ k ↓ j"; no pane cycling, no reload) and next to what they change: `m` at
  Replies | Files, `tab` on the other list section's title, `/` search in the document's
  title, `t`/`Y`/`S` on the recipient, Copy and Send, `O` on the overall note. Otherwise those
  caps are hidden. While selecting, the selection's keys always show.
- **Over the doc pane:** the recipient picker (360 px panel, top right), the key card (`herdr-app do redpen.help`; `?` itself is held for the pane's keys; all
  actions by scope with their keys), the file finder (560 px panel near the top: a field and
  up to 40 matches with icon, name and folder), the search field under the document.
- **Inline editor:** across the document under the last selected source line or rendered
  Markdown block; a file note goes above the document. The text area grows from one to
  sixteen rows and then scrolls. A fixed title, Cancel (`esc`) and Add/Save (`enter`).
  The overall note still uses a small dialog or popup from Notes.

## How it behaves

- `cmd-shift-a` (replies) and `cmd-alt-a` (files) run the launcher mods. From another tab:
  remember that tab, ask the space's Redpen tab for the mode, select it (or create it at
  the end) and give it the keyboard. Pressed in the Redpen tab showing that mode: back to the
  remembered tab; showing the other mode: switch. `q` also goes back.
- `ctrl-shift-.` runs `redpen-quick`: in an agent's pane it closes itself, then opens the
  `redpen` mod as a window (`kind: "window"`, `key: "redpen-quick"`, 78 % × 88 % of the window,
  centred) with props `{ space, terminal, quick: true }`. That copy has a session of its own
  (not the space's tab) and draws only the Review pane: first the agent's replies (`j`/`k`,
  arrows, `g`/`G`, `enter`, `r`), then the reply with the document keys, inline notes and the
  header's Copy/Send; Send goes to that agent and closes the window. `esc` goes back to the
  replies, `esc` again closes it. A window, not a dialog: Herdr closes dialogs on `esc` before
  the mod sees it.
- Replies mode: the agent of the pane the key was pressed in is chosen (else the first),
  its newest reply opens, the document has the keys. Moving in [1] or [2] opens what the
  cursor is on. Replies are kept for 15 s; when the open agent stops working they're read
  again, and the newest reply follows along while it has no notes (`r` still reads again).
- Files mode: the review root is the git top level of the pane's folder (else the folder);
  the folder you were in is expanded and selected. The last file of the review opens, else
  the README. Moving onto a file in [1] opens it. A `watchFolder` on the root reloads the
  changed folders of the tree and the open file (cursor and scroll kept; not while selecting
  or writing a note).
- Panes: `3`, `4`, and actions that move on (enter on a reply → [3]) put Herdr's focus
  on that section's pane; clicks and `ctrl-alt-h/l` move it as in any tab, and the pane that
  gets it takes the keyboard (also when the tab is shown again). A tab from before the split
  (one pane, no `part`) is split when it loads; a closed pane comes back in its place
  within 250 ms (Herdr can't lock a pane), and the launchers add missing panes too.
- Agent status counts when sending: `working` or `blocked` → refused with a warning, the
  next Send forces. A gone terminal, no agent or feedback over 100 KB → copied instead.
- Notes: mouse selection → inline comment editor. Enter saves to the review, Shift+Enter
  inserts a newline, and Esc cancels. Keyboard: `c`/`a`/`d` on the cursor block or
  line, or `v`/`V` then motions, then `c`/`a`/`d`. "Looks good" and "Delete" save at once;
  a comment needs text. Clicking a saved comment edits it; clicking a quick mark selects it
  in Notes, where `x` removes it. `×` still removes an inline comment.
- Replies: notes are a draft per agent session and reply, dropped when sent. Files: one
  review per root with numbered rounds; Send sends notes not sent yet and marks them sent,
  `A` sends all; `R` archives the round (asks again when notes are unsent).
- Opening a changed file finds each note again by its quote; not found → "place not found".
- Keys come from defaults with `~/.config/redpen/config.toml` `[keys]` on top (`$XDG_CONFIG_HOME/redpen/`
  wins when set; native Windows: `%APPDATA%\redpen\config.toml`); sequences
  (`g g`) wait for their next key; problems show in the footer and the key card.
- Herdr's `keys.json` layers on top, first wins: `"mod:redpen"` (`"ctrl-s": "redpen.send"`, any action
  name; it runs only where that action applies, as its key would), then `"layout:<shown>"` and
  `"global"`. Herdr takes those keys before the mod sees them. Redpen reads `keys()` (re-read at most
  every 300 ms) and the shown layout (`shared("layout")`): `mod:redpen` keys join their action in the
  key card and hints, its unknown actions are reported, and Redpen keys Herdr takes first are struck out
  in the card (hints show the action's next key that still works) with "Struck out: Herdr takes ctrl-u
  (app.help) first." under the keys. config.toml stays for per-pane keys and sequences, which keys.json
  can't express.

## Built from

- `mods/redpen/` (view, `focusable: true`, two palette entries), `mods/redpen-messages/` and
  `mods/redpen-files/` (2×2 frameless window launchers that link `launch.js`),
  `mods/redpen-quick/` (the quick annotation launcher; opens `redpen` with `quick: true`),
  `mods/redpen-card/` (the overall note popup, links `ui.js`). The installer copies with links
  followed.
- `main.js` state and keys; `messages.js` [1]/[2] of replies; `files.js` tree, finder,
  review load/save, re-anchoring; `doc.js` Markdown blocks and note cards; `code.js` the
  code list; `composer.js` inline editor; `notes.js` [4], picker, key card; `keymap.js` actions, defaults, sequences, keys.json layer (`withHerdr`);
  `table.js` a table block's rows, cells and the place of a range;
  `cursor.js` keyboard selection over a block's visible text; `feedback.js` the message;
  `engine.js` runs the engine; `host.js` finds it (through `wslpath` when Herdr uses WSL, `redpen.exe`
  on native Windows), hands long texts over in a file and copies through Herdr's clipboard; `ui.js` sections, buttons, icons; `colors.js` syntax palette,
  contrast, `[colors]`, icon colours; `icon-layers.js` (generated by `tools/icon-layers.mjs`)
  each icon's colour layers in `filetypes/layers/<name>.<i>.svg`.
- One `Session` per space in `main.js`'s module scope holds the state; each pane is a thin
  `View` (`renderPart`). Every Session method gets its `cx` wrapped so `notify` wakes all
  three copies (a `cx` redraws only its own copy). Key commands reach every shown copy: the
  doc copy handles them.
- Shared state: `redpen.panes` (`{space: {tab, list, doc, notes, sized}}`: Herdr doesn't tell
  a mod pane its id, so `launch.js` `ensurePanes` records them), `redpen.tabs`, `redpen.origins`, `redpen.request`, `redpen.modes`,
  `redpen.recipients`, `redpen.card` (the card's answer).
- The engine `mods/redpen/bin/redpen` (Rust): `redpen json <op>` prints one JSON object,
  `{error}` and exit 1 on failure. Ops: `replies`, `send`, `copy`, `config`, `draft-*`,
  `root`, `tree`, `find`, `file`, `review-*`, `blocks` (code blocks carry `code: {lang,
  lines}`), `version`. It uses pulldown-cmark
  (blocks with UTF-16 offsets and visible-text spans), syntect with two-face grammars
  (token classes), ignore (gitignore-aware listing). `hc get` gives the agent's app, pid
  and folder; Claude Code: `~/.claude/sessions/<pid>.json` → `projects/*/<id>.jsonl`; Pi:
  `~/.local/state/redpen/pi/<pid>.json` (from `pi/redpen-pi.ts`) → the session file, else
  the newest in `~/.pi/agent/sessions/--<folder>--/`. A reply is the text after a turn's
  last tool call, on the active branch.
- Data: `<home>/data/redpen/drafts/`, `reviews/`, `img/` (copies `image()` can read).

## Watch out

- `image()` reads only from the app home; Markdown text views don't draw images: image
  paragraphs are blocks of their own drawn with `image()` from copies.
- Inputs can't live in virtual list rows. The code list reserves a row for the editor,
  and a sibling with the retained text input follows the slot using the scroll offset.
  The code editor and slot use the same height, based on the text and available columns;
  rendered Markdown uses the textarea's native auto-grow. Other code notes are display rows.
  Virtual list rows have no handlers: a parent `on_mouse_down` records the
  last press (position, shift) for `on_item_click`. A handler inside a row throws and the
  whole list draws nothing, silently: the mark icons at code line ends are plain, and
  `on_item_click` hit-tests the press against them (`marks.js`: gutter + columns × 0.6 em).
- `props()` of a mod pane has no pane id: pane ids come from the splits (`redpen.panes`).
- Herdr gives a mod pane no keyboard when its tab is shown again; a 250 ms timer (no redraw)
  notices the pane leave, render or the timer notices it return.
- New side panes are split at half width; `pane.resize` sets them to 300 px once (sizes from
  `on_size_change` divided by `zoom`).
- `cx` can't be used in `render`; a waker task handles launcher requests and card answers
  that render notices in shared state.
- `exec` gives the engine no stdin and no PATH: text goes as one argument after `--` (over 8000
  characters: `--text-file`, a file in `<home>/data/redpen/in/` the engine reads and deletes,
  since Windows caps a command line at 32 767 characters), and the installer records where `hc`
  is in `mods/redpen/config.json`.
- Session files on this computer are found in Rust (`src/agents/locate.rs`); other machines use
  the same rules as `sh` scripts. Paths reach the mod with `/` on every system.
- On Windows, `ctrl-alt` is AltGr: the installers bind files to `alt-shift-a` there (WSL too).
- `herdr-app check` runs `init`: launchers return early when `checking()`.
- Esc on the card is handled by Herdr (closes the popup); the card answers "cancel" in `close()`.
- Pi has no pid→session link without the extension; the folder's newest session is a guess.
- `image()` keeps an SVG's own colours and `svg()` tints all of it one colour, so an icon
  is split into runs of one colour (drawing order kept) and drawn as stacked `svg()`
  layers. Recoloured files don't work: `image()` doesn't load SVGs from `data/` or hidden
  folders, and writing under `mods/` reloads the mods. Gradient icons (kotlin, turborepo)
  stay pictures.
- `TextView.markdown` takes no syntax colours, so coloured code blocks give up mouse
  selection in that block; `v` (keyboard selection) switches the block back to the text view.

## Done when

- `cargo test`, `node --test test/*.test.mjs` and `herdr-app check` on all five mods pass.
- `ctrl-shift-.` in a Claude Code pane opens the quick window with its replies; `j`, `enter`
  shows one with the cursor bar; `a` marks a block; `c` opens the inline editor; `esc` `esc` closes.
- `cmd-shift-a` in a Claude Code pane opens the Redpen tab with that agent's newest reply;
  moving in [2] opens older replies; `r` reads again.
- Selecting text opens the editor below its line or block. Shift+Enter adds a line and
  grows the box; Enter saves under the passage and in [4]. `a` and `d` save at once.
- Switching the layout's theme recolours the tree's icons and the code (also code blocks in
  a reply) within a second; a light theme's yellow is still readable.
- `cmd-alt-a` shows the repository tree with icons; README.md renders; a `.ts` file shows
  coloured lines; `V j j c` comments on three lines; `F` adds a file note.
- Send to an idle agent types the numbered feedback; a working one asks first; files mode
  marks the notes sent and the next Send says nothing is new; `A` sends all.
- `R` starts round 2 and clears the document; closing and reopening keeps every note.
- `install.sh` twice reports the keys as bound and backs up nothing the second time;
  `--uninstall` removes the mods, keys and Pi extension. `install.ps1` does the same on Windows.
