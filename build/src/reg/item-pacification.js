// ======================= PACIFICATION EQUIPMENT (Item registry plan, phase 2) =======================
// Worn pieces (Wearable / Insertable) act on their wearer through `applied` slots, whether placed on someone (the Pacification
// Equipment panel or the offer after a landed roll) or worn by their owner. Held tools (impact toys, the remotes, the key,
// glue, chains) act through their holder's own slots. Extra slots: worn (rules for the wearer, read by wornRule),
// stack (how many applications the placed row offers), peStr (Roll Strength from the row), peUI / peActions (row controls),
// applied.placed / removed / escapeFail (events of a placed piece; a worn piece's equip / unequip / drop reuse them).
const PE_PART_SEN = {
  Oral: "O",
  Mouth: "O",
  Pussy: "P",
  Ass: "A",
  Cock: "CK",
  Nipples: "N",
  Breasts: "B",
  Chest: "B",
  Clit: "CT"
};
const peZone = r => PE_PART_SEN[r.part || r.slot] || "NE";
// a Sensitivity Roll made twice, the higher one counting (on another sheet: a prompt that says so)
function sensBest(st, zone, extra, label) {
  if (st !== ST) return sensAs(st, zone, extra, label + " (two rolls, keep the higher)");
  ST.roll.best2 = 1;
  const t = sensAs(st, zone, extra, label);
  delete ST.roll.best2;
  return t + " (higher of two)";
}
const rollFx = (st, name, mods, turns) => addEffect(st, { name, src: name, mods, turns });
// a held impact tool landed with this roll: the one picked in Use, or any with Breathless Succession (advanced2.js pePayload)
const toolUsed = (o, p) => (!!p.pe && p.pe.id === o.id) || (p.tools || []).includes(o.id);
// Lube counts as used when its "Using …" toggle is on
function usingIt(o) {
  const e = BYKEY[o.key];
  const c = entryConds(e, o, false).find(c => /^Using/.test(c[0]));
  if (!c) return true;
  const u = (o.c || {})[c[0]];
  return u === undefined ? !!c[2] : !!u;
}
// the row controls of a placed piece (advanced2.js peAppliedHTML)
function peRowUI(r, j) {
  const e = BYKEY[r.key],
    R = e && REGS[e.n];
  if (!R) return "";
  let h = "";
  if (R.stack)
    h += `<label class="inline">Applications ${sel(
      `peApplied.${j}.stk`,
      Array.from({ length: Math.max(R.stack, r.stkMax | 0) }, (_, k) => [k + 1, String(k + 1)]),
      Math.max(1, r.stk | 0),
      'style="width:auto"'
    )}</label>`;
  if (typeof R.peUI === "function") h += regSafe(R, "peUI", () => R.peUI(ST, r, j)) || "";
  for (const k in R.peActions || {})
    h += `<button class="sm" data-a="peAct" data-j="${j}" data-k="${esc(k)}">${esc(k)}</button>`;
  return h;
}
const PE_ACT = {
  // a placed vibrator's switch: 1 AP (with the Ability-cost automation on)
  vibeToggle(el) {
    const r = (ST.peApplied || [])[+el.dataset.j],
      e = r && BYKEY[r.key];
    if (!e || !VIBE[e.n]) return;
    if (auto("abilityCost") && ST.cur.inBattle) {
      if ((ST.cur.ap | 0) < 1) {
        note("Toggling a Vibrator costs 1 AP.");
        return;
      }
      ST.cur.ap -= 1;
    }
    r.off = !r.off;
    log(e.n, "switched " + (r.off ? "off" : "on") + " (1 AP)");
    commit();
  },
  peAct(el) {
    const r = (ST.peApplied || [])[+el.dataset.j],
      e = r && BYKEY[r.key],
      R = e && REGS[e.n],
      f = R && R.peActions && R.peActions[el.dataset.k];
    if (!f) return;
    const t = regSafe(R, "peActions", () => f(ST, r));
    if (t) log(e.n, t);
    commit();
  }
};

// ---- Headwear
REG("Blindfold", {
  order: 5,
  worn: { noSight: 1 },
  // Attack and Evasion on a d10 (its +5 Sensitivity is data); with their eyes covered they are immune to sight-based effects
  wornImmune: [
    "Sneak Peek Distraction",
    "Smoke Bomb",
    "Flashbang",
    "Fake Threat",
    "Flasher",
    "Positive Reinforcement",
    "Dazzled",
    "Trance Goggles"
  ],
  applied: {
    dice(w, r, by, D) {
      let n = 0;
      for (const k of ["ATT", "EVA"])
        if (D[k] > 10) {
          D[k] = 10;
          n++;
        }
      if (n) D.why.blind = "Blindfold: Attack and Evasion on a d10";
    }
  }
});
// Items, Brainwashing Headphones: only one on the Head at a time, and none on a character wearing Headphones or Earmuffs
// (Earwear tier 1 / 2). Returns why it can't be placed on T, or ""
function bwHeadBlock(T, e, part) {
  // Multi-Headed: each Head wears its own
  if (e && /^Extra Head/.test(part || "")) {
    return (T.peApplied || []).some(r => r.key === e.key && r.part === part)
      ? "that Head already has " + e.n + " on"
      : "";
  }
  // Trance Goggles, Blindfold: Only One placed on or Equipped to the Head at one time
  if (e && (e.n === "Trance Goggles" || e.n === "Blindfold")) {
    const isTG = k => BYKEY[k] && BYKEY[k].n === e.n;
    return (T.peApplied || []).some(r => isTG(r.key) && !/^Extra Head/.test(r.part || "")) ||
      (T.items || []).some(o => o.eq && !o.dropped && isTG(o.key))
      ? tabName(T) + " already has " + e.n + " on the Head"
      : "";
  }
  if (!e || e.n !== "Brainwashing Headphones") return "";
  const isBW = k => BYKEY[k] && BYKEY[k].n === "Brainwashing Headphones";
  if ((T.peApplied || []).some(r => isBW(r.key)) || (T.items || []).some(o => o.eq && !o.dropped && isBW(o.key)))
    return tabName(T) + " already has Brainwashing Headphones on";
  const ew = (T.items || []).find(
    o => o.eq && !o.dropped && BYKEY[o.key] && BYKEY[o.key].n === "Earwear" && [1, 2].includes(o.tier | 0)
  );
  return ew ? tabName(T) + " is wearing " + ((ew.tier | 0) === 1 ? "Earmuffs" : "Headphones") : "";
}
REG("Brainwashing Headphones", {
  order: 5,
  // each turn start: a Resistance Roll against its Roll Strength, or one more step of +1 Sensitivity / −2 Escape (gone with it)
  // on a character with the Triggered Curse the steps are permanent (kept on the Curse, not the piece); Spiral Pupils on the placer: doubled
  applied: {
    turnStart(w, r, by, notes) {
      if (possessImmune(w, "Brainwashing Headphones")) return;
      const pg = possessRes(w, peStr(r));
      if (pg) notes.push("Brainwashing Headphones: " + pg.txt);
      if (pg && pg.ok) return;
      const t = rollTotal(w, "RES");
      if (t.total >= peStr(r)) {
        notes.push("Brainwashing Headphones: resisted (Resistance " + t.total + ")");
        return;
      }
      r.cum = (r.cum | 0) + 1;
      {
        const tg = cOn(w, "Triggered");
        if (tg) {
          bcS(tg).bwPerm = (bcS(tg).bwPerm | 0) + 1;
          r.cum--;
          notes.push("Brainwashing Headphones: the Triggered phrases (permanent ×" + bcS(tg).bwPerm + ")");
          return;
        }
      }
      notes.push("Brainwashing Headphones: hornier and more submissive (×" + r.cum + ")");
    },
    mods(w, r) {
      const k = r.cum | 0;
      const x = r.by && spiralOn(tabOf(r.by), w) ? 2 : 1;
      if (k)
        return [
          ["SEN", k * x, "Brainwashing Headphones (×" + k + (x > 1 ? ", Spiral Pupils ×2" : "") + ")"],
          ["ESC", -2 * k * x, "Brainwashing Headphones (×" + k + (x > 1 ? ", Spiral Pupils ×2" : "") + ")"]
        ];
    }
  }
});
REG("Trance Goggles", {
  order: 5,
  equipBlock(st, o) {
    return (st.items || []).some(x => x !== o && x.eq && !x.dropped && x.key === o.key) ||
      (st.peApplied || []).some(r => r.key === o.key)
      ? "Only One Trance Goggles can be on the Head at a time"
      : "";
  },
  // before each action: Resistance 50 or more, or the AP is wasted
  applied: {
    actGate(w, r, by, key) {
      if (w !== ST || !key) return;
      if (possessImmune(w, "Trance Goggles")) return;
      if (peekMay("Trance Goggles: Resistance 50, or the AP is wasted")) return;
      const pg = possessRes(w, 50);
      if (pg && pg.ok) return;
      const t = rollTotal(w, "RES");
      if (t.total < 50) return "Trance Goggles: Resistance " + t.total + " < 50, the AP is wasted";
    }
  }
});

// ---- Collars
REG("Bell Collar", {
  order: 5,
  // its wearer's Stalker Tentacle Grapple isn't hidden: no d10 Evasion for the target
  always: {
    send(st, P) {
      if (bellOn(st) && P.defDice && /Stalker Tentacle/.test(P.label || "")) {
        P.defDice = Object.assign({}, P.defDice);
        delete P.defDice.EVA;
      }
    }
  },
  // the bell gives away anyone hiding: their stealth and invisibility effects end (on placing and every turn start)
  applied: {
    placed(w) {
      return bellRing(w);
    },
    turnStart(w, r, by, notes) {
      const t = bellRing(w);
      if (t) notes.push(t);
    }
  }
});
// the bell Disables Smoke Bomb, Void, False Doll, Invisible and Stealth on its wearer (and Bael's True Invisibility, the Stalker
// Tentacle's hidden Grapple: bellOn, item-seals.js and the Bell Collar's send)
const bellOn = st => (st.peApplied || []).some(r => !r.dis && BYKEY[r.key] && BYKEY[r.key].n === "Bell Collar");
function bellRing(w) {
  const L = fxList(w).filter(
    t =>
      (t.flags && (t.flags.stealth || t.flags.invisible || t.flags.smoke || t.flags.hidden)) ||
      t.name === "False Doll" ||
      t.name === "Void"
  );
  L.forEach(t => removeEffect(w, t.id));
  return L.length ? "Bell Collar: " + L.map(t => t.name).join(", ") + " ended" : "";
}
const VICTIM_FX = ["Heartache", "Stunted", "Vulnerable", "Weakness"];
REG("Victim Collar", {
  order: 5,
  // Heartache, Stunted, Vulnerable and Weakness that can't be removed while it is on
  applied: {
    placed(w) {
      VICTIM_FX.forEach(n => {
        if (!w.status.some(s => s.name === n)) w.status.push({ name: n, turns: null, src: "Victim Collar" });
      });
      return VICTIM_FX.join(", ") + " until it is removed";
    },
    turnStart(w, r, by, notes) {
      const miss = VICTIM_FX.filter(n => !w.status.some(s => s.name === n));
      miss.forEach(n => w.status.push({ name: n, turns: null, src: "Victim Collar" }));
      if (miss.length) notes.push("Victim Collar: " + miss.join(", ") + " again");
    },
    removed(w) {
      w.status = w.status.filter(s => s.src !== "Victim Collar");
      return "its Status Effects end";
    }
  }
});
// Shock Collar: worn; the Remote's holder shocks every Shock Collar they placed (or nobody's)
const SHOCK = [
  ["Arms", "NE"],
  ["Legs", "NE"],
  ["Breast", "B"],
  ["Nipples", "N"],
  ["Ass", "A"],
  ["Pussy", "P"],
  ["Clit", "CT"],
  ["Cock", "CK"]
];
function shockOnce(T) {
  const g = T.id.genitals,
    pussy = g !== "Cock",
    cock = g === "Cock" || g === "Both",
    parts = computeFor(T).parts.map(p => p.n);
  const L = SHOCK.filter(([n]) =>
    n === "Arms"
      ? parts.some(p => /Arm/.test(p))
      : n === "Legs"
        ? parts.some(p => /Leg/.test(p))
        : n === "Pussy" || n === "Clit"
          ? pussy
          : n === "Cock"
            ? cock
            : true
  );
  const [n, z] = L[rnd(L.length) - 1],
    pw = rnd(3),
    P = ["Low", "Mid", "High"][pw - 1];
  let t = n + " (" + P + " Power)";
  // Fulgur: immune → nothing; resistant (Wooly, Fulgur Resistance) → only High Power; Absorption → a positive modifier instead
  // every Fulgur record combined as on a hit (elemCombine): Immunity (or a reduction upgraded to it), Absorption on top of it
  const EL = REG_N ? regFire("elemTaken", T, "Fulgur", {}).filter(v => v && (v.x != null || v.up)) : [];
  const ec = EL.length ? elemCombine(EL, false) : { f: 1 },
    et = { x: ec.f, absorb: !!ec.abs };
  if (et.absorb) {
    rollFx(T, "Shock Collar (absorbed)", { OFF: [2, 4, 8][pw - 1] }, 1);
    return t + ": absorbed, +" + [2, 4, 8][pw - 1] + " Offensive next turn";
  }
  if (immuneTo(T, "Fulgur") || et.x === 0) return t + ": immune to Fulgur, no effect";
  if (et.x < 1 && pw < 3) return t + ": resisted (only High Power affects them)";
  if (n === "Arms" || n === "Legs")
    rollFx(T, "Shock Collar: Numbed " + n, { [n === "Arms" ? "ATT" : "EVA"]: -5 * pw }, 2);
  else if (["Breast", "Pussy", "Cock"].includes(n)) {
    const d = rnd(25 * pw);
    T.cur.mm = Math.max(0, T.cur.mm - d);
    t += ", −" + d + " Mana";
  } else if (n === "Nipples" || n === "Clit")
    rollFx(T, "Shock Collar: " + (n === "Clit" ? "Aching" : "Extra Tingly"), { ["SEN_" + z]: 5 + 5 * pw }, 1);
  else {
    T.cur.assShock = { pct: 20 * pw, turn: T.cur.turn };
    t += ", Ejaculation threshold lowered " + 20 * pw + "% for whoever penetrates their Ass next turn";
  }
  return t + " · " + sensAs(T, z, -10, "Shock Collar");
}
REG("Shock Collar Remote", {
  use: {
    cost: { AP: 1 },
    run(st) {
      const L = TABS.filter(
        T =>
          T !== st &&
          (T.peApplied || []).some(
            r => BYKEY[r.key] && BYKEY[r.key].n === "Shock Collar" && !r.dis && (!r.by || r.by === TAB_ID(st))
          )
      );
      return L.length
        ? L.map(T => tabName(T) + ": " + shockOnce(T)).join(" · ")
        : "nobody wears a Shock Collar you placed";
    }
  }
});

// ---- Gags: no Oral Penetration (a Violate Roll at the Mouth is stopped), no Consumables or no solid ones
function gagBlock(st) {
  const R = st.roll,
    k = R.type === "VIO" || (R.type.startsWith("SR:") && R.srRoll === "VIO");
  if (!k || R.vsZone !== "O") return;
  // a Violate at the Mouth of somebody wearing a Strap-On Gag is against the Gag
  const T = rollTargets().find(
    t => t !== st && wornRule(t, "noOral") && !(R.type === "VIO" && wornRule(t, "headViolate"))
  );
  if (T) return ["Oral Penetration blocked", tabName(T) + "'s mouth is blocked (" + wornRule(T, "noOral") + ")"];
}
REG("Ball Gag", {
  order: 5,
  worn: { gag: 1, noOral: 1, noConsumables: 1 },
  // the check for every gag sits here (the attacker's roll), reading each target's worn rules
  always: {
    block(st) {
      return gagBlock(st);
    }
  }
});
REG("Dildo Gag", { worn: { gag: 1, noOral: 1, noConsumables: 1 } });
REG("Funnel Gag", { worn: { gag: 1, noOral: 1, noSolid: 1, funnel: 1 } });
REG("Ring Gag", {
  order: 5,
  worn: { gag: 1, noSolid: 1 },
  // no Struggle Rolls until Oral Penetration Stage 3
  applied: {
    dice(w, r, by, D) {
      if ((w.pen.Oral | 0) < 3 && D.STR) {
        D.disabled.add("STR");
        D.why.ringGag = "Ring Gag: no Struggle until Oral Stage 3";
      }
    }
  }
});
// Strap-On Gag: "Allows Characters to make Violate Rolls against the Strap-On Gag and the Wearer to make Violate Rolls with their Head" (ui.js,
// the Use picker). "The Wearer can make Struggle Rolls to Challenge Violate Rolls against the Strap-On Gag, but Failing will not make
// them Roll for Sensitivity": no Penetration of theirs either
REG("Strap-On Gag", {
  order: 5,
  worn: { gag: 1, noOral: 1, noConsumables: 1, headViolate: 1 },
  itemUI: (st, o, i) => exoUI(true)(st, o, i),
  always: {
    send(st, P, t) {
      if (P.type !== "VIO" || P.zone !== "O") return;
      const T = t || (st.roll.vs && tabOf(st.roll.vs));
      if (!T || T === st || !wornRule(T, "headViolate")) return;
      P.noSens = 1;
      P.noPen = 1;
      P.def = ["STR"];
      P.label += " (against the Strap-On Gag)";
    }
  }
});
// Tentacle Gag: "Can perform One Violate Rolls and Ejaculate Once per Turn when Placed or Equipped. It will start at 0 PP, following
// the Same Sensitivity and Ejaculation Rules as a Tentacle." Its row keeps its own PP (r.pp), its Violates in a row (r.run) and its
// Refractory Period (r.refr). Each turn, at the wearer's turn start: its Violate (d80, its Roll Strength) makes the wearer roll Oral
// Sensitivity; Mutual Pleasure gives the gag its own Tentacle Sensitivity Roll (dice by its PP), and the Tentacle PP row adds to
// r.pp (an assumption). From 400 PP its Violate has the Willing Ejaculation chance (top 20 % … 100 % by its Violates in a row);
// it never Delays (an assumption). An Ejaculation: PP −800, Oral Semen Mana Loss (−50) and the picked Balls Characteristic, and
// Ejaculation disabled for its next turn.
function tentGagTurn(w, r, by) {
  const out = [];
  out.push(sensAs(w, "O", 0, "Tentacle Gag (Violate)"));
  const dv = 80,
    vio = rnd(dv),
    sd = senDiceFor(r.pp | 0),
    sr = rnd(sd),
    gain = PLEASURE.TENT[band(sr)];
  r.pp = (r.pp | 0) + gain;
  r.run = (r.run | 0) + 1;
  out.push(
    "its Violate " + vio + " (d" + dv + "), its Sensitivity " + sr + " (d" + sd + ") +" + gain + " PP → " + r.pp + " PP"
  );
  if (r.refr > 0) {
    r.refr--;
    out.push("Refractory Period: no Ejaculation this turn");
    return out.join(" · ");
  }
  if (r.pp < 400) return out.join(" · ");
  const pct = WILLING_PCT[Math.min(WILLING_PCT.length - 1, r.run - 1)];
  if (!(pct >= 100 || vio > dv * (1 - pct / 100))) return out.join(" · ");
  r.pp = Math.max(0, r.pp - 800);
  r.refr = 1;
  r.run = 0;
  const src = by || w;
  let s = "Ejaculates (Willing, top " + pct + " %) into the mouth: PP → " + r.pp;
  if (stillOn(w)) s += " · Stillness (no Effects From Semen)";
  else if (!regFirst("semenGuard", w, "Oral", src)) {
    if (auto("sensMana")) {
      const m = Math.min(w.cur.mm | 0, CUM_MANA[CUM_AT.Oral]);
      w.cur.mm = (w.cur.mm | 0) - m;
      s += " · Mana −" + m;
    }
    if (r.balls) s += " · " + injectCum(src, w, r.balls, "Oral");
  }
  out.push(s);
  return out.join(" · ");
}
REG("Tentacle Gag", {
  order: 5,
  worn: { gag: 1, noOral: 1, noConsumables: 1 },
  peUI: (st, r, j) =>
    `<span class="muted">${r.pp | 0} PP${r.refr > 0 ? " · refractory" : ""}</span> <label class="inline">Semen ${sel(`peApplied.${j}.balls`, [["", "—"]].concat(PAYLOAD_BALLS.map(n => [n, n])), r.balls || "", 'style="width:auto"')}</label>`,
  applied: {
    turnStart(w, r, by, notes) {
      notes.push("Tentacle Gag: " + tentGagTurn(w, r, by));
    }
  }
});

// ---- Vibrators: placed ones start switched on; switching one on or off costs 1 AP (the row's button, the wearer's AP; the
// Vibrator Remote's holder switches every one they placed for the Remote's 1 AP). Switched on, an inserted one at its Max
// Penetration Stage (the Egg from Stage 2) makes its wearer roll Sensitivity once every turn by itself (the section's "Max
// Penetration Special", user 2026-11-21), the rings every turn by their own text, a taped one once a turn (Tape). Held, the toys
// work on the Lewd / Violate Roll they're used with.
const VIBE = {
  "Wand Vibrator": { best: 1 },
  "Rabbit Vibrator": { best: 1, clitAt: 4 },
  "Clitoral Vibrator": { zone: "CT", mod: 20 },
  "Bullet Vibrator": {},
  "Egg Vibrator": { eqAt: 2 },
  "Payload Vibrator": {},
  "Nipple Ring Vibrator": { zone: "N", mod: 5, auto: 1 },
  "Clit Ring Vibrator": { zone: "CT", mod: 10, auto: 1 }
};
function vibeGo(w, r, name) {
  const V = VIBE[name],
    z = V.zone || peZone(r);
  let t = V.best ? sensBest(w, z, V.mod || 0, name) : sensAs(w, z, V.mod || 0, name);
  if (V.clitAt && (r.stage | 0) >= V.clitAt) t += " · " + sensAs(w, "CT", 0, name + " (clit)");
  return t;
}
// the row's switch: a button, 1 AP (the section's "Toggled On or Off for 1 AP")
const vibeUI = (st, r, j) =>
  `<span class="chip ${r.off ? "" : "pos"}">${r.off ? "Off" : "On"}</span><button class="sm" data-a="vibeToggle" data-j="${j}" title="Toggle it ${r.off ? "on" : "off"}: 1 AP">${r.off ? "Switch on" : "Switch off"} (1 AP)</button>`;
// an inserted vibrator at its Max Penetration Stage (VIBE eqAt: earlier, the Egg's Stage 2)
const vibeAtMax = (r, name) => (r.stage | 0) >= (VIBE[name].eqAt || peMeta(BYKEY[r.key]).maxStage || 4);
// Max Penetration Special: one Sensitivity Roll every turn without a roll, while switched on (a taped one goes off through Tape)
const vibeIns = name => ({
  turnStart(w, r, by, notes) {
    if (!r.off && !r.dis && !r.taped && vibeAtMax(r, name))
      notes.push(name + " (Max Penetration): " + vibeGo(w, r, name));
  }
});
const vibeAuto = name => ({
  turnStart(w, r, by, notes) {
    if (!r.off) notes.push(name + ": " + vibeGo(w, r, name));
  }
});
const vibeHeld = (name, rolls) =>
  function (A, o, T, p) {
    if (T && rolls.includes(p.type) && p.pe && p.pe.id === o.id)
      return (
        name +
        ": " +
        vibeGo(
          T,
          {
            part: { P: "Pussy", A: "Ass", O: "Oral", CK: "Cock", N: "Nipples", B: "Breasts", CT: "Clit" }[p.zone] || "",
            stage: 0
          },
          name
        )
      );
  };
REG("Bullet Vibrator", {
  order: 5,
  peUI: vibeUI,
  applied: vibeIns("Bullet Vibrator"),
  mods(st, o) {
    return [["VIO", 20, "Bullet Vibrator"]];
  }
});
REG("Clit Ring Vibrator", { order: 5, peUI: vibeUI, applied: vibeAuto("Clit Ring Vibrator") });
// held: "Allows a Character to immediately Target the Clit. The Opponent will make a Clit Sensitivity Roll with a +20 Modifier":
// the Lewd Roll targets the Clit whatever the PP, and its one Sensitivity Roll has +20 (advanced2.js peHeldZone, pePayload)
REG("Clitoral Vibrator", { order: 5, heldZone: { type: "LEW", zone: "CT", sens: 20 } });
REG("Egg Vibrator", {
  order: 5,
  peUI: vibeUI,
  applied: vibeIns("Egg Vibrator"),
  mods(st, o) {
    return [["VIO", 10, "Egg Vibrator"]];
  }
});
REG("Nipple Ring Vibrator", { order: 5, peUI: vibeUI, applied: vibeAuto("Nipple Ring Vibrator") });
// Payload Vibrator: "Injects a combination of Semen from One of the following Balls Secondary Characteristics … upon the Character
// Orgasming (56 Sensitivity Roll or Higher) or Ejaculating. Only has enough for Three Injections": the pick on its row (r.balls), its
// effect applied to the wearer as Semen in that hole from whoever placed it (injectCum)
const PAYLOAD_BALLS = ["Aphrodisiac Cum", "Brainwashing Cum", "Invigorating Cum", "Purifying Cum", "Corrupting Cum"];
function injectCum(by, t, kind, hole) {
  if (stillOn(t)) return "Stillness (no Effects From Semen)";
  const R = REGS[kind];
  if (!R) return "";
  if (R.cumInto) return R.cumInto(by, null, t, hole) || kind;
  if (R.cum) return R.cum(by, null, hole, t) || kind;
  // Invigorating Cum (Willing Only): the Willing amounts for the hole, as a Level 1 Character's (an assumption)
  const tC = computeFor(t),
    [mm, hp] = INVIG_HOLE[hole] || [10, 2];
  t.hp["Main Body"] = Math.min(tC.maxOf("Main Body"), tC.hpOf("Main Body") + hp);
  t.cur.mm = Math.min(tC.stats.MM, (t.cur.mm | 0) + mm);
  return "Invigorating Cum: +" + hp + " HP, +" + mm + " Mana";
}
REG("Payload Vibrator", {
  order: 5,
  peUI: (st, r, j) =>
    vibeUI(st, r, j) +
    `<label class="inline">Semen ${sel(`peApplied.${j}.balls`, [["", "—"]].concat(PAYLOAD_BALLS.map(n => [n, n])), r.balls || "", 'style="width:auto"')}</label>`,
  applied: {
    turnStart: vibeIns("Payload Vibrator").turnStart,
    orgasm(w, r) {
      if (r.off || (r.inj | 0) >= 3) return;
      r.inj = (r.inj | 0) + 1;
      const hole = { P: "Pussy", A: "Ass" }[peZone(r)] || "Pussy",
        by = tabOf(r.by) || w;
      return (
        " · Payload Vibrator: Semen injected (" +
        r.inj +
        " of 3)" +
        (r.balls ? ": " + injectCum(by, w, r.balls, hole) : " (no Balls Characteristic picked)")
      );
    }
  }
});
REG("Rabbit Vibrator", {
  order: 5,
  peUI: vibeUI,
  applied: vibeIns("Rabbit Vibrator"),
  landed: vibeHeld("Rabbit Vibrator", ["VIO"])
});
REG("Vibrator Remote", {
  use: {
    cost: { AP: 1 },
    run(st) {
      const L = [];
      TABS.forEach(T =>
        (T.peApplied || []).forEach(r => {
          const e = BYKEY[r.key];
          if (e && VIBE[e.n] && !r.dis && r.by === TAB_ID(st)) L.push([T, r, e]);
        })
      );
      if (!L.length) return "no vibrator you placed";
      const on = L.some(([, r]) => r.off);
      L.forEach(([, r]) => (r.off = !on));
      return "switched " + (on ? "on" : "off") + ": " + L.map(([T, , e]) => tabName(T) + "'s " + e.n).join(", ");
    }
  }
});
REG("Wand Vibrator", {
  order: 5,
  peUI: vibeUI,
  applied: vibeIns("Wand Vibrator"),
  landed: vibeHeld("Wand Vibrator", ["LEW", "VIO"])
});

// ---- Restraints
// placing rules (Items): Headwear and Collars "Must Target the Head to Place"; "Only One Collar can be Placed on or Equipped to the
// Head at one time"; a Chastity Device's Body Part "must be Exposed in order for a Chastity Device to be Placed or Equipped"; a piece
// locked with a Special Key "must be Unlocked before they can be Placed or Equipped". Why T can't have o placed (a: the roll), or ""
const CHASTITY_Z = { Bra: ["B", "N"], Belt: ["P", "A"], Cage: ["CK"] };
function pePlaceRule(T, o, a) {
  const e = BYKEY[o.key];
  if (!e) return "";
  if (o.locked) return "it is locked with a Special Key: unlock it first";
  if (
    (e.s === "Headwear" || e.s === "Collars") &&
    !a.at &&
    a.part &&
    a.part !== "Head" &&
    a.zone !== "O" &&
    !(e.s === "Headwear" && /^Extra Head/.test(a.part))
  )
    return (e.s === "Collars" ? "a Collar" : "Headwear") + " must Target the Head";
  if (
    e.s === "Collars" &&
    ((T.peApplied || []).some(r => !r.dis && BYKEY[r.key] && BYKEY[r.key].s === "Collars") ||
      (T.items || []).some(
        x =>
          x !== o &&
          x.eq &&
          !x.dropped &&
          BYKEY[x.key] &&
          BYKEY[x.key].s === "Collars" &&
          peWorn(BYKEY[x.key]) &&
          x.worn
      ))
  )
    return "Only One Collar can be Placed on or Equipped to the Head at a time";
  if (e.n === "Chastity Device") {
    const z = (CHASTITY_Z[o.type || "Belt"] || []).filter(x => zoneCovered(T, x));
    if (z.length) return "the " + z.map(x => ZONENAME[x] || x).join(" and ") + " must be Exposed";
  }
  return "";
}
REG("Chastity Device", {
  order: 5,
  placePart: "Main Body", // "All are Equipped to the Main Body"
  peTypes: ["Belt", "Bra", "Cage"], // picked before it is added by hand (peAdd); the first is the default
  // Bra (Breasts & Nipples), Belt (Pussy & Ass) or Cage (Cock): those parts count as Covered while it is on
  peUI: (st, r, j) =>
    `<label class="inline">Type ${sel(`peApplied.${j}.type`, ["Bra", "Belt", "Cage"], r.type || "Belt", 'style="width:auto"')}</label>`,
  itemUI: (st, o, i) =>
    `<label class="inline">Type ${sel(`items.${i}.type`, ["Bra", "Belt", "Cage"], o.type || "Belt", 'style="width:auto"')}</label>`,
  // Equipped on themselves from the Inventory ("Placed or Equipped"): no Roll. Equip on the Item only holds it, to Place it on others
  use: {
    carried: 1,
    label: "Wear",
    cost: { AP: 1 },
    run(st, o) {
      const no = o.broken || (o.od != null && o.od <= 0) ? "it is Destroyed" : pePlaceRule(st, o, {});
      if (no) {
        note("The Chastity " + (o.type || "Belt") + " can't be Equipped: " + no + ".");
        return false;
      }
      const n = (st.peApplied || []).length,
        t = pePlaceOn(st, st, o, { type: "GRA" }),
        r = (st.peApplied || [])[n];
      if (!r) {
        note(t + ".");
        return false;
      }
      r.self = 1;
      return "Chastity " + (r.type || "Belt") + " worn (✕ under Pacification Equipment applied takes it off)";
    }
  },
  // its Lewd penalty is Underclothes' (engine.js LAYER_SEN calls that layer Underwear). The Pussy's clothing part has the Clit too
  applied: {
    caps(w, r, by, C) {
      const Z = (CHASTITY_Z[r.type || "Belt"] || []).flatMap(z => (z === "P" ? ["P", "CT"] : [z]));
      coverZones(C, Z, "Chastity Device", "Underwear");
    }
  }
});
REG("Hardening Glue", {
  order: 5,
  orders: { "always.defended": 5.02 },
  always: {
    // If the Roll placing it Fails, the Hardening Glue is destroyed and cannot be used again
    defended(st, p, k, A) {
      if (!A || !p || !p.pe) return;
      const i = (A.items || []).findIndex(o => o.id === p.pe.id && BYKEY[o.key] && BYKEY[o.key].n === "Hardening Glue");
      if (i < 0) return;
      A.items.splice(i, 1);
      return " · Hardening Glue missed: destroyed";
    }
  },
  // placed on a limb it binds it and hardens to OD 30; a Successful Escape always Destroys it (escGone: not dropped)
  applied: {
    escGone: 1,
    placed(w, r) {
      r.od = 30;
      r.odMax = 30;
      return peBindParts(w, r, { test: p => p === r.part }) + " (hardened: OD 30)";
    },
    removed(w, r) {
      return peFreeParts(w, r);
    }
  },
  // a successful Attack aimed at it while carried sets it off: −10 Evasion for the rest of the battle (and the glue is gone)
  itemHit(T, o, A, p) {
    if (p.type === "GRA") return;
    const i = T.items.indexOf(o);
    if (i >= 0) T.items.splice(i, 1);
    addEffect(T, { name: "Hardening Glue", src: "Hardening Glue", mods: { EVA: -10 }, flags: { battleOnly: 1 } });
    return { done: 1, txt: "Hardening Glue burst over " + tabName(T) + ": −10 Evasion for the rest of the battle" };
  }
});
const KEY_OK = ["Obedience Collar", "Shock Collar", "Victim Collar", "Bell Collar", "Handcuffs", "Chastity Device"];
// "A Special Key that is Paired with One Specific Pacification Equipment": its first Use pairs the two (pairId on both, kept while the
// piece is placed or comes off). k: the Key; a Paired one works on its own piece only, whoever placed it, one not Paired yet on
// any piece without a Key
function keyTargets(st, k) {
  const L = [],
    ok = x => (k && k.pairId ? x.pairId === k.pairId : !x.pairId);
  // a Paired piece of their own not placed yet (it must be Unlocked before it can be Placed or Equipped)
  (st.items || []).forEach(o => {
    const e = BYKEY[o.key];
    if (e && KEY_OK.includes(e.n) && ok(o)) L.push([st, o, e, 1]);
  });
  TABS.forEach(T =>
    (T.peApplied || []).forEach(r => {
      const e = BYKEY[r.key];
      if (e && KEY_OK.includes(e.n) && ok(r) && (r.pairId || !r.by || r.by === TAB_ID(st))) L.push([T, r, e]);
    })
  );
  return L;
}
REG("Handcuffs", {
  order: 5,
  // "Two Arms or Legs can be Restrained Together": two Arms or two Legs
  twoLimb: "pair",
  // "Can be used to shackle One Arm or Leg to something in the Environment to ensure they cannot Physical Change Position"
  // (r.env: moveHeld, positions.js; a forced move is blocked too)
  peUI: (st, r, j) => chk(`peApplied.${j}.env`, r.env, "Shackled to the Environment"),
  applied: {
    moveBlock(w, r) {
      if (r.env && !r.dis) return tabName(w) + " is shackled to the Environment (Handcuffs)";
    }
  },
  // "Equipped Protective Gear or Armor on Upper Limbs will prevent Handcuffs from being Placed or Worn" (the Arms)
  placeBlock(T) {
    return armsGuarded(T) ? "Armor or Protective Gear on their Arms prevents Handcuffs" : "";
  },
  equipBlock(st) {
    return armsGuarded(st) ? "Armor or Protective Gear on their Arms prevents Handcuffs" : "";
  }
});
// an equipped Armor Piece or Protective Gear covering an Arm (Handcuffs)
function armsGuarded(st) {
  return (
    !st.simpleCloth &&
    (st.clothes || []).some(
      c =>
        c.eq !== false &&
        (c.layer === "Armor" || (CLOTHES.find(y => y.n === c.name) || {}).group === "Protective Gear") &&
        Object.keys(c.parts || {}).some(p => /Arm/.test(p))
    )
  );
}
REG("Special Key", {
  // lock / unlock one paired piece you placed: locked, its Roll Strength doubles and it can't simply be taken off
  itemUI: (st, o, i) => {
    const L = keyTargets(st, o);
    return L.length
      ? `<label class="inline">${o.pairId ? "Paired with" : "Pairs with"} ${sel(
          `items.${i}.keyFor`,
          L.map(([T, r, e, own]) => [
            r.id,
            e.n + (own ? " (in their Inventory)" : " on " + tabName(T)) + (r.locked ? " (locked)" : "")
          ]),
          o.keyFor || L[0][1].id,
          'style="width:auto"'
        )}</label>`
      : `<span class="muted">${o.pairId ? "the piece it is Paired with isn't here" : "nothing of yours to lock"}</span>`;
  },
  use: {
    cost: { AP: 1 },
    run(st, o) {
      const L = keyTargets(st, o);
      const x = L.find(([T, r]) => r.id === o.keyFor) || L[0];
      if (!x) return false;
      const [T, , e, own] = x;
      let r = x[1];
      if (!o.pairId) {
        // one Key, one piece: each comes out of its stack
        const one = q => {
          if ((q.qty || 1) < 2) return q;
          q.qty--;
          const c = Object.assign(JSON.parse(JSON.stringify(q)), { id: uid(), qty: 1, eq: false });
          delete c.slot;
          st.items.push(c);
          return c;
        };
        if ((o.qty || 1) > 1) {
          const rest = one(o); // the Key used stays this one; the others go back as their own stack
          rest.qty = o.qty;
          o.qty = 1;
          delete rest.keyFor;
        }
        if (own) r = one(r);
        o.pairId = r.pairId = uid();
        o.keyFor = r.id;
      }
      r.locked = !r.locked;
      return own
        ? e.n + (r.locked ? " locked (it can't be Placed or Equipped until Unlocked)" : " unlocked")
        : e.n + " on " + tabName(T) + (r.locked ? " locked (Roll Strength ×2)" : " unlocked");
    }
  }
});
REG("Tape", {
  item: { tape: 1 },
  // "Can be used to restrain Two Limbs at Once": any two limbs (pick the second on the target's figure)
  twoLimb: "any",
  order: 5,
  // a taped Vibrator that is switched on goes off once a turn by itself
  always: {
    turnStart(st, notes) {
      (st.peApplied || []).forEach(r => {
        const e = BYKEY[r.key];
        if (r.taped && !r.off && !r.dis && e && VIBE[e.n] && !VIBE[e.n].auto)
          notes.push(e.n + " (taped): " + vibeGo(st, r, e.n));
      });
    }
  },
  // up to four applications on one body part: +25 Roll Strength each
  stack: 4,
  peStr: r => 25 * Math.max(1, r.stk | 0)
});
REG("Zip Tie", {
  order: 5,
  // "Two Arms or Legs can be Restrained Together": two Arms or two Legs
  twoLimb: "pair",
  // a failed Escape Roll cuts in: 2 Physical Damage to the limb it holds
  applied: {
    escapeFail(w, r) {
      const c = computeFor(w),
        p = c.parts.some(x => x.n === r.part) ? r.part : "Main Body";
      w.hp[p] = Math.max(0, c.hpOf(p) - 2);
      return "Zip Tie: " + p + " −2 HP";
    }
  }
});

// ---- Impact toys (held): on a landed Lewd Roll while used
const impactLand = f =>
  function (A, o, T, p) {
    if (T && p.type === "LEW" && toolUsed(o, p)) return f(A, o, T, p);
  };
REG("Paddle", { order: 5, landed: impactLand((A, o, T, p) => "Paddle: " + sensAs(T, p.zone || "NE", 10, "Paddle")) });
REG("Cane", { order: 5, landed: impactLand((A, o, T, p) => "Cane: " + sensAs(T, p.zone || "NE", 5, "Cane")) });
REG("Balanced Flogger", {
  order: 5,
  landed: impactLand((A, o, T) => {
    rollFx(T, "Balanced Flogger", { ALL: -5 }, 1);
    return "Balanced Flogger: −5 to all rolls for 1 turn";
  })
});
REG("Ball Handle Flogger", {
  order: 5,
  landed: impactLand((A, o, T) => {
    const n = Math.max(1, itemCount(A, "Ball Handle Flogger"));
    rollFx(T, "Ball Handle Flogger", { ALL: -2 }, n);
    return "Ball Handle Flogger: −2 to all rolls for " + n + " turn" + (n > 1 ? "s" : "");
  })
});
REG("Cat O' Nine Tails Flogger", {
  order: 5,
  landed: impactLand((A, o, T, p) => {
    rollFx(T, "Cat O' Nine Tails", { ALL: -30 }, 1);
    return "Cat O' Nine Tails: −30 to all rolls for 1 turn · " + sensAs(T, p.zone || "NE", -10, "Cat O' Nine Tails", 9);
  })
});
// the lasso is a Grapple Roll made with the piece in hand (user ruling 2026-12-26: "Initiated By Grapple"): landed on a Near character
// it binds the limb aimed at (peLand), on a Far one it pulls them Near. lassoRec: the slots its three records share
const lassoRec = {
  lasso: true, // advanced2.js pePayload / peLand
  tether: true,
  itemUI: () =>
    `<span class="tiny muted">Lasso: Grapple with it in hand. Near: binds a limb. Far: pulls them Near.</span>`,
  rangeOK: (st, o, key) =>
    key === "GRA" && st.roll.peUse === o.id && rollTargets().every(t => rangeBetween(st, t) !== "Distant")
};
REG("Leather Bullwhip", {
  order: 5,
  ...lassoRec,
  applied: {
    placed(w, r) {
      return peBindParts(w, r, { test: p => p === r.part });
    },
    removed(w, r) {
      return peFreeParts(w, r);
    }
  },
  // Lewd: three Sensitivity Rolls and −10 Offensive / Reactionary for 1 turn; Attack: a Sensitivity Roll at −20. Grapple:
  // the lasso (reg/item-followups.js).
  landed(A, o, T, p) {
    if (!T || !toolUsed(o, p)) return;
    if (p.type === "LEW") {
      rollFx(T, "Leather Bullwhip", { OFF: -10, REACT: -10 }, 1);
      return (
        "Leather Bullwhip: −10 Offensive and Reactionary for 1 turn · " +
        sensAs(T, p.zone || "NE", 0, "Leather Bullwhip", 3)
      );
    }
    if (p.type === "ATT") {
      if (armorTarget(T, p.part || "Main Body", p.armorPart))
        return "Leather Bullwhip: it struck an Armor Piece, no Sensitivity Roll";
      return "Leather Bullwhip: " + sensAs(T, "NE", -20, "Leather Bullwhip");
    }
  }
});

// ---- Ointments: placed with a Lewd Roll, up to three applications. Special Removal Condition: Cleanse / Purify (oilsOff, from
// their Spells) / 10 Turns Has Passed Since Applied (the wearer's turns, counted from the placing: r.at)
const OIL_TURNS = 10;
const isOil = r => (BYKEY[r.key] || {}).s === "Ointments";
const OIL_APPLIED = {
  placed(w, r) {
    r.at = w.cur.turn | 0;
  },
  turnStart(w, r, by, notes) {
    if (r.at == null || (w.cur.turn | 0) - r.at < OIL_TURNS) return;
    w.peApplied = (w.peApplied || []).filter(x => x !== r);
    notes.push(BYKEY[r.key].n + " wears off (" + OIL_TURNS + " Turns since it was applied)");
  }
};
// Cleanse / Purify on t: every Ointment on them is removed ("" or " · …")
function oilsOff(t) {
  const L = (t.peApplied || []).filter(isOil);
  if (!L.length) return "";
  t.peApplied = t.peApplied.filter(r => !L.includes(r));
  return " · " + L.map(r => BYKEY[r.key].n).join(", ") + " removed";
}
REG("Ylang Ylang Oil", {
  order: 5,
  stack: 3,
  applied: Object.assign(
    {
      mods(w, r) {
        const k = Math.max(1, r.stk | 0);
        if (r.disp) return [["SEN", noseyOn(w) ? 15 : 10, "Ylang Ylang Oil (dispersed)"]]; // Dispersion: All Sensitivity Rolls
        return [["SEN_" + peZone(r), 10 * k, "Ylang Ylang Oil" + (k > 1 ? " ×" + k : "")]].concat(
          noseyOn(w) ? [["SEN", 15, "Ylang Ylang Oil (Nosey Snout)"]] : []
        );
      }
    },
    OIL_APPLIED
  )
});
// Nosey Snout is more susceptible: Sandalwood Oil −15 Resistance, Lavender Oil −15 Escape and Struggle
REG("Sandalwood Oil", {
  order: 5,
  stack: 3,
  applied: Object.assign({ mods: w => (noseyOn(w) ? [["RES", -15, "Sandalwood Oil (Nosey Snout)"]] : []) }, OIL_APPLIED)
});
REG("Lavender Oil", {
  order: 5,
  stack: 3,
  applied: Object.assign(
    {
      mods: w =>
        noseyOn(w)
          ? [
              ["ESC", -15, "Lavender Oil (Nosey Snout)"],
              ["STR", -15, "Lavender Oil (Nosey Snout)"]
            ]
          : []
    },
    OIL_APPLIED
  )
});

// ---- Anal toys
REG("Anal Beads", {
  order: 5,
  // at Stage 5 every physical Offensive Roll of the wearer means an Ass Sensitivity Roll; pulling them out, one per stage
  applied: {
    offensiveRoll(w, r, by, key) {
      if ((r.stage | 0) >= 5 && ["ATT", "GRA", "LEW", "VIO"].includes(key))
        return " · Anal Beads: " + sensAs(w, "A", 0, "Anal Beads");
    },
    moved(w, r) {
      if ((r.stage | 0) >= 5) log("Anal Beads", sensAs(w, "A", 0, "Anal Beads (moving)"));
    },
    removed(w, r) {
      const n = r.stage | 0;
      if (n > 0) return "pulled out: " + sensAs(w, "A", 0, "Anal Beads", n);
    }
  }
});
REG("Crystal Butt Plug", {
  order: 5,
  // Mana Recovery flipped: each turn start they lose twice their MR (so the turn's MR leaves them at −MR)
  applied: {
    turnStart(w, r, by, notes) {
      const mr = computeFor(w).stats.MR | 0;
      if (mr > 0 && !(regRule(w, "dwUpgrades") && dwLockOf(w))) {
        w.cur.mm = Math.max(0, w.cur.mm - 2 * mr);
        notes.push("Crystal Butt Plug: MR flipped (−" + 2 * mr + " Mana)");
      }
    }
  }
});
// ---- Bridle: whoever wears it can be ridden as a Mount: Near them, 2 AP (the ability below, open to anybody Near a Mount). The Rider
// has the Carried effect (flags.bridle), so they go where the Mount goes; the Rider's own move takes the Mount along (companions).
// Each move of either costs +1 AP, both evade on a d10, and the Mount's Allies take −10 to Offensive and Resistance Rolls. The Mount can
// try to buck them off once per Turn (the row's button) against 50 + (Rider BPD − Mount BPD)
const bridleOf = t =>
  (t.peApplied || []).find(r => !r.dis && BYKEY[r.key] && BYKEY[r.key].n === "Bridle" && (!r.odMax || r.od > 0));
const bridleRider = t => TABS.find(r => r !== t && onBridle(r) && carriedBy(r) === t);
const bridlePair = (a, b) => bridleRider(a) === b || bridleRider(b) === a; // neither Challenges the other's move: they go together
const bridleStr = (rider, mount) => 50 + ((computeFor(rider).stats.BPD | 0) - (computeFor(mount).stats.BPD | 0));
// "A Super Giant Rider can only be Carried by Another Super Giant. The same is true of Super Mini Mounts."
function bridleWhy(mount, rider) {
  const sm = x => hasName(x, "Super Mini") || !!fxFlag(x, "miniMax"),
    sg = x => hasName(x, "Super Giant") || !!fxFlag(x, "bigMax");
  if (sg(rider) && !sg(mount)) return "Only another Super Giant can carry a Super Giant";
  if (sm(mount) && !sm(rider)) return "A Super Mini Mount can only carry another Super Mini";
  return "";
}
const bridleMounts = st =>
  fxNamed(st, "Carried")
    ? []
    : nearOf(st).filter(t => bridleOf(t) && !bridleRider(t) && carriedBy(t) !== st && nearReach(st, t));
// Trick Riding: "Characters riding on those who have 'Carry!' or a Bridle Equipped gain +10"
const trickRide = (st, on) => {
  const o = recOf(st, "Trick Riding");
  if (o) setCond(o, "Riding a Carry!", on);
};
function bridleOff(st, why) {
  const c = fxNamed(st, "Carried");
  if (!c || !c.flags.bridle) return "";
  const m = tabOf(c.flags.carriedBy);
  removeEffect(st, c.id);
  trickRide(st, false);
  (st.log = st.log || []).unshift({
    title: "Bridle",
    body: "No longer riding" + (m ? " " + tabName(m) : "") + ": " + why,
    turn: st.cur.turn,
    t: Date.now()
  });
  return tabName(st) + " is off " + (m ? tabName(m) : "the Mount");
}
REG("Bridle", {
  order: 5,
  orders: { "always.dice": 92 },
  worn: { gag: 1 },
  ability: {
    name: "Bridle (ride)",
    cost: () => (onBridle(ST) ? {} : { AP: 2 }),
    open: () => onBridle(ST) || bridleMounts(ST).length > 0,
    shown: () => onBridle(ST) || bridleMounts(ST).length > 0,
    ok: () => (onBridle(ST) || bridleMounts(ST).length ? "" : "nobody Near wears a Bridle to ride them by"),
    ui: () =>
      onBridle(ST)
        ? "<span>Get off " + esc(tabName(carriedBy(ST) || { id: { name: "the Mount" } })) + "</span>"
        : pickTab(bridleMounts(ST), "the Mount"),
    use: i => {
      if (onBridle(ST)) return bridleOff(ST, "got off");
      const t = bridleMounts(ST).find(x => TAB_ID(x) === (i && i.t)) || bridleMounts(ST)[0];
      if (!t) return false;
      const why = bridleWhy(t, ST);
      if (why) {
        note(why + ".");
        return false;
      }
      addEffect(ST, {
        name: "Carried",
        src: tabName(t),
        flags: { carriedBy: TAB_ID(t), bridle: 1 },
        note:
          "Riding " + tabName(t) + " by the Bridle: Evasion on a d10 for both; moving costs +1 AP and takes both along"
      });
      if (elevOf(ST) !== elevOf(t)) elevSet(ST, elevOf(t), "Bridle");
      trickRide(ST, true);
      return "Riding " + tabName(t) + " (Bound Roll Strength " + bridleStr(ST, t) + ")";
    }
  },
  peUI(st) {
    const r = bridleRider(st);
    return r ? `<span class="muted">Ridden by ${esc(tabName(r))} (Strength ${bridleStr(r, st)})</span>` : "";
  },
  peActions: {
    "Buck the Rider off": (st, r) => {
      const by = bridleRider(st);
      if (!by) {
        note("Nobody is riding them.");
        return "";
      }
      if (st.cur.inBattle && r.buck === st.cur.turn) {
        note("Once per Turn.");
        return "";
      }
      const need = bridleStr(by, st);
      st.roll._peEsc = 1;
      let t;
      try {
        t = escapeRoll("");
      } finally {
        delete st.roll._peEsc;
      }
      if (t == null) return "";
      r.buck = st.cur.turn;
      return t >= need
        ? "Escape " + t + " ≥ " + need + ": " + bridleOff(by, "bucked off")
        : "Escape " + t + " < " + need + ": " + tabName(by) + " holds on";
    }
  },
  always: {
    dice(st, D) {
      if (!(onBridle(st) || bridleRider(st)) || !(D.EVA > 10)) return;
      D.EVA = 10;
      D.why.bridle = "Bridle: Evasion of the Rider and the Mount on a d10";
    },
    mods(st) {
      const m = TABS.find(t => t !== st && isAlly(t, st) && bridleRider(t) && bridleRider(t) !== st);
      if (m)
        return [
          ["OFF", -10, "Bridle (" + tabName(m) + " is ridden)"],
          ["RES", -10, "Bridle (" + tabName(m) + " is ridden)"]
        ];
    },
    moveCost: (st, c) => (onBridle(st) || bridleRider(st) ? c + 1 : undefined),
    // "The Rider can force the Mount to transport them"
    companions(st) {
      const m = onBridle(st) && carriedBy(st),
        g = m && groupOf(st);
      if (!g || groupOf(m) === g) return;
      BC_VOLUNTARY++;
      try {
        placeInRaw(m, g.id);
      } finally {
        BC_VOLUNTARY--;
      }
      return tabName(m) + " is made to carry them there";
    },
    // the Bridle off or destroyed, the Mount Defeated or gone: no longer riding
    sync(st) {
      if (!onBridle(st)) return;
      const m = carriedBy(st),
        why = !m
          ? "the Mount is gone"
          : !bridleOf(m)
            ? "the Bridle came off"
            : defeatedNow(m)
              ? "the Mount is Defeated"
              : "";
      if (why) bridleOff(st, why);
    }
  }
});
// ---- Ointments of the Doc of 2026-12-24
const oilStk = (t, n) =>
  (t.peApplied || []).reduce((a, r) => a + ((BYKEY[r.key] || {}).n === n ? Math.max(1, r.stk | 0) : 0), 0);
// Clary Sage Oil: "Must make +1 Additional Resistance Roll against Impregnation" for each application
const pregExtra = t => oilStk(t, "Clary Sage Oil");
// Ginger Oil: "Prevents PP from being Reduced by Any Means"
const ppKept = t => oilStk(t, "Ginger Oil") > 0;
// an Orgasm's or Ejaculation's PP −800. Rose Oil: "PP Reduction by Orgasm or Ejaculation will Require +1 Additional Orgasm or
// Ejaculation" for each application (roseN on it: how many so far)
function ppCut(t) {
  if (ppKept(t)) return;
  const L = (t.peApplied || []).filter(r => (BYKEY[r.key] || {}).n === "Rose Oil");
  if (L.length) {
    const r = L[0],
      n = oilStk(t, "Rose Oil");
    r.roseN = (r.roseN | 0) + 1;
    if (r.roseN <= n) {
      bcLog(t, "Rose Oil", "PP isn't Reduced: " + (n + 1 - r.roseN) + " more Orgasm or Ejaculation needed");
      return;
    }
    r.roseN = 0;
  }
  t.cur.pp = Math.max(0, t.cur.pp - 800);
}
["Clary Sage Oil", "Rose Oil", "Jasmine Oil", "Neroli Oil"].forEach(n =>
  REG(n, { order: 5, stack: 3, applied: Object.assign({}, OIL_APPLIED) })
);
REG("Ginger Oil", {
  order: 5,
  applied: Object.assign({}, OIL_APPLIED, {
    // whatever lowered the PP since the last look (r.pp0), it goes back; a Rest resets it, and so may Blurred Horizon
    sync(w, r) {
      if (!w.cur.blur && r.pp0 != null && (w.cur.pp | 0) < r.pp0) w.cur.pp = r.pp0;
      r.pp0 = w.cur.pp | 0;
    },
    rest(w, r) {
      delete r.pp0;
    }
  })
});
