// Redpen for Pi: tells Redpen which session file this Pi process writes.
//
// Redpen (a Herdr mod) annotates an agent's replies. It finds a Pi's replies
// through the process Herdr shows in the terminal; this extension records,
// for that process, the session file and the entry the session is at in
//   ${XDG_STATE_HOME:-~/.local/state}/redpen/pi/<pid>.json
// and removes the record when the session ends. Nothing else is read or sent.
//
// Install: copy to ~/.pi/agent/extensions/ (Redpen's installer does with --pi),
// then /reload in running sessions.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const dir = path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local", "state"), "redpen", "pi");
const file = path.join(dir, `${process.pid}.json`);

function record(ctx: any) {
  try {
    const transcript = ctx.sessionManager.getSessionFile();
    if (!transcript) return forget();
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${file}.${Date.now()}.tmp`;
    const entry = {
      pid: process.pid,
      transcript,
      leaf: ctx.sessionManager.getLeafId() ?? null,
      cwd: ctx.sessionManager.getCwd(),
      updated: Date.now(),
    };
    fs.writeFileSync(tmp, JSON.stringify(entry), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch {
    // Redpen falls back to the folder's newest session.
  }
}

function forget() {
  try {
    fs.rmSync(file, { force: true });
  } catch {
    // Already gone.
  }
}

export default function (pi: any) {
  pi.on("session_start", async (_event: unknown, ctx: any) => record(ctx));
  pi.on("agent_end", async (_event: unknown, ctx: any) => record(ctx));
  pi.on("session_tree", async (_event: unknown, ctx: any) => record(ctx));
  pi.on("session_shutdown", async () => forget());
}
