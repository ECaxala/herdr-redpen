<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="site/img/redpen-logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="site/img/redpen-logo-light.svg">
    <img src="site/img/redpen-logo.svg" alt="Redpen" width="320">
  </picture>
</h1>

<p align="center">
  <strong>Mark up what your agents wrote. Send it back in one message.</strong><br>
  A review tab for the <a href="https://herdr.dev">Herdr</a> desktop app: agents' replies and your repository's files,
  annotated like a reviewer with a red pen.
</p>

<p align="center">
  <a href="https://github.com/ECaxala/herdr-redpen/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/ECaxala/herdr-redpen"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/ECaxala/herdr-redpen"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-informational">
</p>

<p align="center">
  <a href="https://ecaxala.github.io/herdr-redpen/"><strong>website &amp; live demo</strong></a> ·
  <a href="#see-it-in-action">demo</a> ·
  <a href="#what-it-does">features</a> ·
  <a href="#install">install</a> ·
  <a href="#keyboard-first">keys</a> ·
  <a href="#looks">themes</a> ·
  <a href="#privacy">privacy</a> ·
  <a href="CHANGELOG.md">changelog</a>
</p>

![Redpen in Herdr: an agent's plan with comments, a struck-out step and a notes list](assets/hero.jpg)

Your agent wrote a plan, an answer or a file. You agree with most of it, but not with
step 3, you want step 5 gone, and you have a question about the last paragraph. Instead
of retyping quotes into the prompt, open Redpen: select the passages, mark them, and
**Send** hands the agent all your notes as one numbered message.

- **Right where you work.** Redpen is a tab in your Herdr space, next to your agents and terminals, worktrees included.
- **Three kinds of marks.** *Comment*, *Looks good* or *Delete*, on a word, a line, a block or a whole file.
- **Replies and files.** Annotate Claude Code's and Pi's answers (any other agent's terminal text too), or any file in the repository: Markdown, code, images.
- **One message back.** Numbered notes in reading order, typed into the agent you choose, or copied to the clipboard.
- **Keyboard first.** Vim-style keys for everything, every key rebindable. The mouse works too.
- **Your theme.** Code, icons and marks take the colours of whatever theme Herdr shows.

## See it in action

**Keyboard — review an agent’s reply.** Open Redpen, type a comment inline, mark the other passages, and send the notes back together.

![Keyboard demo: an inline comment appears letter by letter before the review is sent to Claude Code](assets/flow.gif)

**Mouse — comment on a passage in a file.** Drag across the words you want to annotate, type your comment, then click **Add**.

![Mouse demo: the pointer selects text in a Markdown file, the comment grows as it’s typed, and Add saves it in Notes](assets/mouse.gif)

## What it does

**Quick annotation** (`ctrl-shift-.`): for a short note without leaving your agent. In an agent's pane, Redpen's Review pane opens over the window, without the list or the notes pane. `j`/`k` (or the arrows) choose one of the agent's replies and `enter` opens it. Then it works like the tab: the cursor on the left, `c` comment, `a` looks good, `d` delete, `v`/`V` select, `/` search, the notes inline under their passage. Send goes to that agent and closes it. `esc` goes back to the replies, `esc` again closes it.

![Quick annotation: the Review pane over Claude Code's pane, a looks-good mark and a comment being written under a line](assets/quick.jpg)

For a full review, Redpen opens a tab of its own, one per space, with two modes:

- **Replies** (`cmd-shift-a`): the space's agents on the left, the last 25 replies of the
  chosen one below, the reply as a document in the middle.
- **Files** (`cmd-alt-a`): the repository's file tree on the left (with file-type icons),
  the file in the middle. Use **Source** / **Preview** in the document header (or press `o`)
  to switch a Markdown file between raw text and rendered Markdown. You can annotate in
  either view, and the same notes appear in both. Source lines with no rendered content
  are still available from the Notes pane. Code is shown with syntax colours for about 200 languages.

![Files mode: the repository tree, a TypeScript file with line notes, and notes across files](assets/files.jpg)

In both:

- **Select text** (or press `c`, `a`, `d` on a block or line) and pick what it is:
  **Comment**, **Looks good** or **Delete**. The comment editor opens inline below the last
  selected line (or below the rendered Markdown block), uses the document width, and grows
  as you type. **Looks good** and **Delete** apply immediately, without a text box. To undo
  a mark, select it in Notes and press `x`. Saved notes also appear on the right; click one
  to jump to it.
- **Note on a whole file** (`F`) and an **overall note** (`O`).
- **Choose who gets it** (`t`): any agent in the space, or the clipboard.
- **Send** (`S`) types the feedback into the agent as its next message. If the agent is
  working or waiting at a question, Redpen asks first. **Copy** (`Y`) puts the same text on
  the clipboard.

![Six parts of Redpen: marking a reply, selecting, the inline comment, code review, Markdown source, choosing the agent](assets/sections.jpg)

Notes are kept:

- **Replies:** drafts are kept per agent and reply until you send them (14 days at most).
- **Files:** one review per repository. Sent notes stay visible, marked *sent*; `S` sends
  only new notes, `A` sends all again. **New round** (`R`) archives the round and starts
  with a clean document.

The agent receives one numbered note per item, in reading order:

```markdown
Redpen feedback on 2 files (in /work/api):

## docs/plan.md

1. Note on the whole file
Too long; cut the background section.

2. Comment (line 12):
> Raise the session TTL to 24 hours

Keep 15 minutes. Use a refresh token instead.

## src/auth.ts

3. Delete this (lines 40–44):
> if (legacy) { … }
```

### Keyboard first

Everything works from the keyboard, vim style. The tab is three Herdr panes (the list, the
document, the notes), so the focused one carries Herdr's focus ring and `ctrl-alt-h/l` (or a
click) moves between them like between any panes; `3` and `4` jump to the document and the
notes. In the list pane `Tab` switches between agents and replies. Hold `?` and the pane you're in shows
its keys: next to what they change (`m` at Replies | Files, `t`, `Y`, `S` at the header
buttons) and in its bottom row; let go and they hide again.

| Where | Keys |
|---|---|
| quick annotation | `ctrl-shift-.` open · `j`/`k` choose a reply · `enter` open it · `r` reload · then the document keys · `esc` back · `esc` close |
| anywhere | `3` document · `4` notes · `t` choose the agent · `S` send · `A` send all again · `Y` copy · `O` overall note · `R` new round · `r` reload · `f` find a file · hold `?` keys · `q` back to your tab |
| lists | `m` replies/files · `Tab` agents/replies (left pane) · `j`/`k` · `gg`/`G` · `ctrl-d`/`ctrl-u` · `enter` open · `h`/`l` close/open folder · `/` find a file · `.` hidden files |
| document | `j`/`k` block or line (in a table: the table, then each row) · `h`/`l` cells of a table row · `{`/`}` heading or paragraph · `/` highlights matches as you type; Enter jumps to a match, `n`/`N` moves forward/back · `c` comment · `a` looks good · `d` delete · `F` file note · `o` rendered/source · `v` select · `V` select lines |
| selecting | `h j k l w b e 0 $` move · `c` `a` `d` mark · `y` copy · `esc` cancel |
| notes `[4]` | `j`/`k` · `enter` go to · `e` edit · `x` remove |
| comment editor | `enter` save to the review · `shift-enter` new line · `esc` cancel |

Every key can be changed in `~/.config/redpen/config.toml` (`$XDG_CONFIG_HOME/redpen/config.toml`
when that's set; on Windows without WSL, `%APPDATA%\redpen\config.toml`):

```toml
replies = 25              # how many replies to list

[keys]
send = "ctrl-s"           # one key
down = ["j", "down"]      # or several
top = "g g"               # a sequence
```

Action names are in [`mods/redpen/keymap.js`](mods/redpen/keymap.js); `?` shows the keys
in force and any mistake in the file.

Herdr's `keys.json` works too, and wins: while a Redpen pane has the keys, Herdr looks in
`"mod:redpen"`, then `"layout:<name>"`, then `"global"` before Redpen sees the key. So:

- **Chords** that should feel like the rest of Herdr go in `keys.json`:
  `"mod:redpen": { "ctrl-s": "redpen.send" }` (any action name; it works where that action does).
  They show in `?` next to Redpen's own.
- **Single keys and sequences** (`j` in the list vs. the document, `g g`) stay in `config.toml`:
  keys.json has no panes or sequences.
- A Redpen key you bound for the whole app in `keys.json` never reaches Redpen. `?` strikes it out
  and says which Herdr command takes it; bind the action to another key, or give the key back with
  `"mod:redpen"`.

`herdr-app do redpen.key:j` presses a key in Redpen from a shell.

**Tables.** In a table the cursor stops on the whole table, then on each row (`j`/`k`) and each cell
(`h`/`l`); `c`, `a` and `d` mark that row or cell, `V` selects the row. Notes in a table say where
they are, e.g. `table row "alpha", column "Value"`, so the agent knows which cell you mean.
Selecting with the mouse inside a cell works the same way.

### Looks

Redpen has no colours of its own: it follows the Herdr layout's theme, light or dark, and
recolours the moment you switch. File icons, syntax colours, code blocks in replies and the
marks themselves all come from the theme; pale colours on light themes are darkened until
they stay readable.

![The same review in Rosé Pine, Tokyo Night, Catppuccin Mocha, Catppuccin Latte, Rosé Pine Dawn and Tokyo Night Day](assets/themes.jpg)

Three settings in `~/.config/redpen/config.toml` change the looks:

```toml
icons = "theme"           # file icons in the theme's colours; "original" (Material's) or "mono"
code_blocks = "color"     # code blocks in Markdown coloured like code; "plain" keeps them as text

[colors]                  # a token class's colour: a theme colour or #rrggbb
keyword = "ansi1"         # plain, keyword, string, comment, function, type, number, constant,
comment = "#7f849c"       # operator, punctuation, tag, attr, variable, heading
```

### Which agents

| Agent | Replies come from |
|---|---|
| Claude Code | its session file, found exactly through the agent's process |
| Pi | its session file, found exactly through Redpen's Pi extension (installed with Redpen when Pi is on the machine); without it, the newest session in the agent's folder (marked *guessed*) |
| any other agent | the terminal's recent text, as one reply |

## Install

Requires the Herdr desktop app on **macOS**, **Linux** or **Windows** (with WSL, or natively
as a preview; see [Windows](#windows-wsl) below).

**Ask your Herdr agent:**

> Add the mod at github.com/ECaxala/herdr-redpen

**Or run the installer:**

```sh
curl -fsSL https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.sh | sh
```

It downloads the release for your machine (the mods and the `redpen` engine), copies
`mods/redpen*` into your Herdr home (`$HERDR_APP_HOME`, default `~/.config/herdr-app`)
and binds `ctrl-shift-.`, `cmd-shift-a` and `cmd-alt-a` (`ctrl-shift-a`, `ctrl-alt-a` on Linux) if those
keys are free. keys.json is backed up first, and a key you already use is never replaced.
Options go after `sh -s --`:

| Option | |
|---|---|
| `--key <key>` | key for replies, e.g. `--key cmd-alt-r` |
| `--quick-key <key>` | key for the quick annotation overlay |
| `--files-key <key>` | key for files |
| `--no-key` | leave keys.json alone |
| `--no-pi` | don't install the Pi extension (see below) |
| `--ref <tag>` | install a specific release, e.g. `--ref v0.3.0` |
| `--uninstall` | remove the mods, their keys and the Pi extension |

### Windows (WSL)

Redpen works on Windows when Herdr runs its terminals in WSL: in Herdr, choose a distro under
**Settings › Machines › This computer** and restart. Your agents then run in Linux, and so does
Redpen's engine; Herdr stays a Windows app.

1. Open a terminal in Herdr (it is in the distro) and run the installer there, as above.
2. It finds your Herdr home on Windows (`%USERPROFILE%\.config\herdr-app`) and installs the
   mods and the Linux engine into it. If your home is elsewhere, point it there:
   `HERDR_APP_HOME=/mnt/c/Users/<you>/.config/herdr-app sh install.sh`.
3. Install Claude Code or Pi in the same distro as your agents; Redpen reads their sessions there.

Copying uses Herdr's clipboard, so notes land on the Windows clipboard. In WSL the installer
binds files to `alt-shift-a`: `ctrl-alt-a` is AltGr+A on Windows.

### Windows without WSL (preview)

When Herdr runs its terminals natively (PowerShell, cmd), install from PowerShell:

```powershell
irm https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.ps1 | iex
```

Options: `& ([scriptblock]::Create((irm https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.ps1))) -NoPi`.
They match the table above: `-Key`, `-FilesKey`, `-QuickKey`, `-NoKey`, `-NoPi`, `-Ref`,
`-Uninstall`. The installer downloads `redpen-x86_64-pc-windows-msvc.zip` (also used on
Windows on ARM), installs into `%USERPROFILE%\.config\herdr-app` (or `$env:HERDR_APP_HOME`) and
binds `ctrl-shift-a`, `alt-shift-a` and `ctrl-shift-.`. Settings live in
`%APPDATA%\redpen\config.toml`. Very long feedback (over 30 000 characters) can't be typed into
an agent on Windows; Redpen offers Copy instead. This needs a release with the Windows build
and hasn't been tried on a real Windows machine yet: tell us how it goes.

### The Pi extension

When Pi is on your machine, the installer also copies `pi/redpen-pi.ts` to
`~/.pi/agent/extensions/` (or `$PI_CODING_AGENT_DIR/extensions/`). Pi doesn't record which
session file a running Pi writes; the extension does, in
`~/.local/state/redpen/pi/<pid>.json` (process id, session file, folder, where the
conversation is), and removes it when the session ends. It adds no tools, reads no
conversation and makes no network calls. Run `/reload` in Pi sessions that were already
running. Skip it with `--no-pi`; `--uninstall` removes it.

## Update

Run the installer again, or ask your agent to update the mod.

## Privacy

Redpen makes no network calls of its own; it downloads an image only when a Markdown file
you open links to one on the web. It runs `hc` (to read agents' terminals and send your
notes), `git` (to find a folder's repository), `sh` (to find agents' session files on other
machines) and, where Herdr can't copy, a clipboard tool. It reads `~/.claude/sessions` and `~/.claude/projects` (Claude Code),
`~/.pi/agent/sessions` (Pi) and the files of the repository you open. It writes only under
`<Herdr home>/data/redpen/` (notes, drafts, image copies); the Pi extension writes one small
file per Pi process under `~/.local/state/redpen/pi/`.

## Development

```sh
REDPEN_SRC=$PWD sh install.sh          # build this checkout and install it
$env:REDPEN_SRC = $PWD; ./install.ps1  # the same on Windows (PowerShell)
cargo test && node --test test/*.test.mjs        # engine and mod tests
```

The mods hot-reload when the installer copies them. `RECIPE.md` describes the whole mod
for an agent building it from scratch. The pictures in this README are rebuilt by
[`tools/screenshots/`](tools/screenshots/README.md) in a throwaway Herdr window.

## License

MIT. File icons from [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme)
(MIT, recoloured to the theme), interface icons from [Lucide](https://lucide.dev) (ISC); see `mods/redpen/licenses/`.
