// ======================= BLESSING & CURSE ENGINE =======================
// Chaste Blessings and Lewd Curses become active on their trigger. What each one does is in its registry record
// (reg/blessing.js, reg/curse.js, and reg/bctrait.js for the Blessing / Curse Traits); this file holds the shared rules and
// the hook points the roll, damage, Semen, rest and turn code call. A Curse is resisted with a Resistance Roll against its
// Strength (location modifier applies); a failure applies its effect. Every Curse also has a Forced Activation. Per-record
// state lives in o.s.
const bcRec = (st, n) => (st.bc || []).find(o => BYKEY[o.key] && BYKEY[o.key].n === n && !o.dis);
// Ascension at 600+ PP: Earth-bound, every other Blessing is inactive (not with Silver Heart / Tarnished Heart)
const earthBound = st =>
  st.cur.pp >= 600 &&
  st.bc.some(x => BYKEY[x.key] && BYKEY[x.key].n === "Ascension" && !x.dis) &&
  !regRule(st, "keepBlessings");
function bOn(st, n) {
  const o = st && bcRec(st, n);
  return o && BYKEY[o.key].b === "Blessing" && bLive(st, o) && (n === "Ascension" || !earthBound(st)) ? o : null;
}
function cOn(st, n) {
  const o = st && bcRec(st, n);
  return o && BYKEY[o.key].b === "Curse" && (o.str | 0) > 0 && !belialOn(st) ? o : null; // Belial: Immune to Curse Effects
}
const bcS = o => o.s || (o.s = {});
const bcLocMod = o => (BC_LOCS.find(x => x[0] === o.loc) || [0, 0])[1];
const bcLog = (st, title, body) => st.log.unshift({ title, body, turn: st.cur.turn, t: Date.now() });
const bStr = o => (o.temp ?? o.str) | 0;
// Blessed Affinity (Ascension, 0–599 PP): their Chaste Blessings' Strength by their Corruption Stage, from their last compute
const BLESS_AFF = { Blessed: 40, Blemished: 20, Sinful: 0, Perverse: -20, Damned: -40 };
// Blessed Affinity is in effect: Ascension (not Disabled, Strength above 0) at 599 PP or less
function blessAffOn(st) {
  if (!st || !st.cur || !st.bc || st.cur.pp > 599) return false;
  return st.bc.some(x => BYKEY[x.key] && BYKEY[x.key].n === "Ascension" && !x.dis && ((x.temp ?? x.str) | 0) > 0);
}
function blessAff(st) {
  return blessAffOn(st) ? BLESS_AFF[STAGE_OF.get(st)] || 0 : 0;
}
// a Blessing's Strength as its effects read it: its current Strength with Blessed Affinity as a modifier (not below 0);
// Curses and Ascension itself as they are (user ruling 2026-12-15)
function bEff(st, o) {
  const v = o ? (o.temp ?? o.str) | 0 : 0,
    e = o && BYKEY[o.key];
  if (!e || e.b !== "Blessing" || e.n === "Ascension") return v;
  return Math.max(0, v + blessAff(st));
}
// whether a Blessing or Curse works: Strength above 0; a Blessing at 0 is only Disabled while Blessed Affinity isn't in effect
// (user ruling 2026-12-15)
function bLive(st, o) {
  const e = o && BYKEY[o.key];
  if (e && e.b === "Curse" && belialOn(st)) return false; // Belial
  if (e && e.b === "Blessing" && e.n !== "Ascension" && blessAffOn(st)) return true;
  return ((o.temp ?? o.str) | 0) > 0;
}
const inBattleOf = st => !!st.cur.inBattle;
const bcFx = (st, n, o) => addEffect(st, Object.assign({ name: n, src: n }, o));
const isOrgasm = (total, chart) => total >= 56 || (chart === "Cock" && total >= 51);

// ---- Resistance Roll against a Curse (a record's resistCurse can answer instead: Perfect Miasma Control)
function resTotal(st, mod) {
  const sC = computeFor(st);
  const z = sC.g("RES", "CUR");
  const r = rnd(sC.dice.RES || 100);
  return clamp(fl(r * sC.rolls.RES.factor) + sC.rolls.RES.add + z.add + (mod | 0), 1, sC.dice.cap || 100);
}
const CURSE_ONE = new Map(); // cur.curseOne: this action's one Resistance Roll, by character (cleared on every commit)
function curseResist(st, o, mod) {
  // Obedience Reward: "being Good and not making Any Resistance Rolls against" Reprogram, Command or Task (o.obey, on their row)
  if (obeys(st, o)) {
    obedient(st);
    return { ok: false, total: 0, txt: "obeyed without a Resistance Roll" };
  }
  const v = regFirst("resistCurse", st, o);
  if (v) return v;
  // Possessive: a Near Ally with it rolls first; failing, they still roll their own
  const pg = typeof possessRes === "function" ? possessRes(st, o.str | 0) : null;
  if (pg && pg.ok) return { ok: true, total: pg.total, txt: pg.txt };
  {
    const sf = sealFail(st, "RES"); // Raum
    if (sf) return { ok: false, total: 0, txt: sf };
  }
  const sC = computeFor(st);
  const z = sC.g("RES", "CUR");
  // "either make a Single Resistance Roll to collectively challenge Every Activated Curse" (cur.curseOne) or one for each
  const one = st.cur.curseOne && CURSE_ONE.get(st);
  const r = one || eliBest(st, rnd(sC.dice.RES || 100), sC.dice.RES || 100);
  if (st.cur.curseOne) CURSE_ONE.set(st, r);
  const tot =
    (!one && oriasTake(st, "RES")) || // Orias: the chosen Strength
    clamp(fl(r * sC.rolls.RES.factor) + sC.rolls.RES.add + z.add + bcLocMod(o) + (mod | 0), 1, sC.dice.cap || 100);
  const ok = tot >= o.str;
  if (ok) epiphany(st);
  return {
    ok,
    total: tot,
    txt:
      (pg ? pg.txt + " · " : "") +
      "Resistance " +
      tot +
      " vs " +
      o.str +
      (mod ? " (" + sgn(mod) + ")" : "") +
      (one ? " (the same Roll)" : "") +
      (ok ? ": resisted" : ": failed")
  };
}
// trigger a Curse (mode "on" or "forced"); returns a log line
function curseAct(st, n, ctx, mode) {
  const o = cOn(st, n),
    D = CURSE[n];
  if (!o || !D) return "";
  {
    // Sanctified: Sealed Miasma: a Curse on the body part the item is equipped to can't activate
    const sm = sealedMiasma(st, o);
    if (sm) {
      bcLog(st, "Curse: " + n, n + ": sealed (" + sm + ")");
      return n + ": sealed (" + sm + ")";
    }
  }
  ctx = ctx || {};
  mode = mode || "on";
  {
    // a record can ignore a Curse set off by someone (curseIgnore: Fatal Obsession)
    const by0 = ctx.by ? tabOf(ctx.by) : HIT_FROM ? tabOf(HIT_FROM.fromId) : null;
    const ig = by0 && regFirst("curseIgnore", st, n, by0);
    if (ig) {
      bcLog(st, "Curse: " + n, ig);
      return ig;
    }
    // Possessive: a claimed Near Ally can't be affected by an Opponent's Command or Task
    const pc = by0 && !isAlly(by0, st) && typeof possessImmune === "function" ? possessImmune(st, n) : "";
    if (pc) {
      bcLog(st, "Curse: " + n, n + ": no effect (" + pc + ")");
      return n + ": no effect (" + pc + ")";
    }
  }
  // Gags: no Command or Task from a gagged Character (but in a Magical Bond, where the words go mind to mind)
  if (mode === "on" && ctx.by && D.spoken) {
    const by1 = tabOf(ctx.by),
      gg = by1 && by1 !== st && !telepathic(by1) && gagged(by1),
      sm = by1 && by1 !== st && sealMute(by1, n); // Agares
    if (sm) {
      bcLog(st, "Curse: " + n, sm);
      return sm;
    }
    if (gg) {
      const t = n + ": " + tabName(by1) + " is gagged (" + gg + ")";
      bcLog(st, "Curse: " + n, t);
      return t;
    }
  }
  if (mode === "on" && D.can && !D.can(st, o, ctx)) return "";
  {
    const en = cyGuard(st, "Encryption", "the Curse Activation");
    if (en) {
      bcLog(st, "Curse: " + n, n + ": " + en);
      return n + ": " + en;
    }
  }
  const cf = ctx.by ? caimFail(st, n, tabOf(ctx.by)) : ""; // Caim: Automatically Fails
  const r = cf
    ? { ok: false, txt: cf }
    : D.noRoll && mode === "on"
      ? { ok: false, txt: "cannot be resisted" }
      : ctx.rolled != null // the Resistance Roll was already made (Pestilence)
        ? { ok: false, txt: "Resistance " + ctx.rolled + " vs " + (o.str | 0) + ": failed" }
        : curseResist(st, o, (D.mod ? D.mod(st, o, ctx) : 0) + (ctx.mod | 0));
  let t;
  if (r.ok) t = (D.resisted ? D.resisted(st, o, ctx) || "" : "") + slavePunish(st, n).replace(/^ · /, "");
  else {
    if (!cf && !D.noRoll) raumHit(st, ctx.by ? tabOf(ctx.by) : HIT_FROM ? tabOf(HIT_FROM.fromId) : null);
    t = ((mode === "forced" ? D.forced || D.on : D.on) || (() => ""))(st, o, ctx) || "";
    // whoever set it off (ctx.by, or the hit being accepted): their curseOn calls (Sin Embodiment: Envy)
    const by = ctx.by ? tabOf(ctx.by) : HIT_FROM ? tabOf(HIT_FROM.fromId) : null;
    if (by && by !== st && REG_N) regFire("curseOn", by, st, n);
  }
  bcS(o).seen = 1; // it was triggered: Opponents know of it now
  const line = n + (mode === "forced" ? " (Forced Activation)" : "") + ": " + r.txt + (t ? " · " + t : "");
  bcLog(st, "Curse: " + n, line);
  return line;
}
const curseForced = (st, n, ctx) => curseAct(st, n, ctx, "forced");
// helpers used by several entries
function sensAs(st, zone, extra, label, times) {
  const anima = ST.cur.sensAnima; // every one of these rolls comes from an Anima Imbued action
  delete ST.cur.sensAnima;
  // Do not prompt for a Breast or Nipple roll when the target has No Breasts. GK
  if (!zoneAvailable(st, zone)) return label + ": no Breasts";
  if (st !== ST) {
    st.prompts.push({
      id: uid(),
      title: label,
      text:
        "Make " +
        (times > 1 ? times + " " : "a ") +
        (ZONENAME[zone] || zone) +
        " Sensitivity Roll" +
        (times > 1 ? "s" : "") +
        (extra ? " (" + sgn(extra) + ")" : "") +
        ".",
      btns: [{ label: "OK", fn: "none" }]
    });
    return label + ": " + (ZONENAME[zone] || zone) + " Sensitivity Roll prompted";
  }
  const R = ST.roll,
    keep = { zone: R.zone, src: R.src, cloth: R.cloth };
  R.zone = zone;
  R.src = "Other / forced";
  R.cloth = zone === "NE" ? "0" : "auto";
  const out = [];
  for (let i = 0; i < (times || 1); i++) {
    if (anima) ST.cur.sensAnima = anima;
    doSensRoll(extra || 0, label);
    out.push(R.lastS ? R.lastS.total : "?");
  }
  Object.assign(R, keep);
  return (ZONENAME[zone] || zone) + " Sensitivity " + out.join(", ");
}
const genZone = st => (st.id.genitals === "Cock" ? "CK" : "P");
const isExposed = (st, part) => {
  const c = computeFor(st).cov.parts[part];
  return !c || !c.covered;
};
const lewdExposed = st => ["Chest", "Genitalia", "Ass"].some(p => isExposed(st, p));
const allLimbsBound = st => {
  const L = computeFor(st).parts.filter(p => /Arm|Leg/.test(p.n));
  return L.length && L.every(p => st.bound[p.n]);
};
const disFx = (st, n, keys, note) => addEffect(st, { name: n, src: n, turns: 1, dis: keys, note });
const statusOn = (st, n) => {
  if (typeof immuneTo === "function" && immuneTo(st, n)) return;
  if (!st.status.some(s => s.name === n))
    st.status.push({ name: n, turns: STATUS[n] && STATUS[n].turns != null ? STATUS[n].turns : null });
};
const tabByName = n => TABS.find(t => tabName(t) === n);
const fromLabel = label => {
  const m = /from (.+?)( \(|$)/.exec(label || "");
  return m ? tabByName(m[1]) : null;
};
const ppBand = pp => (pp >= 1000 ? 1000 : pp >= 600 ? 600 : pp >= 300 ? 300 : pp >= 100 ? 100 : pp >= 50 ? 50 : 0);
function unhide(st) {
  ["Invisibility", "Stealth", "Afterimage", "False Doll"].forEach(n => {
    const e = fxNamed(st, n);
    if (e) fxEnd(st, e, "revealed");
  });
}
// Curse rows disabled for some turns (All-Mother); they come back at the start of the turn it ends (bcTurnStart)
function bcDisableTraits(st, n, turns, why) {
  const L = st.bc.filter(o => BYKEY[o.key] && BYKEY[o.key].b === "Curse" && !o.dis);
  L.forEach(o => {
    o.dis = true;
    bcS(o).allMother = st.cur.turn + turns;
  });
  // "and Any Traits associated with them": the Curse Traits of those Curses
  const T = (st.traits || []).filter(x => {
    const e = BYKEY[x.key];
    return e && x.on !== false && e.b === "BCTrait" && L.some(o => BYKEY[o.key].trait === e.n);
  });
  T.forEach(x => {
    x.on = false;
    x.amOff = st.cur.turn + turns;
  });
  return L.length
    ? L.length +
        " Curses" +
        (T.length ? " and " + T.length + " Curse Traits" : "") +
        " disabled for " +
        turns +
        " turns (" +
        why +
        ")"
    : "";
}

// the Curse records' curse slots (reg/views.js fills it)
const CURSE = {};

// ======================= HOOK POINTS (called from the rest of the app) =======================
// Each fires its record slot (see reg/core.js). "@in": only the Blessing & Curse layer (order < 20) fires here; the core
// fires the outer layers where they ran.
// sendIncoming, per target t (ST = the sender), before immunities: effects that leave a defence open, then send / targeted
function bcSend(P, t) {
  if (P.type === "GRA" && fxFlag(t, "graOpen")) P.undodge = 1;
  if (P.type === "LEW" && (fxFlag(t, "lewdOpen") || (P.zone === "O" && fxFlag(t, "oralOpen")))) P.undodge = 1;
  if (P.type === "VIO" && fxFlag(t, "vioOpen")) P.undodge = 1;
  regSendFire(ST, t, P, undefined, "@in");
}
// accepting an Offensive hit (ST = the target): after the damage, then the defeat check
function bcDamaged(p, part, d) {
  return regText(regFire("hurt", ST, p, part, d, tabOf(p.fromId))) + bcDefeatCheck(ST);
}
// the Main Body at 0 HP (not while Steadfast holds): a record can keep them standing
function bcDefeatCheck(st) {
  const sC = computeFor(st),
    v = defeatVerdict(st, sC);
  if ((v ? v !== "yes" : sC.hpOf("Main Body") > 0) || regFirst("defeatGuard", st)) return "";
  return regFirst("defeat", st) || "";
}
// a Grapple accepted / a Lewd or Violate accepted (Semen Addiction and Aphrodisiac Fluid's oralSens turn it into an Oral roll)
function bcBound(p) {
  return regText(regFire("bound", ST, p));
}
function bcLewd(p) {
  let t = regText(regFire("lewdHit", ST, p, tabOf(p.fromId)));
  if (fxFlag(ST, "oralSens")) {
    p.zone = "O";
    ST.roll.zone = "O";
    t += " · Semen Addiction: Oral Sensitivity";
  }
  return t;
}
// a defence succeeded (k = the roll used)
function bcDefended(p, k) {
  return regText(regFire("defended@-20", ST, p, k, tabOf(p.fromId)));
}
// Sensitivity Roll start, caused by another character (return text to skip the roll)
function bcSensSkip(label) {
  {
    const ig = fxFlag(ST, "sensIgnoreAll"); // Leave Luck To The Heavens 52: Sensitivity Rolls Are Ignored For 1 Turn
    if (ig) return ig.name + ": Sensitivity Roll ignored";
  }
  const from = fromLabel(label);
  if (!from || from === ST) return "";
  return regFirst("sensSkip", ST, label, from) || "";
}
// after the total is known, before PP / Mana / damage; Animalistic's Non-Erotic ×2 effect (neX)
function bcSensMid(total, zone, chart, label) {
  const out = regFire("sensMid", ST, total, zone, chart, label, isOrgasm(total, chart)).filter(
    x => typeof x === "string"
  );
  if (zone === "NE" && fxFlag(ST, "neX")) ST.cur.sensMul = (ST.cur.sensMul ?? 1) * 2;
  if (fxFlag(ST, "sensX2"))
    ST.cur.sensMul = (ST.cur.sensMul ?? 1) * 2; /* every Sensitivity Roll doubled (a virus in a Metallic Frame) */
  const by = fromLabel(label);
  if (by && by !== ST && fxFlag(by, "sensDealtHalf")) {
    ST.cur.sensMul = (ST.cur.sensMul ?? 1) * 0.5; // a virus in a R.A.P.E: every Sensitivity Roll they cause is Halved
    out.push(tabName(by) + "'s Virus: halved");
  }
  return out.join(" · ");
}
// temporary penalties from a Sensitivity Roll (none when this Orgasm is ignored or Lajja nullifies them)
function bcPenalty(mods, total) {
  if (ST.cur.sensIgnore) return null;
  if (ST.cur.lajja) return null;
  const m = regReduce("sensPenalty", ST, mods, total);
  return m && ST.cur.barPenX ? Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v * 2])) : m;
} // barPenX: a shattered Mana Barrier against a Violate
// after a Sensitivity Roll
function bcSensPost(total, chart, label) {
  delete ST.cur.lajja;
  delete ST.cur.sensIgnore;
  return regJoin("", regFire("sensResult@-20", ST, total, chart, label));
}
// this character's own Forced Ejaculation: returns the Mana loss to apply
function bcEjacMana(st, mana) {
  return mana ? regReduce("ejacMana", st, mana) : mana;
}
// start of a battle: per-battle row state (the records' battleStart calls follow, reg/core.js)
function bcBattleStart(st) {
  delete st.cur.steadfast;
  st.bc.forEach(o => {
    const S = bcS(o);
    delete S.used;
    delete S.on;
    delete S.by;
    delete S.vs;
    delete S.need;
    delete S.out;
    delete S.turns;
    S.alone = 0;
  });
  return regFire("battleStart", st).filter(x => typeof x === "string");
}
function bcBattleEnd(st) {
  // the Turns All-Mother counts are a battle's: what it disabled comes back
  (st.traits || []).forEach(x => {
    if (x.amOff) {
      x.on = true;
      delete x.amOff;
    }
  });
  st.bc.forEach(o => {
    if (bcS(o).allMother) {
      o.dis = false;
      delete bcS(o).allMother;
    }
  });
  regFire("battleEnd@-20", st);
}
// start of a turn (End Turn): rows All-Mother disabled come back, then the records; Glow keeps them from hiding
function bcTurnStart(st, notes) {
  st.bc.forEach(o => {
    if (bcS(o).allMother && bcS(o).allMother <= st.cur.turn) {
      o.dis = false;
      delete bcS(o).allMother;
      notes.push(BYKEY[o.key].n + " re-enabled (All-Mother wore off)");
    }
  });
  (st.traits || []).forEach(x => {
    if (x.amOff && x.amOff <= st.cur.turn) {
      x.on = true;
      delete x.amOff;
    }
  });
  regFire("turnStart@in", st, notes);
  if (fxFlag(st, "glow")) unhide(st);
}
// PP changes (watched on every commit): the Curses that activate on PP do so in and out of battle; the others check fight
function bcWatch(st) {
  const p = st.cur.pp | 0,
    was = st.cur._pp;
  st.cur._pp = p;
  if (was === undefined) return;
  if (p > was) for (let i = fl(p / 100) - fl(was / 100); i > 0; i--) regFire("pp100", st);
  regFire("ppChange", st, was, p, !!st.cur.inBattle);
}
// Rests: a record can block the benefits (Task)
function bcRestBlocked(st) {
  return regFirst("restBlock", st) || "";
}
function bcRest(st, kind) {
  return regFire("rest", st, kind).filter(x => typeof x === "string");
}

// ---- Curse Rolls that land (ST = the target): place a Curse, or trigger the Forced Activation of the one already placed
function curseLanded(p) {
  // Relentless: "This Bonus, however, will not be taken into consideration when Determining the Strength of the Curse"
  const pStr = Math.max(0, (p.total | 0) - (p.relent | 0));
  const A = tabOf(p.fromId);
  const by = p.fromId;
  const mine = ST.bc.filter(o => o.by === by && BYKEY[o.key] && BYKEY[o.key].b === "Curse");
  const limit = (A ? regReduce("curseLimit", A, 1, ST) : 1) + (A && isHordeT(A) ? HORDE_CUR[hordeU(A).size] || 1 : 0); // an Enemy Horde: Additional Curses at Once
  if (mine.length >= limit) {
    const o = mine[rnd(mine.length) - 1];
    // Friend Shaped (curseStrX): an Activation by Malignus at half the Curse's Strength (its Resistance Roll gains the other half)
    const hx = typeof curseStrX === "function" ? curseStrX(ST, p) : 1;
    return (
      "Curse Roll: Forced Activation · " +
      curseForced(ST, BYKEY[o.key].n, { by, mod: hx < 1 ? (o.str | 0) - fl((o.str | 0) * hx) : 0 })
    );
  }
  // pick a Curse at random from the target's Favored list (all Curses when the list is empty)
  const all = E.filter(e => e.b === "Curse");
  const fav = (ST.favored || "")
    .split(/\n/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(n => all.find(e => e.n.toLowerCase() === n.toLowerCase()))
    .filter(Boolean);
  const list = fav.length ? fav : all;
  let e = list[rnd(list.length) - 1];
  {
    const have = x => ST.bc.some(o => o.key === x.key);
    const o0 = ST.bc.find(o => o.key === e.key);
    if (o0 && pStr <= o0.str) {
      const rest = list.filter(x => !have(x));
      if (rest.length) e = rest[rnd(rest.length) - 1];
    }
  }
  // Friend Shaped (curseStrX): a Curse Inflicted by Malignus at half Strength (Rounded Down)
  let str = fl(pStr * (typeof curseStrX === "function" ? curseStrX(ST, p) : 1));
  // "An Exposed Body Part to Target": where the roller placed it (roll.curLoc), or an Exposed place on the part aimed at
  const loc = p.curLoc || curseLocs(ST, p.part)[0] || partLoc(p.part);
  if (!locExposed(ST, loc)) return e.n + ": no effect, the " + loc + " isn't Exposed";
  const bn = blessingOf(e.n);
  let cp = bn ? ST.bc.find(o => BYKEY[o.key] && BYKEY[o.key].n === bn) : null;
  // Corrupt Transformation: a Curse applied upon a Body Part where a Chaste Blessing dwells can Transform that Blessing into its
  // Curse Counterpart (the Curse becomes that Counterpart)
  if (!cp) {
    const at = ST.bc.find(o => BYKEY[o.key] && BYKEY[o.key].b === "Blessing" && !o.fromItem && o.loc === loc);
    const ce = at && E.find(x => x.b === "Curse" && x.n === BYKEY[at.key].counter);
    if (ce) {
      cp = at;
      e = ce;
    }
  }
  // a Blessing in the way: −10 Strength (it can't drop below 0); it holds while its Strength is still greater than the
  // Curse's, otherwise it turns into the Curse at the Blessing's original Strength
  let cStr = 0;
  if (cp) {
    const drop = regReduce("blessingDrop", ST, 10, cp);
    cp.temp = Math.max(0, bStr(cp) - drop);
    if (bEff(ST, cp) > pStr)
      return (
        e.n +
        " (d" +
        list.length +
        ") hits " +
        BYKEY[cp.key].n +
        ": Blessing Strength −" +
        drop +
        " (" +
        cp.temp +
        " left, still above the Curse's " +
        pStr +
        ")"
      );
    cStr = cp.str | 0;
    ST.bc = ST.bc.filter(x => x !== cp);
  }
  if (cp) {
    str = cStr;
  }
  const old = ST.bc.find(o => o.key === e.key);
  if (old) {
    if (str > old.str) {
      old.str = str;
      return e.n + " (d" + list.length + "): Strength raised to " + str;
    }
    return e.n + " rolled again but weaker: no change";
  }
  ST.bc.push(
    Object.assign(
      { id: uid(), key: e.key, str, temp: str, loc, tier: 0, c: {}, k: {}, v: e.v ? e.v[1] : 0, by },
      cp ? { wasB: cp.key } : {}
    )
  );
  let t =
    (cp ? BYKEY[cp.key].n + " corrupted into " : "Cursed with ") +
    e.n +
    " (Strength " +
    str +
    ", " +
    loc +
    (fav.length ? ", d" + list.length + " from the Favored list" : ", from the full list") +
    ")";
  if (A) t += regText(regFire("cursePlaced", A, ST, e, str, loc, by));
  return t + corrCursed(ST, A);
}
const blessingOf = curse => {
  const b = E.find(e => e.b === "Blessing" && e.counter === curse);
  return b ? b.n : "";
};
// a Curse location Exposed on st (an Arm or Leg: on either side)
const LOC_CLOTH = { Breast: ["Chest"], Pussy: ["Genitalia"], Cock: ["Genitalia"], Balls: ["Genitalia"] };
const locExposed = (st, loc) =>
  (LOC_CLOTH[loc] || (/^(Upper|Lower) /.test(loc) ? ["L " + loc, "R " + loc] : [loc])).some(p => isExposed(st, p));
// the Exposed Curse locations on t, those on the Body Part aimed at (the usual one first)
const curseLocs = (t, part) => {
  const g = t.id.genitals,
    d = partLoc(part),
    on = /Head/.test(part || "")
      ? /^Head/
      : /Arm/.test(part || "")
        ? /Arm$/
        : /Leg/.test(part || "")
          ? /Leg$/
          : /^(Shoulders|Chest|Breast|Stomach|Pussy|Cock|Balls|Ass|Hips)$/;
  return BC_LOCS.map(x => x[0])
    .filter(
      n => (part == null || on.test(n)) && !(n === "Pussy" && g === "Cock") && !(/Cock|Balls/.test(n) && g === "Pussy")
    )
    .sort((a, b) => (b === d) - (a === d))
    .filter(n => locExposed(t, n));
};
// "Unless they placed the Curse themself, Opponents will not be aware of what Curses the Character has unless the appropriate place on
// the Character is Exposed, they accidently trigger one, or they possess Curse Sight": the Curses v knows t has
const cursesKnown = (v, t) =>
  t.bc.filter(
    o =>
      BYKEY[o.key] &&
      BYKEY[o.key].b === "Curse" &&
      (isAlly(v, t) ||
        o.by === TAB_ID(v) ||
        (o.s || {}).seen ||
        fxFlag(t, "glow") || // Glow: "Allows All Characters to see what Curses they have through their Clothes"
        regRule(v, "seesCursed") ||
        locExposed(t, o.loc || "Stomach"))
  );
const partLoc = part =>
  /Head/.test(part || "")
    ? "Head"
    : /Arm/.test(part || "")
      ? "Upper Arm"
      : /Leg/.test(part || "")
        ? "Upper Leg"
        : "Stomach";

// ---- prompt buttons (Exonerate and All-Mother offer bcRemove; a top-20% hit on an exposed part offers curseFollow)
Object.assign(EXTRA_PROMPT, {
  bcRemove(id) {
    const o = ST.bc.find(x => x.id === id);
    if (!o) return;
    if (BYKEY[o.key] && BYKEY[o.key].b === "Curse" && badgeOn(ST, "Forever Marked"))
      return log("Forever Marked (Challenge Badge)", BYKEY[o.key].n + " can't be Removed");
    ST.bc = ST.bc.filter(x => x !== o);
    log("Exonerate", BYKEY[o.key].n + " removed");
  },
  curseFollow() {
    ST.roll.type = "CUR";
    log("Curse Roll", "Top 20% on an exposed body part: roll the Curse Roll now (Actions and Reactions)");
  }
});

// ---- Blessing / Curse row controls (section 9) and their actions; a record adds its own (manualUI, rowUI, rowStatus,
// curseControls, actions)
const BC_MANUAL = {};
function bcRowHTML(i, o, e) {
  const S = o.s || {};
  const n = e.n;
  let h = "";
  const M = BC_MANUAL[n],
    R = REGS[n];
  const own = (slot, ...a) =>
    R && typeof R[slot] === "function" ? regSafe(R, slot, () => R[slot](ST, o, i, ...a)) || "" : "";
  const who = `<select class="s" id="bcWho-${i}" aria-label="Who sets it off" style="width:auto">${M && M[1] ? "" : '<option value="">by: no one named</option>'}${TABS.filter(
    t => t !== ST
  )
    .map(t => `<option value="${TAB_ID(t)}">${esc(tabName(t))}</option>`)
    .join("")}</select>`;
  if (e.b === "Curse" && CURSE[n]) {
    h += `<div class="flex" style="gap:4px;margin-top:4px">${TABS.length > 1 ? who : ""}${M ? `${M[2] ? `<input class="s" id="bcTxt-${i}" placeholder="what" style="width:110px">` : ""}<button class="sm" data-a="bcTrigger" data-i="${i}">${esc(M[0])}</button>` : ""}<button class="sm alt" data-a="bcForced" data-i="${i}">Forced Activation</button>${regFire(
      "curseControls",
      ST,
      i,
      o
    )
      .filter(v => typeof v === "string")
      .join("")}</div>`;
  }
  if (e.b === "Blessing" && M)
    h += `<div class="flex" style="gap:4px;margin-top:4px">${own("manualUI")}<button class="sm" data-a="bcTrigger" data-i="${i}">${esc(M[0])}</button></div>`;
  h += own("rowUI");
  if (
    e.b === "Curse" &&
    ST.bc.findIndex(x => BYKEY[x.key] && BYKEY[x.key].b === "Curse") === i &&
    ST.bc.filter(x => BYKEY[x.key] && BYKEY[x.key].b === "Curse").length > 1
  )
    h += `<div class="tiny">${chk("cur.curseOne", ST.cur.curseOne, "One Resistance Roll against every Curse activated at once")}</div>`;
  if (o.wasB)
    h += `<div class="tiny">${chk(`bc.${i}.toBless`, o.toBless, "Resisted at a Rest: back into " + BYKEY[o.wasB].n + " (" + o.str + " EP)")}</div>`;
  const st = [];
  {
    const x = own("rowStatus");
    if (x) st.push(x);
  }
  if (S.on) st.push("active");
  if (o.radiance) st.push("from Radiance (" + tabName(tabOf(o.radiance) || { id: { name: "?" } }) + ")");
  if (o.by && tabOf(o.by)) st.push("placed by " + tabName(tabOf(o.by)));
  if (st.length) h += `<div class="tiny muted" style="margin-top:3px">${esc(st.join(" · "))}</div>`;
  if (e.b === "Blessing")
    h += `<div class="tiny" style="margin-top:3px">Given by ${sel(
      `bc.${i}.by`,
      [
        ["", "another character (no EP for them)"],
        ["self", "themselves (adds its Strength to the EP needed)"]
      ],
      o.by || ""
    )}${(o.epX | 0) > 1 ? ` <span class="chip">EP ×${o.epX}: given by its Blessing Trait</span>` : ""}</div>`;
  return (
    h +
    regFire("bcRowUI", ST, i, o, e)
      .filter(v => typeof v === "string")
      .join("")
  );
}
// the EP a Blessing given to oneself adds to every future level (one received from another character adds none: that character pays;
// EP spent blessing others is tallied by hand in section 1, lvl.surcharge): its Strength (halved with rule blessEPHalf; o.epX 2 when a Blessing
// Trait gave it to a character without it: "Double the Increased EP Level Up Cost")
function blessEP(st) {
  return (st.bc || [])
    .filter(o => o.by === "self" && !o.epFree && BYKEY[o.key] && BYKEY[o.key].b === "Blessing")
    .reduce((a, o) => a + fl((o.str | 0) * (regRule(st, "blessEPHalf") ? 0.5 : 1)) * (o.epX || 1), 0);
}
// a Blessing Trait taken (or worn: Sanctified Article) without its Blessing gives that Blessing, self-given, its EP increase doubled
function blessFromTrait(st, tr) {
  const bc = E.find(e => e.b === "Blessing" && e.trait === tr.n);
  if (!bc || st.bc.some(o => o.key === bc.key)) return "";
  st.bc.push({
    id: uid(),
    key: bc.key,
    str: 50,
    temp: 50,
    loc: "Stomach",
    tier: 0,
    c: {},
    k: {},
    v: bc.v ? bc.v[1] : 0,
    by: "self",
    epX: 2
  });
  return bc.n + " given (Strength 50, self-given: its EP increase is doubled)";
}
// Tainted Curse Traits: "If the Character does not possess the Corresponding Curse connected to the Trait, they will be automatically
// given the Curse at 50 Strength"
function curseFromTrait(st, tr) {
  const c = E.find(e => e.b === "Curse" && e.trait === tr.n);
  if (!c || st.bc.some(o => o.key === c.key)) return "";
  st.bc.push({ id: uid(), key: c.key, str: 50, temp: 50, loc: "Stomach", tier: 0, c: {}, k: {}, v: c.v ? c.v[1] : 0 });
  return c.n + " given (Strength 50)";
}
// "Metaphysical: Voice": whoever gives the Order or Objective must be able to speak (gags: curseAct)
const voiceMute = B =>
  telepathic(B)
    ? ""
    : (B.pen.Oral | 0) > 0
      ? tabName(B) + "'s Mouth is penetrated"
      : fxFlag(B, "silenced")
        ? tabName(B) + " is Silenced"
        : "";
const BC_ACT = {
  bcTrigger(el) {
    const i = +el.dataset.i,
      o = ST.bc[i];
    if (!o) return;
    const e = BYKEY[o.key],
      n = e.n;
    const by = ($("#bcWho-" + i) || {}).value,
      what = ($("#bcTxt-" + i) || {}).value || "";
    if (e.b === "Curse") {
      const ctx = { by, order: what, n: 1, near: 1, band: ppBand(ST.cur.pp), hole: "Outside" };
      const B = by && tabOf(by),
        sp = B && CURSE[n].spoken ? voiceShort(B, ST) || voiceMute(B) : "";
      if (sp) {
        log("Curse: " + n, sp);
        commit();
        return;
      }
      // an Order (Command) or an Objective (Task): "Once Per Turn" (Ipos: twice)
      if (CURSE[n].spoken && ST.cur.inBattle) {
        const S = bcS(o),
          k = S.said && S.said.t === ST.cur.turn ? S.said.n : 0;
        if (k >= (B && iposX(B, n) ? 2 : 1)) {
          log("Curse: " + n, "already used this turn (Once per Turn)");
          commit();
          return;
        }
        S.said = { t: ST.cur.turn, n: k + 1 };
      }
      // Megaphone: "indiscriminately": everyone else with that Curse hears it too
      if (B && CURSE[n].spoken && megaphoneOn(B)) {
        TABS.filter(t => t !== ST && t !== B && bcRec(t, n)).forEach(t =>
          asTab(t, () => {
            const o2 = bcRec(t, n),
              c2 = Object.assign({}, ctx, { band: ppBand(t.cur.pp) });
            const r2 = CURSE[n].can && !CURSE[n].can(t, o2, c2) ? "" : curseAct(t, n, c2);
            if (r2) log("Curse: " + n, r2 + " (Megaphone)");
          })
        );
      }
      const r =
        CURSE[n].can && !CURSE[n].can(ST, o, ctx)
          ? n + ": not possible right now"
          : curseAct(ST, n, ctx) || n + ": nothing happens";
      if (r) log("Curse: " + n, r);
      commit();
      return;
    }
    const B = REGS[n] && REGS[n].blessing;
    if (B && B.on && regSafe(REGS[n], "blessing", () => B.on(ST, o)) === false) return;
    commit();
  },
  bcForced(el) {
    const o = ST.bc[+el.dataset.i];
    if (!o) return;
    const n = BYKEY[o.key].n;
    log(
      "Curse: " + n,
      curseForced(ST, n, { by: ($("#bcWho-" + el.dataset.i) || {}).value }) || n + ": no Forced Activation effect"
    );
    commit();
  }
};

// ---- voluntary moves (moveTo, or code that raises BC_VOLUNTARY) can't be blocked; any other change of group can (moveBlock)
let BC_VOLUNTARY = 0;
{
  const mv = moveTo;
  moveTo = async function (...a) {
    BC_VOLUNTARY++;
    try {
      return await mv.apply(this, a);
    } finally {
      BC_VOLUNTARY--;
    }
  };
}
{
  const pi = placeIn;
  placeIn = function (st, gid) {
    if (!BC_VOLUNTARY) {
      const b = regFirst("moveBlock", st, gid);
      if (b) {
        st.log.unshift({ title: "Not moved", body: b, turn: st.cur.turn, t: Date.now() });
        return;
      }
    }
    return pi(st, gid);
  };
}
