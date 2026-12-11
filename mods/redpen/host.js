// Where the engine is and how text reaches the clipboard, without Herdr's
// API (engine.js passes it in), so the node tests can run it.

export const ENGINE = "mods/redpen/bin/redpen";

/**
 * Finds the app home as the engine sees it. On Windows with WSL (`wsl` names
 * the distro), Herdr runs commands in the distro while the app home stays on
 * Windows (`C:\…`): the engine there is the Linux build, reached through the
 * home's path in the distro (`/mnt/c/…`, from wslpath, asked once per home).
 */
export function homeLocator(exec) {
  let known = null; // { home, path }
  return async (home, wsl) => {
    if (!wsl || home.startsWith("/")) return home;
    if (known?.home !== home) {
      const r = await exec("wslpath", ["-u", home]);
      const path = (r.stdout ?? "").trim();
      if (r.code !== 0 || !path.startsWith("/")) {
        throw new Error(`wslpath ${home}: ${((r.stderr || r.stdout) ?? "").trim() || `exited with ${r.code}`}`);
      }
      known = { home, path: path.replace(/\/+$/, "") };
    }
    return known.path;
  };
}

/**
 * The engine in `engineHome`: `…/mods/redpen/bin/redpen`, or on Windows without
 * WSL `…\\mods\\redpen\\bin\\redpen.exe` (with the home's own separator).
 */
export function enginePath(engineHome, windows) {
  if (!windows) return `${engineHome}/${ENGINE}`;
  const sep = engineHome.includes("\\") ? "\\" : "/";
  return [engineHome.replace(/[\\/]+$/, ""), ...ENGINE.split("/")].join(sep) + ".exe";
}

/** Finds the engine for `exec` (see homeLocator); `platform` is `window()?.platform`. */
export function engineLocator(exec) {
  const locate = homeLocator(exec);
  return async (home, wsl, platform) => {
    const engineHome = await locate(home, wsl);
    return enginePath(engineHome, platform === "windows" && !engineHome.startsWith("/"));
  };
}

/** Texts longer than this go to the engine in a file, not on the command line. */
export const TEXT_ARG_MAX = 8000;
/** Where those files go, in the app home; the engine reads and deletes them. */
export const INBOX = "data/redpen/in";

/**
 * The engine's arguments for `text`: `["--", text]`, or, for a long text,
 * `["--text-file", path]` after writing it to the inbox (Windows caps a
 * command line at 32 767 characters). `home` is the app's path, `engineHome`
 * the same folder as the engine sees it (they differ in WSL).
 */
export async function passText(text, { home, engineHome, write, mkdir, name }) {
  if (text.length <= TEXT_ARG_MAX) return ["--", text];
  const file = name ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.txt`;
  await mkdir(`${home}/${INBOX}`, { recursive: true });
  await write(`${home}/${INBOX}/${file}`, text);
  return ["--text-file", `${engineHome}/${INBOX}/${file}`];
}

/** Puts text on the clipboard of the computer Herdr shows on (also from WSL),
 *  through the app; `fallback` (the engine's clipboard tools) only where the app can't. */
export async function copyWith(cx, text, fallback) {
  if (typeof cx?.write_to_clipboard === "function") {
    cx.write_to_clipboard(text);
    return;
  }
  await fallback(text);
}
