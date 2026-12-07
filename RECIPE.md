# Redpen

A dialog over the Herdr window that shows the focused agent's last reply as a
document. The person selects passages, writes a comment on each, and sends all the
comments back to the agent as one numbered message, like a reviewer with a red pen.

![Redpen](preview.png)

## What you see

A 960×680 dialog (Herdr's dialog frame), background `popover`:

- **Header**, 44 px, a `border` line beneath it. From left to right: "Redpen" (14.5 px,
  semibold); a dim 12 px line with the agent's name (pane name, else program name), its
  tab name (else space name), "· terminal text" when the reply came from the screen,
  and "· N comments"; a **Reload** button; a dim 11 px hint "⌘Enter add / send · Esc".
- **The reply**, on the left, filling the rest. Background `background`, padding 22×16,
  13.5 px text, scrolls vertically. It is rendered Markdown (headings, lists, code
  blocks) and selectable. Commented passages are tinted with the theme's red, `ansi1`
  at alpha `33`. The passage being commented on is the same red at alpha `66`.
- **The side column**, 320 px, on the right, background `chrome`, with a `border` line
  on its left:
  - Scrolling list, padding 10, gap 8. When there's nothing yet: "Select text in the
    reply to comment on it." (12 px, dim).
  - **Comment box** while commenting: a card with a 1 px `ansi1` border, radius 9,
    background `surface`. It holds "Comment on" (or "Edit comment N on", 11 px, dim),
    the quote (12 px, muted, max 72 px high), a 3-row textarea, and Cancel / Add
    (Save when editing).
  - **Comments**, in reading order. Each card has radius 8 and background `surface`
    (`selected` while being edited, `hover` on hover). It shows the number in `ansi1`
    semibold, the quote on one truncated line (dim, 11.5 px), a `×`, and the comment
    beneath (12.5 px).
  - Bottom section, `border` line above: a 3-row "Overall note (optional)…"
    textarea, a red warning line "<agent> is busy. Send anyway?" when it applies,
    then **Copy** (outlined) and **Send** (filled `solid` / `solid_foreground`).
    Both are disabled (opacity 0.45) when there are no comments and no note.
- Buttons are 28 px high with 12 px horizontal padding, radius 7, and 12.5 px text.
- Messages in place of the reply: "No agent here. Focus an agent's pane and open this
  again.", "Reading the last reply…", or the load error in `blocked` color.

## How it behaves

- Opens with `mod.open {name: "redpen"}`: the suggested key `cmd-shift-a`, or the
  palette entry "Redpen: comment on the agent's last reply".
- **Target agent:** the agent in the focused terminal, else the space's focused agent,
  else the space's first agent. It is fixed when the dialog opens.
- **Agent status** matters only when sending. If the agent is `working` or `blocked`,
  the first Send shows the warning and the button becomes "Send anyway", and the
  second sends with `--force`. `idle` and `done` send at once.
- **Selecting text** in the reply (when the selection settles) opens the comment box
  with that quote and focuses its textarea. A selection that clears, for example when
  clicking into the textarea, keeps the box open.
- **Add** (or `⌘Enter`/`ctrl-Enter`) stores the comment, sorted by position in the
  reply. Comments without a position (selection not mapped to the source) go last.
  Clicking a comment reopens it for editing; `×` deletes it.
- **Esc** cancels the open comment; with none open, it closes the dialog.
  `⌘Enter` with no comment open sends.
- **Send** types the message into the agent (paste plus Enter), shows a success toast
  "Sent to <agent>" and closes. Failures show an error toast and keep everything.
- **Copy** puts the message on the clipboard and shows a toast.
- **Drafts:** comments and the note are saved in `localStorage` under
  `draft:<agent address>` with a hash of the reply. They come back when the same reply
  is opened again and are dropped on Send. Reload re-reads the reply. If the reply
  changed, the old draft no longer applies.
- **Message format:**
  `Feedback on your last reply:`, then for each comment
  `## Annotation N` / `Comment on:` / the quote with `> ` on every line / a blank line /
  the comment, then `## Overall` with the note if there is one. Sections are separated
  by blank lines.

## Built from

- `mods/redpen/mod.json`: `place: "none"`, `overlay: {kind: "dialog", width: 960,
  height: 680}`, `version`, `homepage` (the installer uses this to recognise its own
  folder), and one `palette` entry running `mod.open`.
- `mods/redpen/main.js`: the view. It uses `gpui-kit` `div` and `gpui-base` `v_flex`,
  `h_flex`, `TextView.markdown(...).selectable(true).on_selection_change(...)`,
  `.highlight_range(start, end, color)` once per comment, and
  `TextareaState`/`Textarea`. From `herdr` it uses `agents`, `focused`, `hc`, `exec`,
  `notify`, `props`, `closeOverlay`, `theme` and `checking` (skip loading during
  `herdr-app check`).
- `mods/redpen/reply.js`: finds the reply.
  1. `hc get <address> --json`: if `status.app` is `claude-code`, take `foreground.pid`.
  2. `sh -c 'cat "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/sessions/<pid>.json"'` gives
     `sessionId`.
  3. `tail -n 1500 ~/.claude/projects/*/<sessionId>.jsonl`. Walk the entries
     backwards, skipping `isSidechain`. Collect the `text` blocks of `assistant`
     entries, stopping at an assistant entry with a `tool_use` or at a user prompt
     (string content, or a `text` block rather than a `tool_result`), once some text
     has been collected.
  4. Otherwise, or if that fails: `hc read <address> --lines 200`, wrapped in a
     ```` ```text ```` fence (with backtick runs in the text defused).
  An address `machine/tN` runs these `exec` calls with `on: machine`.
- Send: `hc send [--force] -- <address> <message>`.
- Copy: `sh -c` piping into the first of `pbcopy`, `wl-copy`, `xclip -selection
  clipboard`, or `xsel -ib`.
- `install.sh`:
  1. Downloads `codeload.github.com/ECaxala/herdr-redpen/tar.gz/<ref>`.
  2. Replaces `mods/redpen` only if it is Redpen, judged by the `homepage` in its
     mod.json.
  3. Adds the key to `keys.json` `global` with python3, only when no section binds it,
     after a timestamped backup.
  4. Runs `herdr-app check`.
  It also has `--uninstall`, which removes the folder and its own binding only, and
  `REDPEN_SRC` for a local checkout.

## Watch out

- Herdr's UI font has no `↩` glyph (it drew as "P"), so the buttons use plain words
  and the shortcut lives in the header hint.
- The highlight needs `selection.range`. Selections that don't map to the Markdown
  source still get a comment, but no highlight and no position.
- `TextView` is inside a plain `overflow_y_scrollbar` div, not a virtual list, so the
  textareas beside it work and the whole reply is laid out at once. That's fine for a
  reply, but it would be slow for huge documents.
- Claude Code splits one message into several transcript entries (one per content
  block). Collect text across entries, not per entry.
- Reading a Claude Code session depends on `~/.claude/sessions/<pid>.json` existing,
  which recent Claude Code versions write. Older ones fall back to the screen text.
- The "last reply" is the text after the agent's last tool call in the latest turn.
  Commentary between tool calls is left out on purpose.
- Windows: `exec("sh")` isn't available, so only macOS, Linux and WSL work.
- Writing a key into `keys.json` makes the person's keys file their own (Herdr stops
  upgrading an untouched default file). The installer says the file was backed up.

## Done when

- `herdr-app check mods/redpen` passes.
- With a Claude Code agent focused, `cmd-shift-a` shows its last reply as rendered
  Markdown, matching the final text of its last answer (not earlier commentary).
- With a plain shell or non-Claude agent focused, the dialog shows the terminal's
  recent text with "· terminal text" in the header.
- Selecting a passage opens the comment box with that quote. Add tints the passage
  red and lists the comment. Clicking the comment edits it, and `×` removes it.
- Closing and reopening on the same reply restores the comments.
- Send on an idle agent submits the numbered message in that agent's prompt and
  closes the dialog. On a working agent, it asks first.
- Copy puts the same message on the clipboard.
- `install.sh` run twice installs once and reports the key as already bound. With the
  key taken, it leaves it alone. `--uninstall` removes the folder and only its own key.
