// Calls the Redpen engine, `mods/redpen/bin/redpen json <op> …`: one process
// per call, one JSON object back. The engine does the reading, writing and
// sending; the mod only draws. During `herdr-app check` nothing runs.
import { appHome, checking, exec } from "herdr";

const bin = () => `${appHome()}/mods/redpen/bin/redpen`;

/** Runs `op` with `args` (`["--key", value, …, "--", text]`); resolves with its reply. */
export async function engine(op, args = [], { timeout = 30000 } = {}) {
  if (checking()) throw new Error("not run during a check");
  const r = await exec(bin(), ["json", op, ...args], { timeout });
  let reply = null;
  try { reply = JSON.parse(r.stdout); } catch { /* reported below */ }
  if (r.code !== 0 || !reply || reply.error) {
    throw new Error(reply?.error ?? (r.stderr || r.stdout || `redpen exited with ${r.code}`).trim());
  }
  return reply;
}

export const errorText = (e) => String(e?.message ?? e).replace(/^Error: /, "");
