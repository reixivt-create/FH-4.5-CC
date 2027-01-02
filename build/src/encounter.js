// ======================= ENCOUNTER: CHARACTER TABS, ROLLS AGAINST OTHER CHARACTERS, ROLL SUMMARIES =======================
// TABS holds every open character state; ST is always one of them. Rolls made "against" another tab queue an entry in that
// character's ST.incoming, where the defender can accept it, negate it, or contest it with their own reactionary rolls.
let TABS = [];
const TAB_ID = st => st.uid || (st.uid = uid());
function tabOf(id) {
  return TABS.find(s => TAB_ID(s) === id);
}
// compute() for a character that isn't the active one (helpers read the global ST, so swap it briefly)
function computeFor(st) {
  if (st === ST && C) return C;
  const prev = ST;
  ST = st;
  try {
    return compute(st);
  } finally {
    ST = prev;
  }
}
function openTab(st, silent) {
  st = migrate(st);
  if (TABS.some(s => s.uid === st.uid)) st.uid = uid();
  st.incoming = st.incoming || [];
  TABS.push(st);
  ST = st;
  if (!silent) window.scrollTo(0, 0);
}
function tabName(st) {
  return st.id.name || "Unnamed";
}

function renderTabs() {
  return `<div class="tabbar">${TABS.map((s, i) => {
    const n = (s.incoming || []).length;
    return `<span class="ctab ${s === ST ? "on" : ""}" data-a="tabGo" data-i="${i}" title="${esc(tabName(s))} · ${esc(s.id.type)}">${s.id.img ? `<img class="thumb" src="${esc(s.id.img)}" alt="">` : ""}${s.ctl ? `<span class="accent" title="Controlled here: states from other sheets leave it as it is">● </span>` : ""}<b>${esc(tabName(s))}</b><span class="tiny muted"> ${esc(s.id.type === "Enemy" ? s.enemy.cat : s.id.type)}</span>${hasHenshin(s) && isTransformed(s) ? ` <span class="tiny accent">✦ ${esc(formName(s))}</span>` : ""}${TABS.length > 1 && groupOf(s) ? ` <span class="tiny muted" title="${esc(groupLabel(groupOf(s)))}">${groupLabel(groupOf(s)).replace("Group ", "G")}</span>` : ""}${n ? `<span class="badge" title="${n} roll${n > 1 ? "s" : ""} made against this character">${n}</span>` : ""}<button class="x" data-a="tabClose" data-i="${i}" title="Close tab">✕</button></span>`;
  }).join("")}
   <button class="sm" data-a="tabNew" title="New blank character in a new tab">+ New</button><button class="sm" data-a="tabDup" title="Copy this character into a new tab (e.g. several identical enemies)">Duplicate</button>${layoutControls()}</div>`;
}

// ---- reactionary chains (Base Mechanics: Roll Order)
// all: every step, finished ones too (the order shown on the incoming card)
// the HP a body part has left after a hit, for the Accept log: " (12 / 133 HP left)"
const hpLeftTxt = (st, part) => {
  const c = computeFor(st);
  return " (" + (c.hpOf(part) | 0) + " / " + (c.maxOf(part) | 0) + " HP left)";
};
// Options After Being Bound: an Opponent's Offensive Rolls made while they are Bound can't be Evaded by the one who Grappled them
// with their Arms (unless they Release them); a Tentacle or Hair Tendril Grappling can't Evade a roll aimed at it
function bindsWithArms(tst, p) {
  if (isHordeT(tst)) return false; // an Enemy Horde continues to make other Actions unhindered while Binding
  if (!tst || !p || !p.fromId || typeof holdsOf !== "function") return false;
  return holdsOf(tst).bind.some(x => {
    if (TAB_ID(x.t) !== p.fromId) return false;
    const w = ((x.t.boundBy || {})[x.limb] || {}).with || "";
    return /Arm|Hand/.test(w) || (!!w && /Tentacle|Tendril/.test(w) && p.part === w);
  });
}
function defenseChain(p, tC, tst, all, any) {
  const has = k => (tC.dice[k] | 0) > 0 && (any || !tC.dice.disabled.has(k)); // any: the Disabled ones too (rxAnyway)
  let chain;
  if (p.type === "ATT" || p.type === "SPELL") chain = ["EVA", "BAR"];
  // Lewd | Evasion → Barrier: Struggle against a Lewd is only Wiggle (Defense While Bound Or Penetrated, holds.js boundOptions)
  else if (p.type === "LEW") chain = ["EVA", "BAR"];
  // Curse | Resistance; Grapple | Evasion → Barrier / Shield (Evasion is disabled while the Legs are Bound; the Shield is its own
  // reaction, reg/item.js). No Escape against a Grapple (user ruling 2026-11-22): Escape is rolled by choice, against the
  // Bound Roll Strength, once per Bound limb a turn (actions.js escLimbUsed)
  else if (p.type === "CUR") chain = ["RES"];
  else if (p.type === "GRA") chain = ["EVA", "BAR"];
  else if (p.type === "VIO") {
    const h = holeFor(p.zone);
    const stg = h ? tst.pen[h] | 0 : 0;
    chain = stg >= 5 ? ["BAR"] : stg > 0 ? ["STR", "BAR"] : ["EVA", "BAR"];
  } else chain = [];
  if (p.def) chain = p.def.slice();
  // Higher Dimensional Body: Evasion can Challenge anything Targeting them
  if (typeof hdbOn === "function" && hdbOn(tst) && !chain.some(g => g.split("|").includes("EVA")))
    chain = chain.length ? ["EVA|" + chain[0]].concat(chain.slice(1)) : ["EVA"];
  // reactions the roll ignores (Autosuggestion: Curse past Resistance, Violate past Struggle)
  if (p.noDef && p.noDef.length)
    chain = chain
      .map(g =>
        g
          .split("|")
          .filter(k => !p.noDef.includes(k))
          .join("|")
      )
      .filter(Boolean);
  // Stages of Penetration: a Tentacle currently Penetrating can't Evade a roll aimed at it
  if (
    p.part &&
    /Tentacle/.test(p.part) &&
    typeof holdsOf === "function" &&
    holdsOf(tst).pen.some(x => x.with === p.part)
  )
    chain = chain
      .map(g =>
        g
          .split("|")
          .filter(k => k !== "EVA")
          .join("|")
      )
      .filter(Boolean);
  if (p.noBar)
    chain = chain
      .map(g =>
        g
          .split("|")
          .filter(k => k !== "BAR")
          .join("|")
      )
      .filter(Boolean);
  // no Mana Barrier while their Wall is up, or while they are made incapable of Casting Spells (Anti-Magic: noSpells)
  if ((tst.cur && tst.cur.wall) || (typeof fxFlag === "function" && fxFlag(tst, "noSpells")))
    chain = chain
      .map(g =>
        g
          .split("|")
          .filter(k => k !== "BAR")
          .join("|")
      )
      .filter(Boolean);
  if (p.undodge || bindsWithArms(tst, p) || (p.part === "Hair Tendrils" && tendrilsBound(tst)))
    chain = chain
      .map(g =>
        g
          .split("|")
          .filter(k => k !== "EVA")
          .join("|")
      )
      .filter(Boolean);
  // Vulnerable (Special Status Effect): no defending against Lewd or Violate Rolls (Chastity Barrier is its own reaction)
  if ((p.type === "LEW" || p.type === "VIO") && (tst.status || []).some(s => s.name === "Vulnerable")) chain = [];
  const done = p.done || [];
  if (all)
    return chain
      .map(s => s.split("|"))
      .map(g => g.filter(has))
      .filter(a => a.length);
  return chain
    .map(s => s.split("|"))
    .filter(g => !g.some(k => done.includes(k)))
    .map(g => g.filter(has))
    .filter(a => a.length);
}
const OUT_TEXT = {
  ATT: p => p.dmg + " damage to " + p.part,
  SPELL: p => p.dmg + " Spell Damage to " + p.part,
  GRA: p => (p.lasso ? "pulled Near, with Knock Down" : p.part + " Bound (Bound Roll Strength " + p.bstr + ")"),
  LEW: p =>
    p.blocked
      ? "Blocked with " + p.blocked + ": no Sensitivity Roll"
      : "Lewd: Sensitivity Roll on " + (ZONENAME[p.zone] || p.zone),
  VIO: p =>
    p.blocked
      ? "Blocked with " + p.blocked + ": no penetration or Sensitivity Roll"
      : "Violate: " + (holeFor(p.zone) || ZONENAME[p.zone] || p.zone) + " penetration +1 stage and a Sensitivity Roll",
  CUR: p => "Curse lands"
};

// the contest buttons as [defence sent, roll shown]: with rule indomitable, Evasion / Escape / Struggle are rolled as Resistance (incDefend),
// so they show as one Resistance button; against Attacks and Spells there is none (its reaction negates damage instead); none if that roll is Disabled
function contestKeys(p, next) {
  if (!regRule(ST, "indomitable")) return next.map(k => [k, k]);
  const out = [];
  let res = false;
  for (const k of next) {
    if (!["EVA", "ESC", "STR"].includes(k)) {
      out.push([k, k]);
      continue;
    }
    if (k === "EVA" && ["ATT", "SPELL"].includes(p.type)) continue;
    if (res || C.dice.disabled.has(k)) continue;
    res = true;
    out.push([k, "RES"]);
  }
  return out;
}
// the reactionary rolls in the order they are meant to be made (Base Mechanics: Roll Order): each step, what has been tried, what is next
function rxOrderHTML(p) {
  const done = p.done || [],
    indo = regRule(ST, "indomitable"),
    atk = ["ATT", "SPELL"].includes(p.type);
  const steps = defenseChain(p, C, ST, true)
    .map(g => ({
      over: g.some(k => done.includes(k)),
      skipped: g.some(k => (p.skipped || []).includes(k)),
      // Indomitable rolls Resistance in these places, and against an Attack negates damage instead of rolling
      names: [
        ...new Set(
          g.filter(k => !(indo && k === "EVA" && atk)).map(k => (indo && ["EVA", "ESC", "STR"].includes(k) ? "RES" : k))
        )
      ].map(k => RNAME[k])
    }))
    .filter(x => x.names.length);
  if (!steps.length) return "";
  let current = false;
  const parts = steps.map((x, i) => {
    const on = !x.over && !current;
    if (on) current = true;
    return `<span class="rxstep ${x.over ? "over" : on ? "on" : ""}"><b>${i + 1}</b> ${esc(x.names.join(" or "))}${x.skipped ? " skipped" : x.over ? " ✕" : ""}</span>`;
  });
  return `<div class="rxorder small"><span class="muted">Reaction order:</span> ${parts.join('<span class="muted"> → </span>')}<span class="muted"> → </span><span class="rxstep ${current ? "" : "on"}">${current ? "lands if none succeed" : "Accept: it lands"}</span></div>`;
}
function sensQHTML() {
  return (ST.sensQ || [])
    .map(
      q =>
        `<div class="prompt"><b>${esc(q.p.from)}</b>'s <b>${esc(q.p.label)}</b> landed at your <b>${esc(ZONENAME[q.p.zone] || q.p.zone)}</b>: Sensitivity Roll to make.<div class="flex" style="margin-top:6px"><button class="sm primary" data-a="sensReact" data-id="${q.id}">Roll Sensitivity (d${C.dice.SEN})</button></div></div>`
    )
    .join("");
}
function renderIncoming() {
  const L = ST.incoming || [],
    HH = heldHTML() + pullBackHTML();
  if (!L.length)
    return (ST.sensQ || []).length || HH
      ? `<div class="card incoming" data-j="inc"><h4>⚔ Reactions for ${esc(tabName(ST))}</h4>${HH}${sensQHTML()}</div>`
      : "";
  return `<div class="card incoming" data-j="inc"><h4>⚔ Rolls against ${esc(tabName(ST))} <span class="r small muted">${L.length} pending${L.length > 1 ? ", answer top first" : ""}</span></h4>${HH}${L.map(
    (p, cardI) => {
      const chain = defenseChain(p, C, ST);
      const first = chain[0] || [];
      // no contest at this step (Indomitable against an Attack): the step after it is the one on offer
      const next = contestKeys(p, first).length ? first : chain[1] || first;
      const contests = contestKeys(p, next);
      const noStep = !contests.length;
      const others = splitBtn(p) + reactButtons(p, first) + rxButtons(p) + dnButton(p);
      return `<div class="prompt">${L.length > 1 ? `<b class="rxnum">${cardI + 1}</b> ` : ""}<b>${esc(p.from)}</b> rolled <b>${esc(p.label)}</b> = <b>${p.total}</b>${p.top ? " (top 20%)" : ""} at your <b>${p.cloth ? esc(p.cloth.part + " clothing (" + p.cloth.name + (p.cloth.whole ? ", whole piece" : "") + ")") : esc(p.type === "VIO" ? holeFor(p.zone) || ZONENAME[p.zone] || p.zone : p.type === "LEW" ? (p.part || "—") + " (" + (ZONENAME[p.zone] || p.zone) + ")" : p.part || "—")}</b>.<div class="small">If it lands: ${esc(p.cloth ? clothOutText(p) : p.textSpell && p.type === "ATT" ? p.textSpell + " takes effect (see its rule text)" : OUT_TEXT[p.type] ? OUT_TEXT[p.type](p) : p.label)}.${p.tried && p.tried.length ? ` <span class="muted">Already failed: ${p.tried.map(t => esc(t)).join(", ")}.</span>` : ""}${p.sent ? ` <span class="muted">Sent in state ${p.sent | 0}.</span>` : ""}</div>${rxOrderHTML(p)}
      <div class="flex" style="margin-top:6px">${contests
        .map(
          ([k, r]) =>
            `<button class="sm primary" data-a="incDefend" data-id="${p.id}" data-k="${k}" title="Roll ${RNAME[r]} with this character's modifiers; ${ST.id.type === "Enemy" ? "must beat" : "must equal or beat"} ${p.total}${r !== k ? " (Indomitable: Resistance in place of " + RNAME[k] + ")" : ""}">Contest: ${RNAME[r]}${r !== k ? " (Indomitable)" : ""} (d${C.dice[r]} ${sgn(C.rolls[r] ? C.rolls[r].add : 0)})</button>`
        )
        .join(
          ""
        )}${contests.length ? `<button class="sm" data-a="incSkip" data-id="${p.id}" data-k="${next.join(" ")}" title="Don't roll this one: go straight to the next reaction">Skip ${esc([...new Set(contests.map(([, r]) => RNAME[r]))].join(" or "))}</button>` : ""}${others ? `<span class="rxgap small muted">Other reactions:</span>${others}` : ""}<span class="rxgap"></span><button class="sm ${noStep ? "primary" : ""}" data-a="incAccept" data-id="${p.id}">Accept outcome</button><button class="sm" data-a="incNegate" data-id="${p.id}">Negate</button>${!next.length ? '<span class="small muted">No reactionary roll left to contest with.</span>' : ""}</div>${holdOptions(p) ? `<div class="flex" style="margin-top:4px">${holdOptions(p)}${boundOptions(p)}</div>` : ""}</div>`;
    }
  ).join("")}${sensQHTML()}</div>`;
}

// ---- attacker side: who a roll is aimed at (single character, a whole Group for AOE / Whirlwind Dance, everyone for Omni)
function rollMode() {
  const R = ST.roll,
    ts = curTraitSpell(),
    spell = R.type.startsWith("SPELL:") || !!ts,
    tp = ts ? tsType(ts) : R.spType;
  // Counter Dodge / Parry follow-ups are single-target; Dedicated Warrior (~Technique~): One AOE can be used per Turn
  if (
    R.counter &&
    R.vs === R.counter.vs &&
    !(counterAoeOK() && ((spell && tp === "AOE") || (R.type === "ATT" && R.whirl && regRule(ST, "whirlwind"))))
  )
    return "single";
  {
    const sr = curSR();
    if (sr && sr.aoe)
      return sr.aoe === "group" || sr.aoe === "groupFar"
        ? "group"
        : sr.aoe === "all" || sr.aoe === "allOpp"
          ? "omni"
          : "near";
    if (sr && sr.whirlOK && R.whirl && regRule(ST, "whirlwind") && sr.whirlOK()) return "whirl";
  }
  if (spell && tp === "Omni") return "omni";
  if (spell && tp === "AOE") return "group";
  if (R.type === "ATT" && R.whirl && regRule(ST, "whirlwind")) return "whirl";
  if (R.type === "ATT" && R.szAtk && sizeAtk(ST) === "group") return "group"; // a Super Giant's Attack on a Group
  return "single";
}
// a Spell pulled to a Spell Magnet or a Spellbound character (reg/magic-r-y.js spellAttract): how many targets it stood in for
let SPELL_CONC = 1;
function rollTargets() {
  const L = rollTargetsRaw();
  SPELL_CONC = 1;
  SPELL_ITEM = null;
  if (!isSpellRoll() || typeof spellAttract !== "function") return L;
  const a = spellAttract(L, spellTierNow());
  SPELL_CONC = a.n;
  if (a.L === L && L.length && REG_N && !L.some(x => x !== ST && succNear(x))) {
    const b = idealBound(); // an Ideal Spellbound Item, after a Spell Magnet and a Spellbound Character
    if (b && !(ST.roll.vsAim === "item" && ST.roll.vsItem === b.o.id)) {
      SPELL_ITEM = b;
      SPELL_CONC = L.length;
      return [b.t];
    }
  }
  return a.L;
}
function rollTargetsRaw() {
  const cx = isSpellRoll() && curTraitSpell();
  return cx && cx.e.cdef ? cxTargets(cx.e.cdef, rollTargetsAll()) : rollTargetsAll();
}
function rollTargetsAll() {
  if (isSpellRoll()) {
    const ts = curTraitSpell();
    if (ts && (REGS[ts.name] || {}).selfOnly) return [ST]; // a Spell that only changes its caster
  }
  const R = ST.roll,
    mode = rollMode();
  if (R.terrE && terrOn() && mode === "single" && terrElec()) return terrElec(); // Fulgur through a Water Terrain
  if (mode === "omni") {
    const sr = curSR();
    if (sr && sr.aoe === "allOpp") return TABS.filter(s => s !== ST && !isAlly(s, ST)); // every Opponent, at any range
    if (sr && sr.aoe === "all" && sr.notSelf) return TABS.filter(s => s !== ST);
    return TABS.filter(s => s !== ST || R.omniSelf); // Base Mechanics, Omni: the caster can exclude themselves (an option)
  }
  if (mode === "near") {
    const sr = curSR();
    if (sr.aoe === "nearFar") return TABS.filter(s => s !== ST && ["Near", "Far"].includes(rangeBetween(ST, s)));
    return TABS.filter(s => s !== ST && rangeBetween(ST, s) === "Near" && (sr.aoe === "near" || !isAlly(s, ST)));
  }
  if (mode === "group" || mode === "whirl") {
    encNormalize();
    const g = ENC.groups.find(x => x.id === R.vsGroup);
    if (!g) return [];
    const M = g.members
      .map(tabOf)
      .filter(s => s && s !== ST && ((mode === "group" && !(curSR() || {}).boostAoe) || !isAlly(s, ST)));
    // an Enemy Horde: AOE Actions can affect Multiple Groups at Once as long as they are Far from them (2 / 3 / 4 Groups)
    if (mode === "group" && isHordeT(ST) && R.hGroups)
      ENC.groups
        .filter(x => x !== g && R.hGroups[x.id] && relOf(groupOf(ST), x) === "Far" && relOf(groupOf(ST), g) === "Far")
        .slice(0, (HORDE_AOE[hordeU(ST).size] || 2) - 1)
        .forEach(x => x.members.map(tabOf).forEach(s => s && s !== ST && !M.includes(s) && M.push(s)));
    // Large Explosive: the characters Far from the group too
    if (mode === "group" && (curSR() || {}).aoe === "groupFar")
      TABS.forEach(s => {
        if (
          s !== ST &&
          !M.includes(s) &&
          !g.members.includes(TAB_ID(s)) &&
          g.members.some(id => {
            const m = tabOf(id);
            return m && rangeBetween(m, s) === "Far";
          })
        )
          M.push(s);
      });
    return M;
  }
  const t = R.vs && tabOf(R.vs);
  // an Enemy Horde: Single-Target Actions can affect Multiple Characters within a Group (Team 1 … Army Region 12)
  if (t && t !== ST && isHordeT(ST) && R.hMore) {
    const g = groupOf(t),
      more = hordeOn(R.hMore, 99)
        .map(tabOf)
        .filter(x => x && x !== t && x !== ST && groupOf(x) === g)
        .slice(0, (hordeU(ST).idx | 0) - 1);
    return [t].concat(more);
  }
  return t && (t !== ST || isSpellRoll()) ? [t] : [];
}
// Spells (Combat Spells and Magic Trait Spells) may target the caster, e.g. to buff themselves
const isSpellRoll = () => ST.roll.type.startsWith("SPELL:") || ST.roll.type.startsWith("TSPELL:");
const multiTarget = () => rollMode() !== "single";
// Action Order: a Single Roll for every target, or up to Six Rolls (roll.nRolls)
// Actions that Target several Body Parts of one Character: Dense, Breath, Whirlwind Dance with Music
const partsRoll = () => {
  const t = ST.roll.type || "";
  return (
    denseAim() ||
    (/^SR:/.test(t) && !!(curSR() || {}).allParts) ||
    (rollMode() === "whirl" && typeof musicOn === "function" && musicOn(ST) && rollTargets().length === 1)
  );
};
// "Likewise, Reactionary Rolls against Actions that Target Multiple Body Parts at Once can be done as either a Single Roll or for Each
// Body Part that is Targeted": the incoming roll becomes one for each Body Part, each with its own reaction and outcome
const canSplit = p => !!p && !p.item && !p.cloth && !(p.tried || []).length && (p.multiParts || []).length > 1;
function splitParts(st, p) {
  const L = st.incoming || [],
    i = L.indexOf(p),
    has = computeFor(st).parts.map(x => x.n);
  if (i < 0 || !canSplit(p)) return;
  const P = [p.part].concat(p.multiParts.filter(x => x !== p.part)).filter(x => has.includes(x)),
    base = JSON.stringify(p),
    lab = p.label;
  L.splice(i, 1, ...P.map((x, j) => partCopy(j ? JSON.parse(base) : p, x, j, lab + " (" + x + ")")));
}
// one Body Part's share; Equipped Items (Dense) are hit once, with the first
function partCopy(p, x, j, label) {
  if (j) {
    p.id = uid();
    delete p.dense;
  }
  return Object.assign(p, { part: x, multiParts: [x], label });
}
const splitBtn = p =>
  canSplit(p)
    ? `<button class="sm" data-a="incParts" data-id="${p.id}" title="Action Order: a Reactionary Roll for Each Body Part that is Targeted, instead of a Single Roll">React for each Body Part (${p.multiParts.length})</button>`
    : "";
const nRollsSel = R =>
  sel(
    "roll.nRolls",
    [1, 2, 3, 4, 5, 6].map(n => [n, n === 1 ? "Single Roll" : n + " Rolls"]),
    +R.nRolls || 1,
    'title="Action Order: a Single Roll for every target (or Body Part), or up to Six Rolls (the ones after the first get their own)"'
  );
// Physical attacks need the target Near (Sharpshooter / Vacuum Blast reach further); Spells take −10 against Distant
// rule spellsNear (Sharpshooter): their Spells only reach Near
// Elevation Levels (reg/elevation.js elevBlock): a Near-Ranged Action can't reach a Near character at an Elevation the table says No
// to; a Submerged character can only Target themselves or their Items
function rangeBlock(key, spell) {
  const T = rollTargets().filter(t => !((spell || key === "CUR") && poppetAims(ST, t)));
  if (!T.length && rollTargets().length) return ""; // all through a Poppet (reg/item-combat.js)
  if (spell && spellsNearOn(ST)) {
    const far = T.filter(t => t !== ST && rangeBetween(ST, t) !== "Near");
    return far.length
      ? "Spells only reach Near characters (Sharpshooter): " +
          far.map(tabName).join(", ") +
          " is " +
          rangeBetween(ST, far[0])
      : elevBlock(T, true);
  }
  if (!key || spell || !OFFR.includes(key)) return elevBlock(T, false);
  if (anyRangeOn(ST) || regFirst("rangeOK", ST, key)) return elevBlock(T, false);
  const far = T.filter(t => rangeBetween(ST, t) !== "Near");
  return far.length
    ? "Physical " + RNAME[key] + " can't reach " + far.map(tabName).join(", ") + " (" + rangeBetween(ST, far[0]) + ")"
    : elevBlock(T, true);
}
// a record's rule rangeMod {Distant, Near} replaces this for its owner's Offensive Rolls (Eagle Eyed)
function rangePenalty(spell, off, key) {
  const T = rollTargets().filter(t => !((spell || key === "CUR") && poppetAims(ST, t))),
    at = r => T.some(t => rangeBetween(ST, t) === r);
  const rm = off && regRule(ST, "rangeMod");
  let v = spell && T.some(t => rangeBetween(ST, t) === "Distant" && !regRule(t, "seenFar")) ? -10 : 0;
  /* rule seenFar: no Distant penalty against them */ if (rm && T.length)
    v = at("Distant") ? rm.Distant | 0 : at("Near") ? rm.Near | 0 : v;
  if (off && !spell && T.length && REG_N) v = regReduce("rangeMod", ST, v, key, T);
  if (v < 0 && carnalRoll()) v = 0;
  return (spell || off) && terrOn() ? v + Math.min(0, ...T.map(t => terrPen(ST, t))) : v; // Deep inside a Terrain (reg/terrain.js)
}
// a Grapple Roll aims at a limb: the Main Body needs a special that targets it (sr.part, Waist Grab)
function graNoMain(type, sr, tC, part) {
  if (type !== "GRA" || (sr && sr.part) || part !== "Main Body") return part;
  const L = tC.parts.filter(x => x.n !== "Main Body");
  return (L.find(x => /Arm/.test(x.n)) || L[0] || { n: part }).n;
}
// Base Mechanics, Body Part Interaction: the rolls each of these body parts can be targeted with (Attack / Grapple / Curse; Lewd and
// Violate aim at Zones, zoneBlock). A Grapple placing Pacification Equipment can still target the Head and the Snake Body (user
// ruling 2026-11-26: a Head Grapple with Pacification Equipment is allowed). Grapple Roll Traits are Specials, not limited here.
const PART_TARGET = [
  [/^Head$/, ["ATT", "CUR"], true],
  [/Horn/, ["ATT", "GRA"], false],
  [/Tongue/, ["ATT"], false],
  [/Wing/, ["ATT", "GRA"], false],
  [/^Snake Body$/, ["CUR"], true]
];
// st's roll of this type at that body part: why it can't, or ""
function partTargetBlock(st, type, part) {
  {
    // a Surfaced Subsurface target: only the top half (reg/elevation.js surfBlock)
    const tg = part && OFFR.includes(type) ? rollTargets()[0] : null;
    const sb = tg && surfBlock(tg, part);
    if (sb) return sb;
  }
  if (!["ATT", "GRA", "CUR"].includes(type) || !part) return "";
  const row = PART_TARGET.find(([re]) => re.test(part));
  if (!row || row[1].includes(type)) return "";
  // any Pacification Equipment of theirs a Grapple can place (as peOffer and the Use picker read it)
  if (
    type === "GRA" &&
    row[2] &&
    (st.roll.peUse ||
      (st.items || []).some(
        o =>
          itemActive(o) &&
          BYKEY[o.key].g === "Pacification Equipment" &&
          (peRolls(BYKEY[o.key]).includes("GRA") || peInitExtra(st, o).includes("GRA"))
      ))
  )
    return "";
  return (
    part +
    " can't be targeted with " +
    (RNAME[type] || type) +
    (row[2] && type === "GRA" ? " (only to place Pacification Equipment)" : "")
  );
}
// Grapple Rolls in a turn: no more than the free body parts that can Grapple (Arms, Legs, Tentacles, Tails, a Tongue; Base Mechanics, Bound
// Limbs; Legs: user ruling 2026-10-28).
// AP limits them already. 0 when none is found (other Grapples come from entries)
// Grapple Rolls made this turn, per character (not saved state: a module variable, like RES_LAST)
const GRA_N = new Map();
const graCount = st => {
  const g = GRA_N.get(TAB_ID(st));
  return g && g.turn === st.cur.turn ? g.n : 0;
};
const graSlots = st =>
  computeFor(st).parts.filter(
    p => /Arm|Leg|Tentacle|Tail|Tongue|Roots/.test(p.n) && !/Snake/.test(p.n) && !st.bound[p.n]
  ).length;
function graRollNow() {
  const R = ST.roll;
  if (R.type === "GRA") return true;
  const sr = R.type.startsWith("SR:") ? curSR() : null;
  return !!(sr && !sr.part && srKey(sr) === "GRA");
}
// an Enemy Horde's roll setup: more Characters in the Group (Single-Target), more Far Groups (AOE), more Body Parts / Zones / Curses
function hordeControls(mode) {
  const R = ST.roll,
    u = hordeU(ST),
    box = (path, m, L, max, lbl) =>
      L.length
        ? `<div style="flex-basis:100%"><label>${esc(lbl)} (${u.name}: up to ${max})</label><div class="flex small" style="flex-wrap:wrap;gap:8px">${L.map(([k, n]) => chk(path + "." + k, !!(m || {})[k], n)).join("")}</div></div>`
        : "";
  let h = "";
  const t = mode === "single" && R.vs && tabOf(R.vs);
  if (t && t !== ST && OFFR.includes(R.type) && (u.idx | 0) > 1) {
    const L = (groupOf(t) ? groupOf(t).members : []).map(tabOf).filter(x => x && x !== t && x !== ST);
    h += box(
      "roll.hMore",
      R.hMore,
      L.map(x => [TAB_ID(x), tabName(x)]),
      (u.idx | 0) - 1,
      "Also against (Single-Target)"
    );
  }
  if (mode === "group") {
    const g = ENC.groups.find(x => x.id === R.vsGroup),
      L = ENC.groups.filter(x => x !== g && relOf(groupOf(ST), x) === "Far");
    if (g && relOf(groupOf(ST), g) === "Far")
      h += box(
        "roll.hGroups",
        R.hGroups,
        L.map(x => [x.id, groupLabel(x)]),
        (HORDE_AOE[u.size] || 2) - 1,
        "Also the Far groups (AOE)"
      );
  }
  if (t && !R.peUse) {
    const tC = computeFor(t);
    if (R.type === "GRA")
      h += box(
        "roll.hParts",
        R.hParts,
        tC.parts.filter(p => p.n !== R.vsPart && !t.bound[p.n] && p.n !== "Main Body").map(p => [p.n, p.n]),
        2 * u.idx,
        "Also Bind"
      );
    if (R.type === "VIO")
      h += box(
        "roll.hZones",
        R.hZones,
        [
          ["O", "Oral"],
          ["P", "Pussy"],
          ["A", "Ass"]
        ].filter(([z]) => z !== (R.vsZone || "P")),
        2 * u.idx,
        "Also Penetrate"
      );
    // Hide extra Horde zones the target does not have. GK
    if (R.type === "LEW")
      h += box(
        "roll.hZones",
        R.hZones,
        [
          ["O", "Oral"],
          ["P", "Pussy"],
          ["A", "Ass"],
          ["CK", "Cock"],
          ["B", "Breasts"],
          ["N", "Nipples"],
          ["CT", "Clit"],
          ["NE", "Non-Erotic"]
        ].filter(([z]) => z !== (R.vsZone || "P") && zoneAvailable(t, z) && !zoneBlock(t, "LEW", z)),
        (HORDE_LEW[u.size] || 2) - 1,
        "Also the zones"
      );
    if (R.type === "CUR")
      h += `<div><label>More Curses at once (${u.name})</label>${sel(
        "roll.hCurses",
        Array.from({ length: (HORDE_CUR[u.size] || 1) + 1 }, (x, i) => [i, i ? "+" + i : "none"]),
        +R.hCurses || 0
      )}</div>`;
  }
  return h;
}
function vsControls() {
  const R = ST.roll;
  const others = TABS.filter(s => s !== ST);
  const selfOK = isSpellRoll() || (peUsing() && ST.roll.type !== "LEW");
  if (R.vs === TAB_ID(ST) && !selfOK) R.vs = "";
  if (!others.length && !selfOK)
    return `<div class="small muted" style="margin-top:8px">Open more characters with <b>+ New</b> or <b>Duplicate</b> in the tab bar to roll against them.</div>`;
  encNormalize();
  const mode = rollMode();
  const spell = R.type.startsWith("SPELL:");
  const srO = R.type.startsWith("SR:") ? curSR() : null,
    srK = srO && !srO.spell && OFFR.includes(srKey(srO)) ? srKey(srO) : null; // a Special that makes an Offensive Roll
  const key0 = OFFR.includes(R.type) ? R.type : srK;
  const offensive = !!key0 || spell || R.type.startsWith("TSPELL:");
  let h = `<div class="row" style="margin-top:8px">`;
  if ((mode === "omni" || mode === "group") && rollTargets().some(isHordeT)) {
    const H = rollTargets().find(isHordeT),
      P = computeFor(H).parts.map(p => [p.n, p.n]);
    h += `<div><label>Body part on the Horde</label>${sel("roll.hAoePart", P, R.hAoePart || "Main Body")}</div>`;
  }
  if (mode === "omni")
    h += `<div><label>Targets</label><input value="Omni: everyone${R.omniSelf ? "" : " except " + esc(tabName(ST))} (Main Body)" disabled></div><div class="shrink"><label>&nbsp;</label>${chk("roll.omniSelf", R.omniSelf, "Include yourself")}</div>`;
  else if (mode === "near") {
    const T = rollTargets();
    h += `<div><label>Targets</label><input value="${esc(T.length ? T.map(tabName).join(", ") : "nobody Near")}" disabled></div>`;
  } else if (mode === "group" || mode === "whirl") {
    if (!ENC.groups.some(g => g.id === R.vsGroup))
      R.vsGroup = (ENC.groups.find(g => !g.members.includes(TAB_ID(ST))) || ENC.groups[0] || {}).id || "";
    h += `<div><label>${mode === "whirl" ? "Whirlwind Dance: opponents in" : "AOE target group"}</label>${sel(
      "roll.vsGroup",
      ENC.groups.map(g => [
        g.id,
        groupLabel(g) + " (" + relOf(groupOf(ST), g) + "): " + g.members.map(m => tabName(tabOf(m))).join(", ")
      ]),
      R.vsGroup
    )}</div>`;
  } else
    h += `<div><label>Against character</label>${sel(
      "roll.vs",
      [["", "— nobody (manual target) —"]].concat(
        selfOK ? [[TAB_ID(ST), "Yourself (" + tabName(ST) + ")"]] : [],
        others.map(s => [
          TAB_ID(s),
          tabName(s) +
            " (" +
            rangeBetween(ST, s) +
            ")" +
            (s.status.some(x => x.name === "Hidden") ? " · Hidden: can't be targeted" : "")
        ])
      ),
      R.vs || ""
    )}</div>`;
  if (isHordeT(ST)) h += hordeControls(mode);
  if ((R.type === "ATT" || srWhirl()) && regRule(ST, "whirlwind"))
    h += `<div class="shrink"><label>&nbsp;</label>${chk("roll.whirl", R.whirl, "Whirlwind Dance (AOE, 2 AP)")}</div>`;
  if (aoeItemsCan())
    h += `<div class="shrink"><label>&nbsp;</label>${chk("roll.aoeItems", R.aoeItems, "Target Items (on the Main Body)")}</div>`;
  const T = rollTargets();
  if ((mode !== "single" && T.length > 1) || partsRoll())
    h += `<div class="shrink"><label>Rolls</label>${nRollsSel(R)}</div>`;
  const t = mode === "single" ? T[0] : null;
  if (t) {
    const tC = computeFor(t);
    const parts = tC.parts.map(p => [
      p.n,
      (/^Tentacle/.test(p.n) ? tentLabel(t, p.n) : p.n) +
        " (" +
        (p.pen || 0) +
        ")" +
        (t.bound[p.n] ? " · bound" : "") +
        (tC.hpOf(p.n) <= 0 ? " · 0 HP" : "")
    ]);
    if (R.type === "GRA" && hasHair(t)) parts.push(["Hair", "Hair (grapple)" + (t.bound.Hair ? " · bound" : "")]);
    for (let i = parts.length - 1; i >= 0; i--)
      if (parts.length > 1 && partTargetBlock(ST, R.type, parts[i][0])) parts.splice(i, 1);
    if (graRollNow() && parts.length > 1) {
      const i = parts.findIndex(x => x[0] === "Main Body");
      if (i >= 0) parts.splice(i, 1);
      if (R.vsPart === "Main Body" || !parts.some(x => x[0] === R.vsPart))
        R.vsPart = graNoMain("GRA", null, tC, "Main Body");
    }
    if (!parts.some(x => x[0] === R.vsPart))
      R.vsPart = parts.some(x => x[0] === "Main Body") ? "Main Body" : (parts[0] || [""])[0];
    parts.forEach(x => {
      if (armorCovers(t, x[0])) x[1] += " · armored";
    });
    h += clothAimControls(t);
    // Lewd and Violate aim at a Zone, not a body part
    if (R.type === "LEW") R.vsPart = lewdPart(tC, R.vsZone || "P");
    if (
      R.type !== "VIO" &&
      R.type !== "LEW" &&
      !(R.vsAim === "cloth" && canAimCloth()) &&
      !(R.vsAim === "item" && canAimItem(t))
    ) {
      h += `<div><label>Their body part</label>${sel("roll.vsPart", parts, R.vsPart)}</div>`;
      const ap = armorRollNow() && armorTarget(t, R.vsPart, R.vsArmor);
      if (ap) {
        R.vsArmor = ap;
        h += `<div><label>Armor piece hit</label>${sel(
          "roll.vsArmor",
          ARMOR_COVER[R.vsPart].map(cp => [
            cp,
            cp + " (" + armorAt(t, cp).name + ", " + effCd(armorAt(t, cp), cp) + " CD)"
          ]),
          ap
        )}</div>`;
      }
    }
  }
  if (T.length && R.type === "LEW" && t) {
    const L = slipLayers(t, ZONE_PART[R.vsZone || "P"] || "");
    if (L)
      h += `<div class="shrink"><label>&nbsp;</label>${L < 0 ? '<span class="tiny muted">Armor: can\'t slip inside</span>' : chk("roll.slip", R.slip, "Slip inside (+" + L + " AP, no layer penalty)")}</div>`;
  }
  const hz = T.length && t ? peHeldZone() : null; // a held piece that only reaches one Zone
  if (hz) R.vsZone = hz.zone;
  if (T.length && (R.type === "LEW" || R.type === "VIO") && t && zoneBlock(t, R.type, R.vsZone || "P"))
    R.vsZone = zoneBlock(t, R.type, "P") ? "O" : "P"; // a Zone this roll can't reach (Violate at the Breasts) isn't kept selected
  if (T.length && (R.type === "LEW" || R.type === "VIO"))
    h += `<div><label>Their zone</label>${sel(
      "roll.vsZone",
      [
        ["O", "Oral"],
        ["P", "Pussy"],
        ["A", "Ass"],
        ["CK", "Cock"],
        ["B", "Breasts"],
        ["N", "Nipples"],
        ["CT", "Clit"],
        ["NE", "Non-Erotic"]
      ]
        .concat(R.type === "LEW" && t ? lewdZonesOf(t) : [])
        .filter(([z]) => (!t || !zoneBlock(t, R.type, z)) && (!hz || z === hz.zone)),
      R.vsZone || "P"
    )}</div>`;
  if (T.length && R.type === "LEW" && t && R.vsZone === "NE") h += nePlaceSel(t, "roll.vsNe", R.vsNe);
  if (t && t !== ST && R.type === "VIO") {
    const L = peInserted(t, R.vsZone);
    if (!L.some(r => r.id === R.vsPeIn)) R.vsPeIn = "";
    if (L.length)
      h += `<div style="flex:2;min-width:260px"><label>Penetrate with</label>${sel("roll.vsPeIn", [["", "Own body / own item"]].concat(L.map(r => [r.id, "Their " + BYKEY[r.key].n + " (Stage " + (r.stage | 0) + ", push deeper)"])), R.vsPeIn || "")}</div>`;
  }
  // several Spellbound characters could take this Spell: the caster decides who
  if (isSpellRoll()) {
    const S = spellboundNear(rollTargetsRaw());
    if (S.length > 1)
      h += `<div><label>Spellbound: it goes to</label>${sel(
        "roll.sbTo",
        S.map(x => [TAB_ID(x), tabName(x)]),
        R.sbTo || TAB_ID((T[0] && S.includes(T[0]) && T[0]) || S[0])
      )}</div>`;
  }
  h += `</div>`;
  if (t) h += clothAimNote(t);
  {
    const tsN = curTraitSpell();
    if (T.length && tsN && !tsN.key) {
      h += `<div class="small" style="margin-top:4px">${esc(tsN.name)} lands on <b>${esc(T.map(t => (t === ST ? "yourself" : tabName(t))).join(", "))}</b> (no roll needed).</div>`;
      return h;
    }
  }
  if (T.length && offensive) {
    const blk = rangeBlock(key0 || "ATT", spell);
    const rp = rangePenalty(spell, true, key0);
    const lines = T.map(x => {
      const xC = computeFor(x);
      const chain = defenseChain({ type: spell ? "SPELL" : key0 || R.type, zone: R.vsZone || "P", done: [] }, xC, x);
      return `<b>${esc(tabName(x))}</b> <span class="muted">(${rangeBetween(ST, x)})</span>: ${chain.map(a => a.map(k => `${RNAME[k]} d${xC.dice[k]} ${sgn(xC.rolls[k] ? xC.rolls[k].add : 0)}`).join(" or ")).join(" → ") || "no defence"}`;
    });
    h += `<div class="small" style="margin-top:4px">${blk ? `<div class="badline">✕ ${esc(blk)}.</div>` : ""}${rp ? `<div class="warnline">${rp === -10 ? "Distant target: −10 to the Spell." : "Range: " + sgn(rp) + " to the roll."}</div>` : ""}Their defence — ${lines.join(" · ")}. ${multiTarget() ? "One roll against every target's <b>Main Body</b>." : R.type === "VIO" || R.type === "LEW" ? "Aimed at a Zone: no body-part penalty." : R.vsAim === "cloth" && canAimCloth() ? "Clothing penalty applied automatically." : "Body-part penalty applied automatically."} Each target gets a prompt to accept, negate or contest.</div>`;
  } else if (T.length)
    h += `<div class="small muted" style="margin-top:4px">Only offensive rolls (Attack, Grapple, Lewd, Curse, Violate, Combat Spells) are sent to other characters.</div>`;
  else if (mode !== "single")
    h += `<div class="small warnline" style="margin-top:4px">No characters to hit in that group.</div>`;
  return h;
}
// the target's records scale what an Elemental imbue does to them (slot elemTaken: Element, p → {x, txt, dmgOnly} or
// {up: "neg" | "abs"}). x multiplies the damage of an imbued Attack / Spell and, unless dmgOnly, its damage potential (what
// Corrupted imbues read); x = 0 is immunity: that imbue does nothing, and an Attack whose every imbue is resisted deals no
// damage. Reductions count once per Elemental (several halvings = ½); weaknesses multiply. up "neg" (Elemental Immunity)
// turns a reduction into immunity, up "abs" (Elemental Absorption) turns immunity into absorbing: damage ÷ 2 goes into a
// stockpile (st.cur.elemAbsorb, max +100). An attacker with Elemental Break (p.elemBreak) ignores reductions, gets ½
// through immunity and ¼ through absorption (nothing absorbed).
function elemCombine(L, brk) {
  let red = false,
    imm = false,
    inc = 1;
  L.forEach(v => {
    if (v.x == null) return; // an upgrade only (Elemental Immunity / Absorption): no factor of its own
    if (v.x === 0) imm = true;
    else if (v.x < 1) red = true;
    else inc *= v.x;
  });
  const up = k => L.some(v => v.up === k);
  if (red && up("neg")) imm = true;
  // Elemental Immunity cancels any Weakness to its chosen Elemental (Fuzzy Fluff, Shiny Scales, Plushy Plumage, Slippery Slime,
  // Elemental Imbalance, Holy, Demonic …: user ruling 2026-12-01); Elemental Resistance still does not
  if (up("neg")) inc = 1;
  const abs = imm && up("abs");
  if (brk) return imm ? { f: abs ? 0.25 : 0.5 } : { f: inc };
  if (imm) return { f: 0, abs };
  return { f: (red ? 0.5 : 1) * inc };
}
// base: the damage it applies to when that isn't p.dmg (a Shield's share to the limb). Returns the damage factor, or nothing if no record acted
function elemTakenApply(p, base) {
  if (!p.imbue || !p.imbue.length || !REG_N) return;
  const keep = [],
    txt = [];
  let dx = 1,
    px = 1,
    absorbed = 0,
    immune = 0; // Elementals stopped by an Immunity (not absorbed)
  for (const n of p.imbue) {
    const el = n.split(":")[0].trim();
    const L = regFire("elemTaken", ST, el, p).filter(v => v && (v.x != null || v.up));
    if (!L.length) {
      keep.push(n);
      continue;
    }
    L.forEach(v => {
      if (v.txt) txt.push(v.txt);
    });
    const d = elemCombine(L, !!p.elemBreak),
      pt = elemCombine(
        L.filter(v => !v.dmgOnly),
        !!p.elemBreak
      );
    if (p.elemBreak) txt.push("Elemental Break: ×" + d.f);
    if (d.f === 0 && !L.some(v => v.x === 0)) txt.push(el + " reduction upgraded to immunity");
    if (d.f === 0) {
      if (d.abs) absorbed += fl((base != null ? base : p.dmg | 0 || p.dmgPot | 0) / 2);
      else immune++;
      continue;
    }
    keep.push(n);
    dx *= d.f;
    px *= pt.f;
  }
  if (!txt.length) return;
  if (!keep.length) dx = 0;
  // "Using a Combination Trait can bypass Immunity or Absorption if the Target does not possess Immunity or Absorption of All
  // Elementals within the Combination" (nothing is absorbed then); "a mixture of Immunities and Absorptions to All … just being Immune"
  if (absorbed && (keep.length || immune)) {
    absorbed = 0;
    txt.push(
      keep.length ? "Combination: gets past the Absorption" : "Immune (a mixture of Immunities and Absorptions)"
    );
  }
  p.imbue = keep;
  if (p.dmg != null && (p.type === "ATT" || p.type === "SPELL")) p.dmg = fl((p.dmg | 0) * dx);
  if (p.dmgPot != null) p.dmgPot = fl((p.dmgPot | 0) * px);
  if (absorbed) {
    ST.cur.elemAbsorb = Math.min(100, (ST.cur.elemAbsorb | 0) + absorbed);
    txt.push("absorbed +" + absorbed + " (stockpile +" + ST.cur.elemAbsorb + ")");
  }
  p.label = (p.label || "") + " (" + txt.join(", ") + ")";
  return dx;
}
// a hole another character already occupies (Base Mechanics): Number of Cocks / Tentacles × 20 off the Violate Roll. One occupant is
// tracked per hole (penBy), so it counts two: this one and theirs
// a Lewd Roll aims at a Zone (Base Mechanics: its effect depends on the clothing over it); the body part it lands on follows
// the Zone (Oral: the Head; a Tail / Tentacle / a Snake Body: that part; the rest, the Ears too (a Zone with no HP): the Main Body)
const LEW_PART = { O: "Head", TAIL: "Tail", TENT: "Tentacle", SNAKE: "Snake Body" };
function lewdPart(tC, z) {
  const n = LEW_PART[z],
    p = n && tC.parts.find(x => x.n === n || x.n.startsWith(n + " "));
  return p ? p.n : "Main Body";
}
// the non-human Zones a Lewd Roll can aim at on t (the ones their body has)
// Base Mechanics, Body Part Interaction: which Zones a Lewd or Violate Roll can aim at. Violate reaches Oral, Ass, Pussy, a
// Tentacle, and the Cock from 150 PP; Lewd reaches every Zone, the Nipples and Clit from 150 PP (the target's PP; a record's
// flags nipT / clitT change the threshold). Returns why it can't, or "".
function zoneBlock(t, type, z) {
  if (type !== "LEW" && type !== "VIO") return "";
  // Refuse Breast and Nipple targets when the target has No Breasts. GK
  if (!zoneAvailable(t, z)) return "No Breasts";
  {
    const sy = symZone(t, type, z); // Cryptoid Symbiont
    if (sy) return sy;
  }
  {
    const sb = surfBlock(t, null, z); // Surfaced: only the top half
    if (sb) return sb;
  }
  {
    const db = detZone(t, z) || blobZone(t, type, z); // a Detached Body Part, or a Character without it; Unusual Penetration
    if (db) return db === "ok" ? "" : db;
  }
  const pp = t.cur.pp | 0,
    f = computeFor(t).flags,
    nm =
      {
        CK: "Cock",
        N: "Nipples",
        CT: "Clit",
        B: "Breasts",
        NE: "Non-Erotic Zones",
        TAIL: "a Tail",
        EARS: "the Ears",
        SNAKE: "the Snake Body"
      }[z] || z;
  if (type === "VIO") {
    if (["O", "P", "A", "TENT"].includes(z)) return "";
    if (z === "CK") return pp < 150 ? "Violate reaches the Cock from 150 PP (now " + pp + ")" : "";
    return "Violate can't target " + nm;
  }
  if (t !== ST && (peHeldZone(type) || {}).zone === z) return ""; // a held piece that targets this Zone at once
  // Nipple Play: their Lewd Rolls can immediately Target Nipples
  if (z === "N" && type === "LEW" && t !== ST && regRule(ST, "nipplePlay")) return "";
  // Clit Play: their Lewd Rolls can immediately Target Clits
  if (z === "CT" && type === "LEW" && t !== ST && regRule(ST, "clitPlay")) return "";
  const need = z === "N" ? (f.nipT ?? 150) : z === "CT" ? (f.clitT ?? 150) : null;
  return need != null && pp < need ? nm + " can be targeted from " + need + " PP (now " + pp + ")" : "";
}
function lewdZonesOf(t) {
  const c = computeFor(t),
    P = c.parts;
  return [
    ["TAIL", "Tail", /Tail/],
    ["EARS", "Ears", null], // not a body part: no HP, only Lewd Rolls reach them
    ["SNAKE", "Snake Body", /^Snake Body$/],
    ["TENT", "Tentacle", /Tentacle/]
  ]
    .filter(([k, , re]) => (re ? P.some(p => re.test(p.n)) || (k === "TAIL" && tailPlug(t)) : c.flags.earZone))
    .map(([k, l]) => [k, l]);
}
// Number of Cocks / Tentacles x 20 = Violate Roll Penalty (a Hole already Occupied by another Cock or Tentacle: two, −40).
// Not when the Hole holds only an Item (Pacification Equipment, a toy), nor when pushing an Item already inside deeper (roll.vsPeIn)
function occupiedPen(t, z) {
  const h = holeFor(z || "P"),
    o = h && t && (t.penBy || {})[h];
  if (ST.roll.vsPeIn) return 0;
  return o && o.by !== TAB_ID(ST) && !/^Item:/.test(o.with || "") && (t.pen[h] | 0) > 0 ? -40 : 0;
}
// the label of the target penalty line: a Violate's is the occupied Hole's penalty, not a body-part aim
const tgtLabel = () => {
  const T = rollTargets();
  return ST.roll.type === "VIO" &&
    T.length === 1 &&
    vsPenalty() === occupiedPen(T[0], ST.roll.vsZone) &&
    occupiedPen(T[0], ST.roll.vsZone) < 0
    ? "Hole occupied (2 Cocks / Tentacles × 20)"
    : "Target body part";
};
// the target's penalty for the roll being set up (none for a Lewd or Violate in Carnal Mode)
function vsPenalty() {
  const v = vsPenalty0();
  return v < 0 && carnalRoll() ? 0 : v;
}
function vsPenalty0() {
  const R = ST.roll;
  const T = rollTargets();
  if (!T.length) return null;
  const sr = curSR();
  if (sr && sr.noPartPen) return 0;
  if (sr && sr.noPenAt && !multiTarget() && R.vsAim !== "cloth" && R.vsAim !== "item" && sr.noPenAt(R.vsPart || ""))
    return 0;
  if (sr && sr.fixedPen != null) return sr.fixedPen;
  const cp = clothAimPenalty();
  if (cp !== null && !multiTarget()) return cp;
  {
    const ip = itemAimPenalty();
    if (ip !== null) return ip;
  }
  if (multiTarget()) return 0;
  if (R.type === "VIO") return occupiedPen(T[0], R.vsZone);
  if (R.type === "LEW" || (sr && !sr.spell && srKey(sr) === "LEW")) {
    R.vsPart = lewdPart(computeFor(T[0]), (sr && sr.zone) || R.vsZone || "P");
    return 0;
  }
  const tC = computeFor(T[0]);
  const part = (sr && sr.part) || R.vsPart;
  const p = tC.parts.find(x => x.n === part);
  let v = p ? +(p.pen || 0) : 0;
  if (regRule(ST, "smallTarget")) {
    // rule smallTarget (Ankle Biter): their own rolls ignore the Leg penalty, Arms −5 / Head −10 more
    if (/Leg/.test(part)) v = 0;
    else if (/Arm/.test(part)) v -= 5;
    else if (part === "Head") v -= 10;
  }
  return v;
}
// Damage Received (PDR/SDR, added) and flat Damage Negation (PDN/SDN, subtracted) on HP hits; additives go before any halving.
// a top-20% Elemental-imbued roll that lands on the right body part inflicts that Elemental's Status Effect; a Resistance Roll
// against the original roll prevents it. Lewd / Violate: the Mouth counts as the Head, every other zone as the Main Body
function elemStatus(p) {
  const sx = ["LEW", "VIO"].includes(p.type),
    head = sx ? p.zone === "O" : p.part === "Head",
    body = sx ? p.zone !== "O" : p.part === "Main Body",
    wet = ST.status.some(x => x.name === "Wet");
  let out = "";
  // top 20% of the roll, or guaranteed: at Strength 50 (str50: Quick Strike, Lock On), or with no Resistance (elemSure: Extreme Stretchiness)
  (p.imbue || []).forEach(n => {
    // Love Bomb: no Pure Elemental Status Effects when Imbued; the Elemental's Corrupted one instead, Guaranteed (loveBombStatus)
    const lb = !!p.loveBomb && /: Pure$/.test(n),
      s = lb ? loveBombStatus(n) : IMBUE[n] && IMBUE[n].status;
    if (p.loveBomb && !lb && IMBUE[n] && IMBUE[n].status && (STATUS[IMBUE[n].status.n] || {}).t === "Pure Elemental")
      return;
    if (!s || ST.status.some(x => x.name === s.n)) return;
    {
      const ng = statusNeg(ST, p, "elem", n);
      if (ng) {
        out += " · " + s.n + ": " + ng;
        return;
      }
    }
    const sure = lb || !!p.statusSure || (REG_N && !!regFirst("elemSure", ST, n.split(":")[0].trim()));
    if (!p.top && !p.esTop && !p.str50 && !sure) return; // esTop: a widened window (Metal Aliment: the top 40%)
    const str = p.str50 ? 50 : p.total | 0;
    if (!(
      s.at === "any" ||
      (s.at === "Head" && (head || (s.wet && wet && body))) ||
      (s.at === "Main Body" && body) ||
      (s.at === "Mouth" && (sx ? p.zone === "O" : p.part === "Head"))
    ))
      return;
    if (!hordeReach(ST, p, "status")) {
      out += " · " + s.n + ": the Horde is immune (its Unit Size and the roll\x27s reach)";
      return;
    }
    const at = sx ? ZONE_PART[p.zone] : p.part,
      cyb = computeFor(ST).cyber;
    const im =
      immuneAt(ST, s.n, at) ||
      (CY_ELEM_IMM.includes(s.n) && cyb && cyb.parts.has(at || "Main Body") ? "cybernetic part" : "");
    if (im) {
      out += " · " + s.n + ": immune (" + im + ")";
      return;
    }
    const r =
      !sure &&
      !(s.n === "Ahegao" && fxFlag(ST, "noAhegaoRoll")) && // Gabapentin's side effect: Cannot Roll against Ahegao
      !computeFor(ST).dice.disabled.has("RES") &&
      computeFor(ST).dice.RES
        ? rollTotal(ST, "RES")
        : null;
    if (r && (ST.id.type === "Enemy" ? r.total > str : r.total >= str)) {
      out += " · " + s.n + " resisted (Resistance " + r.total + " vs " + str + ")";
      return;
    }
    addStatus(s.n);
    {
      const st1 = ST.status.find(x => x.name === s.n);
      if (st1) st1.str = str;
      if (st1 && s.n === "Brittle" && at && st1.part == null) st1.part = at; // Brittle: the Body Part it hit
      if (st1 && at && ["Frigid", "Chilled"].includes(s.n)) st1.parts = [at]; // the Body Part it hit (Frostbite)
      if (st1 && s.n === "Petrified" && at) petrifyAdd(ST, st1, at); // Petrified: the Body Part it hit (more picked on the status row)
    }
    out +=
      " · " +
      s.n +
      " inflicted (" +
      (sure
        ? "guaranteed"
        : p.str50
          ? "guaranteed, Strength 50"
          : !p.top && p.esTop
            ? "top 40%, " + p.esTop
            : "top 20%") +
      (r ? "; Resistance " + r.total + " < " + str : "") +
      ")";
  });
  return out;
}
// the clothing part an Armor Piercing Blow hits with a body part (Main Body: Chest / Stomach; a limb: Upper / Lower)
function apbClothPart(part, pick) {
  if (part === "Main Body") return pick === "Stomach" ? "Stomach" : "Chest";
  if (part === "Head") return "Head";
  const m = /^(Left|Right) (Arm|Leg)$/.exec(part);
  return m ? (m[1] === "Left" ? "L" : "R") + " " + (pick === "Lower" ? "Lower" : "Upper") + " " + m[2] : null;
}
// Armor Pieces (Items book): each covers one clothing part and has its own CD. A body part all of whose parts are covered (Main Body:
// Chest and Stomach; a limb: Upper and Lower; ARMOR_COVER) can't be Attacked directly: an Attack or Combat Spell on it lands on one of its pieces
// (the attacker picks: roll.vsArmor → p.armorPart). An Attack on armor (that way, or aimed at the clothing): the shared Damage Negation die
// (Max Total CD of the intact pieces ÷ 4; armorDN calls change it) comes off, the rest wears the piece's CD down (past it the piece breaks
// but still protects) and the body part under it takes a quarter. Attacks on exposed parts get no armor Damage Negation.
const ARMOR_COVER = {
  "Main Body": ["Chest", "Stomach"],
  "Head": ["Head"],
  "Left Arm": ["L Upper Arm", "L Lower Arm"],
  "Right Arm": ["R Upper Arm", "R Lower Arm"],
  "Left Leg": ["L Upper Leg", "L Lower Leg"],
  "Right Leg": ["R Upper Leg", "R Lower Leg"]
};
// clothing modified for Extra Arms and Legs covers them with parts of their own (clothaccess.js clothFit)
for (let i = 1; i <= 12; i++)
  ["Arm", "Leg"].forEach(k => {
    const n = "Extra " + k + " " + i;
    ARMOR_COVER[n] = [n + " Upper", n + " Lower"];
    ARMOR_COVER[n].forEach(p => (CLOTH_PEN[p] = k === "Arm" ? -5 : -10));
  });
const armorPieces = st =>
  (st.simpleCloth ? [] : st.clothes || []).filter(
    c => c.eq !== false && c.layer === "Armor" && !(c.phantom && NULL_HIT)
  );
function armorTotal(st) {
  return armorPieces(st).reduce(
    (a, c) => a + Object.keys(c.parts).reduce((b, p) => b + (effCd(c, p) > 0 ? effMax(c, p) : 0), 0),
    0
  );
}
const armorCovers = (st, part) =>
  (ARMOR_COVER[part] || []).length > 0 &&
  ARMOR_COVER[part].every(cp => armorPieces(st).some(c => c.parts[cp] && effCd(c, cp) > 0));
// "All Covered Body Parts are granted Protection from the following": Status Effects landing on that part (immuneTo) and the
// Pacification Equipment placed on it (armorNoPE)
const ARMOR_PROT = (
  "Mana Burn|Frigid|Brittle|Wet|Flushed|Chilled|Petrified|Bleed|Broken|Severed|Knock Down|Toxicology" +
  "|Zip Tie|Zip Ties|Handcuffs|Bridle|Animal Gear"
).split("|");
// the body parts a piece of Pacification Equipment goes on, if Armor covers one of them: why it can't be placed
function armorNoPE(t, e, part) {
  if (!e || !ARMOR_PROT.includes(e.n)) return "";
  const L = part ? [part].concat((t.boundPair || {})[part] || []) : [],
    c = (L.length ? L : ["Head"]).find(p => armorCovers(t, p));
  return c ? "Armor covers the " + c : "";
}
const armorAt = (st, cp) => armorPieces(st).find(c => c.parts[cp] && effCd(c, cp) > 0) || null;
// Transformative Mech Suit in Full Mech: an Integrated Armor Piece's die and Reactive Armor Plating's (the Damage Negation stat) are
// one combined die, and it negates Armor Piercing Blow too (Soul, Reactive Armor Plating). With cp: the piece at that section is
// Integrated; without: any worn piece is. Armor that isn't Integrated works as usual (user ruling 2026-11-17)
const mechComb = (st, cp) =>
  regRule(st, "mechSuit") &&
  mechFull(st) &&
  (cp === undefined ? armorPieces(st).some(c => c.integ) : !!(armorAt(st, cp) || {}).integ);
function armorDie(st, cp, p) {
  if (!armorAt(st, cp) || armorAt(st, cp).dnOff) return 0; // dnOff: Disabled by a Pointed Weapon (Deadly Shape)
  let d = fl(armorTotal(st) / 4);
  if (mechComb(st, cp)) d += computeFor(st).stats.DNEG | 0;
  if (REG_N) d = regReduce("armorDN", st, d, cp, p);
  return Math.max(0, d | 0);
}
// the clothing part an Attack on a fully armored body part lands on (pick: one of its parts), or null
// the roll being set up is one armor stops: an Attack, a Combat Spell (any form), an Attack special (Energy Blast)
function armorRollNow() {
  const t = ST.roll.type || "";
  if (t === "ATT" || t.startsWith("SPELL:")) return true;
  const sr = t.startsWith("SR:") ? curSR() : null;
  return !!(sr && !sr.spell && srKey(sr) === "ATT");
}
function armorTarget(st, part, pick) {
  if (!armorCovers(st, part)) return null;
  const L = ARMOR_COVER[part];
  return L.includes(pick) ? pick : L[0];
}
// the armor section the other body parts of a multi-part hit (Dense …) land on (user ruling 2026-11-16): by the Automation setting
// armorSpread, the lowest current CD (default), the lowest Damage Negation die (ties: the lower CD), or the first section
function armorSpreadPick(st, part, p) {
  if (!armorCovers(st, part)) return null;
  const L = ARMOR_COVER[part],
    m = AUTO.armorSpread || "lowCD";
  if (m === "first" || L.length < 2) return L[0];
  const cd = cp => effCd(armorAt(st, cp), cp),
    key = cp => (m === "lowDN" ? [armorDie(st, cp, p), cd(cp)] : [cd(cp)]);
  return L.reduce((a, b) => {
    const ka = key(a),
      kb = key(b);
    for (let i = 0; i < ka.length; i++) if (kb[i] !== ka[i]) return kb[i] < ka[i] ? b : a;
    return a;
  });
}
// the body part a clothing part sits on
function clothBody(st, cp) {
  const c = computeFor(st),
    m = /^([LR]) (Upper|Lower) (Arm|Leg)$/.exec(cp),
    b = m
      ? (m[1] === "L" ? "Left " : "Right ") + m[3]
      : XLIMB.test(cp)
        ? cp.replace(/ (Upper|Lower)$/, "")
        : cp === "Head"
          ? "Head"
          : "Main Body";
  return c.parts.some(x => x.n === b) ? b : "Main Body";
}
// an Attack lands on the armor piece on cp (ST = wearer): {txt, body: the damage the body part under it takes} or null (no piece there)
// ---- Damage Negation on Accept (armor, the Damage Negation stat, a Shield taking it by Block). AUTO dnAuto on: rolled by themselves.
// Off: only when the defender pressed "Damage Negation" on the incoming roll first (incDN: each die once, kept in p.dnRolled); otherwise
// none applies. DN_MODE is set around Accept ("auto" / "rolled" / "off"); outside Accept (a won Shield Roll) the die rolls as usual.
// dnPlan lists the dice a hit will need, with the same conditions as the damage step; DN_SUM collects what was negated for the notice
let DN_MODE = null,
  DN_VALS = null,
  DN_SUM = [];
const dnOn = () => DN_MODE !== "off";
function dnRoll(k, n) {
  if (DN_MODE === "rolled") {
    const v = DN_VALS && DN_VALS[k];
    return v != null ? Math.min(n, Math.max(1, +v | 0)) : 0;
  }
  return eliBest(ST, rnd(n), n);
}
const dnTag = k => (DN_MODE === "rolled" && DN_VALS && DN_VALS[k] != null ? " (rolled before Accept)" : "");
const dnNote = (label, n) => {
  if (n > 0) DN_SUM.push([label, n]);
};
// indomitable: a Resistance roll (its dice and modifiers) negates that much damage, before the rest; not while Evasion is Disabled
const indoOn = p =>
  regRule(ST, "indomitable") &&
  ["ATT", "SPELL"].includes(p.type) &&
  !p.textSpell &&
  !p.item &&
  (p.dmg | 0) > 0 &&
  !C.dice.disabled.has("EVA") &&
  (C.dice.RES | 0) > 0;
function dnPlan(p) {
  if (p && p.magNull && !NULL_HIT) return nullHit(p, () => dnPlan(p));
  const L = [];
  if (p && indoOn(p)) L.push({ k: "indo", n: C.dice.RES, label: "Indomitable Resistance", roll: "RES" });
  if (
    !p ||
    p.item ||
    !auto("recvMods") ||
    !["ATT", "SPELL"].includes(p.type) ||
    p.textSpell ||
    (p.apb && !mechComb(ST)) ||
    p.ignoreDN ||
    dsNoDN(p) || // Deadly Shape (reg/mods-items.js)
    (p.imbue || []).some(n => /^Fulgur/.test(n)) ||
    !((p.dmg | 0) > 0)
  )
    return L;
  // Living Armor (reg/toolconv.js): its own die is all that meets the hit
  {
    const la = tcPPArmorOf(ST, p);
    if (la) {
      if (tcPPDie(la)) L.push({ k: "shield", n: tcPPDie(la), label: "Living Armor: " + tabName(la) });
      return L;
    }
  }
  // Block to a Shield: its die, the die of any Lower Arm Armor taking the quarter, then the limb's other dice
  const it = p.blockItem && ST.items.find(o => o.id === p.blockItem),
    bd = it && itemRec(BYKEY[it.key]).blockDie;
  if (bd) {
    const n = bd(it, p),
      lap = shieldLimb(it).lap,
      ad = lap ? armorDie(ST, lap, p) : 0,
      sd = dsPartOff(ST, shieldLimb(it).limb) ? 0 : C.stats.DNEG | 0;
    if (n) L.push({ k: "shield", n, label: itemName(it) });
    if (ad) L.push({ k: "armor", n: ad, label: "armor" });
    if (sd) L.push({ k: "nat", n: sd, label: "Damage Negation stat" });
    return L;
  }
  let cp = p.armorAt || null;
  if (p.cloth) {
    if (p.cloth.simple || p.cloth.dress) return L;
    const c = outerPieceAt(ST, p.cloth.part);
    if (!c || c.layer !== "Armor") return L;
    cp = p.cloth.part;
  }
  const part = C.parts.some(x => x.n === p.part) ? p.part : "Main Body";
  cp = cp || armorTarget(ST, part, p.armorPart);
  let comb = false;
  if (cp && p.apb && !mechComb(ST, cp)) cp = null; // Armor Piercing Blow: only Integrated Armor negates it
  if (cp) {
    const n = armorDie(ST, cp, p);
    if (n) {
      comb = mechComb(ST, cp);
      L.push({ k: "armor", n, label: comb ? "Integrated Armor + Reactive Armor Plating" : "armor" });
    }
  }
  const sd = dsPartOff(ST, part) ? 0 : (p.harm ? harmDN(ST) : C.stats.DNEG | 0) * mechNitroX(ST, p);
  if (sd && !comb && !p.apb) L.push({ k: "nat", n: sd, label: "Damage Negation stat" });
  return L;
}
// the incoming card: the button (setting off), or what was rolled
function dnButton(p) {
  if (auto("dnAuto")) return "";
  if (p.dnRolled)
    return `<span class="small muted" title="Applied when you Accept">Damage Negation rolled: ${esc(p.dnRolled.txt || "")}</span>`;
  const L = dnPlan(p);
  if (!L.length) return "";
  return `<button class="sm" data-a="incDN" data-id="${p.id}" title="Roll these once; Accept applies them. Without this, Accept applies no Damage Negation.">Damage Negation (${esc(L.map(x => x.label + (x.roll ? " (d" + x.n + " + modifiers)" : " d" + x.n)).join(" + "))})</button>`;
}
function armorHit(p, cp, d) {
  const c = armorAt(ST, cp);
  if (c && malphasOn(ST)) return { txt: c.name + ": can't be Bypassed or Damaged (Malphas)", body: 0, comb: true };
  if (!c || (p.apb && !mechComb(ST, cp))) return null;
  if (p.shatter) return { txt: shatterArmor(c, [cp]), body: fl(d / 4) }; // Defense Shatter: the piece to 0 CD, regardless of SP
  let n = 0,
    txt = "",
    comb = false;
  if (!p.ignoreDN && !(p.imbue || []).some(x => /^Fulgur/.test(x)) && auto("recvMods") && d > 0) {
    const ad0 = armorDie(ST, cp, p),
      ad = dsNoDN(p) ? 0 : ad0,
      fx = DN_MODE === "rolled" && !(DN_VALS && DN_VALS.armor != null) ? 0 : paDN(ST, c); // Power Armor: the battery's flat bonus
    if (ad0) dsMeet(p, { o: c });
    if (ad && dnOn()) {
      const r = dnRoll("armor", ad) + fx;
      n = Math.min(d, r);
      dsClash(p, r);
      dnNote("armor", n);
      comb = mechComb(ST, cp);
      txt =
        (comb ? "Integrated Armor + Reactive Armor Plating" : "Armor") +
        " Damage Negation (d" +
        ad +
        (fx ? " + " + fx + " battery" : "") +
        dnTag("armor") +
        "): " +
        n +
        " negated · ";
    }
  }
  // Harm cannot Damage Items: the Armor Piece keeps its CD (its Damage Negation and the body's quarter are as usual)
  if (p.harm) return { txt: txt + "Harm can't damage the Armor", body: fl((d - n) / 4), comb };
  const a = d - n,
    was = effCd(c, cp);
  delete ST.ui.spill;
  hitCloth(c, cp, a * guardX(p)); // Horny · Spiral, the Visor's X-Ray: Double Damage against Armor
  txt +=
    ST.ui.lastHit +
    (guardX(p) > 1 && a > 0 ? (p.xrayX ? " (X-Ray" : " (Spiral Horn") + ": ×" + guardX(p) + " to the Armor)" : "");
  const absorbed = a > 0 && effCd(c, cp) === was && was > 0; // SP took the hit: nothing reaches the body
  // Power Armor: a top-20% roll that damages the piece deals the same damage to the item Toggled On in it (reg/tech.js)
  if (p.top && !absorbed && a > 0)
    paItems(ST, c)
      .filter(o => o.eq)
      .forEach(o => {
        const od = o.od ?? itemProps(BYKEY[o.key], o).od | 0;
        o.od = Math.max(0, od - a);
        txt += " · " + itemName(o) + " (integrated) OD " + od + "→" + o.od;
      });
  return { txt, body: absorbed ? 0 : fl(Math.min(a, ST.ui.spill ?? a) / 4), comb }; // spill: past the SP (Deadly Shape: Pointed)
}
// the Damage Negation stat (Natural Armor …): Attacks and Combat Spells
function natDN(p, d) {
  if (
    !(p.type === "ATT" || p.type === "SPELL") ||
    p.textSpell ||
    p.apb ||
    p.ignoreDN ||
    (p.imbue || []).some(n => /^Fulgur/.test(n)) ||
    !auto("recvMods") ||
    d <= 0
  )
    return { d, txt: "" };
  const pt = dsPartOf(p),
    sd = dsPartOff(ST, pt) ? 0 : (p.harm ? harmDN(ST) : C.stats.DNEG | 0) * mechNitroX(ST, p);
  if (!sd) return { d, txt: "" };
  dsMeet(p, { part: pt });
  if (dsNoDN(p) || !dnOn()) return { d, txt: "" };
  const n = dnRoll("nat", sd),
    used = Math.min(n, d);
  dnNote("Damage Negation stat", used);
  dsClash(p, n);
  return { d: Math.max(0, d - n), txt: "Damage Negation (d" + sd + dnTag("nat") + "): " + used + " negated · " };
}
const recvFor = (p, d) =>
  p.ignoreDN
    ? {
        d: d + ((p.type === "SPELL" && !p.solid ? C.stats.SDR : C.stats.PDR) | 0),
        txt: " (Fulgur: Damage Negation ignored)"
      }
    : recvAdj(p.magDmg ? "SPELL" : p.solid ? "ATT" : p.type, d, p); // p.solid: Tria Prima, Physical Damage
// a limb's share of a won Shield Roll: the other dice and reductions, as on Accept
function limbShare(p, part, d0) {
  const e = Object.assign({}, p, { imbue: (p.imbue || []).slice(), dmg: d0, _dsPart: part });
  elemTakenApply(e, d0);
  const d = e.dmg | 0,
    a = natDN(p, d),
    b = recvFor(p, a.d),
    f = fxOnHit(part, b.d, p),
    half = auto("recvMods") && !p.ignoreDN && !p.apb && C.cyber.parts.has(part) && CY_HALVE.test(part);
  return {
    d: half ? fl(f[0] / 2) : f[0],
    txt: (a.txt + b.txt + f[1] + (half ? " (cybernetic: halved)" : "")).replace(/( ·)?\s*$/, "")
  };
}
function recvAdj(type, d, p) {
  if (!auto("recvMods")) return { d, txt: "" };
  if (regRule(ST, "directImmuneZeroPP") && ST.cur.pp <= 0)
    // Negative PP (Composure) counts as 0 PP
    return { d: 0, txt: " (Godly: immune to Direct Damage at 0 PP)" };
  const s = C.stats,
    sp = type === "SPELL",
    r = (sp ? s.SDR : s.PDR) | 0,
    n0 =
      (p && p.apb) || (p && dsPartOff(ST, dsPartOf(p)))
        ? 0
        : Math.max(0, ((sp ? s.SDN : s.PDN) | 0) - (!sp && p && p.dnPierce | 0));
  if (n0 && d > 0) dsMeet(p, { part: p ? dsPartOf(p) : "" });
  const n = dsNoDN(p) ? 0 : n0;
  if (n && d > 0) dsClash(p, n);
  if (!r && !n) return { d, txt: "" }; // p.apb: Armor Piercing Blow ignores Damage Negation; p.dnPierce: a Modern weapon ignores 5
  const out = Math.max(0, d + r - n);
  return {
    d: out,
    txt:
      " (" +
      d +
      (r ? " " + sgn(r) + " " + (sp ? "Spell" : "Physical") + " Damage Received" : "") +
      (n ? " −" + n + " " + (sp ? "Spell" : "Physical") + " Damage Negation" : "") +
      ")"
  };
}
// the incoming roll as it is sent at t (also built for a stand-in target when nothing is targeted, for the roll's import code)
// the roller's own die (Willing Ejaculation reads it when a Cock / Tentacle Lewd or Violate lands)
const WILLING_PCT = [20, 20, 40, 40, 60, 60, 80, 80, 100],
  WILLING_QS = [20, 40, 60, 80, 100];
function willingChance(A, p) {
  if (!A || !p.rawDice || (A.ejac && A.ejac.refractory > 0)) return "";
  if (
    ["Bloom Tentacle", "Scrubber Tentacle", "Modification Tentacle", "Milker Tentacle"].some(n =>
      tentWith(A, n, p.using)
    )
  )
    return ""; // Incapable of Ejaculation
  if (ejacStale(A)) delete A.cur.ejacRun; // the chance resets after 2 Turns without a trigger
  const r = A.cur.ejacRun && A.cur.ejacRun.part === p.using ? A.cur.ejacRun : { part: p.using, n: 0 };
  r.n++;
  A.cur.ejacRun = r;
  ejacTrig(A);
  const held = ejacHeld(A), // after a Delay anything that can cause it triggers it
    left = delaysLeft(A);
  // a failed Forced Direct raises the next Willing chance as well (Base Mechanics, Forced Direct: ejac.bonus)
  // Quick Shot: its own Willing table, one row better (1 Roll top 20 %, 2 Rolls 40 % … 5 Rolls 100 %)
  const W = regRule(A, "quickShot") ? WILLING_QS : WILLING_PCT;
  const pct = Math.min(
      100,
      W[Math.min(W.length - 1, r.n - 1)] + (A.cur.ejacBoost | 0) + ((A.ejac && A.ejac.bonus) | 0)
    ),
    hit = held || pct >= 100 || p.rawRoll > p.rawDice * (1 - pct / 100);
  if (!hit) return "";
  delete A.cur.ejacBoost; /* Handjob (Hypnotic Suggestion): one roll's chance 20 % higher */
  dropWilling(A); // one chance pending at a time: the newest replaces an unanswered one
  A.prompts.push({
    id: uid(),
    kind: "willing",
    title: "Willing Ejaculation",
    text: held
      ? "Delay was used: your " +
        p.using +
        "'s roll Automatically Triggers the Ejaculation" +
        (left ? ", or Delay it again for 0 AP (" + left + " left)." : "; no Delays left.")
      : "Your " +
        p.using +
        "'s roll " +
        p.rawRoll +
        " (d" +
        p.rawDice +
        ") is in the top " +
        pct +
        " % for roll " +
        r.n +
        " in a row with it: you can Ejaculate (Willing), or Delay it for 0 AP.",
    // arg: the roll that caused it (an Outside Ejaculation's Evasion must beat it, ruling 2026-11-27)
    btns: [{ label: "Ejaculate", fn: "willingEjac", arg: p.total | 0 }].concat(
      held && !left ? [] : [{ label: "Delay (0 AP)", fn: "willingDelay" }]
    )
  });
  return (
    " · " +
    tabName(A) +
    (held ? ": Ejaculation triggered (Delay was used)" : ": Willing Ejaculation chance (top " + pct + " %)")
  );
}
// a Horde and a roll's reach (Base Mechanics, Reaction Against …): Status Effects from Dense Single-Target (Small only), AOE (Small / Medium),
// Omni (all); non-damaging effects: never Single-Target, AOE Small / Medium, Omni all
const isHordeT = t => !!(t && t.id && t.id.type === "Enemy" && t.enemy && t.enemy.horde);
// a Horde's Unit Size now (the Unit Size drops with its HP: hordeDown) and what it changes (Enemy Horde Management):
// Single-Target reaches up to idx Characters within a Group; AOE up to 2 / 3 / 4 Groups (the others Far from it); Lewd reaches
// 2 / 4 / 8 Body Parts per Character at once; Grapple / Violate Bind or Penetrate up to 2 × idx Additional Body Parts and up to idx
// Characters at a time; Curse +1 / +2 / +3 Curses at once
const hordeU = t => computeFor(t).horde || hordeUnit(t.enemy.members | 0);
const HORDE_AOE = { Small: 2, Medium: 3, Large: 4 },
  HORDE_LEW = { Small: 2, Medium: 4, Large: 8 },
  HORDE_CUR = { Small: 1, Medium: 2, Large: 3 };
const hordeOn = (m, max) =>
  Object.keys(m || {})
    .filter(k => m[k])
    .slice(0, Math.max(0, max));
// the extra copies a Horde's plain Grapple / Violate / Lewd / Curse sends to t besides P (not when an Item, a Special or a Spell
// already reaches Multiple Body Parts: "this Bonus will not apply")
function hordeExtras(P, t) {
  const R = ST.roll;
  if (!isHordeT(ST) || P.multi || R.peUse || !OFFR.includes(R.type) || R.type !== P.type) return [];
  const u = hordeU(ST),
    tC = computeFor(t),
    cp = (o, lbl) =>
      Object.assign({}, P, { id: uid(), done: [], tried: [] }, o, { label: P.label + " (Horde: " + lbl + ")" });
  if (P.type === "GRA")
    return hordeOn(R.hParts, 2 * u.idx)
      .filter(n => n !== P.part && tC.parts.some(x => x.n === n) && !t.bound[n])
      .map(n => cp({ part: n }, "also the " + n));
  if (P.type === "VIO")
    return hordeOn(R.hZones, 2 * u.idx)
      .filter(z => z !== P.zone && ["O", "P", "A"].includes(z))
      .map(z => cp({ zone: z }, "also " + (ZONENAME[z] || z)));
  // Ignore saved extra zones that the target does not have. GK
  if (P.type === "LEW")
    return hordeOn(R.hZones, (HORDE_LEW[u.size] || 2) - 1)
      .filter(z => z !== P.zone && zoneAvailable(t, z))
      .map(z => cp({ zone: z, part: lewdPart(tC, z) }, "also " + (ZONENAME[z] || z)));
  if (P.type === "CUR")
    return Array.from({ length: Math.min(+R.hCurses || 0, HORDE_CUR[u.size] || 1) }, (x, i) =>
      cp({}, "Curse " + (i + 2))
    );
  return [];
}
// a Horde's Grapple / Violate on a Character it doesn't hold yet, once it holds its limit of Characters
function hordeHoldFull(t, type) {
  if (!isHordeT(ST) || (type !== "GRA" && type !== "VIO")) return "";
  const h = holdsOf(ST),
    held = new Set(h.bind.map(x => x.t).concat(h.pen.map(x => x.t)));
  const n = hordeU(ST).idx | 0;
  return !held.has(t) && held.size >= n
    ? "the Horde already holds " + held.size + " Characters (its limit, " + hordeU(ST).name + ")"
    : "";
}
function hordeReach(t, p, kind) {
  if (!isHordeT(t)) return true;
  const size = (computeFor(t).horde || {}).size || "Small";
  if (p.omni) return true;
  if (p.multi) return size !== "Large";
  return kind === "status" && !!p.multiParts && size === "Small";
}
function buildPayload(info, type, t, multi, tC) {
  const R = ST.roll;
  const P = {
    id: uid(),
    fromId: TAB_ID(ST),
    from: tabName(ST),
    type,
    label: info.label + (multi ? " (" + (rollMode() === "omni" ? "Omni" : "AOE") + ")" : ""),
    total: info.total,
    top: info.top,
    bot: !!info.bot,
    dmg: info.dmg | 0,
    using: R.part || "",
    part: graNoMain(
      type,
      info.sr,
      tC,
      info.sr && info.sr.part
        ? info.sr.part
        : multi
          ? isHordeT(t) && R.hAoePart && tC.parts.some(x => x.n === R.hAoePart)
            ? R.hAoePart
            : "Main Body"
          : R.type === "LEW" || (info.sr && !info.sr.spell && srKey(info.sr) === "LEW")
            ? lewdPart(tC, (info.sr && info.sr.zone) || R.vsZone || "P")
            : R.vsPart || "Main Body"
    ),
    multi,
    cloth: multi ? null : clothPayload(t),
    item: multi ? (aoeItemsOn() && mainItems(t)[0]) || null : itemPayload(t),
    zone: R.vsZone || "P",
    bstr: (REG_N ? regReduce("bindBase", t, 50, ST) : 50) + ((C.stats.BPD | 0) - (tC.stats.BPD | 0)), // Bound Roll Strength (bindBase: Super Gelatinous)
    fromEnemy: ST.id.type === "Enemy",
    done: [],
    tried: [],
    t: Date.now(),
    textSpell: info.ts || null,
    undodge: !!(info.counter || info.unavoid),
    parry: !!info.parry
  };
  if (multi && P.item && mainItems(t).length > 1) {
    P.itemsMore = mainItems(t).slice(1);
    P.item.name += " and " + P.itemsMore.map(x => x.name).join(", ");
  }
  if (type === "CUR" && info.relent > 0) P.relent = info.relent; // Relentless: the Bonus is kept, but not in the Curse's Strength (bc.js curseLanded)
  if (info.disoHi != null) P.disoHi = info.disoHi; // Disoriented attacker: the higher roll's total
  itemAimDef(P);
  if (!info.sr || info.sr.cxp) pePayload(P, type);
  if (type === "GRA" && R.placeId) {
    const o = ST.items.find(x => x.id === R.placeId); // Place an Item (take.js placeRoll)
    if (o) {
      P.place = { id: o.id, name: itemName(o) };
      P.label += " (places " + itemName(o) + ")";
    }
  }
  if (type !== "SPELL" && t && fxFlag(t, "fetish")) P.withItems = rollItems(ST); // Fetish Fuel: an Item used on them
  if (type === "VIO" && R.vsPeIn && !P.pe) {
    const r = peInserted(t, R.vsZone).find(q => q.id === R.vsPeIn);
    if (r) {
      P.peIn = r.id;
      P.using = "Item: " + BYKEY[r.key].n;
      P.label = P.label.replace(/ with [^(]*/, " ").trim() + " (pushing their " + BYKEY[r.key].n + " deeper)";
    }
  }
  if (R.vsArmor && !multi) P.armorPart = R.vsArmor;
  if (R.laAim && tcPPUse(t, "armor")) P.laAim = R.laAim; // aimed at a Living Armor wearer's Side or Back (reg/toolconv.js)
  if ((type === "LEW" || type === "VIO") && /Cock|Tentacle/.test(R.part || "") && info.rawRoll) {
    P.rawRoll = info.rawRoll;
    P.rawDice = info.rawDice;
  }
  if (multi && rollMode() === "omni") P.omni = 1;
  if (R._slipN != null) P.bareSkin = 1; // slipped inside the clothing: no layer penalty
  if (info.pierce && info.pierce.length) {
    P.pierce = info.pierce.slice();
    P.noBar = 1;
    P.bypass = [...new Set(info.bypass)];
  }
  if (info.spellForm) {
    P.spellForm = info.spellForm.name;
    if (info.spellForm.info) Object.assign(P, info.spellForm.info());
  }
  if (info.sr) {
    const S = info.sr;
    P.sr = S.name;
    if (S.def) P.def = S.def.slice();
    if (S.defDice) P.defDice = S.defDice;
    if (S.zone) P.zone = S.zone;
    if (S.info) Object.assign(P, S.info());
  }
  if (info.imb && info.imb.length) {
    P.imbue = info.imb.slice();
    info.imb.forEach(n => {
      if (IMBUE[n].send) Object.assign(P, IMBUE[n].send);
    });
    if (info.imb.includes("Glacialis: Pure")) P.iceRoll = R.iceRoll || "EVA";
    {
      const sp = info.spell,
        md = R.spMode || "Normal";
      let dp = info.cc ? info.cc.dmg : sp ? sp.dmg : fl(C.stats.BPD * C.pdFactor);
      P.dmgPotBase = dp;
      // "Using Dense or Breath with Corrupted Elementals … Target All Exposed Body Parts"
      if (info.cc) P.label += " (" + info.cc.name + ")";
      if (info.cc && info.cc.dense && (type === "LEW" || type === "VIO")) {
        const L = exposedZones(t, type);
        if (L.length > 1 || (L.length && !L.includes(P.zone))) {
          if (!L.includes(P.zone)) P.zone = L[0];
          P.zonesMore = L.filter(z => z !== P.zone);
          P.label += " at every Exposed part: " + L.map(z => ZONENAME[z]).join(", ");
        }
      }
      if (sp && /Rapid/.test(md)) dp = fl(dp / 4);
      if (sp && /Power/.test(md)) dp *= expOn() ? 6 : 3;
      P.dmgPot = dp;
    }
    if (info.imb.includes("Nympha: Corrupted") && type === "VIO") {
      P.total = P.dmgPotBase;
      P.label += " (Nympha: Strength " + P.total + ")";
      P.noChallenge = 1; // Sinful or Higher: Opponents can't Challenge it with their own Violate Roll (holds.js)
    }
  }
  fxHiddenDef(P, t, ["ATT", "GRA", "LEW", "VIO"].includes(type) && !info.ts, type === "SPELL", OFFR.includes(type));
  // a Physical Status Effect picked for this roll (never on an imbued one); a Broken Arm's attacks deal half damage
  if (R.pstat && !(info.imb && info.imb.length)) {
    const ps = physOptions(type === "SPELL" ? "SPELL" : type).find(o => o.n === R.pstat);
    if (ps) {
      P.pstat = ps.n;
      P.pstatG = ps.g ? 1 : 0;
    }
  }
  // Death Grip with Dedicated Warrior (~Restrain~): Ignore Broken
  if (type === "ATT" && brokenPart(ST, R.part) && !(regRule(ST, "deathGrip") && dwFor(ST, "deathGrip"))) {
    P.dmg = fl((P.dmg | 0) / 2);
    P.label += " (Broken Arm: half damage)";
  }
  if (info.foc && (type === "LEW" || type === "VIO")) {
    P.sensBonus = (P.sensBonus | 0) + 5 * info.foc;
  }
  if (info.acts > 1) P.acts = info.acts;
  if (type === "LEW" && autoSugNow("LEW")) {
    P.ppX = (P.ppX || 1) * 2;
    P.label += " (Autosuggestion: Double Pleasure)";
  }
  if (type === "CUR" && autoSugNow("CUR")) P.noDef = (P.noDef || []).concat("RES");
  // Grapple: its binds can't be escaped until the grappler's next turn (user ruling 2026-11-23)
  if (type === "GRA" && autoSugNow("GRA")) {
    P.noEsc = ST.cur.turn;
    P.label += " (Autosuggestion: no Escape until " + tabName(ST) + "'s next turn)";
  }
  if (type === "VIO" && autoSugNow("VIO")) P.noDef = (P.noDef || []).concat("STR"); // Combined Actions (Offensive Roll Limit): applied when it lands // Focused Release's roll bonus also goes to the Sensitivity Roll
  if (R.trick && regRule(ST, "trickShot") && trickAmmo(ST)) {
    P.under = 1;
    // Dedicated Warrior (~Survival~): −10 to the attacker's roll (user ruling 2026-11-21)
    if (dwFor(ST, "trickShot")) {
      P.total = (P.total | 0) - 10;
      P.label += " (Trick Shot −10)";
    }
  }
  if (R._free) P.freeRoll = 1;
  P.pct = info.pct;
  if (info.apbX) P.apbX = 1; // doubled by Armor Piercing Blow (undone when the target is immune to it)
  if (info.anima) P.anima = 1;
  if (type === "LEW" && P.zone === "NE" && nePlaceOf(t, "NE", R.vsNe)) P.nePl = R.vsNe; // Strange Sensitivity's place
  if (rollMode() === "whirl" && typeof musicOn === "function" && musicOn(ST))
    P.multiParts = computeFor(t).parts.map(x => x.n);
  if (info.dense) {
    P.multiParts = computeFor(t).parts.map(x => x.n);
    P.dense = 1; // Dense: Equipped Items take the same damage (denseItems); aimed at Clothing, every outermost layer (clothAccept)
  }
  if (info.spell) P.tier = info.spell.tier;
  if (regRule(ST, "elemBreak") && info.imb && info.imb.length) P.elemBreak = 1;
  regSendFire(ST, t, P, info, "@0-5.025"); // the sender's send / the target's targeted, orders below 10 (Fist Deep's bonus comes between)
  if (type === "VIO" && /Cock|Tentacle/.test(R.part || "Cock")) {
    const fb = fistDeepBonus(t, { P: "Pussy", A: "Ass" }[P.zone]);
    if (fb) {
      P.total += fb;
      P.label += " (+30 Fist Deep)";
    }
  }
  regSendFire(ST, t, P, info, "@5.025-10");
  return P;
}
// ---- incoming rolls held back (t.heldIn): Stop (until it is released: then no Evasion or Shield against them) and Singularity
// (a Chronokinesis / Spatiokinesis Spell's roll, until the caster's Turn it was delayed to); heldSync releases them on commit
function holdIn(t, P, w) {
  (t.heldIn = t.heldIn || []).push(Object.assign({ p: P }, w));
}
function heldSync() {
  TABS.forEach(t => {
    const L = t.heldIn || [];
    if (!L.length) return;
    const out = L.filter(h => (h.stop ? !stopBy(t) : !tabOf(h.by) || tabOf(h.by).cur.turn >= h.at));
    if (!out.length) return;
    t.heldIn = L.filter(h => !out.includes(h));
    out.forEach(h => {
      const P = h.p;
      if (h.stop) {
        // Opponents will, with the exception of Evasion and Shield, be allowed to make Reactionary Rolls
        P.undodge = 1;
        P.stopped = 1;
        P.noShield = 1;
        P.label += " (held by Stop)";
      } else P.label += h.incant ? " (Incantation)" : " (delayed by Singularity)";
      (t.incoming = t.incoming || []).push(P);
    });
    t.log.unshift({
      title: out.some(h => h.stop) ? "Stop released" : "Singularity",
      body: out.map(h => h.p.from + "'s " + h.p.label).join("; ") + ": now to react to",
      turn: t.cur.turn,
      t: Date.now()
    });
  });
}
const heldHTML = () => {
  const H = ST.heldIn || [];
  return H.length
    ? `<div class="small warnline">⏸ Waiting: ${esc(H.map(h => h.p.from + "'s " + h.p.label + (h.stop ? " (time is stopped)" : " (Singularity: " + Math.max(0, h.at - ((tabOf(h.by) || { cur: { turn: 0 } }).cur.turn | 0)) + " more Turns of " + h.p.from + ")")).join("; "))}</div>`
    : "";
};
function sendIncoming(info) {
  const R = ST.roll;
  const type = info.spell ? "SPELL" : info.key;
  if (!(OFFR.includes(type) || type === "SPELL")) return "";
  let T = rollTargets();
  const rod = cyRods(ST, T, info.imb); // Lightning Rod (Cybernetics): the Fulgur Imbued Action goes to its owner
  if (rod) T = rod.T;
  if (!T.length) {
    // no target: build the roll against a blank stand-in so the Roll Summary still carries a code
    try {
      const g = newState();
      g.id.name = "";
      const P = buildPayload(info, type, g, false, computeFor(g));
      P.cloth = null;
      P.item = null;
      if (REG_N) regSendFire(ST, g, P, info, "@out");
      SENT_LAST.push(["", P]);
    } catch (e) {}
    return "";
  }
  {
    const dny = info.counter || info.parry ? "" : denyNow(ST, "Offensive"); // Denied (reg/physical.js)
    if (dny) return " · " + dny;
  }
  const conc = isSpellRoll() ? SPELL_CONC : 1; // pulled onto one character (Spell Magnet, Spellbound): SD × the targets
  const multi = multiTarget(),
    grp = multi ? uid() : null; // one id shared by every copy of an AOE / Omni roll (Protector with Dedicated Warrior takes them all)
  let autoN = 0,
    immune = [],
    sentK = 0;
  const held = [],
    sgTs = curTraitSpell(),
    sgS = sgTs && !ST.cur.singRun && typeof singDelay === "function" ? singDelay(ST, sgTs.name) : 0,
    incD = !sgS && sgTs && typeof incantDelay === "function" ? incantDelay(ST) : 0, // Incantation: to their Next Turn
    sgD = sgS || incD;
  // Action Order (Base Mechanics): Actions that Target Multiple Characters "can be either done with a Single Roll or up to a Max of
  // Six Rolls" (roll.nRolls): the targets after the first each get their own roll, up to that many; any further share the first
  const nR = multi && info.sep ? Math.min(6, Math.max(1, +R.nRolls || 1)) : 1,
    rolls = [info],
    rollsTxt = [];
  const again = () => {
    const dice = info.rawDice,
      raw = rnd(dice),
      s = info.sep;
    return Object.assign({}, info, {
      total: clamp(info.total + fl(raw * s.factor) - fl(info.rawRoll * s.factor), 1, s.cap),
      rawRoll: raw,
      pct: raw / dice,
      top: raw >= dice - fl(dice * 0.2) + 1,
      bot: raw <= fl(dice * 0.2),
      disoHi: null
    });
  };
  const infoFor = k => {
    if (nR < 2 || k >= nR) return info;
    if (!rolls[k]) rolls[k] = again();
    return Object.assign({}, rolls[k], { label: info.label + " (roll " + (k + 1) + " of " + nR + ")" });
  };
  T.forEach(t => {
    const tC = computeFor(t);
    // Base Mechanics, Key Terms: a Hidden character can't be targeted by Opponents or Allies
    // (rule targetsHidden: a Trait or Characteristic that can Target Hidden opponents, ruling 2026-12-08)
    if (t !== ST && t.status.some(s => s.name === "Hidden") && !regRule(ST, "targetsHidden") && !seisReach(ST, t)) {
      immune.push(tabName(t) + " (Hidden)");
      return;
    }
    if (sealShut(t, ST)) {
      immune.push(tabName(t) + " (" + sealShut(t, ST) + ")"); // Valac, Bathin
      return;
    }
    {
      const sy = symNoTarget(t, ST, type); // a Symbiont inside its Host, or a Second Skin
      if (sy) {
        immune.push(tabName(t) + " (" + sy + ")");
        return;
      }
    }
    {
      // Block stale Breast targets even in multi-target rolls. GK
      const zb =
        (type === "LEW" || type === "VIO") && !zoneAvailable(t, R.vsZone || "P")
          ? "No Breasts"
          : !multi && !(rod && rod.rods.includes(t)) && zoneBlock(t, type, R.vsZone || "P");
      if (zb) {
        immune.push(tabName(t) + " (" + zb + ")");
        return;
      }
    }
    if (type === "CUR" && (curseImmune(t) || symCurse(t, R.vsPart))) {
      immune.push(tabName(t));
      return;
    }
    // Smoke Bomb on them: no Physical Trait or Neutral Action Spell can Target them (reg/soul-s.js)
    if (t !== ST && info.sr && typeof smokeBlock === "function" && smokeBlock(t, info.sr.name)) {
      immune.push(tabName(t) + " (Smoke Bomb)");
      return;
    }
    {
      const cg = t !== ST && cyGuardTrait(t, (sgTs && sgTs.name) || (info.sr && info.sr.name), ST, 1);
      if (cg) {
        immune.push(tabName(t) + " (" + cg + ")");
        return;
      }
    }
    if (
      (type === "SPELL" || info.magic) &&
      (magicImmune(t, info.magic || "", type === "ATT") ||
        (info.magic && immuneTo(t, info.magic)) ||
        (info.spellForm && immuneTo(t, info.spellForm.name)))
    ) {
      immune.push(tabName(t));
      return;
    }
    {
      const nw = t !== ST && type === "ATT" && R.weapon && ST.items.find(o => o.id === R.weapon);
      if (nw && regRule(t, "magicNull") && nullItem(nw)) {
        immune.push(tabName(t) + " (Magic Null: " + itemName(nw) + ")");
        return;
      }
    }
    if (
      ["ATT", "GRA", "LEW", "VIO"].includes(type) &&
      !info.ts &&
      // Magic, Elemental: an imbued Physical Attack bypasses Physical immunity "unless the Target also has Immunity to the
      // Elementals being Imbued" (Incorporeal: Terra)
      !(info.imb && info.imb.some(n => !immuneTo(t, n.split(":")[0].trim()))) &&
      !(info.sr && info.sr.ghost) && // a roll that reaches the Incorporeal (the T.I.E.D.U.P beam)
      !succHolds(t) && // S.U.C.C: Incorporeal Near the active Device are vulnerable to Physical Actions
      fxFlag(t, "immunePhys")
    ) {
      immune.push(tabName(t));
      return;
    }
    {
      const cv = !info.spell && !info.ts && !(info.sr && info.sr.cx && info.magic) && coveredTarget(t, type);
      if (cv) {
        immune.push(tabName(t) + " (" + cv + " Covered)");
        return;
      }
    }
    if (
      type === "SPELL" &&
      !(info.dmg > 0) &&
      isHordeT(t) &&
      !hordeReach(t, { multi, omni: multi && rollMode() === "omni" }, "effect")
    ) {
      immune.push(tabName(t) + " (a Horde: non-damaging effects need AOE or Omni)");
      return;
    }
    {
      const hf = hordeHoldFull(t, type);
      if (hf) {
        immune.push(tabName(t) + " (" + hf + ")");
        return;
      }
    }
    if (multi && aoeItemsOn() && !mainItems(t).length) {
      immune.push(tabName(t) + " (no Item on the Main Body)");
      return;
    }
    const k = sentK++,
      mk = () => buildPayload(infoFor(k), type, t, multi, tC),
      P = rod && rod.rods.includes(t) ? cyRodAim(info.imb, mk) : mk();
    if (multi && rollMode() === "omni") P.omni = 1;
    if (k > 0 && k < nR) rollsTxt.push(tabName(t) + " " + P.total);
    if (grp) P.grp = grp;
    if (grp && k > 0 && k < nR) P.rollN = k; // its own roll; the others share the first
    if (conc > 1) {
      P.dmg = (P.dmg | 0) * conc;
      P.label += " (×" + conc + ": the AOE / Omni Spell pulled onto them)";
    }
    luckDealt(P);
    if (isSpellRoll() && typeof spellMagnetHit === "function") spellMagnetHit(t, spellTierNow());
    bcSend(P, t);
    autoSugIn(t, P);
    petrifiedIn(t, P);
    if (P.immuneLofty || P.blockedBy) {
      immune.push(tabName(t) + (P.blockedBy ? " (" + P.blockedBy + ")" : ""));
      return;
    }
    // a Stopped Character: All Damage and Effects imposed on them are delayed until Stop is released; Singularity: the Spell's
    // effects wait a Set Number of Turns
    const fz = typeof stopBy === "function" ? stopBy(t) : null;
    if (fz || sgD) {
      holdIn(
        t,
        P,
        fz ? { stop: TAB_ID(fz) } : Object.assign({ by: TAB_ID(ST), at: ST.cur.turn + sgD }, incD ? { incant: 1 } : {})
      );
      held.push(
        tabName(t) +
          (fz ? " (time is stopped)" : incD ? " (Incantation: next Turn)" : " (Singularity: " + sgD + " Turns)")
      );
      return;
    }
    // … and up to Six Rolls for the Body Parts of one Character: the ones after the first each get their own roll, any past the last
    // share the first
    const own = [];
    if (T.length === 1 && info.sep && +R.nRolls > 1 && canSplit(P)) {
      const rest = P.multiParts.filter(x => x !== P.part),
        n = Math.min(6, +R.nRolls, rest.length + 1),
        base = JSON.stringify(P),
        lab = P.label;
      for (let j = 1; j < n; j++) {
        const r = again(),
          p = partCopy(JSON.parse(base), rest[j - 1], 1, lab + " (roll " + (j + 1) + " of " + n + ")");
        own.push(
          Object.assign(p, {
            total: P.total + r.total - info.total,
            rawRoll: r.rawRoll,
            pct: r.pct,
            top: r.top,
            bot: r.bot
          })
        );
        rollsTxt.push(p.part + " " + p.total);
      }
      P.multiParts = [P.part].concat(rest.slice(n - 1));
      P.label = lab + " (roll 1 of " + n + ")";
    }
    if (pillarStop(t, ST, P)) return own.forEach(p => pillarStop(t, ST, p)); // a standing Pillar takes it
    (t.incoming = t.incoming || []).push(P);
    hordeExtras(P, t).forEach(x => t.incoming.push(x));
    if (info.counter && P.undodge && autoHit(t, P)) autoN++;
    else autoReact(t, P);
    own.forEach(p => {
      t.incoming.push(p);
      autoReact(t, p);
    });
  });
  const trapHit = multi && typeof shinTrapsHit === "function" ? shinTrapsHit(T, info.dmg | 0) : ""; // AOE / Omni at sprung Traps (Shinobi No Jutsu)
  if (R.trick) R.trick = false;
  delete R._free;
  layoutFollow(T);
  const sentTo = T.filter(t => !immune.some(x => x === tabName(t) || x.startsWith(tabName(t) + " ("))).map(tabName);
  return (
    (sentTo.length ? " · sent to " + sentTo.join(", ") : "") +
    (rollsTxt.length ? " · own rolls: " + rollsTxt.join(", ") : "") +
    (autoN ? " (Counter Dodge: hits automatically)" : "") +
    (held.length ? " · held: " + held.join(", ") : "") +
    (immune.length ? " · immune: " + immune.join(", ") : "") +
    trapHit
  );
}
function tellAttacker(p, msg) {
  const a = tabOf(p.fromId);
  if (a && a !== ST) {
    a.log.unshift({
      title: "vs " + tabName(ST) + ": " + p.label + " " + p.total,
      body: msg,
      turn: a.cur.turn,
      t: Date.now()
    });
  }
}
// the Sensitivity Roll a landed Lewd / Violate brings (Accept, or later from its React card: sensReact): its modifiers and the
// payload's effects on it; returns the log text
const sensLand = p => (p.symFeed ? symSens(p, () => sensLand0(p)) : sensLand0(p)); // a Symbiont's Feed (reg/symbiont.js)
function sensLand0(p) {
  const R = ST.roll;
  let msg = "";
  const kc = R.cloth;
  if (p.bareSkin) R.cloth = "0";
  if (p.noNegSens) ST.cur.noNegSens = 1;
  const ex = p.sensBonus | 0;
  const top = p.rawDice || p.top != null ? (p.top ? 1 : 0) : null; // Forced Ejaculation reads it (actions-sens.js ejacAuto)
  if (top != null) ST.cur.sensTop = top;
  if (p.rawDice && p.rawRoll != null) ST.cur.sensPct = p.rawRoll / p.rawDice;
  if (p.nePl) ST.cur.sensNe = p.nePl; // Strange Sensitivity's place
  ST.cur.lastHit = p.total | 0;
  if (p.ppX) ST.cur.ppX = p.ppX;
  if (p.sexDmgX) {
    ST.cur.sexDmgX = p.sexDmgX;
    ST.cur.manaX = (ST.cur.manaX ?? 1) * p.sexDmgX;
  }
  if (p.sensCut) ST.cur.sensCut = p.sensCut;
  if (p.manaX) ST.cur.manaX = (ST.cur.manaX ?? 1) * p.manaX; // Soft Onahole: Mana loss doubled
  if (p.noSexDmg) ST.cur.sexDmgX = 0; // … for no Sensitivity Damage
  if (p.noRefr) ST.ejac.refractory = 0; // Super Suckage: no Ejaculation cooldown
  if (p.bloom) ST.cur.bloomX = 1;
  if (p.barPen) ST.cur.barPenX = 1;
  if (p.milker) {
    const lac = ST.status.some(s => s.name === "Lactating");
    const lj = lac && !!regFirst("lactManaFree", ST);
    if (lac && !lj) ST.cur.lactX = (ST.cur.lactX ?? 1) * 3;
    if (lj) msg += "Lajja: no Mana lost from Lactation · ";
    else if (regBoost(tabOf(p.fromId), "milkerLactates")) {
      if (!lac && lactForce(ST)) lactCause(ST, "Milker Tentacle");
      const r = rnd(25);
      ST.cur.mm = Math.max(0, ST.cur.mm - r);
      msg += "Milker Tentacle: Lactating, d25 = " + r + " Mana lost · ";
    } else if (lac) msg += "Milker Tentacle: Lactation Mana loss ×3 · ";
  }
  ST.cur.sensFrom = p.fromId; // who forced it (Corruption tracking, Healslut, War Trophy)
  if (p.anima) ST.cur.sensAnima = p.animaX || 1;
  if (p.penAt != null) R.penAt = p.penAt;
  if (p.cxSen100) {
    ST.cur.cxSen100 = 1; // Sensitivity (Custom Physical): made with a d100
    C = compute(ST);
  }
  try {
    doSensRoll(ex, "from " + p.from);
  } finally {
    delete R.penAt;
  }
  const s1 = R.lastS ? R.lastS.total : "";
  if ((p.zone === "B" || p.zone === "N") && ST.status.some(s => s.name === "Lactating")) {
    const A = tabOf(p.fromId),
      mc = A ? milkContact(A, ST, false) : "";
    if (mc) msg += mc.slice(3) + " · ";
  }
  /* the sprayed Milk touches whoever stimulated them */ for (let k = p.doubleSens | 0; k > 0; k--) {
    if (p.ppX) ST.cur.ppX = p.ppX;
    if (p.anima) ST.cur.sensAnima = p.animaX || 1;
    if (top != null) ST.cur.sensTop = top;
    if (p.rawDice && p.rawRoll != null) ST.cur.sensPct = p.rawRoll / p.rawDice;
    if (p.nePl) ST.cur.sensNe = p.nePl;
    doSensRoll(ex, "from " + p.from + " (second roll)");
  }
  if (p.cxSen100) {
    delete ST.cur.cxSen100;
    C = compute(ST);
  }
  R.cloth = kc;
  msg +=
    "Sensitivity Roll " +
    s1 +
    (p.doubleSens ? " and " + (R.lastS ? R.lastS.total : "") : "") +
    (ex ? " (" + sgn(ex) + ")" : "");
  return msg;
}
// Sensitivity Rolls wait as reactions (automation sensAuto off): one React card per landed roll, rolled with sensReact
function sensQueue(st, p) {
  p._sensQ = 1;
  (st.sensQ = st.sensQ || []).push({ id: uid(), p, mul: st.cur.sensMul, heal: st.cur.lewdHeal ? 1 : 0 });
  delete st.cur.sensMul;
  delete st.cur.lewdHeal;
}
// Level Drain: a Sensitivity Roll of 56+ from a Lewd / Violate of theirs costs a Level unless Resisted
function levelDrainTxt(p) {
  const A2 = tabOf(p.fromId);
  if (!(A2 && regRule(A2, "levelDrain") && !p.gentle && !p.noSens)) return "";
  // A Max of Five Levels can be Drained per Character per Battle (a Heroine, Villain or Distinguished; no Resistance Roll past it)
  if (ST.id.type !== "Enemy" && (ST.cur.drained | 0) >= 5)
    return " · Level Drain: already Drained of Five Levels this battle";
  if (resCheck(ST, ST.roll.lastS.total, "Level Drain")) return "";
  if (ST.id.type === "Enemy") return drainEnemy(A2, ST);
  const L = ST.lvl.level | 0;
  const lt0 = compute(ST).levelTraits | 0;
  ST.lvl.level = Math.max(1, L - 1);
  const lost = L > 1 ? drainLose(ST, A2, lt0 - (compute(ST).levelTraits | 0)) : "";
  ST.cur.drained = (ST.cur.drained | 0) + (L > 1 ? 1 : 0);
  if (L > 1) (ST.cur.drainBy = ST.cur.drainBy || {})[TAB_ID(A2)] = ((ST.cur.drainBy || {})[TAB_ID(A2)] | 0) + 1;
  const sp = specialPick(A2, ST, "Level Drain"); // Each Successful use: One Special Status Effect of their choosing
  return (
    " · Level Drain: −1 Level (restored after battle)" +
    levelDrainGain(A2, L) +
    drainStats(A2, ST, L) +
    lost +
    (sp ? " · " + sp : "")
  );
}
function takeIncoming(id) {
  const L = ST.incoming || [];
  const i = L.findIndex(p => p.id === id);
  return i < 0 ? null : L.splice(i, 1)[0];
}

// ---- roll summaries for the clipboard
function fmtFlat(list) {
  return list.map(c => (c.src || "") + " " + sgn(c.v)).join("; ");
}
function fmtMul(list) {
  return list.map(c => (c.src || "") + " " + (c.op === "*" ? (c.v === 0 ? "=0" : "×" + c.v) : "÷" + c.v)).join("; ");
}
// the incoming rolls the last Combat Roll sent ([target name, payload]); the Roll Summary carries them as an import code
let SENT_LAST = [];
// "FH-ROLL v1 <base64 JSON>": the sheet that made the roll, and per target its name and the incoming payload (no ids or progress)
function rollImportCode() {
  if (!SENT_LAST.length) return "";
  const strip = p => {
    const q = Object.assign({}, p);
    ["id", "done", "tried", "skipped", "t", "evaBot", "defBot", "defPct", "barFail", "_dealt"].forEach(
      k => delete q[k]
    );
    return q;
  };
  const d = {
    v: 1,
    from: tabName(ST),
    type: ST.id.type,
    rolls: SENT_LAST.map(([n, p]) => ({ target: n, p: strip(p) }))
  };
  try {
    return "FH-ROLL v1 " + btoa(unescape(encodeURIComponent(JSON.stringify(d))));
  } catch (e) {
    return "";
  }
}
function rollSummary(o) {
  const L = [
    tabName(ST) + " — " + o.title + (o.vs ? " vs " + o.vs : ""),
    "Dice: d" + o.dice + " → " + o.raw,
    "Flat modifiers: " + (o.flatTotal ? sgn(o.flatTotal) : "0") + (o.flat.length ? " (" + o.flat.join("; ") + ")" : ""),
    "Multipliers: " +
      (o.factor === 1 ? "none" : factorTxt(o.factor)) +
      (o.mult.length ? " (" + o.mult.join("; ") + ")" : ""),
    "Result: " + o.total + (o.extra ? " · " + o.extra : "")
  ];
  return L.join("\n");
}
// act, fn: a button on it (Undo)
function showToast(msg, act, fn) {
  let t = $("#toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  if (act) {
    const b = document.createElement("button");
    b.className = "bplink";
    b.textContent = act;
    b.onclick = () => {
      t.className = "";
      fn();
    };
    t.append(b);
  }
  t.className = "show";
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => (t.className = ""), act ? 5000 : 1600);
}
// the pop-up cards (this one and the automatic changes, rollio.js) stack in the bottom corner: over the end of the Combat Log on a wide
// screen, above the Roll bar on a phone. Clicks and drags go through them, all but the ✕
const POP_X = '<button class="popx" aria-label="Close" title="Close">✕</button>';
function popStack() {
  let s = $("#popstack");
  if (!s) {
    s = document.createElement("div");
    s.id = "popstack";
    s.onclick = ev => {
      const c = ev.target.closest(".popx") && ev.target.closest("#popstack>div");
      if (c) c.className = "";
    };
    document.body.appendChild(s);
  }
  return s;
}
// a brief confirmation card after an ability or a Special roll: what was used and what it did (2.5 s)
function showConfirm(title, body) {
  let t = $("#confirmpop");
  if (!t) {
    t = document.createElement("div");
    t.id = "confirmpop";
    popStack().appendChild(t);
  }
  t.innerHTML = `${POP_X}<b>✓ ${esc(title)}</b>${body ? `<div class="small">${esc(String(body).slice(0, 240))}</div>` : ""}`;
  t.className = "show";
  clearTimeout(showConfirm._t);
  showConfirm._t = setTimeout(() => (t.className = ""), 2500);
}
function copyText(txt) {
  const fb = () => {
    const ta = document.createElement("textarea");
    ta.value = txt;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {}
    ta.remove();
    return ok;
  };
  return navigator.clipboard && window.isSecureContext
    ? navigator.clipboard.writeText(txt).then(
        () => true,
        () => fb()
      )
    : Promise.resolve(fb());
}

// ---- actions & helpers wired in by actions.js
// the "vs" zone mods a defence against p uses: vs Curse (a Curse Roll), vs Violate, vs Enthrallment (an Enthrallment Trait's Spell)
function defKinds(p) {
  const L = [];
  if (p.type === "CUR") L.push("CUR");
  if (p.type === "VIO") L.push("VIO");
  if (p.type === "SPELL" || p.textSpell) L.push("SPELL"); // Crocell
  const e = E.find(x => x.n === (p.textSpell || p.sr) && x.b !== "Item");
  if (e && e.g === "Enthrallment") L.push("ENTH");
  if (/^Tentacle( \d+)?$/.test(p.part || "")) L.push("TENT", "PART:" + p.part);
  if (/Tail/.test(p.part || "") || p.zone === "TAIL") L.push("TAIL"); // aimed at a Tail: Prehensile Tail's +20 Evasion, Swift, Multi-Tailed // aimed at a Tentacle: its "Tentacle Evasion" and the like (that Tentacle's own, with Multi-Tentacled)
  return L;
}
const ENC_ACT = {
  pullLet() {
    pullChoice(ST, false);
  },
  pullBack() {
    pullChoice(ST, true);
  },
  tabGo(el, ev) {
    if (ev && ev.target.closest(".x")) return;
    const s = TABS[+el.dataset.i];
    if (!s || s === ST) return;
    ST = s;
    commit();
  },
  async tabClose(el) {
    const i = +el.dataset.i,
      s = TABS[i];
    if (!s) return;
    if (!(await ask("Close " + tabName(s) + "? Save it under Characters… first if you want to keep it.", "Close tab")))
      return;
    TABS.splice(i, 1);
    TABS.forEach(t => {
      t.incoming = t.incoming || [];
      t.incoming = t.incoming.filter(p => p.fromId !== TAB_ID(s));
      if (t.roll.vs === TAB_ID(s)) t.roll.vs = "";
    });
    if (!TABS.length) openTab(newState(), true);
    if (s === ST) ST = TABS[Math.min(i, TABS.length - 1)];
    commit();
  },
  tabNew() {
    openTab(newState());
    commit();
  },
  tabDup() {
    const c = JSON.parse(JSON.stringify(ST));
    c.uid = uid();
    c.incoming = [];
    c.sensQ = [];
    c.log = [];
    c.prompts = [];
    c.roll.vs = "";
    const base = (c.id.name || "Character").replace(/ \d+$/, "");
    let n = 2;
    while (TABS.some(s => tabName(s) === base + " " + n)) n++;
    c.id.name = base + " " + n;
    openTab(c);
    commit();
  },
  copyRoll(el) {
    const r = ST.roll[el.dataset.k === "S" ? "lastS" : "lastC"];
    if (!r || !r.summary) {
      showToast("Roll first");
      return;
    }
    copyText(r.summary).then(ok =>
      showToast(ok ? "Roll summary copied" : "Couldn't copy: your browser blocked clipboard access")
    );
  },
  // a waiting Sensitivity Roll (React card): rolled now, with the landed roll's modifiers
  sensReact(el) {
    const L = ST.sensQ || [],
      i = L.findIndex(q => q.id === el.dataset.id);
    if (i < 0) return;
    const q = L.splice(i, 1)[0],
      p = q.p,
      R = ST.roll;
    R.zone = p.zone;
    R.src = p.type === "LEW" ? "Lewd" : "Violate";
    if (q.mul) ST.cur.sensMul = q.mul;
    if (q.heal) ST.cur.lewdHeal = 1;
    const wasDef = defeatedNow(ST);
    let msg = sensLand(p);
    if (R.lastS && R.lastS.total >= 56) msg += levelDrainTxt(p);
    C = compute(ST);
    if (!wasDef && defeatedNow(ST))
      msg += corrEvent(tabOf(p.fromId), 4, "defeated " + tabName(ST) + " via rape", "corrDefeat");
    log(
      "Sensitivity Roll",
      p.from + "'s " + p.label + " at your " + (ZONENAME[p.zone] || p.zone) + ": " + msg,
      "",
      "sens"
    );
    tellAttacker(p, tabName(ST) + "'s Sensitivity Roll: " + msg);
    commit();
  },
  incAccept(el) {
    const p0 = (ST.incoming || []).find(x => x.id === el.dataset.id);
    // Magic Null (reg/soul-i-r.js nullHit), Soteriology (reg/blessing.js)
    return nullHit(p0, () => soterWatch(p0 && tabOf(p0.fromId), () => ENC_ACT.incLand(el)));
  },
  incLand(el) {
    const p = takeIncoming(el.dataset.id);
    if (!p) return;
    if (p.cdef) cxIncoming(p); // a Custom Spell from another sheet is known here (reg/custom.js)
    // Living Armor: a roll at the Main Body hits it instead (reg/toolconv.js)
    {
      const la = tcPPArmor(ST, p);
      if (la) {
        log("Living Armor", la);
        tellAttacker(p, la);
        commit();
        return;
      }
    }
    let msg = "";
    const wasDef = defeatedNow(ST);
    // Block to a Shield: Elemental effects meet only what gets past the Shield, below (the user's ruling, 2026-11-05)
    {
      const it = p.blockItem && ST.items.find(o => o.id === p.blockItem),
        s = p.sr && SR[p.sr];
      if (!(
        it &&
        itemRec(BYKEY[it.key]).blockTake &&
        (p.type === "ATT" || p.type === "SPELL") &&
        !p.textSpell &&
        !p.item &&
        !(s && s.replace)
      ))
        elemTakenApply(p);
    }
    // a shattered Mana Barrier: Physical / Spell damage ×2, Grapple roll ×2, Lewd Pleasure ×2, Violate Sensitivity penalties ×2, Curse Strength ×2
    if (p.barFail) {
      delete p.barFail;
      if (p.type === "ATT" || p.type === "SPELL") {
        p.dmg = (p.dmg | 0) * 2;
      } else if (p.type === "GRA") {
        p.total = (p.total | 0) * 2;
        p.bstr = (p.bstr | 0) * 2;
      } else if (p.type === "LEW") {
        p.ppX = (p.ppX || 1) * 2;
      } else if (p.type === "VIO") {
        p.barPen = 1;
      } else if (p.type === "CUR") {
        p.total = (p.total | 0) * 2;
      }
      log(
        "Mana Barrier shattered",
        {
          ATT: "damage ×2",
          SPELL: "damage ×2",
          GRA: "Grapple roll ×2",
          LEW: "Pleasure ×2",
          VIO: "Sensitivity penalties ×2",
          CUR: "Curse Strength ×2"
        }[p.type] || ""
      );
    }
    // a Lewd or Violate Roll Blocked to a limb never reaches its Zone: nothing lands (the user's ruling, 2026-11-05)
    if (p.blocked && (p.type === "LEW" || p.type === "VIO")) {
      msg = OUT_TEXT[p.type](p);
      log("Accepted " + p.from + "'s " + p.label + " (" + p.total + ")", msg);
      tellAttacker(p, "Accepted: " + msg);
      commit();
      return;
    }
    if ((OFFR.includes(p.type) || p.type === "SPELL") && (ST.cur.charged || []).length) {
      delete ST.cur.charged;
      log("Charge", "lost: " + p.from + "'s " + p.label + " landed");
    } // a landed Offensive Roll ends held Charges
    const S = p.sr && SR[p.sr];
    {
      const w =
        tabOf(p.fromId) !== ST ? fetishOn(ST, [p.sr, p.textSpell, p.pe && p.pe.name].concat(p.withItems || [])) : "";
      if (w) log("Triggered", w);
    }
    if (S && S.replace) {
      msg = S.land(p) || "";
      log("Accepted " + p.from + "'s " + p.label + " (" + p.total + ")", msg);
      tellAttacker(p, "Accepted: " + msg);
      commit();
      return;
    }
    if (p.item) {
      msg = itemAccept(p) + dsText(p);
      log("Accepted " + p.from + "'s " + p.label + " (" + p.total + ")", msg);
      tellAttacker(p, "Accepted: " + msg);
      commit();
      return;
    }
    // a roll aimed at an armor piece through the clothing lands as one on the body part under it, on that piece: the same armor hit,
    // quarter and later steps (Natural Armor, Damage Received / Negation, Block, Habitual Defense …) as an Attack on the armored body part.
    // Not Dense: aimed at the clothing it hits every outermost layer (denseCloth)
    if (
      p.cloth &&
      !p.dense &&
      !p.cloth.simple &&
      !p.cloth.dress &&
      (p.type === "ATT" || p.type === "SPELL") &&
      !p.apb &&
      !p.textSpell
    ) {
      const c = outerPieceAt(ST, p.cloth.part);
      if (c && c.layer === "Armor") {
        p.armorAt = p.cloth.part;
        p.part = clothBody(ST, p.cloth.part);
        p.cloth = null;
      }
    }
    if (p.cloth) {
      msg = clothAccept(p) + dsText(p);
      if (p.ignoreDN && !p.cloth.dress && (p.dmg | 0) > 0) {
        const bp = C.parts.some(x => x.n === p.cloth.part) ? p.cloth.part : "Main Body";
        ST.hp[bp] = Math.max(0, C.hpOf(bp) - (p.dmg | 0));
        msg += " · Fulgur: " + bp + " −" + (p.dmg | 0) + " HP as well";
      }
      log("Accepted " + p.from + "'s " + p.label + " (" + p.total + ")", msg);
      tellAttacker(p, "Accepted: " + msg);
      commit();
      return;
    }
    // light and explosions disperse a Void or a Shadow (reg/magic-r-y.js darkHit)
    const dark = typeof darkHit === "function" ? darkHit(ST, p) : "";
    // a Trait Spell sent as a roll whose landing its record handles (p.landBy → spellLand: Revive / Slow Heal against Undead)
    {
      const LR = p.landBy && REGS[p.landBy];
      if (LR && typeof LR.spellLand === "function") {
        msg = (regSafe(LR, "spellLand", () => LR.spellLand(p, tabOf(p.fromId))) || "") + dark;
        log("Accepted " + p.from + "'s " + p.label + " (" + p.total + ")", msg);
        tellAttacker(p, "Accepted: " + msg);
        commit();
        return;
      }
    }
    if (p.type === "ATT" && p.textSpell) {
      msg = p.textSpell + " landed: apply its effect from the rule text";
    } else if (p.type === "ATT" || p.type === "SPELL") {
      let part = C.parts.some(x => x.n === p.part) ? p.part : (C.parts.find(x => x.n === "Main Body") || C.parts[0]).n;
      let d = p.dmg | 0;
      const A0 = tabOf(p.fromId);
      if (dnOn() && indoOn(p) && d > 0) {
        const t = DN_MODE === "rolled" ? DN_VALS && DN_VALS.indo : rollTotal(ST, "RES").total;
        if (t != null) {
          const n = Math.max(0, Math.min(d, t)); // a negative total negates nothing (the user's ruling, 2026-11-05)
          d -= n;
          dnNote("Indomitable", n);
          msg +=
            "Indomitable (Resistance " +
            t +
            dnTag("indo") +
            "): " +
            n +
            " negated" +
            (d ? "" : ", Physical / Pure Elemental Status Effects negated") +
            " · ";
        }
      }
      if (p.harm) ST.cur._apb = 1; // Harm bypasses Determined
      // Armor Piercing Blow: the clothing over the part takes its share first; Determined can't save them (ST.cur._apb)
      if (p.apb) {
        ST.cur._apb = 1;
        if (p.apbCloth > 0 && d > 0) {
          const cp = apbClothPart(part, p.apbPart),
            c = Math.min(p.apbCloth, d);
          if (cp) {
            msg +=
              clothAccept(
                Object.assign({}, p, {
                  cloth: { part: cp, whole: false, simple: !!ST.simpleCloth, dress: false, name: "clothing" },
                  dmg: c
                })
              ) + " · ";
            d -= c;
          }
        }
      }
      if (p.imbue && p.imbue.includes("Fulgur: Pure") && charged(ST) && A0 && regRule(A0, "staticCharge")) d *= 3;
      // Block to a Shield (the user's ruling, 2026-11-05): only Indomitable comes before it. The Shield takes the hit; every step below sees
      // only what reaches the limb (shieldTake: its quarter, or a quarter of that through Lower Arm Armor).
      const bIt = p.blockItem && ST.items.find(o => o.id === p.blockItem),
        bt = bIt && itemRec(BYKEY[bIt.key]).blockTake;
      const shielded = bt ? { q: 0 } : null;
      if (bt) {
        msg += "Block: " + bt(bIt, Object.assign({}, p, { dmg: d }), shielded) + " · ";
        d = shielded.q;
        if (shielded.limb) part = p._dsPart = shielded.limb;
        const full = p.dmg | 0;
        p.dmg = d;
        const dx = elemTakenApply(p, d);
        d = p.dmg | 0;
        p.dmg = dx == null ? full : fl(full * dx); // what the imbue's own landing effects read
      }
      if (regRule(ST, "adaptive") && ST.cur.adaptPart === part && d > 0) {
        d = 0;
        msg += "Adaptive Immunity: " + part + " is immune · ";
      }
      // armor Damage Negation and the Damage Negation stat (Natural Armor, Scaly Defense): Physical Attacks only; not Armor Piercing / Fulgur
      let armored = !!(shielded && shielded.armored);
      const sy = symTakes(ST, part, d); // Covered by an External Symbiont: only it is harmed
      if (sy) {
        d = 0;
        msg += sy;
      }
      const dPre = d; // the damage before armor: each other body part of a Dense hit meets its own armor (multiParts below)
      let comb = false;
      if (
        (p.type === "ATT" || p.type === "SPELL") &&
        !p.textSpell &&
        (!p.apb || mechComb(ST) || malphasOn(ST)) &&
        !p.noArmor &&
        !shielded &&
        d > 0
      ) {
        const cp = p.armorAt || armorTarget(ST, part, p.armorPart);
        HIT_FROM = p;
        let h;
        try {
          h = cp && armorHit(p, cp, d);
        } finally {
          HIT_FROM = null;
        }
        if (h) {
          armored = true;
          comb = !!h.comb;
          // Fulgur: Pure (armorFull): the Armor takes it and the body part the full damage too (user ruling 2026-11-27)
          msg +=
            h.txt +
            " · " +
            part +
            (malphasOn(ST)
              ? " takes nothing"
              : p.armorFull
                ? " takes the full damage as well (Fulgur)"
                : " takes ¼ through the armor") +
            " · ";
          if (!p.armorFull || malphasOn(ST)) d = h.body;
        }
      }
      if (!comb) {
        const n = natDN(p, d);
        d = n.d;
        msg += n.txt;
      }
      // nothing reached the limb past a Shield: no Damage Received to add
      const rd = (shielded || sy) && !d ? { d: 0, txt: "" } : recvFor(p, d);
      d = rd.d;
      const fh = fxOnHit(part, d, p);
      d = fh[0];
      rd.txt += fh[1];
      const half = auto("recvMods") && !p.ignoreDN && !p.apb && C.cyber.parts.has(part) && CY_HALVE.test(part);
      if (half) d = fl(d / 2);
      {
        const md = moreDamage(p, part, d);
        d = md.d;
        msg += md.txt;
      }
      // AOE and Omni Attacks against an Enemy Horde: Damage multiplied by its Unit Size (AOE ×1 … ×12, Omni ×2 … ×24)
      if (isHordeT(ST) && p.multi && d > 0) {
        const u = hordeU(ST),
          x = (p.omni ? 2 : 1) * (u.idx | 0);
        if (x > 1) {
          d *= x;
          msg += "(" + (p.omni ? "Omni" : "AOE") + " against a " + u.name + " Horde ×" + x + ") ";
        }
      }
      if (isHordeT(ST) && !p.multi && !p.multiParts) {
        const one = fl(C.maxOf(part) / Math.max(1, ST.enemy.members | 0));
        if (d > one) {
          msg += "(capped at one member\x27s " + part + " HP, " + one + ") ";
          d = one;
        }
      }
      const AC =
        A0 && A0 !== ST && isAlly(A0, ST) && regRule(A0, "aggressiveCare") && p.pct != null && p.pct > 0.2
          ? p.pct > 0.8
            ? 4
            : p.pct > 0.6
              ? 3
              : p.pct > 0.4
                ? 2
                : 1
          : 0;
      // Divine Healer: Aggressive Care rolling within the Bottom Percent will not Damage Allies
      if (
        !AC &&
        A0 &&
        A0 !== ST &&
        isAlly(A0, ST) &&
        regRule(A0, "aggressiveCare") &&
        regRule(A0, "aggressiveCareSafe") &&
        p.pct != null
      ) {
        msg += "Aggressive Care (Divine Healer): no damage to an ally · ";
        d = 0;
      }
      if (AC) {
        const hl = d * AC;
        if (cyPart(ST, part)) msg += part + " is cybernetic: Aggressive Care doesn't restore it";
        else {
          ST.hp[part] = Math.min(C.maxOf(part), C.hpOf(part) + fl(hl * blessedF(ST, "Loved Existence")));
          msg += part + " +" + hl + " HP (Aggressive Care: " + d + " × " + AC + ")";
        }
        d = 0;
      } else {
        ST.hp[part] = Math.max(0, C.hpOf(part) - d);
        if (d || (!p.trueDmg && !shielded))
          msg += part + " −" + d + " HP" + rd.txt + (half ? " (cybernetic: halved)" : "") + hpLeftTxt(ST, part);
        else if (shielded) msg = msg.replace(/ · $/, "");
      }
      p._dealt = d;
      if (d > 0) msg += integHit(ST, part, p, d) + heldHitDrop(ST, part, p.blockItem, armored);
      if (shielded && d > 0 && ST.hp[part] <= 0) {
        const dr = shieldDropAt0(ST, bIt);
        if (dr) msg += " · " + dr;
      }
      msg += heldTargetDrop(ST, part);
      if (d > 0 && regRule(ST, "adaptive")) ST.cur.adaptPart = part;
      // every other body part takes the same damage; one whose clothing sections are all Armored (Main Body: Chest and Stomach)
      // is protected like any Attack on Armor: the piece takes it, the body part a quarter (user ruling 2026-11-15)
      (p.multiParts || [])
        .filter(x => x !== part && C.parts.some(q => q.n === x))
        .forEach(x => {
          let dx = armored ? dPre : d;
          const cpx =
            (p.type === "ATT" || p.type === "SPELL") &&
            !p.textSpell &&
            (!p.apb || mechComb(ST) || malphasOn(ST)) &&
            !p.noArmor &&
            dPre > 0
              ? armorSpreadPick(ST, x, p)
              : null;
          if (cpx) {
            HIT_FROM = p;
            try {
              const h = armorHit(p, cpx, dPre);
              if (h) {
                msg +=
                  " · " +
                  h.txt +
                  " · " +
                  x +
                  (p.armorFull ? " takes the full damage as well (Fulgur)" : " takes ¼ through the armor");
                if (!p.armorFull || malphasOn(ST)) dx = h.body;
              }
            } finally {
              HIT_FROM = null;
            }
          }
          ST.hp[x] = Math.max(0, C.hpOf(x) - dx);
          msg += " · " + x + " −" + dx + " HP" + hpLeftTxt(ST, x) + integHit(ST, x, p, dx);
        });
      if (p.dense) msg += denseItems(p, d);
      if (p.trueDmg) {
        C = compute(ST);
        const tt = trueApply(p, part);
        msg += msg ? tt : tt.slice(3);
      }
      msg += bcDamaged(p, part, p._dealt | 0) + moreAfterHit(p);
      if (d > 0 && charged(ST) && A0 && regRule(A0, "staticBurst")) {
        const g = groupOf(ST);
        (g ? g.members.map(tabOf) : [])
          .filter(x => x && x !== ST && isAlly(x, ST))
          .forEach(
            x => addEffect(x, { name: "Static Burst", src: tabName(A0), mods: { ALL: -10 }, turns: 1 }) // −10 to All Rolls for 1 Turn
          );
        msg += " · Static Burst on " + tabName(ST) + "'s group";
      }
      if (p.type === "ATT" && charged(ST)) msg += " · " + chargeDrop(TAB_ID(ST)) + " (Successful Attack)";
      if (d > 0 && regRule(ST, "masochist") && !(ST.ejac.refractory > 0))
        prompt_(
          "Masochist",
          "The hit lets you make a Lewd or Violate Roll for a Willing Ejaculation regardless of PP." +
            wpFreeGrant(ST, "Masochist"),
          [{ label: "OK", fn: "none" }]
        );
      if (ST.hp[part] <= 0) {
        const sb = sustainBreak(ST, part + " at 0 HP");
        if (sb) msg += " · " + sb;
      }
      const A = tabOf(p.fromId);
      if (A) msg += penInterruptCheck(ST, A, p, d);
      C = compute(ST);
      if (ST.id.type === "Enemy" && C.hpOf("Main Body") <= 0 && regRule(ST, "avatar"))
        msg += " · Avatar: not Defeated, its Traits are disabled";
      else if (ST.id.type === "Enemy" && C.hpOf("Main Body") <= 0 && releaseAll(ST))
        msg += " · defeated: lets go of everyone";
    } else if (p.type === "GRA" && p.place) {
      msg = placeLand(p);
    } else if (p.type === "GRA" && REG_N && regFirst("bindBlock", ST, p)) {
      msg = regFirst("bindBlock", ST, p);
    } else if (p.type === "GRA" && p.pe) {
      msg = peLand(p) + heldTargetDrop(ST, p.part);
    } else if (p.type === "GRA") {
      ST.bound[p.part] = true;
      ST.boundStr = ST.boundStr || {};
      ST.boundStr[p.part] = p.bstr;
      ST.boundBy = ST.boundBy || {};
      ST.boundBy[p.part] = { by: p.fromId, name: p.from };
      ST.boundBy[p.part].with = p.using || "";
      if (p.noEsc != null) ST.boundBy[p.part].noEsc = p.noEsc;
      if (p.beam) ST.boundBy[p.part].beam = 1; // a T.I.E.D.U.P beam (Disengage frees it)
      msg =
        p.part +
        " Bound (strength " +
        p.bstr +
        ")" +
        bcBound(p) +
        heldBoundDrop(ST, p.part) +
        heldTargetDrop(ST, p.part);
      // Binding Multiple Body Parts with one Grapple Roll (Extreme Stretchiness, Super Gelatinous: p.bindMore)
      (p.bindMore || []).forEach(n => {
        if (!C.parts.some(x => x.n === n)) return;
        ST.bound[n] = true;
        ST.boundStr[n] = p.bstr;
        ST.boundBy[n] = Object.assign({}, ST.boundBy[p.part]);
        msg += " · " + n + " Bound" + heldBoundDrop(ST, n);
      });
    } else if (p.type === "LEW" || p.type === "VIO") {
      const R = ST.roll;
      R.zone = p.zone;
      R.src = p.type === "LEW" ? "Lewd" : "Violate";
      const h = holeFor(p.zone);
      if (p.type === "VIO" && h && h in ST.pen && !p.noPen) {
        // Stage 6: Special only with a Violate Roll within the Top Twenty Percent (and if the Opponent desires it: penMax)
        // Arms are limited to Stage 3 Penetration (Base Mechanics, Stages of Penetration)
        const lim0 = Math.min(
            ST.penMax ?? 6,
            penSizeMax(ST, p.fromId), // a Super Giant's Orifices: Stage 2
            /^Item:/.test(p.using || "") ? 5 : 9,
            /^(Left |Right )?Arm( \d+)?$/.test(p.using || "") && !regRule(tabOf(p.fromId) || ST, "fistDeep") ? 3 : 9 // Fist Deep: All Five
          ),
          lim = lim0 > 5 && !p.top && !tcSSDDeep(ST) ? 5 : lim0, // a Stretchable Onahole: Stage 6 for All Holes
          was = ST.pen[h] | 0,
          noStr = was > 0 && was < 5 && !p.oneStage && !(p.done || []).includes("STR");
        // Mouth Onahole, Lubricated (twoStage): a Successful Violate Roll advances Two Stages
        // Dildos / Onaholes of a Custom Physical (cxStageX): the advancement is Doubled
        ST.pen[h] = Math.min(lim, was + (noStr || p.twoStage ? 2 : 1) * (p.cxStageX || 1));
        // Combined Violate: +1 Stage per Additional Action (to the hole's limit); once at Stage 5+, +4 to their Sensitivity Roll instead
        let cmbTxt = "";
        if (p.acts > 1) {
          const s0 = ST.pen[h];
          let sb = 0;
          for (let i = 1; i < p.acts; i++) {
            if (ST.pen[h] >= 5) sb += 4;
            else if (ST.pen[h] < lim) ST.pen[h]++;
          }
          if (sb) p.sensBonus = (p.sensBonus | 0) + sb;
          const g = ST.pen[h] - s0,
            L = [
              g ? "+" + g + " Stage" + (g > 1 ? "s" : "") : "",
              sb ? "+" + sb + " to the Sensitivity Roll" : ""
            ].filter(Boolean);
          cmbTxt = "Combined ×" + p.acts + ": " + (L.length ? L.join(", ") : "at the hole's limit") + " · ";
        }
        ST.penBy = ST.penBy || {};
        ST.penBy[h] = { by: p.fromId, name: p.from, with: p.using || "Cock" };
        msg =
          h +
          " penetration Stage " +
          ST.pen[h] +
          (noStr && ST.pen[h] > was + 1
            ? " (no Struggle Roll: two Stages)"
            : p.twoStage && ST.pen[h] > was + 1
              ? " (Lubricated: two Stages)"
              : "") +
          (was >= lim ? " (held at the character's limit)" : "") +
          " · " +
          cmbTxt;
        {
          const AF = tabOf(p.fromId);
          if (
            AF &&
            /Arm/.test(p.using || "") &&
            (h === "Pussy" || h === "Ass") &&
            ST.pen[h] >= 5 &&
            regRule(AF, "fistDeep") &&
            !(ENC.fistDeep || []).some(f => f.t === TAB_ID(ST) && f.hole === h)
          ) {
            (ENC.fistDeep = ENC.fistDeep || []).push({ t: TAB_ID(ST), hole: h, side: sideOf(AF), by: p.fromId });
            msg += "Fist Deep: +30 Violate (Cock / Tentacle) on this " + h + " for " + tabName(AF) + "'s team · ";
          }
        }
      }
      // Combined Lewd: +10 PP to them per Additional Action
      if (p.type === "LEW" && p.acts > 1 && auto("sensPP")) {
        const v = 10 * (p.acts - 1),
          b = ST.cur.pp;
        ST.cur.pp = Math.min(C.ppMax, b + v);
        msg += "Combined ×" + p.acts + ": +" + v + " PP (" + b + "→" + ST.cur.pp + ") · ";
      }
      C = compute(ST);
      msg += bcLewd(p);
      const A1 = tabOf(p.fromId);
      if (A1 && p.type === "VIO" && regRule(A1, "gSpot") && (ST.pen.Pussy | 0) >= 4 && holeFor(p.zone) === "Pussy")
        ST.cur.sensMul = 4;
      // Lewd Healing: "An Ally makes the Character Roll for Sensitivity" / "Character makes an Ally Roll for Sensitivity"
      if (A1 && A1 !== ST && isAlly(A1, ST) && (regRule(A1, "lewdHealing") || regRule(ST, "lewdHealing")))
        ST.cur.lewdHeal = 1;
      if (p.zone === "O" && (!p.sr || cxpIs(p.cdef)) && !p.noSens && !oralSensOk(ST, tabOf(p.fromId))) {
        p.noSens = 1;
        p.oralNo = 1;
      } // Oral: no Pleasure or Sensitivity Roll (Base Mechanics)
      if (p.gentle) {
        // Gentle Lover: the Max PP that could be earned with their Current Sensitivity Roll Dice Size (its top result's band)
        const z = PLEASURE[p.zone] ? p.zone : "P",
          n = PLEASURE[z][band(C.dice.SEN | 0)];
        if (auto("sensPP")) ST.cur.pp = Math.min(C.ppMax, ST.cur.pp + n);
        msg += "Gentle Lover: +" + n + " PP without a Sensitivity Roll";
      } else if (p.noSens) msg += p.oralNo ? "Oral: no Pleasure or Sensitivity Roll" : "Sensitivity Roll held back";
      else if (auto("sensAuto")) msg += sensLand(p);
      else {
        sensQueue(ST, p);
        msg += "Sensitivity Roll to make (React)";
      }
      openSec(ST, "s2");
    } else if (p.type === "CUR") {
      msg = curseLanded(p);
      openSec(ST, "s8");
    }
    if (p.type === "VIO" && p.pe) msg += " · " + peLand(p);
    if (p.type === "VIO" && p.peIn && !p.noPen) {
      const r = (ST.peApplied || []).find(q => q.id === p.peIn),
        h = holeFor(p.zone);
      if (r && h && h in ST.pen) {
        const mx = Math.max(p.cxVib | 0, peMeta(BYKEY[r.key]).maxStage || 5); // "Max Penetration: Stage 5" on every held piece
        r.stage = Math.min(mx, Math.max((r.stage | 0) + (p.cxStageX || 1), ST.pen[h] | 0));
        ST.pen[h] = r.stage;
        msg +=
          " · " +
          BYKEY[r.key].n +
          " pushed to Stage " +
          r.stage +
          (r.stage >= mx ? " (its Max Penetration Stage)" : "");
      }
    }
    if (p.type === "VIO" && (p.pe || p.peIn)) {
      const t = peUsed(ST, p);
      if (t) msg += " · " + t;
    }
    if (S && S.land) {
      const t = S.land(p);
      if (t) msg += " · " + t;
    }
    if ((p.type === "LEW" || p.type === "VIO") && !p._sensQ && ST.roll.lastS && ST.roll.lastS.total >= 56)
      msg += levelDrainTxt(p);
    if ((p.type === "LEW" || p.type === "VIO") && !wasDef) {
      C = compute(ST);
      if (defeatedNow(ST)) msg += corrEvent(tabOf(p.fromId), 4, "defeated " + tabName(ST) + " via rape", "corrDefeat");
    } // Corruption in play
    msg += dark + onLanded(p, p._dealt | 0);
    {
      const A3 = tabOf(p.fromId);
      if (
        A3 &&
        A3 !== ST &&
        ["ATT", "CUR", "VIO"].includes(p.type) &&
        regRule(A3, "sadist") &&
        !(A3.ejac.refractory > 0)
      )
        A3.prompts.push({
          id: uid(),
          title: "Sadist",
          text:
            "Your " +
            p.label +
            " landed: you may make one extra Lewd or Violate Roll for a Willing Ejaculation regardless of PP.",
          btns: [{ label: "OK", fn: "none" }]
        });
    }
    if (p.imbue)
      p.imbue.forEach(n => {
        const I = IMBUE[n];
        if (I && I.land) {
          const pot = p.dmgPot,
            half = gemCorrHalf(ST, n);
          if (half) p.dmgPot = fl((p.dmgPot | 0) / 2); // Unrefined Gemstone charged with this Elemental (Round Down)
          const t = I.land(p, p.dmg | 0);
          if (half) p.dmgPot = pot;
          if (t) msg += " · " + t + (half ? " (Unrefined Gemstone: damage potential halved)" : "");
        }
      });
    {
      const had = new Set(ST.status.map(s => s.name));
      if (p.imbue && auto("elemStatus")) msg += elemStatus(p);
      if ((p.pstat || brittlePick(ST, p)) && auto("elemStatus")) msg += physStatusLand(p);
      // the attacker's inflicted calls: Status Effects this roll added (Bulldozed)
      const nu = ST.status.map(s => s.name).filter(n => !had.has(n)),
        A4 = tabOf(p.fromId);
      if (nu.length && A4 && A4 !== ST && REG_N) msg += regText(regFire("inflicted", A4, ST, nu, p));
    }
    delete ST.cur._apb;
    msg += dsText(p);
    log("Accepted " + p.from + "'s " + p.label + " (" + p.total + ")", msg);
    tellAttacker(p, "Accepted: " + msg);
    // a Corrupted Elemental cast Dense or as Breath: the same roll lands on each other Exposed part
    if ((p.zonesMore || []).length) {
      const L = p.zonesMore.map(z =>
        Object.assign({}, p, { id: uid(), zone: z, zonesMore: null, _sensQ: 0, label: p.label.split(" at every")[0] })
      );
      L.forEach(q => {
        q.imbue = (p.imbue || []).slice();
        delete q._sensQ;
        (ST.incoming = ST.incoming || []).unshift(q);
        ENC_ACT.incLand({ dataset: { id: q.id } });
      });
      return;
    }
    commit();
  },
  incNegate(el) {
    const p = takeIncoming(el.dataset.id);
    if (!p) return;
    log("Negated " + p.from + "'s " + p.label + " (" + p.total + ")", "");
    tellAttacker(p, "Negated");
    commit();
  },
  // no roll at the current reaction step: it counts as done, and the next one is on offer
  incParts(el) {
    const p = (ST.incoming || []).find(x => x.id === el.dataset.id);
    if (!canSplit(p)) return;
    splitParts(ST, p);
    commit();
  },
  incSkip(el) {
    const p = (ST.incoming || []).find(x => x.id === el.dataset.id);
    if (!p) return;
    const keys = String(el.dataset.k || "")
      .split(" ")
      .filter(Boolean);
    if (!keys.length) return;
    p.done = [...new Set((p.done || []).concat(keys))];
    p.skipped = [...new Set((p.skipped || []).concat(keys))];
    log("Reaction skipped", keys.map(k => RNAME[k]).join(" or ") + " against " + p.from + "'s " + p.label);
    commit();
  },
  incDefend(el) {
    const L = ST.incoming || [];
    const p = L.find(x => x.id === el.dataset.id);
    if (!p) return;
    const k = el.dataset.k;
    const R = ST.roll;
    // a Broken Leg: Evading costs 1 AP
    if (k === "EVA" && ST.status.some(s => s.name === "Broken" && /Leg/.test(s.part || "")) && auto("abilityCost")) {
      if ((ST.cur.ap | 0) < 1) {
        note("A Broken Leg: Evading costs 1 AP.");
        return;
      }
      ST.cur.ap--;
      log("Broken Leg", "Evading costs 1 AP");
    }
    // a Reactionary Roll that costs 1 AP (Objectification Stages 4 and 5: effect flag rxAP)
    {
      const rx = fxList(ST).find(e => e.flags && (e.flags.rxAP || []).includes(k));
      if (rx && auto("abilityCost")) {
        if ((ST.cur.ap | 0) < 1) {
          note(rx.name + ": " + RNAME[k] + " costs 1 AP.");
          return;
        }
        ST.cur.ap--;
        log(rx.name, RNAME[k] + " costs 1 AP");
      }
    }
    const dd = k === "EVA" && hdbOn(ST) && ST.cur.inBattle ? null : p.defDice; // Higher Dimensional Body: no Dice Size Reduction
    if (dd && dd[k] === 0) {
      log("✕ " + RNAME[k] + " disabled", "its dice size went below d10 against " + p.from);
      commit();
      return;
    } // Inferiority
    // Indomitable: Resistance stands in for Evasion / Escape / Struggle (not when those are disabled); Attacks are met with its reaction instead
    // a Resistance Roll that costs AP (Spiral Pupils on Hypnotic Suggestion: p.resAP)
    if (k === "RES" && p.resAP && auto("abilityCost")) {
      if ((ST.cur.ap | 0) < p.resAP) {
        note("Resisting this costs " + p.resAP + " AP.");
        return;
      }
      ST.cur.ap -= p.resAP;
      log("Resistance costs AP", p.resAP + " AP (Spiral Pupils)");
    }
    const indo = ["EVA", "ESC", "STR"].includes(k) && regRule(ST, "indomitable");
    if (indo && C.dice.disabled.has(k)) {
      log("✕ " + RNAME[k] + " disabled", "Indomitable: Resistance can't stand in for it");
      commit();
      return;
    }
    if (indo && k === "EVA" && ["ATT", "SPELL"].includes(p.type)) {
      note("Indomitable doesn't dodge: use its reaction (Resistance negates the damage).");
      return;
    }
    const keep = { type: R.type, part: R.part, vs: R.vs, override: R.override, ovr: R.ovr, sit: R.sit };
    // an item aimed at with its own Evasion modifier (Cape: −20)
    if (k === "EVA" && p.item) {
      const it = (ST.items || []).find(x => x.id === p.item.id),
        ie = it && BYKEY[it.key] && ((REGS[BYKEY[it.key].n] || {}).item || {}).aimEva;
      if (ie) R.sit = (+R.sit || 0) + ie;
    }
    R.type = indo ? "RES" : k;
    R.vs = "";
    if (C.parts.some(x => x.n === p.part) && k === "ESC") R.part = p.part;
    if (dd && dd[k]) {
      R.override = true;
      R.ovr = dd[k];
    }
    const prev = R.lastC;
    R.noBonus = k === "EVA" && !!p.noEvaBonus;
    R.vsKind = defKinds(p);
    R._rx = 1; // a reaction: not counted towards the Offensive Roll Limit
    const scan = !!fxFlag(ST, "scanned");
    if (scan) {
      R._scanFrom = p.fromId; // the Visor's Scanner (engine.js)
      C = compute(ST);
    }
    try {
      doCombatRoll();
    } finally {
      delete R._rx;
      if (scan) {
        delete R._scanFrom;
        C = compute(ST);
      }
    }
    delete R.noBonus;
    delete R.vsKind;
    Object.assign(R, keep);
    if (R.lastC === prev) {
      commit();
      return;
    }
    const t = blobMagic(ST, p, k, evaHalfOf(p, k, R.lastC.total));
    // p.orGreater: a flat number ("70 or Greater"), not a contest, so an Enemy meets it with that number too
    let win = p.under ? t < p.total : ST.id.type === "Enemy" && !p.orGreater ? t > p.total : t >= p.total;
    win = regReduce("defendResult", ST, win, p, k, R.lastC);
    if (k === "EVA" && !win) p.evaBot = !!R.lastC.bot; // a failed Evasion in the bottom 20% (Roller Skates)
    if (k === "BAR") {
      LAST_BAR_COST = LAST_BAR_COST | 0;
      const br = regReduce("barrierResult", ST, { win, txt: "" }, p, t);
      win = br.win;
      if (br.txt) log("Mana Barrier", br.txt.replace(/^ · /, ""));
      if (!win) p.barFail = 1;
    } // a lost Barrier: what follows is doubled (incAccept)
    {
      const A0 = tabOf(p.fromId),
        rv = [ST, A0].filter(x => x && fxFlag(x, "reverse"));
      if (rv.length % 2) {
        win = !win;
        log(fxFlag(rv[0], "reverse").name, rv.map(tabName).join(", ") + ": the contest's result is reversed");
      }
    } // a reverse effect on either side flips the contest
    if (
      k === "EVA" &&
      !win &&
      regRule(ST, "swagger") &&
      (R.lastC.top || (dwFor(ST, "swagger") && R.lastC.raw > fl(computeFor(ST).dice.EVA * 0.6)))
    ) {
      win = true;
      log("Swagger", "Top 20% Evasion: automatic success");
    }
    // Squeezing Hug: the bottom 20% of the Evasion Roll; the bottom 40% with Dedicated Warrior (Soul, ~Restrain~)
    if (
      k === "EVA" &&
      p.type === "GRA" &&
      /Arm|Leg/.test(p.part) &&
      (R.lastC.bot || (dwFor(ST, "squeezingHug") && R.lastC.raw <= fl(computeFor(ST).dice.EVA * 0.4))) &&
      regRule(ST, "squeezingHug")
    ) {
      const A = tabOf(p.fromId);
      if (A && !giantOver(ST, A)) {
        // a Snake Body (Serpentine Creature) binds All Limbs with one Grapple (Squeezing Hug)
        const lim = regRule(ST, "hugAllLimbs") ? LIMB_RE : /Arm/.test(p.part) ? /Arm/ : /Leg/;
        computeFor(A)
          .parts.filter(x => lim.test(x.n))
          .forEach(x => {
            A.bound[x.n] = true;
            (A.boundBy = A.boundBy || {})[x.n] = { by: TAB_ID(ST), name: tabName(ST) };
            (A.boundStr = A.boundStr || {})[x.n] = 50;
          });
        log(
          "Squeezing Hug",
          tabName(A) +
            "'s " +
            (lim.test("Arm") && lim.test("Leg") ? "Arms and Legs" : /Arm/.test(p.part) ? "Arms" : "Legs") +
            " are Bound"
        );
      }
    }
    {
      const need = p.resNeed || (p.clingy === 2 ? 3 : 2);
      if (win && k === "RES" && (p.clingy || p.resNeed) && (p.res1 | 0) < need - 1) {
        p.res1 = (p.res1 | 0) + 1;
        p.tried.push("Resistance " + t + " (" + p.res1 + " of " + need + ")");
        log(
          p.resWhy || "Clingy Miasma",
          need - p.res1 + " more successful Resistance Roll" + (need - p.res1 > 1 ? "s are" : " is") + " needed"
        );
        commit();
        return;
      }
    }
    // Delaying Penetration: a successful Struggle or Barrier against a Violate on a hole already Penetrated keeps the Stage where
    // it is, but the Sensitivity Roll is still made (only a successful Attack spares it); the Violate is accepted with no advance
    {
      const hh = p.type === "VIO" && holeFor(p.zone);
      if (
        win &&
        hh &&
        !p.feed &&
        hh in ST.pen &&
        ((ST.pen[hh] | 0) > 0 || (p.intVio && k === "STR")) &&
        (k === "STR" || k === "BAR")
      ) {
        p.noPen = 1;
        delete p.barFail;
        log(
          "Delayed " + p.from + "'s " + p.label,
          RNAME[k] +
            " " +
            t +
            " vs " +
            p.total +
            ": the " +
            hh +
            " Penetration doesn't advance; the Sensitivity Roll is still made"
        );
        tellAttacker(
          p,
          "Contested with " + RNAME[k] + " " + t + ": Penetration delayed (the Sensitivity Roll is still made)"
        );
        ENC_ACT.incAccept({ dataset: { id: p.id } });
        return;
      }
    }
    if (win) {
      takeIncoming(p.id);
      log(
        "Defended against " + p.from + "'s " + p.label,
        RNAME[k] +
          " " +
          t +
          " vs " +
          p.total +
          ": negated" +
          bcDefended(p, k) +
          moreDefended(p, k) +
          spRegain(ST, k === "EVA" ? "dodged" : k === "RES" && R.lastC.top ? "top-20 % Resistance Roll" : "") +
          (k === "RES" && R.lastC.top ? coolTop(ST) : "")
      );
      tellAttacker(p, "Contested with " + RNAME[k] + " " + t + ": negated");
      if (k === "EVA") offerCounter(p);
    } else {
      p.tried.push(RNAME[k] + " " + t);
      (p.done = p.done || []).push(k);
      p.defPct = R.lastC.raw / (C.dice[k] || 100); // the last failed one's place on its dice (Custom Spells: Bottom 20% per pick)
      p.defBot = !!R.lastC.bot; // the last failed Reactionary Roll was in the bottom 20% of its dice (Special Status Effects)
      log(
        "Failed to contest " + p.from + "'s " + p.label,
        RNAME[k] + " " + t + " vs " + p.total + regText(regFire("defendLost", ST, p, k, R.lastC))
      );
    }
    commit();
  }
};
