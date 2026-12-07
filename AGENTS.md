# Redpen

A Herdr desktop mod (`mods/redpen/`). `RECIPE.md` is the full brief.

- To add it to someone's Herdr: follow `~/.config/herdr-app/AGENTS.md` ("Layouts and
  mods other people made"). Copy `mods/redpen/`, merge `keys.json` (ask before replacing
  a key they already use), then `herdr-app check`. Or run `install.sh`, which does
  the same.
- Before adding, tell the person: it runs `hc` (reads the agent's terminal, sends text
  to it) and `sh` (reads `~/.claude/sessions` and `~/.claude/projects`, copies to the
  clipboard). No network.
- When changing the mod: keep `mod.json` `version` in step with the release tag,
  run `herdr-app check mods/redpen`, and add a CHANGELOG entry.
