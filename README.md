# Redpen

**Mark up your agents' replies and your repository's files, then send the notes back.**
A mod for the [Herdr](https://herdr.dev) desktop app.

![Redpen](preview.png)

Your agent wrote a plan, an answer or a file. You agree with most of it, but not with
step 3, you want step 5 gone, and you have a question about the last paragraph. Instead
of retyping quotes into the prompt, open Redpen: select the passages, mark them, and
**Send** hands the agent all your notes as one numbered message.

## What it does

Redpen opens as a tab of its own, one per space, with two modes:

- **Replies** (`cmd-shift-a`): the space's agents on the left, the last 25 replies of the
  chosen one below, the reply as a document in the middle.
- **Files** (`cmd-alt-a`): the repository's file tree on the left (with file-type icons),
  the file in the middle. Use **Source** / **Preview** in the document header (or press `o`)
  to switch a Markdown file between raw text and rendered Markdown. You can annotate in
  either view, and the same notes appear in both. Source lines with no rendered content
  are still available from the Notes pane. Code is shown with syntax colours for about 200 languages.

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
| anywhere | `3` document · `4` notes · `t` choose the agent · `S` send · `A` send all again · `Y` copy · `O` overall note · `R` new round · `r` reload · `cmd-p` find a file · hold `?` keys · `q` back to your tab |
| lists | `m` replies/files · `Tab` agents/replies (left pane) · `j`/`k` · `gg`/`G` · `ctrl-d`/`ctrl-u` · `enter` open · `h`/`l` close/open folder · `/` find a file · `.` hidden files |
| document | `j`/`k` block or line · `{`/`}` heading or paragraph · `/` search, `n`/`N` · `c` comment · `a` looks good · `d` delete · `F` file note · `o` rendered/source · `v` select · `V` select lines |
| selecting | `h j k l w b e 0 $` move · `c` `a` `d` mark · `y` copy · `esc` cancel |
| notes `[4]` | `j`/`k` · `enter` go to · `e` edit · `x` remove |
| comment editor | `enter` save to the review · `shift-enter` new line · `esc` cancel |

Every key can be changed in `~/.config/redpen/config.toml`:

```toml
replies = 25              # how many replies to list

[keys]
send = "ctrl-s"           # one key
down = ["j", "down"]      # or several
top = "g g"               # a sequence
```

Looks follow the Herdr layout's theme; three settings change them:

```toml
icons = "theme"           # file icons in the theme's colours; "original" (Material's) or "mono"
code_blocks = "color"     # code blocks in Markdown coloured like code; "plain" keeps them as text

[colors]                  # a token class's colour: a theme colour or #rrggbb
keyword = "ansi1"         # plain, keyword, string, comment, function, type, number, constant,
comment = "#7f849c"       # operator, punctuation, tag, attr, variable, heading
```

Action names are in [`mods/redpen/keymap.js`](mods/redpen/keymap.js); `?` shows the keys
in force and any mistake in the file. Herdr's own key commands also reach Redpen:
`"mod:redpen": { "ctrl-s": "redpen.send" }` in `keys.json`, or
`herdr-app do redpen.key:j` from a shell.

### Which agents

| Agent | Replies come from |
|---|---|
| Claude Code | its session file, found exactly through the agent's process |
| Pi | its session file, found exactly through Redpen's Pi extension (installed with Redpen when Pi is on the machine); without it, the newest session in the agent's folder (marked *guessed*) |
| any other agent | the terminal's recent text, as one reply |

## Install

Requires the Herdr desktop app on macOS or Linux.

**Ask your Herdr agent:**

> Add the mod at github.com/ECaxala/herdr-redpen

**Or run the installer:**

```sh
curl -fsSL https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.sh | sh
```

It downloads the release for your machine (the mods and the `redpen` engine), copies
`mods/redpen*` into your Herdr home (`$HERDR_APP_HOME`, default `~/.config/herdr-app`)
and binds `cmd-shift-a` and `cmd-alt-a` (`ctrl-shift-a`, `ctrl-alt-a` on Linux) if those
keys are free. keys.json is backed up first, and a key you already use is never replaced.
Options go after `sh -s --`:

| Option | |
|---|---|
| `--key <key>` | key for replies, e.g. `--key cmd-alt-r` |
| `--files-key <key>` | key for files |
| `--no-key` | leave keys.json alone |
| `--no-pi` | don't install the Pi extension (see below) |
| `--ref <tag>` | install a specific release, e.g. `--ref v0.3.0` |
| `--uninstall` | remove the mods, their keys and the Pi extension |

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
notes), `git` (to find a folder's repository), `sh` (to find agents' session files) and a
clipboard tool. It reads `~/.claude/sessions` and `~/.claude/projects` (Claude Code),
`~/.pi/agent/sessions` (Pi) and the files of the repository you open. It writes only under
`<Herdr home>/data/redpen/` (notes, drafts, image copies); the Pi extension writes one small
file per Pi process under `~/.local/state/redpen/pi/`.

## Development

```sh
REDPEN_SRC=$PWD sh install.sh          # build this checkout and install it
cargo test && node --test test/*.test.mjs        # engine and mod tests
```

The mods hot-reload when the installer copies them. `RECIPE.md` describes the whole mod
for an agent building it from scratch.

## License

MIT. File icons from [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme)
(MIT, recoloured to the theme), interface icons from [Lucide](https://lucide.dev) (ISC); see `mods/redpen/licenses/`.
