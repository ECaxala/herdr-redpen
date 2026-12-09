// Redpen site: themes, hero tilt, a working Redpen playground, hold-? key hints.
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isField = (el) => el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
  const icon = (id, cls = "") => `<svg class="${cls}"><use href="#i-${id}"/></svg>`;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /* ── copy ─────────────────────────────────────────── */
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      const t = Object.assign(document.createElement("textarea"), { value: text });
      document.body.append(t); t.select();
      const ok = document.execCommand("copy"); t.remove(); return ok;
    }
  }
  $$("[data-copy]").forEach((el) => el.addEventListener("click", async () => {
    await copy(el.dataset.copy);
    el.classList.add("copied");
    if (el.classList.contains("copy-btn")) { const old = el.lastChild.textContent; el.lastChild.textContent = "Copied"; setTimeout(() => (el.lastChild.textContent = old), 1600); }
    setTimeout(() => el.classList.remove("copied"), 1600);
  }));

  /* ── reveal on scroll ─────────────────────────────── */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  $$(".reveal, .stage").forEach((el) => {
    const sib = el.parentElement ? [...el.parentElement.children].filter((c) => c.classList.contains("reveal")) : [];
    const idx = sib.indexOf(el);
    if (idx > 0 && sib.length > 2) el.style.setProperty("--d", `${Math.min(idx, 6) * 0.07}s`);
    io.observe(el);
  });
  $$(".scribble path, .circled path").forEach((p) => p.setAttribute("pathLength", "1"));

  /* ── nav ──────────────────────────────────────────── */
  const nav = $(".nav");
  const onScrollNav = () => nav.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", onScrollNav, { passive: true }); onScrollNav();

  /* ── hero tilt: flattens as you scroll, follows the pointer ── */
  const win3d = $("#win3d"), glare = $(".glare");
  let px = 0, py = 0, ticking = false;
  function tilt() {
    ticking = false;
    const p = Math.min(1, Math.max(0, scrollY / (innerHeight * 0.55)));
    const e = 1 - Math.pow(1 - p, 3);
    win3d.style.setProperty("--rx", `${(22 * (1 - e) + py * -3).toFixed(2)}deg`);
    win3d.style.setProperty("--ry", `${(px * 5).toFixed(2)}deg`);
    win3d.style.setProperty("--s", (0.9 + 0.1 * e).toFixed(3));
    glare.style.setProperty("--gx", `${(100 - (px + 1) * 50).toFixed(1)}%`);
  }
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(tilt); } };
  if (!reduced) {
    addEventListener("scroll", queue, { passive: true });
    addEventListener("pointermove", (e) => { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; queue(); }, { passive: true });
    tilt();
  } else {
    win3d.style.setProperty("--rx", "0deg"); win3d.style.setProperty("--s", "1");
  }

  /* ── spotlight cards ──────────────────────────────── */
  $$(".card").forEach((c) => c.addEventListener("pointermove", (e) => {
    const r = c.getBoundingClientRect();
    c.style.setProperty("--mx", `${e.clientX - r.left}px`);
    c.style.setProperty("--my", `${e.clientY - r.top}px`);
  }));

  /* ── themes ───────────────────────────────────────── */
  const THEMES = ["rose-pine", "tokyo-night", "catppuccin-mocha", "catppuccin-latte", "rose-pine-dawn", "tokyo-night-day"];
  const NAMES = { "rose-pine": "Rosé Pine", "tokyo-night": "Tokyo Night", "catppuccin-mocha": "Catppuccin Mocha", "catppuccin-latte": "Catppuccin Latte", "rose-pine-dawn": "Rosé Pine Dawn", "tokyo-night-day": "Tokyo Night Day" };
  const img1 = $("#themeImg"), img2 = $("#themeImg2");
  function setTheme(t, { save = true } = {}) {
    if (!THEMES.includes(t)) return;
    document.documentElement.dataset.theme = t;
    $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    $$("#themePills button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    const src = `img/themes/${t}.webp`;
    if (!img1.src.endsWith(src)) {
      img2.onload = () => {
        img2.classList.add("on");
        setTimeout(() => { img1.src = src; img1.alt = `Redpen in the ${NAMES[t]} theme`; img2.classList.remove("on"); }, 520);
      };
      img2.src = src;
    }
    if (save) try { localStorage.setItem("redpen-theme", t); } catch {}
  }
  $$("#themePills button").forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.t)));
  try { const saved = localStorage.getItem("redpen-theme"); if (saved) setTheme(saved, { save: false }); } catch {}
  const nextTheme = () => setTheme(THEMES[(THEMES.indexOf(document.documentElement.dataset.theme) + 1) % THEMES.length]);

  /* ── install tabs + typing ────────────────────────── */
  $$(".itabs button").forEach((b) => b.addEventListener("click", () => {
    $$(".itabs button").forEach((x) => x.classList.toggle("on", x === b));
    $$(".ipanel").forEach((p) => p.classList.toggle("on", p.dataset.panel === b.dataset.tab));
  }));
  const typed = $(".typed");
  new IntersectionObserver(async (es, o) => {
    if (!es[0].isIntersecting) return; o.disconnect();
    const s = typed.dataset.text;
    if (reduced) { typed.textContent = s; return; }
    for (let i = 1; i <= s.length; i++) { typed.textContent = s.slice(0, i); await sleep(28 + Math.random() * 40); }
  }, { threshold: 0.6 }).observe(typed);

  /* ── flow video ───────────────────────────────────── */
  const video = $("#flowVideo"), steps = $$(".flow-steps li");
  new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { video.preload = "auto"; video.play().catch(() => {}); } else video.pause();
  }), { threshold: 0.35 }).observe(video);
  video.addEventListener("timeupdate", () => {
    if (!video.duration) return;
    const i = Math.min(3, Math.floor((video.currentTime / video.duration) * 4));
    steps.forEach((s, j) => s.classList.toggle("on", j === i));
  });

  /* ── GitHub: stars and latest release ─────────────── */
  fetch("https://api.github.com/repos/ECaxala/herdr-redpen").then((r) => r.ok && r.json()).then((d) => {
    if (d && d.stargazers_count > 0) { const s = $("#stars"); s.textContent = `★ ${d.stargazers_count}`; s.hidden = false; }
  }).catch(() => {});
  fetch("https://api.github.com/repos/ECaxala/herdr-redpen/releases/latest").then((r) => r.ok && r.json()).then((d) => {
    if (d && d.tag_name) $("#version").textContent = d.tag_name;
  }).catch(() => {});

  /* ══════════════════════════════════════════════════
     The playground: a small, honest Redpen.
     ══════════════════════════════════════════════════ */
  const pg = $("#pg"), doc = $("#pgDoc"), wrap = $(".pg-doc-wrap"), selbar = $("#pgSelbar");
  const list = $("#pgList"), empty = $("#pgEmpty"), count = $("#pgCount"), sendBtn = $("#pgSend");
  const overall = $("#pgOverall"), menu = $("#pgMenu"), toastEl = $("#toast");
  const term = $("#pgTerm"), termOut = $("#pgTermOut");
  const blocks = $$(".b", doc);
  const HL = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight !== "undefined";
  const KIND = {
    comment: { word: "Comment", label: "Comment", icon: "pen", cls: "y" },
    approve: { word: "Looks good", label: "Looks good", icon: "check", cls: "g" },
    strike: { word: "Delete this", label: "Delete", icon: "strike", cls: "r" },
  };
  const TARGETS = { claude: "Claude Code · 1", pi: "Pi · 3", clip: "the clipboard" };
  let marks = [], cur = -1, seq = 0, target = "claude", composing = null, selected = null, demoRunning = false;

  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add("on");
    clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove("on"), 2200);
  }

  const docRange = () => {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed) return null;
    const r = s.getRangeAt(0);
    return doc.contains(r.commonAncestorContainer) ? r.cloneRange() : null;
  };
  const blockRange = (b) => { const r = document.createRange(); r.selectNodeContents(b); return r; };
  const quoteOf = (r) => r.toString().replace(/\s+/g, " ").trim();
  const blocksOf = (r) => blocks.filter((b) => r.intersectsNode(b) && quoteOf(rangeIn(r, b)));
  function rangeIn(r, b) { // the part of r inside block b
    const x = blockRange(b);
    if (r.compareBoundaryPoints(Range.START_TO_START, x) > 0) x.setStart(r.startContainer, r.startOffset);
    if (r.compareBoundaryPoints(Range.END_TO_END, x) < 0) x.setEnd(r.endContainer, r.endOffset);
    return x;
  }

  function placeSelbar(r) {
    const rects = r.getClientRects(); if (!rects.length) return hideSelbar();
    const first = rects[0], w = wrap.getBoundingClientRect();
    selbar.hidden = false;
    const bw = selbar.offsetWidth;
    let left = first.left - w.left + Math.min(first.width, 260) / 2 - bw / 2;
    left = Math.max(8, Math.min(left, w.width - bw - 8));
    let top = first.top - w.top - selbar.offsetHeight - 8;
    if (top < 90) top = rects[rects.length - 1].bottom - w.top + 8;
    selbar.style.left = `${left}px`; selbar.style.top = `${top}px`;
  }
  const hideSelbar = () => { selbar.hidden = true; };

  doc.addEventListener("mouseup", () => setTimeout(() => {
    if (composing || demoRunning) return;
    const r = docRange(); r ? placeSelbar(r) : hideSelbar();
  }, 0));
  document.addEventListener("selectionchange", () => {
    if (!selbar.hidden && !docRange() && !demoRunning) hideSelbar();
  });
  doc.addEventListener("scroll", () => { const r = docRange(); if (r && !selbar.hidden) placeSelbar(r); }, { passive: true });
  $$("button", selbar).forEach((b) => {
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => mark(b.dataset.mark));
  });

  /** Mark the selection, or the block under the cursor. */
  function mark(kind, r = docRange()) {
    if (!r && cur >= 0) r = blockRange(blocks[cur]);
    if (!r || !quoteOf(r)) { toast("Select some text first, or move to a block with j / k"); return; }
    const bs = blocksOf(r); if (!bs.length) return;
    hideSelbar(); getSelection().removeAllRanges();
    if (kind === "comment") return openComposer(r, bs);
    add({ kind, range: r, quote: quoteOf(r), text: "", blocks: bs });
  }

  function add(m) {
    m.id = ++seq; marks.push(m); selected = m.id;
    render();
  }

  function openComposer(r, bs, preset) {
    closeComposer();
    const box = document.createElement("div");
    box.className = "composer";
    box.innerHTML = `<div class="composer-h">${icon("pen")}Comment</div>
      <textarea rows="1" placeholder="Write a comment…"></textarea>
      <div class="composer-f"><span class="kbd">⇧ enter</span> new line<span class="sp"></span>
      <button class="tbtn sm" data-a="cancel">Cancel <span class="kbd">esc</span></button>
      <button class="tbtn sm solid" data-a="save">Add <span class="kbd">enter</span></button></div>`;
    bs[bs.length - 1].after(...cardsAfter(bs[bs.length - 1]), box);
    const ta = $("textarea", box);
    const grow = () => { ta.style.height = "auto"; ta.style.height = `${ta.scrollHeight}px`; };
    ta.addEventListener("input", grow);
    ta.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); }
      if (e.key === "Escape") { e.preventDefault(); closeComposer(); doc.focus({ preventScroll: true }); }
    });
    const save = () => {
      const text = ta.value.trim();
      closeComposer();
      add({ kind: "comment", range: r, quote: quoteOf(r), text, blocks: bs });
      if (!demoRunning) doc.focus({ preventScroll: true });
    };
    $('[data-a="save"]', box).addEventListener("click", save);
    $('[data-a="cancel"]', box).addEventListener("click", () => closeComposer());
    composing = { box, ta, r, save };
    if (HL) CSS.highlights.set("rp-pending", new Highlight(r));
    if (!preset) ta.focus({ preventScroll: true });
    scrollToBlock(bs[bs.length - 1], false);
    return composing;
  }
  function cardsAfter(b) { // keep the composer below existing cards of this block
    const out = []; let n = b.nextElementSibling;
    while (n && n.classList.contains("card-note")) { out.push(n); n = n.nextElementSibling; }
    return out;
  }
  function closeComposer() {
    if (!composing) return;
    composing.box.remove(); composing = null;
    if (HL) CSS.highlights.delete("rp-pending");
  }

  function remove(id) {
    marks = marks.filter((m) => m.id !== id);
    if (selected === id) selected = null;
    render();
  }

  const ordered = () => [...marks].sort((a, b) => a.range.compareBoundaryPoints(Range.START_TO_START, b.range) || a.id - b.id);

  function render() {
    // highlights
    if (HL) for (const k of Object.keys(KIND)) {
      const rs = marks.filter((m) => m.kind === k).map((m) => m.range);
      rs.length ? CSS.highlights.set(`rp-${k}`, new Highlight(...rs)) : CSS.highlights.delete(`rp-${k}`);
    }
    // block bars, cards, end marks
    blocks.forEach((b) => b.classList.remove("m-comment", "m-approve", "m-strike"));
    $$(".card-note, .endmark", doc).forEach((n) => n.remove());
    const os = ordered();
    for (const m of os) {
      m.blocks.forEach((b) => b.classList.add(`m-${m.kind}`));
      const last = m.blocks[m.blocks.length - 1];
      if (m.kind === "comment" || m.text) {
        const c = document.createElement("div");
        c.className = "card-note"; c.dataset.id = m.id;
        c.innerHTML = `${icon(KIND[m.kind].icon, KIND[m.kind].cls)}<p>${esc(m.text || KIND[m.kind].label)}</p><button class="iconbtn" aria-label="Remove note">${icon("x")}</button>`;
        $("button", c).addEventListener("click", () => remove(m.id));
        const after = cardsAfter(last);
        (after[after.length - 1] || last).after(c);
      } else if (!last.querySelector(".endmark")) {
        last.insertAdjacentHTML("beforeend", icon(KIND[m.kind].icon, `endmark ${KIND[m.kind].cls}`));
      }
    }
    // notes list
    $$(".note", list).forEach((n) => n.remove());
    empty.hidden = os.length > 0;
    os.forEach((m, i) => {
      const n = document.createElement("button");
      n.className = "note" + (m.id === selected ? " sel" : "");
      n.innerHTML = `<div class="note-h"><b>${i + 1}</b>${icon(KIND[m.kind].icon, KIND[m.kind].cls)}${KIND[m.kind].label}</div>
        <div class="note-q">${esc(m.quote)}</div>${m.text ? `<div class="note-t">${esc(m.text)}</div>` : `<div class="note-t">${KIND[m.kind].label}</div>`}
        <span class="iconbtn" role="button" aria-label="Remove note">${icon("x")}</span>`;
      n.addEventListener("click", (e) => {
        if (e.target.closest(".iconbtn")) return remove(m.id);
        selected = m.id; render(); scrollToBlock(m.blocks[0], true);
      });
      list.append(n);
    });
    const total = os.length + (overall.value.trim() ? 1 : 0);
    count.textContent = `Notes · ${os.length}`;
    $("#pgClear").hidden = !os.length;
    sendBtn.disabled = total === 0;
    $("span", sendBtn).textContent = total ? `Send ${total}` : "Send";
    const sel = $(".note.sel", list); if (sel) sel.scrollIntoView({ block: "nearest" });
  }

  function scrollToBlock(b, flash) {
    const top = b.offsetTop - 60;
    if (top < doc.scrollTop || b.offsetTop + b.offsetHeight + 160 > doc.scrollTop + doc.clientHeight) doc.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
    if (flash) { b.classList.remove("flash"); void b.offsetWidth; b.classList.add("flash"); }
  }

  function setCur(i) {
    cur = Math.max(0, Math.min(blocks.length - 1, i));
    blocks.forEach((b, j) => b.classList.toggle("cur", j === cur));
    doc.classList.add("kb");
    scrollToBlock(blocks[cur], false);
  }
  doc.addEventListener("click", (e) => {
    const b = e.target.closest(".b"); if (!b) return;
    cur = blocks.indexOf(b); blocks.forEach((x, j) => x.classList.toggle("cur", j === cur));
  });
  doc.addEventListener("blur", () => doc.classList.remove("kb"));

  overall.addEventListener("input", render);
  overall.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") doc.focus({ preventScroll: true }); });
  $("#pgClear").addEventListener("click", (e) => {
    const b = e.currentTarget;
    if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = "Sure? Click again"; setTimeout(() => { b.classList.remove("armed"); b.textContent = "Clear all"; }, 2500); return; }
    b.classList.remove("armed"); b.textContent = "Clear all";
    marks = []; overall.value = ""; render();
  });

  /* target menu */
  const toggleMenu = (open = menu.hidden) => { menu.hidden = !open; };
  $("#pgTarget").addEventListener("click", (e) => { e.stopPropagation(); toggleMenu(); });
  $$("button", menu).forEach((b) => {
    b.classList.toggle("on", b.dataset.target === target);
    b.addEventListener("click", () => {
      target = b.dataset.target; $("#pgTargetName").textContent = TARGETS[target];
      $$("button", menu).forEach((x) => x.classList.toggle("on", x === b));
      toggleMenu(false);
    });
  });
  document.addEventListener("click", (e) => { if (!menu.hidden && !e.target.closest(".target")) toggleMenu(false); });

  /* feedback: the same format the real Redpen sends */
  function feedback() {
    const parts = ['Redpen feedback on your reply from 08:00 PM to "Now read docs/plan.md and plan passkey sign-in":'];
    ordered().forEach((m, i) => {
      const p = [`${i + 1}. ${KIND[m.kind].word}:`, m.quote.split("\n").map((l) => `> ${l}`).join("\n")];
      if (m.text) p.push(m.text);
      parts.push(p.join("\n"));
    });
    if (overall.value.trim()) parts.push(`Overall:\n${overall.value.trim()}`);
    return parts.join("\n\n");
  }

  $("#pgCopy").addEventListener("click", doCopy);
  async function doCopy() {
    if (!marks.length && !overall.value.trim()) return toast("Nothing to copy yet");
    await copy(feedback()); toast("Feedback copied to the clipboard");
  }
  sendBtn.addEventListener("click", send);

  async function send() {
    if (!marks.length && !overall.value.trim()) return toast("Nothing to send yet: mark something first");
    if (target === "clip") return doCopy();
    const text = feedback(), n = marks.length + (overall.value.trim() ? 1 : 0);
    const agent = target === "pi" ? "Pi" : "Claude Code";
    const sum = ordered().map((m, i) => ({ i: i + 1, m }));
    const note = overall.value.trim();
    marks = []; overall.value = ""; closeComposer(); render();
    $("#pgTermName").textContent = agent;
    term.hidden = false; termOut.textContent = "";
    toast(`Sent ${n} note${n > 1 ? "s" : ""} to ${agent}`);
    const tabDot = $$(".pg-tab")[target === "pi" ? 2 : 0].querySelector(".sdot");
    const u = document.createElement("span"); u.className = "u"; termOut.append(u);
    const step = reduced ? text.length : 6;
    for (let i = 0; i < text.length; i += step) { u.textContent = "> " + text.slice(0, i + step); termOut.scrollTop = 1e9; await sleep(10); }
    tabDot.className = "sdot working";
    const th = document.createElement("span"); th.className = "th"; termOut.append("\n\n", th);
    const frames = ["✻", "✶", "✳", "✢", "·", "✢", "✳", "✶"];
    for (let k = 0; k < 18; k++) { th.textContent = `${frames[k % frames.length]} Reading your notes… (${(k * 0.1).toFixed(1)}s)`; termOut.scrollTop = 1e9; await sleep(90); }
    th.remove();
    const lines = [`<span class="a"><b>⏺</b> Got ${n} note${n > 1 ? "s" : ""}. Revising the plan:</span>`];
    for (const { i, m } of sum) {
      const q = m.quote.length > 48 ? m.quote.slice(0, 47) + "…" : m.quote;
      const verb = m.kind === "strike" ? "removed" : m.kind === "approve" ? "kept as is" : "changed as you asked";
      lines.push(`  <span class="dim">⎿</span> ${i}. “${esc(q)}”: <span class="ok">${verb}</span>`);
    }
    if (note) lines.push(`  <span class="dim">⎿</span> Overall: <span class="ok">noted</span>`);
    lines.push("", `<span class="a"><b>⏺</b> Update(docs/plan.md)</span>`, `  <span class="dim">⎿</span> <span class="ok">Updated docs/plan.md with ${sum.length + (note ? 1 : 0)} changes</span>`);
    for (const l of lines) { termOut.insertAdjacentHTML("beforeend", "\n" + l); termOut.scrollTop = 1e9; await sleep(reduced ? 0 : 160); }
    tabDot.className = "sdot done";
  }
  $("#pgTermClose").addEventListener("click", () => { term.hidden = true; doc.focus({ preventScroll: true }); });

  /* keys inside the playground */
  pg.addEventListener("keydown", (e) => {
    if (isField(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key; let used = true;
    if (k === "j" || k === "ArrowDown") setCur(cur + 1);
    else if (k === "k" || k === "ArrowUp") setCur(cur < 0 ? 0 : cur - 1);
    else if (k === "c") mark("comment");
    else if (k === "a") mark("approve");
    else if (k === "d") mark("strike");
    else if (k === "v" && cur >= 0) { const s = getSelection(); s.removeAllRanges(); s.addRange(blockRange(blocks[cur])); placeSelbar(blockRange(blocks[cur])); }
    else if (k === "x") {
      const m = selected ? marks.find((x) => x.id === selected) : cur >= 0 ? [...marks].reverse().find((x) => x.blocks.includes(blocks[cur])) : null;
      m ? remove(m.id) : toast("Pick a note to remove");
    }
    else if (k === "S") send();
    else if (k === "Y") doCopy();
    else if (k === "t") toggleMenu();
    else if (k === "O") { overall.focus(); }
    else if (k === "Escape") { getSelection().removeAllRanges(); hideSelbar(); toggleMenu(false); if (!term.hidden) term.hidden = true; }
    else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); }
  });

  /* the "Show me" demo: the same moves a person would make */
  function findRange(bi, needle) {
    const b = blocks[bi], walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    let n; while ((n = walker.nextNode())) {
      const at = n.data.indexOf(needle);
      if (at >= 0) { const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + needle.length); return r; }
    }
    return blockRange(b);
  }
  async function pressBtn(kind) {
    const b = $(`[data-mark="${kind}"]`, selbar);
    b.style.background = "var(--raised)"; await sleep(320); b.style.background = "";
  }
  async function demoStep(bi, needle, kind, text) {
    const r = needle ? findRange(bi, needle) : blockRange(blocks[bi]);
    scrollToBlock(blocks[bi], false); await sleep(450);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    placeSelbar(r); await sleep(650); await pressBtn(kind);
    hideSelbar(); s.removeAllRanges();
    if (kind !== "comment") { add({ kind, range: r, quote: quoteOf(r), text: "", blocks: blocksOf(r) }); await sleep(500); return; }
    const c = openComposer(r, blocksOf(r), true);
    for (let i = 1; i <= text.length; i++) { c.ta.value = text.slice(0, i); c.ta.dispatchEvent(new Event("input")); await sleep(reduced ? 0 : 18); }
    await sleep(350); c.save(); await sleep(400);
  }
  $("#pgDemo").addEventListener("click", async () => {
    if (demoRunning) return; demoRunning = true;
    try {
      await demoStep(0, "so I dropped both", "comment", "Keep step 3: passkey logins get 24-hour sessions. That's the point of the plan.");
      await demoStep(2, "Add a migration under the db layer", "approve");
      await demoStep(4, "single-use challenge storage", "comment", "Use Redis with a 5-minute TTL instead of a new table.");
      await demoStep(5, null, "strike");
      doc.scrollTo({ top: 0, behavior: "smooth" });
      sendBtn.animate([{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 600, iterations: 2 });
      toast("Now press Send (or S)");
    } finally { demoRunning = false; }
  });

  render();

  /* ── global keys: hold ? for hints, t theme, i install, p playground ── */
  const keysToggle = $("#keysToggle");
  const showKeys = (on) => document.body.classList.toggle("show-keys", on);
  keysToggle.addEventListener("click", () => showKeys(!document.body.classList.contains("show-keys")));
  addEventListener("keydown", (e) => {
    if (isField(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "?") { showKeys(true); return; }
    if (pg.contains(e.target)) return;
    if (e.key === "t") nextTheme();
    else if (e.key === "i") $("#install").scrollIntoView();
    else if (e.key === "p") { $("#try").scrollIntoView(); setTimeout(() => doc.focus({ preventScroll: true }), 500); }
    else if (e.key === "g") open("https://github.com/ECaxala/herdr-redpen", "_blank", "noopener");
  });
  addEventListener("keyup", (e) => { if (e.key === "?" || e.key === "/" || e.key === "Shift") showKeys(false); });
  addEventListener("blur", () => showKeys(false));
})();
