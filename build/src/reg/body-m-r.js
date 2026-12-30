REG("Malicious", {
  apOnly: { label: "Tentacle", re: /^Tentacle$/, lost: apPartLost }
});
REG("Mana Void", {
  order: 30,
  // half the MR of every Near character goes to her each turn
  turnStart(st, o, notes) {
    const sC = computeFor(st);
    const L = TABS.filter(t => t !== st && rangeBetween(st, t) === "Near");
    const g = L.reduce((a, t) => a + Math.max(0, computeFor(t).stats.MR | 0), 0);
    if (g) {
      st.cur.mm = Math.min(sC.stats.MM, st.cur.mm + g);
      notes.push("Mana Void: +" + g + " Mana from " + L.map(tabName).join(", "));
    }
  },
  aura: {
    caps(owner, o, st, C0) {
      if (rangeBetween(st, owner) === "Near" && !C0._manaVoid) {
        C0._manaVoid = 1;
        C0.stats.MR = fl((C0.stats.MR | 0) / 2);
        C0.notes.push("MR halved: Near a Mana Void");
      }
    }
  }
});
REG("Masculinity Symbol", {
  order: 30,
  ejac(st, o, forced) {
    if (forced) return symbolBacklash(st, 2);
  },
  sync(st, o) {
    o.v = fl((st.cur.symPP | 0) / 20);
    setCond(o, "Converted", (st.cur.symPP | 0) > 0);
  },
  ability: { cost: { AP: 2 }, ui: () => symbolUI(), use: i => symbolUse("Masculinity Symbol", i) }
});
REG("Masochist", {
  rules: { masochist: 1 }
});
REG("Maternal Symbol", {
  // Trait boosts while it's active (boosts.js reads TRAIT_BOOSTS, filled from here)
  boosts: {
    grant: ["Dribble"],
    traits: {
      "Dribble": "Automatically given. Can be cast on themselves for 0 AP if taken again.",
      "Suckle": "MJ gathered is doubled.",
      "Creampuff": "Missed attacks don't waste MJ.",
      "Pasteurization": "Required MJ is reduced to 50.",
      "Moovement": "Required MJ is reduced to 100.",
      "Nurse": "Feeding herself or Near allies costs 0 AP.",
      "Refresh": "Reduce PP equal to the MJ spent.",
      "Cold Storage": "MJ gathered is kept even if their ability to cast Spells is disabled.",
      "White Armoury": "MJ = Damage or HP."
    }
  }
});
REG("Metallic Frame", {
  order: 20,
  // Integrated Items (reg/integ.js): "can be made a part of them … There is no limit to the Number of Items that can be Integrated"
  integrates: { parts: (st, c) => c.parts.map(p => p.n), max: () => Infinity },
  entryUI: st => integUI(st),
  immune: [
    "Bleed",
    "Concussed",
    "Broken",
    "Severed",
    "Knock Down",
    "Mana Burn",
    "Flushed",
    "Brittle",
    "Frigid",
    "Chilled",
    "Petrified",
    "Mana Void",
    "Toxicology",
    "Phantom Pain",
    "Hibernate",
    "Dribble",
    "Lewd Healing",
    "Breath Play",
    "Aphrodisiac Breath",
    "Aphrodisiac Fluid",
    "Aphrodisiac Cum",
    "Invigorating Cum",
    "Consumables",
    "Ointment"
  ],
  immuneTest(st, o, n, b, e) {
    const it = E.find(x => x.b === "Item" && x.n === b);
    return (
      !!(e && e.b === "Magic" && RAPE_IMM_G.includes(e.g)) ||
      !!(it && /Consumable|Concoction|Ointment/.test(it.s || "")) ||
      /Concoction|Milk/.test(b)
    );
  },
  // an Attack's damage is negated by a die the size of that damage
  damaged(st, o, r, p) {
    if (p && p.type === "ATT" && r.d > 0 && !p.apb) {
      const d0 = r.d,
        x = fxFlag(st, "dnX"), // Time Shift: Shiny ×2 / Rusted ½
        n = Math.min(d0, x ? fl(rnd(d0) * x.flags.dnX) : rnd(d0));
      r.d -= n;
      r.txt += "Metallic Frame: d" + d0 + " = " + n + (x ? " (" + x.name + ")" : "") + " negated · ";
    }
    return r;
  },
  rules: { scentless: 1, restNoHP: 1 }, // Nosey Snout can't smell them; "Resting will not Restore HP"
  // "Any Damage sustained can be repaired by spending Mana Equivalent to the Amount of HP Lost … This can only be done after Battle":
  // 1 Mana per HP, Main Body first, then the other parts (their own Mana, up to the amount asked)
  ability: {
    name: "Repair with Mana (after Battle)",
    ok: () => (ST.cur.inBattle ? "Only after Battle" : (ST.cur.mm | 0) < 1 ? "No Mana" : ""),
    ui: () => numIn("HP (blank: all)"),
    use: i => {
      const c = computeFor(ST),
        L = ["Main Body"].concat(c.parts.map(p => p.n).filter(n => n !== "Main Body"));
      let left = Math.min(ST.cur.mm | 0, +i.n > 0 ? +i.n : 1e9),
        spent = 0;
      L.forEach(n => {
        const a = Math.min(left, Math.max(0, c.maxOf(n) - c.hpOf(n)));
        if (a > 0) {
          ST.hp[n] = c.hpOf(n) + a;
          left -= a;
          spent += a;
        }
      });
      // "HP / ID can be Restored using anything that Affects Items or Themselves"
      let od = 0;
      integLost(ST).forEach(([o, n]) => {
        const a = Math.min(left, n);
        if (a <= 0) return;
        integFix(o, a);
        left -= a;
        spent += a;
        od += a;
      });
      if (!spent) return "Metallic Frame: nothing to repair";
      ST.cur.mm -= spent;
      return (
        "Metallic Frame repaired: +" +
        (spent - od) +
        " HP" +
        (od ? ", +" + od + " OD to Integrated Items" : "") +
        " for " +
        spent +
        " Mana"
      );
    }
  },
  // viruses hit the Main Body
  techPart() {
    return "Main Body";
  }
});
REG("Milker Tentacle", {
  order: 5,
  orders: { send: 5.01 },
  boostRules: { milkerLactates: 1 },
  // "These specialized Tentacles can only make Lewd Rolls"; "Incapable of Ejaculation" (willingChance, encounter.js)
  block(st) {
    if (st.roll.type === "VIO" && tentWith(st, "Milker Tentacle", st.roll.part))
      return ["Milker Tentacle", "A Milker Tentacle can only make Lewd Rolls"];
  },
  send(st, o, P) {
    if (P.type === "LEW" && tentWith(st, "Milker Tentacle", st.roll.part)) {
      P.zone = "B";
      P.milker = 1;
      P.label += " (Milker: Breasts)";
    }
  }
});
// Modification Tentacle: the permanent change for each targeted body part (every two on one part: next tier down, tierDown in curse.js)
const MODTENT = {
  O: ["Lips", "SEN_O", 2, "Oral Sensitivity"],
  B: ["Breast", "SEN_B", 2, "Breast Sensitivity"],
  N: ["Nipples", "SEN_N", 2, "Nipple Sensitivity"],
  P: ["Pussy", "STR@P", -2, "Pussy Struggle"],
  CT: ["Clit", "SEN_CT", 2, "Clit Sensitivity"],
  A: ["Ass", "SEN_A", 2, "Ass Sensitivity"],
  CK: ["Cock", "SEN_CK", 2, "Cock Sensitivity"],
  ARM: ["Arms", "ESC@ARM", -2, "Arm Escape"],
  HIPS: ["Hips", "EVA", -2, "Evasion"],
  BALLS: ["Balls", "EVA", -2, "Evasion"]
};
REG("Modification Tentacle", {
  order: 5,
  // "Incapable of Ejaculation or making Violate Rolls": the end of its own entry, as the Scrubber's (Ejaculation: willingChance,
  // encounter.js); Vibrancy's copy of the charts has no such line, so it isn't about Colossal Stones
  block(st) {
    if (st.roll.type === "VIO" && tentWith(st, "Modification Tentacle", st.roll.part))
      return ["Modification Tentacle", "A Modification Tentacle can't make Violate Rolls"];
  },
  special: {
    roll: "LEW",
    land: p => {
      const A = tabOf(p.fromId),
        x = A && boosted(A, "Modification Tentacle") ? 2 : 1;
      // by the aimed body part (Arms, Hips / Womb, Balls), else the Lewd zone
      const pt = p.part || "",
        M = MODTENT[/Arm/.test(pt) ? "ARM" : /Hip|Womb/.test(pt) ? "HIPS" : /Ball/.test(pt) ? "BALLS" : p.zone];
      if (!M) return "Modification Tentacle: apply the permanent change for the targeted body part (rule table)";
      let e = fxNamed(ST, "Modification Tentacle");
      if (!e)
        e = addEffect(ST, {
          name: "Modification Tentacle",
          src: p.from,
          mods: {},
          flags: { modTent: {} },
          note: "Permanent body changes"
        });
      if (!e) return "";
      e.mods[M[1]] = (e.mods[M[1]] | 0) + M[2] * x;
      const n = (e.flags.modTent[M[0]] = (e.flags.modTent[M[0]] | 0) + 1);
      return (
        "Modification Tentacle: " +
        M[0] +
        " " +
        (M[2] * x > 0 ? "+" : "") +
        M[2] * x +
        " " +
        M[3] +
        " (permanent)" +
        (x > 1 ? " (doubled: Singular Type)" : "") +
        (n % 2 === 0 ? " · second change: " + tierDown(ST, M[0]) : "")
      );
    }
  }
});
// Mother Of A Thousand Young: rolls how many babies on Impregnation (Tiredness after birth × babies, engine.js)
REG("Mother Of A Thousand Young", {
  order: 30,
  // "Her ability to make Resistance Rolls to prevent Impregnation is Disabled, making every creampie capable of Impregnating her"
  rules: { pregnancyFlip: 1, pregNoRes: 1 },
  sync(st) {
    const P = st.preg;
    if (!P.stage) {
      delete P.babies;
      return;
    }
    if (P.babies) return;
    const r = rnd(100);
    P.babies = r > 50 ? 1 : r > 20 ? 2 : r > 5 ? 3 : 4;
    (st.log = st.log || []).unshift({
      title: "Mother Of A Thousand Young",
      body: "d100 = " + r + ": " + P.babies + " " + (P.babies > 1 ? "babies" : "baby"),
      turn: st.cur.turn,
      t: Date.now()
    });
  }
});
REG("Motionless Casting", {
  rules: { motionless: 1 },
  ability: {
    once: "turn",
    more: () => mhMore(ST, "Motionless Casting"), // Multi-Headed: +1 Extra Spell Cast per Extra Head above 0 HP
    use: () => {
      ST.cur.motionless = 1;
      delete ST.cur.incant;
      return "Next Spell this turn: 0 AP, ×3 Mana";
    }
  }
});
REG("Multi-Tailed", {
  order: 5,
  // Bound tables: Binding Any Tail Disables the Actions made with All Tails (actions.js)
  rules: { allTailsBound: 1 },
  vAuto(st, o) {
    return (o.tier | 0) === 0 ? 8 : (o.tier | 0) === 1 ? Math.min(8, fl(charLv(st, "Multi-Tailed") / 3)) : null;
  },
  vAutoWhy(st, o) {
    return (o.tier | 0) === 0
      ? "Immediate: all nine tails"
      : "Gradual: one more tail every three levels (level " + charLv(st, "Multi-Tailed") + ")";
  },
  sync(st, o) {
    const v = REGS["Multi-Tailed"].vAuto(st, o);
    if (v != null && o.v !== v) o.v = v;
  },
  // "Only the Effects of Fluffy, Silky, and Healthy Stack": each extra Tail adds the Prehensile Tail type's bonus again
  mods(st, o) {
    const p = recOf(st, "Prehensile Tail"),
      e = p && BYKEY[p.key],
      t = e && e.t && e.t[p.tier | 0],
      n = o.v | 0;
    if (!t || !n || !/^(Fluffy|Silky|Healthy)/.test(t[0])) return;
    return Object.entries(t[1] || {}).map(([k, v]) => [
      k,
      v * n,
      "Multi-Tailed: " + t[0].split(" (")[0] + " × " + n + " more Tails"
    ]);
  }
});
REG("Multi-Armed", {
  order: 5,
  rules: { multiArmed: 1 },
  // easier to hit: +5 Offensive per extra arm for whoever targets them (max +30)
  targetPen(st, o, v) {
    return v + 5 * Math.min(6, o.v | 0);
  }
});
// the Extra Bonuses ("If a Character qualifies for Multiple Bonuses, only One Extra Bonus can be chosen"): o.mhBonus
const MH_BONUS = [
  "Motionless Casting",
  "Incantation",
  "Mana Porosity",
  "Animal Ears",
  "Horny",
  "Beast Tongue",
  "Sharp Fangs",
  "Draconic Spirit"
];
// "Each Head they have can be given their own Individual Main Characteristic of the following": a record in st.chars with o.head (1 …
// 7: the Extra Head it belongs to), kept up to date from the Multi-Headed row (o.heads {head: {group: key}})
const MH_GROUPS = ["Mind", "Voice", "Personality", "Hair", "Eyes", "Lips"];
const mhRec = st => recOf(st, "Multi-Headed");
const mhBonusOn = (st, n) => {
  const o = mhRec(st);
  return !!o && o.on !== false && o.mhBonus === n && hasName(st, n) ? o : null;
};
// the Extra Heads above 0 HP (h: hpOf while the sheet is being worked out)
const mhHeads = (st, h) => {
  const o = mhRec(st),
    f = h || (n => computeFor(st).hpOf(n)),
    L = [];
  for (let i = 1; o && i <= (o.v | 0); i++) if (f("Extra Head " + i) > 0) L.push("Extra Head " + i);
  return L;
};
// how many more a Bonus gives now: one per Extra Head above 0 HP (Horny: per Extra Horn above 0 HP on one)
const mhMore = (st, n, h) => (mhBonusOn(st, n) ? mhHeads(st, h).length : 0);
function mhExtraParts(st, o) {
  const n = o.mhBonus,
    own = x => (st.chars || []).find(c => c.on !== false && BYKEY[c.key] && BYKEY[c.key].n === x),
    out = [];
  if (n === "Horny" && own(n)) for (let i = 1; i <= (o.v | 0); i++) out.push(["Extra Horns " + i, 1, -40]);
  if (n === "Beast Tongue" && own(n))
    for (let i = 1; i <= (o.v | 0); i++)
      if (((o.tongues || {})[i] ?? own(n).tier) == 2) out.push(["Extra Tongue " + i, 1, -20]);
  return out;
}
// the Head whose Hair and Lips count now: the one an incoming roll is aimed at (p.vsHead), else the one they roll with
const mhNow = st => {
  const p = (st.incoming || [])[0];
  return (p && p.vsHead) || (p ? 0 : (st.roll && st.roll.myHead) | 0) || 0;
};
// Hair: "Mana will be calculated together while the Evasion Penalty from Hair will be calculated separately for Each Head"; Lips:
// "calculated separately for Each Head"; Mana Porosity's Extra Bonus: "Hair MR is multiplied by the Total Amount of Heads"
function mhScale(st, e, o) {
  if (!["Hair", "Lips"].includes(e.g)) return null;
  const m = (st.chars || []).find(c => c.on !== false && BYKEY[c.key] && BYKEY[c.key].n === "Multi-Headed");
  if (!m) return o.head ? () => 0 : null;
  const now = mhNow(st),
    mine = e.s !== "Main" || (o.head | 0) === (now && (m.heads || {})[now] && m.heads[now][e.g] ? now : 0),
    por =
      m.mhBonus === "Mana Porosity" &&
      (st.chars || []).some(c => c.on !== false && (BYKEY[c.key] || {}).n === "Mana Porosity");
  return (k, v) => {
    if (/^HAIRMR/.test(k)) return por ? v * (1 + (m.v | 0)) : v;
    if (e.g === "Hair") return mine || !/^EVA/.test(k) ? v : 0;
    return mine ? v : 0;
  };
}
function mhSync(st) {
  const o = mhRec(st),
    H = (o && o.on !== false && o.heads) || {},
    want = [];
  if (!o && !st.chars.some(c => c.head)) return;
  for (let i = 1; o && i <= (o.v | 0); i++)
    MH_GROUPS.forEach(g => {
      const k = (H[i] || {})[g];
      if (k && BYKEY[k] && BYKEY[k].g === g && BYKEY[k].s === "Main") want.push([i, k]);
    });
  st.chars = st.chars.filter(c => !c.head || want.some(w => w[0] === c.head && w[1] === c.key));
  want.forEach(([i, k]) => {
    if (!st.chars.some(c => c.head === i && c.key === k))
      st.chars.push({ id: uid(), key: k, tier: 0, tier2: 0, v: 0, k: {}, c: {}, on: true, head: i });
  });
  // "Headwear Pacification Equipment will only take Effect if All Heads are Wearing the Same Item"
  const n = o && o.on !== false ? o.v | 0 : 0;
  (st.peApplied || []).forEach(r => {
    if (!BYKEY[r.key] || BYKEY[r.key].s !== "Headwear") return;
    const on = new Set(st.peApplied.filter(q => q.key === r.key && !(q.odMax && !(q.od > 0))).map(q => q.part)),
      ok = !n || ["Head"].concat(Array.from({ length: n }, (_, i) => "Extra Head " + (i + 1))).every(h => on.has(h));
    if (!ok && !r.dis) r.dis = r.headDis = true;
    else if (ok && r.headDis) {
      r.dis = false;
      delete r.headDis;
    }
  });
}
const mhName = i => (i ? "Extra Head " + i : "Head");
REG("Multi-Headed", {
  order: 5,
  orders: { sync: 4, "always.sync": 4 },
  rules: { multiHeaded: 1 },
  entryUI(st, o, list, i) {
    const L = MH_BONUS.filter(n => hasName(st, n)),
      p = list + "." + i,
      N = Array.from({ length: Math.max(1, o.v | 0) }, (_, j) => j + 1),
      tiers = (n, path, cur) => {
        const e = E.find(x => x.n === n && x.b === "Body");
        return N.map(
          j =>
            `<label class="inline tiny">${esc(mhName(j))} ${sel(path + "." + j, [["", "the same"]].concat(e.t.map((t, x) => [x, t[0]])), (cur || {})[j] ?? "", 'style="width:auto"')}</label>`
        ).join(" ");
      };
    let h = "";
    if (L.length)
      h += `<div class="small" style="margin-top:4px">Extra Bonus ${sel(p + ".mhBonus", [["", "none"]].concat(L.map(n => [n, n])), o.mhBonus || "")} <span class="tiny muted">(only One)</span></div>`;
    if (o.mhBonus === "Horny" && hasName(st, "Horny"))
      h += `<div class="small">Horns: ${tiers("Horny", p + ".horns", o.horns)}</div>`;
    if (o.mhBonus === "Beast Tongue" && hasName(st, "Beast Tongue"))
      h += `<div class="small">Tongues: ${tiers("Beast Tongue", p + ".tongues", o.tongues)}</div>`;
    h += `<details class="small" style="margin-top:4px"><summary>Each Head's own Main Characteristics</summary>${N.map(
      j =>
        `<div style="margin-top:4px"><b>${esc(mhName(j))}</b> ${MH_GROUPS.map(
          g =>
            `<label class="inline tiny">${g} ${sel(
              p + ".heads." + j + "." + g,
              [["", "none"]].concat(
                E.filter(e => e.b === "Body" && e.g === g && e.s === "Main").map(e => [e.key, e.n])
              ),
              ((o.heads || {})[j] || {})[g] || "",
              'style="width:auto"'
            )}</label>`
        ).join(" ")}</div>`
    ).join("")}</details>`;
    return h;
  },
  // Animal Ears: +5 Evasion per Additional Head
  mods(st, o) {
    if (o.mhBonus === "Animal Ears" && hasName(st, "Animal Ears") && (o.v | 0) > 0)
      return [["EVA", 5 * (o.v | 0), "Multi-Headed (Animal Ears)"]];
  },
  // +10 Attack per extra head when targeting any of their Heads
  targetPen(st, o, v, Rl) {
    const sr = curSR(),
      part = (sr && sr.part) || Rl.vsPart || "";
    return /Head/.test(part) && Rl.type === "ATT" ? v + 10 * (o.v | 0) : v;
  },
  // which Head they use (its Lips), and which Head of theirs a roll is aimed at (its Hair or Lips)
  always: {
    sync: mhSync,
    rollUI(st, rtype) {
      const o = mhRec(st),
        t = rollTargets()[0],
        to = t && t !== st && rollTargets().length === 1 ? mhRec(t) : null,
        ors = x => [[0, "Head"]].concat(Array.from({ length: x.v | 0 }, (_, i) => [i + 1, mhName(i + 1)])),
        oral = ["LEW", "VIO"].includes(rtype);
      let h = "";
      if (o && o.heads && oral)
        h += `<div><label>The Head they use</label>${sel("roll.myHead", ors(o), st.roll.myHead | 0)}</div>`;
      if (to && to.heads && ((oral && st.roll.vsZone === "O") || (rtype === "GRA" && st.roll.vsPart === "Hair")))
        h += `<div><label>Which of their Heads</label>${sel("roll.vsHead", ors(to), st.roll.vsHead | 0)}</div>`;
      return h || undefined;
    },
    send(st, P, t) {
      const m = /^Extra Head (\d+)/.exec(P.part || "");
      if (t && t !== st && mhRec(t) && mhRec(t).heads) P.vsHead = m ? +m[1] : st.roll.vsHead | 0;
    }
  }
});
// Multi-Breasted: MR bonus by the Main Nipples, × the same factor as the MM bonus (×2 per extra pair), ×3 with Supercharged: Nipples
const MB_NIP = {
  "Inverted": 2,
  "Pancake": 4,
  "Teensy Nub": 6,
  "Lovely Teat": 8,
  "Suckable Gumballs": 10,
  "Protruding Gumballs": 12,
  "Massive Gumballs": 14
};
REG("Multi-Breasted", {
  order: 5,
  // the MM Bonus and Evasion Penalty row is Determined by their Main Breast Size: the tier follows the Main Breast Characteristic
  sync(st, o) {
    const b = st.chars.find(
      x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].g === "Breast" && BYKEY[x.key].s === "Main"
    );
    const i = b ? (BYKEY[o.key].t || []).findIndex(t => t[0] === BYKEY[b.key].n) : -1;
    if (i >= 0) o.tier = i;
  },
  // Milk Jugs and Mana lost during Lactation ×2 / ×4 / ×6 by extra pairs
  sensPre(st, o) {
    const zone = st.roll.zone || "P",
      v = o.v | 0;
    if (v && (zone === "B" || zone === "N") && st.status.some(s => s.name === "Lactating")) {
      st.cur.lactX = (st.cur.lactX ?? 1) * 2 * v;
      st.cur.mjX = (st.cur.mjX ?? 1) * 2 * v;
    }
  },
  mods(st, o) {
    const n = st.chars.find(
      x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].g === "Nipples" && BYKEY[x.key].s === "Main"
    );
    const b = n && MB_NIP[BYKEY[n.key].n];
    if (!b) return;
    return [
      ["MR", b * 2 * (o.v | 0) * (hasName(st, "Supercharged: Nipples") ? 3 : 1), "Multi-Breasted (Main Nipples)"]
    ];
  }
});
REG("Multi-Legged", {
  order: 30,
  physStatus(st, o, L, key) {
    if (key === "ATT" && /Leg/.test(usingPart(st)) && hasName(st, "Armless"))
      return L.concat([{ n: "Knock Down", src: "Multi-Legged" }]);
  },
  rules: { multiLegged: 1 }
});
REG("Nymphomaniac", {
  order: 90,
  // Lewd and Violate take the Attack dice as they end up after every other dice change (Super Mode, No Need for Spells, Berserk, effects)
  dice(st, o, D) {
    if (!D.ATT) return;
    D.LEW = D.ATT;
    D.VIO = D.ATT;
    D.why.nympho = "Nymphomaniac: Lewd / Violate use the Attack dice (d" + D.ATT + ")";
  }
});
// a Tentacle Characteristic (Main or Secondary)
const hasTentacleChar = st =>
  (st.chars || []).some(
    o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].b === "Body" && BYKEY[o.key].g === "Tentacle"
  );
REG("Off With Their Head", {
  order: 5,
  // Sensitivity dice never above d50 ("This limitation is removed if they have a Tentacle Characteristic")
  senDice(st, o, sd) {
    return hasTentacleChar(st) ? sd : Math.min(sd, 50);
  },
  // caught with a Successful Grapple: "their AP will be reduced to Zero and Evasion Disabled" (while their Head is Bound)
  bound(st, o, p) {
    if (!st.bound.Head) return;
    st.cur.ap = 0;
    return " · Off With Their Head: caught (AP to 0, Evasion Disabled, carried around)";
  },
  dice(st, o, D) {
    if (st.bound && st.bound.Head) D.disabled.add("EVA");
  },
  // no Main Body: the Head at 0 HP Defeats them
  defeatAt(st, o, sC) {
    return sC.hpOf("Head") <= 0 ? "yes" : "no";
  }
});
REG("On Your Knees for Your King", {
  order: 5,
  orders: { "always.actGate": 5.02 },
  // acting against them with their Cock exposed: Resistance 50, or only Lewd / Violate on it
  always: {
    actGate(st, key, spell, ts, T) {
      for (const t of T) {
        if (isAlly(t, st)) continue;
        const exP = !zoneCovered(t, "CK");
        if (
          exP &&
          rangeBetween(st, t) === "Near" && // All Near Opponents
          hasName(t, "On Your Knees for Your King") &&
          !bubbleOn(st) && // Purified Bubble
          (t.id.genitals === "Cock" || t.id.genitals === "Both") &&
          key !== "LEW" &&
          key !== "VIO"
        ) {
          if (
            !peekMay("On Your Knees: Resistance " + (noseyOn(st) ? 70 : 50) + ", or the action is lost") &&
            !resCheck(st, noseyOn(st) ? 70 : 50, "On Your Knees")
          )
            // Nosey Snout: 70 Or Greater
            return (
              "On Your Knees: failed Resistance — must Lewd or Violate " +
              tabName(t) +
              "'s " +
              "Cock (Oral)" +
              " instead"
            );
        }
      }
    }
  }
});
REG("On Your Knees For Your Queen", {
  order: 5,
  orders: { "always.actGate": 5.01 },
  // acting against them with their Pussy exposed: Resistance 50, or only Lewd / Violate on it
  always: {
    actGate(st, key, spell, ts, T) {
      for (const t of T) {
        if (isAlly(t, st)) continue;
        const exP = !zoneCovered(t, "P");
        if (
          exP &&
          rangeBetween(st, t) === "Near" && // All Near Opponents
          hasName(t, "On Your Knees For Your Queen") &&
          !bubbleOn(st) && // Purified Bubble
          (t.id.genitals === "Pussy" || t.id.genitals === "Both") &&
          key !== "LEW" &&
          key !== "VIO"
        ) {
          if (
            !peekMay("On Your Knees: Resistance " + (noseyOn(st) ? 70 : 50) + ", or the action is lost") &&
            !resCheck(st, noseyOn(st) ? 70 : 50, "On Your Knees")
          )
            // Nosey Snout: 70 Or Greater
            return (
              "On Your Knees: failed Resistance — must Lewd or Violate " +
              tabName(t) +
              "'s " +
              (t.id.genitals === "Cock" ? "Cock (Oral)" : "Pussy") +
              " instead"
            );
        }
      }
    }
  }
});
// Overflow: paid ahead for the next Ejaculation (cur.overflow): its Semen Mana Loss and Cum effects are doubled (cumHook's CUM_X ×2)
// and the Impregnation Roll Bonus is doubled until then
function overflowTake(st) {
  if (!st.cur.overflow) return 1;
  delete st.cur.overflow;
  return 2;
}
REG("Overflow", {
  order: 30,
  mods: st => (st.cur.overflow ? [["IMPR*", 2, "Overflow: Impregnation Roll Bonus Doubled"]] : []),
  ability: {
    cost: { PP: 200 },
    ok: () => (ST.cur.overflow ? "Already paid for the next Ejaculation" : ""),
    use: () => {
      ST.cur.overflow = 1;
      return "Next Ejaculation: Semen Mana Loss, the Impregnation Roll Bonus and the Cum effects doubled";
    }
  }
});
REG("Packing Heat", {
  order: 30,
  send(st, o, P, t, info) {
    mainCockOppSen(st, P, t, info);
  }
});
const psacActive = t => !!(t && t.cur.psac && t.cur.psac.on && !(t.cur.psac.strike && t.cur.psac.strike < t.cur.turn));
const psacStrike = st => !!(st.cur.psac && st.cur.psac.strike === st.cur.turn);
REG("Perverse Sacrifice", {
  order: 30,
  sync(st, o) {
    setCond(o, "Attack turn", psacStrike(st));
  },
  always: {
    // rolls against her are halved while she plays along; her strike halves their Evasion (evaHalfOf)
    targeted(st, P, A) {
      if (psacActive(st) && !isAlly(A, st)) {
        P.total = fl(P.total / 2);
        P.label += " (½ Perverse Sacrifice)";
      }
    },
    send(st, P) {
      if (psacStrike(st)) P.evaHalf = 1;
    },
    // the turn she strikes
    preRoll(st) {
      const key = OFFR.includes(st.roll.type || "") ? st.roll.type : null;
      if (key && st.cur.psac && st.cur.psac.on && !st.cur.psac.strike) {
        st.cur.psac.strike = st.cur.turn;
        const o = recOf(st, "Perverse Sacrifice");
        if (o) setCond(o, "Attack turn", true);
        C = compute(st);
      }
    },
    battleStart(st) {
      delete st.cur.psac;
    },
    battleEnd(st) {
      delete st.cur.psac;
    }
  },
  ability: {
    once: "battle",
    ok: () => (inBattle() ? "" : "Start the battle first"),
    use: () => {
      const w = ST.items.filter(o => o.eq && !o.dropped && BYKEY[o.key] && itemProps(BYKEY[o.key], o).held);
      w.forEach(o => itemDrop(ST, o, "offered"));
      ST.cur.psac = { on: 1, turn: ST.cur.turn };
      return (
        "Offers herself" +
        (w.length ? " (dropped " + w.map(itemName).join(", ") + ")" : "") +
        ": opponents' rolls against her are halved until she strikes; that turn her damage and Grapple are doubled and their Evasion halved"
      );
    }
  }
});
// Slurp disables Oral Struggle, Slick Walls Pussy Struggle, Please Be Gentle Struggle against Violate at Stage 2+
const noStrChain = L => L.map(g => g.filter(k => k !== "STR")).filter(g => g.length);
REG("Please Be Gentle", {
  order: 30,
  chain(st, o, L, p) {
    const h = holeFor(p.zone);
    if (p.type === "VIO" && h && (st.pen[h] | 0) >= 2) return noStrChain(L);
  }
});
// Possessive: a Near ally rolls Resistance in their place against Curse Rolls
// Possessive: the Near Ally who protects st (not st themselves)
const possessorOf = st =>
  TABS.find(
    x => x !== st && isAlly(x, st) && rangeBetween(st, x) === "Near" && hasName(x, "Possessive") && !defeatedNow(x)
  );
// a failed protection: −5 Resistance, Cumulative until the End of Battle
function possessStrain(t) {
  const o = fxNamed(t, "Possessive strain");
  if (o) o.mods.RES = (o.mods.RES | 0) - 5;
  else
    addEffect(t, {
      name: "Possessive strain",
      src: "Possessive",
      mods: { RES: -5 },
      flags: { battleOnly: 1 },
      note: "Cumulative −5 Resistance until the battle ends"
    });
}
// a Resistance Roll st has to make against the Effects of a Curse or Pacification Equipment: the protector rolls instead
function possessRes(st, need) {
  const t = st && possessorOf(st);
  if (!t) return null;
  const r = rollTotal(t, "RES");
  if (r.total >= need)
    return {
      ok: true,
      total: r.total,
      txt: "Possessive: " + tabName(t) + "'s Resistance " + r.total + " ≥ " + need + ": protected"
    };
  possessStrain(t);
  return {
    ok: false,
    txt: "Possessive: " + tabName(t) + "'s Resistance " + r.total + " < " + need + " (−5 Resistance for them)"
  };
}
// a claimed Ally (fully taken for themselves): Near, Opponents can't affect them with Enthrallment Traits, Command, Task, Trance
// Goggles, Brainwashing Headphones or an Obedience Collar. An Ally acting on them (ST) isn't stopped
const POSSESS_GUARD = ["Command", "Task", "Trance Goggles", "Brainwashing Headphones", "Obedience Collar"];
function possessImmune(st, n) {
  if (!st || !n) return "";
  const b = String(n)
    .replace(/\s*\(.*\)$/, "")
    .trim();
  const en = E.find(x => x.n === b && x.b === "Magic");
  if (!POSSESS_GUARD.includes(b) && !(en && en.g === "Enthrallment")) return "";
  if (typeof ST !== "undefined" && ST && ST !== st && isAlly(ST, st)) return "";
  const t = TABS.find(
    x =>
      x !== st &&
      isAlly(x, st) &&
      rangeBetween(st, x) === "Near" &&
      ((recOf(x, "Possessive") || {}).s || {}).claimed &&
      recOf(x, "Possessive").s.claimed.includes(TAB_ID(st))
  );
  return t ? "Possessive: claimed by " + tabName(t) : "";
}
REG("Possessive", {
  // claiming an Ally (consensual sex, Defeating them in a challenge, Heroine Fallen / Heroic Brainwashing, making them a Tool):
  // marked by hand; marking again releases them
  ability: {
    name: "Possessive: claim an Ally",
    ui: () =>
      sel(
        "",
        TABS.filter(t => t !== ST && isAlly(t, ST)).map(t => [TAB_ID(t), tabName(t)]),
        "",
        'class="abil-in" data-in="t" style="width:auto" aria-label="Ally"'
      ),
    use: i => {
      const o = recOf(ST, "Possessive"),
        t = i && tabOf(i.t);
      if (!o || !t) return false;
      const s = o.s || (o.s = {}),
        L = s.claimed || (s.claimed = []),
        j = L.indexOf(TAB_ID(t));
      if (j >= 0) {
        L.splice(j, 1);
        return tabName(t) + " is no longer claimed";
      }
      L.push(TAB_ID(t));
      return (
        tabName(t) +
        " is claimed: Near them, Opponents can't affect them with Enthrallment Traits, Command, Task, Trance Goggles, Brainwashing Headphones or an Obedience Collar"
      );
    }
  },
  reaction: {
    has: () => TABS.some(t => t !== ST && isAlly(t, ST) && rangeBetween(ST, t) === "Near" && hasName(t, "Possessive")),
    when: p => p.type === "CUR",
    label: "Possessive ally resists",
    run: p => {
      const t = TABS.find(x => x !== ST && isAlly(x, ST) && rangeBetween(ST, x) === "Near" && hasName(x, "Possessive"));
      const r = rollTotal(t, "RES");
      if (r.total >= p.total)
        return { negate: 1, txt: tabName(t) + "'s Resistance " + r.total + " ≥ " + p.total + ": protected" };
      possessStrain(t);
      return {
        txt:
          tabName(t) +
          "'s Resistance " +
          r.total +
          " < " +
          p.total +
          ": failed (−5 Resistance for " +
          tabName(t) +
          "); you can still contest it yourself"
      };
    }
  }
});
REG("No Bindings Necessary", {
  order: 30,
  sync(st, o) {
    const l = condLabel(o, "Attack vs Far");
    if (!l) return;
    const t = st.roll && st.roll.vs && tabOf(st.roll.vs),
      r = t && t !== st ? rangeBetween(st, t) : "";
    (o.c = o.c || {})[l] = r === "Far" || r === "Distant" ? 1 : 0;
  }
});
REG("Possessive Hold", {
  order: 5,
  releaseBlock(st, o, hole) {
    if (hole === "Pussy" && ((st.pen || {})[hole] | 0) >= 4) return tabName(st) + " won't let go (Possessive Hold)";
  }
});
const hairLost = st =>
  st.bound.Hair ? "Hair Bound" : headBound(st) ? "Head Bound" : headArmorOn(st) ? "Head Armor equipped" : "";
REG("Prehensile Ponytail", {
  apOnly: { label: "Hair", re: /^$/, extra: (o, st) => -claspTail(st), lost: st => hairLost(st) } // Bound table: Hair or (Any) Head Bound
});
// The Tail's Additional Action: "in either Physical Offensive Rolls or Spells … must be done with their Tail. Only One Can Be Chosen"
// (Physical Only and Spell Only types settle it; an Any type chooses, o.tailK; Talented: both), and the type's own +1 AP (Thin, Milking
// Organ, Bouncy, Mesmerizing, Desirable) held to its listed Actions. cur.tailAP {turn, m, x}: which of the two is spent this Turn
const TAIL_X = {
  1: (st, t) => t === "VIO" && ["O", "A", "P"].includes(st.roll.vsZone),
  2: (st, t) => t === "VIO" && /^(CK|TENT)/.test(st.roll.vsZone || ""),
  3: (st, t) => t === "MOVE",
  6: (st, t, g) => g === "Hallucikinesis",
  7: (st, t, g) => g === "Erokinesis"
};
const tailKinds = o => {
  const t = o.tier | 0;
  return t <= 3
    ? ["PHYS"]
    : t <= 7
      ? ["SPELL"]
      : t === 8
        ? ["PHYS", "SPELL"]
        : [o.tailK === "SPELL" ? "SPELL" : "PHYS"];
};
// what the Tail still holds and what this Action (t: a roll type, or "MOVE") can use: {m, x, um, ux}
function tailPool(st, o, t) {
  const u = st.cur.tailAP && st.cur.tailAP.turn === st.cur.turn ? st.cur.tailAP : {},
    sp = (computeFor(st).apSpec || []).find(x => x.src === "Prehensile Tail"),
    on = !!sp && !sp.lost,
    m = on && !u.m ? 1 : 0,
    x = on && TAIL_X[o.tier | 0] && !u.x ? 1 : 0,
    ts = t === "MOVE" ? null : curTraitSpell(),
    spell = t !== "MOVE" && rollIsSpell(),
    tail = spell || t === "MOVE" || /^Tail/.test(st.roll.part || "");
  return {
    m,
    x,
    um:
      m && t !== "MOVE" && tail && (tailKinds(o).includes(spell ? "SPELL" : "PHYS") || (cxpNow() || {}).meth === "Tail")
        ? 1
        : 0,
    ux: x && tail && TAIL_X[o.tier | 0](st, t, ts && ts.e && ts.e.g) ? 1 : 0
  };
}
// AP left for an Action the Tail's own AP can't pay
const tailFree = (st, P) => (st.cur.ap | 0) - Math.min(st.cur.ap | 0, P.m - P.um + (P.x - P.ux));
const tailOn = st => st === ST && !!st.cur.inBattle && auto("actAP") && (st.cur.ap | 0) > 0;
function tailSpend(st, o, t, n, P) {
  const u =
    st.cur.tailAP && st.cur.tailAP.turn === st.cur.turn ? st.cur.tailAP : (st.cur.tailAP = { turn: st.cur.turn });
  if (n > 0 && P.ux) {
    u.x = 1;
    n--;
  }
  if (n > 0 && P.um) u.m = 1;
}
let TAIL_WAS = null;
REG("Prehensile Tail", {
  order: 20,
  entryUI(st, o, list, i) {
    if ((o.tier | 0) < 9) return "";
    return `<label class="inline small" style="margin-top:4px">Additional Action ${sel(
      `${list}.${i}.tailK`,
      [
        ["", "Physical Offensive Rolls"],
        ["SPELL", "Spells"]
      ],
      o.tailK || "",
      'style="width:auto"'
    )}</label>`;
  },
  block(st, o) {
    const t = st.roll.type || "",
      sp = rollIsSpell();
    if (!tailOn(st) || st.roll.counter || st.roll.autoAP === false || !(OFFR.includes(t) || sp)) return;
    if (((st.cur.free || {})[sp ? "SPELL" : t] | 0) > 0 || st.cur.wombCast || (st.cur.freeCast || {}).noAP) return;
    const bd = st.cur.bdraw;
    if (t === "ATT" && bd && bd.id === st.roll.weapon && bd.turn === st.cur.turn) return;
    const P = tailPool(st, o, t),
      w = rollAPBase(curSR(), sp && t.startsWith("SPELL:") ? t.slice(6) : null, curTraitSpell()) * cmbN(st);
    if (w > 0 && w > tailFree(st, P))
      return [
        "Prehensile Tail",
        "The AP left is the Tail's own: " +
          (P.m
            ? tailKinds(o)
                .map(k => (k === "PHYS" ? "a Physical Offensive Roll" : "a Spell"))
                .join(" or ") + " with the Tail"
            : "") +
          (P.x ? (P.m ? ", and " : "") + "its type's +1 AP" : "")
      ];
  },
  // a new battle's Turn 1 isn't the last one's
  battleStart(st) {
    delete st.cur.tailAP;
  },
  preRoll(st, o) {
    TAIL_WAS = tailOn(st) ? { st, ap: st.cur.ap | 0, t: st.roll.type, P: tailPool(st, o, st.roll.type || "") } : null;
  },
  afterRoll(st, o) {
    const W = TAIL_WAS;
    TAIL_WAS = null;
    if (W && W.st === st && W.ap > (st.cur.ap | 0)) tailSpend(st, o, W.t, W.ap - (st.cur.ap | 0), W.P);
  },
  // changing Positions: only Bouncy's own AP is for it
  moveStop(st, o) {
    if (!tailOn(st)) return;
    const P = tailPool(st, o, "MOVE");
    if (tailFree(st, P) < 1) return "The AP left is the Prehensile Tail's own (not for changing Positions).";
  },
  moved(st, o, voluntary) {
    if (!voluntary || !tailOn(st) || (o.tier | 0) !== 3) return;
    const P = tailPool(st, o, "MOVE");
    if (P.ux) tailSpend(st, o, "MOVE", 1, P);
  },
  orders: { "always.damaged": 20.5 },
  // Draconic: Tail Attacks can Knock Down
  always: {
    damaged(st, r, p) {
      const A = tabOf(p.fromId);
      if (A && /Tail/.test(p.using || "") && p.type === "ATT" && boosted(A, "Prehensile Tail") && r.d > 0) {
        statusOn(st, "Knock Down");
        r.txt += "Tail: Knock Down · ";
      }
      return r;
    }
  },
  // Thin, Milking Organ, Bouncy, Mesmerizing, Desirable: +1 AP (their tier) usable with the Tail only, lost with it
  apOnly: { label: "Tail", re: /^Tail$/, lost: apPartLost, extra: o => ([1, 2, 3, 6, 7].includes(o.tier | 0) ? 1 : 0) },
  // Muscular: "+10 Extra Physical Damage" on Physical Attacks made with the Tail ("These Effects are only usable with their Tail")
  send(st, o, P) {
    if ((o.tier | 0) === 0 && P.type === "ATT" && /^Tail/.test(P.using || "") && (P.dmg | 0) > 0) {
      P.dmg = (P.dmg | 0) + 10;
      P.label += " (Muscular Tail +10)";
    }
  }
});
REG("Prehensile Twintail", {
  order: 20,
  // the Hair Evasion penalty doubled (the Main Hair's penalty counted again)
  mods(st) {
    const h = st.chars.find(
        x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].g === "Hair" && BYKEY[x.key].s === "Main"
      ),
      e = h && BYKEY[h.key],
      v = e && e.m ? e.m["EVA@H"] | 0 : 0;
    if (v < 0) return [["EVA@H", v, "Prehensile Twintail (Hair Evasion penalty ×2)"]];
  },
  apOnly: { label: "Hair", re: /^$/, extra: (o, st) => -claspTail(st), lost: st => hairLost(st) } // Bound table: Hair or (Any) Head Bound
});
REG("Professional Wrestler", {
  order: 30,
  // Bound Roll Strength = 100 + (own BPD − their BPD)
  send(st, o, P, t, info) {
    if (rollInfoType(info) === "GRA") P.bstr = 100 + ((C.stats.BPD | 0) - (computeFor(t).stats.BPD | 0));
  }
});
// Draconic Spirit's second choice: 1 Western Origins, 2 Eastern Origins
const dragonOrigin = t => {
  const o = recOf(t, "Draconic Spirit");
  return o ? o.tier2 | 0 : 0;
};
REG("Purifying Cum", {
  order: 30,
  rules: { refractoryPlus: 1 },
  cum(A, o, hole, t) {
    const out = [];
    const i = CUM_LOC[hole] ?? 0;
    if (["Heroine", "Villain", "Distinguished"].includes(t.id.type)) {
      t.cur.corrAdj = (t.cur.corrAdj | 0) - ovfX(CUM_CORR[i]);
      out.push("Purifying Cum: −" + ovfX(CUM_CORR[i]) + " Corruption");
    }
    if (fallenMG(t) || ["Demonic", "Undead"].some(n => hasName(t, n)) || dragonOrigin(t) === 1) {
      const tC = computeFor(t);
      t.hp["Main Body"] = Math.max(0, tC.hpOf("Main Body") - ovfX(CUM_DMG[i]));
      out.push("Purifying Cum burns: −" + ovfX(CUM_DMG[i]) + " HP");
    }
    return out.join(" · ") || undefined;
  }
});
REG("Quick Shot", {
  order: 5,
  rules: { quickShot: 1 },
  // Forced Direct ejaculation uses the next row's chance and Mana
  ejacRow(st, o, i) {
    return Math.min(i + 1, COCK_CHART.length - 1);
  }
});
// Reckless Desire: Sexual Damage and Mana loss she deals with her Pussy are doubled too (received: fl.pussyDmgX)
// Rapunzel: the Hair stores Mana (up to its 2000 Hair MM): excess Mana past Max Mana flows in, it can be filled and absorbed, and
// Spells can be cast from it (a Draw source); more.js gem Mana (rule hairStore)
REG("Rapunzel", {
  rules: { hairStore: 1 }
});
REG("Reckless Desire", {
  order: 30,
  send(st, o, P) {
    if ((P.type === "LEW" || P.type === "VIO") && P.using === "Pussy") P.sexDmgX = (P.sexDmgX || 1) * 2;
  }
});
const RAPE_IMM_L = [
    "Mana Void",
    "Toxicology",
    "Consumables",
    "Phantom Pain",
    "Hibernate",
    "Dribble",
    "Lewd Healing",
    "Breath Play",
    "Aphrodisiac Breath",
    "Aphrodisiac Fluid",
    "Aphrodisiac Cum",
    "Invigorating Cum",
    "Ointment"
  ],
  RAPE_IMM_G = ["Vitakinesis", "Animakinesis", "Hemokinesis", "Polymorphism", "Sanitization"];
const RAPE_N = "Refined Automatonic Pacification Equipment (R.A.P.E)";
const rapeRec = t =>
  ((t && t.chars) || []).find(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === RAPE_N) || null;
const rapeAdv = t => {
  const o = rapeRec(t);
  return o ? advOf(o, BYKEY[o.key]) : null;
};
const rapeIsObj = t => (rapeAdv(t) || {}).form === "Object";
const rapePart = p => /Main Body|Arm|Tail|Tongue|Tentacle/.test(p);
const rapeInteg = t => ((rapeAdv(t) || {}).integ || []).filter(r => BYKEY[r.key] && r.part);
// "Their Weight is the Combined Weight of All Integrated Pacification Equipment"
const rapeWeight = t => rapeInteg(t).reduce((a, r) => a + (itemProps(BYKEY[r.key], {}).w || 0), 0);
// Integrated Pacification Equipment: each piece is an Item on the unit's sheet (rpIn = its row in adv.integ, bpIn = its Body Part: never
// dropped or taken, no Weight of its own), used through the roll panel's Use with that Body Part. Placed on someone it is away (its
// copy in peApplied) until it comes off (peOff brings it back). An Object is a Unique Item: whoever Equips it holds an Item {rpTab: the
// unit} and copies of its pieces (rpOf), and can use its Traits with the unit's Mana
const rapeAway = id => TABS.some(t => (t.peApplied || []).some(r => r.src && r.src.rpIn === id));
const rapeHeld = st => {
  const out = [];
  for (const o of (st && st.items) || []) {
    const t = o.rpTab && itemActive(o) && tabOf(o.rpTab);
    if (t && t !== st && rapeIsObj(t)) out.push([t, o]);
  }
  return out;
};
const rapeWearer = t => TABS.find(A => A !== t && (A.items || []).some(o => o.rpTab === TAB_ID(t))) || null;
function rapeSync(st) {
  if (!rapeRec(st) && !(st.items || []).some(o => o.rpIn || o.rpTab)) return;
  // an Object put down, or no longer one
  st.items = st.items.filter(o => {
    if (!o.rpTab) return true;
    const t = tabOf(o.rpTab);
    return !!t && rapeIsObj(t) && o.eq && !o.dropped;
  });
  rapeInteg(st).forEach(r => (r.id = r.id || uid()));
  const want = rapeInteg(st)
    .map(r => ({ r, of: "", part: r.part }))
    .concat(rapeHeld(st).flatMap(([t, o]) => rapeInteg(t).map(r => ({ r, of: TAB_ID(t), slot: o.slot || "" }))))
    .filter(w => w.r.id && !rapeAway(w.r.id));
  const is = (o, w) => o.rpIn === w.r.id && o.key === w.r.key && (o.rpOf || "") === w.of;
  st.items = st.items.filter(o => !o.rpIn || want.some(w => is(o, w)));
  want.forEach(w => {
    let o = st.items.find(x => is(x, w));
    if (!o) {
      o = {
        id: uid(),
        key: w.r.key,
        tier: w.r.tier | 0,
        tier2: 0,
        v: 0,
        k: {},
        c: {},
        on: true,
        qty: 1,
        mods: [],
        noCost: 1,
        rpIn: w.r.id
      };
      if (w.r.od != null) o.od = w.r.od;
      if (w.of) o.rpOf = w.of;
      st.items.push(o);
    }
    o.eq = true;
    o.holdWear = 1; // used, never worn by the unit itself
    delete o.dropped;
    if (w.part) o.bpIn = w.part;
    else o.slot = w.slot;
  });
  if (rapeRec(st)) integSync(st); // the slot of each piece, and whether its Body Part can use it now
  rapePick(st);
}
// a roll with an Integrated piece is made with its Body Part; an Object's Grapple, Lewd and Violate always use one that allows the roll
function rapePick(st) {
  const R = st.roll;
  if (!R || !["GRA", "LEW", "VIO"].includes(R.type)) return;
  if (!R.peUse && rapeIsObj(st)) {
    const o = peUsable(st, R.type).find(x => x.rpIn && (!R.part || x.bpIn === R.part)) || peUsable(st, R.type)[0];
    if (o) R.peUse = o.id;
  }
  const o = R.peUse && (st.items || []).find(x => x.id === R.peUse);
  if (o && o.rpIn && o.bpIn) R.part = o.bpIn;
}
// a piece that came off goes back to its Body Part with the OD it has left
function rapeBack(r) {
  for (const t of TABS)
    for (const x of rapeInteg(t))
      if (x.id === r.src.rpIn) {
        if (r.odMax && r.od < r.odMax) x.od = Math.max(0, r.od | 0);
        return " · back in " + tabName(t) + "'s " + x.part;
      }
  return "";
}
// the Objects st can Equip: Near, and an Ally or one held by a Grapple st landed (user ruling 2026-12-23)
const grappledBy = (t, st) =>
  Object.keys(t.boundBy || {}).some(p => t.bound[p] && (t.boundBy[p] || {}).by === TAB_ID(st));
const rapeCan = st =>
  TABS.filter(
    t =>
      t !== st &&
      rapeIsObj(t) &&
      !rapeWearer(t) &&
      !rapeRec(st) &&
      rangeBetween(st, t) === "Near" &&
      (isAlly(t, st) || grappledBy(t, st))
  );
// "Any Character Equipped with them can use their Traits … Once depleted to Zero, the Character … can no longer use their Traits"
const rapeTraits = st =>
  rapeHeld(st)
    .filter(([t]) => infMana(t) || (t.cur.mm | 0) > 0)
    .flatMap(([t]) =>
      (t.traits || [])
        .filter(o => o.on !== false && BYKEY[o.key] && !(st.traits || []).some(x => x.key === o.key))
        .map(o => [o, t])
    );
const rapeSpellRecs = st =>
  rapeTraits(st).map(([o, t]) => Object.assign({}, o, { id: "rp." + TAB_ID(t) + "." + o.id, rapeBy: TAB_ID(t) }));
// the unit whose Trait n is (none when they have it themselves): it pays the Mana
const rapeOwnerOf = (st, n) => (rapeTraits(st).find(([o]) => BYKEY[o.key].n === n) || [])[1] || null;
let RAPE_PAY = null; // {st, by}: while an ability of a unit's Trait is used
function rapePays(st, n, f) {
  const by = rapeOwnerOf(st, n);
  if (!by) return f();
  RAPE_PAY = { st, by };
  try {
    return f();
  } finally {
    RAPE_PAY = null;
  }
}
function rapePayer(st) {
  if (RAPE_PAY && RAPE_PAY.st === st) return RAPE_PAY.by;
  const t = (st && st.roll && st.roll.type) || "";
  if (t.startsWith("SR:")) return rapeOwnerOf(st, t.slice(3));
  if (!t.startsWith("TSPELL:rp.")) return null;
  const o = rapeSpellRecs(st).find(x => x.id === t.slice(7));
  return o ? tabOf(o.rapeBy) : null;
}
// Propulsion: the Trait it gives, and what a Successful Attack Disables
const RAPE_LIFT = { "Power Efficient Propulsion": ["Levitation", 1], "Powered Propulsion": ["Flight", 2] };
const rapeLift = t => RAPE_LIFT[(rapeAdv(t) || {}).move] || null;
function rapeDisrupt(st) {
  const L = rapeLift(st);
  if (!L) return "";
  const [n, k] = L;
  addEffect(st, {
    name: n + " disrupted",
    src: "R.A.P.E movement",
    unique: 1,
    dis: ["EVA"],
    turns: k,
    flags: { liftOff: n }
  });
  (st.cur.sustain || [])
    .filter(s => s.name === n)
    .slice()
    .forEach(s => sustainCancel(st, s.link, "Propulsion disrupted"));
  return n + " and Evasion Disabled for " + k + " turn" + (k > 1 ? "s" : "");
}
REG("Refined Automatonic Pacification Equipment (R.A.P.E)", {
  order: 20,
  // Integrated Pacification Equipment sits in its Body Parts as an Integrated Item does (reg/integ.js)
  integrates: { parts: (st, c) => c.parts.map(p => p.n).filter(rapePart), max: () => Infinity },
  // Power Efficient Propulsion: Automatically Given Levitation; Powered Propulsion: the Flight Trait
  boosts: {
    label: "R.A.P.E Propulsion",
    on: st => !!rapeLift(st),
    grant: st => (rapeLift(st) ? [rapeLift(st)[0]] : []),
    traits: {}
  },
  // "Successful Attacks Against Enemy Will Disable Levitation and Evasion For 1 Turn" (Flight: 2 Turns)
  struck(st, o, A, p) {
    if (p && (p.type === "ATT" || p.type === "SPELL")) return rapeDisrupt(st);
  },
  preRoll(st) {
    rapePick(st);
  },
  ability: {
    name: "Equip R.A.P.E",
    cost: { AP: 1 },
    open: () => rapeCan(ST).length > 0,
    shown: () => rapeCan(ST).length > 0,
    skipOnce: () => true,
    ui: () =>
      sel(
        "",
        rapeCan(ST).map(t => [TAB_ID(t), tabName(t) + " (Weight " + rapeWeight(t) + ")"]),
        "",
        'class="abil-in" data-in="t" style="width:auto"'
      ),
    use: i => {
      const L = rapeCan(ST),
        t = L.find(x => TAB_ID(x) === i.t) || L[0];
      if (!t) return false;
      giveItem(ST, itemFor("other"), "R.A.P.E: " + tabName(t), {
        rpTab: TAB_ID(t),
        mode: "Held",
        wtype: "R.A.P.E",
        wSet: "Feathery",
        noCost: 1
      });
      const o = ST.items[ST.items.length - 1],
        why = regFirst("equipDeny", ST, o) || heldAssign(ST, o);
      if (why) {
        ST.items.pop();
        note(why + ".");
        return false;
      }
      return (
        tabName(t) + " Equipped (Weight " + rapeWeight(t) + "): its Integrated Equipment and its Traits can be used"
      );
    }
  },
  always: {
    sync(st) {
      rapeSync(st);
      // a Spell of the unit's kept up: only while it is Equipped and has Mana
      (st.cur.sustain || [])
        .filter(
          s => s.rapeBy && !rapeHeld(st).some(([t]) => TAB_ID(t) === s.rapeBy && (infMana(t) || (t.cur.mm | 0) > 0))
        )
        .slice()
        .forEach(s => sustainCancel(st, s.link, "the R.A.P.E's Traits can't be used any more"));
    },
    extraWeight: (st, w) => rapeHeld(st).reduce((a, [t]) => a + rapeWeight(t), w),
    upkeep(st, s) {
      const t = s.rapeBy && tabOf(s.rapeBy);
      if (!t || manaHave(t) < s.cost) return;
      manaSpend(t, s.cost);
      return s.name + " sustained (−" + s.cost + " Mana, " + tabName(t) + "'s)";
    },
    companions(st, g) {
      const L = rapeHeld(st)
        .map(([t]) => t)
        .filter(t => groupOf(t) !== g);
      L.forEach(t => placeIn0(t, g.id));
      return L.length ? L.map(tabName).join(", ") + " carried along (Equipped)" : "";
    }
  },
  rules: { scentless: 1 }, // Nosey Snout can't smell them
  // Mana at Zero: shut down, no longer able to fight
  block(st) {
    if (inBattle() && (st.cur.mm | 0) <= 0) return ["R.A.P.E", "Mana is Zero: shut down"];
    const ts = curTraitSpell(),
      off = ts && fxFlag(st, "liftOff");
    if (off && off.flags.liftOff === ts.name) return [ts.name, "Disabled by a Successful Attack"];
  },
  // the Power Source: Costs for its two Kinesis groups Halved (Rounded Down)
  manaCost(st, o, v) {
    const A = advOf(o, BYKEY[o.key]),
      ts = curTraitSpell(),
      L = rapeLift(st);
    // Propulsion: Levitation doesn't Cost Mana; Flight's Cost is Halved (Rounded Down)
    if (L && ts && ts.name === L[0]) return L[0] === "Levitation" ? 0 : fl(v / 2);
    if (A.power && ts && ts.e && (TECH_SRC[A.power] || []).includes(ts.e.g)) return fl(v / 2);
  },
  // Wheels / Tracks: changing Positions costs no AP
  moveCost(st, o, c) {
    return advOf(o, BYKEY[o.key]).move === "Wheels / Tracks" ? 0 : c;
  },
  // Stationary: no change of Position without Magic; Wheels / Tracks: all of them at 0 HP
  moveStop(st, o) {
    const m = advOf(o, BYKEY[o.key]).move,
      c = computeFor(st),
      W = c.parts.filter(p => /Leg/.test(p.n));
    if (m === "Stationary") return tabName(st) + " is Stationary: it can't change Position without Magic.";
    if (m === "Wheels / Tracks" && W.length && W.every(p => c.hpOf(p.n) <= 0))
      return tabName(st) + "'s wheels / tracks are all at 0 HP: it can't change Position.";
  },
  // inorganic body: Immune to Equipping Items
  equipDeny() {
    return "R.A.P.E can't Equip Items";
  },
  // inorganic body: immune to every Status Effect, the listed entries, Consumables / Concoctions / Ointments, and five Magic groups
  immune: RAPE_IMM_L,
  immuneTest(st, o, n, b, e) {
    const it = E.find(x => x.b === "Item" && x.n === b);
    return (
      !!STATUS[b] ||
      !!(e && e.b === "Magic" && RAPE_IMM_G.includes(e.g)) ||
      !!(it && /Consumable|Concoction|Ointment/.test(it.s || "")) ||
      /Concoction|Milk/.test(b)
    );
  },
  advanced: {
    init(o, e) {
      o.adv.power = "";
      o.adv.move = "Legs";
      o.adv.form = "Creature";
      o.adv.integ = [];
    },
    flags(o, e, f) {
      const A = advOf(o, e);
      if ((RAPE_MOVE[A.move] || [])[2]) f.noLegs = 1;
      if (A.form === "Object") {
        const ok = new Set();
        (A.integ || []).forEach(r => {
          const x = BYKEY[r.key];
          if (x) peRolls(x).forEach(k => ok.add(k));
        });
        f.rapeAllowed = [...ok];
      }
    },
    contrib(o, e, X) {
      const A = advOf(o, e);
      const b = RAPE_BAT[o.tier | 0] || RAPE_BAT[0];
      X.C.mmFixed = { v: b[2], src: e.n + " · " + b[0] + " battery" };
      if (A.move === "Stationary") X.add("GRA*", 2, e.n + " · Stationary");
    },
    chips(o, e) {
      const A = advOf(o, e),
        b = RAPE_BAT[o.tier | 0] || RAPE_BAT[0];
      return `<span class="chip">${b[0]} battery · ${b[2]} Mana</span>${A.power ? `<span class="chip">${esc(A.power)}</span>` : ""}<span class="chip">${esc(A.move || "Legs")}</span><span class="chip">${esc(A.form || "Creature")}</span>`;
    },
    raw(o, e) {
      const A = advOf(o, e),
        b = RAPE_BAT[o.tier | 0] || RAPE_BAT[0];
      return [
        "   Battery " +
          b[0] +
          " (" +
          b[2] +
          " Mana) · Power Source " +
          (A.power || "—") +
          " · " +
          (A.move || "Legs") +
          " · " +
          (A.form || "Creature")
      ].concat(
        (A.integ || []).filter(r => BYKEY[r.key]).map(r => "   Integrated: " + BYKEY[r.key].n + " → " + (r.part || "?"))
      );
    },
    ui(o, i, e) {
      const A = advOf(o, e);
      A.integ = A.integ || [];
      const b = RAPE_BAT[o.tier | 0] || RAPE_BAT[0];
      const mv = RAPE_MOVE[A.move || "Legs"];
      const hostParts = C.parts.filter(p => /Main Body|Arm|Tail|Tongue|Tentacle/.test(p.n)).map(p => p.n);
      const peOpts = [["", "— choose equipment —"]].concat(PE_LIST().map(x => [x.key, x.s + " · " + x.n]));
      const used = {};
      A.integ.forEach(r => {
        if (r.part) used[r.part] = (used[r.part] || 0) + 1;
      });
      const allowed = new Set();
      A.integ.forEach(r => {
        const x = BYKEY[r.key];
        if (x) peRolls(x).forEach(k => allowed.add(k));
      });
      const w = A.integ.reduce((a, r) => {
        const x = BYKEY[r.key];
        return a + (x ? itemProps(x, {}).w || 0 : 0);
      }, 0);
      const warns = [];
      if (ST.id.type !== "Enemy") warns.push("R.A.P.E is Enemy only");
      const bodyC = ST.chars
        .filter(x => x !== o && x.on !== false && BYKEY[x.key] && BYKEY[x.key].b === "Body")
        .map(x => BYKEY[x.key].n);
      if (A.form === "Object" && bodyC.length)
        warns.push("Objects are incompatible with all Body Characteristics: " + bodyC.join(", "));
      if (ST.status.length)
        warns.push("Immune to all Status Effects, but " + ST.status.map(s => s.name).join(", ") + " is active");
      if (ST.items.some(x => x.eq && !x.rpIn)) warns.push("R.A.P.E can't equip Items");
      Object.keys(used).forEach(p => {
        if (used[p] > 1) warns.push(p + " has " + used[p] + " integrated items; the limit is one per body part");
      });
      let h = `${warns.map(x => `<div class="warnline">⚠ ${esc(x)}</div>`).join("")}<div class="row"><div><label>Mana Battery</label>${sel(
        `chars.${i}.tier`,
        RAPE_BAT.map((x, j) => [j, x[0] + " (weight " + x[1] + ") · " + x[2] + " Mana"]),
        o.tier | 0
      )}<div class="tiny muted">Max Mana = battery (now ${C.stats.MM}); MR is 0. Shuts down at 0 Mana.</div></div>
      <div><label>Power Source</label>${sel(`chars.${i}.adv.power`, [["", "— choose Elemental —"]].concat(Object.keys(RAPE_PWR)), A.power || "")}<div class="tiny muted">${A.power ? "Costs for " + esc(RAPE_PWR[A.power]) + " are halved (rounded down)." : "Doesn't add Traits or let it use the Elemental in Battle."}</div></div>
      <div><label>Movement</label>${sel(`chars.${i}.adv.move`, Object.keys(RAPE_MOVE), A.move || "Legs")}<div class="tiny"><span class="pos">+</span> ${esc(mv[0])}<br><span class="neg">−</span> ${esc(mv[1])}</div></div>
      <div><label>Form</label>${sel(`chars.${i}.adv.form`, ["Creature", "Object"], A.form || "Creature")}<div class="tiny muted">${A.form === "Object" ? "Offensive Rolls only through integrated equipment; no ejaculation; a Unique Item others can equip (they use its Traits by draining its Mana)." : "All Offensive Rolls usable; can't be equipped by others."}</div></div></div>
     ${/Propulsion/.test(A.move || "") ? `<div class="flex small" style="margin-top:6px"><button class="sm" data-a="rapeHit">Successful attack landed (one the sheet didn't roll): disable ${A.move === "Powered Propulsion" ? "Flight" : "Levitation"} & Evasion (${A.move === "Powered Propulsion" ? 2 : 1} turn${A.move === "Powered Propulsion" ? "s" : ""})</button></div>` : ""}
     <div class="small" style="margin-top:10px"><b>Integrated Pacification Equipment</b> <span class="muted">· one per body part (Main Body / Arm / Tail / Tongue / Tentacle), used as a function of that part${A.form === "Object" ? ` · Object weight ${w}` : ""}</span></div>
     ${
       A.integ.length
         ? `<div class="tw"><table><tr><th>Equipment</th><th>Body part</th><th>Initiated by</th><th>Effect</th><th></th></tr>${A.integ
             .map((r, j) => {
               const x = BYKEY[r.key];
               return `<tr><td>${sel(`chars.${i}.adv.integ.${j}.key`, peOpts, r.key || "")}</td><td>${sel(`chars.${i}.adv.integ.${j}.part`, [["", "—"]].concat(hostParts), r.part || "")}</td><td class="small">${x ? esc(peInit(x)) : ""}</td><td class="tiny">${x ? esc(entrySummary(x)) : ""}</td><td><button class="sm danger" data-a="rapeRm" data-i="${i}" data-j="${j}">✕</button></td></tr>`;
             })
             .join("")}</table></div>`
         : `<div class="muted small">Nothing integrated yet.</div>`
     }
     <div class="flex small" style="margin-top:6px"><button class="sm" data-a="rapeAdd" data-i="${i}">+ Integrate equipment</button>${A.form === "Object" ? `<span>Usable Offensive Rolls: ${allowed.size ? [...allowed].map(k => `<span class="chip pos">${RNAME[k]}</span>`).join("") : '<span class="chip neg">none</span>'} <span class="muted">(others are disabled in the Actions and Reactions; Traits can still use them)</span></span>` : ""}</div>
     <details class="more" style="margin-top:8px"><summary>Immunities ▾</summary><div class="small">${esc(RAPE_IMMUNE)}</div></details>`;
      return h;
    }
  }
});
function dancerBroken(her, opp) {
  removeEffect(opp, (fxNamed(opp, "Sensational Dancer") || {}).id);
  addEffect(her, {
    name: "Rhythm broken",
    src: "Sensational Dancer",
    unique: 1,
    turns: 2,
    mods: { "ATT/": 2, "STR/": 2, "ESC/": 2, "LEW/": 2, "VIO/": 2 },
    note: "Her rhythm is thrown off: Attack, Struggle, Escape, Lewd and Violate halved"
  });
  return " · " + tabName(her) + "'s rhythm is broken (her rolls halved for 2 turns)";
}
const whisperTargets = i => {
  const t = tabOf(i.t);
  const g = i.g && ENC.groups.find(x => x.id === i.g);
  return t ? [t] : g ? g.members.map(tabOf).filter(Boolean) : [];
};
REG("Roper Tentacle", {
  order: 20,
  // a Tentacle Grapple binds one more limb (Singular Type: every free limb)
  always: {
    bound(st, p) {
      const A = tabOf(p.fromId);
      if (!A || !tentWith(A, "Roper Tentacle", p.using)) return;
      const L = C.parts.filter(x => LIMB_RE.test(x.n) && !st.bound[x.n] && x.n !== p.part);
      const take = boosted(A, "Roper Tentacle") ? L : L.slice(0, 1);
      take.forEach(x => {
        st.bound[x.n] = true;
        (st.boundStr = st.boundStr || {})[x.n] = p.bstr;
        (st.boundBy = st.boundBy || {})[x.n] = { by: p.fromId, name: p.from, with: p.using };
      });
      if (take.length) return " · Roper Tentacle: " + take.map(x => x.n).join(", ") + " also Bound";
    }
  }
});
// Rough Master: the Lewd or Violate Roll with the piece in Use takes the Attack Roll's dice and modifiers (roll.rmAtt); what it does
// to the Opponent stays the piece's
const rmOn = st =>
  !!st.roll.rmAtt && !!st.roll.peUse && ["LEW", "VIO"].includes(st.roll.type) && hasName(st, "Rough Master");
REG("Rough Master", {
  order: 5,
  orders: { "always.dice": 92, "always.caps": 92 },
  rollUI(st, o, rtype, ts, R) {
    if (!ts && ["LEW", "VIO"].includes(rtype) && R.peUse)
      return `<div class="shrink"><label>&nbsp;</label>${chk("roll.rmAtt", R.rmAtt, "Rolled with Attack (Rough Master)")}</div>`;
  },
  send(st, o, P) {
    if (rmOn(st) && P.pe) P.label += " (rolled with Attack)";
  },
  always: {
    dice(st, D) {
      if (!rmOn(st)) return;
      const k = st.roll.type;
      D[k] = D.ATT;
      if (D.disabled.has("ATT")) D.disabled.add(k);
      else D.disabled.delete(k);
      D.why.rm = "Rough Master: rolled with Attack";
    },
    caps(st, C0) {
      if (rmOn(st) && C0.rolls.ATT) C0.rolls[st.roll.type] = Object.assign({}, C0.rolls.ATT);
    }
  }
});
