// ======================= COMBAT UTILITY (Item registry plan, phase 5) =======================
const nearTabs = st => TABS.filter(t => t !== st && rangeBetween(st, t) === "Near");
const firstCopy = (st, o) => itemsNamed(st, BYKEY[o.key].n)[0] === o; // "Does not stack": only one copy counts
const wears = (t, n) => wornList(t).some(([r]) => BYKEY[r.key] && BYKEY[r.key].n === n);
const allyOf = (a, b) => a !== b && isAlly(a, b);
const trueAll = (t, d) => {
  if (vineOn(t)) return;
  const c = computeFor(t);
  c.parts.forEach(p => {
    t.hp[p.n] = Math.max(0, c.hpOf(p.n) - d);
  });
};

// ---- Sustained Spell helpers and team items
// Cheer Gear (the group rule): Sustained Spells cost 1 AP each turn instead of Mana; Dropped or Destroyed, All Sustained Spells end
const cheerUpkeep = function (st, o, s) {
  if (st.cur.ap < 1) return sustainCancel(st, s.link, "no AP for " + itemName(o));
  st.cur.ap--;
  return s.name + " sustained by " + itemName(o) + " (−1 AP)";
};
const cheerLost = function (st, o) {
  return sustainCancel(st, null, itemName(o) + " lost") || undefined;
};
const CHEER = { upkeep: cheerUpkeep, dropped: cheerLost, destroyed: cheerLost };
// Headphones (Earwear) on: boosts Sensational Dancer, Battle Dancer and Whirlwind Dance (read by those records)
const headphonesOn = st =>
  !!st && st.items.some(o => o.eq && !o.dropped && BYKEY[o.key] && BYKEY[o.key].n === "Earwear" && (o.tier | 0) === 2);
// st hears music: their own Headphones, or a Musical Instrument played (this turn of its player) by them or a Near / Far character
const musicOn = st =>
  headphonesOn(st) ||
  (!!st &&
    TABS.some(
      p =>
        (p === st || ["Near", "Far"].includes(rangeBetween(p, st))) &&
        p.items.some(
          o => o.eq && !o.dropped && BYKEY[o.key] && BYKEY[o.key].n === "Musical Instrument" && o.playing === p.cur.turn
        )
    ));
// the Pitch they hear: "Determined by the Combined Weight of All Equipped Instruments" of the one playing (Near / Far or themself);
// null when no one is playing
function musicPitch(st) {
  const p = TABS.find(
    p =>
      (p === st || ["Near", "Far"].includes(rangeBetween(p, st))) &&
      p.items.some(
        o => o.eq && !o.dropped && BYKEY[o.key] && BYKEY[o.key].n === "Musical Instrument" && o.playing === p.cur.turn
      )
  );
  return p
    ? p.items
        .filter(o => o.eq && !o.dropped && BYKEY[o.key] && BYKEY[o.key].n === "Musical Instrument")
        .reduce((a, o) => a + (+o.wt || 0), 0)
    : null;
}
const pitchIn = (st, lo, hi) => {
  const w = musicPitch(st);
  return w != null && w >= lo && w <= hi;
};
const INSTRUMENT_WT = {
  0: ["Feathery", 2],
  1: ["Light", 4],
  2: ["Medium", 8],
  4: ["Heavy", 16],
  8: ["Cumbersome", 32],
  16: ["Leaden", 64]
};
REG("Musical Instrument", {
  order: 5,
  // the Instrument Weight table: Weight | HP
  item: { byWeight: o => INSTRUMENT_WT[+o.wt || 0] },
  itemUI: (st, o, i) =>
    `<label class="inline">Weight ${sel(
      `items.${i}.wt`,
      [
        ["0", "Feathery"],
        ["1", "Light"],
        ["2", "Medium"],
        ["4", "Heavy"],
        ["8", "Cumbersome"],
        ["16", "Leaden"]
      ],
      String(o.wt || 0),
      'style="width:auto"'
    )}</label>${o.playing === st.cur.turn ? '<span class="tiny muted"> playing this turn</span>' : ""}`,
  use: {
    cost: { AP: 1 },
    run(st, o) {
      o.playing = st.cur.turn;
      return "Playing: Sensational Dancer, Battle Dancer and Whirlwind Dance improved for them and every Near or Far character until their next turn";
    }
  },
  // Battle Dancer hearing music (or Headphones): AP for Legs increased to +3
  always: {
    mods(st) {
      if (hasName(st, "Battle Dancer") && musicOn(st)) return [["AP", 1, "Battle Dancer (music: +3 AP for Legs)"]];
    },
    // Pitch: Sonic Boom | 16 Or Higher | Double Damage
    send(st, P) {
      if (st.roll.spForm === "Sonic Boom" && P.type === "SPELL" && (P.dmg | 0) > 0 && pitchIn(st, 16, Infinity)) {
        P.dmg *= 2;
        P.label += " (Pitch 16+: Double Damage)";
      }
    }
  }
});
// Megaphone: the listed voice special rolls reach everyone, allies and opponents alike (Command, Task, Triggered and Ronove: Dictate aren't rolls)
const MEGAPHONE = ["Sticks & Stones", "High-Pitched Shriek"];
const megaphoneOn = st =>
  !!st &&
  st.items.some(
    o => o.eq && !o.dropped && BYKEY[o.key] && BYKEY[o.key].n === "Megaphone"
  ); /* Debilitating Roar (an ability) reads it */
const MICROPHONE = ["Sticks & Stones", "High-Pitched Shriek"];
const voiceItem = (st, n) =>
  !!st && st.items.some(o => o.eq && !o.dropped && !o.broken && BYKEY[o.key] && BYKEY[o.key].n === n);
// their voice (Debilitating Roar, Command, Task, Triggered) reaches Far and Distant Characters: a Megaphone, a Photoacoustic
// Microphone or Projection
const voiceFar = st => megaphoneOn(st) || voiceItem(st, "Photoacoustic Microphone") || hasName(st, "Projection");
// why an Order, an Objective or a Phrase from by can't reach t ("The Character giving the Order must be Near"); "" when it can. In a
// Magical Bond (Wordless Connection) the words go mind to mind at Any Distance
const voiceShort = (by, t) =>
  !by || by === t || rangeBetween(by, t) === "Near" || voiceFar(by) || tpShared(by, t)
    ? ""
    : tabName(by) + " is " + rangeBetween(by, t) + ": they must be Near";
REG("Photoacoustic Microphone", {
  order: 20,
  orders: { targets: 20.06 },
  targets(st, o, L) {
    const sr = curSR();
    if (!(o.eq && !o.dropped && sr && MICROPHONE.includes(sr.name) && sr.aoe)) return;
    return TABS.filter(t => t !== st && (sr.aoe === "near" || !isAlly(t, st)));
  }
});
// O.R.A.L.: Prevents Oral Penetration (a gag's noOral) and its immunities
REG("O.R.A.L. (Oxygen Recycler Artificial Lung)", {
  order: 5,
  item: { on: /^(Extra )?Head/ }, // the Body Part it is worn on (Integrated Items)
  worn: { noOral: 1 },
  immune: [
    "Lightheaded",
    "Airhead",
    "On Your Knees For Your Queen",
    "On Your Knees For Your King",
    "Focalor: Drowning Effect Only", // read by focalorDrown (reg/item-seals.js)
    "Funny Funga: Mushroom Host Infection",
    "Aphrodisiac Breath",
    "Pheromone Attraction"
  ]
});
REG("Megaphone", {
  order: 20,
  orders: { targets: 20.05 },
  targets(st, o, L) {
    const sr = curSR();
    if (sr && MEGAPHONE.includes(sr.name)) return TABS.filter(t => t !== st);
  }
});
// Obedience Collar: anyone without Hypnotic Suggestion may order a Collared opponent (a d100, the suggestion table);
// a Hypnotic Suggestion owner uses the strengthened table through Hypnotic Suggestion itself; Spiral Pupils: a d200
REG("Obedience Collar", {
  order: 5,
  worn: { obedience: 1 },
  special: {
    roll: "CUR",
    noAP: 1,
    once: "turn",
    def: ["RES"],
    replace: 1,
    avail: () => TABS.some(t => t !== ST && !isAlly(t, ST) && collared(t)),
    ok: () => {
      const v = voiceBlock();
      if (v) return v;
      if (hasName(ST, "Hypnotic Suggestion")) return "Use Hypnotic Suggestion: the Collar strengthens it";
      const t = tabOf(ST.roll.vs);
      if (!t || !collared(t)) return "Order a Collared opponent";
      return rangeBetween(ST, t) === "Near" ? "" : "Opponent must be Near";
    },
    dice: () => {
      const t = tabOf(ST.roll.vs);
      return t && spiralOn(ST, t) ? 200 : 100;
    },
    ui: () => hypnoUI(),
    info: () => ({ hypno: ST.roll.hypno | 0, hypnoCloth: ST.roll.hypnoCloth || "" }),
    land: p => hypnoLand(p, "Obedience Collar")
  }
});
// Foam Finger: "One Sustained Spell can be maintained for 0 AP. Does not Stack": the first one they sustain (they all cost the
// same 1 AP with Cheer Gear); asked before the other Cheer Gear (order 4)
REG(
  "Foam Finger",
  Object.assign({ order: 4 }, CHEER, {
    upkeep(st, o, s) {
      if (firstCopy(st, o) && (st.cur.sustain || []).find(x => x.paid == null) === s)
        return s.name + " sustained by " + itemName(o) + " (0 AP)";
      return cheerUpkeep(st, o, s);
    }
  })
);
REG("Banner", {
  order: 5,
  ...CHEER,
  // +1 AP for allies under any Sustained Spell its holder cast (one Banner counts)
  aura: {
    mods(owner, o, st) {
      if (!firstCopy(owner, o) || !allyOf(st, owner)) return;
      if (fxList(st).some(x => x.sus && x.sus.by === TAB_ID(owner)))
        return [["AP", 1, "Banner (" + tabName(owner) + ")"]];
    }
  }
});
REG("Spirit Stick", {
  order: 5,
  ...CHEER,
  // +20 Resistance for its holder and their allies; dropped, −20 Resistance for all of them for 2 turns
  mods(st, o) {
    if (firstCopy(st, o)) return [["RES", 20, "Spirit Stick"]];
  },
  aura: {
    mods(owner, o, st) {
      if (firstCopy(owner, o) && allyOf(st, owner)) return [["RES", 20, "Spirit Stick (" + tabName(owner) + ")"]];
    }
  },
  dropped(st, o) {
    [st].concat(TABS.filter(t => allyOf(t, st))).forEach(t => rollFx(t, "Spirit Stick dropped", { RES: -20 }, 2));
    return ["the team's spirits drop: −20 Resistance for 2 turns", cheerLost(st, o)].filter(Boolean).join(" · ");
  }
});
REG("Iron Bell", {
  // ends every Sustained Spell maintained by its user and all Near characters; their Spell cooldowns are cleared
  use: {
    cost: { AP: 1 },
    run(st) {
      const L = [st].concat(nearTabs(st));
      const out = L.map(t => {
        const x = sustainCancel(t, null, "Iron Bell");
        t.cur.fxCD = {};
        return x ? tabName(t) + ": " + x : "";
      }).filter(Boolean);
      return out.length ? out.join(" · ") : "no Sustained Spells to end; cooldowns cleared";
    }
  }
});
// Spiritual Object: "Each Spiritual Object is attuned to One Elemental" (o.so: Wand, Cup, Dagger or Coin); Combat Spells cast with
// them always use it (Pure; o.soVer Corrupted, which needs Corruption Stage Sinful or Higher by the user's ruling, like the Corrupted
// Elemental Traits; Enemies have no Corruption and skip it); Equipped together: Wand + Dagger = Fulgur, Cup + Coin = Glacialis, All Four
// = Sacratus or Malignus (picked on the first one, o.soUse)
const soCorrOK = st =>
  st.id.type === "Enemy" || STAGE_ORDER.indexOf(computeFor(st).stage) >= STAGE_ORDER.indexOf("Sinful");
const SO_EL = { Wand: "Incendium", Cup: "Nympha", Dagger: "Ventus", Coin: "Terra" };
function soElems(st) {
  const k = new Set(itemsNamed(st, "Spiritual Object").map(x => x.so || "Wand")),
    L = [...k].map(x => SO_EL[x]);
  if (k.has("Wand") && k.has("Dagger")) L.push("Fulgur");
  if (k.has("Cup") && k.has("Coin")) L.push("Glacialis");
  if (k.size === 4) L.push("Sacratus", "Malignus");
  return L;
}
REG("Spiritual Object", {
  order: 5,
  itemUI(st, o, i) {
    const first = firstCopy(st, o),
      L = soElems(st);
    return (
      `<label class="inline">Object ${sel(`items.${i}.so`, Object.keys(SO_EL), o.so || "Wand", 'style="width:auto"')}</label>` +
      (first
        ? `<label class="inline">Combat Spells use ${sel(`items.${i}.soUse`, L, L.includes(o.soUse) ? o.soUse : L[0], 'style="width:auto"')}</label>` +
          chk(`items.${i}.soVer`, !!o.soVer, "Corrupted") +
          (o.soVer && !soCorrOK(st) ? '<span class="muted">needs Sinful or Higher: Pure is used</span>' : "")
        : "")
    );
  },
  // Combat Spells (a Spell roll with damage) carry the attuned Elemental, replacing any other
  send(st, o, P) {
    if (!firstCopy(st, o) || P.type !== "SPELL" || P.textSpell || !((P.dmg | 0) > 0)) return;
    const L = soElems(st),
      el = L.includes(o.soUse) ? o.soUse : L[0];
    if (!el) return;
    P.imbue = [];
    imbueCarry(P, /^(Sacratus|Malignus)$/.test(el) ? el : el + (o.soVer && soCorrOK(st) ? ": Corrupted" : ": Pure"));
    P.label += " (" + P.imbue[0] + ", Spiritual Object)";
  },
  // Minor and Moderate Combat Spells cost no Mana
  castCost(st, o, c) {
    if (!firstCopy(st, o)) return;
    const t = (st.roll.type || "").replace("SPELL:", "");
    if (t === "Minor" || t === "Moderate") return 0;
  }
});

// ---- Area tools
REG("Laser Pointer", {
  // Near characters with a Bestial Characteristic (not blindfolded) waste 1 AP unless their Resistance reaches 70
  use: {
    cost: { AP: 1 },
    run(st) {
      const L = nearTabs(st).filter(
        t =>
          t.chars.some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].s === "Bestial") &&
          !wears(t, "Blindfold") &&
          !hasName(t, "Blind Savant")
      );
      return L.length
        ? L.map(t => {
            const r = rollTotal(t, "RES");
            if (r.total >= 70) return tabName(t) + " ignores it (Resistance " + r.total + ")";
            t.cur.ap = Math.max(0, (t.cur.ap | 0) - 1);
            return tabName(t) + " chases the dot (Resistance " + r.total + ", −1 AP)";
          }).join(" · ")
        : "nobody Near is drawn to it";
    }
  }
});
REG("Professional Camera", {
  // the flash: Dazzled on all Near characters; a Near Apparition takes 20% of its Max HP
  use: {
    cost: { AP: 2 },
    run(st) {
      const L = nearTabs(st);
      if (!L.length) return "nobody Near";
      return L.map(t => {
        let x = immuneTo(t, "Dazzled")
          ? tabName(t) + " is immune to Dazzled"
          : t.status.some(s => s.name === "Dazzled")
            ? tabName(t) + " already Dazzled"
            : (t.status.push({ name: "Dazzled", turns: (STATUS.Dazzled || {}).turns ?? null }),
              tabName(t) + " Dazzled");
        if (hasName(t, "Apparition") && (!st.roll.vs || st.roll.vs === TAB_ID(t))) {
          const c = computeFor(t),
            d = fl((c.totalHPmax || c.stats.HP) * 0.2);
          t.hp["Main Body"] = Math.max(0, c.hpOf("Main Body") - d);
          x += " (Apparition: −" + d + " HP)";
        }
        return x;
      }).join(" · ");
    }
  }
});
// a light's Use: what it is (src), how many Turns an Apparition is lit, how far it reaches (far: Near or Far, else Near only)
const lightUse = (src, turns, far) => ({
  cost: { AP: 1 },
  run(st) {
    const out = [],
      rangeOf = t => (rangeBetween(st, t) === "Near" || (far && rangeBetween(st, t) === "Far") ? "in" : "Distant");
    TABS.filter(t => t !== st && rangeOf(t) !== "Distant" && recOf(t, "Apparition")).forEach(t => {
      const e = fxNamed(t, src + " (Apparition)");
      if (e) removeEffect(t, e.id);
      addEffect(t, {
        name: src + " (Apparition)",
        src,
        turns,
        flags: { appLit: 1 },
        note: "Lit by a " + src + ": affected by Physical Actions for " + turns + " Turn" + (turns > 1 ? "s" : "")
      });
      out.push(tabName(t) + " affected by Physical Actions for " + turns + " Turn" + (turns > 1 ? "s" : ""));
    });
    // a Shadow in range is dispersed too (darkDisperse, reg/magic-r-y.js)
    TABS.filter(t => t !== st && rangeOf(t) !== "Distant" && t.cur && t.cur.shadowAP).forEach(t => {
      const d = darkDisperse(t, src);
      if (d) out.push(d);
    });
    TABS.filter(t => rangeOf(t) !== "Distant").forEach(t =>
      fxList(t)
        .filter(x => x.sus && (E.find(e => e.n === x.sus.spell) || {}).g === "Umbrakinesis")
        .forEach(x => {
          fxEnd(t, x, src);
          out.push(x.name + " on " + tabName(t));
        })
    );
    return out.length ? "ended: " + out.join(", ") : "no Umbrakinesis Spell in range";
  }
});
REG("Flashlight", {
  // cancels Umbrakinesis Sustained Spells on Near or Far characters; an Apparition Near or Far is affected by Physical Actions
  // for 2 Turns (the Flashlight's own line, ruling 2026-11-27; appGhost reads the flag appLit)
  use: lightUse("Flashlight", 2, true)
});
// Cellphone, Flashlight: "Destroying Umbrakinesis Spells requires you to be right Near them … It's barely good enough to be used on
// Apparition Characters. The effect only lasts 1 Turn and they must be Near"
REG("Cellphone", { use: lightUse("Cellphone Light", 1, false) });
const EMP_TECH = /High Tech/;
REG("EMP Ray", {
  order: 5,
  // R.A.P.E: Disables One Roll chosen by Character (the one using the EMP Ray picks it here)
  itemUI: (st, o, i) =>
    `<label class="inline">R.A.P.E roll ${sel(
      `items.${i}.empRoll`,
      ALL_ROLLS.filter(k => k !== "SHD").map(k => [k, RNAME[k]]),
      o.empRoll || "ATT",
      'style="width:auto"'
    )}</label>`,
  // an item the EMP disabled works again once their next turn has passed
  always: {
    turnStart(st) {
      (st.items || []).forEach(o => {
        if (o.empOff != null && (st.cur.turn | 0) > o.empOff) delete o.empOff;
      });
    },
    battleEnd(st) {
      (st.items || []).forEach(o => delete o.empOff);
    }
  },
  // Near Opponents: Metallic Frame loses its Traits for a turn, Tool Conversion takes 5 True Damage on every body part,
  // their High Tech Items are Disabled for 1 Turn (a Cellphone's OD goes to Zero) (Doc of 2026-11-21); the other targets in its
  // table are rule text
  use: {
    cost: { AP: 1 },
    run(st, o) {
      const L = nearTabs(st).filter(t => !allyOf(t, st));
      if (!L.length) return "no Near Opponent";
      return L.map(t => {
        const x = [];
        const fx1 = (n, d) => addEffect(t, Object.assign({ name: "EMP: " + n, src: "EMP Ray", turns: 1 }, d));
        if (hasName(t, "Cybernetics")) {
          fx1("Cybernetics", {
            flags: { empCyber: 1 },
            note: "Humanoid Mods disabled; Non-Human Cybernetics can't be used"
          });
          x.push("Cybernetic Mods disabled for 1 turn");
        }
        if (hasName(t, "Refined Automatonic Pacification Equipment (R.A.P.E)")) {
          const k = (o && o.empRoll) || "ATT";
          fx1("R.A.P.E", { dis: [k], note: RNAME[k] + " Disabled" });
          x.push(RNAME[k] + " Disabled for 1 turn");
        }
        if (mechRec(t)) {
          if (mechFull(t)) {
            const m = {};
            for (const [k, v] of Object.entries((tierOf(BYKEY[mechRec(t).key], mechRec(t), 1) || [0, {}])[1] || {}))
              if (["OFF", "ESC", "STR", "EVA", "BPD"].includes(k) && v > 0) m[k] = -v;
            fx1("Mech Mode", { mods: m, note: "Roll and Damage Bonuses disabled" });
            if (t.coc) t.coc = "";
            x.push("Mech Mode's Roll and Damage Bonuses disabled for 1 turn, C.O.C.B.L.O.C on Manual");
          } else {
            fx1("Mech Suit", { flags: { mechLock: 1 }, note: "Can't transform to Mech Mode" });
            x.push("can't transform to Mech Mode for 1 turn");
          }
        }
        if (paPieces(t).length) {
          fx1("Power Armor", { flags: { paOff: 1 }, note: "Power Armor deactivated" });
          x.push("Power Armor deactivated for 1 turn");
        }
        if (itemsNamed(t, "Audio Recorder").length) x.push("Audio Recorder: all Recordings wiped");
        if (hasName(t, "Metallic Frame")) {
          addEffect(t, { name: "EMP: Traits disabled", src: "EMP Ray", turns: 1, flags: { traitsOff: 1 } });
          x.push("Traits disabled for 1 turn");
        }
        if (tcRobot(t)) {
          trueAll(t, 5);
          x.push("5 True Damage to every body part");
        }
        t.items
          .filter(
            o =>
              BYKEY[o.key] &&
              (EMP_TECH.test(BYKEY[o.key].s || "") || /^(Cellphone|Professional Camera)/.test(BYKEY[o.key].n)) && // a Cellphone is an Ordinary item in its own row
              !(REGS[BYKEY[o.key].n] && REGS[BYKEY[o.key].n].item && REGS[BYKEY[o.key].n].item.empProof)
          )
          .forEach(o => {
            if (/Cellphone/.test(BYKEY[o.key].n)) {
              o.od = 0;
              x.push(itemName(o) + " OD 0");
            } else {
              o.empOff = (t.cur.turn | 0) + 1; // itemActive: off until their next turn is over
              x.push(itemName(o) + " disabled for 1 turn");
            }
          });
        return tabName(t) + ": " + (x.join(", ") || "nothing electronic");
      }).join(" · ");
    }
  }
});
REG("Broom", {
  // 1 AP: sweeps away the Shinobi No Jutsu Traps, Rune Traps and Gooey Traps lying at their Position
  use: {
    cost: { AP: 1 },
    run(st) {
      const g = (groupOf(st) || {}).id,
        L = (ENC.traps || []).filter(
          tr => tr.group === g && /^Shinobi No Jutsu|Rune Trap|Gooey Trap/.test(tr.kind || "")
        );
      if (!L.length) return "nothing to sweep up here";
      ENC.traps = ENC.traps.filter(tr => !L.includes(tr));
      return "swept away: " + L.map(tr => tr.kind).join(", ");
    }
  }
});
// Poppet: a Magical Bond (one of the materials, taken from themselves or a Near character; 2 AP: obtaining and absorbing it) makes
// it the Subject: damage and healing done to it go to the Subject's chosen body part, Lewd / Violate on it force the Subject's
// Sensitivity Rolls (Violate: Penetration advances with no Struggle Roll; Virginity can't be taken: the rule text). Its OD is then
// the Subject's current Total HP; at 0 the Bond ends, and so it does after the Subject's Rest with it in their Inventory or a hit
// Imbued with Nympha: Pure. Fluid Transfer: a Consumable, Injectable or Concoction, Milk or Semen given to it reaches the Subject.
// o.ppAim: Spells, Authorities and Curse Rolls at the Subject go through it (at any distance). Its Modifications affect the Subject as
// if Equipped to their Main Body: a stand-in Item on the Subject (o.ppProxy: the Poppet's id) carries them (poppetProxy).
const poppetFluids = st =>
  (st.items || []).filter(
    x =>
      BYKEY[x.key] &&
      !x.dropped &&
      !x.stored &&
      itemUseRec(x) &&
      (x.vial || x.dubious || ["Consumable", "Medical"].includes(BYKEY[x.key].s))
  );
let PP_FEED = null; // the Subject while a fluid passes through the Poppet: no roll, no range
const poppetAims = (a, b) =>
  !!a && !!a.items && a.items.some(o => o.ppAim && !o.dropped && o.bond && o.bond.t === TAB_ID(b));
function poppetProxy(st) {
  const own = TABS.flatMap(t =>
    (t.items || []).filter(o => o.bond && o.bond.t === TAB_ID(st) && (o.mods || []).length)
  );
  if (!own.length && !(st.items || []).some(o => o.ppProxy)) return;
  st.items = st.items.filter(o => !o.ppProxy || own.some(x => x.id === o.ppProxy));
  own.forEach(x => {
    let q = st.items.find(o => o.ppProxy === x.id);
    if (!q)
      st.items.push(
        (q = {
          id: uid(),
          key: E.find(e => e.n === "Something of Note" && e.b === "Item").key,
          label: "Poppet's Modifications",
          mode: "Wearable",
          eq: true,
          qty: 1,
          tier: 0,
          hidden: 1,
          ppProxy: x.id
        })
      );
    q.mods = x.mods;
  });
}
function poppetFluid(st, o, s) {
  const f = o.ppFluid || "";
  if (f === "milk") {
    if ((trkGet(st, "mj") | 0) < 10) return (note("Needs 10 MJ."), false);
    trkAdd(st, "mj", -10);
    return "Milk (10 MJ) reaches " + tabName(s) + milkContact(s, st, true, 10);
  }
  if (/^semen/.test(f)) {
    const h = f.slice(6) || "Oral";
    return "Semen reaches " + tabName(s) + " (" + h + ")" + bcSemen(s, h, st);
  }
  const x = poppetFluids(st).find(y => y.id === f) || poppetFluids(st)[0];
  if (!x) return (note("Nothing to give it: a Consumable, an Injectable or a Concoction."), false);
  const to = x.to,
    nm = itemName(x);
  x.to = TAB_ID(s);
  PP_FEED = s;
  try {
    useItemNow(st.items.indexOf(x));
  } finally {
    PP_FEED = null;
    if (st.items.includes(x)) x.to = to;
  }
  return nm + " reaches " + tabName(s);
}
const POPPET_MAT = ["Blood", "Breast Milk", "Clothing Scrap", "Cum", "Hair", "Pussy Juices", "Sentimental Memento"];
const poppetOf = o => (o.bond && tabOf(o.bond.t)) || null;
const poppetHP = t => {
  const c = computeFor(t);
  return c.parts.reduce((a, p) => a + Math.max(0, c.hpOf(p.n)), 0);
};
const poppetActs = o =>
  poppetOf(o)
    ? [
        ["hurt", "Damage"],
        ["heal", "Heal"],
        ["lewd", "Lewd"],
        ["vio", "Violate"],
        ["fluid", "Fluid Transfer"],
        ["undo", "End the Bond"]
      ]
    : [["bond", "Bond"]];
const poppetAct = o => (poppetActs(o).some(a => a[0] === o.ppAct) ? o.ppAct : poppetActs(o)[0][0]);
// a material that can't be taken from t (the conditions the sheet tracks; the rest are taken on trust)
function poppetMatBlock(st, t, m) {
  const tC = computeFor(t);
  if (m === "Blood" && !t.status.some(s => s.name === "Bleed")) return tabName(t) + " isn't Bleeding";
  if (m === "Breast Milk" && (trkGet(st, "mj") | 0) < 10) return "needs 10 MJ";
  if (
    m === "Pussy Juices" &&
    (!tC.parts.length || !isExposed(t, "Genitalia") || (t.cur.pp | 0) < 100 || t.id.genitals === "Cock")
  )
    return tabName(t) + "'s Pussy must be Exposed, at 100+ PP";
  return "";
}
REG("Poppet", {
  order: 5,
  orders: { "always.sync": 36, "always.rest": 36 },
  always: {
    sync(st) {
      poppetProxy(st);
    },
    // "The Subject has a Successful Short Rest or Long Rest while the Poppet is in their Inventory"
    rest(st) {
      const L = (st.items || []).filter(o => o.bond && o.bond.t === TAB_ID(st) && BYKEY[o.key].n === "Poppet");
      L.forEach(o => {
        delete o.bond;
        o.od = itemProps(BYKEY[o.key], o).od;
      });
      return L.length ? "Poppet: the Transformation and the Bond are undone (their Rest)" : "";
    }
  },
  itemUI: (st, o, i) => {
    const s = poppetOf(o),
      act = poppetAct(o);
    let h = sel(`items.${i}.ppAct`, poppetActs(o), act, 'style="width:auto"');
    if (act === "bond") {
      const T = [st].concat(nearOf(st).filter(t => t !== st));
      h +=
        sel(
          `items.${i}.ppT`,
          T.map(t => [TAB_ID(t), tabName(t)]),
          o.ppT || TAB_ID(T[0]),
          'style="width:auto"'
        ) + sel(`items.${i}.ppMat`, POPPET_MAT, o.ppMat || POPPET_MAT[0], 'style="width:auto"');
    } else if (s && (act === "hurt" || act === "heal")) {
      const P = computeFor(s).parts.map(p => p.n);
      h +=
        sel(`items.${i}.ppPart`, P, P.includes(o.ppPart) ? o.ppPart : "Main Body", 'style="width:auto"') +
        num(`items.${i}.ppN`, o.ppN || 5, "s");
    } else if (s && act === "lewd") {
      // Hide zones missing from the Poppet's subject. GK
      const zones = Object.keys(ZONENAME)
        .filter(z => ["O", "B", "N", "A", "P", "CT", "CK"].includes(z) && zoneAvailable(s, z))
        .map(z => [z, ZONENAME[z]]);
      h += sel(
        `items.${i}.ppZone`,
        zones,
        zones.some(([z]) => z === o.ppZone) ? o.ppZone : zones[0][0],
        'style="width:auto"'
      );
    } else if (s && act === "vio")
      h += sel(`items.${i}.ppHole`, ["Oral", "Pussy", "Ass"], o.ppHole || "Pussy", 'style="width:auto"');
    else if (s && act === "fluid")
      h += sel(
        `items.${i}.ppFluid`,
        poppetFluids(st)
          .map(x => [x.id, itemName(x)])
          .concat(
            [["milk", "Milk (10 MJ)"]],
            st.id.genitals === "Cock" || st.id.genitals === "Both"
              ? ["Oral", "Pussy", "Ass"].map(x => ["semen:" + x, "Semen (" + x + ")"])
              : []
          ),
        o.ppFluid || "",
        'style="width:auto"'
      );
    if (s)
      h += chk(
        `items.${i}.ppAim`,
        o.ppAim,
        "Spells and Curse Rolls at " + tabName(s) + " go through it (any distance)"
      );
    if (s) h += `<span class="muted">Subject: ${esc(tabName(s))} (OD = Total HP ${poppetHP(s)})</span>`;
    return h;
  },
  use: {
    cost: o => (poppetAct(o) === "bond" ? { AP: 2 } : {}),
    run(st, o) {
      const act = poppetAct(o),
        s = poppetOf(o);
      if (act === "bond") {
        const t = tabOf(o.ppT) || st,
          m = o.ppMat || POPPET_MAT[0];
        if (t !== st && rangeBetween(st, t) !== "Near") {
          note("The material is taken from themselves or a Near character.");
          return false;
        }
        const why = poppetMatBlock(st, t, m);
        if (why) {
          note("Poppet (" + m + "): " + why + ".");
          return false;
        }
        if (m === "Breast Milk") trkAdd(st, "mj", -10);
        o.bond = { t: TAB_ID(t), mat: m };
        o.od = poppetHP(t);
        return "Poppet bonded to " + tabName(t) + " (" + m + "): it takes on their appearance";
      }
      if (!s) return false;
      if (act === "undo") {
        delete o.bond;
        o.od = itemProps(BYKEY[o.key], o).od;
        return "the Bond is undone";
      }
      const sC = computeFor(s);
      let out = "";
      if (act === "fluid") {
        const t = poppetFluid(st, o, s);
        if (t === false) return false;
        out = t;
      } else if (act === "hurt" || act === "heal") {
        const part = sC.parts.some(p => p.n === o.ppPart) ? o.ppPart : "Main Body",
          n = Math.max(0, +o.ppN || 0),
          was = sC.hpOf(part);
        s.hp[part] = act === "hurt" ? Math.max(0, was - n) : Math.min(sC.maxOf(part), was + n);
        out = tabName(s) + "'s " + part + " " + was + " → " + s.hp[part];
      } else if (act === "lewd") out = tabName(s) + ": " + sensAs(s, o.ppZone || "B", 0, "Poppet (Lewd)");
      else if (act === "vio") {
        const hole = o.ppHole || "Pussy",
          z = { Oral: "O", Pussy: "P", Ass: "A" }[hole];
        s.pen[hole] = Math.min(6, (s.pen[hole] | 0) + 1);
        out =
          tabName(s) +
          "'s " +
          hole +
          ": Stage " +
          s.pen[hole] +
          " (no Struggle Roll) · " +
          sensAs(s, z, 0, "Poppet (Violate)");
      }
      o.od = poppetHP(s);
      if (o.od <= 0) {
        delete o.bond;
        out += " · the Poppet's OD is 0: the Bond is undone";
      }
      return out;
    }
  },
  // aimed at: the damage goes to the Subject's Main Body (the attacker could pick the part: that's by hand)
  itemHit(st, o, A, p) {
    const s = poppetOf(o);
    // "Poppet is Successfully Targeted with an Action Imbued with Nympha: Pure"
    if (s && (p.imbue || []).includes("Nympha: Pure")) {
      delete o.bond;
      return { txt: "Poppet (Nympha: Pure): the Transformation and the Bond are undone", done: 1 };
    }
    if (!s || !(p.dmg > 0)) return;
    const c = computeFor(s);
    s.hp["Main Body"] = Math.max(0, c.hpOf("Main Body") - (p.dmg | 0));
    o.od = poppetHP(s);
    let txt = "Poppet: " + tabName(s) + "'s Main Body −" + (p.dmg | 0);
    if (o.od <= 0) {
      delete o.bond;
      txt += " · the Bond is undone";
    }
    return { txt, done: 1 };
  }
});
REG("Cross", {
  order: 5,
  // needs a Blessing; Near characters with the listed Characteristics, Magic Spell Traits or Curse Traits take 5 True Damage
  // × that count on every body part and their Sustained Spells end; they waste 1 AP to move Far (unable to move: the damage is
  // doubled); once per turn.
  // Carried, it gives immunity to a summoned Demon's Authority (the Seals).
  use: {
    cost: { AP: 1 },
    run(st, o) {
      if (!st.bc.some(b => BYKEY[b.key] && BYKEY[b.key].b === "Blessing" && !b.dis)) {
        note("The Cross needs its holder to be Blessed.");
        return false;
      }
      if (st.cur.crossTurn === st.cur.turn) {
        note("The Cross can be used once per turn.");
        return false;
      }
      st.cur.crossTurn = st.cur.turn;
      const out = nearTabs(st)
        .map(t => {
          if (entityOf(t) && !isAlly(t, st)) {
            t.cur.entity.gone = 1;
            return tabName(t) + " is banished";
          }
          const n = t.chars
            .concat(t.traits)
            .filter(
              x =>
                x.on !== false &&
                BYKEY[x.key] &&
                (CROSS_LIST.includes(BYKEY[x.key].n) ||
                  (BYKEY[x.key].b === "Magic" && /\bSpell\b/.test(BYKEY[x.key].meta || "")) ||
                  (BYKEY[x.key].b === "BCTrait" && /Curse/.test(BYKEY[x.key].g || "")))
            ).length;
          if (!n) return "";
          // they waste AP to move Far; if they are unable to move (no AP, a Leg / the Snake Body Bound, held in place), the
          // True Damage is Doubled
          const stuck =
            (t.cur.ap | 0) < 1 ||
            Object.keys(t.bound || {}).some(p => t.bound[p] && /Leg|Snake Body/.test(p)) ||
            !!fxFlag(t, "noMove");
          const d = 5 * n * (stuck ? 2 : 1);
          trueAll(t, d);
          let mv = "";
          if (!stuck) {
            t.cur.ap -= 1;
            placeIn(t, "new");
            mv = " · driven Far (−1 AP)";
          }
          const s = sustainCancel(t, null, "Cross");
          return (
            tabName(t) +
            ": " +
            d +
            " True Damage to every body part" +
            (stuck ? " (unable to move: doubled)" : "") +
            mv +
            (s ? " · " + s : "")
          );
        })
        .filter(Boolean);
      return out.length ? out.join(" · ") : "nobody Near is affected";
    }
  },
  // "by simply being on their person": carried counts, equipped or not (core.js immuneTo reads carriedImmune)
  carriedImmune(st, o, n) {
    return /^Seal: |Authority/.test(n);
  }
});
const CROSS_LIST = [
  "Perverted Thoughts",
  "Motionless Casting",
  "Surgical Precision",
  "Horny",
  "Serpentine Creature",
  "Undead",
  "Gemstone Host",
  "Utility Mage",
  "One Spell Pony",
  "Mana Barrier",
  "Mana Powered",
  "Prodigious Spellslinger",
  "Extra Extraordinary",
  "Perfect Miasma Control",
  "Magical Girl Transformation",
  "Carnal Mode Transformation",
  "Draconic Spirit",
  "Apparition",
  "Demonic",
  "Tarnished Heart",
  "Sin Embodiment",
  "Energy Blast",
  "Idol Love",
  "Polemokinesis",
  "Tainted",
  "Tool Conversion",
  "Otherworldly Entity",
  "Special Phenomenon Event Literalism Law (S.P.E.L.L) Creation"
];

// ---- Reactions
const MIRROR_TIERS = ["Minor", "Moderate", "Major", "Monumental", "Magnificent"];
// a Mirror's Weight sets the highest Spell Tier it can take (Light Minor … Leaden Magnificent); a Mirror saved with only a
// maxTier keeps it
const MIRROR_W = {
  Light: "Minor",
  Medium: "Moderate",
  Heavy: "Major",
  Cumbersome: "Monumental",
  Leaden: "Magnificent"
};
const mirrorMax = o => (o.mw ? MIRROR_W[o.mw] : o.maxTier) || "Minor";
REG("Mirror", {
  // 1 AP (this turn's or next turn's): an incoming Spell is reflected back at its caster if the Mirror can take its Tier,
  // otherwise the Mirror shatters
  item: { byWeight: o => [o.mw || Object.keys(MIRROR_W).find(k => MIRROR_W[k] === (o.maxTier || "Minor")), null] },
  order: 5,
  // "Spells that directly Target the Mirror will automatically Reflect back as long as the Mirror can handle the Spell Tier": a Spell
  // aimed at the Mirror itself (P.item) goes back to its caster, no AP, and doesn't reach it
  always: {
    targeted(st, P, A) {
      if (!P.item || !A || !(P.type === "SPELL" || P.textSpell)) return;
      const o = (st.items || []).find(x => x.id === P.item.id && (BYKEY[x.key] || {}).n === "Mirror");
      if (!o || MIRROR_TIERS.indexOf(P.tier || "Minor") > MIRROR_TIERS.indexOf(mirrorMax(o))) return;
      pushIncoming(A, st, {
        type: P.type,
        label: P.label + " (Mirrored)",
        total: P.total,
        dmg: P.dmg,
        tier: P.tier,
        textSpell: P.textSpell || null,
        imbue: P.imbue,
        part: "Main Body"
      });
      P.blockedBy = "aimed at the Mirror: reflected back at " + tabName(A);
    }
  },
  itemUI: (st, o, i) =>
    wPick(
      i,
      o,
      "mw",
      Object.keys(MIRROR_W),
      Object.keys(MIRROR_W).find(k => MIRROR_W[k] === (o.maxTier || "Minor"))
    ) + `<span class="tiny muted">holds up to ${mirrorMax(o)}</span>`,
  reaction: {
    has: () => hasItem(ST, "Mirror") && (novFree(ST, itemsNamed(ST, "Mirror")[0]) || apAhead(ST)),
    when: p => (p.type === "SPELL" || !!p.textSpell) && p.textSpell !== "Unseen Hand",
    label: "Mirror (reflect, 1 AP)",
    run: p => {
      const o = itemsNamed(ST, "Mirror")[0];
      const nov = novFree(ST, o),
        ap = nov ? "0 AP (Novelty Hat)" : spendDTF();
      if (nov) o.novTurn = ST.cur.turn;
      const tier = p.tier || "Minor";
      if (MIRROR_TIERS.indexOf(tier) > MIRROR_TIERS.indexOf(mirrorMax(o))) {
        if (o.novHat) o.od = 0;
        else ST.items.splice(ST.items.indexOf(o), 1);
        return { txt: ap + " · the Mirror shatters (" + tier + " is too strong)" };
      }
      const A = tabOf(p.fromId);
      if (A) {
        const back = Object.assign({}, p, {
          id: uid(),
          fromId: TAB_ID(ST),
          from: tabName(ST),
          label: p.label + " (Mirrored)",
          done: [],
          tried: [],
          part: "Main Body",
          cloth: null,
          multi: false
        });
        (A.incoming = A.incoming || []).push(back);
      }
      return { negate: 1, txt: ap + " · reflected back" + (A ? " at " + tabName(A) : "") };
    }
  }
});
const GEMS_ELEM = {
  Sunstone: "Incendium",
  Amethyst: "Fulgur",
  Celestite: "Glacialis",
  Jade: "Terra",
  Kyanite: "Ventus",
  Aquamarine: "Nympha",
  Labradorite: "Sacratus",
  Opal: "Malignus"
};
// charged, it halves "the Damage Potential used for the Effects of Corrupted Elementals" of its Elemental (encounter.js, imbue land)
const gemCorrHalf = (st, n) =>
  !!(IMBUE[n] && IMBUE[n].corrupt) &&
  itemsNamed(st, "Unrefined Gemstone").some(o => o.charged && o.charged === elemOf(n));
REG("Unrefined Gemstone", {
  order: 5,
  // 1 AP: absorbs an incoming action imbued with its gem's Elemental (negated, kept in o.abs); charged, it halves the damage of
  // that Pure Elemental. Its Use (1 AP) releases the absorbed action at a Target with the Original's Roll Strength, Once: the
  // Gemstone is then empty and needs to Absorb another Elemental
  itemUI: (st, o, i) => {
    const L = TABS.filter(t => t !== st && !isAlly(t, st));
    return (
      `<label class="inline">${sel(
        `items.${i}.gem`,
        Object.keys(GEMS_ELEM).map(g => [g, g + " (" + GEMS_ELEM[g] + ")"]),
        o.gem || "Sunstone",
        'style="width:auto"'
      )}</label>${o.charged ? '<span class="chip">charged</span>' : starGem(st, o) ? '<span class="chip">Starlight</span>' : ""}` +
      ((o.abs || starGem(st, o)) && L.length
        ? `<label class="inline">Release at ${sel(
            `items.${i}.to`,
            L.map(t => [TAB_ID(t), tabName(t)]),
            o.to || TAB_ID(L[0]),
            'style="width:auto"'
          )}</label>`
        : "")
    );
  },
  use: {
    cost: { AP: 1 },
    avail: o => !!o.abs || starGem(ST, o),
    run(st, o) {
      const L = TABS.filter(t => t !== st && !isAlly(t, st)),
        t = tabOf(o.to) && L.includes(tabOf(o.to)) ? tabOf(o.to) : L[0];
      if (t && starGem(st, o)) {
        starRay(st, t);
        return "released the Otherworldly Energy at " + tabName(t) + ": 60 Damage, Roll Strength 80";
      }
      if (!t || !o.abs) {
        note("No Target to release the absorbed Elemental at.");
        return false;
      }
      const a = o.abs;
      pushIncoming(t, st, Object.assign({}, a, { label: a.label + " (released from an Unrefined Gemstone)" }));
      delete o.abs;
      delete o.charged;
      delete o.to;
      return "released " + (a.imbue || []).join(", ") + " at " + tabName(t) + " (Roll Strength " + (a.total | 0) + ")";
    }
  },
  reaction: {
    has: () => itemsNamed(ST, "Unrefined Gemstone").some(o => !o.charged),
    when: p => (p.imbue || []).length > 0,
    label: "Unrefined Gemstone (absorb, 1 AP)",
    run: p => {
      const o = itemsNamed(ST, "Unrefined Gemstone").find(
        o => !o.charged && (p.imbue || []).some(n => elemOf(n) === GEMS_ELEM[o.gem || "Sunstone"])
      );
      if (!o) return { txt: "no Gemstone of this Elemental" };
      ST.cur.ap = Math.max(0, ST.cur.ap - 1);
      o.charged = GEMS_ELEM[o.gem || "Sunstone"];
      o.abs = {
        type: p.type,
        label: p.label || p.type,
        total: p.total | 0,
        dmg: p.dmg | 0,
        tier: p.tier || null,
        textSpell: p.textSpell || null,
        imbue: (p.imbue || []).slice(),
        part: p.part || "Main Body"
      };
      return { negate: 1, txt: "absorbed " + o.charged + " · −1 AP" };
    }
  },
  // Stolas: one empty Gemstone halves Pure Elementals' Damage and Corrupted ones' Damage Potential
  targeted(st, o, P) {
    if (P.dmgPot && !P.starHalf && starGem(st, o) && (P.imbue || []).some(n => IMBUE[n] && IMBUE[n].corrupt)) {
      P.starHalf = 1;
      P.dmgPot = fl(P.dmgPot / 2);
      P.label += " (Stolas: Damage Potential halved)";
    }
  },
  damaged(st, o, r, p) {
    if (r.d > 0 && !p.starDone && starGem(st, o) && (p.imbue || []).some(n => IMBUE[n] && !IMBUE[n].corrupt)) {
      p.starDone = 1;
      r.d = fl(r.d / 2);
      r.txt = (r.txt || "") + "Stolas: Pure Elementals halved · ";
    }
    if (o.charged && (p.imbue || []).includes(o.charged + ": Pure")) {
      r.d = fl(r.d / 2);
      r.txt = (r.txt || "") + "Unrefined Gemstone halves " + o.charged + " · ";
    }
    return r;
  },
  orders: { damaged: 20.03 }
});
// ---- Artificial Lift (Jetpack, Gravity Drive, Magnetic Rise, Jet Boots): 1 AP to change Elevation Level to Grounded, Floating, or
// Airborne (the Elevation buttons; the item's Use goes Grounded ↔ Airborne). The Elevation Levels give the Immunities, the Restraint
// rule and free movement. Turned off: they land safely; the item Destroyed or Disabled while Airborne: Freefall; while Floating: down,
// no fall (rulings 2026-12-08). Only One can be Chosen (Jet Boots included), and not with Roller Skates
const LIFT_ITEMS = ["Jetpack", "Gravity Drive", "Magnetic Rise", "Jet Boots"];
const LIFT_FX = "Artificial Lift (up)";
const liftWorks = st => (st.items || []).some(o => itemActive(o) && LIFT_ITEMS.includes(BYKEY[o.key].n));
function liftEquipBlock(st, o) {
  const other = (st.items || []).find(
    x => x !== o && x.eq && !x.dropped && BYKEY[x.key] && LIFT_ITEMS.includes(BYKEY[x.key].n)
  );
  if (other) return "Only One Artificial Lift item can be worn (" + itemName(other) + " is)";
  return hasItem(st, "Roller Skates") ? "Artificial Lift items can't be worn with Roller Skates" : "";
}
const LIFT_USE = {
  cost: { AP: 1 },
  run(st, o) {
    const e = fxNamed(st, LIFT_FX);
    if (e) {
      removeEffect(st, e.id);
      // turned off: they land safely, unless something else keeps them up
      if (aloft(st) && !elevMeans(st, elevOf(st)).length) elevSet(st, "Grounded", "Artificial Lift");
      return "Artificial Lift: Grounded";
    }
    if (groundedFx(st)) {
      note(tabName(st) + " is forcibly Grounded: the Artificial Lift can't take off.");
      return false;
    }
    elevLiftFx(st);
    if (!aloft(st)) elevSet(st, "Airborne", "Artificial Lift");
    return "Artificial Lift: " + elevOf(st) + " (" + itemName(o) + ")";
  }
};
REG("Jet Boots", {
  item: { on: /Leg/ },
  order: 0, // explicit: the default its reaction always ran at
  equipBlock(st, o) {
    return hasItem(st, "Footwear")
      ? "Jet Boots can't be worn with Footwear"
      : clawFeetBlock(st, "Jet Boots") || liftEquipBlock(st, o);
  },
  use: LIFT_USE,
  orders: { "always.sync": 5 },
  // the lift item gone (Destroyed, Disabled, taken off) while up through it: Airborne, Freefall; Floating, down with no fall
  always: {
    sync(st) {
      const e = fxNamed(st, LIFT_FX);
      if (!e || liftWorks(st)) return;
      removeEffect(st, e.id);
      const f = fallDown(st, "Artificial Lift");
      if (!f && elevOf(st) === "Floating" && !elevMeans(st, "Floating").length)
        elevSet(st, "Grounded", "Artificial Lift");
      st.log.unshift({
        title: "Artificial Lift",
        body: "The item no longer works" + (f ? ": " + f : ": Grounded"),
        turn: st.cur.turn,
        t: Date.now()
      });
    }
  }
  // One Additional Evasion Roll after a Failed Roll while Floating: the Elevation reaction (Flight's record, elevExtraEva)
});

// ---- Flight gear (the AP for changing position is rule text)
REG("Gravity Drive", {
  // grants Feather Weight whenever equipped (user ruling 2026-11-12; engine.js weightGrant)
  item: { grants: "Feather Weight" },
  equipBlock: (st, o) => liftEquipBlock(st, o),
  use: LIFT_USE,
  tipNote:
    "Ruling: Feather Weight applies whenever the Gravity Drive is equipped, not only while up (an owned Lead Weight is set aside meanwhile). The Gyrokinesis immunity is while Floating or Airborne.",
  immuneTest(st, o, n, b, e) {
    return !!(e && e.g === "Gyrokinesis" && aloft(st));
  }
});
// ---- C.O.N.D.O.M.S. (2026-11-12 text and the user's rulings of 2026-11-14): toggled On / Off for 1 AP, also as a reaction to an
// incoming roll. On, its Bubble stops every roll aimed at the wearer, True Damage included; only Direct Damage stresses it: each
// of its Three Layers takes a single Attack, and with all three burst the Bubble is down (rolls land) until the Layers recover.
// They all recover a number of turns after the first one took damage (Light 5 … Leaden 1), and on a Short or Long Rest. At 0 OD
// the Bubble bursts too and can't recover until the CONDOMS is repaired. State on the item: o.bubble (On), o.layers (3),
// o.layerAt (the turn the first Layer took damage)
const CONDOMS = "C.O.N.D.O.M.S. (Compact Omnidirectional Non-Euclidean Dome Oscillating Molecular",
  CD_RECOVER = [5, 4, 3, 2, 1];
const cdItem = st => (st.items || []).find(o => itemActive(o) && (BYKEY[o.key] || {}).n === CONDOMS);
const cdBroken = o => o.od != null && o.od <= 0;
const cdLayers = o => (cdBroken(o) ? 0 : (o.layers ?? 3));
const cdUp = o => !!o && !!o.bubble && cdLayers(o) > 0;
// Toggled On (2026-11-15 text): no Changing Position, Sustained Spells to or from the wearer held; until Toggled Off (or broken)
const cdOn = o => !!o && !!o.bubble && !cdBroken(o);
// Toggling it On: "All Bound Limbs or Limbs the Wearer themselves have Bound will be Automatically Freed"; "Both the Wearer and
// those they are Penetrating or being Penetrated by will be Immediately Separated" (Restraints binding them come off too)
function cdSeparate(st) {
  let n = releaseAll(st);
  for (const l in st.bound || {})
    if (st.bound[l]) {
      freeLimb(st, l);
      n++;
    }
  for (const h in st.pen || {})
    if ((st.pen[h] | 0) > 0) {
      endPen(st, h, "C.O.N.D.O.M.S.");
      n++;
    }
  if ((st.peApplied || []).some(r => (BYKEY[r.key] || {}).s === "Restraints"))
    st.peApplied = st.peApplied.filter(r => {
      const e = BYKEY[r.key];
      if (e && e.s === "Restraints") {
        peOff(st, r);
        n++;
        return false;
      }
      return true;
    });
  return n ? " · Bound limbs freed and Penetration separated" : "";
}
// Sustained Spells: the wearer's on anyone or anything outside themselves, and others' on the wearer, stop affecting them while
// it is On; the effects wait in cur.cdHeld and come back when it is Toggled Off (dropped if the Spell ended meanwhile)
function cdHoldSync(st) {
  const me = TAB_ID(st),
    on = t => !!t && cdOn(cdItem(t)),
    mine = on(st);
  const hold = e => e.sus && e.sus.by !== me && (mine || on(tabOf(e.sus.by)));
  const alive = e => {
    const c = tabOf(e.sus.by);
    return !!c && (c.cur.sustain || []).some(s => s.link === e.sus.link);
  };
  const T = fxList(st),
    H = st.cur.cdHeld || [];
  const out = T.filter(hold),
    back = H.filter(e => !hold(e) && alive(e));
  if (!out.length && H.length === back.length + H.filter(e => hold(e) && alive(e)).length && !back.length) return;
  st.temps = T.filter(e => !out.includes(e)).concat(back);
  const keep = H.filter(e => hold(e) && alive(e)).concat(out);
  if (keep.length) st.cur.cdHeld = keep;
  else delete st.cur.cdHeld;
}
// the Bubble meets an incoming roll: stopped; Direct Damage bursts a Layer (and starts the recovery count)
function cdStop(st, o, p) {
  const direct = (p.dmg | 0) > 0;
  let t = "stopped by the Bubble";
  if (direct) {
    if (o.layerAt == null) o.layerAt = st.cur.turn;
    o.layers = cdLayers(o) - 1;
    t += ": a Layer bursts (" + o.layers + " / 3 left" + (o.layers ? "" : ", the Bubble is down") + ")";
  }
  return { negate: 1, name: "C.O.N.D.O.M.S.", txt: t };
}
REG(CONDOMS, {
  order: 5,
  itemUI: (st, o) =>
    `<span class="${cdUp(o) ? "" : "muted"}">${o.bubble ? "On" : "Off"}${(st.cur.cdHeld || []).length ? " · Sustained Spells held: " + [...new Set(st.cur.cdHeld.map(e => e.name))].join(", ") : ""} · Layers ${cdLayers(o)} / 3${cdBroken(o) ? " · broken: no recovery until repaired" : o.layerAt != null && cdLayers(o) < 3 ? " · back in " + Math.max(0, CD_RECOVER[o.tier | 0] - (st.cur.turn - o.layerAt)) + " turn(s)" : ""}</span>`,
  use: {
    cost: { AP: 1 },
    run(st, o) {
      o.bubble = !o.bubble;
      return "C.O.N.D.O.M.S. " + (o.bubble ? "On" + cdSeparate(st) : "Off");
    }
  },
  // "Even Changing Position is Impossible" while it is On; nobody can move them either
  moveStop(st, o) {
    if (cdOn(o)) return tabName(st) + " can't Change Position while the C.O.N.D.O.M.S. is On.";
  },
  moveBlock(st, o) {
    if (cdOn(o)) return "C.O.N.D.O.M.S. is On: they can't be moved";
  },
  // On: every roll aimed at the wearer is stopped as it arrives
  always: {
    autoReact(st, p) {
      const o = cdItem(st);
      if (cdUp(o)) return cdStop(st, o, p);
    },
    sync(st) {
      cdHoldSync(st);
    }
  },
  // Off: toggling it On is a Reactionary Action (1 AP), and the Bubble then meets this roll
  reaction: {
    has: () => {
      const o = cdItem(ST);
      return !!o && !o.bubble && cdLayers(o) > 0;
    },
    when: () => true,
    label: "C.O.N.D.O.M.S. On (1 AP)",
    run: p => {
      const o = cdItem(ST);
      if (auto("abilityCost")) {
        if (ST.cur.ap < 1) return { txt: "needs 1 AP" };
        ST.cur.ap -= 1;
      }
      o.bubble = true;
      const sep = cdSeparate(ST);
      const r = cdStop(ST, o, p);
      return { negate: 1, txt: "toggled On (−1 AP for their current turn), " + r.txt + sep };
    }
  },
  turnStart(st, o, notes) {
    if (cdBroken(o)) {
      o.layers = 0;
      delete o.layerAt;
      return;
    }
    if (o.layerAt == null && cdLayers(o) < 3) o.layerAt = st.cur.turn; // repaired: the count starts again
    if (o.layerAt != null && st.cur.turn - o.layerAt >= CD_RECOVER[o.tier | 0]) {
      o.layers = 3;
      delete o.layerAt;
      notes.push("C.O.N.D.O.M.S.: all three Layers recovered");
    }
  },
  rest(st, o) {
    if (cdBroken(o) || cdLayers(o) >= 3) return;
    o.layers = 3;
    delete o.layerAt;
    return "C.O.N.D.O.M.S.: Layers recovered";
  },
  destroyed(st, o) {
    o.layers = 0;
    delete o.layerAt;
    return "the Bubble bursts and can't recover until the C.O.N.D.O.M.S. is repaired";
  },
  // while On, the wearer can't meaningfully interact with anything outside the Bubble
  rollUI(st, o, rtype) {
    if (!o.bubble || !rtype || !(st.roll.vs || "").length) return "";
    return `<div class="warnline small" style="flex-basis:100%">C.O.N.D.O.M.S. is On: the wearer can't interact with anything outside the Bubble.</div>`;
  }
});
REG("Magnetic Rise", {
  order: 5,
  item: { empProof: 1 },
  equipBlock: (st, o) => liftEquipBlock(st, o),
  use: LIFT_USE,
  // +1 AP for Position Change and the Magnokinesis Immunity while Floating or Airborne
  immuneTest(st, o, n, b, e) {
    return !!(e && e.g === "Magnokinesis" && aloft(st));
  },
  moveCost(st, o, c) {
    return aloft(st) ? Math.max(0, c - 1) : c;
  }
});

// ---- Augmented Reality Visor: switched between modes for 1 AP (Use). Aim Assist: two Offensive rolls, the higher vs Far /
// Distant targets and the lower vs Near ones; Thermal: unaffected by stealth and invisibility, except an
// Undead's. Scanner: the Scanned Opponent's positive Roll Modifiers from Body Characteristics are ignored (effect "Scanned", flag
// scanned: engine.js). X-Ray: Double Damage to Armor CD, Shields and Wall (P.xrayX), Near Targets only.
const VISOR = ["Off", "Scanner", "Aim Assist", "Thermal", "X-Ray"];
const visorBlinds = (imb, label) =>
  (imb || []).some(n => /^(Incendium|Sacratus)/.test(n)) || /Flashbang|Flasher/.test(label || "");
function visorBlind(st, o) {
  if (fxNamed(st, "Visor overwhelmed")) return;
  addEffect(st, {
    name: "Visor overwhelmed",
    src: "Augmented Reality Visor (Thermal)",
    turns: 1,
    dis: OFFR.concat(["EVA"]),
    note: "Thermal sensors overwhelmed: Offensive and Evasion Rolls Disabled"
  });
}
const SCAN_OFF = OFFR.concat(["OFF", "CORE"]),
  SCAN_RX = ["REACT", "CORE", "EVA", "RES", "ESC", "STR", "BAR", "SHD"];
const visorMode = (st, m) =>
  !!st &&
  (st.items || []).some(
    o => o.eq && !o.dropped && o.mode2 === m && BYKEY[o.key] && BYKEY[o.key].n === "Augmented Reality Visor"
  );
// Thermal sees v through Stealth and Invisibility; "Undead Characters are Immune" (no heat signature)
const thermalSees = (v, t) => visorMode(v, "Thermal") && !hasName(t, "Undead");
const thermalCold = (v, t) => visorMode(v, "Thermal") && hasName(t, "Undead");
// double damage to what protects the Target (the Horny Spiral's and the X-Ray's)
const guardX = p => (p.spiralX || 1) * (p.xrayX || 1);
REG("Augmented Reality Visor", {
  order: 5,
  item: { on: /^(Extra )?Head/ },
  // X-Ray: Double Damage to All Armor CD, Shields and Wall
  send(st, o, P) {
    if (o.mode2 === "X-Ray" && (P.type === "ATT" || P.type === "SPELL")) P.xrayX = 2;
  },
  always: {
    // the scan ends once the Visor is off, in another Mode, or not worn by them any more
    sync(st) {
      const e = fxNamed(st, "Scanned"),
        A = e && tabOf(e.by);
      if (e && !visorMode(A, "Scanner")) removeEffect(st, e.id);
    }
  },
  // X-Ray: can inflict Broken and Concussed
  physStatus(st, o, L, key) {
    if (key === "ATT" && o.mode2 === "X-Ray")
      return L.concat([
        { n: "Broken", src: "X-Ray" },
        { n: "Concussed", src: "X-Ray" }
      ]);
  },
  itemUI: (st, o, i) =>
    `<span class="muted">Mode: ${esc(o.mode2 || "Off")}${o.mode2 === "Scanner" ? " · Use again (1 AP) Scans the chosen target" : ""}</span><label class="inline">switch to ${sel(`items.${i}.next`, VISOR, o.next || "Aim Assist", 'style="width:auto"')}</label>`,
  use: {
    cost: { AP: 1 },
    run(st, o) {
      o.mode2 = o.next || "Aim Assist";
      // "Only One Opponent can be Scanned at a time. Switching to a Different Opponent will require 1 AP": using it again in Scanner
      const me = TAB_ID(st),
        t = st.roll.vs && tabOf(st.roll.vs);
      TABS.forEach(x => {
        const e = fxNamed(x, "Scanned");
        if (e && e.by === me) removeEffect(x, e.id);
      });
      if (o.mode2 !== "Scanner") return "Visor: " + o.mode2;
      if (!t || isAlly(t, st)) return "Visor: Scanner (pick an Opponent as the target and Use it again to Scan them)";
      addEffect(t, {
        name: "Scanned",
        src: "Augmented Reality Visor",
        by: me,
        flags: { scanned: 1 },
        note: "Positive Roll Modifiers from Body Characteristics are ignored in Rolls against " + tabName(st)
      });
      return "Visor: Scanner, " + tabName(t) + " is Scanned";
    }
  },
  raw(st, o, r, dice, type) {
    if (o.mode2 !== "Aim Assist" || !OFFR.includes(type)) return;
    const T = rollTargets()[0];
    if (!T || T === st) return;
    const r2 = rnd(dice),
      far = rangeBetween(st, T) !== "Near",
      v = far ? Math.max(r, r2) : Math.min(r, r2);
    return [v, "Aim Assist: " + r + " / " + r2 + ", the " + (far ? "higher" : "lower") + " counts"];
  },
  immuneTest(st, o, n) {
    return o.mode2 === "Thermal" && /^(Bael|Stealth|False Doll|Invisibility|Stalker Tentacle)/.test(n);
  },
  // X-Ray: their vision is limited to only Near Targets
  actGate(st, o, key, spell, ts, T) {
    if (o.mode2 !== "X-Ray" || !key) return;
    const far = (T || []).filter(t => t !== st && rangeBetween(st, t) !== "Near");
    if (far.length) return "X-Ray: the Visor only sees Near Targets (" + far.map(tabName).join(", ") + ")";
  },
  // Thermal: Incendium, Sacratus, Shinobi No Jutsu: Flashbang or Flasher used by them or Targeting them, regardless of Success,
  // overwhelms the sensors: Offensive and Evasion Rolls Disabled for 1 Turn
  afterRoll(st, o) {
    if (o.mode2 === "Thermal" && visorBlinds(st.roll.imbue, st.roll.type || "")) visorBlind(st, o);
  },
  targeted(st, o, P) {
    if (o.mode2 === "Thermal" && visorBlinds(P.imbue, P.label || "")) visorBlind(st, o);
  },
  abilityUsed(st, o, e) {
    if (o.mode2 === "Thermal" && e && /^Flasher$/.test(e.n || e)) visorBlind(st, o);
  }
});

// ---- The milk set: Pressure Tank stores Milk Jugs (MJ tracker) from its Suction Cups each turn while on; Milk Rifle's
// Attacks spend up to its limit as Extra Physical Damage
const TANK_MAX = { Light: 100, Medium: 200, Heavy: 400, Cumbersome: 800, Leaden: 1600 },
  TANK_OD = { Light: 20, Medium: 40, Heavy: 80, Cumbersome: 160, Leaden: 320 },
  RIFLE_MAX = { Feathery: 10, Light: 20, Medium: 40, Heavy: 80, Cumbersome: 160, Leaden: 320 },
  RIFLE_OD = { Feathery: 5, Light: 10, Medium: 20, Heavy: 40, Cumbersome: 80, Leaden: 160 };
const wPick = (i, o, key, L, def) =>
  `<label class="inline">Weight ${sel(`items.${i}.${key}`, L, o[key] || def, 'style="width:auto"')}</label>`;
// the Milk in a Pressure Tank (o.mj) is part of the owner's Milk Jugs; spending Milk empties tanks too (capped by the pool)
const tankMj = (st, o) => Math.min(o.mj | 0, trkGet(st, "mj"));
// S.P.L.U.R.T: Three Items (Suction Cups, Pressure Tank, Milk Rifle), the Cups and the Rifle Connected to the Tank: Dropping one of them
// only Unequips it, and they can't be taken; the Tank Dropped or taken takes All Three along (itemDrop, takeItem, takeBlock). "Requires
// Character to be Lactating": to Equip any of the Three
const SPL_PARTS = ["Suction Cups", "Milk Rifle"];
const splName = o => (o && (BYKEY[o.key] || {}).n) || "";
const splTank = st => (st.items || []).find(o => splName(o) === "Pressure Tank" && !o.dropped);
const splLinked = (st, o) => SPL_PARTS.includes(splName(o)) && !!splTank(st);
// the Cups and the Rifle that go with a Tank which leaves (none while another Tank stays)
const splWith = (st, o) =>
  splName(o) === "Pressure Tank" && !(st.items || []).some(x => x !== o && splName(x) === "Pressure Tank" && !x.dropped)
    ? (st.items || []).filter(x => SPL_PARTS.includes(splName(x)) && !x.dropped && !isInteg(x))
    : [];
const splCups = st =>
  (st.items || []).filter(
    o => splName(o) === "Suction Cups" && (itemActive(o) || isInteg(o)) && (o.attached || cupsIn(st, o))
  );
const splLactating = st =>
  (st.status || []).some(s => s.name === "Lactating") || !!(st.preg && (st.preg.stage === "B" || st.preg.stage >= 4));
const splDeny = st => (splLactating(st) ? "" : "S.P.L.U.R.T Requires the Character to be Lactating");
REG("S.P.L.U.R.T (Super Pressurized Lactation Udder Rifle and Tank)", {
  order: 5,
  use: {
    carried: true,
    cost: {},
    run(st, o) {
      ["Suction Cups", "Pressure Tank", "Milk Rifle"].forEach(n => giveItem(st, n, "", { eq: false }));
      const i = st.items.indexOf(o);
      if (i >= 0) st.items.splice(i, 1);
      return "its Three Items are in the Inventory: Suction Cups, Pressure Tank and Milk Rifle (pick the Tank's and the Rifle's Weight)";
    }
  }
});
REG("Pressure Tank", {
  order: 5,
  equipBlock: st => splDeny(st),
  // "Extraction can be Toggled On or Off for 1 AP"
  use: {
    cost: { AP: 1 },
    run(st, o) {
      if (!o.on2 && tankMj(st, o) >= TANK_MAX[o.tw || "Light"]) {
        note("The Pressure Tank is full.");
        return false;
      }
      o.on2 = !o.on2;
      return "Extraction Toggled " + (o.on2 ? "On" : "Off");
    }
  },
  item: { byWeight: o => [o.tw || "Light", TANK_OD[o.tw || "Light"]] }, // its Size is its Weight; OD by Size
  itemUI: (st, o, i) =>
    wPick(i, o, "tw", Object.keys(TANK_MAX), "Light") +
    `<span class="muted">Extraction ${o.on2 ? "On" : "Off"} · ${tankMj(st, o)} / ${TANK_MAX[o.tw || "Light"]} MJ</span>`,
  // extracting: the sprayed Milk goes into the tank, up to its size; full, extraction turns off
  orders: { milkStore: 4 }, // before the Suction Cups: "MJ is then stored inside the Tank"
  milkStore(st, o, n, src) {
    if (!o.on2 || !splCups(st).length) return; // "Milk cannot be collected if the Suction Cups are Detached"
    const mx = TANK_MAX[o.tw || "Light"],
      have = tankMj(st, o),
      k = Math.min(n, mx - have);
    if (k <= 0) {
      o.on2 = false;
      return;
    }
    o.mj = have + k;
    mjGain(st, k, src);
    if (o.mj >= mx) o.on2 = false;
    return k + " MJ into the Pressure Tank" + (o.mj >= mx ? " (full: extraction off)" : "");
  },
  turnStart(st, o, notes) {
    if (o.mj) o.mj = tankMj(st, o);
    if (!o.on2) return;
    const cups = splCups(st).length; // "per Suction Cup attached to them"
    if (!cups) return;
    for (let k = 0; k < cups && o.on2; k++) notes.push("Pressure Tank: " + sensAs(st, "N", 0, "Pressure Tank"));
  },
  // OD 0: the Milk inside is lost for good
  destroyed(st, o) {
    const n = tankMj(st, o);
    if (n) {
      mjSpend(st, n);
      o.mj = 0;
      return "the Pressure Tank's " + n + " MJ are lost";
    }
  }
});
REG("Milk Rifle", {
  order: 5,
  equipBlock: st => splDeny(st),
  // its Weight is picked on the row (rw); the OD goes with it
  item: { weapon: 1, byWeight: o => [o.rw || "Feathery", RIFLE_OD[o.rw || "Feathery"]] },
  itemUI: (st, o, i) =>
    wPick(i, o, "rw", Object.keys(RIFLE_MAX), "Feathery") +
    `<label class="inline">MJ per shot ${num(`items.${i}.mjShot`, o.mjShot | 0, "xs", 'min="0"')}</label>`,
  // the EPD of an Attack with it is the MJ spent (up to its limit; taken from the MJ tracker)
  itemEPD(st, o, ep, it) {
    if (it !== o) return;
    const n = Math.min(o.mjShot | 0, RIFLE_MAX[o.rw || "Feathery"], trkGet(st, "mj") | 0);
    return n;
  },
  offensiveRoll(st, o, key) {
    if (key !== "ATT" || st.roll.weapon !== o.id) return;
    const n = Math.min(o.mjShot | 0, RIFLE_MAX[o.rw || "Feathery"], trkGet(st, "mj") | 0);
    if (n) {
      trkAdd(st, "mj", -n);
      return " · Milk Rifle: −" + n + " MJ";
    }
  }
});
