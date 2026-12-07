# Redpen

**Mark up your agent's last reply and send the corrections back.** A mod for the
[Herdr](https://herdr.dev) desktop app.

![Redpen](preview.png)

Your agent writes a long answer. You agree with most of it, but not with step 3, and
you have a question about the last paragraph. Instead of retyping quotes into the
prompt, press `cmd-shift-a`: the reply opens as a document, you select the passages
and comment on them, and **Send** hands the agent all your comments as one
numbered message.

## What it does

- Opens the **focused agent's last reply** as rendered Markdown (with no agent pane
  focused, the space's agent).
- **Select any text, write a comment, Add** (`⌘Enter`). The passage is marked in
  red and the comment is listed on the right. Click a comment to edit it, `×` deletes it.
- An optional **overall note** goes at the end.
- **Send** types everything into the agent as its next message. If the agent is
  working or blocked, Redpen asks before sending. **Copy** puts the same text on
  the clipboard instead.
- **Drafts are kept** until you send them, so closing the dialog loses nothing.
- Follows your theme, light or dark. "Red" is your theme's red.

The agent receives one numbered annotation per comment:

```markdown
Feedback on your last reply:

## Annotation 1
Comment on:
> Raised the session TTL from 15 minutes to 24 hours

Keep 15 minutes. Use a refresh token instead of a longer session.

## Overall
Looks good otherwise.
```

### Which agents

| Agent | Where the reply comes from |
|---|---|
| Claude Code | Its session transcript: the real Markdown, exactly as written |
| Any other agent (Codex, pi, …) | The terminal's last 200 lines, shown as plain text |

Works on agents on other machines too (`hc` remote machines), as long as they run
macOS or Linux.

## Install

Requires the Herdr desktop app (`herdr-app`) on macOS or Linux.

**Ask your Herdr agent:**

> Add the mod at github.com/ECaxala/herdr-redpen

**Or run the installer:**

```sh
curl -fsSL https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.sh | sh
```

It copies `mods/redpen/` into your Herdr home (`$HERDR_APP_HOME`, default
`~/.config/herdr-app`) and binds `cmd-shift-a` (`ctrl-shift-a` on Linux) if that key
is free. keys.json is backed up first, and a key you already use is never replaced.
Options go after `sh -s --`:

| Option | |
|---|---|
| `--key <key>` | bind another key, e.g. `--key cmd-alt-r` |
| `--no-key` | leave keys.json alone |
| `--ref <tag>` | install a specific release, e.g. `--ref v0.1.0` |
| `--uninstall` | remove the mod and its key |

**Or by hand:**

```sh
git clone https://github.com/ECaxala/herdr-redpen
cp -R herdr-redpen/mods/redpen ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/redpen
```

Then add `"cmd-shift-a": "mod.open:redpen"` to the `global` section of
`~/.config/herdr-app/keys.json` (see [keys.json](keys.json)).

## Use

| Key | |
|---|---|
| `cmd-shift-a` | open Redpen on the focused agent (or palette: "Redpen") |
| select text | start a comment on it |
| `⌘Enter` | add the comment; with no comment open, send |
| `Esc` | cancel the comment; with none open, close |

## Update

Run the installer again, or ask your agent to update the mod.

## Uninstall

```sh
curl -fsSL https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.sh | sh -s -- --uninstall
```

Or delete `~/.config/herdr-app/mods/redpen` and the `mod.open:redpen` key.

## Privacy

Redpen makes no network calls. It runs `hc` (to read the agent's terminal and send
your comments) and `sh` (to read the Claude Code transcript under `~/.claude` and to
copy to the clipboard). The installer downloads only this repository.

## Development

```sh
REDPEN_SRC=$PWD sh install.sh    # install from this checkout instead of GitHub
```

The mod hot-reloads when you save. `RECIPE.md` describes the whole mod for an agent
building it from scratch.

## License

MIT
