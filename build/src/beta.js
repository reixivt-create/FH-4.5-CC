// ======================= NEW LAYOUT (beta) =======================
// The beta layout: a Play page with up to four character columns (React on top, Act under it, the Combat Dashboard below)
// and one Combat Log for everyone beside them; a Sheet page with the active character's full sheet in tabs; a Table setup
// for how the table plays (GM runs everyone, players run their own, solo); a Recap of what happened since it was last
// shared; Send and Paste for keeping sheets in step. It draws with the same section renderers and runs the same actions as
// the classic layout (More › Classic layout switches back), so no rule changes here. Rendering only: the test harness
// replaces render(), so none of this runs in the goldens.
// var, not let: render() and layoutOn() read these during boot (actions-events.js), before this file has run
var BETA_MODE = "", // the beta page on screen ("play" or "sheet"), "" in the classic layout; layoutOn() follows it
  BETA_LIVE = false, // set by the first beta drawing; the auto-react hook does nothing before it
  BETA_READY = false; // this file has run: render() may draw the beta layout
let BETA_RECAP = { who: "all", since: "last" };
const betaOn = () => !SETTINGS.classic;
const TABLE_MODES = {
  gm: [
    "GM runs everyone",
    "One sheet holds every character. Players say what they do; the GM clicks their rolls and reactions and shares a Recap."
  ],
  players: [
    "Players run their own",
    "Each player's sheet controls their character and sends rolls and states to the GM. The GM's sheet runs everyone else and sends back."
  ],
  solo: ["Solo", "You run every character on this sheet. Enemies can answer rolls on their own."]
};
// the table setup, kept on this sheet only (ENC_LOCAL): another sheet's state never changes it
function tableOf() {
  const T = (ENC.table = ENC.table || {});
  if (!TABLE_MODES[T.mode]) T.mode = "solo";
  T.recap = T.recap || {};
  if (T.ask === undefined) T.ask = true;
  if (T.autoEnemy === undefined) T.autoEnemy = false;
  T.me = T.me || "GM";
  return T;
}
const tblPlayer = t => (t.id.type !== "Enemy" && String(t.id.player || "").trim()) || "";
const tblPlayers = () => [...new Set(TABS.map(tblPlayer).filter(Boolean))];
// who controls a character, as the table setup says
function tblOwner(t) {
  const T = tableOf(),
    p = tblPlayer(t);
  if (T.mode !== "players") return p ? p : "GM";
  return p || "GM";
}
function tblPreset() {
  const T = tableOf();
  TABS.forEach(t => {
    if (T.mode === "players") t.ctl = tblOwner(t) === T.me;
    else t.ctl = true;
  });
}

// the characters in the Play columns: those still open (a closed or replaced character can linger in the layout for one drawing)
function betaPanes() {
  if (!TABS.includes(ST) && TABS.length) {
    ST = TABS[0];
    C = compute(ST);
  }
  if (betaPhone()) return [ST]; // a phone shows one character at a time; the chips switch it
  return TABS.length > 1 ? paneList().filter(s => s && TABS.includes(s)) : [ST];
}
// phone width: one column, the log as its own page, a bottom tab bar and the next roll pinned above it
const betaPhone = () => !!(window.matchMedia && window.matchMedia("(max-width: 700px)").matches);
let BETA_PHONE = betaPhone();
window.addEventListener("resize", () => {
  if (betaPhone() === BETA_PHONE) return;
  BETA_PHONE = betaPhone();
  if (BETA_LIVE && betaOn() && TABS.length) render();
});

// ---- top bar
function betaTop() {
  const T = tableOf(),
    page = LAYOUT.page === "sheet" ? "sheet" : "play";
  const mode =
    TABLE_MODES[T.mode][0] + (T.mode === "players" ? " · this sheet: " + (T.me === "GM" ? "the GM" : T.me) : "");
  const sendN = betaSendCount();
  const pg = (k, l) => `<button class="${page === k ? "on" : ""}" data-a="bPage" data-v="${k}">${l}</button>`;
  return `<div class="btop1"><span class="bbrand">Fallen Heroine 4.5</span><span class="pill btn ver" data-a="showVersion" title="${esc(APP.name)} v${esc(APP.version)}: click for the changelog">v${esc(APP.version)}</span>
   <span class="bseg bpages">${pg("play", "Play")}${pg("sheet", "Sheet")}</span>${
     TABS.length > 1
       ? `<select class="bsheetwho" data-a="bSheetWho" data-ev="change" aria-label="Whose sheet" title="Whose sheet: the active character">${TABS.map(t => `<option value="${TAB_ID(t)}" ${t === ST ? "selected" : ""}>${esc(tabName(t))}</option>`).join("")}</select>`
       : `<span class="small muted">${esc(tabName(ST))}</span>`
   }
   ${
     TABS.length > 1 && page === "play" && !betaPhone()
       ? `<select class="bsheetn" data-a="bCols" data-ev="change" aria-label="Sheets side by side" title="How many sheets to show side by side; clicking a character shows them in one of these columns">${[
           1, 2, 3, 4
         ]
           .filter(k => k <= TABS.length)
           .map(
             k =>
               `<option value="${k}" ${betaPanes().length === k ? "selected" : ""}>${k === 1 ? "1 sheet" : k + " sheets"}</option>`
           )
           .join("")}</select>`
       : ""
   }
   <button class="bmode" data-a="bTable" title="Table setup: how your table plays and who controls each character">${esc(mode)} ▾</button>${TABS.length > 1 && page === "play" ? `<button class="sm ${LAYOUT.posOpen ? "primary" : ""}" data-a="bPos" aria-expanded="${LAYOUT.posOpen ? "true" : "false"}" title="Encounter groups, Near / Far / Distant, teams">Positions</button>` : ""}
   <span class="bsync">${syncWalkBar()}${T.mode === "players" ? `<button class="sm ${sendN ? "primary" : ""}" data-a="bSend" title="Copy what the other sheets need from this one">Send${sendN ? " · " + sendN : ""}</button><button class="sm" data-a="importOpen" title="Paste what another sheet sent">Paste</button>` : ""}<button class="sm" data-a="undoLast" ${UNDO.length ? "" : "disabled"} title="${UNDO.length ? "Undo: " + esc(UNDO[UNDO.length - 1].what) + " (Ctrl+Z)" : "Nothing to undo yet"}">↶ Undo</button><button class="sm" data-a="bRecap" title="What happened since you last shared it, ready to paste">Recap${betaNewCount() ? " · " + betaNewCount() : ""}</button></span>
   <span class="bmore"><button class="sm" data-a="bMenu" aria-haspopup="true" aria-expanded="${BETA_MENU ? "true" : "false"}">More ▾</button>${BETA_MENU ? betaMenu() : ""}</span></div>
   <div class="btop2">${betaChips()}</div>`;
}
let BETA_MENU = false;
function betaMenu() {
  const it = (a, l, t, x) => `<button class="bmi" data-a="${a}" ${x || ""} title="${esc(t || "")}">${l}</button>`;
  return `<div class="bmenu" role="menu">${it("bTable", "Table setup…")}${it("saves", "Characters…", "Saved characters, the Compendium, files")}${it("autoOpen", "Automation…", "What the sheet changes on its own")}${it("importOpen", "Import / Paste…")}${it("syncExpEnc", "Copy encounter state")}${it("syncExpChar", "Copy " + esc(tabName(ST)) + "'s state")}${it("clOpen", "Export combat log…")}${it("rewindOpen", "Rewind…", "Roll a character back to the end of one of their last 10 turns")}
   <div class="bmsep"></div><div class="bml">Theme</div><div class="bthemes">${["dull", "vivid", "light", "contrast", "sepia", "solar", "solardark", "auto"].map(v => `<button class="${(ST.ui.theme || "dull") === v || (v === "dull" && ST.ui.theme === "dark") ? "on" : ""}" data-a="bTheme" data-v="${v}" data-tv="${v === "dull" ? "dark" : v}"><i aria-hidden="true"></i>${{ dull: "Dull blue", vivid: "Vivid", light: "Light", contrast: "High contrast", sepia: "Sepia", solar: "Solarized light", solardark: "Solarized dark", auto: "System" }[v]}</button>`).join("")}</div><label class="bbswr bcbsw"><span class="bpsw"><input type="checkbox" data-a="bCb" data-ev="change" ${ST.ui.cb ? "checked" : ""}><span></span></span><span>Colour-blind safe colours <span class="tiny muted">blue / orange instead of green / red</span></span></label>
   <div class="bml">Density</div><div class="bseg">${["compact", "comfy"].map(v => `<button class="${(ST.ui.density || "compact") === v ? "on" : ""}" data-a="bDensity" data-v="${v}">${v === "compact" ? "Compact" : "Comfortable"}</button>`).join("")}</div>
   ${TABS.length > 1 ? `<div class="bml">Columns</div><label class="inline small bmchk" title="The first column never changes on its own"><input type="checkbox" data-a="layoutAnchor" data-ev="change" ${LAYOUT.anchor ? "checked" : ""}>Anchor the first column</label><label class="inline small bmchk" title="A character who is rolled against appears in a column (not the anchored one)"><input type="checkbox" data-a="layoutFollow" data-ev="change" ${LAYOUT.follow ? "checked" : ""}>Follow incoming rolls</label>` : ""}
   <div class="bmsep"></div>${it("bClassic", "Classic layout", "Go back to the old layout (More › New layout returns here)")}</div>`;
}
// the column a character shown from a chip takes: the last one that isn't anchored and isn't the active character's
function betaSlot(P, cur) {
  const me = cur ? TAB_ID(cur) : "";
  for (let i = P.length - 1; i >= 0; i--) if (P[i] !== me && !(LAYOUT.anchor && i === 0 && P.length > 1)) return i;
  return P.length - 1;
}
// one chip per character, with their Main Body HP: tap to show them in a column (the Sheets drop-down sets how many; on a
// phone, tap to switch to them). The badge counts rolls waiting on them; ✕ closes the character
const BETA_EYE =
  '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
const BETA_EYE_OFF =
  '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" opacity=".55"/><path d="M4 20L20 4" stroke="currentColor" stroke-width="2"/></svg>';
// the round: End Turn moves a character to the next turn, so whoever is ahead of the slowest one still fighting has acted. Null outside
// battle or alone; {turn, todo: who still has to act}
function roundNow() {
  const L = TABS.filter(t => t.cur.inBattle && !t.cur.dollOf && !defeatedNow(t));
  if (L.length < 2) return null;
  const turn = Math.min(...L.map(t => t.cur.turn | 0));
  return { turn, todo: L.filter(t => (t.cur.turn | 0) === turn), L };
}
function betaChips() {
  const rnd_ = roundNow();
  const shown = new Set(betaPanes().map(TAB_ID)),
    phone = betaPhone();
  return `<div class="bchips">${TABS.map((s, i) => {
    const n = (s.incoming || []).length + (s.sensQ || []).length,
      own = betaBadge(s, true),
      sC = s === ST && C ? C : computeFor(s),
      mb = sC.parts.find(p => p.n === "Main Body") || sC.parts[0],
      cu = mb ? sC.hpOf(mb.n) : 0,
      mx = mb ? sC.maxOf(mb.n) : 0,
      on = shown.has(TAB_ID(s)),
      down = downState(s, sC),
      acts = rnd_ && rnd_.L.includes(s) ? (rnd_.todo.includes(s) ? "todo" : "done") : "";
    const why = phone ? "tap to switch to them" : on ? "tap to make them active" : "tap to show and make them active";
    return `<span class="bchip ${down === "def" ? "down " : ""}${on ? "shown" : ""}${s === ST ? " cur" : ""}" data-a="bShow" data-i="${i}" data-drag="${TAB_ID(s)}" role="button" tabindex="0" aria-pressed="${on}" style="--side:${sideColor(sideOf(s))}" title="${esc(tabName(s))} · ${esc(s.id.type === "Enemy" ? s.enemy.cat : s.id.type)}${own ? " · " + esc(own) : ""} · ${mb ? esc(mb.n) + " " + cu + "/" + mx : ""}: ${why}">${s.id.img ? `<img class="thumb" src="${esc(s.id.img)}" alt="">` : `<i class="dot"></i>`}<b>${esc(tabName(s))}</b>${mb ? `<span class="bchp ${mx && cu / mx <= 0.25 ? "low" : ""}" aria-hidden="true"><i style="width:${mx ? Math.max(0, Math.min(100, (cu / mx) * 100)) : 0}%"></i></span><span class="bchn">${cu}</span>` : ""}${down === "def" ? '<span class="bdef">Defeated</span>' : acts === "done" ? '<span class="bdone" title="Ended their turn this round">✓ done</span>' : acts ? `<span class="btodo" title="Still to act this round">${s.cur.ap | 0} AP</span>` : ""}${own ? `<span class="tiny muted">${esc(own)}</span>` : ""}${n ? `<span class="badge" title="${n} roll${n > 1 ? "s" : ""} to answer">${n}</span>` : ""}${TABS.length > 1 && !phone ? `<button class="beye ${on ? "on" : ""}" data-a="bEye" data-i="${i}" title="${on ? "Hide" : "Show"} ${esc(tabName(s))}'s column" aria-label="${on ? "Hide" : "Show"} ${esc(tabName(s))}'s column" aria-pressed="${on}">${on ? BETA_EYE : BETA_EYE_OFF}</button>` : ""}<button class="x" data-a="tabClose" data-i="${i}" title="Close ${esc(tabName(s))}" aria-label="Close ${esc(tabName(s))}">✕</button></span>`;
  }).join(
    ""
  )}<button class="sm" data-a="tabNew" title="New blank character">+ New</button><button class="sm" data-a="tabDup" title="Copy ${esc(tabName(ST))} (e.g. several identical enemies)">Duplicate</button>${TABS.length > 1 && !phone ? `<span class="tiny muted bchint">${rnd_ ? `Turn ${rnd_.turn} · still to act: ${esc(rnd_.todo.map(tabName).join(", "))} · ` : ""}Tap a character to show them and make them active · the Sheets drop-down sets how many columns · drag to reorder</span>` : ""}</div>`;
}
// who controls a character, in a few words (the column header and the chips)
function betaBadge(s, short) {
  const T = tableOf();
  if (T.mode === "solo") return "";
  if (T.mode === "gm") {
    const p = tblPlayer(s);
    return p ? (short ? p : "Played by " + p) : short ? "" : "GM";
  }
  if (s.ctl) return short ? "here" : "Controlled here";
  const o = tblOwner(s);
  return short ? (o === "GM" ? "GM's" : o + "'s") : "Copy from " + (o === "GM" ? "the GM's" : o + "'s") + " sheet";
}

// ---- a first visit: one blank character and nothing done yet. Gone once anything is on the sheet, or by its last button
function startBlank() {
  const s = ST;
  return (
    TABS.length === 1 &&
    !s.ui.startNo &&
    !(s.id.name || "").replace(/^New Character$/, "") &&
    s.id.type === "Heroine" &&
    (s.lvl.level | 0) <= 1 &&
    !["chars", "traits", "items", "clothes", "bc", "log"].some(k => (s[k] || []).length)
  );
}
function betaStart() {
  if (!startBlank()) return "";
  const saved = Object.keys(loadAll().slots || {}).length,
    b = (a, x, t, d) => `<button class="bstb" ${a} ${x}><b>${t}</b><span>${d}</span></button>`;
  return `<section class="bstart" aria-label="Start"><h2 class="bdisp">Start here</h2><div class="bstg">${b('data-a="bStart"', 'data-v="build"', "Build a character", "Type, level, Characteristics, Traits and gear")}${saved ? b('data-a="saves"', "", "Open a saved character", saved + " in this browser's Compendium") : ""}${b('data-a="importOpen"', "", "Import a character", "A file or picture card, or text copied from another sheet")}${b('data-a="bStart"', 'data-v="example"', "Try an example fight", "Opens ready-made characters in new tabs")}</div><button class="bplink" data-a="bStart" data-v="no">Keep the blank sheet and hide this</button></section>`;
}
ACT.bStart = el => {
  if (el.dataset.v === "example") {
    // the example takes the blank character's place
    const blank = ST;
    ACT.loadExample({ dataset: { n: Object.keys(EXAMPLES)[0] } });
    if (TABS.length > 1 && TABS.includes(blank)) {
      TABS = TABS.filter(t => t !== blank);
      if (ST === blank) ST = TABS[0];
      encNormalize();
    }
  } else if (el.dataset.v === "no") ST.ui.startNo = 1;
  else {
    LAYOUT.page = "sheet";
    LAYOUT.sheetTab = "build";
  }
  commit();
  window.scrollTo(0, 0);
};
// ---- Play page
function betaRender() {
  BETA_LIVE = true;
  const app = document.querySelector("#app");
  document.body.classList.add("beta");
  document.body.classList.remove("split");
  const phone = betaPhone();
  BETA_PHONE = phone;
  maxFollow(ST);
  document.body.classList.toggle("bphone", phone);
  const page = LAYOUT.page === "sheet" ? "sheet" : LAYOUT.page === "log" && phone ? "log" : "play";
  BETA_MODE = page === "sheet" ? "sheet" : "play";
  if (page === "sheet") {
    $("#topbar").innerHTML = betaTop();
    // what was scrolled stays where it was: the page, and a list that still shows the same entries (data-keep)
    const top = window.scrollY,
      lists = [...app.querySelectorAll("[data-keep]")].map(l => [l.dataset.keep, l.scrollTop, l.scrollLeft]);
    app.innerHTML = betaSheet() + betaNav(page);
    enhanceCollapsibles(app);
    kitEnhance(app);
    app.querySelectorAll("[data-keep]").forEach(l => {
      const k = lists.find(x => x[0] === l.dataset.keep);
      if (k && k[1]) l.scrollTop = k[1];
      if (k && k[2]) l.scrollLeft = k[2];
      if (!k && phone) bwSeen(l);
    });
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo(0, top);
    document.documentElement.style.setProperty("--hdr", (document.querySelector("#topbar").offsetHeight | 0) + "px");
    return;
  }
  // a phone's Log page: the Combat Log full width
  if (page === "log") {
    $("#topbar").innerHTML = betaTop();
    app.innerHTML = `<div class="bplay blogpage">${betaRail()}</div>` + betaNav(page);
    return;
  }
  const panes = betaPanes(); // first: it moves ST off a character that was just closed
  const act = ST,
    actC = C,
    keep = {};
  app
    .querySelectorAll(".pane")
    .forEach(p => (keep[p.dataset.pane] = p.querySelector(".bcolbody") ? p.querySelector(".bcolbody").scrollTop : 0));
  const railTop = app.querySelector(".blog") ? app.querySelector(".blog").scrollTop : 0;
  let cols = "";
  try {
    panes.forEach((s, i) => {
      ST = s;
      C = s === act ? actC : compute(s);
      cols += betaColumn(s, i, s === act);
    });
  } finally {
    ST = act;
    C = actC;
  }
  $("#topbar").innerHTML = betaTop();
  const n = Math.max(1, panes.length);
  // Encounter & positions: opened from Positions in the top bar
  const pos = TABS.length > 1 && LAYOUT.posOpen ? betaEncounter() : "";
  const rail = phone
    ? ""
    : LAYOUT.logHide
      ? `<button class="blogshow" data-a="bLogShow" title="Show the Combat Log">Log ▸</button>`
      : betaRail();
  app.innerHTML = `${betaStart()}${pos}<div class="bplay ${LAYOUT.logHide || phone ? "nolog" : ""}"><div class="bcols" style="--n:${n}">${cols}</div>${rail}</div>${betaNav(page)}`;
  if (phone) betaPin(app);
  document.documentElement.style.setProperty("--hdr", (document.querySelector("#topbar").offsetHeight | 0) + "px");
  app.querySelectorAll(".pane").forEach(p => {
    const s = tabOf(p.dataset.pane),
      prev = ST;
    ST = s;
    enhanceCollapsibles(p);
    ST = prev;
    const b = p.querySelector(".bcolbody");
    if (b && keep[p.dataset.pane]) b.scrollTop = keep[p.dataset.pane];
  });
  kitEnhance(app);
  const logEl = app.querySelector(".blog");
  if (logEl) logEl.scrollTop = railTop;
}

// ---- the control kit (new layout only): the shared helpers' plain controls upgraded where they are drawn. A number field
// gets − / + around it; a drop-down with a few short choices becomes segmented buttons (the drop-down stays, hidden, and
// holds the value); tick boxes look like switches (CSS). Every button sets the real control and fires its change event, so
// a field saves exactly as before (data-bind, afterBind, the field's own action)
const KIT_SKIP = ".nokit,.bpstepper,.bxhp,.bpadj,.bbpk,.bposh,.bsheetwho,[data-nokit]";
// an ability's own controls in the Act composer (v0.7.37.0): each becomes a small labelled field, the label taken from the control's
// aria-label / title, else from what kind of value it holds (data-in); the controls themselves are unchanged
const ABIL_IN_LAB = {
  n: "Amount",
  k: "Choice",
  r: "Roll",
  c: "Category",
  p: "Part",
  t: "Target",
  s: "Side",
  m: "Mode",
  i: "Item",
  z: "Zone"
};
function abilLabels(root) {
  root.querySelectorAll(".bpabilui .abil-in, .bpabilui>select, .bpabilui>input").forEach(el => {
    if (el.closest(".bpabf") || el.type === "checkbox") return;
    // the words just before a control are its label
    const was = el.previousSibling,
      txt = was && was.nodeType === 3 && el.parentElement.matches(".bpabilui") ? was.textContent.trim() : "",
      said = txt || el.getAttribute("aria-label") || el.title || ABIL_IN_LAB[el.dataset.in] || "";
    if (!said) return;
    if (txt) was.remove();
    const lab = said[0].toUpperCase() + said.slice(1).replace(/:$/, "");
    const w = document.createElement("label");
    w.className = "bpabf";
    const t = document.createElement("span");
    t.className = "bprtk";
    t.textContent = lab;
    el.before(w);
    w.append(t, el);
  });
}
// an ability's own choices are only read when it is used: what was picked is kept per character (ui.abIn), put back after a redraw,
// and told on a folded box
const abilOwn = x => x.matches(".abil-in") && !x.dataset.bind && !x.dataset.a;
function abilPicks(root) {
  root.querySelectorAll(".bpab .bpabil").forEach(row => {
    const P = (ST.ui.abIn || {})[row.dataset.n] || {},
      say = [];
    row.querySelectorAll(".bpabilui select, .bpabilui input").forEach(x => {
      const v = P[x.dataset.in];
      if (v !== undefined && abilOwn(x) && (x.tagName !== "SELECT" || [...x.options].some(o => o.value === v)))
        x.value = v;
      const t =
        x.tagName === "SELECT"
          ? (x.selectedOptions[0] || {}).textContent
          : x.type === "checkbox" || x.value === "0"
            ? ""
            : x.value;
      if (t && !/^\s*—/.test(t)) say.push(t.trim());
    });
    const el = row.querySelector(".abpick");
    if (!el) return;
    if (el.dataset.told) say.push(el.dataset.told);
    if (say.length) el.textContent = (el.parentElement.textContent ? " · " : "") + say.join(" · ");
    el.closest("button").title = el.parentElement.textContent;
  });
}
document.addEventListener("change", ev => {
  const x = ev.target,
    row = x.closest && x.closest(".bpab .bpabil");
  if (!row || !x.dataset.in || !abilOwn(x)) return;
  const A = (ST.ui.abIn = ST.ui.abIn || {});
  (A[row.dataset.n] = A[row.dataset.n] || {})[x.dataset.in] = x.value;
  persist();
});
function kitEnhance(root) {
  if (!root || !betaOn()) return;
  abilLabels(root);
  abilPicks(root);
  root.querySelectorAll('input[type="number"]').forEach(inp => {
    if (inp.disabled || inp.closest(KIT_SKIP) || inp.parentElement.classList.contains("kstep")) return;
    if (!inp.dataset.bind && !(inp.dataset.a && inp.dataset.ev === "change")) return; // a bare field read by a button: left as it is
    const w = document.createElement("span");
    w.className = "kstep";
    inp.replaceWith(w);
    const b = d => {
      const x = document.createElement("button");
      x.type = "button";
      x.className = "kstb";
      x.dataset.kstep = d;
      x.tabIndex = -1;
      x.setAttribute("aria-label", d > 0 ? "Increase" : "Decrease");
      x.textContent = d > 0 ? "+" : "−";
      return x;
    };
    w.append(b(-1), inp, b(1));
  });
  root.querySelectorAll("select").forEach(s => {
    if (s.multiple || s.disabled || s.closest(KIT_SKIP) || s.classList.contains("kit-h")) return;
    if (!s.dataset.bind && !(s.dataset.a && s.dataset.ev === "change")) return;
    const O = [...s.options];
    if (O.length < 2 || O.length > 5 || O.some(o => o.parentElement.tagName === "OPTGROUP")) return;
    const lab = O.map(o => o.textContent.trim());
    if (lab.some(l => l.length > 16) || lab.join("").length > 46) return;
    // a list of characters stays a drop-down (it grows and shrinks with the table)
    const names = new Set(TABS.map(t => tabName(t)));
    if (lab.filter(l => names.has(l)).length >= 2) return;
    const g = document.createElement("span");
    g.className = "bseg kseg";
    g.setAttribute("role", "radiogroup");
    if (s.getAttribute("aria-label")) g.setAttribute("aria-label", s.getAttribute("aria-label"));
    O.forEach((o, i) => {
      const x = document.createElement("button");
      x.type = "button";
      x.dataset.kseg = i;
      x.textContent = lab[i] || "—";
      x.setAttribute("role", "radio");
      x.setAttribute("aria-checked", o.selected);
      if (o.selected) x.className = "on";
      if (o.disabled) x.disabled = true;
      g.append(x);
    });
    s.classList.add("kit-h");
    s.tabIndex = -1;
    s.after(g);
  });
  segFit(root);
}
// a segmented choice whose buttons don't fit on one line gets even rows (style.css .kw: 2 and 3 stacked, 4 as 2 + 2, 5 as 3 + 2, 6 as 3 + 3)
const SEG_RO = new ResizeObserver(L =>
  segMeasure([...new Set(L.map(e => e.target))].flatMap(p => [...p.children].filter(segHas)))
);
const segHas = g => g.classList.contains("bseg") && !g.classList.contains("bxstages");
function segMeasure(L) {
  L.forEach(g => g.classList.remove("kw"));
  L.filter(g => {
    if (!g.offsetWidth) return false; // not shown yet: measured when its section opens
    return g.scrollWidth > g.clientWidth + 1 || g.lastElementChild.offsetTop > g.firstElementChild.offsetTop + 4;
  }).forEach(g => g.classList.add("kw"));
}
function segFit(root) {
  const L = [...root.querySelectorAll(".bseg")].filter(segHas);
  segMeasure(L);
  SEG_RO.disconnect();
  new Set(L.map(g => g.parentElement)).forEach(p => SEG_RO.observe(p));
}
// the kit's buttons: set the real control, then fire its change event (the shared handler saves it)
document.addEventListener(
  "click",
  ev => {
    const st = ev.target.closest("[data-kstep]");
    const sg = !st && ev.target.closest("[data-kseg]");
    if (!st && !sg) return;
    ev.preventDefault();
    ev.stopPropagation();
    let el;
    if (st) {
      el = st.parentElement.querySelector('input[type="number"]');
      if (!el) return;
      // with no minimum set, a count stops at 0; a modifier (manual roll modifiers, ± adjustments, situational) can go below
      const signed = /^manual\.|Adj$|\.sit$|^roll\.target$|bonus$|\.add$/i.test(el.dataset.bind || "");
      const step = +el.step || 1,
        lo = el.min !== "" ? +el.min : signed ? -Infinity : Math.min(0, +el.value || 0),
        hi = el.max !== "" ? +el.max : Infinity;
      const v = Math.max(lo, Math.min(hi, (+el.value || 0) + +st.dataset.kstep * step));
      if (String(v) === el.value) return;
      el.value = v;
    } else {
      el = sg.parentElement.previousElementSibling;
      if (!el || el.tagName !== "SELECT") return;
      const i = +sg.dataset.kseg;
      if (el.selectedIndex === i) return;
      el.selectedIndex = i;
    }
    el.dispatchEvent(new Event("change", { bubbles: true }));
  },
  true
);
// a Play column: beta-play.js draws it from the mockup
function betaColumn(s, i, isAct) {
  return bpColumn(s, i, isAct);
}
// the phone's bottom tab bar (CSS shows it only at phone width)
function betaNav(page) {
  const n = betaNewCount(),
    w = TABS.reduce((a, t) => a + (t.incoming || []).length, 0);
  const b = (v, l, extra) =>
    `<button class="${page === v ? "on" : ""}" data-a="bPage" data-v="${v}" ${page === v ? 'aria-current="page"' : ""}>${l}${extra || ""}</button>`;
  return `<nav class="bnav" aria-label="Pages">${b("play", "Play", w ? `<span class="badge">${w}</span>` : "")}${b("log", "Log", n ? `<span class="bnew">${n}</span>` : "")}${b("sheet", "Sheet")}<button data-a="bRecap">Recap</button><button data-a="bNavMore">More</button></nav>`;
}
// the phone's pinned button: the next answer to a roll against this character, else the open composer's Roll button. A copy of
// that button (same action and data), so it does exactly what the one in the column does
function betaPin(app) {
  const root = document.documentElement.style;
  root.setProperty("--pin", "0px");
  const col = app.querySelector(".bcol");
  if (!col) return;
  const src = col.querySelector(".bpreact .bpbig") || col.querySelector(".bpcomp .bpfire");
  if (!src) return;
  const b = src.cloneNode(true);
  b.className =
    "bpinbtn" +
    (src.classList.contains("bpbig") ? " answer" : "") +
    (src.classList.contains("anyway") ? " anyway" : "");
  b.removeAttribute("data-tip");
  const n = (ST.incoming || []).length;
  if (src.classList.contains("bpbig"))
    b.insertAdjacentHTML("afterbegin", `<span class="bpink">Answer${n > 1 ? " 1 of " + n : ""}</span>`);
  const pin = document.createElement("div");
  pin.className = "bpin";
  const sum = src.classList.contains("bpfire") && col.querySelector(".bpbar2 .bpsums");
  if (sum) {
    const d = document.createElement("div"),
      def = col.querySelectorAll(".bpbar2 .bpdef");
    d.className = "bpinl";
    d.innerHTML = sum.innerHTML + (def.length === 1 ? '<span class="muted">·</span>' + def[0].innerHTML : "");
    pin.appendChild(d);
  }
  if (b.disabled && b.title) {
    const d = document.createElement("div");
    d.className = "bpinl badline small";
    d.textContent = "✕ " + b.title;
    pin.appendChild(d);
    const near = col.querySelector(".bpnear button");
    if (near) d.appendChild(near.cloneNode(true));
  }
  pin.appendChild(b);
  app.appendChild(pin);
  root.setProperty("--pin", (pin.offsetHeight | 0) + "px"); // the pop-ups sit above it
}
function betaBars(s, sC) {
  const mb = sC.parts.find(p => p.n === "Main Body") || sC.parts[0];
  const hp = mb ? [sC.hpOf(mb.n), sC.maxOf(mb.n)] : [0, 0];
  const row = (k, cu, mx, cls) =>
    `<div class="bbar ${cls}"><span class="k">${esc(k)}</span><span class="track"><i style="width:${mx > 0 ? Math.max(0, Math.min(100, (cu / mx) * 100)) : 0}%"></i></span><b class="v">${cu}<span class="sub">/${mx}</span></b></div>`;
  return `<div class="bbars">${row((mb ? mb.n : "HP") + blurTag(s, "HP"), hp[0], hp[1], "hp" + (hp[1] && hp[0] / hp[1] <= 0.25 ? " low" : ""))}${row("Mana" + blurTag(s, "MM"), s.cur.mm, sC.stats.MM, "mm")}${row("PP" + blurTag(s, "PP"), s.cur.pp, sC.ppMax, "pp")}</div>
   <div class="bpills"><span>AP <b>${s.cur.ap}/${sC.stats.AP}</b></span><span title="Mana Recovery">MR <b>${sgn(sC.stats.MR)}</b></span><span>SP <b>${s.cur.sp}/${sC.stats.SP}</b></span>${s.id.type !== "Enemy" ? `<span>Corruption <b>${sC.corr}</b></span>` : ""}<span>Turn <b>${s.cur.turn}</b></span></div>`;
}
// the Combat Log beside the columns: everyone's log lines in the order they happened, newest on top
function betaGather(from) {
  const L = [];
  TABS.forEach(t =>
    (t.log || [])
      .slice()
      .reverse()
      .forEach((l, k) => {
        if ((l.t || 0) > (from || 0))
          L.push({ t, l, i: t.log.length - 1 - k, who: tabName(t), col: sideColor(sideOf(logActor(t, l))) });
      })
  );
  return L.sort((a, b) => (a.l.t || 0) - (b.l.t || 0));
}
const betaQuiet = l => /^(Triggered|Not asked|Example encounter opened)/.test(l.title || "");
function betaNewCount() {
  const T = tableOf();
  return betaGather(T.recap.all || betaBattleStart()).filter(x => !betaQuiet(x.l)).length;
}
function betaBattleStart() {
  let b = 0;
  TABS.forEach(t => (t.log || []).forEach(l => l.title === "Battle started" && (l.t || 0) > b && (b = l.t || 0)));
  return b ? b - 1 : 0;
}
// a log line's body in plain words: what was rolled, damage, HP and other changes, contests, AP, where it went. "" when the
// body has no roll arithmetic to translate (then it is shown as written)
const BL_OPEN = new Set();
function blPlain(l) {
  const b = String(l.body || "");
  if (!/\bd\d+\s*=|\bdmg\b|\bvs\b \d|[−-]\d+ HP\b/.test(b)) return "";
  const out = [];
  let m = /\bd(\d+)\s*=\s*(\d+)\s*→\s*(-?\d+)/.exec(b);
  if (m) out.push("rolled " + m[3] + (m[2] !== m[3] ? " (the d" + m[1] + " showed " + m[2] + ")" : " on a d" + m[1]));
  if (/Top 20%/i.test(b)) out.push("top 20%");
  if (/Bottom 20%/i.test(b)) out.push("bottom 20%");
  m = /(\d+) dmg/.exec(b);
  if (m) out.push(m[1] + " damage");
  const hp = b.match(/([A-Z][A-Za-z]+(?: [A-Z][a-z]+)?(?: \d)?) ([−-]\d+) HP/g);
  if (hp) hp.slice(0, 3).forEach(x => out.push(/[−-]0 HP/.test(x) ? "no damage got through" : x.replace("-", "−")));
  m =
    /\b(Evasion|Barrier|Escape|Struggle|Resistance|Parry|Shield|Damage Negation) (\d+) vs (\d+)(?::\s*([a-z ]+))?/.exec(
      b
    );
  if (m) out.push(m[1] + " " + m[2] + " against " + m[3] + (m[4] ? ": " + m[4].trim() : ""));
  // a Curse's Resistance Roll: and what the Curse then did
  if (m && /^Curse: /.test(l.title || "")) {
    const t = b
      .slice(m.index + m[0].length)
      .replace(/^[^·]*· /, "")
      .trim();
    if (t && t.length < b.length - m.index - m[0].length + 1) out.push(t);
  }
  // part of a hit negated: how much; the whole roll negated: just that
  const neg = [...b.matchAll(/(\d+) negated/g)].reduce((a, x) => a + +x[1], 0);
  if (neg) out.push(neg + " of it negated");
  else if (/\bnegated\b/i.test(b) && !/\d+ negated/.test(b) && !(m && m[4])) out.push("negated");
  m = /([−-]\d+) AP\b/.exec(b);
  if (m) out.push(m[1].replace("-", "−") + " AP");
  m = /([−-]\d+) (?:MM|Mana)\b/.exec(b);
  if (m && !/^[−-]0$/.test(m[1])) out.push(m[1].replace("-", "−") + " Mana");
  m = /PP ([+−-]\d+)/.exec(b);
  if (m) out.push("PP " + m[1]);
  m = /sent to ([^·]+)/.exec(b);
  if (m) out.push("at " + m[1].trim());
  return out.join(" · ");
}
// ---- Sheet › Rolls & log (v0.7.25.0): rolls are made on Play; here are what is waiting, the last results and this character's log
function brPage() {
  const R = ST.roll,
    pend = (ST.incoming || []).length,
    pr = ST.prompts.length;
  const waiting =
    pend || pr
      ? `<div class="brpend"><span>${[pend ? pend + " incoming roll" + (pend > 1 ? "s" : "") : "", pr ? pr + " prompt" + (pr > 1 ? "s" : "") : ""].filter(Boolean).join(" and ")} waiting for ${esc(tabName(ST))}</span><button class="sm primary" data-a="bPage" data-v="play">Answer on Play ▸</button></div>`
      : "";
  const res = (k, l, x, none) =>
    `<div class="brres"><span class="bprtk">${l}</span><div class="brresv"><b class="num${x ? " copyable" : ""}" ${x ? `data-a="copyRoll" data-k="${k}" title="Click to copy a summary of this roll"` : ""}>${x ? x.total : "–"}</b><div class="small ${x ? "" : "muted"}">${x ? esc(x.calc) : none}</div></div></div>`;
  const last = bxCard(
    "br_last",
    "Last rolls",
    R.lastC || R.lastS ? "tap a result to copy it" : "nothing rolled yet",
    `<div class="brress">${res("C", "Combat roll", R.lastC, "No combat roll yet.")}${res("S", "Sensitivity roll", R.lastS, "No Sensitivity roll yet.")}</div><div class="bxbtns"><button class="sm primary" data-a="bPage" data-v="play">Roll on Play ▸</button><span class="tiny muted">Act, React and Sensitivity Rolls are made in the character's column.</span></div>`,
    true
  );
  const f = LAYOUT.brF || "all";
  let L = ST.log.map((l, i) => ({ t: ST, l, i, who: tabName(ST), col: sideColor(sideOf(logActor(ST, l))) }));
  const all = L.length;
  if (f === "rolls") L = L.filter(x => x.l.rt || /Roll|roll/.test(x.l.title || ""));
  const fb = (k, l) => `<button class="${f === k ? "on" : ""}" data-a="brF" data-v="${k}">${l}</button>`;
  const log = bxCard(
    "br_log",
    "Log",
    all + " line" + (all === 1 ? "" : "s"),
    `<div class="brlh"><span class="bseg">${fb("all", "Everything")}${fb("rolls", "Rolls only")}</span><span class="bxbtns"><button class="sm" data-a="exportLog" title="${esc(tabName(ST))}'s own log as a file">Export</button><button class="sm" data-a="clOpen" title="Every character's log in one file, in the order things happened">Combat log (all)…</button><button class="sm danger" data-a="clearLog">Clear</button></span></div><div class="blog brlog">${blRows(L.slice(0, 400), tableOf().recap.all || 0) || `<div class="small muted">${all ? "No rolls in the log." : "Nothing yet. This character's rolls and changes appear here."}</div>`}</div>`,
    true
  );
  return `<div class="bxpage">${waiting}${last}${log}</div>`;
}
ACT.brF = el => {
  LAYOUT.brF = el.dataset.v;
  render();
};
// Combat Log rows, newest first, with a Turn heading where the turn changes (shared by the Combat Log and Sheet › Rolls & log)
function blRows(L, mark) {
  let lastTurn = null;
  const rows = L.map(x => {
    const tn = x.l.turn | 0,
      head = tn !== lastTurn ? `<div class="blturn">Turn ${tn}</div>` : "";
    lastTurn = tn;
    // the line in plain words (what was rolled, what it did); the exact numbers open with ▸
    const key = TAB_ID(x.t) + ":" + (x.l.t || x.i),
      plain = blPlain(x.l),
      open = BL_OPEN.has(key);
    const nums = (x.l.body || "") + (x.l.mods ? "\n" + x.l.mods : "");
    return `${head}<div class="blrow copyable ${x.l.cls || ""} ${(x.l.t || 0) > mark ? "new" : ""}" data-a="bCopyLine" data-u="${TAB_ID(x.t)}" data-i="${x.i}" style="--c:${x.col}" title="Click to copy${x.l.code ? " (with its import code)" : ""}"><b class="blwho">${esc(x.who)}</b> ${rtChip(x.l)}<b>${esc(x.l.title)}</b>${x.l.code ? ' <span class="chip">code</span>' : ""}${plain ? `<div class="blplain">${esc(plain)}${nums ? ` <button class="blx" data-a="bLogNum" data-k="${esc(key)}" aria-expanded="${open}" title="${open ? "Hide" : "Show"} the exact numbers">${open ? "▾" : "▸"} numbers</button>` : ""}</div>${open ? `<div class="blnums">${esc(nums)}</div>` : ""}` : ` <span class="blbody">${esc(x.l.body || "")}</span>${x.l.mods ? `<div class="mods">${esc(x.l.mods)}</div>` : ""}`}</div>`;
  }).join("");
  return rows;
}
const BL_PREP = /^(Clothing added|Clothing removed|Held items put away|Max HP spread)/;
function blPairs(L) {
  const by = {};
  L.forEach(x => BP_ANS_RE.test(x.l.title || "") && (by[x.who] = by[x.who] || []).push(x));
  return L.filter(x => {
    const m = /^vs /.test(x.l.title || "") && x.l.title;
    if (!m) return true;
    return !Object.keys(by).some(
      n =>
        n !== x.who &&
        m.startsWith("vs " + n + ": ") &&
        by[n].some(y => Math.abs((y.l.t || 0) - (x.l.t || 0)) <= 60 && (y.l.title || "").includes(x.who + "'s "))
    );
  });
}
ACT.bLogPrep = () => {
  LAYOUT.logPrep = !LAYOUT.logPrep;
  persist();
  render();
};
function betaRail() {
  const T = tableOf(),
    f = LAYOUT.logF || "all",
    shown = new Set(betaPanes().map(TAB_ID)),
    mark = T.recap.all || 0;
  let L = betaGather(0);
  if (f === "shown") L = L.filter(x => shown.has(TAB_ID(x.t)));
  if (f === "active") L = L.filter(x => x.t === ST);
  if (f === "rolls") L = L.filter(x => x.l.rt || /Roll|roll/.test(x.l.title || ""));
  // both sides note the same result: the one who answered keeps the line, the roller's copy ("vs …") is left out; what was put on before
  // the battle is folded away
  if (f === "all" || f === "shown") L = blPairs(L);
  const b0 = betaBattleStart(),
    prep = x => b0 && (x.l.t || 0) < b0 && BL_PREP.test(x.l.title || ""),
    nPrep = L.filter(prep).length;
  if (nPrep && !LAYOUT.logPrep) L = L.filter(x => !prep(x));
  const total = L.length;
  L = L.reverse().slice(0, 250);
  const rows = blRows(L, mark);
  const fb = (k, l) => `<button class="${f === k ? "on" : ""}" data-a="bLogF" data-v="${k}">${l}</button>`;
  const nNew = betaNewCount();
  return `<aside class="brail"><div class="brh"><b>Combat Log</b><span class="muted small">${total} line${total === 1 ? "" : "s"}${nNew ? " · " + nNew + " new since the last Recap" : ""}</span><button class="sm bx" data-a="bLogHide" title="Hide the log">◂</button></div>
   <div class="brh2"><span class="bseg">${fb("all", "Everyone")}${fb("shown", "Columns")}${fb("active", esc(tabName(ST)))}${fb("rolls", "Rolls")}</span></div>
   <div class="brh2"><button class="sm primary" data-a="bRecap">Recap…</button>${tableOf().mode === "players" ? `<button class="sm" data-a="bSend">Send…</button><button class="sm" data-a="importOpen">Paste…</button>` : ""}<button class="sm" data-a="clOpen" title="Every character's log as a file">Export…</button>${f === "active" ? `<button class="sm" data-a="exportLog" title="${esc(tabName(ST))}'s own log as a file">Export ${esc(tabName(ST))}'s log</button>` : ""}</div>
   <div class="blog">${rows || '<div class="muted small" style="padding:10px">Nothing yet. Rolls, reactions and changes from every character appear here in order.</div>'}${nPrep ? `<button class="bplink blprep" data-a="bLogPrep">${LAYOUT.logPrep ? "Hide" : "Show"} ${nPrep} line${nPrep > 1 ? "s" : ""} from before the battle</button>` : ""}</div></aside>`;
}

// ---- Sheet page: the active character's full sheet, by tab
const SHEET_TABS = [
  ["build", "Build", ["s1", "s5", "s5a", "s6", "s8"]],
  ["gear", "Gear", ["s7"]],
  ["body", "Body & Pleasure", ["s3", "s4"]],
  ["rolls", "Rolls & log", ["s2"]],
  ["text", "Text sheet", ["s9"]],
  ["all", "Everything", ["s1", "s2", "s3", "s7", "s4", "s5", "s5a", "s6", "s8", "s9"]]
];
const SEC_FN = {
  s1: () => renderS1(),
  s2: () => renderS2(),
  s3: () => renderS3(),
  s7: () => renderS7(),
  s4: () => renderS4(),
  s5: () => renderS5(),
  s5a: () => renderS5a(),
  s6: () => renderS6(),
  s8: () => renderS8(),
  s9: () => renderS9()
};
function betaSheet() {
  const k = SHEET_TABS.some(x => x[0] === LAYOUT.sheetTab) ? LAYOUT.sheetTab : "build",
    tab = SHEET_TABS.find(x => x[0] === k);
  const nav = SHEET_TABS.map(
    ([id, l]) => `<button class="${id === k ? "on" : ""}" data-a="bSheetTab" data-v="${id}">${l}</button>`
  ).join("");
  return `<div class="bsheet"><div class="bsheethead"><div class="bname"><b>${esc(tabName(ST))}</b><span class="muted small">${esc(ST.id.type === "Enemy" ? ST.enemy.cat : ST.id.type + " · Level " + ST.lvl.level)}</span></div><div>${betaBars(ST, C)}</div><button class="sm" data-a="bPage" data-v="play">◂ Back to Play</button></div>
   <nav class="bseg bsheetnav">${nav}</nav>${k === "build" ? bbPage() : k === "gear" ? bgPage() : k === "body" ? bxPage() : k === "rolls" ? brPage() : k === "text" ? txPage() : (k === "all" ? renderForms() + renderMech() : "") + tab[2].map(id => SEC_FN[id]()).join("")}</div>`;
}

// ---- Recap: what happened since it was last shared, for everyone, one player or a journal
function betaRecapFrom(who, since) {
  const T = tableOf();
  if (since === "all") return 0;
  if (since === "battle") return betaBattleStart();
  return T.recap[who] || betaBattleStart();
}
function betaRecapText(who, since) {
  const from = betaRecapFrom(who, since);
  let L = betaGather(from).filter(x => !betaQuiet(x.l));
  if (who !== "all" && who !== "journal") {
    const mine = TABS.filter(t => tblPlayer(t) === who).map(tabName);
    L = L.filter(
      x => mine.includes(x.who) || mine.some(n => (x.l.body || "").includes(n) || (x.l.title || "").includes(n))
    );
  }
  if (!L.length) return "";
  const out = [];
  if (who === "journal") {
    let turn = null,
      para = [];
    const flush = () => para.length && out.push((turn ? "Turn " + turn + ". " : "") + para.join(" "));
    L.forEach(x => {
      const tn = x.l.turn | 0;
      if (tn !== turn) {
        flush();
        para = [];
        turn = tn;
      }
      const b = asc(x.l.body || "")
        .replace(/\s+/g, " ")
        .trim();
      para.push(asc(x.who) + ": " + asc(x.l.title) + (b ? " (" + b + ")" : "") + ".");
    });
    flush();
    return out.join("\n\n");
  }
  const mine =
    who === "all"
      ? ""
      : TABS.filter(t => tblPlayer(t) === who)
          .map(tabName)
          .join(", ");
  out.push(
    who === "all" ? "Since the last post:" : "For " + who + (mine ? " (" + mine + ")" : "") + ", since the last post:"
  );
  let turn = null;
  L.forEach(x => {
    const tn = x.l.turn | 0;
    if (tn !== turn) {
      out.push("— Turn " + tn + " —");
      turn = tn;
    }
    out.push(asc(x.who) + ": " + clRowText(x, {}));
  });
  // what each player still has to answer
  const wait = TABS.filter(t => (t.incoming || []).length && (who === "all" || tblPlayer(t) === who));
  if (wait.length)
    out.push(
      "",
      "Waiting: " +
        wait
          .map(t => tabName(t) + " (" + t.incoming.map(p => p.from + "'s " + p.label + " " + p.total).join(", ") + ")")
          .join("; ")
    );
  return out.join("\n");
}
function betaRecapOpen() {
  const R = BETA_RECAP,
    players = tblPlayers();
  if (R.who !== "all" && R.who !== "journal" && !players.includes(R.who)) R.who = "all";
  const txt = betaRecapText(R.who, R.since);
  const whoB = (v, l) =>
    `<button class="${R.who === v ? "on" : ""}" data-a="bRecapSet" data-k="who" data-v="${esc(v)}">${esc(l)}</button>`;
  const sinceB = (v, l) =>
    `<button class="${R.since === v ? "on" : ""}" data-a="bRecapSet" data-k="since" data-v="${v}">${l}</button>`;
  const last = tableOf().recap[R.who];
  $("#modal").innerHTML =
    `<div class="box brecap" role="dialog" aria-modal="true" aria-label="Recap"><h3 style="margin-top:0">Recap</h3>
   <div class="bml">For</div><div class="bseg">${whoB("all", "Everyone")}${players.map(p => whoB(p, p)).join("")}${whoB("journal", "Journal")}</div>
   <div class="bml">Since</div><div class="bseg">${sinceB("last", last ? "Last shared " + new Date(last).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Last shared (never: this battle)")}${sinceB("battle", "This battle")}${sinceB("all", "Everything")}</div>
   <textarea id="bRecapOut" rows="14" readonly>${esc(txt || "Nothing new to share.")}</textarea>
   <div class="flex" style="margin-top:10px;justify-content:flex-end"><button class="primary" data-a="bRecapCopy" ${txt ? "" : "disabled"}>Copy and mark as shared</button><button data-a="closeModal">Close</button></div></div>`;
  $("#modal").hidden = false;
}

// ---- Send (players run their own): the encounter state other sheets paste in
function betaSendCount() {
  const T = tableOf();
  if (T.mode !== "players") return 0;
  return betaGather(T.sent || 0).filter(x => x.t.ctl && !betaQuiet(x.l) && x.l.title !== "Roll imported").length;
}
function betaSendOpen() {
  const T = tableOf(),
    mine = TABS.filter(t => t.ctl),
    others = TABS.filter(t => !t.ctl),
    waitThere = others.reduce((a, t) => a + (t.incoming || []).length, 0);
  $("#modal").innerHTML =
    `<div class="box" role="dialog" aria-modal="true" aria-label="Send" style="max-width:620px"><h3 style="margin-top:0">Send</h3>
   <p class="small muted">Copy this and paste it into your chat. The other sheets use Paste, and the Waiting button walks them through anything they have to answer.</p>
   <ul class="small"><li><b>Controlled here:</b> ${mine.map(t => esc(tabName(t))).join(", ") || "nobody"} — their current state goes along.</li>
   <li><b>Rolls for other sheets:</b> ${
     waitThere
       ? waitThere +
         " waiting on " +
         others
           .filter(t => (t.incoming || []).length)
           .map(t => esc(tabName(t)))
           .join(", ")
       : "none"
   }.</li>
   <li><b>Since the last Send:</b> ${betaSendCount()} log line${betaSendCount() === 1 ? "" : "s"} from characters controlled here.</li></ul>
   <div class="flex" style="justify-content:flex-end;margin-top:10px"><button class="primary" data-a="bSendGo" data-v="enc">Copy encounter state</button><button data-a="bSendGo" data-v="mine" ${mine.length ? "" : "disabled"}>Copy only ${mine.length === 1 ? esc(tabName(mine[0])) : "my characters"}</button><button data-a="closeModal">Close</button></div></div>`;
  $("#modal").hidden = false;
}

// ---- Table setup
// betaTableOpen (Table setup) is in beta-dlg.js since v0.7.33.0
// items on the ground at a position (v0.7.35.0): a strip of chips (the item, whose it was); at your own position each chip has its
// Pick up / Take button with the AP cost (the same pileTake action), elsewhere it says to move there
function bPileStrip(g) {
  const L = (ENC.piles || {})[g.id] || [];
  if (!L.length) return "";
  const here = groupOf(ST) === g,
    c = pileCost(ST);
  return `<div class="bpile"><span class="bpileh">On the ground <b>${L.length}</b></span>${L.map(x => {
    const own = x.owner === TAB_ID(ST);
    return `<span class="bpilec" title="${esc(itemName(x.o))} · ${esc(own ? "yours" : pileWho(x))}${here ? "" : " · move here to pick it up"}"><b>${esc(itemName(x.o))}</b>${pileElevChip(x)}<span class="tiny muted">${own ? "yours" : esc(pileWho(x))}</span>${here && pileHiddenFrom(x, ST) ? `<span class="tiny muted">Hidden</span>` : here ? `<button class="sm" data-a="pileTake" data-id="${x.o.id}">${own ? "Pick up" : "Take"}${c ? " · " + c + " AP" : ""}</button>` : ""}</span>`;
  }).join("")}</div>`;
}

// ---- Auto-react: roll a character's reactions in order, the first contest each time, until nothing is left to answer
function betaAutoReact(st) {
  const prev = ST;
  ST = st;
  C = compute(ST);
  let guard = 0,
    did = 0;
  try {
    while (guard++ < 24) {
      const L = ST.incoming || [];
      if (!L.length || !$("#modal").hidden) break;
      const p = L[0],
        sig = JSON.stringify([L.length, p.id, p.done, p.tried, p.skipped]);
      const chain = defenseChain(p, C, ST),
        first = chain[0] || [],
        next = contestKeys(p, first).length ? first : chain[1] || first,
        contests = contestKeys(p, next);
      if (contests.length) ACT.incDefend({ dataset: { id: p.id, k: contests[0][0] } });
      else ACT.bpDN({ dataset: { id: p.id } }); // Damage Negation (when there is any), then Accept
      did++;
      C = compute(ST);
      const L2 = ST.incoming || [],
        p2 = L2[0];
      if (p2 && JSON.stringify([L2.length, p2.id, p2.done, p2.tried, p2.skipped]) === sig) break; // nothing moved: leave it to the player
    }
    while ((ST.sensQ || []).length && guard++ < 48 && $("#modal").hidden) {
      ACT.sensReact({ dataset: { id: ST.sensQ[0].id } });
      did++;
    }
  } finally {
    if (TABS.includes(prev)) ST = prev;
    C = compute(ST);
  }
  return did;
}
// Solo with "Enemies react on their own": after anything changes, controlled Enemies answer what reached them
let BETA_AUTO_BUSY = false;
function betaAfterCommit() {
  if (!BETA_LIVE || BETA_AUTO_BUSY || !betaOn()) return;
  const T = ENC.table;
  if (!T || T.mode !== "solo" || !T.autoEnemy) return;
  const L = TABS.filter(t => t.id.type === "Enemy" && (t.incoming || []).length);
  if (!L.length) return;
  BETA_AUTO_BUSY = true;
  setTimeout(() => {
    try {
      L.forEach(t => betaAutoReact(t));
      persist();
      render();
    } finally {
      BETA_AUTO_BUSY = false;
    }
  }, 0);
}

const BETA_ACT = {
  bPage(el) {
    LAYOUT.page = el.dataset.v === "sheet" ? "sheet" : el.dataset.v === "log" ? "log" : "play";
    BETA_MENU = false;
    commit();
    window.scrollTo(0, 0);
  },
  bSheetTab(el) {
    LAYOUT.sheetTab = el.dataset.v;
    const t = SHEET_TABS.find(x => x[0] === el.dataset.v);
    if (t && t[0] !== "all") t[2].forEach(id => openSec(ST, id));
    commit();
  },
  // a character chip: make them the active character, showing their column if it isn't (at most 4; a fifth replaces the
  // last) and scrolling to it. On a phone: switch to them
  bShow(el, ev) {
    if (ev && ev.target.closest(".x,.beye")) return;
    const s0 = TABS[+el.dataset.i];
    if (s0 && !betaPhone() && TABS.length > 1) {
      const id = TAB_ID(s0),
        P = betaPanes().map(TAB_ID);
      const was = ST;
      ST = s0;
      C = compute(ST);
      if (!P.includes(id)) {
        const k = betaSlot(P, was);
        if (P.length > 1) showToast(tabName(tabOf(P[k])) + "'s column now shows " + tabName(s0));
        P[k] = id;
        LAYOUT.panes = P;
        LAYOUT.n = P.length;
      }
      commit();
      const col = document.querySelector(`.pane[data-pane="${CSS.escape(id)}"]`);
      if (col && col.scrollIntoView) col.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
      return;
    }
    return BETA_ACT.bEye(el, ev);
  },
  // the eye on a chip: show or hide their column
  bEye(el, ev) {
    const s = TABS[+el.dataset.i];
    if (!s) return;
    if (betaPhone() || TABS.length < 2) {
      ST = s;
      C = compute(ST);
      if (LAYOUT.page === "log") LAYOUT.page = "play";
      commit();
      window.scrollTo(0, 0);
      return;
    }
    const id = TAB_ID(s);
    let P = betaPanes().map(TAB_ID);
    if (P.includes(id)) {
      if (P.length === 1) return;
      P = P.filter(x => x !== id);
      if (ST === s) ST = tabOf(P[0]);
    } else {
      const k = betaSlot(P, ST);
      if (P.length > 1) showToast(tabName(tabOf(P[k])) + "'s column now shows " + tabName(s));
      P[k] = id;
      ST = s;
    }
    LAYOUT.panes = P;
    LAYOUT.n = P.length;
    C = compute(ST);
    commit();
  },
  // the Sheet drop-down: whose sheet (and the active character)
  bSheetWho(el) {
    const s = tabOf(el.value);
    if (!s) return;
    ST = s;
    C = compute(ST);
    LAYOUT.page = "sheet";
    commit();
  },
  bPos() {
    LAYOUT.posOpen = !LAYOUT.posOpen;
    commit();
  },
  // the phone's More: the menu sits in the top bar
  bNavMore() {
    BETA_MENU = true;
    $("#topbar").innerHTML = betaTop();
    window.scrollTo(0, 0);
  },
  // the Sheets drop-down: how many columns; fewer keeps the active character's, more fills them with the next characters
  bCols(el) {
    const n = Math.max(1, Math.min(4, +(el.value || el.dataset.v) || 1));
    const P0 = betaPanes().map(TAB_ID);
    let P = P0;
    if (n < P0.length) {
      const me = TAB_ID(ST);
      const keep = P0.filter((id, i) => id === me || (LAYOUT.anchor && i === 0));
      P = keep.concat(P0.filter(id => !keep.includes(id))).slice(0, n);
      P.sort((a, b) => P0.indexOf(a) - P0.indexOf(b));
    }
    LAYOUT.panes = P;
    LAYOUT.n = n;
    commit();
  },
  bLogF(el) {
    LAYOUT.logF = el.dataset.v;
    commit();
  },
  bLogHide() {
    LAYOUT.logHide = true;
    commit();
  },
  bLogShow() {
    LAYOUT.logHide = false;
    commit();
  },
  bPosToggle(el) {
    setTimeout(() => {
      LAYOUT.posOpen = el.open;
      persist();
    });
  },
  // a log line's exact numbers: show or hide
  bLogNum(el, ev) {
    if (ev) ev.stopPropagation();
    const k = el.dataset.k;
    if (BL_OPEN.has(k)) BL_OPEN.delete(k);
    else BL_OPEN.add(k);
    render();
  },
  bCopyLine(el) {
    const t = tabOf(el.dataset.u),
      l = t && t.log[+el.dataset.i];
    if (!l) return;
    copyText(copyFormat(tabName(t) + ": " + l.title + " — " + (l.body || ""), l.code)).then(ok =>
      showToast(ok ? (l.code ? "Log line and code copied" : "Log line copied") : "Couldn't copy")
    );
  },
  bMenu() {
    BETA_MENU = !BETA_MENU;
    $("#topbar").innerHTML = betaTop();
  },
  bTheme(el) {
    TABS.forEach(t => (t.ui.theme = el.dataset.v === "dull" ? "dark" : el.dataset.v));
    commit();
  },
  // colour-blind safe colours: a switch on top of any theme, for every open character like the theme
  bCb(el) {
    TABS.forEach(t => (t.ui.cb = el.checked ? 1 : 0));
    commit();
  },
  bDensity(el) {
    TABS.forEach(t => (t.ui.density = el.dataset.v));
    commit();
  },
  bClassic() {
    SETTINGS.classic = true;
    BETA_MENU = false;
    commit();
  },
  bNewLayout() {
    SETTINGS.classic = false;
    commit();
  },
  bTable() {
    BETA_MENU = false;
    $("#topbar").innerHTML = betaTop();
    betaTableOpen();
  },
  bMode(el) {
    tableOf().mode = el.value;
    tblPreset();
    commit();
    betaTableOpen();
  },
  bMe(el) {
    tableOf().me = el.value;
    tblPreset();
    commit();
    betaTableOpen();
  },
  bAsk(el) {
    tableOf().ask = !!el.checked;
    commit();
  },
  bAutoEnemy(el) {
    tableOf().autoEnemy = !!el.checked;
    commit();
  },
  bPlayer(el) {
    const t = tabOf(el.dataset.id);
    if (!t) return;
    t.id.player = el.value.trim();
    if (tableOf().mode === "players") tblPreset();
    commit();
    betaTableOpen();
  },
  bPreset() {
    tblPreset();
    commit();
    betaTableOpen();
    showToast("Control set for every character");
  },
  bRecap() {
    BETA_MENU = false;
    betaRecapOpen();
  },
  bRecapSet(el) {
    BETA_RECAP[el.dataset.k] = el.dataset.v;
    betaRecapOpen();
  },
  async bRecapCopy() {
    const R = BETA_RECAP,
      txt = betaRecapText(R.who, R.since);
    if (!txt) return;
    const ok = await copyText(txt);
    const now = Date.now(),
      T = tableOf();
    T.recap[R.who] = now;
    if (R.who === "all") tblPlayers().forEach(p => (T.recap[p] = now));
    $("#modal").hidden = true;
    commit();
    showToast(ok ? "Recap copied and marked as shared" : "Couldn't copy: select the text and copy it by hand");
    if (!ok) betaRecapOpen();
  },
  bSend() {
    betaSendOpen();
  },
  async bSendGo(el) {
    const list = el.dataset.v === "mine" ? TABS.filter(t => t.ctl) : TABS;
    const txt = await stateExport(list, el.dataset.v !== "mine");
    tableOf().sent = Date.now();
    $("#modal").hidden = true;
    commit();
    syncCopy(txt, el.dataset.v === "mine" ? "State of " + list.map(tabName).join(", ") : "Encounter state");
  },
  bAskCopy() {
    const L = ST.incoming || [];
    if (!L.length) return;
    const txt = L.map(p => {
      const order = defenseChain(p, C, ST, true)
        .map(g => [...new Set(g.map(k => RNAME[k]))].join(" or "))
        .filter(Boolean)
        .join(" → ");
      return `${p.from} rolled ${p.label} ${p.total}${p.top ? " (top 20%)" : ""} against ${tabName(ST)}${p.part ? "'s " + p.part : ""}. Reactions, in order: ${order || "none"}. How does ${tabName(ST)} react?`;
    }).join("\n");
    copyText(asc(txt)).then(ok => showToast(ok ? "Question copied" : "Couldn't copy"));
  },
  bAutoReact(el) {
    const p = el.closest(".pane[data-pane]"),
      t = (p && tabOf(p.dataset.pane)) || ST;
    const n = betaAutoReact(t);
    commit();
    if (!n) showToast("Nothing it could answer on its own");
  }
};
Object.assign(ACT, BETA_ACT);
// a character chip is a span (it holds the ✕ button): Enter or Space on it acts like a click
document.addEventListener("keydown", ev => {
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.classList && ev.target.classList.contains("bchip")) {
    ev.preventDefault();
    ev.target.click();
  }
});
// ---- drag to reorder: a character's chip, or their column header, dropped before or after another character's. A mouse drags
// at once; a finger holds for a moment first (so the chip strip still scrolls)
let BDRAG = null;
function bdragTarget(x, y, D = BDRAG) {
  const el = document.elementFromPoint(x, y);
  if (D && (D.kind === "tok" || D.kind === "grp")) return encDropAt(el, D);
  const t = el && el.closest("[data-drag]");
  return t && D && t.dataset.drag !== D.uid && (t.dataset.kind || "") === D.kind ? t : null;
}
function bdragMark(t, x) {
  document.querySelectorAll(".bdropl,.bdropr,.bdropin").forEach(e => {
    e.classList.remove("bdropl", "bdropr", "bdropin");
    delete e.dataset.cost;
  });
  if (!t) return null;
  if (t.dataset.pdrop || t.dataset.plane || t.dataset.pterr) {
    t.classList.add("bdropin");
    if (BDRAG) t.dataset.cost = encDropLabel(BDRAG, t);
    return null;
  }
  const r = t.getBoundingClientRect(),
    after = x > r.left + r.width / 2;
  t.classList.add(after ? "bdropr" : "bdropl");
  return after;
}
function bdragStart() {
  BDRAG.on = true;
  if (BDRAG.kind === "tok" || BDRAG.kind === "grp") BDRAG.iv = setInterval(bdragAuto, 30);
  BDRAG.src.classList.add("bdragging");
  document.body.classList.add("bdragon");
}
function bdragEnd(drop, ev) {
  const D = BDRAG;
  BDRAG = null;
  if (!D) return;
  clearTimeout(D.timer);
  clearInterval(D.iv);
  document.body.classList.remove("bdragon");
  D.src.classList.remove("bdragging");
  if (!D.on) return;
  const t = drop && bdragTarget(ev.clientX, ev.clientY, D),
    after = t && bdragMark(t, ev.clientX);
  bdragMark(null);
  // the click that ends a drag doesn't toggle the chip
  const swallow = e => {
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 0);
  if (!t) return;
  if (D.kind === "tok" || D.kind === "grp") return encDrop(D, t);
  const from = TABS.findIndex(s => TAB_ID(s) === D.uid);
  if (from < 0) return;
  const [s] = TABS.splice(from, 1);
  let to = TABS.findIndex(x => TAB_ID(x) === t.dataset.drag);
  if (to < 0) return TABS.splice(from, 0, s);
  TABS.splice(to + (after ? 1 : 0), 0, s);
  // the columns follow the new order
  const ix = id => TABS.findIndex(x => TAB_ID(x) === id);
  if (Array.isArray(LAYOUT.panes)) LAYOUT.panes.sort((a, b) => ix(a) - ix(b));
  commit();
}
document.addEventListener("pointerdown", ev => {
  if (!BETA_LIVE || !betaOn() || ev.button > 0 || ev.target.closest("button.x,input,select,textarea")) return;
  const src = ev.target.closest("[data-drag]");
  if (!src || TABS.length < 2) return;
  BDRAG = {
    uid: src.dataset.drag,
    kind: src.dataset.kind || "",
    src,
    x: ev.clientX,
    y: ev.clientY,
    on: false,
    touch: ev.pointerType !== "mouse"
  };
  if (BDRAG.touch) BDRAG.timer = setTimeout(() => BDRAG && bdragStart(), 380);
});
document.addEventListener("pointermove", ev => {
  if (!BDRAG) return;
  const far = Math.abs(ev.clientX - BDRAG.x) + Math.abs(ev.clientY - BDRAG.y) > 6;
  if (!BDRAG.on) {
    if (!far) return;
    if (BDRAG.touch) {
      // moved before the hold: it's a scroll, not a drag
      clearTimeout(BDRAG.timer);
      BDRAG = null;
      return;
    }
    bdragStart();
  }
  BDRAG.lx = ev.clientX;
  BDRAG.ly = ev.clientY;
  bdragMark(bdragTarget(ev.clientX, ev.clientY), ev.clientX);
});
// while a character or group is dragged in the Encounter, holding near the panel's (or the screen's) top or bottom edge scrolls it
function bdragAuto() {
  const D = BDRAG;
  if (!D || !D.on || D.ly == null || (D.kind !== "tok" && D.kind !== "grp")) return;
  const y = D.ly,
    p = document.querySelector(".bpos2");
  if (p) {
    const r = p.getBoundingClientRect();
    if (y < r.top + 44 && p.scrollTop > 0) p.scrollTop -= 12;
    else if (y > r.bottom - 44 && p.scrollTop + p.clientHeight < p.scrollHeight) p.scrollTop += 12;
  }
  if (y < 56) window.scrollBy(0, -12);
  else if (y > innerHeight - 56) window.scrollBy(0, 12);
  bdragMark(bdragTarget(D.lx, y), D.lx);
}
document.addEventListener("pointerup", ev => bdragEnd(true, ev));
document.addEventListener("pointercancel", ev => {
  if (BDRAG && BDRAG.on) return; // a held finger: keep the drag (touchmove below stops the scroll)
  bdragEnd(false, ev);
});
document.addEventListener(
  "touchmove",
  ev => {
    if (BDRAG && BDRAG.on) {
      ev.preventDefault();
      const t = ev.touches[0];
      bdragMark(bdragTarget(t.clientX, t.clientY), t.clientX);
      BDRAG.lx = t.clientX;
      BDRAG.ly = t.clientY;
    }
  },
  { passive: false }
);
document.addEventListener("touchend", () => {
  if (BDRAG && BDRAG.on && BDRAG.lx != null) bdragEnd(true, { clientX: BDRAG.lx, clientY: BDRAG.ly });
});
// ---- Encounter: the groups in three lanes by their range from one group ("Seen from": the active character's, or one picked):
// Here, Far, Distant. Dragging a character is a move, by the movement rules and with their own AP (moveTo): onto a group card,
// Near that group; onto an empty part of the Far or Distant lane, that range from the Seen-from group. Free Move (a switch in the
// header, kept with the layout) places them instead: no AP, no rules, logged; it also lets a whole group be dragged by its header
// into a lane, which sets its range from the Seen-from group. Tapping a token makes that character active
function encFocus() {
  encNormalize();
  return ENC.groups.find(g => g.id === LAYOUT.encFrom) || groupOf(ST) || ENC.groups[0];
}
const encFree = () => !!LAYOUT.freeMove;
let BETA_MOVESEL = ""; // a phone: the character picked to move
// a token can be dragged unless it is a copy of a character played on another sheet
const encCanDrag = s => !(tableOf().mode === "players" && !s.ctl);
function betaEncounter() {
  const F = encFocus(),
    G = ENC.groups,
    free = encFree(),
    T = tableOf();
  const me = groupOf(ST);
  // a phone moves by tapping: tap a character (selected), then the group or lane they go to; each shows what a tap there does
  const ph = betaPhone(),
    sel = ph && BETA_MOVESEL && tabOf(BETA_MOVESEL) ? BETA_MOVESEL : "";
  if (!sel) BETA_MOVESEL = "";
  const badge = t =>
    sel ? `<span class="ptbadge">${esc(encDropLabel({ kind: "tok", uid: sel }, { dataset: t }))}</span>` : "";
  const dynCls = d => (d === "Surrounded" ? "neg" : d === "Harmonized" || d === "Outnumber" ? "pos" : "");
  const near = me ? me.members.filter(m => m !== TAB_ID(ST)).map(m => tabName(tabOf(m))) : [];
  const sum = `${esc(tabName(ST))}: <b>${esc(groupDyn(ST).dyn)}</b> · ${near.length ? "Near " + esc(near.join(", ")) : "nobody Near"}`;
  const tok = s => {
    const d = groupDyn(s).dyn,
      drag = encCanDrag(s);
    return `<span class="ptok${s === ST ? " cur" : ""}${drag ? "" : " fixed"}${sel === TAB_ID(s) ? " sel" : ""}" data-a="${ph && drag ? "bTokSel" : "bTokActive"}" data-id="${TAB_ID(s)}" ${drag ? `data-drag="${TAB_ID(s)}" data-kind="tok"` : ""} role="button" tabindex="0" style="--side:${sideColor(sideOf(s))}" title="${esc(tabName(s))} · ${esc(sideOf(s))} · ${esc(d)}: ${esc(DYN_NOTE[d])}${drag ? (free ? " Drag to place (Free Move)." : " Drag to move (" + s.cur.ap + " AP).") : " Moves on its own sheet."} Tap to make active.">${s.id.img ? `<img src="${esc(s.id.img)}" alt="">` : `<i class="dot"></i>`}<b>${esc(tabName(s))}</b><span class="ptap num" title="AP">${s.cur.ap} AP</span><span class="chip ${dynCls(d)}">${esc(d)}</span>${elevOf(s) !== "Grounded" ? `<span class="chip" title="Elevation Level">${esc(elevOf(s))}${s.cur.ff ? " ↓" : ""}</span>` : ""}</span>`;
  };
  const card = (g, tags) => {
    const mem = g.members.map(tabOf).filter(Boolean);
    return `<div class="pgc${g === me ? " mine" : ""}${g === F ? " focus" : ""}${sel ? " ptarget" : ""}" data-pdrop="${g.id}" ${sel ? `data-a="bEncTap" data-k="pdrop" data-v="${g.id}"` : ""}><div class="pgch" ${free && g !== F ? `data-drag="${g.id}" data-kind="grp" title="Free Move: drag the group into a lane to set its range from ${esc(groupLabel(F))}"` : ""}><b>${esc(groupLabel(g))}</b>${g === me ? '<span class="pgr here">you</span>' : ""}${badge({ pdrop: g.id })}${free && g !== F ? '<span class="pgrip" aria-hidden="true">⠿</span>' : ""}</div><div class="pgct">${mem.map(tok).join("")}</div>${tags || ""}${bPileStrip(g)}${g === me ? takeCardHTML() : ""}</div>`;
  };
  // a Terrain stands in the lane it is in from the Seen-from group, with everyone at it inside its card (reg/terrain.js)
  const U = { card, tok, F, me, sel, badge },
    draw = x => (x.members ? card(x) : terrUnit(x, U)),
    top = terrOn()
      ? [...new Set(G.map(terrRoot).concat(terrList().filter(x => !x.at && x.size !== "All-Encompassing")))]
      : G,
    root = terrOn() ? terrRoot(F) : F;
  const laneN = L => {
    const n = L.filter(x => x.members || (x.size === "Tiny" && G.some(g => g.at === x.id))).length;
    return [[n, "group"], [L.length - n, "Terrain"]].filter(x => x[0]).map(([c, w]) => c + " " + w + (c > 1 ? "s" : "")).join(" · "); // prettier-ignore
  };
  const lane = (k, lab, L) =>
    `<div class="plane pl-${k.toLowerCase()}${sel && k !== "Here" ? " ptarget" : ""}" ${k === "Here" ? "" : `data-plane="${k}"`} ${sel && k !== "Here" ? `data-a="bEncTap" data-k="plane" data-v="${k}"` : ""}><div class="plh">${lab}<span class="tiny muted">${laneN(L)}</span>${k === "Here" ? "" : badge({ plane: k })}</div><div class="plc">${L.map(draw).join("") || `<div class="plempty tiny muted">${k === "Here" ? "" : (ph ? "Tap a character, then here, to move " : "Drop a character here to move ") + k + " from " + esc(groupLabel(F))}</div>`}</div></div>`;
  const far = top.filter(g => g !== root && relOf(F, g) === "Far"),
    dist = top.filter(g => g !== root && relOf(F, g) === "Distant");
  const from = `<label class="inline small">Seen from <select data-a="bEncFrom" data-ev="change" style="width:auto">${G.map(g => `<option value="${g.id}" ${g === F ? "selected" : ""}>${esc(groupLabel(g))}${g === me ? " (" + esc(tabName(ST)) + ")" : ""}</option>`).join("")}</select></label>`;
  const sw = `<label class="bbswl pfree" title="Free Move: dragging places characters without AP or movement rules (GM setup), and group cards can be dragged into a lane to set ranges"><span class="bpsw"><input type="checkbox" data-a="bFreeMove" data-ev="change" ${free ? "checked" : ""}><span></span></span>Free Move</label>`;
  return `<section class="bpos2 lanes${free ? " free" : ""}"><div class="bposh"><b>Encounter</b><span class="small">${sum}</span><span class="pghead">${from}${sw}<button class="sm" data-a="terrNew" title="Add a Terrain (optional GM rules)">+ Terrain</button><button class="sm" data-a="bPos">Close</button></span></div>
   ${sel ? `<div class="pselbar small"><span>Moving <b>${esc(tabName(tabOf(sel)))}</b>${free ? " (Free Move: no AP)" : ` (${tabOf(sel).cur.ap} AP)`}: tap a group to move Near it, or the Far or Distant lane.</span><button class="sm" data-a="bTokSel" data-id="${sel}">Cancel</button></div>` : ""}
   ${ph ? `<div class="tiny muted pghint">Tap a character, then tap the group or lane they go to. ${free ? "Free Move: no AP, no movement rules." : "It costs their AP and follows the movement rules."}</div>` : free ? `<div class="pfreebar small">Free Move: dragging places characters with no AP and no movement rules. Drag a group by its header into a lane to set its range from ${esc(groupLabel(F))}.</div>` : `<div class="tiny muted pghint">Drag a character onto a group to move Near it, or into the Far or Distant lane to move that far from ${esc(groupLabel(F))}. It costs their AP and follows the movement rules. Tap a character to make them active.</div>`}
   ${terrStrip()}<div class="planes">${lane("Here", "Here", [root])}${lane("Far", "Far", far)}${lane("Distant", "Distant", dist)}</div>
   ${elevBarHTML()}${pileSpotsHTML()}<details class="encinfo"><summary title="About ranges and moving">ⓘ Ranges and moving</summary><div class="tiny muted">The same group is Near. Far: no Physical attacks unless Sharpshooter. Distant: also −10 to Spells. AOE Combat Spells hit a whole group (allies too); Omni hits everyone but the caster. Moving from Near or Distant to Far costs 1 AP, Far to Distant 1, Far to Near 1, Distant to Near 2. A Threatened or Surrounded character must win Escape Rolls to leave; Bound or Penetrated characters (and those Binding or Penetrating) can't move. Teams are set in Table setup.</div><div class="tiny muted" style="margin-top:4px">Terrain (optional): + Terrain adds one. Anyone Near its Edge can Enter for no AP, at any time in their Turn; to Leave (no AP) they must be back at the Edge. Moving further in or out costs AP like any move. Whoever is Near a Medium or Massive Terrain needn't be in the same group.</div></details></section>`;
}
// where a drag lands: a group card (Near it) or a lane (that range from the Seen-from group); a group card drags only to lanes
function encDropAt(el, D) {
  if (!el) return null;
  if (D.kind === "grp") return el.closest("[data-plane]");
  return el.closest("[data-pterr]") || el.closest("[data-pdrop]") || el.closest("[data-plane]");
}
// what a drop would do, shown on the target while dragging
function encDropLabel(D, t) {
  const F = encFocus();
  if (D.kind === "grp") {
    const g = ENC.groups.find(x => x.id === D.uid);
    return g && relOf(F, g) === t.dataset.plane
      ? "already " + t.dataset.plane
      : "set " + t.dataset.plane + " from " + groupLabel(F);
  }
  const s = tabOf(D.uid),
    mine = s && groupOf(s);
  if (!s) return "";
  if (t.dataset.pterr) return terrDropLabel(s, t.dataset.pterr, encFree());
  let tg, to;
  if (t.dataset.pdrop) {
    tg = ENC.groups.find(x => x.id === t.dataset.pdrop);
    to = "Near";
  } else {
    tg = F;
    to = t.dataset.plane;
  }
  if (!tg) return "";
  if (encFree()) return tg === mine && to === "Near" ? "already here" : "place · free";
  const r = relOf(mine, tg);
  if (r === to || (tg === mine && to === "Near")) return "already " + to;
  if (gaapOn(s)) return to + " · 0 AP (Chasm)";
  const cost = MOVE_COST[r + ">" + to] || 1,
    why = moveHeld(s).concat(noMoveFx(s) ? [noMoveFx(s).name] : []);
  return `${to} · ${cost} AP${s.cur.ap < cost ? " (has " + s.cur.ap + ")" : ""}${why.length ? " · ⚠ " + why[0].replace(/^it is /, "") : ""}`;
}
async function encDrop(D, t) {
  const F = encFocus();
  if (D.kind === "grp") {
    const g = ENC.groups.find(x => x.id === D.uid),
      k = t.dataset.plane;
    if (!g || !F || g === F || !/^(Far|Distant)$/.test(k) || !encFree()) return;
    ENC.rel[relKey(g.id, F.id)] = k;
    log("Encounter (Free Move)", groupLabel(g) + " is " + k + " from " + groupLabel(F));
    return commit();
  }
  const s = tabOf(D.uid);
  if (!s || !encCanDrag(s)) return;
  if (t.dataset.pterr) return terrDrop(s, t.dataset.pterr, encFree());
  const mine = groupOf(s);
  if (t.dataset.pdrop) {
    const tg = ENC.groups.find(x => x.id === t.dataset.pdrop);
    if (!tg || tg === mine) return;
    if (encFree()) {
      placeIn(s, tg.id);
      s.log.unshift({
        title: "Placed (Free Move)",
        body: "Near " + groupLabel(groupOf(s) || tg),
        turn: s.cur.turn,
        t: Date.now()
      });
      return commit();
    }
    return moveTo(s, tg, "Near");
  }
  const to = t.dataset.plane;
  if (!/^(Far|Distant)$/.test(to) || !F) return;
  if (encFree()) {
    if (mine === F && mine.members.length === 1) return; // a group can't be at a range from itself
    const n = splitOff(s);
    if (n === F) return;
    ENC.rel[relKey(n.id, F.id)] = to;
    encNormalize();
    s.log.unshift({
      title: "Placed (Free Move)",
      body: to + " from " + groupLabel(F),
      turn: s.cur.turn,
      t: Date.now()
    });
    return commit();
  }
  return moveTo(s, F, to);
}
Object.assign(ACT, {
  // a phone: select the character to move (again: cancel)
  bTokSel(el) {
    BETA_MOVESEL = BETA_MOVESEL === el.dataset.id ? "" : el.dataset.id;
    render();
  },
  // a phone: the group (Near it) or lane (that range from the Seen-from group) the selected character goes to
  async bEncTap(el) {
    const uid = BETA_MOVESEL;
    if (!uid || !/^(pdrop|plane|pterr)$/.test(el.dataset.k)) return;
    BETA_MOVESEL = "";
    try {
      await encDrop({ kind: "tok", uid }, { dataset: { [el.dataset.k]: el.dataset.v } });
    } finally {
      render();
    }
  },
  bTokActive(el) {
    const s = tabOf(el.dataset.id);
    if (!s) return;
    ST = s;
    C = compute(ST);
    LAYOUT.encFrom = "";
    commit();
  },
  bEncFrom(el) {
    LAYOUT.encFrom = el.value;
    commit();
  },
  bFreeMove(el) {
    LAYOUT.freeMove = !!el.checked;
    commit();
  },
  // Table setup: teams
  bTeamAdd() {
    const i = document.querySelector("#bTeamNew"),
      n = ((i && i.value) || "").trim();
    if (!n || teamList().includes(n)) return;
    (ENC.teams = ENC.teams || []).push(n);
    commit();
    ACT.bTable();
  },
  bTeamDel(el) {
    const n = el.dataset.k;
    ENC.teams = (ENC.teams || []).filter(t => t !== n);
    TABS.forEach(s => {
      if (s.side === n) delete s.side;
    });
    commit();
    ACT.bTable();
  },
  bTeamSet(el) {
    const s = tabOf(el.dataset.id);
    if (!s) return;
    s.side = el.value;
    commit();
  }
});
// the More menu closes on a click anywhere else
document.addEventListener("click", ev => {
  if (BETA_MENU && !ev.target.closest(".bmore,[data-a=bNavMore]")) {
    BETA_MENU = false;
    const tb = document.querySelector("#topbar .bmore");
    if (tb)
      tb.innerHTML = `<button class="sm" data-a="bMenu" aria-haspopup="true" aria-expanded="false">More ▾</button>`;
  }
});
