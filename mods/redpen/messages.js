// Replies mode: [1] the space's agents, [2] the chosen agent's replies.
// Replies come from the engine (`replies --terminal T`), newest first, and
// are kept for a while per agent; `r` reads them again.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents } from "herdr";
import { engine, errorText } from "./engine.js";
import { clock, row, statusDot } from "./ui.js";

const FRESH_MS = 15000;

export const agentName = (a) => a?.pane_name || a?.program?.name || a?.app || a?.address || "agent";

/** The space's agents, in tab and pane order. */
export function spaceAgents(space) {
  return agents().filter((a) => a.space === space).sort((x, y) => x.tab_index - y.tab_index);
}

/** Loads an agent's replies unless fresh ones are cached; resolves with the entry. */
export async function loadReplies(v, address, cx, { force = false } = {}) {
  const have = v.replies.get(address);
  // A load still marked loading after 10 s was cancelled (its pane went away): start over.
  if (have && !force && ((have.loading && Date.now() - have.at < 10000) || (!have.loading && Date.now() - have.at < FRESH_MS))) return have;
  const entry = { loading: true, at: Date.now(), found: have?.found ?? null, error: null };
  v.replies.set(address, entry);
  cx.notify();
  try {
    entry.found = await engine("replies", ["--terminal", address, "--limit", String(v.settings.replies ?? 25)]);
  } catch (e) {
    entry.error = errorText(e);
  }
  entry.loading = false;
  entry.at = Date.now();
  cx.notify();
  return entry;
}

/** A line about where the replies came from, or null when the session is known. */
export function provenance(found) {
  if (!found) return null;
  if (found.discovery === "folder") return "Session guessed: the newest one in the agent's folder.";
  if (found.discovery === "screen") return `Terminal text${found.reason ? `: ${found.reason}` : ""}.`;
  return null;
}

export function agentsBody(v, t) {
  const list = spaceAgents(v.space);
  if (!list.length) return div().p(10).text_size(12).text_color(t.dim).child("No agents in this space.");
  return v_flex().id("agents-scroll").size_full().overflow_y_scrollbar().p(4).gap(1)
    .children(list.map((a, i) => row(`agent-${a.address}`, t, {
      selected: a.address === v.agent,
      cursor: v.focus === 1 && v.listCursor[1] === i,
      onClick: (cx) => { v.listCursor[1] = i; v.chooseAgent(a.address, cx); },
      children: [
        statusDot(a.status, t),
        div().flex_none().text_size(12.5).text_color(t.foreground).child(agentName(a)),
        div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(a.tab_name || ""),
      ],
    })));
}

/** The chosen agent's replies; quick mode passes its own cursor, scroll and pick. */
export function repliesBody(v, t, quick = null) {
  if (!v.agent) return div().p(10).text_size(12).text_color(t.dim).child("Choose an agent.");
  const entry = v.replies.get(v.agent);
  if (!entry || (entry.loading && !entry.found)) return div().p(10).text_size(12).text_color(t.dim).child("Reading its replies…");
  if (entry.error && !entry.found) return div().p(10).text_size(12).text_color(t.blocked).child(entry.error);
  const found = entry.found;
  const note = provenance(found);
  const list = v_flex().id("replies-scroll").size_full().overflow_y_scrollbar().p(4).gap(1);
  return (quick?.scroll ? list.track_scroll(quick.scroll) : list)
    .when(!!note, (e) => e.child(div().px(8).py(4).text_size(11).text_color(t.muted).child(note)))
    .when(!found.replies.length, (e) => e.child(div().p(8).text_size(12).text_color(t.dim).child("No replies yet.")))
    .children(found.replies.map((r, i) => {
      const firstLine = r.markdown.replace(/^[#>*\-\s`]+/gm, "").split("\n").find((l) => l.trim()) ?? "";
      const count = v.draftCounts.get(v.draftKey(v.agent, found, r)) ?? 0;
      return row(`reply-${i}`, t, {
        selected: !quick && v.doc?.reply?.id === r.id && v.doc?.address === v.agent,
        cursor: quick ? quick.cursor === i : v.focus === 2 && v.listCursor[2] === i,
        onClick: (cx) => { if (quick) return quick.onPick(i, cx); v.listCursor[2] = i; v.openReply(v.agent, found, r, cx); },
        children: [v_flex().flex_1().min_w(0).gap(1)
          .child(h_flex().gap(6)
            .child(div().flex_none().text_size(11).text_color(t.dim).child(clock(r.at) || (r.id === "screen" ? "now" : "")))
            .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(r.prompt ? `re: ${r.prompt}` : ""))
            .when(count > 0, (e) => e.child(div().flex_none().text_size(10.5).text_color(t.ansi1).child(String(count)))))
          .child(div().truncate().text_size(12.5).text_color(t.foreground).child(firstLine))],
      });
    }));
}
