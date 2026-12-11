// Calls the Redpen engine, `mods/redpen/bin/redpen json <op> …`: one process
// per call, one JSON object back. The engine does the reading, writing and
// sending; the mod only draws. During `herdr-app check` nothing runs.
import { appHome, checking, exec, settings, window, writeTextFile } from "herdr";
import { mkdir } from "fs/promises";
import { copyWith, enginePath, homeLocator, passText } from "./host.js";

const locate = homeLocator(exec);

/** Runs `op` with `args` (`["--key", value, …]`) and `text` (Markdown, notes,
 *  feedback, a query) when the op takes one; resolves with its reply. */
export async function engine(op, args = [], { timeout = 30000, text } = {}) {
  if (checking()) throw new Error("not run during a check");
  const home = appHome();
  const engineHome = await locate(home, settings()?.wsl);
  const write = (path, t) => writeTextFile(path, t, null);
  const tail = text === undefined ? [] : await passText(text, { home, engineHome, write, mkdir });
  const windows = window()?.platform === "windows" && !engineHome.startsWith("/");
  const r = await exec(enginePath(engineHome, windows), ["json", op, ...args, ...tail], { timeout });
  let reply = null;
  try { reply = JSON.parse(r.stdout); } catch { /* reported below */ }
  if (r.code !== 0 || !reply || reply.error) {
    throw new Error(reply?.error ?? (r.stderr || r.stdout || `redpen exited with ${r.code}`).trim());
  }
  return reply;
}

/** Puts text on the clipboard (Herdr's, so also from WSL). */
export const copyText = (text, cx) => copyWith(cx, text, (t) => engine("copy", [], { text: t }));

export const errorText = (e) => String(e?.message ?? e).replace(/^Error: /, "");
