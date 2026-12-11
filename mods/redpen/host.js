// Where the engine is and how text reaches the clipboard, without Herdr's
// API (engine.js passes it in), so the node tests can run it.

export const ENGINE = "mods/redpen/bin/redpen";

/**
 * Finds the engine for `exec`. On Windows with WSL (`wsl` names the distro),
 * Herdr runs commands in the distro while the app home stays on Windows
 * (`C:\…`): the engine there is the Linux build, reached through the home's
 * path in the distro (`/mnt/c/…`, from wslpath, asked once per home).
 */
export function engineLocator(exec) {
  let known = null; // { home, path }
  return async (home, wsl) => {
    if (!wsl || home.startsWith("/")) return `${home}/${ENGINE}`;
    if (known?.home !== home) {
      const r = await exec("wslpath", ["-u", home]);
      const path = (r.stdout ?? "").trim();
      if (r.code !== 0 || !path.startsWith("/")) {
        throw new Error(`wslpath ${home}: ${((r.stderr || r.stdout) ?? "").trim() || `exited with ${r.code}`}`);
      }
      known = { home, path: path.replace(/\/+$/, "") };
    }
    return `${known.path}/${ENGINE}`;
  };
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
