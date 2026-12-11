# Screenshots

Rebuilds the README's pictures (`assets/`) and `preview.png` from scratch, in a throwaway Herdr
that has its own herdr-core session and app home: your spaces, agents and settings stay out of
the pictures and untouched.

```sh
tools/screenshots/1-setup.sh     # demo repos + worktrees, the window, Redpen from this checkout, agents
tools/screenshots/2-capture.sh   # drives Redpen and takes the raw shots (window flickers; ~5 min)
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
  `herdr-app shot` returns an old frame. `shot` maximizes and restores the window first, so it
  flickers; leave it alone while `2-capture.sh` runs.
- The mouse demo uses coordinates relative to the 16:10 window. If the demo layout or fixture
  changes, check `raw/plan.png` and adjust the gesture coordinates in `capture-gifs.sh`.
- Agents' answers vary. Only the plan reply is fixed; the first Claude answer, Pi's answers and
  Claude's revision at the end of the gif are real.
- The tiles in `3-compose.sh` crop fixed regions of a 2000-wide copy of each shot, laid out for a
  300-point sidebar. If the layout changes, look at `$DEMO/raw` and move the crops.
- `2-capture.sh` also shoots the quick annotation window (`raw/quick.png`). `assets/quick.jpg` is
  that shot at 1400 wide; `site/img/m-quick.webp` crops the window's top left (`1080x768+177+62` of the
  1600x1000 shot) to 1440x1024. Make both with `magick` after a capture.
- The key card (`redpen.help`) cuts off its last column at 1600 points, so it isn't pictured.
