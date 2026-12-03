/* V1 Revision: vanilla JS, hash router, offline (see sw.js). */
(() => {
  const C = window.CONTENT, S = window.STUDY;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const app = $("#app");

  // ------------------------------------------------------------ storage
  const KEY = "v1rev:v1";
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { store = {}; }
  store.boxes ||= {}; store.ex ||= {}; store.drills ||= {}; store.hunts ||= {}; store.quiz ||= { best: 0, answered: 0, right: 0, wrongIds: [] };
  store.days ||= [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
  const today = new Date().toISOString().slice(0, 10);
  if (!store.days.includes(today)) { store.days.push(today); save(); }

  // ------------------------------------------------------------ theme
  const applyTheme = () => { if (store.theme) document.documentElement.dataset.theme = store.theme; else delete document.documentElement.dataset.theme; };
  applyTheme();
  $("#themeBtn").onclick = () => {
    const dark = store.theme ? store.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    store.theme = dark ? "light" : "dark"; save(); applyTheme();
  };

  // ------------------------------------------------------------ utils
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inline = (s) => marked.parseInline(String(s));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60);
  const toast = (msg) => { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 1600); };
  const confetti = (n = 28) => {
    const em = ["🎉", "✨", "🟣", "🔥", "⭐", "🎧"];
    for (let i = 0; i < n; i++) {
      const d = document.createElement("div"); d.className = "confetti"; d.textContent = em[i % em.length];
      d.style.left = Math.random() * 100 + "vw"; d.style.animationDuration = 1.6 + Math.random() * 1.4 + "s"; d.style.animationDelay = Math.random() * .3 + "s";
      document.body.appendChild(d); setTimeout(() => d.remove(), 3500);
    }
  };
  const sheet = (html) => {
    const s = $("#sheet"); $("#sheetCard").innerHTML = '<div class="grab"></div>' + html; s.hidden = false;
    s.onclick = (e) => { if (e.target === s || e.target.closest("[data-close]")) s.hidden = true; };
  };
  const closeSheet = () => ($("#sheet").hidden = true);

  // ------------------------------------------------------------ python highlighter
  const KW = "def|class|return|if|elif|else|for|while|in|not|and|or|is|None|True|False|import|from|as|with|try|except|finally|raise|lambda|yield|async|await|pass|break|continue|global|nonlocal|del|assert";
  const BI = "len|range|print|list|dict|set|tuple|int|str|float|bool|sorted|min|max|sum|enumerate|zip|isinstance|super|map|filter|any|all|next|iter|open|type|repr|reversed|abs|round|hash|callable|frozenset|bytes";
  const RE = new RegExp(
    String.raw`(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|[rbfRBF]{0,2}"(?:\\.|[^"\\\n])*"|[rbfRBF]{0,2}'(?:\\.|[^'\\\n])*')|(@[\w.]+)|\b(${KW})\b|\b(self|cls)\b|\b(${BI})(?=\()|\b(\d[\d_]*(?:\.\d+)?(?:e[-+]?\d+)?)\b`, "g");
  function hl(code) {
    let out = "", last = 0, m;
    RE.lastIndex = 0;
    while ((m = RE.exec(code))) {
      out += esc(code.slice(last, m.index));
      const cls = m[1] ? "com" : m[2] ? "str" : m[3] ? "dec" : m[4] ? "kw" : m[5] ? "self" : m[6] ? "fn" : "num";
      out += `<span class="tok-${cls}">${esc(m[0])}</span>`;
      last = RE.lastIndex;
    }
    return out + esc(code.slice(last));
  }
  // split highlighted html into lines, re-opening spans that cross line breaks
  function hlLines(code) {
    const lines = hl(code).split("\n"), out = [];
    let open = null;
    for (let l of lines) {
      if (open) l = open + l;
      open = null;
      const opens = [...l.matchAll(/<span class="tok-\w+">/g)], closes = (l.match(/<\/span>/g) || []).length;
      if (opens.length > closes) { open = opens[opens.length - 1][0]; l += "</span>"; }
      out.push(l);
    }
    return out;
  }
  const codeBlock = (code) => `<div class="code"><pre><code>${hl(code)}</code></pre></div>`;
  const looksPy = (s) => /\b(def|import|return|print|for|class|lambda|self)\b|>>>|^\s*#/.test(s);

  function renderMd(md) {
    const div = document.createElement("div");
    div.className = "md";
    div.innerHTML = marked.parse(md);
    $$("pre code", div).forEach((c) => {
      const lang = (c.className.match(/language-(\w+)/) || [])[1];
      if (lang === "python" || lang === "py" || (!lang && looksPy(c.textContent))) c.innerHTML = hl(c.textContent);
    });
    $$("table", div).forEach((t) => { const w = document.createElement("div"); w.className = "table-wrap"; t.replaceWith(w); w.appendChild(t); });
    const used = {};
    $$("h1,h2,h3", div).forEach((h) => { let s = slug(h.textContent) || "s"; if (used[s]) s += "-" + ++used[s]; else used[s] = 1; h.id = s; });
    return div;
  }

  // ------------------------------------------------------------ data helpers
  const allCards = S.decks.flatMap((d) => d.cards.map((c, i) => ({ id: `${d.id}:${i}`, deck: d, q: c[0], a: c[1] })));
  const box = (id) => store.boxes[id] || 0;
  const mastered = (cards) => cards.filter((c) => box(c.id) >= 3).length;
  const exById = Object.fromEntries(S.exercises.map((e) => [e.id, e]));
  const huntById = Object.fromEntries(S.hunts.map((h) => [h.id, h]));
  const huntCode = (h) => (h.source === "extra" ? C.extra[h.key] : C.exercises[h.source][h.key]);

  // ------------------------------------------------------------ router
  const routes = [];
  const route = (re, fn) => routes.push([re, fn]);
  function go() {
    const hash = location.hash.slice(1) || "/home";
    const [path, qs] = hash.split("?");
    const params = new URLSearchParams(qs || "");
    closeSheet();
    for (const [re, fn] of routes) {
      const m = path.match(re);
      if (m) {
        app.innerHTML = "";
        const tab = path.split("/")[1];
        const tabMap = { home: "home", learn: "learn", doc: "learn", cards: "cards", deck: "cards", quiz: "quiz", practice: "practice", ex: "practice", hunt: "practice", drills: "practice", drill: "practice" };
        $$("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tabMap[tab]));
        $("#back").hidden = !["doc", "deck", "ex", "hunt", "drills", "drill"].includes(tab);
        fn(m, params);
        if (!params.get("h")) window.scrollTo(0, 0);
        return;
      }
    }
    location.hash = "#/home";
  }
  $("#back").onclick = () => (history.length > 1 ? history.back() : (location.hash = "#/home"));
  const setTitle = (t) => { $("#title").textContent = t; document.title = t === "V1 Revision" ? t : `${t} · V1 Revision`; };

  // ------------------------------------------------------------ HOME
  route(/^\/home$/, () => {
    setTitle("V1 Revision");
    const v1 = new Date(S.v1);
    const exDone = S.exercises.filter((e) => store.ex[e.id] === "nailed").length;
    const huntsDone = S.hunts.filter((h) => (store.hunts[h.id] || 0) >= 80).length;
    const q = store.quiz;
    const acc = q.answered ? Math.round((100 * q.right) / q.answered) : 0;
    const dayPlan = (() => {
      const d = today;
      if (d <= "2026-12-03") return ["Thu 3 Dec", "Finish ex2 fairness, then ex6. Cards on the side."];
      if (d <= "2026-12-05") return ["Travel days", "Phone mode: 10 flashcards + a quick quiz per sitting. Draft your 15-min intro bullets."];
      if (d === "2026-12-06") return ["Sun 6 Dec", "Final revision sheet → bug hunts → mock V1 in the evening (start early). Sleep."];
      if (d === "2026-12-07") return ["V1 day 🎯", "Skim the Interview deck + Final revision. Clarify first, trace before running, say Big-O."];
      return ["Keep going", "Mix cards, quiz and one exercise."];
    })();
    app.innerHTML = `
      <div class="card hero">
        <div class="muted small">V1 interview · Mon 7 Dec, 12:00 CET</div>
        <div class="big" id="cd">…</div>
        <div class="muted small" style="margin-top:6px">${esc(dayPlan[0])}: ${esc(dayPlan[1])}</div>
      </div>
      <div class="quick">
        <a href="#/deck/due"><span>🃏</span><b>10 due cards</b><small class="muted">spaced repetition</small></a>
        <a href="#/quiz?start=10"><span>⚡</span><b>Quick quiz</b><small class="muted">10 questions</small></a>
        <a href="#/hunt/${S.hunts[Math.floor(Math.random() * S.hunts.length)].id}"><span>🔎</span><b>Bug hunt</b><small class="muted">random PR</small></a>
        <a href="#/doc/final"><span>📌</span><b>Final revision</b><small class="muted">the one-pager</small></a>
      </div>
      <div class="section-title">Progress</div>
      <div class="grid2">
        ${stat("Cards mastered", mastered(allCards), allCards.length)}
        ${stat("Exercises nailed", exDone, S.exercises.length)}
        ${stat("Bug hunts ≥80%", huntsDone, S.hunts.length)}
        <div class="card stat"><div class="muted small">Quiz</div><div class="num">${acc}%</div><div class="muted small">${q.answered} answered · best run ${q.best}</div></div>
      </div>
      <div class="section-title">Habit</div>
      <div class="card"><div class="row"><b>${store.days.length}</b><span class="muted">day${store.days.length === 1 ? "" : "s"} practised</span></div>
        <p class="muted small" style="margin:8px 0 0">Add to Home Screen (Share → Add to Home Screen) and it works fully offline, including on the plane.</p></div>
      <div class="row" style="justify-content:center;margin-top:8px"><button class="btn ghost small" id="reset">Reset progress</button></div>`;
    const tick = () => {
      const ms = v1 - new Date(); const el = $("#cd"); if (!el) return;
      if (ms <= 0) { el.textContent = "Good luck! 🎧"; return; }
      const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
      el.textContent = `${d}d ${h}h ${m}m`;
    };
    tick(); clearInterval(go.timer); go.timer = setInterval(tick, 30000);
    $("#reset").onclick = () => { if (confirm("Reset all progress on this device?")) { store = { boxes: {}, ex: {}, drills: {}, hunts: {}, quiz: { best: 0, answered: 0, right: 0, wrongIds: [] }, days: [today], theme: store.theme }; save(); go(); } };
  });
  const stat = (label, n, total) => `<div class="card stat"><div class="muted small">${label}</div><div class="num">${n}<span class="muted small"> / ${total}</span></div><div class="bar"><i style="width:${total ? (100 * n) / total : 0}%"></i></div></div>`;

  // ------------------------------------------------------------ LEARN
  const sections = C.docs.flatMap((d) => {
    const parts = d.md.split(/\n(?=#{2,3} )/);
    return parts.map((p) => { const h = (p.match(/^#{1,3} (.+)/) || [, d.title])[1]; return { doc: d, heading: h, text: p }; });
  });
  route(/^\/learn$/, (m, params) => {
    setTitle("Learn");
    const docEmoji = { final: "📌", m1: "🐍", m2: "🧰", m3: "🏛️", intel: "🕵️", v2: "🧭", dpx: "🧬" };
    app.innerHTML = `
      <input type="search" id="q" placeholder="Search all theory (e.g. deque, lru, finally)" value="${esc(params.get("q") || "")}">
      <div id="results"></div>
      <div id="docs">
        <div class="section-title">Theory</div>
        ${C.docs.map((d) => `<a class="card list-item" href="#/doc/${d.id}"><div class="emoji">${docEmoji[d.id] || "📄"}</div><div class="grow"><div class="title">${esc(d.title)}</div><div class="muted small">${(d.md.match(/\n## /g) || []).length} sections · ${Math.round(d.md.split(/\s+/).length / 200)} min read</div></div><div class="chev">›</div></a>`).join("")}
        <div class="section-title">Exercise solutions & review notes</div>
        <a class="card list-item" href="#/practice"><div class="emoji">🧪</div><div class="grow"><div class="title">All 9 exercises</div><div class="muted small">Problem · hints · junior code · solution · talk track</div></div><div class="chev">›</div></a>
      </div>`;
    const input = $("#q");
    const run = () => {
      const q = input.value.trim().toLowerCase();
      $("#docs").hidden = !!q;
      if (!q) { $("#results").innerHTML = ""; return; }
      const hits = sections.filter((s) => s.text.toLowerCase().includes(q)).slice(0, 40);
      $("#results").innerHTML = `<div class="section-title">${hits.length} result${hits.length === 1 ? "" : "s"}</div>` + (hits.map((s) => {
        const i = s.text.toLowerCase().indexOf(q);
        const snip = s.text.slice(Math.max(0, i - 60), i + q.length + 80).replace(/\n/g, " ");
        const j = snip.toLowerCase().indexOf(q);
        return `<a class="hit" href="#/doc/${s.doc.id}?h=${slug(marked.parseInline(s.heading))}"><div class="small muted">${esc(s.doc.title)}</div><b>${inline(s.heading)}</b><div class="small">…${esc(snip.slice(0, j))}<mark>${esc(snip.slice(j, j + q.length))}</mark>${esc(snip.slice(j + q.length))}…</div></a>`;
      }).join("") || '<p class="muted">Nothing found.</p>');
    };
    input.oninput = run; run();
  });
  route(/^\/doc\/(\w+)$/, (m, params) => {
    const d = C.docs.find((x) => x.id === m[1]); if (!d) return (location.hash = "#/learn");
    setTitle(d.title);
    const md = renderMd(d.md);
    app.appendChild(md);
    const heads = $$("h2,h3", md);
    if (heads.length > 2) {
      const b = document.createElement("button"); b.className = "btn toc-btn"; b.textContent = "☰ Contents";
      b.onclick = () => {
        sheet(`<h3 style="margin:0 0 8px">${esc(d.title)}</h3><div class="toc">${heads.map((h) => `<a href="#" data-id="${h.id}" class="${h.tagName.toLowerCase()}">${esc(h.textContent)}</a>`).join("")}</div>`);
        $$(".toc a").forEach((a) => (a.onclick = (e) => { e.preventDefault(); closeSheet(); document.getElementById(a.dataset.id)?.scrollIntoView({ behavior: "smooth" }); }));
      };
      app.appendChild(b);
    }
    const h = params.get("h");
    if (h) setTimeout(() => document.getElementById(h)?.scrollIntoView(), 50);
  });

  // ------------------------------------------------------------ CARDS
  route(/^\/cards$/, () => {
    setTitle("Flashcards");
    const due = allCards.filter((c) => box(c.id) < 3).length;
    app.innerHTML = `
      <a class="card list-item hero" href="#/deck/due" style="color:#fff"><div class="emoji" style="background:rgba(255,255,255,.2)">🔁</div><div class="grow"><div class="title">Study due cards</div><div class="small" style="opacity:.85">${due} not yet mastered · weakest first</div></div><div class="chev" style="color:#fff">›</div></a>
      <div class="section-title">Decks</div>
      ${S.decks.map((d) => { const cs = allCards.filter((c) => c.deck === d), n = mastered(cs);
        return `<a class="card list-item" href="#/deck/${d.id}"><div class="emoji">${d.emoji}</div><div class="grow"><div class="title">${esc(d.title)}</div><div class="bar" style="margin-top:6px"><i style="width:${(100 * n) / cs.length}%"></i></div><div class="muted small" style="margin-top:4px">${n} / ${cs.length} mastered</div></div><div class="chev">›</div></a>`; }).join("")}
      <p class="muted small">Tap a card to flip. “Got it” moves it up a box (3 boxes = mastered); “Again” sends it back to the start.</p>`;
  });
  route(/^\/deck\/(\w+)$/, (m) => {
    const id = m[1];
    const deck = S.decks.find((d) => d.id === id);
    let pool = id === "due" ? allCards.filter((c) => box(c.id) < 3) : allCards.filter((c) => c.deck === deck);
    if (!pool.length && id === "due") pool = allCards.slice();
    setTitle(deck ? deck.title : "Due cards");
    // weakest boxes first, shuffled within a box
    let queue = shuffle(pool).sort((a, b) => box(a.id) - box(b.id));
    if (id === "due") queue = queue.slice(0, 10);
    let done = 0, got = 0; const total = queue.length;
    const render = () => {
      if (!queue.length) {
        app.innerHTML = `<div class="empty"><div class="big">🎉</div><h2>Session done</h2><p class="muted">${got} / ${total} on the first try</p>
          <div class="row" style="justify-content:center"><a class="btn" href="#/deck/${id}" id="again">Another round</a><a class="btn ghost" href="#/cards">Decks</a></div></div>`;
        $("#again").onclick = (e) => { e.preventDefault(); go(); };
        if (got === total && total >= 5) confetti();
        return;
      }
      const c = queue[0];
      app.innerHTML = `
        <div class="row" style="justify-content:space-between"><span class="muted small">${done} / ${total}</span><div class="boxes">${[0, 1, 2].map((i) => `<i class="${box(c.id) > i ? "on" : ""}"></i>`).join("")}</div></div>
        <div class="bar" style="margin:8px 0"><i style="width:${(100 * done) / total}%"></i></div>
        <div class="flash-wrap"><div class="flash" id="flash">
          <div class="face face-front"><span class="chip deck-tag">${c.deck.emoji} ${esc(c.deck.title)}</span><div class="q">${inline(c.q)}</div><div class="hint">tap to flip</div></div>
          <div class="face face-back"><div class="a">${marked.parse(c.a)}</div><div class="hint">tap to flip back</div></div>
        </div></div>
        <div class="grid2"><button class="btn red" id="again">↺ Again</button><button class="btn green" id="good">✓ Got it</button></div>`;
      const flash = $("#flash");
      flash.onclick = () => {
        if (flash.classList.contains("turning")) return;
        flash.classList.add("turning");
        setTimeout(() => flash.classList.toggle("flipped"), 160);   // swap faces at the narrowest point
        setTimeout(() => flash.classList.remove("turning"), 330);
      };
      $("#again").onclick = () => { store.boxes[c.id] = 0; save(); c._missed = true; queue.push(queue.shift()); render(); };
      $("#good").onclick = () => { store.boxes[c.id] = Math.min(4, box(c.id) + 1); save(); if (!c._missed) got++; queue.shift(); done++; render(); };
    };
    render();
  });

  // ------------------------------------------------------------ QUIZ
  route(/^\/quiz$/, (m, params) => {
    setTitle("Quiz");
    const start = params.get("start");
    if (!start) {
      const wrong = store.quiz.wrongIds.length;
      app.innerHTML = `
        <div class="card"><h2>⚡ Quick 10</h2><p class="muted">Random questions: “what does this print?”, Big-O, review traps.</p><a class="btn block" href="#/quiz?start=10">Start</a></div>
        <div class="card"><h2>🔥 All ${S.quiz.length}</h2><p class="muted">The whole bank, shuffled. Keep the streak alive.</p><a class="btn block ghost" href="#/quiz?start=all">Start</a></div>
        <div class="card"><h2>🩹 Mistakes</h2><p class="muted">${wrong ? `${wrong} question${wrong === 1 ? "" : "s"} you got wrong.` : "Nothing yet. Questions you miss land here."}</p><a class="btn block ghost" href="#/quiz?start=wrong" ${wrong ? "" : 'style="pointer-events:none;opacity:.5"'}>Retry</a></div>`;
      return;
    }
    let qs = S.quiz.map((q, i) => ({ ...q, i }));
    if (start === "wrong") qs = qs.filter((q) => store.quiz.wrongIds.includes(q.i));
    qs = shuffle(qs); if (start === "10") qs = qs.slice(0, 10);
    let idx = 0, score = 0, streak = 0, bestRun = 0;
    const render = () => {
      if (idx >= qs.length) {
        store.quiz.best = Math.max(store.quiz.best, bestRun); save();
        const pct = Math.round((100 * score) / qs.length);
        app.innerHTML = `<div class="empty"><div class="big">${pct >= 90 ? "🏆" : pct >= 70 ? "💪" : "📈"}</div><h2>${score} / ${qs.length}</h2><p class="muted">Best streak this run: ${bestRun} 🔥</p>
          <div class="row" style="justify-content:center"><a class="btn" href="#/quiz?start=${start}&r=${Date.now()}">Again</a><a class="btn ghost" href="#/quiz">Quiz menu</a></div></div>`;
        if (pct >= 90) confetti();
        return;
      }
      const q = qs[idx];
      const opts = shuffle(q.opts.map((o, i) => ({ o, right: i === q.a })));
      app.innerHTML = `
        <div class="row" style="justify-content:space-between"><span class="muted small">Question ${idx + 1} / ${qs.length}</span><span class="streak" id="streak">🔥 ${streak}</span></div>
        <div class="bar" style="margin:8px 0 14px"><i style="width:${(100 * idx) / qs.length}%"></i></div>
        <div class="card">${q.code ? `<div class="muted small">What does this give?</div><div class="qcode">${hl(q.q)}</div>` : `<div style="font-size:18px;font-weight:700">${inline(q.q)}</div>`}</div>
        <div id="opts">${opts.map((o, i) => `<button class="opt" data-i="${i}">${q.code || /[`()\[\]=]/.test(o.o) ? `<code>${esc(o.o)}</code>` : inline(o.o)}</button>`).join("")}</div>
        <div id="fb"></div>`;
      $$(".opt").forEach((b) => (b.onclick = () => {
        const pick = opts[+b.dataset.i];
        $$(".opt").forEach((x, i) => { x.disabled = true; if (opts[i].right) x.classList.add("right"); });
        store.quiz.answered++;
        const wi = store.quiz.wrongIds;
        if (pick.right) { score++; streak++; bestRun = Math.max(bestRun, streak); store.quiz.right++; const k = wi.indexOf(q.i); if (k >= 0) wi.splice(k, 1); }
        else { b.classList.add("wrong"); streak = 0; if (!wi.includes(q.i)) wi.push(q.i); }
        save();
        const st = $("#streak"); st.textContent = `🔥 ${streak}`; st.classList.add("pop");
        if (pick.right && streak > 0 && streak % 5 === 0) { confetti(16); toast(`${streak} in a row!`); }
        $("#fb").innerHTML = `<div class="card" style="border-color:${pick.right ? "var(--green)" : "var(--red)"}"><b>${pick.right ? "✅ Correct" : "❌ Not quite"}</b><div style="margin-top:4px">${inline(q.why)}</div></div>
          <button class="btn block" id="next">${idx + 1 < qs.length ? "Next →" : "See score"}</button>`;
        $("#next").onclick = () => { idx++; render(); };
        $("#next").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }));
    };
    render();
  });

  // ------------------------------------------------------------ PRACTICE
  const statusChip = (id) => { const s = store.ex[id]; return s === "nailed" ? '<span class="chip green">✓ nailed</span>' : s === "practised" ? '<span class="chip yellow">practised</span>' : '<span class="chip">to do</span>'; };
  route(/^\/practice$/, () => {
    setTitle("Practice");
    app.innerHTML = `
      <div class="section-title">Bug hunts: tap the buggy lines</div>
      ${S.hunts.map((h) => { const s = store.hunts[h.id]; return `<a class="card list-item" href="#/hunt/${h.id}"><div class="emoji">🔎</div><div class="grow"><div class="title">${esc(h.title)}</div><div class="muted small">${h.bugs.length} planted issues</div></div>${s != null ? `<span class="chip ${s >= 80 ? "green" : "yellow"}">${s}%</span>` : ""}<div class="chev">›</div></a>`; }).join("")}
      <div class="section-title">Drills: ${(C.drills || []).length} small problems from the modules</div>
      ${DRILL_MODULES.map((mod) => { const ds = drillsOf(mod.id), n = ds.filter((d) => store.drills[d.id] === "nailed").length;
        return `<a class="card list-item" href="#/drills/${mod.id}"><div class="emoji">${mod.emoji}</div><div class="grow"><div class="title">${esc(mod.title)}</div><div class="bar" style="margin-top:6px"><i style="width:${ds.length ? (100 * n) / ds.length : 0}%"></i></div><div class="muted small" style="margin-top:4px">${n} / ${ds.length} nailed</div></div><div class="chev">›</div></a>`; }).join("")}
      <div class="section-title">The 9 exercises</div>
      ${S.exercises.map((e) => `<a class="card list-item" href="#/ex/${e.id}"><div class="emoji">${e.emoji}</div><div class="grow"><div class="title">${e.n}. ${esc(e.title)}</div><div class="row small" style="margin-top:4px"><span class="chip accent">${esc(e.tag)}</span><span class="muted">${e.mins} min</span>${statusChip(e.id)}</div></div><div class="chev">›</div></a>`).join("")}`;
  });

  route(/^\/ex\/(\w+)$/, (m, params) => {
    const e = exById[m[1]]; if (!e) return (location.hash = "#/practice");
    const data = C.exercises[e.id];
    setTitle(`${e.n}. ${e.title}`);
    const tabs = [["brief", "Brief"], ["hints", "Hints"], ...(data.junior ? [["junior", "Junior PR"]] : []), ...(data.stub ? [["stub", "Starter"]] : []), ["solution", "Solution"], ["talk", "Talk track"]];
    let tab = params.get("t") || "brief";
    const revealed = (store["hint:" + e.id] ||= 0);
    const render = () => {
      let body = "";
      if (tab === "brief") body = `
        <div class="card"><div class="row"><span class="chip accent">${esc(e.tag)}</span><span class="chip">⏱ ${e.mins} min</span>${statusChip(e.id)}</div><p style="margin:10px 0 0">${inline(e.why)}</p></div>
        <div class="card"><h3>Clarifying questions to ask first</h3>${e.clarify.map((c) => `<label class="check"><input type="checkbox"><span>${inline(c)}</span></label>`).join("")}</div>
        ${(S.examples || {})[e.id] ? `<div class="card"><h3>Examples</h3><p class="muted small" style="margin:0 0 8px">Input → expected output. Work one through by hand before coding.</p>${codeBlock(S.examples[e.id])}</div>` : ""}
        <div class="card"><h3>Problem</h3><div class="pre-notes">${esc(data.prompt)}</div></div>`;
      else if (tab === "hints") {
        const r = store["hint:" + e.id] || 0;
        body = `<div class="card"><h3>Hint ladder</h3><p class="muted small">Try first. Reveal one step at a time.</p>
          ${e.steps.map((s, i) => `<div class="step ${i < r ? "" : "locked"}"><div class="n">${i + 1}</div><div>${inline(s)}</div></div>`).join("")}
          ${r < e.steps.length ? '<button class="btn block" id="reveal" style="margin-top:12px">Reveal next step</button>' : '<p class="muted small" style="margin-top:10px">All steps revealed.</p>'}
          ${r ? '<button class="btn ghost block" id="hide" style="margin-top:8px">Hide all again</button>' : ""}</div>`;
      } else if (tab === "junior") body = `${e.hunt ? `<a class="btn block" href="#/hunt/${e.hunt}" style="margin-bottom:12px">🔎 Play this as a bug hunt</a>` : ""}${codeBlock(data.junior)}`;
      else if (tab === "stub") body = codeBlock(data.stub);
      else if (tab === "solution") body = `${codeBlock(data.solution)}${data.notes ? `<div class="section-title">Review notes</div><div class="card">${e.id === "ex1" ? renderMd(data.notes).outerHTML : `<div class="pre-notes">${esc(data.notes)}</div>`}</div>` : ""}`;
      else if (tab === "talk") body = `
        <div class="card"><h3>Complexity (say it unprompted)</h3><p style="margin:0">${inline(e.complexity)}</p></div>
        ${e.followups ? `<div class="card"><h3>Follow-ups to expect</h3><ul>${e.followups.map((f) => `<li>${inline(f)}</li>`).join("")}</ul></div>` : ""}
        <div class="card"><h3>Run it on your laptop</h3><code>./venv/bin/pytest ${esc(({ ex1: "ex1_pr_review", ex2: "ex2_fair_scheduler", ex3: "ex3_tts_chunking", ex4: "ex4_async_batch", ex5: "ex5_spoken_prefix", ex6: "ex6_dubbing_review", ex7: "ex7_magic_stones", ex8: "ex8_next_number", ex9: "ex9_shirt_colors" })[e.id])} -q</code></div>`;
      app.innerHTML = `<div class="seg">${tabs.map(([k, l]) => `<button class="${k === tab ? "on" : ""}" data-t="${k}">${l}</button>`).join("")}</div>${body}
        <div class="section-title">How did it go?</div>
        <div class="grid2"><button class="btn ghost" data-s="practised">🟡 Practised</button><button class="btn ghost" data-s="nailed">🟢 Nailed it</button></div>`;
      $$(".seg button").forEach((b) => (b.onclick = () => { tab = b.dataset.t; history.replaceState(null, "", `#/ex/${e.id}?t=${tab}`); render(); }));
      $$("[data-s]").forEach((b) => (b.onclick = () => { store.ex[e.id] = b.dataset.s; save(); toast(b.dataset.s === "nailed" ? "Nice! 🟢" : "Logged 🟡"); if (b.dataset.s === "nailed") confetti(14); render(); }));
      $("#reveal") && ($("#reveal").onclick = () => { store["hint:" + e.id] = (store["hint:" + e.id] || 0) + 1; save(); render(); });
      $("#hide") && ($("#hide").onclick = () => { store["hint:" + e.id] = 0; save(); render(); });
    };
    void revealed; render();
  });

  // ------------------------------------------------------------ DRILLS
  const DRILL_MODULES = [
    { id: "m1", title: "Module 1 · Core syntax", emoji: "🐍" },
    { id: "m2", title: "Module 2 · Interview toolkit", emoji: "🧰" },
    { id: "m3", title: "Module 3 · Classes, errors, concurrency", emoji: "🏛️" },
  ];
  const drillsOf = (mod) => (C.drills || []).filter((d) => d.module === mod);
  const drillChip = (id) => { const s = store.drills[id]; return s === "nailed" ? '<span class="chip green">✓ nailed</span>' : s === "practised" ? '<span class="chip yellow">practised</span>' : '<span class="chip">to do</span>'; };
  const levelChip = (lv) => (lv ? `<span class="chip ${/medium/.test(lv) ? "yellow" : "accent"}">${esc(lv)}</span>` : "");

  route(/^\/drills\/(m[123])$/, (m) => {
    const mod = DRILL_MODULES.find((x) => x.id === m[1]);
    setTitle(mod.title);
    const ds = drillsOf(mod.id);
    app.innerHTML = `<p class="muted small" style="margin:0 4px 10px">Read the problem, solve it on paper or in your head, then reveal the reference solution.</p>` +
      ds.map((d) => `<a class="card list-item" href="#/drill/${d.id}"><div class="emoji drill-num">${d.num}</div><div class="grow"><div class="title">${esc(d.title)}</div><div class="muted small drill-names">${d.names.map((n) => `<code>${esc(n)}</code>`).join(" ")}</div><div class="row small" style="margin-top:4px">${levelChip(d.level)}${drillChip(d.id)}</div></div><div class="chev">›</div></a>`).join("");
  });

  route(/^\/drill\/(m[123]-\d+)$/, (m) => {
    const all = C.drills || [];
    const d = all.find((x) => x.id === m[1]);
    if (!d) return (location.hash = "#/practice");
    const sameMod = all.filter((x) => x.module === d.module);
    const pos = sameMod.indexOf(d), prev = sameMod[pos - 1], next = sameMod[pos + 1];
    setTitle(`${d.module.toUpperCase()}.${d.num} ${d.title}`);
    let shown = false;
    const render = () => {
      app.innerHTML = `
        <div class="card"><div class="row">${levelChip(d.level)}${drillChip(d.id)}<span class="muted small">${esc(DRILL_MODULES.find((x) => x.id === d.module).title)}</span></div>
          <h2 style="margin:10px 0 4px">${esc(d.title)}</h2>${d.sub ? `<p class="muted" style="margin:0">${inline(d.sub)}</p>` : ""}</div>
        ${d.prompt ? `<div class="card"><h3>Task</h3><div class="pre-notes">${esc(d.prompt)}</div></div>` : ""}
        <div class="section-title">Starter</div>${codeBlock(d.starter)}
        <div class="section-title">Reference solution</div>
        ${shown ? codeBlock(d.solution) + '<button class="btn ghost block" id="hideSol" style="margin-top:10px">Hide solution</button>' : '<button class="btn block" id="showSol">👀 Show solution</button>'}
        <div class="section-title">How did it go?</div>
        <div class="grid2"><button class="btn ghost" data-ds="practised">🟡 Practised</button><button class="btn ghost" data-ds="nailed">🟢 Nailed it</button></div>
        <div class="grid2" style="margin-top:10px">${prev ? `<a class="btn ghost" href="#/drill/${prev.id}">‹ ${prev.num}</a>` : "<span></span>"}${next ? `<a class="btn ghost" href="#/drill/${next.id}">${next.num} ›</a>` : `<a class="btn ghost" href="#/drills/${d.module}">All drills</a>`}</div>`;
      $("#showSol") && ($("#showSol").onclick = () => { shown = true; render(); });
      $("#hideSol") && ($("#hideSol").onclick = () => { shown = false; render(); });
      $$("[data-ds]").forEach((b) => (b.onclick = () => { store.drills[d.id] = b.dataset.ds; save(); toast(b.dataset.ds === "nailed" ? "Nice! 🟢" : "Logged 🟡"); if (b.dataset.ds === "nailed") confetti(12); render(); }));
    };
    render();
  });

  // ------------------------------------------------------------ BUG HUNT
  route(/^\/hunt\/(\w+)$/, (m) => {
    const h = huntById[m[1]]; if (!h) return (location.hash = "#/practice");
    setTitle(h.title);
    const code = huntCode(h);
    const raw = code.split("\n"), html = hlLines(code);
    // map each bug to the first line containing its match
    const bugAt = {};
    h.bugs.forEach((b) => { const i = raw.findIndex((l, k) => l.includes(b.match) && !(k in bugAt)); if (i >= 0) bugAt[i] = b; });
    const flagged = new Set(); let checked = false;
    const order = { red: 0, yellow: 1, green: 2 }, sevLabel = { red: "🔴 must fix", yellow: "🟡 should fix", green: "🟢 nit" };
    const render = () => {
      const hits = [...flagged].filter((i) => bugAt[i]).length;
      const falses = [...flagged].filter((i) => !bugAt[i]).length;
      const total = Object.keys(bugAt).length;
      const pct = Math.max(0, Math.round((100 * (hits - falses * 0.5)) / total));
      app.innerHTML = `
        <div class="card"><b>${checked ? `${hits} / ${total} found${falses ? ` · ${falses} false flag${falses === 1 ? "" : "s"}` : ""} · score ${pct}%` : `Tap every line you'd comment on in review.`}</b>
          <div class="muted small" style="margin-top:4px">${checked ? "Tap a coloured line for the explanation. Dashed = missed." : `${total} issues are planted (bugs, perf, concurrency). ${flagged.size} flagged.`}</div></div>
        <div class="lines">${html.map((l, i) => {
          const b = bugAt[i]; let cls = "ln";
          if (checked) { if (b) cls += ` bug-${b.sev}` + (flagged.has(i) ? "" : " miss"); else if (flagged.has(i)) cls += " flag false"; }
          else if (flagged.has(i)) cls += " flag";
          return `<div class="${cls}" data-i="${i}"><span class="no">${i + 1}</span><span class="src">${l || " "}</span></div>`;
        }).join("")}</div>
        ${checked ? `<div class="section-title">All findings, ranked</div>${Object.entries(bugAt).sort((a, b) => order[a[1].sev] - order[b[1].sev] || a[0] - b[0]).map(([i, b]) => `<div class="card"><div class="row"><span class="chip ${b.sev}">${sevLabel[b.sev]}</span><span class="muted small">line ${+i + 1}</span>${flagged.has(+i) ? '<span class="chip green">found</span>' : '<span class="chip">missed</span>'}</div><h3 style="margin-top:8px">${esc(b.title)}</h3><p style="margin:4px 0">${inline(b.why)}</p><p class="small" style="margin:0"><b>Fix:</b> ${inline(b.fix)}</p></div>`).join("")}` : ""}
        <div class="sticky-actions">${checked ? `<button class="btn ghost" id="retry">↺ Try again</button>` : `<button class="btn ghost" id="clear">Clear</button><button class="btn" id="check">Check (${flagged.size})</button>`}</div>`;
      $$(".ln").forEach((el) => (el.onclick = () => {
        const i = +el.dataset.i;
        if (checked) { const b = bugAt[i]; if (b) sheet(`<span class="chip ${b.sev}">${sevLabel[b.sev]}</span><h3>${esc(b.title)}</h3><p>${inline(b.why)}</p><p><b>Fix:</b> ${inline(b.fix)}</p><button class="btn block" data-close>Close</button>`); return; }
        flagged.has(i) ? flagged.delete(i) : flagged.add(i);
        el.classList.toggle("flag");
        const c = $("#check"); if (c) c.textContent = `Check (${flagged.size})`;
      }));
      $("#check") && ($("#check").onclick = () => {
        checked = true;
        const hitsNow = [...flagged].filter((i) => bugAt[i]).length, falsesNow = flagged.size - hitsNow;
        const score = Math.max(0, Math.round((100 * (hitsNow - falsesNow * 0.5)) / total));
        store.hunts[h.id] = Math.max(store.hunts[h.id] || 0, score); save();
        if (score >= 80) confetti();
        render(); window.scrollTo({ top: 0, behavior: "smooth" });
      });
      $("#clear") && ($("#clear").onclick = () => { flagged.clear(); render(); });
      $("#retry") && ($("#retry").onclick = () => { flagged.clear(); checked = false; render(); window.scrollTo(0, 0); });
    };
    render();
  });

  window.addEventListener("hashchange", go);
  go();

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    // when a new version takes over, reload once so the fresh files are used
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register("sw.js").then((reg) => {
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w && w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) toast("Updated · reopen to load the new version"); });
      });
    }).catch(() => {});
  }
})();
