// Finds an agent's last reply. Claude Code: the terminal's foreground pid names
// ~/.claude/sessions/<pid>.json, whose sessionId names the transcript
// ~/.claude/projects/*/<sessionId>.jsonl; the reply is the text the agent wrote
// after its last tool call (or the user's last prompt). Any other agent: the
// terminal's recent text, shown as-is.
import { exec, hc } from "herdr";

const TAIL = 1500;
const SCREEN_LINES = 200;

// "vps/t7" runs on vps; "t7" here.
const machineOf = (address) => (address.includes("/") ? address.split("/")[0] : null);

async function sh(script, args, on) {
  const r = await exec("sh", ["-c", script, "sh", ...args], { on, timeout: 15000 });
  return r.code === 0 ? r.stdout : null;
}

/** The text of the last assistant turn, from the end of a transcript. */
export function lastReply(jsonl) {
  const entries = [];
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    try { entries.push(JSON.parse(line)); } catch { /* a cut first line */ }
  }
  const parts = [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.isSidechain) continue;
    const content = e.message?.content;
    if (e.type === "assistant" && Array.isArray(content)) {
      const toolUse = content.some((c) => c.type === "tool_use");
      const texts = content.filter((c) => c.type === "text" && c.text?.trim()).map((c) => c.text);
      if (toolUse && parts.length) break;
      parts.unshift(...texts);
    } else if (e.type === "user" && parts.length) {
      // A tool result sits between a tool call and the text after it; a prompt ends the turn.
      const isPrompt = typeof content === "string" || (Array.isArray(content) && content.some((c) => c.type === "text"));
      if (isPrompt) break;
    }
  }
  return parts.join("\n\n").trim();
}

/** Resolves { markdown, source: "transcript" | "screen" } or throws with a reason. */
export async function loadReply(address) {
  const on = machineOf(address);
  const got = await hc(["get", address, "--json"]);
  if (got.code !== 0) throw new Error((got.stderr || "hc get failed").trim());
  const term = JSON.parse(got.stdout);
  const pid = term.foreground?.pid;
  if (term.status?.app === "claude-code" && pid) {
    const session = await sh('cat "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/sessions/$1.json"', [String(pid)], on);
    const id = session && JSON.parse(session).sessionId;
    if (id) {
      const jsonl = await sh('tail -n "$2" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/projects/*/"$1".jsonl', [id, String(TAIL)], on);
      const markdown = jsonl && lastReply(jsonl);
      if (markdown) return { markdown, source: "transcript" };
    }
  }
  const read = await hc(["read", address, "--lines", String(SCREEN_LINES)]);
  if (read.code !== 0) throw new Error((read.stderr || "hc read failed").trim());
  const text = read.stdout.replace(/\s+$/, "");
  if (!text) throw new Error("The terminal shows no text.");
  return { markdown: "```text\n" + text.replace(/```/g, "ˋˋˋ") + "\n```", source: "screen" };
}
