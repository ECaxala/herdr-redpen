# Screenshots

Rebuilds the README's pictures (`assets/`) and `preview.png` from scratch, in a throwaway Herdr
that has its own herdr-core session and app home: your spaces, agents and settings stay out of
the pictures and untouched.

```sh
tools/screenshots/1-setup.sh     # demo repos + worktrees, the window, Redpen from this checkout, agents
tools/screenshots/2-capture.sh   # drives Redpen and takes the raw shots (~2 min; GIFs: hands off the desktop)
tools/screenshots/3-compose.sh   # tilted hero, sections collage, themes, both GIFs, preview.png
tools/screenshots/4-stop.sh      # close the window, stop the demo core (--clean: delete /tmp/redpen-demo)
```

Needs macOS with a Retina screen (shots are 3200x2000), the Herdr app, `hc`, Claude Code and Pi
(logged in; the agents answer a few prompts), cargo, Xcode Command Line Tools (`swiftc`),
ImageMagick 7 and ffmpeg. For GIF capture, allow the recording shell to use Accessibility and
control System Events in macOS settings. Leave the demo window frontmost while the script types
and drags. To rebuild only the GIFs from existing raw frames, run `tools/screenshots/compose-gifs.sh`.

## What it uses

| | |
|---|---|
| `demo-repo/` | the `lumen` repository (a small session service with a passkey plan) |
| `fixtures/agent-reply.md` | Claude Code's plan; the setup asks Claude to answer with exactly this, so notes fit it |
| `fixtures/reply-notes.json` | the notes on that reply (comment, looks good, comment, delete, overall note) |
| `fixtures/files-review.json` | the files review: notes on `docs/plan.md` and `src/auth/session.ts` |
| `notes.py` | writes those notes into Redpen's data (`data/redpen/drafts`, `reviews`) |
| `lib.sh` | settings and helpers: `k` presses keys in Redpen, `shot` takes a fresh frame |
| `capture-gifs.sh`, `input.swift` | record the comment one keystroke at a time, and drag and click in the demo window |
| `compose-gifs.sh` | adds captions and draws the mouse pointer at the recorded coordinates |

The look comes from your Herdr home (`SETUP_HOME`, default `~/.config/herdr-app`): the layout
`LAYOUT` (default `DEVandro-light`) with the `my-*` mods it uses, and `themes/`. Without that
layout, Herdr's `main` is used. `THEME` (default `rose-pine`) colours the main pictures; the themes
picture also needs `tokyo-night`, `catppuccin-mocha`, `catppuccin-latte`, `rose-pine-dawn` and
`tokyo-night-day` in `themes/`. `DEMO` (default `/tmp/redpen-demo`) is where everything goes.

## Watch out

- A Herdr window that isn't visible (another macOS Space, covered) stops drawing and
  `herdr-app shot` returns an old frame. The demo window is brought to the front first, so `shot`
  takes a plain frame and maximizes and restores the window (it flickers, about 4 s) only when a
  frame comes back identical to the previous one. The stills take about a minute and a half.
- The GIF part types and clicks in the demo window and stops when another app comes to the front
  (a click elsewhere, a Teams notification). Rerun just that part with `FROM=gifs 2-capture.sh`;
  `3-compose.sh` keeps the old GIFs when there are no GIF frames.
- The mouse demo uses coordinates relative to the 16:10 window. If the demo layout or fixture
  changes, check `raw/plan.png` and adjust the gesture coordinates in `capture-gifs.sh`.
- Agents' answers vary. Only the plan reply is fixed; the first Claude answer, Pi's answers and
  Claude's revision at the end of the gif are real.
- The tiles in `3-compose.sh` crop fixed regions of a 2000-wide copy of each shot, laid out for a
  300-point sidebar. If the layout changes, look at `$DEMO/raw` and move the crops.
- `3-compose.sh` also makes the website's pictures (`site/img`): fixed 1440x1024 crops of the raw
  shots, the quick window, and `og.jpg` with the new window pasted under its headline. If the demo
  layout moves, the crop offsets in `3-compose.sh` need adjusting. `flow-poster.webp` and `flow.mp4`
  come from the keyboard GIF and are made by hand.
- The key card (`redpen.help`) wraps its columns in a narrow pane; it isn't pictured yet.
