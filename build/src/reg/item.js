// ======================= REGISTRY: ITEMS (Item registry plan, phases 1–6, and follow-ups) =======================
// One record per Item, like the other books. Item records run once per equipped copy (o = that copy); Pacification
// Equipment placed on someone runs its `applied` slots on the wearer. Slots only Items have:
//   item: {weapon, shield, mode, found}  what the shared code asks about an Item (instead of its name)
//   proficiency: [proficient, skill issue]  its row in Item Proficiency (advanced.js IP_CATS is filled from these)
//   use: {cost, consume, run(st, o, i)}  an Active Item's Use button;  equip / unequip / dropped (st, o): state changes
//   itemUI (st, o, i): extra controls on its card and in the Items widget;  applied: {slot(wearer, r, placer, …)}
REG("Medical Mending", {
  proficiency: [
    "Medical Supplies they apply also restore 5% of the recipient's Max Total HP to that body part (Main Body for Pills).",
    "Medical Supplies they apply inflict True Damage equal to 5% of the recipient's Max Total HP instead."
  ]
});
// Rad Wheels (Roller Skates, Skateboard, Kick Scooter): "All Rad Wheels give a +1 AP for Movement": while one is in use (Roller Skates
// equipped, Riding the Skateboard, the Kick Scooter equipped) each change of Position costs 1 AP less, read as Magnetic Rise's
// "+1 AP for Position Change" and the Jetpack's +2; only one Rad Wheels counts
const wheelOn = (st, x) =>
  BYKEY[x.key] &&
  ((/^(Roller Skates|Kick Scooter)$/.test(BYKEY[x.key].n) && itemActive(x)) ||
    (BYKEY[x.key].n === "Skateboard" && !!(x.c || {})["Riding (+6 EVA)"]));
function wheelMove(st, o, c) {
  return (st.items || []).find(x => wheelOn(st, x)) === o ? Math.max(0, c - 1) : c;
}
// Roller Skates: not with Footwear or Jet Boots; hit by an Attack after an Evasion Roll in the bottom 20%: Knock Down
REG("Roller Skates", {
  order: 30,
  moveCost(st, o, c) {
    return wheelMove(st, o, c);
  },
  equipBlock(st) {
    return itemsNamed(st, "Footwear").length || itemsNamed(st, "Jet Boots").length
      ? "Roller Skates can't be worn with Footwear or Jet Boots"
      : clawFeetBlock(st, "Roller Skates");
  },
  struck(T, o, A, p, dealt) {
    if (p.type !== "ATT" || !p.evaBot || immuneTo(T, "Knock Down") || T.status.some(s => s.name === "Knock Down"))
      return;
    T.status.push({ name: "Knock Down", turns: (STATUS["Knock Down"] || {}).turns ?? null });
    statusHook(T, "Knock Down");
    return "Roller Skates: a bottom-20% Evasion and hit: Knock Down";
  }
});
// a Shield takes a hit (a won Shield Roll, or Block redirecting to it): its Damage Negation dice (Weight × 12; Fulgur bypasses it) come off,
// the rest wears its OD down (Attacks and Spells only), and past its OD it breaks but still protects. A quarter passes on (the user's rulings,
// 2026-11-05): on an Arm with Lower Arm Armor, the armor takes it (its own die, SP first, then CD; no other Damage Negation) and the Arm takes
// a quarter of that as on any armor hit, of the damage past its CD too; with no armor, the limb takes it. Either way the limb's share then meets
// the other dice and reductions. On Accept, res gets {limb, q, armored} and the caller's damage steps finish the limb's share.
// the limb a Shield is on, and its Lower Arm clothing part when that limb is an Arm
function shieldLimb(o) {
  const c = computeFor(ST);
  if (!o.slot) heldAssign(ST, o, c);
  const limb =
    slotParts(o.slot).find(x => c.parts.some(q => q.n === x)) || (c.parts.find(x => /Arm/.test(x.n)) || {}).n;
  return { limb, lap: limb && /Arm/.test(limb) ? (/Left/.test(limb) ? "L" : "R") + " Lower Arm" : "" };
}
function shieldDropAt0(st, o) {
  if (!st.items.includes(o)) return "";
  o.dropped = true;
  o.eq = false;
  itemEvent(st, o, "dropped");
  return "the Shield is dropped";
}
// its Damage Negation die (Weight × 12; Item Proficiency doubles or halves it)
function shieldDie(o) {
  const ip = itemProps(BYKEY[o.key], o),
    pf = ipState(ST, o);
  let dnD = o.dnOff ? 0 : ip.dn | 0; // dnOff: Disabled by a Pointed Weapon (Deadly Shape)
  if (pf.pro.has("Shield Bearer")) dnD *= 2;
  if (pf.bad.has("Shield Bearer")) dnD = fl(dnD / 2);
  return dnD;
}
// Shield Mastery: the attacker's roll in the bottom 20% (Dedicated Warrior ~Defense~: 40%) does no damage
const smBot = (st, p) =>
  hasName(st, "Shield Mastery") && (p.bot || pctOf(p) <= (dwFor(st, "Shield Mastery") ? 0.4 : 0.2));
// dub: a Dubious Shield (Scavenger): "incapable of Negating Damage like a real Shield", its OD the rolled one, and Fulgur's Full
// Damage to both it and its Limb unless it is Imbued with Fulgur (o.fulgImb)
function shieldTake(o, p, res, dub) {
  const ip = itemProps(BYKEY[o.key], o);
  if (p) p.shieldNeg = 1; // its Status Effects the Shield Negates (statusNeg, reg/shared.js)
  if (malphasOn(ST)) return "blocked with " + itemName(o) + " (Malphas: it can't be Bypassed or Damaged)";
  const dnD0 = dub ? 0 : shieldDie(o),
    dnD = dsNoDN(p) ? 0 : dnD0; // Deadly Shape (reg/mods-items.js)
  // Shield Mastery: an attacker's roll in the bottom 20% does no damage to the Shield
  if (!dub && smBot(ST, p)) return "blocked with " + itemName(o) + " (Shield Mastery: their low roll does no damage)";
  // Armory Creation: a Materialized Shield imbued with an Elemental Negates Any Damage from the Same Elemental
  // (and any Shield Imbued with every Elemental of the Attack)
  const ep = itemElemProof(ST, o, p);
  if (ep) return "blocked with " + itemName(o) + " (" + ep + ")";
  const fulgur = (p.imbue || []).some(n => /^Fulgur/.test(n)) && !(dub && o.fulgImb);
  const dn = dnD && !fulgur && dnOn() ? dnRoll("shield", dnD) * (fxFlag(ST, "cxShieldDN") ? 2 : 1) : 0, // Turtle (The Art of War)
    d = Math.max(0, (p.dmg | 0) - dn),
    out = [];
  if (dnD0 && !fulgur) dsMeet(p, { o });
  dsClash(p, dn);
  dnNote(itemName(o), Math.min(dn, p.dmg | 0));
  if (dn) out.push("Damage Negation d" + dnD + " = " + dn + dnTag("shield"));
  if (fulgur && dnD) out.push("Fulgur bypasses its Damage Negation");
  // Anima: "Anima Shields are Invulnerable. They Cost 5 Max HP for Every Attack they endure" (Defense Shatter still bypasses it)
  const animaShd = !dub && !!ST.cur.anima && !p.shatter;
  if (animaShd && (p.type === "ATT" || p.type === "SPELL")) out.push(animaMaxHP(ST, 5, "Anima Shield: Invulnerable"));
  else if ((d > 0 || p.shatter) && (p.type === "ATT" || p.type === "SPELL")) {
    const mx = dub ? o.odMax | 0 || o.od | 0 : ip.od || 0,
      cur = o.od ?? mx,
      idl = idealItemHit(o, d, p); // Tsukumogami · Ideal (reg/mods-tsuku.js)
    if (idl.txt) out.push(idl.txt);
    o.od = p.shatter ? 0 : Math.max(0, cur - idl.d * guardX(p)); // Defense Shatter: 0 OD; Horny · Spiral: ×2 to Shields
    if (p.shatter) out.push("Defense Shatter");
    out.push("Shield OD " + cur + " → " + o.od);
    if (mx && o.od <= 0) {
      ST.items.splice(ST.items.indexOf(o), 1);
      out.push("the Shield breaks (it still protects this time)");
    }
  }
  // a quarter passes on (Fulgur: the full damage), and the Shield stays held unless the limb reaches 0 HP
  const { limb, lap } = shieldLimb(o),
    q = fulgur ? d : fl(d / 4);
  let share = q,
    tag = fulgur ? " (Fulgur: full damage)" : " (¼)",
    armored = false;
  if (lap && q > 0 && armorAt(ST, lap)) {
    HIT_FROM = p;
    try {
      const h = armorHit(p, lap, q);
      out.push((fulgur ? q : "¼ = " + q) + " to " + lap + ": " + h.txt);
      share = h.body;
      tag = " (¼ through the armor)";
      armored = true;
    } finally {
      HIT_FROM = null;
    }
  }
  if (limb && share > 0) {
    if (res) {
      res.limb = limb;
      res.q = share;
      res.armored = armored;
      out.push(share + tag + " to " + limb);
    } else {
      const c = computeFor(ST),
        v = limbShare(p, limb, share);
      ST.hp[limb] = Math.max(0, c.hpOf(limb) - v.d);
      out.push(share + tag + " to " + limb + (v.txt ? ": " + v.txt : "") + ": " + limb + " −" + v.d);
      if (ST.hp[limb] <= 0) {
        const dr = shieldDropAt0(ST, o);
        if (dr) out.push(dr);
      }
    }
  }
  return "blocked with " + itemName(o) + (out.length ? ": " + out.join(", ") : "");
}
// the Shield that meets a roll: the one held on the body part it aims at, else the first
const shieldFor = p => {
  const L = ST.items.filter(x => itemActive(x) && itemIs(x, "shield") && heldReady(x));
  return L.find(x => slotParts(x.slot).includes(p && p.part)) || L[0];
};
REG("Shield Bearer", {
  order: 5,
  // equipped, it adds the Shield roll (d100) to the roll types; Block can send a hit to it (blockTake)
  item: {
    shield: 1,
    blockTake: (o, p, res) => shieldTake(o, p, res),
    blockDie: (o, p) => ((p.imbue || []).some(n => /^Fulgur/.test(n)) || smBot(ST, p) ? 0 : shieldDie(o))
  },
  proficiency: ["Shield Damage Negation is doubled.", "Shield Damage Negation is halved (rounded down)."],
  // against any Offensive Roll (not Rune Trap / Devious Trap): a Shield Roll (d100). Won, the Shield takes the hit (shieldTake)
  // once per attack (p.tried)
  reaction: {
    has: () =>
      !noEvil(ST, "Understanding") && ST.items.some(o => o.eq && !o.dropped && itemIs(o, "shield") && heldReady(o)),
    when: p =>
      (OFFR.includes(p.type) || p.type === "SPELL") &&
      p.type !== "CUR" && // Roll Order: Curse | Resistance (Doc of 2026-11-21)
      !["Rune Trap", "Devious Trap"].includes(p.sr) &&
      (!(p.pierce && p.pierce.length) || malphasOn(ST)) &&
      !p.noShield && // held by Stop: no Shield against it when released
      !(p.tried || []).some(x => /^Shield/.test(x)),
    roll: "SHD",
    label: "Shield (d100)",
    win: p => {
      const o = shieldFor(p);
      return o ? shieldTake(o, p) : "";
    }
  }
});
// Scavenger's Something Edible: the d60 Roll Table and what each Effect does (the Full Effect Table). Positive is the Effect that
// helps the eater: HP / Mana restored, PP and Corruption down, Damage Received down, a Status Effect removed (assumed ruling,
// RULES-FOR-CLARIFICATION.md). 1 ~ 23 are multiplied by the d5; the Elementals (24 ~ 37) are given or removed for the Turns;
// Damage Negation has no amount in the table: ±4 to Physical and Spell Damage Negation, as the rolls around it (RULES-FOR-CLARIFICATION.md)
const DUB_FX = [
  "HP",
  "Mana",
  "PP",
  "WC",
  "Corruption",
  "BPD",
  "SP",
  "BPD Received",
  "SP Received",
  "Attack",
  "Lewd",
  "Curse",
  "Grapple",
  "Violate",
  "Evasion",
  "Escape",
  "Struggle",
  "Resistance",
  "Sensitivity",
  "Barrier",
  "Chastity Barrier",
  "Shield",
  "Damage Negation",
  "Pure Incendium",
  "Pure Fulgur",
  "Pure Glacialis",
  "Pure Terra",
  "Pure Ventus",
  "Pure Nympha",
  "Sacratus",
  "Corrupted Incendium",
  "Corrupted Fulgur",
  "Corrupted Glacialis",
  "Corrupted Terra",
  "Corrupted Ventus",
  "Corrupted Nympha",
  "Malignus",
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
  "Mindbreak",
  "Bleed",
  "Concussed",
  "Broken",
  "Severed",
  "Knock Down",
  "Heartache",
  "Stunted",
  "Vulnerable",
  "Weakness"
];
// the stat or roll and amount of Effects 4 ~ 23 (sign: −1 = lower is positive)
const DUB_MOD = {
  4: ["WC", 6],
  5: ["CORR", 5, -1],
  6: ["BPD", 4],
  7: ["SD", 4],
  8: ["PDR", 10, -1],
  9: ["SDR", 10, -1],
  10: ["ATT", 4],
  11: ["LEW", 4],
  12: ["CUR", 4],
  13: ["GRA", 4],
  14: ["VIO", 4],
  15: ["EVA", 4],
  16: ["ESC", 4],
  17: ["STR", 4],
  18: ["RES", 4],
  19: ["SEN", 4],
  20: ["BAR", 4],
  21: ["CHA", 4],
  22: ["SHD", 4],
  23: [["PDN", "SDN"], 4] // Damage Negation, Physical and Spell
};
// by: who held it (Foras: Doubled for the Summoner and their Allies)
function dubApply(st, D, by) {
  const F = forasX(by || st),
    n = DUB_FX[D.e - 1] || "?",
    m = D.e <= 23 ? D.m || 1 : 1,
    s = D.pos ? 1 : -1;
  if (D.e <= 3)
    return consApply(
      by || st,
      { fx: ["HP", "MM", "PP"][D.e - 1], sign: (D.e === 3 ? -s : s) > 0 ? "+" : "-", x: m },
      st
    );
  const M = DUB_MOD[D.e];
  if (M) {
    const v = s * (M[2] || 1) * M[1] * m * F;
    addEffect(st, {
      name: "Dubious Consumable: " + n,
      src: "Scavenger",
      turns: D.d * F,
      mods: Object.fromEntries([].concat(M[0]).map(k => [k, v]))
    });
    return n + " " + (v > 0 ? "+" : "−") + Math.abs(v) + " for " + D.d * F + " turns";
  }
  // 24 ~ 37: "Gives or Removes 1 Pure or Corrupted Elemental" for its d5 Turns (the Consumables' Lingering Elemental, apoApply)
  if (D.e >= 24 && D.e <= 37)
    return apoApply(
      st,
      {
        fx: "elem",
        sign: D.pos ? "+" : "-",
        fxArg: n.replace(/^(Pure|Corrupted) (\w+)$/, "$2: $1"),
        src: "Consumable"
      },
      st,
      (D.d | 0 || 1) * F
    );
  if (D.pos) return dropStatus(st, [n]).length ? n + " removed" : "no " + n + " to remove";
  if (immuneTo(st, n)) return "immune to " + n;
  // Consumed Status Effects behave differently (Frigid / Chilled halve all, Bleed / Brittle all parts …): as Apothecary's
  const r = apoStatus(st, n, F);
  if (r) return r;
  if (!st.status.some(x => x.name === n)) st.status.push({ name: n, turns: foraTurns(n, F) });
  statusHook(st, n);
  return n + " inflicted";
}
const junkOn = (st, j) => (st.items || []).filter(o => o.junk === j && !o.dropped);
// Apothecary's Vial (o.vial): "To use a Concoction, it must be Equipped and the Character must spend 1 AP": drunk, fed to an Ally,
// forced down a Near Opponent's throat with a Violate Roll (forceSend), or applied to an Item (o.coatOn: its coat lasts the
// Concoction's Lingering Turns, and every Successful Action with it that involves Physical Contact applies the Concoction to the
// Targeted Character: always.landed below). The Vial is used up (the maker's Apothecary keeps it as lastVial for the Mastery refill)
function vialUse(st, o) {
  if (o.dryUp) return "it does nothing (Desertification)";
  const f = o.vial,
    by = tabOf(f.by) || st,
    rec = soulRec(by, "Apothecary");
  const c = o.coatOn && st.items.find(x => x.id === o.coatOn);
  let out;
  if (c) {
    c.coat = { f, left: f.lt | 0 || 1 };
    out = itemName(c) + " coated with the Concoction (" + c.coat.left + " Turn" + (c.coat.left > 1 ? "s" : "") + ")";
  } else {
    const t = useTarget(st, o);
    const fh = Object.assign({}, f, { foras: forasX(st) }); // Foras: held by the Summoner or an Ally
    if (isFoe(st, t)) out = forceSend(st, t, Object.assign({ k: "apo" }, fh), "Force-feed a Concoction", true);
    else
      out =
        (t === st ? "drunk" : "fed to " + tabName(t)) +
        (f.milk ? " (with Milk: ×2)" : "") +
        ": " +
        apoDrink(by, fh, t) +
        tribute(t, st);
    if (out === false) return false;
  }
  if (rec) rec.lastVial = f;
  return out;
}
// Challenge Badge (a Self-Imposed Challenge): once Equipped it can't be Removed or interacted with (the unequip is refused, takeBlock,
// never aimed at). Each Badge's Restriction: Stay Pure (a Virginity lost while it is worn: Max MM −20% Oral, −40% Ass, −60% Pussy /
// Cock, each loss a factor on what is left), Hot & Bothered (no Pleasure decrease outside battle until a Rest), Bred (Impregnation:
// Defeated for good), Forever Marked (Lewd Curses can't be Removed), Broken Forevermore (a Chastity Barrier that has degraded can't be
// Repaired), Squirm (an Extra Sensitivity Roll Penalty of Any Amount on the Body Part picked)
const BADGES = ["Stay Pure", "Hot & Bothered", "Bred", "Forever Marked", "Broken Forevermore", "Squirm"];
const isBadge = o => !!o && !!BYKEY[o.key] && BYKEY[o.key].n === "Challenge Badge";
const badgesOf = st => (st.items || []).filter(o => isBadge(o) && o.eq && !o.dropped);
const badgeOn = (st, n) => !!st && badgesOf(st).some(o => BADGES[o.tier | 0] === n);
const VIRG_LOST = {
  "Popped Throat Barrier": ["Oral", 20],
  "Forbidden Pleasure": ["Ass", 40],
  "Deflowered": ["Pussy", 60],
  "Stud": ["Cock", 60]
};
const SQUIRM_Z = [
  ["O", "Oral"],
  ["P", "Pussy"],
  ["A", "Ass"],
  ["CK", "Cock"],
  ["B", "Breasts"],
  ["N", "Nipples"],
  ["CT", "Clit"],
  ["NE", "Non-Erotic"]
];
REG("Challenge Badge", {
  order: 30,
  item: { noAim: (st, o) => !!o.eq },
  itemUI: (st, o, i) => {
    const b = BADGES[o.tier | 0];
    if (b === "Squirm") {
      // Hide unavailable zones and leave an old choice inactive. GK
      const zones = SQUIRM_Z.filter(([z]) => zoneAvailable(st, z)),
        zone = zones.some(([z]) => z === o.sqZone) ? o.sqZone : "";
      return (
        `<label class="inline">Squirm on ${sel(`items.${i}.sqZone`, [["", "— pick —"]].concat(zones), zone, 'style="width:auto"')}</label>` +
        `<label class="inline">penalty ${num(`items.${i}.sqPen`, o.sqPen | 0, "xs")}</label>`
      );
    }
    if (b === "Stay Pure" && (o.vLost || []).length)
      return `<span class="tiny muted">Max MM lost to: ${esc(o.vLost.map(n => VIRG_LOST[n][0] + " " + VIRG_LOST[n][1] + "%").join(", "))}</span>`;
    return "";
  },
  // Stay Pure: the Virginities lost after it was Equipped (o.vBase: those already lost then). A Virginity is lost when its
  // Characteristic says so, and, for a character without one, when that hole is taken completely (Penetration Stage 5, as for the
  // Characteristics: shared.js virginSwap) or their Cock takes one (landed)
  sync(st, o) {
    if (!o.eq || BADGES[o.tier | 0] !== "Stay Pure") return;
    const now = st.chars
      .filter(x => x.on !== false && BYKEY[x.key] && VIRG_LOST[BYKEY[x.key].n])
      .map(x => BYKEY[x.key].n);
    Object.values(VIRGIN_SWAP).forEach(([h, n]) => {
      if (((st.pen || {})[h] | 0) >= 5 && !now.includes(n)) now.push(n);
    });
    if (o.vCock && !now.includes("Stud")) now.push("Stud");
    if (!o.vBase) {
      o.vBase = now;
      o.vLost = [];
      return;
    }
    now.forEach(n => {
      if (o.vBase.includes(n) || (o.vLost || []).includes(n)) return;
      (o.vLost = o.vLost || []).push(n);
      (st.log = st.log || []).unshift({
        title: "Stay Pure (Challenge Badge)",
        body: VIRG_LOST[n][0] + " Virginity lost: Max MM −" + VIRG_LOST[n][1] + "% for good",
        turn: st.cur.turn,
        t: Date.now()
      });
    });
  },
  landed(A, o, T, p) {
    if (!o.eq || BADGES[o.tier | 0] !== "Stay Pure" || o.vCock) return;
    if (cockTaken(T, p)) o.vCock = 1;
  },
  mods(st, o) {
    if (!o.eq) return;
    const b = BADGES[o.tier | 0],
      L = [];
    if (b === "Stay Pure" && (o.vLost || []).length) {
      const f = o.vLost.reduce((m, n) => m * (1 - VIRG_LOST[n][1] / 100), 1);
      L.push([
        "MM*",
        f,
        "Stay Pure: Max MM ×" + Math.round(f * 100) / 100 + " (" + o.vLost.map(n => VIRG_LOST[n][0]).join(", ") + ")"
      ]);
    }
    // Ignore a saved Breast penalty until that zone is available again. GK
    if (b === "Squirm" && o.sqZone && zoneAvailable(st, o.sqZone) && Math.abs(+o.sqPen || 0))
      L.push(["SEN_" + o.sqZone, -Math.abs(+o.sqPen | 0), "Squirm (Challenge Badge)"]);
    return L;
  },
  // Bred: Impregnation is a Permanent Defeat
  defeatAt(st, o) {
    if (
      o.eq &&
      BADGES[o.tier | 0] === "Bred" &&
      (st.status.some(s => s.name === "Pregnant") || (st.preg && (st.preg.stage | 0) > 0))
    )
      return "yes";
  }
});
REG("Something of Note", {
  order: 5,
  orders: { "always.block": 5.03 },
  // a Vial Destroyed by an Attack while in the possession of a Character spills: its Concoction is applied to them
  destroyed(st, o) {
    if (o.goop && o.goop.stuck) {
      const l = o.goop.stuck,
        i = st.items.indexOf(o);
      if (i >= 0) st.items.splice(i, 1);
      if (((st.boundBy || {})[l] || {}).glob === o.id) {
        st.bound[l] = false;
        if (st.boundStr) delete st.boundStr[l];
        delete st.boundBy[l];
      }
      return "the Clingy Glob is Destroyed: the " + l + " is freed";
    }
    if (!o.vial) return;
    const by = tabOf(o.vial.by) || st,
      i = st.items.indexOf(o);
    if (i >= 0) st.items.splice(i, 1);
    return "the Vial spills on " + tabName(st) + ": " + apoDrink(by, o.vial, st);
  },
  always: {
    // a coated Item: a Successful Physical Action with it applies the Concoction to the Targeted Character
    landed(A, T, p) {
      if (!T || !hitIsPhys(p)) return;
      const R = A.roll || {},
        c = (A.items || []).find(x => x.coat && !x.dropped && (x.id === R.weapon || x.id === R.srItem));
      if (!c) return;
      return "Concoction on " + itemName(c) + ": " + apoDrink(tabOf(c.coat.f.by) || A, c.coat.f, T);
    },
    // Junk: Unnecessarily Big halves WC (rounded down)
    mods(st) {
      if (junkOn(st, "Unnecessarily Big").length) return [["WC/", 2, "Junk: Unnecessarily Big"]];
    },
    // Horribly Smelly: 2 True Damage to the Head every turn; a coated Item's Concoction lasts its Turns
    turnStart(st, notes) {
      for (const c of st.items || [])
        if (c.coat && --c.coat.left <= 0) {
          delete c.coat;
          notes.push(itemName(c) + ": the Concoction on it is unusable now");
        }
      const n = junkOn(st, "Horribly Smelly").length,
        c = computeFor(st);
      if (!n || !c.parts.some(p => p.n === "Head")) return;
      st.hp.Head = Math.max(0, c.hpOf("Head") - 2 * n);
      notes.push("Junk (Horribly Smelly): " + 2 * n + " True Damage to the Head");
    },
    // Cursed: All Opponents can use 100 Sided Dice Curse Rolls against them
    diceAgainst(st, a, key, A, dice) {
      if (key !== "CUR" || !junkOn(st, "Cursed").length || (A && isAlly(A, st)) || (a[0] || dice) >= 100) return a;
      return [100, "Junk (Cursed): d100 Curse Rolls against " + tabName(st)];
    },
    // Jagged: a guaranteed Bleed on the Body Part it is Equipped to (not if they are Immune)
    sync(st) {
      for (const o of junkOn(st, "Jagged")) {
        if (!o.eq || !o.slot || immuneTo(st, "Bleed") || st.status.some(x => x.name === "Bleed" && x.part === o.slot))
          continue;
        st.status.push({ name: "Bleed", turns: (STATUS.Bleed || {}).turns ?? null, part: o.slot, dmg: 2 });
      }
    },
    // Something Sturdy: Any Limb Equipped with a Dubious Shield cannot be used to perform Offensive Rolls
    block(st) {
      if (!OFFR.includes(st.roll.type)) return;
      const p = st.roll.part || "",
        o = p && (st.items || []).find(x => x.dubShield && x.eq && !x.dropped && x.slot === p);
      if (o) return ["Dubious Shield", "the " + p + " holds a Dubious Shield: no Offensive Rolls with it"];
    }
  },
  // its owner picks how it is equipped (Held / Wearable / Insertable, sonControls); a worn one shows up as a linked
  // clothing piece (sonSync); Scavenge hands out found things as one
  item: { mode: 1, found: "other" },
  // Something Sturdy: a Dubious Shield (o.dubShield). Against Any Offensive Roll (not a Curse, as the Shield; not Rune Trap or
  // Devious Trap): an Additional Shield Roll on a d100. Won, it blocks the roll (shieldTake, dub): no Damage Negation; its OD
  // worn down by Spells and Physical Attacks, broken past it but still protecting; a Quarter (Rounded Down) to its Limb (Lower
  // Arm Armor first), Fulgur's Full Damage unless it is Imbued with Fulgur; dropped only at 0 HP on that Limb
  reaction: {
    has: () => ST.items.some(o => o.dubShield && o.eq && !o.dropped),
    when: p =>
      (OFFR.includes(p.type) || p.type === "SPELL") &&
      p.type !== "CUR" &&
      !["Rune Trap", "Devious Trap"].includes(p.sr) &&
      (!(p.pierce && p.pierce.length) || malphasOn(ST)) &&
      !p.noShield &&
      !(p.tried || []).some(x => /^Something of Note/.test(x)),
    roll: "SHD",
    label: "Dubious Shield (d100)",
    win: p => {
      const L = ST.items.filter(o => o.dubShield && o.eq && !o.dropped),
        o = L.find(x => slotParts(x.slot).includes(p && p.part)) || L[0];
      return o ? shieldTake(o, p, null, true) : "";
    }
  },
  // Scavenger's Dubious Consumable (o.dubious, scavenge): Stuff your Mouth for 1 AP; the rolled effect (dubApply) lasts its d5
  // turns, and then the Consumable is permanently gone. Opponents can be force fed with a Violate Roll (forceSend)
  // a Miracle Egg (Bountiful): whoever carries it can eat it
  itemUI: (st, o, i) =>
    o.label === "Miracle Egg"
      ? '<button class="sm" data-a="bcEgg">Eat the Miracle Egg</button>'
      : o.goop && !o.goop.stuck
        ? goopUI(st, o, i)
        : o.vial
          ? targetPick(st, o, i, "Drink / feed", "Violate") +
            (o.coatOn !== undefined || st.items.some(x => x !== o && !x.vial && !x.dropped)
              ? `<label class="inline">or coat ${sel(`items.${i}.coatOn`, [["", "— no Item —"]].concat(st.items.filter(x => x !== o && !x.vial && !x.dropped).map(x => [x.id, itemName(x)])), o.coatOn || "", 'style="width:auto"')}</label>`
              : "")
          : o.dubious
            ? targetPick(st, o, i, "Feed", "Violate", true)
            : o.dubShield
              ? chk(`items.${i}.fulgImb`, o.fulgImb, "Imbued with Fulgur (not bypassed by Fulgur)")
              : "",
  use: {
    avail: o => !!o.dubious || !!o.vial || (!!o.goop && !o.goop.stuck && !o.goop.out),
    cost: o => (o.goop ? goopCost(o) : { AP: 1 }),
    // a goop Item is used up when the Trap is Dropped or the Glob thrown (the Rope stays in hand)
    consume: o => !o.goop || !!o.goop.gone || !!o.goop.thrown,
    run(st, o) {
      if (o.goop) return goopUse(st, o);
      if (o.vial) return vialUse(st, o);
      const D = o.dubious,
        t = useTarget(st, o);
      if (isFoe(st, t)) return forceSend(st, t, { k: "dub", D }, "Force-feed " + itemName(o), false);
      return (
        "eaten: effect " +
        D.e +
        " (" +
        (DUB_FX[D.e - 1] || "?") +
        (D.e <= 23 ? " ×" + D.m : "") +
        ", " +
        (D.pos ? "positive" : "negative") +
        "): " +
        dubApply(st, D)
      );
    }
  }
});
// Weapon User's Era / Effective Distance (t2: Melee · Antiquated, Modern, Energy, then Ranged ·): Antiquated +2 SP per Attack
// that deals damage, Modern ignores 5 Damage Negation, Energy +5 Attack (data); Ranged reaches any range, −10 against Near,
// and against Distant unless the Character has Sharpshooter, which instead gives +10 against Far and Distant. A copy counts
// when it is the Attack's weapon, or for "Unarmed / all EPD" (every equipped weapon adds its EPD then).
const wpnOn = (st, o, key) =>
  key === "ATT" &&
  !st.roll.type.startsWith("SPELL:") &&
  (!st.roll.weapon || st.roll.weapon === o.id) &&
  !adUnwilling(st); // Armed & Dangerous: never uses a Weapon
const wpnEra = o => ["Antiquated", "Modern", "Energy"][(o.tier2 | 0) % 3],
  wpnRanged = o => (o.tier2 | 0) >= 3;
// a Weapon's chosen Physical Status Effect (Knock Down needs a Two-Handed one); proficient: any; skill issue: none
const wpnTwoHanded = o => /^Two-Handed/.test((tierOf(BYKEY[o.key], o, 1) || [""])[0] || "");
REG("Weapon User", {
  order: 30,
  itemUI: (st, o, i) =>
    `<label class="inline">Status Effect ${sel(`items.${i}.pstat`, [["", "— none —"]].concat(PHYS_ST.filter(n => n !== "Knock Down" || wpnTwoHanded(o)).map(n => [n, n])), o.pstat || "", 'style="width:auto"')}</label>`,
  physStatus(st, o, L, key) {
    if (!o.eq || !wpnOn(st, o, key) || (st.roll.weapon && st.roll.weapon !== o.id)) return;
    const pf = ipState(st, o);
    if (pf.bad.has("Weapon User")) return;
    if (o.armory && !pf.pro.has("Weapon User")) return;
    const ok = n => n !== "Knock Down" || wpnTwoHanded(o);
    const L2 = (pf.pro.has("Weapon User") ? PHYS_ST : o.pstat ? [o.pstat] : []).filter(ok);
    return L.concat(L2.map(n => ({ n, src: itemName(o) })));
  },
  // equipped, it is a weapon for Attacks (EPD, the Weapon picker, Disposable Weapon); Scavenge's Dubious Weapon is one
  item: { weapon: 1, found: "weapon" },
  rangeOK(st, o, key) {
    return wpnOn(st, o, key) && wpnRanged(o);
  },
  rangeMod(st, o, v, key, T) {
    if (!wpnOn(st, o, key) || !wpnRanged(o)) return;
    const at = r => T.some(t => rangeBetween(st, t) === r),
      ss = anyRangeOn(st);
    if (at("Near")) return v - 10;
    if (at("Distant") && !ss) return v - 10;
    if (ss && (at("Far") || at("Distant"))) return v + 10;
  },
  send(st, o, P) {
    if (P.type !== "ATT" || !wpnOn(st, o, "ATT")) return;
    const era = wpnEra(o);
    if (era === "Modern") P.dnPierce = 5;
    if (era === "Antiquated" && !P.antiq) P.antiq = o.id;
  },
  landed(A, o, T, p, dealt) {
    if (p.antiq !== o.id || !(dealt > 0)) return;
    const mx = computeFor(A).stats.SP,
      b = A.cur.sp | 0;
    A.cur.sp = Math.min(mx, b + 2);
    return A.cur.sp > b ? "Antiquated weapon: +2 SP" : "";
  },
  proficiency: [
    "Weapons (including Armory Creation / White Armoury) can inflict any Physical Status Effect. Knock Down is still two-handed only.",
    "Weapons can't inflict any Physical Status Effects."
  ]
});
