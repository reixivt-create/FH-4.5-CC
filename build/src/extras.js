// ======================= QUICK WINS (after steps 1–5) =======================
// True Damage on incoming hits, and Characteristics / Traits that fit the abilities panel, special rolls,
// Spell effects, trackers and hooks without a new system.

// ---- rolls against a fixed number (Earthquake: Struggle; Resistance checks use resCheck in hooks.js)
function rollCheck(st, k, need, label) {
  const sf = sealFail(st, k, label); // Raum, Caim
  if (sf) {
    st.log.unshift({ title: label + ": " + RNAME[k] + " failed", body: sf, turn: st.cur.turn, t: Date.now() });
    return false;
  }
  const sC = computeFor(st);
  const d = sC.dice[k] || 100,
    r = eliBest(st, rnd(d), d);
  const t = oriasTake(st, k) || fl(r * ((sC.rolls[k] || {}).factor || 1)) + ((sC.rolls[k] || {}).add | 0);
  const ok = t >= need;
  st.log.unshift({
    title: label + ": " + RNAME[k] + " " + t + " vs " + need,
    body: ok ? "succeeded" + epiphany(st) : "failed" + (k === "RES" ? raumHit(st, resBy(st)) : ""),
    turn: st.cur.turn,
    t: Date.now()
  });
  return ok;
}

// ---- True Damage: skips Damage Received / Negation and cybernetic halving (ST = the target, from Accept)
function trueApply(p, part) {
  const A = tabOf(p.fromId);
  let n = p.trueDmg | 0;
  if (n <= 0) return "";
  if (A) n = regReduce("trueOut", A, n, ST, p);
  if (A && ST.enemy && ST.enemy.horde && regBoost(A, "hordeDouble")) n *= 2; // One-Man Army boosted (Holy): True Damage on Hordes ×2
  {
    // Too Cool For You with Dedicated Warrior: bypasses the immunities (C.O.N.D.O.M.S. still negates it before it lands)
    const im = p.coolBypass ? "" : regFirst("trueImmune", ST, part, A, p);
    if (im) return im;
  }
  n = fl(n * blessedF(ST, "Pained Existence")); // Profane: All HP Damage is Doubled (True Damage too)
  const jp = A && regFirst("trueParts", A, ST, part, p);
  const parts = jp ? jp[0] : [part];
  parts.forEach(x => {
    ST.hp[x] = Math.max(0, C.hpOf(x) - n);
  });
  regFire("trueTaken", ST, part, n, A, p);
  let t = " · " + n + " True Damage to " + (jp ? jp[1] : part);
  if (A) t += regText(regFire("trueDealt", A, ST, p));
  return t;
}
function trueHit(st, part, n, label) {
  if (vineOn(st)) return;
  const sC = computeFor(st);
  if (!sC.parts.some(x => x.n === part)) part = "Main Body";
  if (dvSafe(st, part)) {
    st.log.unshift({
      title: label,
      body: "Invulnerable (" + dvSafe(st, part) + "): no damage to the " + part,
      turn: st.cur.turn,
      t: Date.now()
    });
    return;
  }
  n = fl(n * blessedF(st, "Pained Existence")); // Profane: All HP Damage is Doubled
  st.hp[part] = Math.max(0, sC.hpOf(part) - n);
  st.log.unshift({ title: label, body: n + " True Damage to the " + part, turn: st.cur.turn, t: Date.now() });
}

// True Damage A inflicts on T outside a roll of its own (Violence, Tithe, Compensation, Sacred Ground): their trueOut and trueParts
// count (Truly Heavenly, Justice Enforcer); the amount dealt to each part
function trueFrom(A, T, part, n, label) {
  const m = REG_N && !isAlly(A, T) ? regReduce("trueOut", A, n, T, {}) : n;
  const jp = REG_N && !isAlly(A, T) ? asTab(T, () => regFirst("trueParts", A, T, part, {})) : null;
  (jp ? jp[0] : [part]).forEach(x => trueHit(T, x, m, label + (jp && jp[0].length > 1 ? " · " + jp[1] : "")));
  return m;
}

// ---- bonuses, Mana and HP one ally grants another: the giver's grantOut and the receiver's grantIn factors
const grantX = (giver, recv) =>
  giver && recv && giver !== recv && isAlly(giver, recv)
    ? regReduce("grantOut", giver, 1, recv) * regReduce("grantIn", recv, 1, giver)
    : 1;

// ---- a voice action used on targets (the records' voiced: Seductive Whisper)
const WHISPER = [
  "Sticks & Stones",
  "Come Get Some",
  "Incantation",
  "Hypnotic Suggestion",
  "Honeyed Words",
  "Hypnagogic Tone",
  "Help Me",
  "Command",
  "Task",
  "Triggered"
];
function whisperAt(targets) {
  return regText(regFire("voiced", ST, targets));
}

// ---- ejaculating: what it gives whoever they penetrate (ejacGift: Invigorating Cum)
const INVIG_HOLE = { Oral: [25, 5], Ass: [50, 10], Pussy: [100, 20], Nipples: [10, 2] };
const INVIG_CAT = { Lowly: 2, Monstrous: 5, Devil: 10, Fiend: 15, Lord: 20 };
function invigCum(st, forced, manaLost) {
  if (dryEjac(st)) return ""; // Desertification: no Semen
  return regFire("ejacGift", st, forced, manaLost)
    .filter(x => typeof x === "string")
    .join(" · ");
}

// ---- the Cock chart row a Forced Direct ejaculation uses (ejacRow: Quick Shot)
const quickShotRow = i => COCK_CHART[i >= 0 ? regReduce("ejacRow", ST, i) : i];

// ---- Mother of Learning: this turn's roll results, by roll type
function rollHistAdd(type, total) {
  const H =
    ST.cur.rollHist && ST.cur.rollHist.turn === ST.cur.turn
      ? ST.cur.rollHist
      : (ST.cur.rollHist = { turn: ST.cur.turn, L: [] });
  H.L.push({ type, total });
  if (H.L.length > 12) H.L.shift();
}

// ---- Nurse: feeding Milk Jugs to a character (the feeder's feedMilk: Refresh, All-Mother)
function mjFeed(by, t, n) {
  t.cur.mjDrunk = (t.cur.mjDrunk | 0) + n; // Moovement
  const s = t === by ? "drank " + n + " MJ" : tabName(t) + " fed " + n + " MJ";
  return (
    s +
    regFire("feedMilk", by, t, n)
      .filter(x => typeof x === "string")
      .join("")
  );
}

// ---- Autosuggestion: a self-Command this turn, its consequence next turn
const AUTOSUG = {
  ATT: "Attacks are Unavoidable",
  LEW: "Lewd Rolls force Double Pleasure",
  GRA: "Grapple Rolls ignore Escape (their binds can't be escaped until your next turn)",
  CUR: "Curse Rolls ignore Resistance",
  VIO: "Violate Rolls ignore Struggle",
  EVA: "Evade everything this turn",
  ESC: "Automatically free from all Grapples this turn",
  STR: "Penetration can't advance this turn",
  RES: "Immune to anything needing a Resistance Roll this turn",
  BAR: "Mana Barrier blocks every Attack this turn",
  SPELL: "Combat Spells deal Triple Damage this turn (Quarter next turn)",
  PHYS: "Physical Attacks deal Triple Damage this turn (Quarter next turn)"
};
const autoSugNow = k => autoSugOf(ST, k);
// Autosuggestion choice k is in force for st (their current turn)
const autoSugOf = (st, k) => {
  const a = st && st.cur && st.cur.autoSug;
  return !!(a && a.turn === st.cur.turn && a.k.includes(k));
};
// the target's own Autosuggestion against an incoming roll (Evasion, Mana Barrier, Escape, Resistance: not delivered; Struggle: no stage)
function autoSugIn(t, P) {
  if (!t || t === ST) return;
  if (autoSugOf(t, "EVA")) P.blockedBy = "Autosuggestion: evades everything this turn";
  else if (autoSugOf(t, "BAR") && (P.type === "ATT" || P.type === "SPELL"))
    P.blockedBy = "Autosuggestion: Mana Barrier blocks every Attack this turn";
  else if (autoSugOf(t, "ESC") && P.type === "GRA")
    P.blockedBy = "Autosuggestion: frees themselves from every Grapple this turn";
  else if (
    autoSugOf(t, "RES") &&
    defenseChain(P, computeFor(t), t).some(g => [].concat(g).join("|").split("|").includes("RES"))
  )
    P.blockedBy = "Autosuggestion: nothing needing a Resistance Roll works on them this turn";
  if (autoSugOf(t, "STR") && P.type === "VIO" && !P.blockedBy) {
    P.noPen = 1;
    P.label += " (Autosuggestion: penetration can't advance this turn)";
  }
}

// ---- Fist Deep: Stage 5 with an Arm gives +30 Violate (Cock / Tentacle) on that hole to the whole team
function fistDeepBonus(t, hole) {
  return (ENC.fistDeep || []).some(f => f.t === TAB_ID(t) && f.hole === hole && f.side === sideOf(ST)) ? 30 : 0;
}

// Leave Luck To The Heavens: the consequences that can be applied directly; the rest are named for the GM
// the d100 consequences, numbered 1–100 as in the Google Doc of 2026-11-27
const LUCK_TXT = [
  "",
  "Instant Defeat (Resistance 70+ to resist)",
  "Surrender",
  "HP of all body parts → 1",
  "HP of all body parts halved",
  "All HP restored",
  "Half of Max HP restored",
  "Mana → 0",
  "Mana halved",
  "All Mana restored",
  "Half of Max Mana restored",
  "Inflict Heartache",
  "Inflict Stunted",
  "Inflict Vulnerable",
  "Inflict Weakness",
  "Inflict Bleed on all body parts",
  "Inflict Concussed",
  "Inflict Broken on all Arms & Legs",
  "Inflict Severed on all Tentacles, Tails and Tongues",
  "Inflict Knock Down",
  "Inflict Mana Burn",
  "Inflict Paralyzed",
  "Inflict Frigid",
  "Inflict Brittle on all body parts",
  "Inflict Lightheaded",
  "Inflict Wet",
  "Inflict Dazzled",
  "Inflict Flushed",
  "Inflict Ahegao",
  "Inflict Chilled",
  "Inflict Petrified on all body parts except the Head",
  "Inflict Airhead",
  "Inflict Thirsty",
  "Inflict Mindbreak",
  "Position can't be changed for 1 turn",
  "Change Position freely for 0 AP for 1 turn",
  "PP to max",
  "PP to 0",
  "PP gain ×4 for 1 turn",
  "PP gain ×2 for 1 turn",
  "PP gain halved for 1 turn",
  "No PP gain for 1 turn",
  "Make a Non-Erotic Sensitivity Roll",
  "Make a Oral Sensitivity Roll",
  "Make a Breast Sensitivity Roll",
  "Make a Nipple Sensitivity Roll",
  "Make a Ass Sensitivity Roll",
  "Make a Pussy Sensitivity Roll",
  "Make a Clit Sensitivity Roll",
  "Make a Cock Sensitivity Roll",
  "Sensitivity Rolls doubled for 1 turn",
  "Sensitivity Rolls halved for 1 turn",
  "Sensitivity Rolls ignored for 1 turn",
  "AP doubled for 1 turn",
  "AP halved for 1 turn",
  "Lose one Trait of choice for the battle",
  "Gain one Trait of choice for the battle",
  "Damage dealt ×2 for 1 turn",
  "Damage dealt ×4 for 1 turn",
  "Infinite damage dealt for 1 turn",
  "Damage dealt halved for 1 turn",
  "Damage dealt quartered for 1 turn",
  "No damage dealt for 1 turn",
  "Damage received ×2 for 1 turn",
  "Damage received ×4 for 1 turn",
  "Infinite damage received for 1 turn",
  "Damage received halved for 1 turn",
  "Damage received quartered for 1 turn",
  "No damage received for 1 turn",
  "+100 Attack for 1 turn",
  "+100 Grapple for 1 turn",
  "+100 Lewd for 1 turn",
  "+100 Violate for 1 turn",
  "+100 Curse for 1 turn",
  "+100 Evasion for 1 turn",
  "+100 Escape for 1 turn",
  "+100 Struggle for 1 turn",
  "+100 Resistance for 1 turn",
  "−100 Attack for 1 turn",
  "−100 Grapple for 1 turn",
  "−100 Lewd for 1 turn",
  "−100 Violate for 1 turn",
  "−100 Curse for 1 turn",
  "−100 Evasion for 1 turn",
  "−100 Escape for 1 turn",
  "−100 Struggle for 1 turn",
  "−100 Resistance for 1 turn",
  "Mana costs ×4 for 1 turn",
  "Mana costs ×2 for 1 turn",
  "Mana costs halved for 1 turn",
  "No Mana costs for 1 turn",
  "Total CD restored to full",
  "Total CD reduced to 0",
  "Explode: 200 Direct EPD to all body parts of everyone (static Roll Strength 75)",
  "Explode: 200 SD to all body parts of everyone (static Roll Strength 75)",
  "The last targeted character's Traits usable for 1 turn",
  "Redo both rolls",
  "The caster chooses any consequence",
  "Each chosen character chooses a consequence",
  "Roll for two consequences",
  "Nothing"
];
// Leave Luck To The Heavens 57–62: the caster's damage dealt this Turn (an outgoing payload, encounter.js)
const LUCK_INF = 99999;
function luckDealt(P) {
  if (!P || !(P.dmg > 0)) return;
  const z = fxFlag(ST, "dmgDealtZero"),
    inf = fxFlag(ST, "dmgDealtInf"),
    X = fxLive(ST).filter(e => e.flags && e.flags.dmgDealtX != null); // several: each in turn (Dantalion's emotions too)
  const e = z || inf;
  if (!e) {
    X.forEach(x => {
      P.dmg = fl(P.dmg * x.flags.dmgDealtX);
      P.label = (P.label || "") + " (" + x.name + ": ×" + x.flags.dmgDealtX + ")";
    });
    return;
  }
  P.dmg = z ? 0 : LUCK_INF;
  P.label = (P.label || "") + " (" + e.name + ": " + (z ? "no damage" : "infinite damage") + ")";
}
function luckApply(c, W) {
  const st = [
    "Heartache",
    "Stunted",
    "Vulnerable",
    "Weakness",
    "Bleed",
    "Concussed",
    "Broken",
    "Severed",
    "Knock Down",
    "Mana Burn",
    "Paralyzed",
    "Frigid",
    "Brittle",
    "Lightheaded",
    "Wet",
    "Dazzled",
    "Flushed",
    "Ahegao",
    "Chilled",
    "Petrified",
    "Airhead",
    "Thirsty",
    "Mindbreak"
  ];
  const each = f => W.forEach(t => f(t, computeFor(t)));
  if (c === 3) each((t, tC) => tC.parts.forEach(p => (t.hp[p.n] = Math.min(1, tC.hpOf(p.n)))));
  if (c === 4) each((t, tC) => tC.parts.forEach(p => (t.hp[p.n] = fl(tC.hpOf(p.n) / 2))));
  if (c === 5) each((t, tC) => tC.parts.forEach(p => (t.hp[p.n] = tC.maxOf(p.n))));
  if (c === 6)
    each((t, tC) =>
      tC.parts.forEach(
        p =>
          (t.hp[p.n] = Math.min(
            tC.maxOf(p.n),
            tC.hpOf(p.n) + fl(fl(tC.maxOf(p.n) / 2) * blessedF(t, "Loved Existence"))
          ))
      )
    );
  if (c === 7) each(t => (t.cur.mm = 0));
  if (c === 8) each(t => (t.cur.mm = fl(t.cur.mm / 2)));
  if (c === 9) each((t, tC) => (t.cur.mm = tC.stats.MM));
  if (c === 10) each((t, tC) => (t.cur.mm = Math.min(tC.stats.MM, t.cur.mm + fl(tC.stats.MM / 2))));
  if (c === 1) {
    const out = [];
    each((t, tC) => {
      if (rollCheck(t, "RES", 70, "Instant Defeat")) out.push(tabName(t) + " resisted");
      else {
        t.hp["Main Body"] = 0;
        out.push(tabName(t) + " Defeated");
      }
    });
    return LUCK_TXT[1] + ": " + out.join(", ");
  }
  if (c === 2)
    each(t => {
      if (!t.status.some(s => s.name === "Surrender")) t.status.push({ name: "Surrender", turns: null });
    });
  if (c >= 11 && c <= 33) {
    const n = st[c - 11],
      out = [];
    each(t => {
      if (immuneTo(t, n)) {
        out.push(tabName(t) + " immune");
        return;
      }
      if (rollCheck(t, "RES", 70, n)) {
        out.push(tabName(t) + " resisted");
        return;
      }
      if (!t.status.some(s => s.name === n))
        t.status.push({ name: n, turns: STATUS[n] && STATUS[n].turns != null ? STATUS[n].turns : null });
      out.push(tabName(t) + " " + n);
    });
    return LUCK_TXT[c] + " (Strength 70): " + out.join(", ");
  }
  if (c === 34 || c === 35)
    each(t =>
      addEffect(t, {
        name: "Luck: " + (c === 34 ? "rooted" : "free movement"),
        src: "Leave Luck To The Heavens",
        turns: 1,
        flags: c === 34 ? { noMove: 1 } : { freeMove: 1 },
        note: LUCK_TXT[c]
      })
    );
  if (c >= 42 && c <= 49) {
    const z = ["NE", "O", "B", "N", "A", "P", "CT", "CK"][c - 42];
    return LUCK_TXT[c] + ": " + W.map(t => sensAs(t, z, 0, "Leave Luck To The Heavens")).join(" · ");
  }
  // 63 ×2, 64 ×4, 65 Infinite (any damage takes the part to 0), 66 halved, 67 quartered, 68 Zero Damage Received
  if (c >= 63 && c <= 68)
    each(t =>
      addEffect(t, {
        name: "Luck: damage received",
        src: "Leave Luck To The Heavens",
        turns: 1,
        flags: c === 65 ? { anyDmgZero: 1 } : { dmgTakenX: { 63: 2, 64: 4, 66: 0.5, 67: 0.25, 68: 0 }[c] },
        note: LUCK_TXT[c]
      })
    );
  if (c === 36) each((t, tC) => (t.cur.pp = tC.ppMax));
  if (c === 37) each(t => (t.cur.pp = 0));
  const R100 = { 69: "ATT", 70: "GRA", 71: "LEW", 72: "VIO", 73: "CUR", 74: "EVA", 75: "ESC", 76: "STR", 77: "RES" };
  if (R100[c] || R100[c - 9]) {
    const k = R100[c] || R100[c - 9],
      v = R100[c] ? 100 : -100;
    each(t =>
      addEffect(t, {
        name: "Luck: " + sgn(v) + " " + RNAME[k],
        src: "Leave Luck To The Heavens",
        turns: 1,
        mods: { [k]: v }
      })
    );
    return sgn(v) + " " + RNAME[k] + " for 1 turn";
  }
  if (c === 50)
    each(t =>
      addEffect(t, {
        name: "Luck: Sensitivity doubled",
        src: "Leave Luck To The Heavens",
        turns: 1,
        mods: { "SEN*": 2 },
        note: LUCK_TXT[c]
      })
    );
  if (c === 53 || c === 54)
    each((t, tC) =>
      addEffect(t, {
        name: "Luck: AP",
        src: "Leave Luck To The Heavens",
        turns: 1,
        mods: { AP: c === 53 ? tC.stats.AP : -Math.ceil(tC.stats.AP / 2) }
      })
    );
  const fx1 = (name, o) =>
    each(t =>
      addEffect(
        t,
        Object.assign({ name: "Luck: " + name, src: "Leave Luck To The Heavens", turns: 1, note: LUCK_TXT[c] }, o)
      )
    );
  // 38 ×4, 39 ×2, 40 halved, 41 Zero PP Gain For 1 Turn
  if (c >= 38 && c <= 41)
    fx1("PP gain", { flags: c === 41 ? { noPPGain: 1 } : { ppGainX: { 38: 4, 39: 2, 40: 0.5 }[c] } });
  if (c === 51) fx1("Sensitivity halved", { mods: { "SEN*": 0.5 } });
  if (c === 52) fx1("Sensitivity ignored", { flags: { sensIgnoreAll: 1 } });
  // 57 ×2, 58 ×4, 59 Infinite, 60 halved, 61 quartered, 62 Zero Damage Dealt For 1 Turn (luckDealt)
  if (c >= 57 && c <= 62)
    fx1("damage dealt", {
      flags:
        c === 59
          ? { dmgDealtInf: 1 }
          : c === 62
            ? { dmgDealtZero: 1 }
            : { dmgDealtX: { 57: 2, 58: 4, 60: 0.5, 61: 0.25 }[c] }
    });
  // 87 ×4, 88 ×2, 89 halved, 90 Zero Mana Cost For 1 Turn (manaAdj)
  if (c >= 87 && c <= 90)
    fx1("Mana cost", { flags: c === 90 ? { freeMana: 1 } : { manaCostX: { 87: 4, 88: 2, 89: 0.5 }[c] } });
  // 91 Restore Total CD To Full, 92 Reduce Total CD To Zero (every Equipped piece of Clothing)
  if (c === 91 || c === 92)
    each(t =>
      (t.clothes || []).forEach(cl => {
        if (cl.eq === false) return;
        for (const p in cl.parts) cl.parts[p].cd = c === 91 ? effMax(cl, p) : 0;
      })
    );
  // 93: Explode & Inflict 200 Direct EPD to All Body Parts with a Static Roll Strength Of 75 On All Characters (an Evasion Roll of
  // 75 or greater avoids it)
  // 94: the same with 200 SD (Spell Damage): an Evasion or Mana Barrier Roll of 75 or greater stops it
  if (c === 93 || c === 94) {
    const out = TABS.map(t => {
      if (rollCheck(t, "EVA", 75, "Leave Luck To The Heavens: Explode")) return tabName(t) + " evaded";
      if (c === 94 && computeFor(t).dice.BAR && rollCheck(t, "BAR", 75, "Leave Luck To The Heavens: Explode"))
        return tabName(t) + " blocked it (Mana Barrier)";
      const tC = computeFor(t);
      tC.parts.forEach(p => (t.hp[p.n] = Math.max(0, tC.hpOf(p.n) - 200)));
      return tabName(t) + " −200 to every body part";
    });
    return LUCK_TXT[c] + ": " + out.join(", ");
  }
  if (c === 55 || c === 56) {
    each(t => luckAsk(t, { k: c === 55 ? "lose" : "gain" }));
    return LUCK_TXT[c] + " (choose it under Abilities)";
  }
  if (c === 95) return LUCK_TXT[c] + ": " + W.map(luckBorrow).join(", ");
  if (c === 96) return LUCK_TXT[c] + ": " + luckRun();
  if (c === 97) {
    luckAsk(ST, { k: "any", w: W.map(TAB_ID) });
    return LUCK_TXT[c] + " (choose it under Abilities)";
  }
  if (c === 98) {
    each(t => luckAsk(t, { k: "any", w: [TAB_ID(t)] }));
    return LUCK_TXT[c] + " (each under Abilities)";
  }
  if (c === 99)
    return LUCK_TXT[c] + ": " + [rnd(100), rnd(100)].map(x => "d100 = " + x + ": " + luckApply(x, W)).join(" · ");
  const auto =
    [2, 3, 4, 5, 6, 7, 8, 9, 10, 34, 35, 36, 37, 50, 51, 52, 53, 54, 91, 92].includes(c) ||
    (c >= 38 && c <= 41) ||
    (c >= 57 && c <= 68) ||
    (c >= 87 && c <= 90) ||
    R100[c] ||
    R100[c - 9];
  return (LUCK_TXT[c] || "consequence " + c) + (auto ? "" : " (apply by hand)");
}

// prompt buttons (merged into PROMPT_FN in actions.js; records add theirs through their prompts slot)
const EXTRA_PROMPT = {};
