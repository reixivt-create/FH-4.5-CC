// ======================= REGISTRY: Body Characteristics =======================
// One REG("Name", { … }) per entry, in alphabetical order. Slots and their arguments: see reg/core.js.
REG("Aggressive", {
  apOnly: { label: "Tentacle", re: /^Tentacle$/, lost: apPartLost }
});
// Amorphous Blob (tiers = States: Solid, Semi-Solid, Liquid). Solid: immune to Physical Status Effects but Knock Down;
// Semi-Solid: immune to all of them, Direct Physical Damage halved, Combat Spells ×2; Liquid: can't be targeted by Offensive
// Rolls and can't act. Super Gelatinous: the Bound Roll Strength formula (bindBase). Stuck (below), Pacification Equipment's Roll
// Strength Halved (peStr), Limited Transformation (the ability), Unusual Penetration (holeFor: st.pen.Body / Breasts), Struggle and
// Resistance vs Magic Halved (blobMagic), and Liquid's escape, unequipping and uses per battle (blobLiquify).
const PHYS_SE = ["Bleed", "Concussed", "Broken", "Severed", "Knock Down"];
const blobLiquid = t => {
  const o = recOf(t, "Amorphous Blob");
  return !!o && (o.tier | 0) === 2;
};
// Binding Multiple Body Parts with one Grapple Roll: Extreme Stretchiness ("Binding Multiple Body Parts with a Single Limb and Grapple
// Roll is possible. Doing so will require them to combine the Roll Penalties for Every Body Part Targeted") and Super Gelatinous
// ("They can initiate a Grapple Roll with their Main Body … The Main Body is capable of Binding Multiple Body Parts": Amorphous
// Blob's Semi-Solid State, Grappling with the Main Body). roll.bindX {part: true}: the parts Bound besides the one aimed at; their
// penalties are added to the roll (mods), and the landed Grapple Binds them all (encounter.js, p.bindMore)
const blobGel = st => {
  const o = recOf(st, "Amorphous Blob");
  return !!o && (o.tier | 0) === 1;
};
const multiBindOK = st =>
  st === ST &&
  st.roll.type === "GRA" &&
  !multiTarget() &&
  (hasName(st, "Extreme Stretchiness") || (blobGel(st) && st.roll.part === "Main Body"));
function multiBindParts(st) {
  const T = rollTargets();
  if (T.length !== 1 || T[0] === st) return [];
  const tC = computeFor(T[0]),
    X = st.roll.bindX || {};
  return tC.parts.filter(p => X[p.n] && p.n !== st.roll.vsPart && !(T[0].bound || {})[p.n]);
}
const multiBind = {
  mods(st) {
    if (!multiBindOK(st)) return;
    const L = multiBindParts(st),
      v = L.reduce((a, p) => a + (+p.pen || 0), 0);
    if (L.length && v)
      return [["GRA", v, "Binding " + L.length + " more Body Part" + (L.length > 1 ? "s" : "") + " (their penalties)"]];
  },
  rollUI(st, R) {
    if (!multiBindOK(st)) return;
    const T = rollTargets();
    if (T.length !== 1 || T[0] === st) return;
    const L = computeFor(T[0]).parts.filter(p => p.n !== R.vsPart && !(T[0].bound || {})[p.n]);
    if (!L.length) return;
    return `<div class="shrink"><label>Also Bind</label>${L.map(p => chk("roll.bindX." + p.n, (R.bindX || {})[p.n], p.n + (p.pen ? " (" + p.pen + ")" : ""))).join(" ")}</div>`;
  },
  send(st, P) {
    if (P.type !== "GRA" || !multiBindOK(st)) return;
    const L = multiBindParts(st).map(p => p.n);
    if (L.length) {
      P.bindMore = L;
      P.label += " (also Binding " + L.join(", ") + ")";
    }
  }
};
REG("Amorphous Blob", {
  order: 30,
  // Super Gelatinous: a Main Body Grapple Binds Multiple Body Parts (multiBind; Extreme Stretchiness's record runs it when both)
  mods(st) {
    if (!hasName(st, "Extreme Stretchiness")) return multiBind.mods(st);
  },
  rollUI(st, o, rtype, ts, R) {
    if (!hasName(st, "Extreme Stretchiness")) return multiBind.rollUI(st, R);
  },
  send(st, o, P) {
    if (!hasName(st, "Extreme Stretchiness")) multiBind.send(st, P);
  },
  // Semi-Solid, Super Gelatinous: Bound Roll Strength = 10 + (Grappling Character BPD − their BPD)
  bindBase(st, o, v) {
    if ((o.tier | 0) === 1) return 10;
  },
  // Cannot Transform to Solid during Penetration (penetrated, or penetrating someone): the State goes back
  sync(st, o) {
    const k = o.tier | 0;
    if (k === 1) ["Body", "Breasts"].forEach(h => st.pen[h] == null && (st.pen[h] = 0));
    else
      ["Body", "Breasts"].forEach(h => {
        delete st.pen[h];
        if (st.penBy) delete st.penBy[h];
      });
    if (k !== 0) stuckEnd(st, "no longer Solid");
    if (k === 2 && o.blobPrev !== 2) {
      const why = blobLiquify(st, o);
      if (why) {
        o.tier = o.blobPrev | 0;
        st.log.unshift({ title: "Amorphous Blob", body: why, turn: st.cur.turn, t: Date.now() });
        return;
      }
    }
    const pen =
      Object.values(st.pen || {}).some(v => v > 0) ||
      (typeof holdsOf === "function" && TABS.includes(st) && holdsOf(st).pen.length > 0);
    if (k === 0 && o.blobPrev != null && o.blobPrev !== 0 && pen) {
      o.tier = o.blobPrev;
      st.log.unshift({
        title: "Amorphous Blob",
        body: "Can't Transform to Solid during Penetration",
        turn: st.cur.turn,
        t: Date.now()
      });
      return;
    }
    o.blobPrev = k;
  },
  // the Switch as a Reactionary Action: 0 AP, Once per Turn (on their own turn the State row is free; user ruling 2026-11-24).
  // To Liquid: an Offensive Roll or Spell can't target a Puddle, so it is negated
  reaction: {
    has: () => {
      const o = recOf(ST, "Amorphous Blob");
      return (
        !!o &&
        (o.tier | 0) !== 2 &&
        ST.cur.blobRx !== ST.cur.turn &&
        (!ST.cur.inBattle || (ST.cur.blobUses | 0) < blobMax(ST))
      );
    },
    when: () => true,
    label: "Amorphous Blob: turn Liquid (Reaction, once per turn)",
    run: p => {
      const o = recOf(ST, "Amorphous Blob");
      o.tier = 2;
      o.blobPrev = 2;
      ST.cur.blobRx = ST.cur.turn;
      const off = OFFR.includes(p.type) || /^SPELL/.test(p.type || "");
      return { negate: off ? 1 : 0, txt: "Liquid (0 AP)" + (off ? ": a Puddle can't be targeted" : "") };
    }
  },
  immuneTest(st, o, n, b) {
    const k = o.tier | 0;
    return k === 1 ? PHYS_SE.includes(b) : k === 0 ? PHYS_SE.includes(b) && b !== "Knock Down" : false;
  },
  damaged(st, o, r, p) {
    if ((o.tier | 0) !== 1 || !(r.d > 0) || !p || p.harm) return r; // Harm bypasses the Blob (All Forms)
    if (p.type === "SPELL") {
      r.d *= 2;
      r.txt = (r.txt || "") + "Semi-Solid: Spell damage ×2 · ";
    } else if (p.type === "ATT") {
      r.d = fl(r.d / 2);
      r.txt = (r.txt || "") + "Semi-Solid: Physical Damage halved · ";
    }
    return r;
  },
  block(st, o) {
    if ((o.tier | 0) === 2) return ["Liquid", "A Puddle can't make Actions"];
  },
  // "Lasts only 1 Turn per Use": over at the start of their next Turn (back to the State before it)
  turnStart(st, o, notes) {
    if ((o.tier | 0) !== 2 || st.cur.blobTurn == null || st.cur.blobTurn === st.cur.turn) return;
    o.tier = o.blobPrev = o.blobWas === 0 || o.blobWas === 1 ? o.blobWas : 1;
    delete st.cur.blobTurn;
    notes.push("Liquid ends: " + ["Solid", "Semi-Solid"][o.tier] + " again");
  },
  // Limited Transformation (Semi-Solid): "One Main Body Characteristic (General / Upper / Lower) can be freely exchanged for 1 AP"; and
  // anyone Stuck: the Escape Roll of 50 or more, or Dropping the Item
  ability: {
    name: "Amorphous Blob",
    cost: {},
    open: () => !!fxFlag(ST, "stuck"),
    shown: () => blobOpts().length > 0,
    ok: () => (blobOpts().length ? "" : "Limited Transformation: only in the Semi-Solid State"),
    ui: () => sel("", blobOpts(), "", 'class="abil-in" data-in="k" style="width:auto"'),
    use: i => {
      const k = i.k || (blobOpts()[0] || [""])[0];
      if (k === "drop") return stuckDrop(ST);
      if (!k || (k === "esc" ? !fxFlag(ST, "stuck") : !blobMain(BYKEY[k]) || !blobGel(ST))) return false;
      if (k === "esc" && ST.cur.stuckTry === ST.cur.turn) {
        note("Once per Turn.");
        return false;
      }
      if (ST.cur.inBattle && auto("abilityCost")) {
        if ((ST.cur.ap | 0) < 1) {
          note("Needs 1 AP.");
          return false;
        }
        ST.cur.ap--;
      }
      if (k !== "esc") return "Limited Transformation: " + shapeApply(ST, "add:" + k);
      ST.cur.stuckTry = ST.cur.turn;
      const r = rollTotal(ST, "ESC").total;
      return "Escape " + r + (r >= 50 ? ": " + stuckEnd(ST, "") : ": still Stuck");
    }
  },
  always: {
    send(st, P) {
      if (P.type === "ATT" && st.roll.weapon) P.wpn = st.roll.weapon; // the Item they Attack with: what gets Stuck
    },
    // Stuck (Solid): a Physical Attack at Near Range for 20 Direct Damage or More, rolled within the Top Twenty Percent
    landed(A, T, p) {
      const o = T && A !== T && recOf(T, "Amorphous Blob");
      if (!o || (o.tier | 0) !== 0 || p.type !== "ATT" || p.sr === "Draconic Spirit" || !p.top || (p._dealt | 0) < 20)
        return;
      const w = (p.wpn && A.items.find(x => x.id === p.wpn)) || null;
      if (
        rangeBetween(A, T) !== "Near" ||
        (w && BYKEY[w.key] && RANGED_ITEM.test(BYKEY[w.key].x + " " + (BYKEY[w.key].meta || "")))
      )
        return;
      stuckEnd(T, "");
      const x = { with: w ? itemName(w) : p.using || "Body", item: w ? w.id : "" };
      [
        [T, A],
        [A, T]
      ].forEach(([a, b]) =>
        addEffect(a, {
          name: "Stuck",
          src: tabName(b),
          unique: 1,
          dis: ["EVA"],
          flags: {
            stuck: TAB_ID(b),
            limb: a === A ? (w ? "Item: " + x.with : p.using || "") : "",
            item: a === A ? x.item : ""
          },
          note:
            (a === A ? "Their " + x.with + " is Stuck in " : x.with + " is Stuck in them: ") +
            tabName(b) +
            "; an Escape Roll of 50 or more frees both (Once per Turn)"
        })
      );
      return x.with + " is Stuck in " + tabName(T);
    },
    sync(st) {
      const e = fxFlag(st, "stuck"),
        t = e && tabOf(e.flags.stuck);
      if (e && (!t || !fxFlag(t, "stuck") || rangeBetween(st, t) !== "Near")) stuckEnd(st, "");
    },
    block(st) {
      const t = st.roll.type || "";
      {
        const e = fxFlag(st, "stuck"),
          l = e && e.flags.limb,
          w = l && /^Item:/.test(l);
        if (
          l &&
          OFFR.includes(t) &&
          (w ? st.roll.weapon === e.flags.item : st.roll.part === l && !(t === "ATT" && st.roll.weapon))
        )
          return ["Stuck", (w ? l.slice(6) : "Their " + l) + " is Stuck in " + e.src];
      }
      if (!OFFR.includes(t) && !t.startsWith("SPELL:") && !t.startsWith("TSPELL:")) return;
      if (harmRoll()) return; // Harm bypasses Amorphous Blob (All Forms)
      const L = rollTargets().find(x => x !== st && blobLiquid(x));
      if (L) return ["Liquid", tabName(L) + " is a Puddle: immune to Offensive Rolls"];
    }
  }
});
REG("Animal Ears", {
  order: 5,
  immune: [
    "Smoke Bomb",
    "False Doll",
    "Rune Trap",
    "Void",
    "Invisibility",
    "Unseen Danger",
    "Stealth",
    "Devious Trap",
    "Stalker Tentacle",
    "Flasher",
    "Bael",
    "Blindfold"
  ],
  boostRules: { secondEvasion: 1 },
  trapImmune() {
    return true;
  },
  // Targeted by a loud sound (AOE or Dense Combat Spells, High-Pitched Shriek, Flashbang, Explosives, Rune Trap, Sonic Boom, Egg
  // Nuke), hit or not: −10 to All Rolls on their Next Turn (−100 with Blind Savant); not stacked
  targeted(st, o, P, A) {
    const R = (A && A.roll) || {},
      txt = [P.sr, P.label, P.textSpell].join(" ");
    const loud =
      (P.type === "SPELL" && (R.spType === "AOE" || /Dense/.test(R.spMode || "") || P.aoe)) ||
      P.sonic ||
      /Shriek|Flashbang|Rune Trap|Egg Nuke|Explosive/.test(txt);
    if (!loud) return;
    // Multi-Headed with the Animal Ears Extra Bonus: "Loud Noise Penalty is multiplied per Head"
    const mh = (st.chars || []).find(
        x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].n === "Multi-Headed" && x.mhBonus === "Animal Ears"
      ),
      v =
        ((hasName(st, "Blind Savant") ? -100 : -10) * (mh ? 1 + (mh.v | 0) : 1)) /
        (cyMod(st, "Ears", "Sound Damper") ? 2 : 1); // Sound Damper (Cybernetics): Halved
    addEffect(st, {
      name: "Loud noise",
      src: "Animal Ears",
      unique: 1,
      turns: 2,
      mods: { OFF: v, REACT: v },
      note: v + " to All Rolls on their next turn (sensitive hearing)"
    });
  }
});
REG("Ankle Biter", {
  rules: { smallTarget: 1 }
});
REG("Aphrodisiac Cum", {
  order: 5,
  rules: { refractoryPlus: 1 },
  orders: { cumInto: 5.01 },
  cumInto(st, o, t, hole) {
    const i = CUM_AT[hole] ?? 0;
    const pp = cumX([5, 10, 15, 20][i]),
      sb = cumX([2, 4, 6, 8][i]);
    t.cur.pp = Math.min(computeFor(t).ppMax, t.cur.pp + pp);
    addEffect(t, {
      name: "Aphrodisiac Cum",
      src: tabName(st),
      next: true,
      mods: { SEN: sb },
      note: "+" + sb + " to the next Sensitivity Roll"
    });
    if (hole === "Oral" && !fxNamed(t, "Aphrodisiac Cum (Oral)"))
      addEffect(t, {
        name: "Aphrodisiac Cum (Oral)",
        src: tabName(st),
        unique: 1,
        flags: { oralSens: 1, battleOnly: 1 },
        note: "Lewd / Violate force Oral Sensitivity Rolls this battle"
      });
    return tabName(t) + " +" + pp + " PP";
  }
});
// Attack Order: Direct (0 AP: the initiator isn't included) or Participate (1 AP: included, Bonuses doubled). +2 per participant,
// +2 more per participant Targeting the same Opponent, +6 when a character with Attack Order participates; allies at any range
function attackOrderBonus(n, same, withAO, participate) {
  return (2 * n + (same ? 2 * n : 0) + (withAO ? 6 : 0)) * (participate ? 2 : 1);
}
REG("Attack Order", {
  ability: {
    once: "turn",
    ok: voiceBlockNS,
    ui: () =>
      sel(
        "",
        [
          ["direct", "Direct (0 AP)"],
          ["part", "Participate (1 AP)"]
        ],
        "direct",
        'class="abil-in" data-in="k" style="width:auto"'
      ) +
      sel(
        "",
        [
          ["same", "all at the same Opponent"],
          ["", "different Opponents"]
        ],
        "same",
        'class="abil-in" data-in="r" style="width:auto"'
      ),
    use: i => {
      const part = (i && i.k) === "part";
      if (part && auto("abilityCost")) {
        if ((ST.cur.ap | 0) < 1) {
          note("Participating costs 1 AP.");
          return false;
        }
        ST.cur.ap -= 1;
      }
      const allies = TABS.filter(t => t !== ST && isAlly(t, ST) && !defeatedNow(t)); // the Defeated make no Actions
      const L = (part ? [ST] : []).concat(allies);
      if (!L.length) {
        note("No allies to direct.");
        return false;
      }
      const same = !i || i.r !== "";
      const withAO = L.some(t => hasName(t, "Attack Order"));
      const b = attackOrderBonus(L.length, same, withAO, part);
      // Codependency: an Attack Order from someone else gives them Double Bonuses
      // Musical Instrument Pitch 8 ~ 16: "Roll Bonuses for Allies are Doubled"
      const aoX = t =>
        grantX(ST, t) *
        (t !== ST && hasName(t, "Codependency") ? 2 : 1) *
        (t !== ST && typeof pitchIn === "function" && pitchIn(ST, 8, 16) ? 2 : 1);
      L.forEach(t =>
        addEffect(t, {
          name: "Attack Order",
          src: tabName(ST),
          unique: 1,
          mods: { OFF: b * aoX(t) },
          next: true, // "gain Roll Bonuses for 1 Roll", lost at their End Turn when they made none
          turns: 1,
          flags: { nextTurns: 1 },
          note: "Coordinated: +" + b * aoX(t) + " to their next Offensive Roll"
        })
      );
      return (
        (part ? "Participates" : "Directs") +
        ": " +
        L.length +
        " participant" +
        (L.length > 1 ? "s" : "") +
        ", +" +
        b +
        " Offensive"
      );
    }
  }
});
REG("Attractive Privilege", {
  order: 5,
  orders: { targeted: 5.03 },
  // Lewd / Violate against them are doubled
  targeted(st, o, P) {
    if (P.type === "LEW" || P.type === "VIO") {
      P.total *= 2;
      P.label += " (×2 Attractive Privilege)";
    }
  },
  grantIn(st, o, x) {
    return x * 2;
  }
});
// Audacious: the Roll Result or the Damage Dealt of the next combat roll (the player picks one), a d2 applied last: 1 = ×2, 2 = 0
REG("Audacious", {
  ability: {
    toggle: () => !!ST.cur.audacious,
    ui: () =>
      ST.cur.audacious
        ? ""
        : sel(
            "",
            [
              ["roll", "the Roll Result"],
              ["dmg", "the Damage Dealt"]
            ],
            "roll",
            'class="abil-in" data-in="w" style="width:auto" aria-label="Audacious on"'
          ),
    use: i => {
      ST.cur.audacious = ST.cur.audacious ? false : (i && i.w) === "dmg" ? "dmg" : "roll";
      return ST.cur.audacious
        ? "Next combat roll: d2 on " +
            (ST.cur.audacious === "dmg" ? "its Damage" : "its Roll Result") +
            ", applied last (1 = ×2, 2 = 0)"
        : "Audacious cancelled";
    }
  }
});
// Awakened Power: once per battle, Awakened for 3 turns then Backlash for 3
const NIP_ERECT = s => {
  const c = s.chars.find(
    o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === "Nipples" && BYKEY[o.key].s === "Main"
  );
  const f = c && BYKEY[c.key].fl;
  return f && f.nipT != null ? f.nipT : 100;
};
const CLIT_ERECT = s => {
  const c = s.chars.find(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === "Clit" && BYKEY[o.key].s === "Main");
  const f = c && BYKEY[c.key].fl;
  return f && f.clitT != null ? f.clitT : 100;
};
function awakenStart(st, z) {
  const n = z === "N" ? "Awakened Power: Nipples" : "Awakened Power: Clit";
  const o = recOf(st, n);
  if (!o || !st.cur.inBattle) return;
  st.cur.awaken = st.cur.awaken || {};
  if (st.cur.awaken[z]) return;
  if ((st.cur.pp | 0) < (z === "N" ? NIP_ERECT(st) : CLIT_ERECT(st))) return;
  st.cur.awaken[z] = st.cur.turn;
  awakenSync(st);
  log(n, "Awakened for 3 turns, then Backlash for 3");
}
function awakenSync(st) {
  [
    ["N", "Awakened Power: Nipples"],
    ["CT", "Awakened Power: Clit"]
  ].forEach(([z, n]) => {
    const o = recOf(st, n);
    if (!o) return;
    const t0 = (st.cur.awaken || {})[z];
    const age = t0 == null ? -1 : st.cur.turn - t0;
    setCond(o, "Awakened", age >= 0 && age < 3);
    setCond(o, "Backlash", age >= 3 && age < 6);
  });
}
// Avatar's Controller (o.ctl): a Soul Item ("", hidden at o.soulAt: a Body Part, or "I:" + one of their Weapons / Pacification
// Equipment; o.soulSeen: the place where it was found; o.soulBy: who took it; o.soulHit: an Attack hit it) or another Character
// ("bound", o.ctlBy). "An Avatar, however, cannot be a Controller for Another Avatar"
const avRec = st => recOf(st, "Avatar");
const avPlaces = st =>
  computeFor(st)
    .parts.map(p => [p.n, p.n])
    .concat(
      (st.items || [])
        .filter(x => (itemIs(x, "weapon") || BYKEY[x.key].g === "Pacification Equipment") && !x.dropped)
        .map(x => ["I:" + x.id, itemName(x)])
    );
const avAt = o => (o.capCtl ? "Mushroom Cap" : o.soulAt || "Main Body"); // a Mushroom Host's Cap must be the Controller
const avAtName = (st, o) => (avPlaces(st).find(x => x[0] === avAt(o)) || ["", "their body"])[1];
const avSoul = o => !!o && o.ctl !== "bound" && !o.soulBy;
const avFound = o => avSoul(o) && o.soulSeen === avAt(o);
const avOf = f => TABS.filter(t => t !== ST && t.chars && avRec(t) && f(t, avRec(t)));
// what the active character can do about Avatars: [[value, label], …]
const avActs = () =>
  avOf((t, o) => avSoul(o) && !avFound(o) && !isAlly(t, ST) && rangeBetween(ST, t) === "Near")
    .map(t => ["S:" + TAB_ID(t), "Search " + tabName(t)])
    .concat(
      avOf((t, o) => o.soulBy === TAB_ID(ST)).map(t => ["O:" + TAB_ID(t), "Order " + tabName(t)]),
      avOf((t, o) => o.ctl === "bound" && o.ctlBy === TAB_ID(ST)).map(t => [
        "P:" + TAB_ID(t),
        "Give AP to " + tabName(t)
      ])
    );
REG("Avatar", {
  order: 30,
  // no conventional Defeat: the Main Body at 0 HP only disables their Traits. The Soul Item hit by an Attack, or the Character who
  // controls them Defeated, does
  defeatAt(st, o) {
    if (fgHost(st)) return computeFor(st).hpOf("Mushroom Cap") > 0 ? "no" : "yes"; // the Cap is the Controller
    if (o.ctl !== "bound") return o.soulHit ? "yes" : "no";
    const c = o.ctlBy && tabOf(o.ctlBy);
    return c && c !== st && !avRec(c) && defeatedNow(c) ? "yes" : "no";
  },
  // "The Weight of All Soul Items is Light": 1, on their body (one of their Weapons keeps its own Weight)
  extraWeight(st, o, w) {
    return w + (avSoul(o) && !/^I:/.test(avAt(o)) ? 1 : 0);
  },
  battleStart(st, o) {
    delete o.soulHit;
  },
  // "Their Soul Object can be taken back by Defeating / Killing the Character who has it"
  sync(st, o) {
    if (fgHost(st)) {
      o.capCtl = 1;
      delete o.ctl;
      delete o.soulBy;
    } else delete o.capCtl;
    if (!o.soulBy) return;
    const h = tabOf(o.soulBy);
    if (h && !defeatedNow(h)) return;
    delete o.soulBy;
    delete o.soulSeen;
    bcLog(st, "Avatar", "The Soul Item is taken back" + (h ? " (" + tabName(h) + " is Defeated)" : ""));
  },
  entryUI(st, o, list, i) {
    const b = `${list}.${i}.`,
      inB = !!st.cur.inBattle,
      C2 = TABS.filter(t => t !== st && !avRec(t));
    return (
      `<div class="flex small" style="margin-top:4px">Controller ${sel(
        b + "ctl",
        [
          ["", "Soul Item"],
          ["bound", "Character Bound"]
        ],
        o.ctl || "",
        'style="width:auto"'
      )}` +
      (o.ctl === "bound"
        ? sel(
            b + "ctlBy",
            [["", "— who —"]].concat(C2.map(t => [TAB_ID(t), tabName(t)])),
            o.ctlBy || "",
            'style="width:auto"'
          )
        : o.soulBy
          ? `<span class="warnline">Soul Item taken by ${esc(tabName(tabOf(o.soulBy) || { id: {} }))}</span>`
          : (inB
              ? `<span class="muted">Soul Item placed (it can be moved after the battle)</span>`
              : "hidden at " + sel(b + "soulAt", avPlaces(st), avAt(o), 'style="width:auto"')) +
            (avFound(o) ? `<span class="warnline">found</span>` : "")) +
      "</div>"
    );
  },
  // once found, the Soul Item can be aimed at (on their body or Equipped: −50)
  itemTargets(st, o) {
    if (!avFound(o)) return;
    const it = /^I:/.test(avAt(o)) && st.items.find(x => "I:" + x.id === avAt(o));
    if (o.capCtl) return;
    return [{ id: "soul:" + o.id, label: "Soul Item (" + avAtName(st, o) + ")", pen: it && !it.eq ? 0 : -50 }];
  },
  itemTargetHit(st, o, p, A) {
    if ((p.item || {}).id !== "soul:" + o.id) return;
    if (p.type === "GRA") {
      o.soulBy = p.fromId;
      return "the Soul Item is taken by " + p.from + ": the Avatar must follow Any Order they give (1 AP each, 1 Turn)";
    }
    if (p.type !== "ATT" && p.type !== "SPELL") return RNAME[p.type] + " on the Soul Item: no effect";
    o.soulHit = 1;
    return "the Soul Item is hit: the Avatar is Defeated";
  },
  ability: {
    name: "Avatar: Soul Item and Controller",
    open: () => avActs().length > 0,
    shown: () => avActs().length > 0,
    skipOnce: () => true,
    ui: () => {
      const L = avActs(),
        T = L.filter(x => /^S:/.test(x[0])).map(x => tabOf(x[0].slice(2)));
      return (
        sel("", L, "", 'class="abil-in" data-in="a" style="width:auto"') +
        (T.length
          ? sel(
              "",
              T.flatMap(t => avPlaces(t).map(p => [p[0], (T.length > 1 ? tabName(t) + ": " : "") + p[1]])),
              "",
              'class="abil-in" data-in="p" style="width:auto" title="The Body Part to Search, or the Weapon / Pacification Equipment to Examine"'
            )
          : "") +
        (L.some(x => /^O:/.test(x[0]))
          ? '<input class="s abil-in" data-in="w" placeholder="the Order" aria-label="the Order">'
          : "") +
        (L.some(x => /^P:/.test(x[0]))
          ? '<input class="s abil-in" data-in="n" type="number" min="1" value="1" style="width:4em" aria-label="AP">'
          : "")
      );
    },
    use: i => {
      const L = avActs(),
        a = L.some(x => x[0] === i.a) ? i.a : (L[0] || [""])[0],
        t = tabOf(a.slice(2));
      if (!t) return false;
      const o = avRec(t),
        n = a[0] === "P" ? Math.max(1, i.n | 0) : 1;
      if (auto("abilityCost")) {
        if ((ST.cur.ap | 0) < n) return (note("This costs " + n + " AP."), false);
        ST.cur.ap -= n;
      }
      if (a[0] === "S") {
        const P = avPlaces(t),
          p = P.find(x => x[0] === i.p) || P[0];
        if (p[0] !== avAt(o)) return "−1 AP · " + tabName(t) + "'s " + p[1] + ": the Soul Item isn't there";
        o.soulSeen = p[0];
        return (
          "−1 AP · the Soul Item is found: " + tabName(t) + "'s " + p[1] + " (it can be aimed at like an Item, −50)"
        );
      }
      if (a[0] === "O") {
        addEffect(t, { name: "Order", src: tabName(ST), turns: 1, note: i.w || "an Order from " + tabName(ST) });
        return "−1 AP · " + tabName(t) + " must follow the Order for 1 Turn" + (i.w ? ": " + i.w : "");
      }
      t.cur.ap = (t.cur.ap | 0) + n;
      return "−" + n + " AP · " + tabName(t) + " +" + n + " AP";
    }
  },
  rules: { avatar: 1, scentless: 1, downTraitsOff: 1 },
  immune: [
    "Bleed",
    "Concussed",
    "Broken",
    "Severed",
    "Knock Down",
    "Mana Void",
    "Hibernate",
    "Lewd Healing",
    "Breath Play",
    "Aphrodisiac Breath",
    "Aphrodisiac Fluid",
    "Aphrodisiac Cum",
    "Invigorating Cum"
  ],
  // and every Hemokinesis Trait, Consumable, Ointment, Apothecary Concoction and effect from Milk
  immuneTest(st, o, n, b, e) {
    const it = E.find(x => x.b === "Item" && x.n === b);
    return (
      !!(e && e.g === "Hemokinesis") ||
      !!(it && (it.s === "Consumable" || it.s === "Ointments")) ||
      /Concoction|Milk/.test(b)
    );
  }
});
REG("Awakened Power: Clit", {
  order: 30,
  sensPost(st, o) {
    if ((st.roll.zone || "P") === "CT" && st.roll.src !== "Other / forced") awakenStart(st, "CT");
  },
  sync(st) {
    awakenSync(st);
  },
  always: {
    battleStart(st) {
      st.cur.awaken = {};
    },
    battleEnd(st) {
      st.cur.awaken = {};
    }
  }
});
REG("Awakened Power: Nipples", {
  order: 30,
  sensPost(st, o) {
    if ((st.roll.zone || "P") === "N" && st.roll.src !== "Other / forced") awakenStart(st, "N");
  },
  sync(st) {
    awakenSync(st);
  }
});
REG("Barded", {
  apOnly: { label: "Tentacle", re: /^Tentacle$/, lost: apPartLost }
});
REG("Beaming Gaze", {
  special: {
    roll: "ATT",
    noAP: 1,
    once: "turn",
    cost: { SP: 10 },
    anyRange: 1,
    dmg: () => C.stats.SP,
    label: "Beaming Gaze"
  }
});
// an equipped Mask keeps the Mouth closed: Beast Tongue and Mouthful can't be used
const maskOn = st => (st.items || []).some(o => itemActive(o) && BYKEY[o.key].n === "Mask");
// why the Mouth keeps a Beast Tongue from being used ("" when it doesn't)
const tongueShut = st =>
  maskOn(st)
    ? "Mask equipped"
    : headEnclosed(st)
      ? "Enclosed Helmet"
      : ((st.pen || {}).Oral | 0) > 0
        ? "Oral Penetration"
        : "";
// the Combat Spell in hand is cast with the Tongue: made with that Body Part (Extremely Long), or ticked (roll.tongue: any other
// Tongue isn't a Body Part of its own)
const castTongue = st =>
  /Tongue/.test(st.roll.part || "") || (!!st.roll.tongue && hasName(st, "Beast Tongue") && !tongueShut(st));
REG("Beast Tongue", {
  order: 10,
  // the tick, where it changes the damage (Draconic Spirit, Amdusias)
  rollUI(st, o, rtype, ts, R) {
    if (!/^SPELL/.test(rtype) || /Tongue/.test(R.part || "") || computeFor(st).parts.some(p => /^Tongue/.test(p.n)))
      return;
    if (!amdusiasOn(st) && !regBoost(st, "tongueDouble")) return;
    const w = tongueShut(st);
    return `<div class="shrink"><label>&nbsp;</label>${
      w
        ? `<label class="inline muted" title="${esc(w)}"><input type="checkbox" disabled>Cast with the Tongue (${esc(w)})</label>`
        : chk(
            "roll.tongue",
            R.tongue,
            "Cast with the Tongue (" + (amdusiasOn(st) ? "damage ×2" : "Elemental Spells: damage ×2") + ")"
          )
    }</div>`;
  },
  boostRules: { tongueDouble: 1 },
  rules: { ejacHole: { hole: "Oral", stage: 1, pct: 20, why: "Beast Tongue" } },
  // the Additional Action is temporarily lost during Any Oral Stage of Penetration
  apOnly: {
    label: "Tongue",
    re: /^Tongue/,
    // Multi-Headed: +1 AP for Tongue per Extra Head; Ipos: twice the use
    extra: (o, st, h) => {
      const m = mhMore(st, "Beast Tongue", h) | 0;
      return iposX(st, "Beast Tongue") ? 2 * m + 1 : m;
    },
    lost: (st, P, h) => tongueShut(st) || (tongueBinding(st) ? "the Tongue is Binding a Target" : apPartLost(st, P, h))
  }
});
// Extremely Long: "their Tongue cannot be used to Cast Spells while Binding a Target or being Bound" (a Grapple made with it holds)
const tongueBinding = st => holdsOf(st).bind.some(x => /Tongue/.test(((x.t.boundBy || {})[x.limb] || {}).with || ""));
// Packing Heat / Stallion / Behemoth and Girthy: opponent Sensitivity bonus on a successful Cock Violate at Stage 2+ (one label for the total)
const OPP_SEN_GIRTHY = [4, 8, 12];
function cockOppSen(st, P, t, info, b) {
  const R = st.roll,
    type = rollInfoType(info);
  if (!b || !(type === "VIO" && /Cock/.test(R.part || "Cock") && !/Tentacle|Arm|Item/.test(R.part || ""))) return;
  const h = holeFor(P.zone),
    stg = h ? t.pen[h] | 0 : 0;
  if (stg < 1) return;
  P.sensBonus = (P.sensBonus | 0) + b;
  const re = / \(\+(\d+) opponent Sensitivity\)/;
  if (re.test(P.label)) P.label = P.label.replace(re, (m, x) => " (+" + (+x + b) + " opponent Sensitivity)");
  else P.label += " (+" + b + " opponent Sensitivity)";
}
// grown by Grower, Not A Shower: doubled
const mainCockOppSen = (st, P, t, info) =>
  cockOppSen(
    st,
    P,
    t,
    info,
    C.flags.blank && C.flags.blank.Cock
      ? 0
      : (C.flags.oppSen | 0) * (st.cur.grown && hasName(st, "Grower, Not A Shower") ? 2 : 1)
  );
REG("Behemoth", {
  order: 30,
  send(st, o, P, t, info) {
    mainCockOppSen(st, P, t, info);
  }
});
REG("Bite Down", {
  // won: Physical Damage to what penetrated them; lost: a Cock / Tentacle Ejaculates, and the Violate lands with two Oral Sensitivity Rolls at double PP
  reaction: {
    // Sharp Fangs: "Automatically grants Bite Down"
    // Gags prevent Bite Down (Items: Gags)
    has: () => (hasName(ST, "Bite Down") || hasName(ST, "Sharp Fangs")) && !gagged(ST),
    when: p => p.type === "VIO" && p.zone === "O",
    roll: "ATT",
    label: "Bite Down (Attack)",
    win: p => {
      const A = tabOf(p.fromId);
      return A ? hitTab(A, penetrator(p), C.stats.BPD + C.stats.EPD) : "";
    },
    lose: "an accidental Ejaculation; two Oral Sensitivity Rolls at double PP",
    loseFx: p => {
      p.doubleSens = 1;
      p.ppX = (p.ppX || 1) * 2;
      const A = tabOf(p.fromId);
      if (A && /Cock|Tentacle/.test(p.using || "Cock"))
        A.prompts.push({
          id: uid(),
          title: "Bite Down",
          text: tabName(ST) + "'s failed bite sets you off: Ejaculate.",
          btns: [{ label: "Forced Ejaculation", fn: "ejacForced", arg: -1, cls: "primary" }]
        });
    }
  }
});
REG("Blind Savant", {
  order: 30,
  rules: { noSight: 1 },
  immune: [
    "Spiral Pupils",
    "Sneak Peek Distraction",
    "Stalker Tentacle",
    "Smoke Bomb",
    "Flashbang",
    "Fake Threat",
    "Bael",
    "Void",
    "Invisibility",
    "Unseen Danger",
    "Stealth",
    "Flasher",
    "Positive Reinforcement",
    "Blindfold",
    "Trance Goggles",
    "Dazzled"
  ],
  // defending: Stalker Tentacle's d10 Evasion doesn't apply; Evasion two / three dice tiers lower against Far / Distant attackers
  targeted(st, o, P, A) {
    const tC = computeFor(st);
    if (P.sr === "Stalker Tentacle") delete P.defDice;
    const rg = hasName(st, "Animal Ears") || hasName(st, "Nosey Snout") ? "" : rangeBetween(A, st);
    if (rg === "Far" || rg === "Distant") {
      const d = diceDown(tC.dice.EVA || 100, rg === "Far" ? 2 : 3);
      P.defDice = Object.assign({}, P.defDice || {}, { EVA: d || 1 });
      if (!d) P.undodge = true;
    }
  },
  // attacking: unseen / Marked targets don't change their dice; two / three tiers lower against Far / Distant
  diceVs(st, o, a, key, t, dice) {
    const [dv, dn] = a;
    if (!OFFR.includes(key)) return a;
    const T = rollTargets();
    if (T.length !== 1) return a;
    let d = dice,
      n = "";
    if (dn && !/unseen|Marked/.test(dn)) {
      d = dv;
      n = dn;
    }
    const rg = hasName(st, "Animal Ears") || hasName(st, "Nosey Snout") ? "" : rangeBetween(ST, T[0]);
    if (rg === "Far" || rg === "Distant") {
      const x = diceDown(d, rg === "Far" ? 2 : 3);
      return [x || 1, (n ? n + "; " : "") + "Blind Savant vs " + rg + ": d" + (x || "— (disabled)")];
    }
    return [d, n];
  },
  block(st) {
    const t = ST.roll.type || "";
    if (!OFFR.includes(t)) return;
    const T0 = rollTargets();
    if (T0.length !== 1 || hasName(st, "Animal Ears") || hasName(st, "Nosey Snout")) return;
    const rg = rangeBetween(ST, T0[0]);
    if ((rg === "Far" || rg === "Distant") && !diceDown(C.dice[t] || 100, rg === "Far" ? 2 : 3))
      return ["Blind Savant", "Dice lowered below d10 against a " + rg + " target: the roll is disabled"];
  }
});
REG("Bloom Tentacle", {
  order: 20,
  orders: { send: 5.02 },
  // Nipple / Clit Tentacle rolls ignore clothing (Singular Type: penalties doubled)
  send(st, o, P) {
    if (
      (P.type === "LEW" || P.type === "VIO") &&
      tentWith(st, "Bloom Tentacle", st.roll.part) &&
      (P.zone === "N" || P.zone === "CT")
    ) {
      P.bareSkin = 1;
      if (boosted(st, "Bloom Tentacle")) P.bloom = 1;
    }
  },
  // Singular Type: Nipple / Clit penalty results doubled (bloomX is set by its Lewd Rolls)
  always: {
    sensPenalty(st, mods) {
      if (mods && st.cur.bloomX) return Object.fromEntries(Object.entries(mods).map(([k, v]) => [k, v * 2]));
    }
  }
});
REG("Brainwashing Cum", {
  order: 5,
  rules: { refractoryPlus: 1 },
  orders: { cumInto: 5.02 },
  cumInto(st, o, t, hole) {
    const i = CUM_AT[hole] ?? 0;
    const e = stackFx(
      t,
      "Brainwashing Cum",
      tabName(st),
      "RES",
      -cumX([2, 4, 6, 8][i]),
      e => "Resistance " + e.mods.RES + " until " + tabName(st) + " is Defeated or the battle ends"
    );
    if (e) e.flags = Object.assign({}, e.flags, { battleOnly: 1, bwBy: TAB_ID(st) });
    return tabName(t) + " Resistance " + -cumX([2, 4, 6, 8][i]);
  },
  // the brainwashing effect disappears once the Character who gave it is Defeated / Killed (battleOnly: or the Battle Ends)
  always: {
    sync(st) {
      const e = fxNamed(st, "Brainwashing Cum");
      if (!e || !e.flags || !e.flags.bwBy) return;
      const by = tabOf(e.flags.bwBy);
      if (!by || defeatedNow(by)) st.temps = st.temps.filter(x => x !== e);
    }
  }
});
REG("Bumpy Tentacle", {
  order: 5,
  orders: { send: 5.06 },
  send(st, o, P) {
    if (P.type === "VIO" && tentWith(st, "Bumpy Tentacle", st.roll.part))
      P.sensBonus = (P.sensBonus | 0) + (boosted(st, "Bumpy Tentacle") ? 20 : 5);
  }
});
REG("Clean Conscience", {
  order: 30,
  sync(st) {
    if ((st.cur.pp | 0) >= 1000) swapChar(st, "Clean Conscience", "Perverted Thoughts", "1000 PP reached: Purity lost");
  }
});
REG("Clench", {
  ability: {
    cost: { AP: 1 },
    ok: () => ((ST.pen.Ass | 0) > 0 ? "" : "Nothing is in your Ass"),
    use: () => {
      const b = (ST.penBy || {}).Ass;
      const A = b && tabOf(b.by);
      if (A) {
        A.ejac.delays = (A.ejac.delays | 0) + 1;
        addEffect(A, { name: "Clenched", src: tabName(ST), turns: 1, note: "Ejaculation delayed by " + tabName(ST) });
      }
      return "Ejaculation delayed" + (A ? " for " + tabName(A) : "");
    }
  }
});
// "Automatically gives Dual Set. This will count as One of their Four Secondary Choices": added with it (o.by marks it), removed
// with it; with the Clit out (no Cock) Dual Set starts switched off like the other Cock Characteristics
const CM_BY = "Cock Metamorphose";
function cmDualAdd(st) {
  const e = E.find(x => x.b === "Body" && x.n === "Dual Set");
  if (!e || st.chars.some(o => BYKEY[o.key] && BYKEY[o.key].n === "Dual Set")) return "";
  const o = { id: uid(), key: e.key, tier: 0, tier2: 0, v: 0, k: {}, c: {}, on: true, by: CM_BY };
  if (st.id.genitals !== "Both" && st.id.genitals !== "Cock") {
    o.on = false;
    o.metaOff = 1;
  }
  st.chars.push(o);
  return "Dual Set added (given by Cock Metamorphose; it counts as one of the four Cock Secondaries)";
}
// how many Cock Secondaries are taken, Dual Set included
const cmCockSec = st =>
  st.chars.filter(o => {
    const e = BYKEY[o.key];
    return e && e.b === "Body" && e.g === "Cock" && e.s === "Secondary";
  }).length;
REG("Cock Metamorphose", {
  order: 0, // explicit since v0.7.41.0: the default it always ran at
  // older sheets: Cock Metamorphose switched itself off with the other Clit Characteristics; it never does
  always: {
    sync(st) {
      (st.chars || []).forEach(o => {
        if (o.metaOff && BYKEY[o.key] && BYKEY[o.key].n === CM_BY) {
          o.on = true;
          delete o.metaOff;
        }
      });
    }
  },
  entryUI(st) {
    if (st.chars.some(o => BYKEY[o.key] && BYKEY[o.key].n === "Dual Set")) return "";
    return `<div class="tiny warnline" style="margin-top:4px">Cock Metamorphose gives Dual Set (one of the four Cock Secondaries). <button class="sm" data-a="cmDual">Add Dual Set</button></div>`;
  },
  ability: {
    cost: () => ({ AP: hasName(ST, "Amorphous Blob") || hasName(ST, "True Shapeshifter") ? 0 : 1 }),
    // "Both Clit and Cock Characteristics cannot be Active at the same time": the side not in use is switched off (marked
    // metaOff: 1 for Cock and Balls, "Clit" for the Clit) and back on when it returns, never removed; anything else that
    // stops qualifying is still offered for removal (locks.js counts metaOff ones as owned for requirements)
    use: () => {
      const g = ST.id.genitals;
      ST.id.genitals = g === "Both" ? "Pussy" : "Both";
      const cockOut = ST.id.genitals === "Both",
        off = [],
        on = [];
      ST.chars.forEach(o => {
        const e = BYKEY[o.key];
        if (!e || e.b !== "Body") return;
        const side = e.g === "Cock" || e.g === "Balls" ? "Cock" : e.g === "Clit" ? "Clit" : "";
        if (!side || e.n === CM_BY) return; // it never switches itself off
        const mark = side === "Cock" ? 1 : "Clit";
        if ((side === "Clit") === cockOut) {
          if (o.on !== false) {
            o.on = false;
            o.metaOff = mark;
            off.push(e.n);
          }
        } else if (o.metaOff) {
          o.on = true;
          delete o.metaOff;
          on.push(e.n);
        }
      });
      setTimeout(() => lockSweep("Genitals changed to " + ST.id.genitals + "."), 0);
      return (
        "Genitals " +
        g +
        " → " +
        ST.id.genitals +
        (off.length ? " · inactive until the " + (cockOut ? "Clit" : "Cock") + " returns: " + off.join(", ") : "") +
        (on.length ? " · active again: " + on.join(", ") : "")
      );
    }
  }
});
REG("Codependency", {
  order: 5,
  grantOut(st, o, x) {
    return x * 2;
  }
});
REG("Comakinetic Generation", {
  ability: {
    once: "turn",
    ui: () => {
      const L = E.filter(e => e.b === "Body" && e.g === "Hair" && e.s === "Main");
      const cur = ST.chars.find(o => BYKEY[o.key] && BYKEY[o.key].g === "Hair" && BYKEY[o.key].s === "Main");
      return sel(
        "",
        L.map(e => [e.key, e.n]),
        cur ? cur.key : "",
        'class="abil-in" data-in="k" style="width:auto"'
      );
    },
    use: i => {
      const o = ST.chars.find(o => BYKEY[o.key] && BYKEY[o.key].g === "Hair" && BYKEY[o.key].s === "Main");
      if (!i.k) return false;
      const was = o ? BYKEY[o.key].n : "none";
      if (o) o.key = i.k;
      else ST.chars.push({ id: uid(), key: i.k, tier: 0, tier2: 0, v: 0, k: {}, on: true });
      // a Hair Secondary that needs a longer Main Hair (Hip, Whole Body, Rapunzel) is Disabled, not removed (hairOff); it
      // comes back once the Main Hair is long enough again
      const off = [];
      ST.chars.forEach(x => {
        const e = BYKEY[x.key];
        if (!e || e.b !== "Body" || e.g !== "Hair" || e.s === "Main" || !e.req) return;
        if (x.on !== false && reqUnmet(ST, e)) {
          x.on = false;
          x.hairOff = 1;
          off.push(e.n);
        } else if (x.hairOff && !reqUnmet(ST, e)) {
          x.on = true;
          delete x.hairOff;
        }
      });
      return (
        "Main Hair " +
        was +
        " → " +
        BYKEY[i.k].n +
        " (extra Hair Mana returns to MM)" +
        (off.length ? " · disabled: " + off.join(", ") : "")
      );
    }
  }
});
REG("Come Get Some", {
  ability: {
    once: "turn",
    ok: voiceBlockNS,
    ui: () => {
      const G = ENC.groups.filter(g => g !== groupOf(ST) || g.members.length > 1);
      return sel(
        "",
        G.map(g => [g.id, groupLabel(g)]),
        "",
        'class="abil-in" data-in="g" style="width:auto"'
      );
    },
    use: i => {
      const g = ENC.groups.find(x => x.id === i.g);
      if (!g) return false;
      const L = g.members.map(tabOf).filter(t => t && t !== ST && !isAlly(t, ST));
      // Codependency: Affects Character if Ally is Targeted (a Codependent opponent outside the group, Allied with someone in it)
      TABS.filter(
        t => t !== ST && !isAlly(t, ST) && !L.includes(t) && hasName(t, "Codependency") && L.some(u => isAlly(u, t))
      ).forEach(t => L.push(t));
      // a Musical Instrument at a Pitch of 8 Or Higher: "Requires 2 AP to ignore"
      const ig0 = pitchIn(ST, 8, Infinity) ? 2 : 1;
      L.forEach(t => {
        const ig = caimFail(t, "Come Get Some", ST) ? 99 : ig0; // Caim: it can't be ignored
        const o = fxNamed(t, "Come Get Some");
        if (o) {
          o.mods.OFF = (o.mods.OFF | 0) + 5;
          o.turns = 3;
          if (o.flags) o.flags.ignoreAP = ig;
          o.note = "Must target " + tabName(ST) + " (spend " + ig + " AP to ignore)";
        } else
          addEffect(t, {
            name: "Come Get Some",
            src: tabName(ST),
            mods: { OFF: 5 },
            turns: 3,
            flags: { taunt: TAB_ID(ST), ignoreAP: ig },
            note: "Must target " + tabName(ST) + " (spend " + ig + " AP to ignore)"
          });
      });
      return "Taunted " + L.map(tabName).join(", ");
    }
  }
});
REG("Concentrated Mana Milk", {
  order: 30,
  // Mana lost through Lactation ×2 / ×4 / ×6
  sensPre(st, o) {
    const zone = st.roll.zone || "P";
    if ((zone === "B" || zone === "N") && st.status.some(s => s.name === "Lactating"))
      st.cur.lactX = (st.cur.lactX ?? 1) * ([2, 4, 6][o.tier | 0] || 2);
  },
  // Milk Jugs suckled from her ×2 / ×4 / ×6
  onSpell: {
    "Suckle"(t, o, caster, r) {
      if (!/MJ from/.test(String(r))) return r;
      const k = [2, 4, 6][o.tier | 0] || 2,
        got = boosted(caster, "Suckle") ? 100 : 50;
      trkAdd(caster, "mj", got * (k - 1));
      return r + " · Concentrated Mana Milk ×" + k + " (" + got * k + " MJ)";
    }
  }
});
REG("Contortionist", {
  order: 30,
  // penalties for targeting their limbs are doubled
  targetPen(st, o, v) {
    if (v && LIMB_RE.test(ST.roll.vsPart || "")) return v * 2;
  },
  sync(st, o) {
    setCond(
      o,
      "Escape",
      Object.values(st.bound || {}).some(Boolean) ||
        Object.values(st.pen || {}).some(v => v > 0) ||
        (st.peApplied || []).some(r => !r.dis)
    );
  }
});
// Purifying / Corrupting Cum: Corruption and damage by where the Semen went
const CUM_LOC = { Outside: 0, Oral: 1, Ass: 2, Pussy: 3 },
  CUM_CORR = [2, 4, 6, 8],
  CUM_DMG = [2, 5, 20, 60];
REG("Corrupting Cum", {
  order: 30,
  rules: { refractoryPlus: 1 },
  cum(A, o, hole, t) {
    const out = [];
    const i = CUM_LOC[hole] ?? 0;
    if (["Heroine", "Villain", "Distinguished"].includes(t.id.type)) {
      const resist = t.id.type === "Heroine" && rollCheck(t, "RES", A.cur.lastHit | 0 || 50, "Corrupting Cum");
      if (resist) out.push("Corrupting Cum resisted");
      else {
        const dC = corrGain(t, ovfX(CUM_CORR[i]));
        out.push("Corrupting Cum: +" + dC + " Corruption");
      }
    }
    if (hasName(t, "Holy") || isMG(t) || dragonOrigin(t) === 2) {
      const tC = computeFor(t);
      t.hp["Main Body"] = Math.max(0, tC.hpOf("Main Body") - ovfX(CUM_DMG[i]));
      out.push("Corrupting Cum burns: −" + ovfX(CUM_DMG[i]) + " HP");
    }
    return out.join(" · ") || undefined;
  }
});
// Severed from Cybernetic Mods: Metal Aliment (Prehensile Tail: a Physical roll with that Tail) and Razor Edge (Sharp Fangs: with the
// Head or Mouth); the mod is installed when its cy count ("part|group|mod") is above 0 for the part used (or "*")
function cySever(st, o, part) {
  const cy = advOf(o, BYKEY[o.key]).cy || {};
  const on = (gid, mod, re) =>
    Object.keys(cy).some(k => {
      const [p, g, m] = k.split("|");
      return g === gid && m === mod && (cy[k] | 0) > 0 && (p === "*" ? re.test(part) : p === part);
    });
  if (/^Tail/.test(part) && on("Tail", "Metal Aliment", /^Tail/)) return "Metal Aliment";
  if (/^(Head|Mouth|Fangs)/.test(part) && on("Fangs", "Razor Edge", /^(Head|Mouth|Fangs)/)) return "Razor Edge";
  return "";
}
REG("Cybernetics", {
  order: 30,
  orders: { send: 5 },
  partMods: 1, // the shapeshifting Spells only Remove its parts (more.js shapeOptions, cyKeep)
  // Integrated Items (reg/integ.js): "The Number of Items that can be Integrated is Equivalent to the Number of Mods a Character has"
  integrates: {
    parts: (st, c) => c.parts.map(p => p.n).filter(n => c.cyber.parts.has(n)),
    max: (st, c) => c.cyber.total
  },
  always: { sync: cySync, turnStart: cyTurnStart, battleStart: cyBattleReset, battleEnd: cyBattleReset },
  // Mods with an effect of their own (reg/cymods.js)
  ability: CY_ABILITY,
  special: CY_BARREL,
  apOnly: CY_AP,
  immuneTest: (st, o, n) => !!cyImmune(st, n),
  actions: {
    // a select: an Item to Integrate (data-new: into the first part it fits), or an Integrated Item's part
    bpItem(el) {
      const o = (ST.items || []).find(x => x.id === (el.dataset.new ? el.value : el.dataset.id));
      if (!o) return;
      const part = el.dataset.new ? integParts(ST).find(p => integFits(ST, o, p)) : el.value,
        why = integBlock(ST, o, part);
      if (why) return note(why + ".");
      if (!o.bpIn) o.eq = false;
      if (o.eq) integOn(ST, part).forEach(x => x !== o && (x.eq = false));
      o.bpIn = part;
      delete o.slot;
      delete o.load;
      log("Integration", itemName(o) + " Integrated into the " + part + (o.eq ? "" : " (Toggled Off)"));
      commit();
    },
    bpItemX(el) {
      const o = (ST.items || []).find(x => x.id === el.dataset.id);
      if (!o || !o.bpIn) return;
      integFree(o);
      log("Integration", itemName(o) + " taken out");
      commit();
    }
  },
  // Metal Aliment, Spell side: "Up Chance for Elemental Status Effects by 20%": a Spell made with that Tail lands its Elemental Status
  // Effects in the top 40% of the roll instead of the top 20% (p.esTop, read by elemStatus)
  send(st, o, P, t, info) {
    if (P.type !== "SPELL" || P.top || !info || !info.rawDice) return;
    if (cySever(st, o, (st.roll && st.roll.part) || "") !== "Metal Aliment") return;
    const d = info.rawDice;
    if ((info.rawRoll | 0) >= d - fl(d * 0.4) + 1) P.esTop = "Metal Aliment";
  },
  physStatus(st, o, L, key) {
    if (key !== "ATT" && key !== "GRA") return;
    const m = cySever(st, o, (st.roll && st.roll.part) || "");
    if (m) return L.concat([{ n: "Severed", src: "Cybernetics: " + m }]);
  },
  advanced: {
    init(o, e) {
      const cy = {};
      (e.k || []).forEach((k, j) => {
        const n = (o.k || {})[j] | 0;
        if (!n) return;
        const [grp, mod] = k[0].split(": ");
        let gid = CY_LEGACY[grp];
        if (grp === "Main Body") gid = ["Strength", "Reinforced", "Balance"].includes(mod) ? "External" : "Internal";
        const g = CY_BY[gid];
        if (!g) return;
        const nm = mod.replace(/ \(.*\)$/, "");
        const host = g.multi
          ? "*"
          : g.host.test("Main Body")
            ? "Main Body"
            : g.host.test("Head")
              ? "Head"
              : g.id === "Arm"
                ? "Right Arm"
                : g.id === "Leg"
                  ? "Right Leg"
                  : g.id === "Tail"
                    ? "Tail"
                    : g.id === "Tentacle"
                      ? "Tentacle"
                      : "Main Body";
        cy[host + "|" + gid + "|" + nm] = n;
      });
      o.adv.cy = cy;
      o.adv.oc = "off";
      o.adv.lifter = "RES";
    },
    contrib(o, e, X) {
      const A = advOf(o, e),
        cy = A.cy || {};
      let total = 0;
      const cyb = cyParts(cy, X.parts);
      for (const key in cy) {
        const n = cy[key] | 0;
        if (n <= 0) continue;
        const [part, gid, mn] = key.split("|");
        const g = CY_BY[gid];
        const m = g && g.mods.find(x => x[0] === mn);
        if (!m) continue;
        if (!cyThere(key, X.parts)) {
          X.C.notes.push(
            "Cybernetics: " + mn + " is on " + (part === "*" ? "parts" : part) + ", which this character doesn't have"
          );
          continue;
        }
        total += n;
        if (m[4] && !hasName(X.st, m[4])) {
          X.C.notes.push("Cybernetics: " + mn + " requires " + m[4]);
          continue;
        }
        if (fxFlag(X.st, "techOff") || fxFlag(X.st, "pulse") || fxFlag(X.st, "empCyber")) continue; // Power Off / BSOD / Pulse Grenade / EMP Ray: Mod Effects disabled
        const related = X.parts.filter(p => g.host.test(p.n));
        const off = part === "*" ? related.length && related.every(p => X.hpOf(p.n) <= 0) : X.hpOf(part) <= 0;
        if (off) {
          X.C.notes.push(
            "Cybernetics: " +
              g.label +
              " " +
              mn +
              " disabled (" +
              (part === "*" ? "all related parts" : part) +
              " at 0 HP)"
          );
          continue;
        }
        const src =
          e.n +
          " · " +
          g.label.replace(/ Mods$/, "") +
          ": " +
          mn +
          (part !== "*" && part !== "Main Body" ? " (" + part + ")" : "") +
          (n > 1 ? " ×" + n : "");
        for (const k in m[1]) {
          const v = m[1][k] * n;
          if (g.local && !m[5]) X.addPart(k, part, v, src);
          else X.add(k, v, src);
        }
      }
      if (total) {
        const has = nm => Object.keys(cy).some(k => k.split("|")[2] === nm && (cy[k] | 0) > 0);
        const resTo = has("Soul Lifter") && A.lifter && A.lifter !== "RES" ? A.lifter : "RES";
        X.add(resTo, -total, e.n + " (" + total + " Mods)" + (resTo !== "RES" ? " · moved by Soul Lifter" : ""));
        X.add("MR", -2 * total, e.n + " (" + total + " Mods)");
        if (has("Overclock") && A.oc === "active") X.add("MR", 10 * total, e.n + " · Overclock (active)");
        if (has("Overclock") && A.oc === "spent")
          X.add("MR*", 0, e.n + " · Overclock spent (MR 0 for the rest of the Battle)");
        if (has("Coordination")) {
          const c = X.parts.filter(p => /Extra Arm/.test(p.n) && cyb.has(p.n)).length;
          if (c)
            X.add("OFF", 3 * c, e.n + " · Coordination (" + c + " cybernetic extra arm" + (c > 1 ? "s" : "") + ")");
        }
        if (has("Stabilizer")) {
          const c = X.parts.filter(p => /Leg/.test(p.n) && cyb.has(p.n) && X.hpOf(p.n) <= 0).length;
          if (c) X.add("EVA", 5 * c, e.n + " · Stabilizer");
        }
        if (has("Hard Headed")) {
          const c = X.parts.filter(p => /Extra Head/.test(p.n) && cyb.has(p.n) && X.hpOf(p.n) <= 0).length;
          if (c) ["OFF", "EVA", "ESC", "STR", "RES"].forEach(r => X.add(r, 5 * c, e.n + " · Hard Headed"));
        }
      }
      cyContrib(X);
      X.C.cyber = { parts: cyb, total };
    },
    chips(o, e) {
      const cy = advOf(o, e).cy || {};
      const t = Object.values(cy).reduce((a, b) => a + (b | 0), 0);
      return t
        ? `<span class="chip">${t} Mod${t > 1 ? "s" : ""}</span><span class="chip neg">Resistance −${t}</span><span class="chip neg">MR −${2 * t}</span>`
        : `<span class="chip">No Mods yet</span>`;
    },
    raw(o, e) {
      const cy = advOf(o, e).cy || {};
      const L = [];
      for (const k in cy) {
        const n = cy[k] | 0;
        if (!n) continue;
        const [p, g, m] = k.split("|");
        L.push("   " + (p === "*" ? "All" : p) + " · " + CY_BY[g].label + ": " + m + (n > 1 ? " ×" + n : ""));
      }
      return L;
    },
    // beta: the new layout (v0.7.28.0): the totals as tiles, an area folded until it has Mods
    ui(o, i, e, beta) {
      const A = advOf(o, e),
        cy = A.cy || (A.cy = {});
      const all = !!ST.ui.cyAll;
      const total = Object.keys(cy).reduce((a, k) => a + (cyThere(k, C.parts) ? cy[k] | 0 : 0), 0);
      const cyb = cyParts(cy, C.parts);
      const has = nm => Object.keys(cy).some(k => k.split("|")[2] === nm && (cy[k] | 0) > 0);
      let h = beta
        ? `<div class="cytot"><span class="bprt"><span class="bprtk">Mods</span><b class="num">${total}</b></span><span class="bprt"><span class="bprtk">Resistance</span><b class="num neg">−${total}</b>${has("Soul Lifter") && A.lifter !== "RES" ? `<span class="tiny muted">moved to ${RNAME[A.lifter]}</span>` : ""}</span><span class="bprt"><span class="bprtk">MR</span><b class="num neg">−${2 * total}</b></span><span class="bprt cytotp"><span class="bprtk">Cybernetic parts</span><span>${cyb.size ? [...cyb].map(p => `<span class="chip">⚙ ${esc(p)}</span>`).join("") : '<span class="muted small">none</span>'}</span></span></div><label class="bbswr cyall"><span class="bpsw"><input type="checkbox" data-bind="ui.cyAll" ${all ? "checked" : ""}><span></span></span><span>Show areas the character doesn't qualify for</span></label>`
        : `<div class="flex small" style="margin-bottom:8px"><span><b>${total}</b> Mod${total === 1 ? "" : "s"}</span><span>Resistance <b class="neg">−${total}</b>${has("Soul Lifter") && A.lifter !== "RES" ? " (moved to " + RNAME[A.lifter] + ")" : ""}</span><span>MR <b class="neg">−${2 * total}</b></span><span>Cybernetic parts: ${cyb.size ? [...cyb].map(p => `<span class="chip">⚙ ${esc(p)}</span>`).join("") : '<span class="muted">none</span>'}</span>
      <label class="inline" style="margin-left:auto">${`<input type="checkbox" data-bind="ui.cyAll" ${all ? "checked" : ""}>`}Show groups the character doesn't qualify for</label></div>`;
      for (const cat of CY_CATS) {
        const groups = CY_GROUPS.filter(g => g.cat === cat);
        let body = "",
          catN = 0;
        for (const g of groups) {
          const ok = cyReqOK(ST, g),
            hosts = cyHosts(g, C.parts);
          const n = Object.keys(cy)
            .filter(k => k.split("|")[1] === g.id)
            .reduce((a, k) => a + (cy[k] | 0), 0);
          catN += n;
          if (!all && (!ok || !hosts.length) && !n) continue;
          const head = g.mods
            .map(
              m =>
                `<th class="num">${esc(m[0])} ${advInfo(
                  m[0],
                  m[3] +
                    (Object.keys(m[1]).length
                      ? " (" +
                        Object.keys(m[1])
                          .map(k => modTxt(k, m[1][k]))
                          .join(", ") +
                        ")"
                      : "")
                )}<div class="tiny muted">max ${cyLimit(ST, g, m)}${g.per ? " each" : ""}</div>${m[4] && !hasName(ST, m[4]) ? `<div class="tiny warnline">needs ${esc(m[4])}</div>` : ""}</th>`
            )
            .join("");
          const rows = (hosts.length ? hosts : ["Main Body"])
            .map(p => {
              const dis = p === "*" ? false : C.parts.some(x => x.n === p) && C.hpOf(p) <= 0;
              const lab = p === "*" ? "All " + g.label.replace(/^Multi-/, "").toLowerCase() : p;
              return `<tr class="${dis ? "muted" : ""}"><td>${esc(lab)}${dis ? ' <span class="chip neg">0 HP · disabled</span>' : ""}</td>${g.mods
                .map(m => {
                  const key = p + "|" + g.id + "|" + m[0];
                  const v = cy[key] | 0;
                  const lim = cyLimit(ST, g, m);
                  const reqBad = m[4] && !hasName(ST, m[4]);
                  if (beta && reqBad && !v)
                    return `<td class="num"><span class="cylock" title="Requires ${esc(m[4])}" aria-label="Locked: requires ${esc(m[4])}"><span aria-hidden="true">⊘</span> locked</span></td>`;
                  return `<td class="num"><input type="number" class="n s${v > lim ? " over" : ""}" min="0" max="${lim}" data-bind="chars.${i}.adv.cy.${key}" value="${v}" ${reqBad && !v ? 'disabled title="Requires ' + esc(m[4]) + '"' : ""}></td>`;
                })
                .join("")}</tr>`;
            })
            .join("");
          const warn = [];
          if (!ok)
            warn.push(
              "Requires " +
                (g.req === "pussy"
                  ? "a Pussy"
                  : g.req === "cock"
                    ? "a Cock"
                    : g.req === "breast"
                      ? "a Breast Characteristic"
                      : g.req)
            );
          if (!hosts.length) warn.push("The character has no matching body part");
          Object.keys(cy).forEach(k => {
            const [p, gid, mn] = k.split("|");
            if (gid !== g.id) return;
            const m = g.mods.find(x => x[0] === mn);
            if (m && (cy[k] | 0) > cyLimit(ST, g, m))
              warn.push(mn + " on " + (p === "*" ? "all" : p) + " is over its limit (" + cyLimit(ST, g, m) + ")");
          });
          body += `<div class="cyg"><div class="small"><b>${esc(g.label)}</b>${g.local ? ' <span class="tiny muted">· bonuses apply to rolls made with that limb (pick it under “Using body part” in the Actions and Reactions)</span>' : ""}${g.multi ? ' <span class="tiny muted">· one Mod makes all of these parts cybernetic</span>' : ""}</div>${warn.map(w => `<div class="warnline tiny">⚠ ${esc(w)}</div>`).join("")}
          <div class="tw"><table class="cyt"><tr><th>Part</th>${head}</tr>${rows}</table></div></div>`;
        }
        if (body)
          h += `<details class="more cycat" ${(beta ? ST.ui["cyc_" + cat] === true || (catN > 0 && ST.ui["cyc_" + cat] !== false) : ST.ui["cyc_" + cat] !== false) ? "open" : ""} data-a="cyCat" data-ev="toggle" data-cat="${esc(cat)}"><summary>${esc(cat)} <span class="muted small">· ${catN} Mod${catN === 1 ? "" : "s"}</span></summary>${body}</details>`;
      }
      // magicktech controls
      if (has("Overclock") || has("Soul Lifter"))
        h += `<div class="row" style="margin-top:8px">${
          has("Overclock")
            ? `<div><label>Overclock</label>${sel(
                `chars.${i}.adv.oc`,
                [
                  ["off", "Not used"],
                  ["active", "Active (+" + 10 * total + " MR, 3 turns)"],
                  ["spent", "Spent (MR 0 rest of Battle)"]
                ],
                A.oc || "off"
              )}</div>`
            : ""
        }${
          has("Soul Lifter")
            ? `<div><label>Soul Lifter: Resistance penalty applies to</label>${sel(
                `chars.${i}.adv.lifter`,
                [
                  ["RES", "Resistance"],
                  ["EVA", "Evasion"],
                  ["ESC", "Escape"],
                  ["STR", "Struggle"]
                ],
                A.lifter || "RES"
              )}</div>`
            : ""
        }</div>`;
      h += cyModUI(o, i);
      h += integUI(ST);
      const lost = [...cyb]
        .map(p => Math.max(0, C.maxOf(p) - C.hpOf(p)))
        .concat(integLost(ST).map(x => x[1]))
        .reduce((a, b) => a + b, 0);
      h += `<div class="flex small" style="margin-top:10px"><button class="sm" data-a="cyRepair" ${lost && !ST.cur.inBattle ? "" : "disabled"}>Repair cybernetic parts (${lost} Mana)</button><span class="muted">Cybernetic parts are immune to Physical Status Effects and Mana Burn, Flushed, Brittle, Frigid, Chilled & Petrified. Damage to cybernetic Head, Arm, Leg, Main Body, Tail, Long Tongue, Snake Body & Tentacle is halved (not Sensitivity damage); the Combat Dashboard applies this. Rests and healing don't restore them: repair after Battle with Mana or Tinker. Mods can be added or removed during a Long Rest.</span></div>`;
      return h;
    }
  }
});
// Physical Status Effects from a body part used for the roll (Base Mechanics p.81–83 list the Characteristics)
const usingPart = st => st.roll.part || "";
// Silk Hiding Steel: a guaranteed Bleed, Broken, Concussed or Severed with Physical Attacks
REG("Silk Hiding Steel", {
  order: 30,
  physStatus(st, o, L, key) {
    if (key === "ATT")
      return L.concat(["Bleed", "Broken", "Concussed", "Severed"].map(n => ({ n, g: 1, src: "Silk Hiding Steel" })));
  }
});
// Surgical Precision: Combat Spells can inflict any Physical Status Effect while its condition (Spell Damage halved) is on
REG("Surgical Precision", {
  order: 30,
  physStatus(st, o, L, key) {
    const l = condLabel(o, "Inflicting");
    if (key === "SPELL" && l && (o.c || {})[l]) return L.concat(PHYS_ST.map(n => ({ n, src: "Surgical Precision" })));
  }
});
function clawExtend(st) {
  const feet = clawedFeet(st),
    c = computeFor(st),
    d = c.stats.BPD | 0,
    L = (st.items || []).filter(o => {
      if (!itemActive(o)) return false;
      const n = BYKEY[o.key].n;
      return feet
        ? ["Footwear", "Socks", "Rad Wheels", "Artificial Lift"].includes(n) &&
            !/Skateboard|Wings|Jetpack/i.test(tierName(o))
        : n === "Gloves" && !/Fingerless/.test(tierName(o));
    });
  if (!L.length || d <= 0) return;
  const P = c.parts.map(p => p.n).filter(n => (feet ? /Leg/ : /Arm/).test(n));
  P.forEach(n => (st.hp[n] = Math.max(0, c.hpOf(n) - d)));
  (st.log = st.log || []).unshift({
    title: "Dangerous Claws",
    body:
      "Claws extended through their " + L.map(itemName).join(", ") + ": " + P.map(n => n + " −" + d + " HP").join(", "),
    turn: st.cur.turn,
    t: Date.now()
  });
}
REG("Dangerous Claws", {
  order: 30,
  // Retractable: "Can Disable and Enable Clawed Hands (Feet) for 0 AP"
  entryUI(st, o, list, i) {
    const lab = (tierOf(BYKEY[o.key], o, 1) || [""])[0],
      h =
        (/Retractable/.test(lab) ? chk(`${list}.${i}.retr`, !!o.retr, "Claws Disabled (Retractable, 0 AP)") : "") +
        (/^(Feet|Both)/.test(lab)
          ? chk(`${list}.${i}.noAnchor`, !!o.noAnchor, "Don't spend 1 AP to resist being moved (Clawed Feet)")
          : "");
    return h ? `<div class="small" style="margin-top:4px">${h}</div>` : "";
  },
  // Clawed Feet: "Additional Effects can be given if the Character has Battle Dancer"
  ownWarn(st, o) {
    return clawedFeet(st) && !hasName(st, "Battle Dancer")
      ? ["Clawed Feet's Additional Effects need Battle Dancer"]
      : [];
  },
  // Disabled Clawed Hands: the "while Clawed Hands are Enabled" penalty is off
  sync(st, o) {
    if (clawsIn(st) && o.c) for (const k of Object.keys(o.c)) if (/while enabled/.test(k)) o.c[k] = false;
    if (o.c && o.c["Leg attack"] && clawedFeet(st) && !hasName(st, "Battle Dancer")) o.c["Leg attack"] = false;
    // "if they extend their Claws while still having Any Gloves Equipped, this will inflict Damage on them" (Clawed Feet: Footwear,
    // Socks, Roller Skates, Jet Boots): their own Base Physical Damage to each Arm / Leg wearing one (assumption: no amount is given)
    const inn = clawsIn(st);
    if (o.retrIn && !inn) clawExtend(st);
    if (inn) o.retrIn = 1;
    else delete o.retrIn;
  },
  physStatus(st, o, L, key) {
    if (key !== "ATT" && key !== "GRA") return;
    if (clawsIn(st)) return;
    if (st.roll.weapon) return; // Unequipped Physical Attacks only
    const lab = (tierOf(BYKEY[o.key], o, 1) || [""])[0] || "",
      p = usingPart(st);
    const ok = (/Arm/.test(p) && !/^Feet/.test(lab)) || (/Leg/.test(p) && /^(Feet|Both)/.test(lab));
    if (ok)
      return L.concat([
        { n: "Bleed", src: "Dangerous Claws" },
        { n: "Severed", src: "Dangerous Claws" }
      ]);
  },
  boostRules: { clawDouble: 1 }
});
// ---- Detached Body Parts: "wholly separate from them", a sheet each (cur.detOf: whose, cur.detPart: which) with the Character's own
// Characteristics, Traits and Dice, only that Body Part, its own Position, and the Character's AP and Mana. cur.detached {part: the
// sheet's id} on the Character: those Body Parts are gone from their sheet (detachParts, called by the engine)
const DET_GROUPS = ["Lower Body", "Hips", "Ass", "Genitalia"];
// kind: what it is · rolls: the Offensive Rolls "permissible with that Particular Body Part" · zones a roll can reach on it
const DET_KIND = {
  "Head": { rolls: ["ATT", "LEW", "CUR"], zones: ["O", "NE", "EARS"] },
  "Arm": { rolls: ["ATT", "GRA", "LEW", "VIO"], zones: ["NE"] },
  "Lower Body": { rolls: ["ATT", "LEW", "VIO"], zones: ["P", "CT", "CK", "A", "TAIL", "NE"] },
  "Hips": { rolls: ["LEW", "VIO"], zones: ["P", "CT", "CK", "A", "TAIL", "NE"] },
  "Tail": { rolls: ["ATT", "GRA", "LEW", "VIO"], zones: ["TAIL", "NE"] },
  "Ass": { rolls: ["LEW", "VIO"], zones: ["A"], noEva: 1 },
  "Genitalia": { rolls: ["LEW", "VIO"], zones: ["P", "CT", "CK"], noEva: 1 },
  "Leg": { rolls: ["ATT", "LEW"], zones: ["NE"] },
  "Tentacle": { rolls: ["ATT", "GRA", "LEW", "VIO"], zones: ["TENT", "NE"] },
  "Snake Body": { rolls: ["ATT", "GRA", "LEW"], zones: ["SNAKE", "NE"] }
};
const DET_LOST = {
  "Head": ["O", "EARS"],
  "Lower Body": ["P", "CT", "CK", "A", "TAIL"],
  "Hips": ["P", "CT", "CK", "A", "TAIL"],
  "Ass": ["A"],
  "Genitalia": ["P", "CT", "CK"]
};
const detKind = p => Object.keys(DET_KIND).find(k => String(p || "").includes(k)) || "";
const detList = st => Object.keys((st.cur && st.cur.detached) || {}).filter(k => st.cur.detached[k]);
const detTab = (st, part) => TABS.find(t => t.cur && t.cur.detOf === TAB_ID(st) && t.cur.detPart === part);
// the Body Parts that go with a Detached one: the Legs with the Lower Body, a Tail with the Hips
const detGoes = (part, n) =>
  n === part || (part === "Lower Body" && /Leg|Tail/.test(n)) || (part === "Hips" && /Tail/.test(n));
function detachParts(st, parts) {
  if (st.cur && st.cur.detOf) {
    const p = st.cur.detPart,
      L = parts.filter(x => detGoes(p, x.n));
    if (DET_GROUPS.includes(p)) L.unshift({ n: p, def: 100, pen: 0 });
    parts.splice(0, parts.length, ...(L.length ? L : [{ n: p, def: 1, pen: 0 }]));
    return;
  }
  const D = detList(st);
  if (!D.length) return;
  const keep = parts.filter(x => x.n === "Main Body" || !D.some(d => detGoes(d, x.n)));
  parts.splice(0, parts.length, ...keep);
}
// what they can Detach ("What Body Parts are Detachable can be freely decided": o.det, all when nothing was picked)
function detEligible(st) {
  const C0 = computeFor(st),
    has = n => C0.parts.some(p => p.n.includes(n)),
    L = C0.parts.map(p => p.n).filter(n => n !== "Main Body" && detKind(n));
  return L.concat(["Hips", "Ass", "Genitalia"], has("Leg") ? ["Lower Body"] : []).filter(
    n => !(st.cur.detached || {})[n]
  );
}
const detCan = (st, part) => {
  const o = recOf(st, "Detachable"),
    k = detKind(part);
  return !!o && !!k && !st.cur.detOf && !(o.det && Object.keys(o.det).some(x => o.det[x]) && !o.det[k]);
};
const detHP = (st, part) => {
  const c = computeFor(st),
    n = DET_GROUPS.includes(part) ? "Main Body" : part;
  return [c.hpOf(n), c.maxOf(n)];
};
function detachTo(st, part, holder) {
  if (!detCan(st, part) || (st.cur.detached || {})[part]) return "";
  const [hp, mx] = detHP(st, part),
    c0 = computeFor(st),
    d = newState(),
    J = x => JSON.parse(JSON.stringify(x || []));
  d.id = Object.assign({}, st.id, { name: tabName(st) + "'s " + part });
  if (!["Lower Body", "Hips", "Genitalia"].includes(part)) d.id.genitals = "None";
  if (st.enemy) d.enemy = J(st.enemy);
  d.lvl = J(st.lvl);
  d.pts = J(st.pts);
  d.traits = J(st.traits);
  d.bc = J(st.bc);
  d.chars = J(st.chars).filter(x => !["Detachable", "Multi-Headed"].includes((BYKEY[x.key] || {}).n) && !x.head);
  Object.assign(d.cur, {
    detOf: TAB_ID(st),
    detPart: part,
    turn: st.cur.turn,
    inBattle: st.cur.inBattle,
    ap: st.cur.ap,
    mm: st.cur.mm
  });
  d.cur.detAp = st.cur.ap;
  d.cur.detMm = st.cur.mm;
  c0.parts
    .filter(p => detGoes(part, p.n))
    .concat(DET_GROUPS.includes(part) ? [{ n: part }] : [])
    .forEach(p => {
      const own = p.n === part;
      d.hpMax[p.n] = own ? mx : c0.maxOf(p.n);
      d.hp[p.n] = own ? hp : c0.hpOf(p.n);
      if (d.hp[p.n] <= 0) d.hp[p.n] = 0;
      if (st.bound[p.n]) {
        d.bound[p.n] = st.bound[p.n]; // Bound before: it still is; "A Bound Detachable Body Part will not affect the Character themselves"
        (d.boundBy = d.boundBy || {})[p.n] = (st.boundBy || {})[p.n];
        (d.boundStr = d.boundStr || {})[p.n] = (st.boundStr || {})[p.n];
        st.bound[p.n] = false;
        if (st.boundBy) delete st.boundBy[p.n];
      }
    });
  const t = spawnTab(d, holder || st, sideOf(st)),
    K = DET_KIND[detKind(part)];
  addEffect(t, {
    name: "Detached Body Part",
    src: tabName(st),
    dis: OFFR.filter(k => !K.rolls.includes(k)).concat(K.noEva ? ["EVA"] : []),
    note: part + " of " + tabName(st) + ": shares their AP and Mana; anything that affects it doesn't affect them"
  });
  (st.cur.detached = st.cur.detached || {})[part] = TAB_ID(t);
  detachSync(st);
  if (holder && holder !== st)
    (holder.prompts = holder.prompts || []).push({
      id: uid(),
      title: "Detached Body Part",
      text: tabName(t) + " came off. Keep it (Bound by you, carried around), or let it go (it remains Near you)?",
      btns: [
        { label: "Keep it", fn: "detKeep", arg: TAB_ID(t), cls: "primary" },
        { label: "Let it go", fn: "detDrop", arg: TAB_ID(t) }
      ]
    });
  return part + " Detached";
}
function detachBack(st, part) {
  const t = detTab(st, part);
  if (t) {
    if (rangeBetween(st, t) !== "Near") return "";
    const c = computeFor(t);
    c.parts.forEach(p => {
      if (p.n !== part || !DET_GROUPS.includes(part)) st.hp[p.n] = c.hpOf(p.n);
    });
  }
  delete st.cur.detached[part];
  if (t) {
    if (ST === t) ST = st;
    removeTab(t);
  }
  detachSync(st);
  return part + " Reattached";
}
REG("Detachable", {
  order: 20,
  orders: { damaged: 20.08 },
  entryUI: (st, o, list, i) =>
    `<div class="small" style="margin-top:4px">Detachable: ${Object.keys(DET_KIND)
      .map(k => chk(list + "." + i + ".det." + k, (o.det || {})[k], k))
      .join(" ")} <span class="tiny muted">(none ticked: all of them)</span></div>`,
  // Strong Impact: a blow of half a part's Max HP knocks it off (the Lower Body or Hips: aimed at, half the Main Body's Max HP)
  damaged(st, o, r, p, part) {
    const g = p && p.detAim && part === "Main Body" ? p.detAim : "",
      n = g || part;
    if (!(r.d > 0) || n === "Main Body" || /Ass|Genital/.test(n) || !detCan(st, n)) return r;
    if ((st.cur.detached || {})[n] || r.d < fl(detHP(st, n)[1] / 2)) return r;
    (st.cur.detNow = st.cur.detNow || []).push(n); // it comes off once the Damage is taken (landed, below)
    r.txt += n + " knocked off (Detachable) · ";
    return r;
  },
  ability: {
    cost: { AP: 1 },
    ui: () =>
      sel(
        "",
        detList(ST)
          .map(n => [n, "Reattach " + n])
          .concat(
            detEligible(ST)
              .filter(n => detCan(ST, n))
              .map(n => [n, "Detach " + n])
          ),
        "",
        'class="abil-in" data-in="k" style="width:auto"'
      ),
    use: i => {
      if (!i.k) return false;
      if ((ST.cur.detached || {})[i.k]) {
        const t = detTab(ST, i.k);
        if (t && heldByOpp(t)) {
          note(tabName(t) + " is held by an Opponent.");
          return false;
        }
        const x = detachBack(ST, i.k);
        if (!x) note(tabName(t) + " isn't Near.");
        return x || false;
      }
      const x = detachTo(ST, i.k);
      return x ? x + " (it has its own Position and Actions)" : false;
    }
  },
  prompts: {
    detKeep(id) {
      const t = tabOf(id);
      if (!t) return;
      const n = computeFor(t).parts[0].n;
      t.bound[n] = true;
      (t.boundBy = t.boundBy || {})[n] = { by: TAB_ID(ST), name: tabName(ST), with: "" };
      (t.boundStr = t.boundStr || {})[n] = (t.boundStr || {})[n] || 50;
      log("Detached Body Part", tabName(t) + " kept (Bound)");
    },
    detDrop(id) {
      const t = tabOf(id);
      if (!t) return;
      Object.keys(t.bound || {}).forEach(
        p => t.bound[p] && (t.boundBy || {})[p] && t.boundBy[p].by === TAB_ID(ST) && freeLimb(t, p)
      );
      log("Detached Body Part", tabName(t) + " let go: it remains Near");
    }
  },
  always: {
    // aiming at the Lower Body or Hips (Strong Impact), and Pull Off: a Grapple of double its Current HP on a part they have Bound
    rollUI(st, rtype) {
      const T = rollTargets(),
        t = T[0];
      if (T.length !== 1 || t === st || !recOf(t, "Detachable") || t.cur.detOf) return;
      const free = n => detCan(t, n) && !(t.cur.detached || {})[n];
      if (rtype === "ATT" && st.roll.vsPart === "Main Body") {
        const L = ["Lower Body", "Hips"].filter(n => free(n) && detEligible(t).includes(n));
        if (L.length)
          return `<div><label>Knock off</label>${sel("roll.detAim", [["", "—"]].concat(L.map(n => [n, n + " (" + fl(detHP(t, n)[1] / 2) + " Damage)"])), st.roll.detAim || "")}</div>`;
      }
      if (rtype === "GRA" || rtype === "LEW") {
        const L = detPull(st, t, rtype).filter(free);
        if (L.length)
          return `<div><label>Pull Off</label>${sel("roll.detPull", [["", "—"]].concat(L.map(n => [n, n + " (" + 2 * detHP(t, n)[0] + " or more)"])), st.roll.detPull || "")}</div>`;
      }
    },
    send(st, P, t) {
      if (!t || t === st || !recOf(t, "Detachable")) return;
      if (P.type === "ATT" && st.roll.detAim && P.part === "Main Body") P.detAim = st.roll.detAim;
      if (
        (P.type === "GRA" || P.type === "LEW") &&
        st.roll.detPull &&
        detPull(st, t, P.type).includes(st.roll.detPull)
      ) {
        P.detPull = st.roll.detPull;
        P.noSens = P.type === "LEW" ? 1 : P.noSens;
        P.label += " (Pull Off: " + P.detPull + ")";
      }
    },
    landed(A, T, p) {
      if (!T || !T.cur) return;
      const out = [];
      if (p.detPull) {
        const need = 2 * detHP(T, p.detPull)[0];
        out.push(
          (p.total | 0) >= need
            ? detachTo(T, p.detPull, A) + " (Pull Off)"
            : "Pull Off: " + (p.total | 0) + " of " + need + ", " + p.detPull + " stays on"
        );
      }
      (T.cur.detNow || []).forEach(n => detachTo(T, n));
      delete T.cur.detNow;
      return out.join(" · ") || undefined;
    },
    block(st) {
      const k = st.roll.type || "",
        L = detList(st);
      if (st.cur.detOf && /^(SPELL|TSPELL):/.test(k) && detKind(st.cur.detPart) !== "Head")
        return ["Detachable", st.cur.detPart + " can't Cast"];
      if (!L.length || !["LEW", "VIO"].includes(k)) return;
      const p = st.roll.part || "";
      if (/^(Pussy|Cock|Clit)$/.test(p) && L.some(n => ["Genitalia", "Hips", "Lower Body"].includes(n)))
        return ["Detachable", "Their Genitalia are Detached"];
      if (p === "Ass" && L.some(n => ["Ass", "Hips", "Lower Body"].includes(n)))
        return ["Detachable", "Their Ass is Detached"];
    },
    // Position: Arms and Legs Double AP, the Hips, Ass and Genitalia can't move (Floating or Airborne: Default)
    moveCost: (st, c) => (st.cur.detOf && /Arm|Leg/.test(st.cur.detPart) && !detFloat(st) ? c * 2 : undefined),
    sync(st) {
      if (!st.cur) return;
      if (st.cur.detOf) {
        const o = tabOf(st.cur.detOf);
        if (!o || !(o.cur.detached || {})[st.cur.detPart]) {
          if (ST === st) ST = o || TABS.find(x => x !== st) || ST;
          return void removeTab(st);
        }
        // Bound: "This will Disable its Evasion and allow it to be freely carried around"
        const hb = Object.keys(st.bound || {}).find(
            p => st.bound[p] && (st.boundBy || {})[p] && tabOf(st.boundBy[p].by)
          ),
          e = fxNamed(st, "Bound and carried");
        if (hb && !e)
          addEffect(st, {
            name: "Bound and carried",
            src: "Detachable",
            unique: 1,
            dis: ["EVA"],
            note: "Evasion Disabled while Bound; goes where its holder goes"
          });
        if (!hb && e) removeEffect(st, e.id);
        if (hb) {
          const H = tabOf(st.boundBy[hb].by),
            g = groupOf(H);
          if (g && groupOf(st) !== g) placeIn(st, g.id);
        }
        return;
      }
      if (st.cur.detNow && !(st.incoming || []).length) {
        st.cur.detNow.forEach(n => detachTo(st, n)); // knocked off by something that isn't a landed roll
        delete st.cur.detNow;
      }
      const D = TABS.filter(t => t.cur && t.cur.detOf === TAB_ID(st));
      if (!D.length) return;
      ["ap", "mm"].forEach(k => {
        const m = k === "ap" ? "detAp" : "detMm",
          used = D.reduce((a, d) => a + Math.max(0, (d.cur[m] | 0) - (d.cur[k] | 0)), 0);
        if (used) st.cur[k] = Math.max(0, (st.cur[k] | 0) - used);
        D.forEach(d => (d.cur[k] = d.cur[m] = st.cur[k]));
      });
    }
  }
});
// d100 against the opponents' combined Attack Rolls
function disarmingSmile() {
  const O = TABS.filter(t => t !== ST && !isAlly(t, ST));
  if (!O.length) return "No opponents";
  const r = rnd(100);
  const sum = O.reduce((a, t) => a + rollTotal(t, "ATT").total, 0);
  if (r >= sum) return "d100 " + r + " ≥ " + sum + ": they're convinced not to fight (half the EP for defeating them)";
  O.forEach(t =>
    addEffect(t, {
      name: "Unconvinced",
      src: tabName(ST),
      mods: { OFF: 5, EVA: 5, RES: 5 },
      flags: { battleOnly: 1 },
      note: "Disarming Smile failed: +5 Offensive, Evasion and Resistance for the battle"
    })
  );
  return "d100 " + r + " < " + sum + ": failed, opponents +5 Offensive / Evasion / Resistance";
}
// why a Detached Body Part can't Change Position by itself (positions.js moveTo), or ""
const detStuck = st =>
  st.cur && st.cur.detOf && ["Hips", "Ass", "Genitalia"].includes(st.cur.detPart) && !detFloat(st)
    ? st.cur.detPart + " can't move on its own (only while Floating or Airborne)"
    : "";
const detFloat = st => {
  const o = tabOf(st.cur.detOf);
  return [st, o].some(x => x && ["Airborne", "Floating"].includes(elevOf(x)));
};
// what a Grapple (a Lewd Roll for the Ass and Genitalia) can Pull Off: parts Bound by st; the Lower Body, Hips, Ass and Genitalia once
// anything of theirs is Bound by st
function detPull(st, t, k) {
  const B = Object.keys(t.bound || {}).filter(
    p => t.bound[p] && (t.boundBy || {})[p] && t.boundBy[p].by === TAB_ID(st)
  );
  if (!B.length) return [];
  return k === "LEW"
    ? ["Ass", "Genitalia"]
    : B.filter(n => detKind(n)).concat(["Lower Body", "Hips"].filter(n => detEligible(t).includes(n)));
}

REG("Disarming Smile", {
  ability: { once: "battle", ok: () => (inBattle() ? "" : "Start the battle first"), use: () => disarmingSmile() }
});
// ---- Divide & Conquer: "ultimately a collection of Bodies all sharing a Single Soul". The group: the Original and every Duplicate
const dupRoot = st => {
  let t = st;
  for (let i = 0; i < 20 && t && t.cur.dupOf; i++) {
    const up = tabOf(t.cur.dupOf);
    if (!up) return t.cur.dupOf;
    t = up;
  }
  return TAB_ID(t);
};
const dupGroup = st => {
  const r = dupRoot(st);
  return TABS.filter(t => dupRoot(t) === r);
};
const isSoulChar = o => !!BYKEY[o.key] && BYKEY[o.key].b === "Soul";
// Curses, Blessings and Soul Characteristics: "this will affect everyone". A change on one (against its last synced list) is made on
// the others: added, removed, or changed entries
function dupSoulSync(st, others) {
  const now = { bc: st.bc || [], soul: st.chars.filter(isSoulChar) },
    sig = JSON.stringify(now),
    was = st.cur._dupSoul;
  if (!was) {
    st.cur._dupSoul = sig;
    return;
  }
  if (was === sig) return;
  const old = JSON.parse(was),
    copy = o => JSON.parse(JSON.stringify(o));
  const spread = (cur, prev, list, put) => {
    const gone = prev.filter(p => !cur.some(o => o.id === p.id)).map(p => p.id),
      diff = cur.filter(o => JSON.stringify(o) !== JSON.stringify(prev.find(p => p.id === o.id) || null));
    const L = list.filter(o => !gone.includes(o.id));
    diff.forEach(o => {
      const i = L.findIndex(x => x.id === o.id || x.key === o.key);
      if (i >= 0) L[i] = copy(o);
      else L.push(copy(o));
    });
    put(L);
  };
  others.forEach(t => {
    spread(now.bc, old.bc, t.bc || [], L => (t.bc = L));
    spread(
      now.soul,
      old.soul,
      t.chars.filter(isSoulChar),
      L => (t.chars = t.chars.filter(o => !isSoulChar(o)).concat(L))
    );
    t.cur._dupSoul = JSON.stringify({ bc: t.bc, soul: t.chars.filter(isSoulChar) });
  });
  st.cur._dupSoul = sig;
}
// a Duplicate's one HP pool: what each part lost since the last time is summed; a heal of every part counts once
function dupPoolSync(st, app) {
  const mx = app ? compute(st).maxOf("Main Body") : st.hpMax["Main Body"];
  if ((!st.cur.dupOf && !app) || mx == null) return;
  const last = app && !Object.values(st.hp).some(v => v != null) ? mx : (st.cur._dupHp ?? mx); // st.hp emptied: HP Reset
  let lost = 0,
    got = 0;
  for (const n in st.hp) {
    const d = st.hp[n] == null ? 0 : st.hp[n] - last;
    if (d < 0) lost += d;
    else got = Math.max(got, d);
  }
  const v = Math.max(0, Math.min(mx, last + got + lost));
  st.hp = { "Main Body": v };
  st.cur._dupHp = v;
}
// Mana and SP are shared too (only HP, AP, PP, Items, Status Effects, Bound parts, Body changes and battle modifiers aren't). Mana and
// SP regained as a Duplicate's Turn starts don't count while the Original is up, or the one Mana pool would refill once per Body
function dupManaSync(st, others, lead) {
  const was = st.cur._dupMm;
  const turned = was && was.turn !== st.cur.turn;
  const d = {};
  ["mm", "sp"].forEach(k => {
    if (!was || typeof st.cur[k] !== "number" || typeof was[k] !== "number") return;
    d[k] = st.cur[k] - was[k];
    if (d[k] > 0 && turned && lead !== st) {
      st.cur[k] = was[k];
      d[k] = 0;
    }
  });
  const mark = t =>
    (t.cur._dupMm = { mm: t.cur.mm, sp: t.cur.sp, turn: t === st ? st.cur.turn : (t.cur._dupMm || t.cur).turn });
  others.forEach(t => {
    if (!t.cur._dupMm) return;
    let moved = 0;
    ["mm", "sp"].forEach(k => {
      if (!d[k] || typeof t.cur[k] !== "number") return;
      t.cur[k] = Math.max(0, t.cur[k] + d[k]);
      t.cur._dupMm[k] = (t.cur._dupMm[k] | 0) + d[k];
      moved = 1;
    });
    if (moved) C && t === ST && (C = compute(ST));
  });
  mark(st);
}
const dupMaxAP = t => Math.max(0, computeFor(t).stats.AP | 0);
REG("Divide & Conquer", {
  order: 5,
  sync(st) {
    const G = dupGroup(st);
    if (G.length < 2 && !st.cur.dupOf) return;
    const others = G.filter(t => t !== st);
    dupPoolSync(st);
    dupSoulSync(st, others);
    const lead = G.find(t => !t.cur.dupOf && !defeatedNow(t)) || G.find(t => !defeatedNow(t)) || G[0];
    dupManaSync(st, others, lead);
  },
  // "Each Duplicate will be Defeated once they drop to Zero HP"
  defeatAt(st, o, sC) {
    if (st.cur.dupOf && st.hpMax["Main Body"] != null && sC.hpOf("Main Body") <= 0) return "yes";
  },
  ability: {
    ui: () =>
      sel(
        "",
        [["new", "Create a Duplicate"]].concat(
          // "Duplicates can Merge with Another Duplicate or with the Original"; "A Duplicate cannot initiate a Merge with the Original"
          dupGroup(ST)
            .filter(t => t !== ST && t.cur.dupOf)
            .map(t => ["merge:" + TAB_ID(t), "Merge " + tabName(t) + " (1 AP)"])
        ),
        "new",
        'class="abil-in" data-in="k" style="width:auto"'
      ) +
      numIn("AP to give", 1) +
      `<input type="number" class="n s abil-in" data-in="t" placeholder="Max HP to give" value="20">`,
    use: i => {
      if ((i.k || "").startsWith("merge:")) {
        const d = tabOf(i.k.slice(6));
        if (!d) return false;
        if (auto("abilityCost")) {
          if (ST.cur.ap < 1) {
            note("Needs 1 AP.");
            return false;
          }
          ST.cur.ap--;
        }
        dupPoolSync(d);
        const maxAP = dupMaxAP(d),
          maxHP = (d.hpMax || {})["Main Body"] | 0,
          left = computeFor(d).hpOf("Main Body"),
          had = C.hpOf("Main Body");
        ST.items = ST.items.concat(d.items);
        ST.clothes = (ST.clothes || []).concat(d.clothes || []);
        if (ST.cur.dupOf) ST.hpMax["Main Body"] = (ST.hpMax["Main Body"] | 0) + maxHP;
        // given back over every "Divided" (one for each Duplicate made)
        let backAP = maxAP,
          backHP = ST.cur.dupOf ? 0 : maxHP;
        fxList(ST)
          .filter(e => e.name === "Divided")
          .forEach(e => {
            const a = Math.min(backAP, -(e.mods.AP | 0)),
              b = Math.min(backHP, -(e.mods.HP | 0));
            if (a > 0) ((e.mods.AP += a), (backAP -= a));
            if (b > 0) ((e.mods.HP += b), (backHP -= b));
          });
        // a Duplicate taking in another can go above what its own sheet gives
        if (backAP > 0 && ST.cur.dupOf) {
          const e = fxNamed(ST, "Divided");
          if (e) e.mods.AP = (e.mods.AP | 0) + backAP;
          else
            addEffect(ST, {
              name: "Divided",
              src: "Divide & Conquer",
              mods: { AP: backAP },
              note: "Max AP: the AP given to it"
            });
        }
        // its own Duplicates now belong to the one who took it in
        TABS.forEach(t => {
          if (t.cur.dupOf === TAB_ID(d)) t.cur.dupOf = TAB_ID(ST);
        });
        removeTab(d);
        C = compute(ST);
        ST.hp["Main Body"] = Math.min(C.maxOf("Main Body"), had + left);
        if (ST.cur.dupOf) ST.cur._dupHp = ST.hp["Main Body"];
        ST.cur.ap += d.cur.ap | 0;
        return tabName(d) + " merged (items, Max HP, " + left + " HP left and AP received)";
      }
      const ap = Math.max(1, +i.n || 1);
      const hp = Math.max(10, +i.t || 20);
      if (ap > C.stats.AP - 1 + (ST.cur.dupAP | 0) || ap > ST.cur.ap) {
        note("Not enough AP.");
        return false;
      }
      if (C.totalHPmax - hp <= 0) {
        note("Not enough HP.");
        return false;
      }
      const d = JSON.parse(JSON.stringify(ST));
      d.id.name = tabName(ST) + " (Duplicate)";
      d.items = [];
      d.clothes = [];
      d.bound = {};
      d.pen = {};
      d.penBy = {};
      delete d.peApplied;
      ["_dupHp", "_dupSoul", "_dupMm"].forEach(k => delete d.cur[k]);
      d.hpMax = { "Main Body": hp };
      d.hp = { "Main Body": hp };
      d.cur.ap = ap;
      d.cur.dupOf = TAB_ID(ST);
      d.temps = [];
      d.status = [];
      const D = spawnTab(d, ST, sideOf(ST));
      // "The AP spent to create the Duplicate will be subtracted from the Max AP of the creator and given to the Duplicate"
      const own = dupMaxAP(D);
      if (own !== ap)
        addEffect(D, {
          name: "Divided",
          src: "Divide & Conquer",
          mods: { AP: ap - own },
          note: "Max AP: the AP given to it"
        });
      ST.cur.ap -= ap;
      addEffect(ST, {
        name: "Divided",
        src: "Divide & Conquer",
        mods: { AP: -ap, HP: -hp },
        note: "AP and Max HP given to Duplicates"
      });
      return "Duplicate created (" + ap + " AP, " + hp + " HP)";
    }
  }
});
// Extra Tight Pussy / Vice Grip lower the Ejaculation threshold of the Cock inside her
function ejacTighten(host, st, b, label) {
  const pr = st.prompts.find(p => /^Ejaculation check/.test(p.title));
  if (!pr) return;
  if (!((host.pen.Pussy | 0) > 0 && (host.penBy || {}).Pussy && host.penBy.Pussy.by === TAB_ID(st))) return;
  pr.text =
    pr.text
      .replace(/top (\d+)%/i, (m, x) => "top " + Math.min(100, +x + b) + "%")
      .replace(/Top (\d+)%/, (m, x) => "Top " + Math.min(100, +x + b) + "%") +
    " (" +
    tabName(host) +
    "'s " +
    label +
    ": threshold +" +
    b +
    "%)";
}
const ETHEREAL_HP = [20, 30, 40];
const doubleCockOK = () => hasName(ST, "Double Cocked") && /Cock/.test(ST.roll.part || "Cock");
const mainCockVio = st => {
  const o = st.chars.find(
    x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].g === "Cock" && BYKEY[x.key].s === "Main"
  );
  return o ? (BYKEY[o.key].m || {})["VIO@CK"] | 0 : 0;
};
REG("Double Cocked", {
  order: 40,
  rollUI(st, o, rtype, ts, R) {
    if (R.type === "VIO" && /Cock/.test(R.part || "Cock"))
      return `<div class="shrink"><label>&nbsp;</label>${chk("roll.dual", R.dual, "Both Cocks (Pussy + Ass)")}</div>`;
  },
  // two rolls, the higher counts, with the main Cock's Violate modifier counted twice
  raw(st, o, r, dice, type) {
    if (type === "VIO" && st.roll.dual && doubleCockOK()) {
      const r2 = rnd(dice);
      return [Math.max(r, r2), "Double Cocked: rolled " + r + " and " + r2 + ", higher kept"];
    }
  },
  preRoll(st, o) {
    const R = st.roll;
    if (R.dual && (R.type || "") === "VIO" && doubleCockOK()) {
      const v = mainCockVio(st);
      st.temps = st.temps.filter(e => e.name !== "Double Cocked");
      if (v) {
        st.temps.push({ id: uid(), name: "Double Cocked", src: "Double Cocked", mods: { "VIO@CK": v }, next: true });
        C = compute(st);
      }
    }
  },
  send(st, o, P, t) {
    const R = st.roll;
    if (R.dual && P.type === "VIO" && doubleCockOK()) {
      P.dual = 1;
      P.zone = "P";
      const b = C.flags.blank && C.flags.blank.Cock ? 0 : C.flags.oppSen | 0;
      if (b && (t.pen.Pussy | 0) + (t.pen.Ass | 0) >= 1) {
        P.sensBonus = (P.sensBonus | 0) + b;
      }
      P.label += " (Both Cocks: Pussy + Ass)";
    }
  },
  // on Accept the Ass advances too, with its own Sensitivity Roll
  always: {
    accepted(st, p, accept) {
      if (!p.dual) return;
      const q = Object.assign({}, p, {
        id: uid(),
        dual: 0,
        zone: "A",
        label: p.label.replace(" (Both Cocks: Pussy + Ass)", " (second Cock: Ass)"),
        toxin: null
      });
      (st.incoming = st.incoming || []).push(q);
      accept(q.id);
    }
  }
});
REG("Dual Set", {
  rules: { dualSet: 1 }
});
// Eagle Eyed: Offensive Rolls +30 against Distant targets (instead of the Distant penalty), −30 against Near ones
REG("Eagle Eyed", {
  rules: { rangeMod: { Distant: 30, Near: -30 } }
});
// Egg Laying Tentacle's birth (turn 10 on): the carrier holds back with Struggle Rolls against the Eggs' Violate Rolls (one per Egg, at
// most Five; the implanter's Violate Dice Size), −5 more on each later turn's rolls; failing one (or choosing to) gives birth: up to
// Five Eggs hatch, each a Copy of the implanter (their Category; 1 HP for All Body Parts, no Traits or Koinos Kosmos
// Characteristics), the penalties are removed and they suffer Ahegao. Eggs left inside halt for 3 Turns, then go on
// the implanter: e.by when set, else the character named in its src (the Eggs effect records who laid them by name)
const eggBy = e => (e.by && tabOf(e.by)) || TABS.find(t => tabName(t) === e.src) || null;
function eggHatch(st, e) {
  const A = eggBy(e);
  const n = Math.min(5, e.count | 0);
  let made = 0;
  if (A)
    for (let i = 0; i < n; i++) {
      const d = JSON.parse(JSON.stringify(A));
      const P = computeFor(A).parts;
      d.id.name = tabName(A) + " (Hatchling " + (i + 1) + ")";
      d.traits = [];
      d.chars = d.chars.filter(o => !(BYKEY[o.key] && BYKEY[o.key].g === "Koinos Kosmos"));
      d.items = [];
      d.clothes = [];
      d.temps = [];
      d.status = [];
      d.bc = [];
      d.hpMax = {};
      d.hp = {};
      P.forEach(p => {
        d.hpMax[p.n] = 1;
        d.hp[p.n] = 1;
      });
      spawnTab(d, A, sideOf(A));
      made++;
    }
  e.count = (e.count | 0) - n;
  e.pen = 0;
  e.held = 0;
  e.mods = {};
  const s0 = ST;
  ST = st;
  try {
    addStatus("Ahegao");
  } finally {
    ST = s0;
  }
  let txt =
    "Eggs: gives birth to " +
    n +
    " Egg" +
    (n > 1 ? "s" : "") +
    (A ? " (" + made + " Cop" + (made > 1 ? "ies" : "y") + " of " + tabName(A) + " hatch)" : "") +
    ", penalties removed, Ahegao";
  if (e.count > 0) {
    e.pause = 3;
    e.note = e.count + " Eggs left inside, halted for 3 Turns";
    txt += " · " + e.count + " Eggs left, halted for 3 Turns";
  } else removeEffect(st, e.id);
  return txt;
}
// one try at holding back: Struggle Rolls (−5 per turn already held) against the Eggs' Violate Rolls
function eggHold(st, e) {
  const A = eggBy(e);
  const dice = A ? computeFor(A).dice.VIO | 0 || 100 : 100;
  const n = Math.min(5, e.count | 0),
    pen = 5 * (e.held | 0);
  const L = [];
  for (let i = 0; i < n; i++) {
    const s = rollTotal(st, "STR").total - pen,
      v = rnd(dice);
    L.push(s + " vs " + v);
    if (s < v) return { ok: false, txt: "Struggle " + L.join(", ") + ": can't hold back" };
  }
  e.held = (e.held | 0) + 1;
  return { ok: true, txt: "Struggle " + L.join(", ") + (pen ? " (−" + pen + ")" : "") + ": the birth is Delayed" };
}
REG("Egg Laying Tentacle", {
  order: 5,
  // the Eggs grow over 10 turns: each turn −1 per Egg (at most −5 a turn, −50 in all) to Offensive, Evasion, Escape, Struggle
  // and MR; from the 10th turn the birth is asked each turn (eggBirth)
  always: {
    // "Impregnation is impossible while there are Eggs inside their Womb" (the Eggs effect names the hole they were last laid in)
    pregBlock(st) {
      const e = fxNamed(st, "Eggs");
      if (e && /\(Pussy\)/.test(e.note || "")) return "Eggs are inside her Womb";
    },
    turnStart(st, notes) {
      const e = fxNamed(st, "Eggs");
      if (!e) return;
      if (e.pause > 0) {
        e.pause--;
        notes.push("Eggs: halted (" + e.pause + " more turn" + (e.pause === 1 ? "" : "s") + ")");
        return;
      }
      e.age = (e.age | 0) + 1;
      e.pen = Math.min(50, (e.pen | 0) + Math.min(5, e.count | 0));
      ["OFF", "EVA", "ESC", "STR", "MR"].forEach(k => (e.mods[k] = -e.pen));
      if (e.age >= 10) {
        if (!(st.prompts || []).some(p => p.fn === "eggBirth" || (p.btns || []).some(b => b.fn === "eggBirth"))) {
          const n = Math.min(5, e.count | 0);
          (st.prompts = st.prompts || []).push({
            id: uid(),
            title: "Eggs: Birth",
            text:
              e.count +
              " Egg" +
              (e.count > 1 ? "s are" : " is") +
              " ready. Hold back with " +
              n +
              " Struggle Roll" +
              (n > 1 ? "s" : "") +
              " against the Eggs' Violate Rolls" +
              (e.held ? " (−" + 5 * e.held + ")" : "") +
              ", or give birth?",
            btns: [
              { label: "Hold back", fn: "eggBirth", arg: { hold: 1 } },
              { label: "Give birth", fn: "eggBirth", arg: { hold: 0 } }
            ]
          });
        }
        notes.push("Eggs: ready to hatch (" + e.count + ")");
      } else notes.push("Eggs growing: −" + e.pen + " (" + e.age + " / 10 turns)");
    }
  },
  prompts: {
    eggBirth(a) {
      const e = fxNamed(ST, "Eggs");
      if (!e) return;
      if (a && a.hold) {
        const r = eggHold(ST, e);
        if (r.ok) {
          log("Eggs", r.txt);
          return;
        }
        log("Eggs", r.txt + " · " + eggHatch(ST, e));
        return;
      }
      log("Eggs", eggHatch(ST, e));
    }
  },
  orders: { landed: 10.5, "always.pregBlock": 5.01 },
  // a Violate reaching Stage 4 (Pussy) or 5 (Mouth / Ass) lays an Egg (after Violence)
  landed(A, o, T, p) {
    if (!T || p.type !== "VIO") return;
    if (/^Tentacle/.test(p.using || "") && !tentWith(A, "Egg Laying Tentacle", p.using)) return; // another Tentacle (Multi-Tentacled)
    const h = holeFor(p.zone);
    const s = h ? T.pen[h] | 0 : 0;
    if ((h === "Pussy" && s >= 4) || ((h === "Oral" || h === "Ass") && s >= 5)) {
      const e = fxNamed(T, "Eggs");
      if (e) {
        e.count++;
        e.note = e.count + " Eggs (" + h + "), growing over 10 turns";
      } else
        addEffect(T, {
          name: "Eggs",
          src: p.from,
          count: 1,
          mods: {},
          note: "1 Egg (" + h + "), growing over 10 turns"
        });
      return "an Egg is laid";
    }
  },
  // each Egg pumped in: +10 on that Violate's Sensitivity Roll (ruling 2026-10-29: not kept per Egg)
  send(st, o, P, t) {
    if (!t || P.type !== "VIO") return;
    const h = holeFor(P.zone),
      s = h ? t.pen[h] | 0 : 0;
    if ((h === "Pussy" && s >= 4) || ((h === "Oral" || h === "Ass") && s >= 5)) P.sensBonus = (P.sensBonus | 0) + 10;
  }
});
// Ethereal Beauty: Permanent Low HP, the character's total HP (user ruling 2026-11-08), not with Healthy, Athletic, Swole
// or Greek Statue. Living Plushie and Mundane each double it (both: ×4, the user ruling of 2026-11-01). The engine applies
// it before any total is counted (engine.js, Permanent HP caps)
function etherealCap(st) {
  const o = st.chars.find(x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].n === "Ethereal Beauty");
  if (!o || ["Healthy", "Athletic", "Swole", "Greek Statue"].some(n => charNamed(st, n))) return 0;
  const b = ETHEREAL_HP[o.tier | 0];
  return b ? b * (hasName(st, "Living Plushie") ? 2 : 1) * (hasName(st, "Mundane") ? 2 : 1) : 0;
}
REG("Ethereal Beauty", {
  order: 30,
  caps(st, o, C0) {
    if (C0.hpCap && C0.hpCap.why === "Ethereal Beauty") C0.notes.push("Ethereal Beauty: total HP " + C0.hpCap.total);
  }
});
// Exotic Meat's Bumpy Ride is chosen (its chosen effect, or a second chosen effect)
const exoticBumpy = (st, o) => {
  const e = BYKEY[o.key];
  return [tierOf(e, o, 1), secondTier(st, e, o)].some(t => t && /^Bumpy Ride/.test(t[0]));
};
// Exotic Meat's Prehensile Worm is chosen, and this roll is a Lewd or Violate Roll with the Cock
const exoticWorm = (st, o) => {
  const e = BYKEY[o.key],
    k = st.roll.type || "";
  return (
    (k === "LEW" || k === "VIO") &&
    /Cock/.test(st.roll.part || "Cock") &&
    [tierOf(e, o, 1), secondTier(st, e, o)].some(t => t && /^Prehensile Worm/.test(t[0]))
  );
};
REG("Exotic Meat", {
  order: 5,
  orders: { send: 5.11 },
  // Prehensile Worm: One Extra Lewd or Violate Roll with their Cock Once per Turn for 0 AP (the turn's first one is free)
  apCost(st, o, w) {
    if (w && exoticWorm(st, o) && st.cur.wormTurn !== st.cur.turn) return 0;
  },
  offensiveRoll(st, o) {
    if (exoticWorm(st, o) && st.cur.wormTurn !== st.cur.turn) {
      st.cur.wormTurn = st.cur.turn;
      return " · Prehensile Worm: 0 AP (once per turn)";
    }
  },
  // +5 to the opponent's Sensitivity Roll and a fixed 2 damage on every Cock Violate Roll (its −5 Cock Violate is data)
  send(st, o, P) {
    if (P.type !== "VIO" || !/Cock/.test(st.roll.part || "Cock") || !exoticBumpy(st, o)) return;
    P.sensBonus = (P.sensBonus | 0) + 5;
    P.bumpy = 1;
  },
  landed(A, o, T, p) {
    if (!T || !p.bumpy) return;
    trueHit(T, "Main Body", 2, "Bumpy Ride (" + tabName(A) + ")");
    return "Bumpy Ride: 2 damage";
  },
  // Tying The Knot: a Cock at Stage 4 can't be released until Defeat or Ejaculation (an Ejaculation frees it for that turn)
  ejac(st) {
    st.cur.knotFree = st.cur.turn;
  },
  releaseBlockBy(A, o, t, hole) {
    if (
      (o.tier | 0) === 0 &&
      !(A.cur.knotFree != null && A.cur.knotFree === A.cur.turn) &&
      ((t.pen || {})[hole] | 0) >= 4 &&
      /Cock/.test(((t.penBy || {})[hole] || {}).with || "Cock")
    )
      return "Knotted: can't be released until Defeat or Ejaculation (Tying The Knot)";
  }
});
REG("Extra Quiet", {
  rules: { extraQuiet: 1 }
});
// Extra Thick Load: Semen landing on the Legs gives −5 Evasion, Stacked, Automatically Removed at the end of Battle (user ruling
// 2026-12-02: the Legs are Targeted by an Outside Ejaculation aimed at them)
function thickLoadLegs(st, t) {
  const e = fxNamed(t, "Extra Thick Load"),
    v = ovfX(5); // Overflow: doubled
  if (e) {
    e.mods.EVA = (e.mods.EVA | 0) - v;
    e.note = "Sticky Legs: " + e.mods.EVA + " Evasion until the end of Battle";
  } else
    addEffect(t, {
      name: "Extra Thick Load",
      src: tabName(st),
      mods: { EVA: -v },
      flags: { battleOnly: 1 },
      note: "Sticky Legs: −" + v + " Evasion until the end of Battle"
    });
  return tabName(t) + ": Extra Thick Load on the Legs (" + fxNamed(t, "Extra Thick Load").mods.EVA + " Evasion)";
}
REG("Extra Thick Load", {
  rules: { refractoryPlus: 1, thickLegs: 1 }
});
REG("Extra Tight Pussy", {
  order: 30,
  aura: {
    sensPost(host, o, st) {
      if (!hasName(host, "Vice Grip")) ejacTighten(host, st, 20, "Extra Tight Pussy");
    }
  },
  // Pregnancy, Stage 5: Squeezing Contractions: "Threshold for Ejaculation for Cocks or Tentacles Penetrating her Pussy is lowered by
  // 20%" (Base Mechanics, a shared rule on this record's always slot, next to its own threshold rule)
  always: {
    sensPost(st) {
      TABS.filter(t => t !== st && t.preg && String(t.preg.stage) === "5").forEach(t =>
        ejacTighten(t, st, 20, "Squeezing Contractions")
      );
    }
  }
});
// Femininity / Masculinity Symbol: 20 PP = +1 to a chosen roll or damage until the battle ends; lost (and d10 dice) on a forced Orgasm / Ejaculation
const SYM_KEYS = ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES", "BPD", "SD"];
const symbolUI = () =>
  numIn("PP (×20)", 20) +
  sel(
    "",
    SYM_KEYS.map(k => [k, "+ " + (RNAME[k] || (k === "BPD" ? "Physical Damage" : "Spell Damage"))]),
    "ATT",
    'class="abil-in" data-in="k" style="width:auto"'
  );
function symbolUse(n, i) {
  const pp = fl(Math.min(+i.n || 0, ST.cur.pp) / 20) * 20,
    v = pp / 20;
  if (v < 1) {
    note("Needs at least 20 PP.");
    return false;
  }
  const k = i.k || "ATT";
  ST.cur.pp -= pp;
  const o = fxNamed(ST, n);
  if (o) o.mods[k] = (o.mods[k] | 0) + v;
  else
    addEffect(ST, {
      name: n,
      src: n,
      mods: { [k]: v },
      flags: { battleOnly: 1, symbol: 1 },
      note:
        "Converted from PP until the battle ends; lost on a forced " +
        (n === "Femininity Symbol" ? "Orgasm" : "Ejaculation")
    });
  ST.cur.symPP = (ST.cur.symPP | 0) + pp;
  return pp + " PP → +" + v + " " + (RNAME[k] || k);
}
function symbolBacklash(st, turns) {
  const had = fxList(st).filter(e => e.flags && e.flags.symbol);
  st.temps = fxList(st).filter(e => !(e.flags && e.flags.symbol));
  st.cur.symPP = 0;
  st.temps = st.temps.filter(e => e.name !== "Symbol backlash");
  st.temps.push({
    id: uid(),
    name: "Symbol backlash",
    src: had[0] ? had[0].name : "Symbol",
    dice: { ATT: 10, EVA: 10, GRA: 10, ESC: 10, STR: 10 },
    turns,
    note: "The converted Mana went berserk: Attack, Evasion, Grapple, Escape and Struggle use d10"
  });
  return (
    "Symbol backlash: bonuses lost" +
    (had.length ? "" : " (none were active)") +
    ", d10 for " +
    turns +
    " turn" +
    (turns > 1 ? "s" : "")
  );
}
// Extreme Stretchiness: Direct Physical Damage without an Elemental imbue does nothing; Incendium / Glacialis ×2; Physical
// actions reach Far characters
REG("Extreme Stretchiness", {
  order: 30,
  // Binding Multiple Body Parts with a Single Limb and Grapple Roll (multiBind)
  mods(st) {
    return multiBind.mods(st);
  },
  rollUI(st, o, rtype, ts, R) {
    return multiBind.rollUI(st, R);
  },
  send(st, o, P) {
    multiBind.send(st, P);
  },
  // pulling a Far character Near for 1 AP (not Lead Weight; one with BPD at least theirs may pull them instead)
  ability: {
    name: "Stretch & pull",
    cost: { AP: 1 },
    ui: () =>
      pickTab(
        TABS.filter(t => t !== ST && rangeBetween(ST, t) === "Far"),
        "Far character"
      ),
    use: i => {
      const t = tabOf(i.t);
      if (!t) return false;
      if (!gazeOk(t)) {
        note(tabName(t) + " is immune (Headless or Blind Savant).");
        return false;
      }
      if (hasName(t, "Lead Weight")) return tabName(t) + " (Lead Weight) can't be pulled";
      const bp =
        (computeFor(t).stats.BPD | 0) >= (C.stats.BPD | 0)
          ? " · " + tabName(t) + "'s BPD is at least theirs: they may pull them instead (1 AP)"
          : "";
      const an = clawAnchor(t, "Extreme Stretchiness");
      if (an) return an;
      pullStep(ST, t);
      return tabName(t) + " pulled Near" + bp;
    }
  },
  // tieUp: "smart Opponents who can Tie Up their Bound Limbs by spending AP" (the holder's Tie Up button, holds.js tieUp)
  rules: { boundEvaFree: 1, tieUp: 1 },
  immune: ["Bleed", "Broken", "Concussed", "Severed", "Knock Down"],
  elemTaken(st, o, el) {
    if (el === "Incendium" || el === "Glacialis") return { x: 2, txt: "Extreme Stretchiness: " + el + " ×2" };
  },
  // and their Elemental Status Effects are guaranteed (unless immune)
  elemSure(st, o, el) {
    return el === "Incendium" || el === "Glacialis";
  },
  damaged(st, o, r, p) {
    if (r.d > 0 && p && p.type === "ATT" && !(p.imbue && p.imbue.length)) {
      r.txt = (r.txt || "") + "Extreme Stretchiness: Physical Damage shrugged off · ";
      r.d = 0;
    }
    return r;
  },
  rangeOK(st, o, key) {
    return OFFR.includes(key) && !rollTargets().some(t => rangeBetween(st, t) === "Distant");
  }
});
// the Zones a roll can reach when Body Parts are Detached: "" = as usual
function detZone(t, z) {
  if (!t.cur) return "";
  if (t.cur.detOf) return DET_KIND[detKind(t.cur.detPart)].zones.includes(z) ? "" : "Not on their " + t.cur.detPart;
  const d = detList(t).find(n => (DET_LOST[n] || []).includes(z));
  return d ? "Their " + d + " is Detached" : "";
}
// Unusual Penetration (Semi-Solid): "Violate can be used on them to Penetrate Any Body Part of theirs"
const blobZone = (t, type, z) => (type === "VIO" && ["NE", "B", "N"].includes(z) && blobGel(t) ? "ok" : "");
function blobOpts() {
  const e = fxFlag(ST, "stuck"),
    L = e
      ? [["esc", "Stuck: Escape Roll (50 or more, 1 AP)"]].concat(
          e.flags.item ? [["drop", "Stuck: Drop the Item"]] : []
        )
      : [];
  if (!blobGel(ST)) return L;
  const G = new Set(ST.chars.filter(o => !o.head && !o.futa && blobMain(BYKEY[o.key])).map(o => BYKEY[o.key].g));
  return L.concat(
    E.filter(x => blobMain(x) && G.has(x.g) && !ST.chars.some(o => o.key === x.key)).map(x => [
      x.key,
      "Exchange " + x.g + " for " + x.n + " (1 AP)"
    ])
  );
}
// "If they have Attacked with an Item, they can Drop it to immediately free themselves": it goes to the Character they Attacked
function stuckDrop(st) {
  const e = fxFlag(st, "stuck"),
    t = e && tabOf(e.flags.stuck),
    w = e && st.items.find(x => x.id === e.flags.item);
  if (!t || !w) return false;
  st.items.splice(st.items.indexOf(w), 1);
  w.eq = false;
  t.items.push(w);
  return stuckEnd(st, itemName(w) + " Dropped: now in " + tabName(t) + "'s Inventory");
}
const RANGED_ITEM = /\bRange: (Far|Distant)|Ammo|Ranged/;
const blobMain = e =>
  !!e &&
  e.b === "Body" &&
  e.s === "Main" &&
  !["Form", "Tentacle", "Non-Human", "Mind", "Personality"].includes(e.g) &&
  !(e.fl && e.fl.formFixed);
// Liquid: "Characters will begin with a Max of Three Uses per Battle. This Max will be raised by +1 Every Three Levels"; Enemies by Category
const blobMax = st =>
  st.id.type === "Enemy"
    ? { Lowly: 1, Monstrous: 2, Devil: 3, Fiend: 4, Lord: 5 }[(st.enemy || {}).cat] || 1
    : 3 + fl(Math.max(1, st.lvl.level | 0) / 3);
// "Automatically Escape anything Binding or Penetrating them", "Unequipping all Items"; returns why they can't turn Liquid, or ""
function blobLiquify(st, o) {
  if (st.cur.inBattle) {
    if ((st.cur.blobUses | 0) >= blobMax(st)) return "Liquid: no uses left this Battle (" + blobMax(st) + ")";
    st.cur.blobUses = (st.cur.blobUses | 0) + 1;
    st.cur.blobTurn = st.cur.turn;
  }
  o.blobWas = o.blobPrev;
  const F = Object.keys(st.bound || {}).filter(p => st.bound[p]),
    P = Object.keys(st.pen || {}).filter(h => (st.pen[h] | 0) > 0),
    I = (st.items || []).filter(x => x.eq && !x.dropped);
  F.forEach(p => freeLimb(st, p));
  P.forEach(h => {
    st.pen[h] = 0;
    if (st.penBy) delete st.penBy[h];
  });
  (st.peApplied || []).slice().forEach(r => {
    const by = tabOf(r.by) || st;
    if (r.src) by.items.push(Object.assign(r.src, { eq: false, dropped: true }));
    peEvent(st, r, "removed");
  });
  st.peApplied = [];
  I.forEach(x => (x.eq = false));
  stuckEnd(st, "Liquid");
  st.log.unshift({
    title: "Amorphous Blob: Liquid",
    body:
      [
        F.length ? F.join(", ") + " freed" : "",
        P.length ? P.join(", ") + " no longer Penetrated" : "",
        I.length ? I.length + " Item(s) Unequipped" : ""
      ]
        .filter(Boolean)
        .join(" · ") || "a formless Puddle",
    turn: st.cur.turn,
    t: Date.now()
  });
  return "";
}
function stuckEnd(st, why) {
  const e = fxFlag(st, "stuck");
  if (!e) return "";
  const t = tabOf(e.flags.stuck);
  [st, t].forEach(x => x && (x.temps = x.temps.filter(f => !(f.flags && f.flags.stuck))));
  return "Unstuck" + (why ? " (" + why + ")" : "");
}
// Magical Weakness: "Any Struggle or Resistance Rolls they make against Magic will be Halved (Rounded Down)"
function blobMagic(st, p, k, v) {
  if (!["STR", "RES"].includes(k) || !blobGel(st)) return v;
  const e = p.sr && E.find(x => x.n === p.sr && x.b !== "Item");
  return ["SPELL", "CUR"].includes(p.type) || (e && e.b === "Magic") ? fl(v / 2) : v;
}
// ======================= DIVINE RIGHT HAND (the Doc of 2026-12-24) =======================
// One of Seven Divine Authorities (its type), enforced upon Physical Contact: an Offensive Action they make with the Right Arm that
// lands (landed), a Physical Offensive Roll that hits their Right Arm (struck, unless o.noHit), or a Touch for 1 AP (the ability)
const DV_ARM = "Right Arm";
const dvRec = st => (st && st.chars && hasName(st, "Divine Right Hand") ? recOf(st, "Divine Right Hand") : null);
// the Authority they can use now: "" without the Characteristic, without a Right Arm, or with it at 0 HP
function dvAuth(st) {
  const o = dvRec(st);
  if (!o) return "";
  const c = computeFor(st);
  return c.parts.some(p => p.n === DV_ARM) && c.hpOf(DV_ARM) > 0 ? tierName(o) : "";
}
const dvTruthNear = () =>
  TABS.some(t =>
    (t.chars || []).some(o => o.on !== false && (o.tier | 0) === 2 && (BYKEY[o.key] || {}).n === "Divine Right Hand")
  );
// the Items their Right Hand touches: Held in the Right Arm, and their Gloves
const dvHeld = st =>
  (st.items || []).filter(
    o =>
      itemActive(o) &&
      !isInteg(o) &&
      ((isHeldItem(o) && slotParts(o.slot).includes(DV_ARM)) || (BYKEY[o.key].n === "Gloves" && !o.holdWear))
  );
// the Body Parts Grappled with their Right Hand: [{t, limb}]
const dvGrips = st => holdsOf(st).bind.filter(x => ((x.t.boundBy || {})[x.limb] || {}).with === DV_ARM);
// Protection: what keeps this Body Part (or Item) from all damage, or ""
function dvSafe(st, part) {
  if (!st) return "";
  if (fxList(st).some(e => e.flags && e.flags.dvPart === part)) return "Divine Right Hand: Protection";
  const by = tabOf(((st.boundBy || {})[part] || {}).by || "");
  return by && (st.bound || {})[part] && st.boundBy[part].with === DV_ARM && dvAuth(by) === "Protection"
    ? "Divine Right Hand: Protection"
    : "";
}
const dvItemSafe = (st, o) =>
  o && ((o.dvInv | 0) > (st.cur.turn | 0) || (dvAuth(st) === "Protection" && dvHeld(st).includes(o)))
    ? "Divine Right Hand: Protection"
    : "";
// Reach: Right Arm Unbound with No Items Equipped
const dvReachOn = st => dvAuth(st) === "Reach" && !(st.bound || {})[DV_ARM] && !dvHeld(st).length;
// a Near-Ranged Action of a's reaches b whatever the Position or Elevation (elevBlock)
const reachPast = (a, b) =>
  (a === ST && a.roll.part === DV_ARM && dvReachOn(a)) ||
  (a === ST && a.roll.part === "Roots" && netReach(a, b)) ||
  (a === ST && netHit(a, b)) ||
  seisReach(a, b); // Seismic Sense (reg/elemental-tech.js)
// an effect of a Magic Trait or Spell, or of a Supernatural Item
const dvFxOf = e => {
  const f = s =>
    E.find(
      x =>
        x.n ===
        String(s || "")
          .replace(/ \(.*$/, "")
          .split(":")[0]
          .trim()
    );
  return f(e.sus && e.sus.spell) || f(e.src) || f(e.name);
};
function dvTruth(st, T, part) {
  const out = [];
  fxList(T)
    .slice()
    .forEach(e => {
      if (!fxList(T).includes(e)) return;
      if (e.sus) {
        const c = TABS.find(t => ((t.cur || {}).sustain || []).some(s => s.link === e.sus.link));
        if (c) sustainCancel(c, e.sus.link, "Divine Right Hand: Truth");
        else removeEffect(T, e.id);
        return out.push(e.name + " Cancelled");
      }
      const x = dvFxOf(e);
      if (!x) return;
      const sup = x.b === "Item" && (x.s === "Supernatural" || /^Seal/.test(x.n)),
        dv = x.n === "Divine Right Hand";
      if (!(sup || dv || (x.b === "Magic" && (e.at == null || e.at === T.cur.turn)))) return;
      removeEffect(T, e.id);
      out.push(e.name + " removed");
    });
  // the Curses and Blessings where they touch: Removed if the character is willing, otherwise Disabled for the rest of the battle
  const will = T === st || isAlly(T, st),
    L = T.bc.filter(o => BYKEY[o.key] && !o.dis && dvLocs(part).includes(o.loc || "Stomach"));
  L.forEach(o => {
    if (will) T.bc = T.bc.filter(x => x !== o);
    else o.dis = o.dvDis = true;
    out.push(BYKEY[o.key].n + (will ? " removed" : " Disabled for the rest of the battle"));
  });
  return out.join(", ");
}
const dvLocs = part =>
  BC_LOCS.map(x => x[0]).filter(n =>
    /Head/.test(part)
      ? /^Head/.test(n)
      : /Arm/.test(part)
        ? /Arm$/.test(n)
        : /Leg/.test(part)
          ? /Leg$/.test(n)
          : part === "Main Body" && !/^Head|Arm$|Leg$/.test(n)
  );
// the Chaste Blessing Favor gives (the one picked on their row)
const dvBless = () => E.filter(e => e.b === "Blessing" && e.g === "Chaste Blessing");
function dvFavor(st, T, part, key) {
  const e = BYKEY[key || (dvRec(st) || {}).fav] || dvBless()[0],
    loc = curseLocs(T, part).filter(n => dvLocs(part).includes(n))[0];
  if (!e) return "";
  if (!loc) return "no Exposed place on the " + part + " for a Blessing";
  const old = T.bc.find(o => o.key === e.key);
  if (old) {
    if ((old.str | 0) >= 200) return e.n + " is already at least as strong";
    old.str = old.temp = 200;
    return e.n + ": Strength 200";
  }
  T.bc.push({
    id: uid(),
    key: e.key,
    str: 200,
    temp: 200,
    s: {},
    loc,
    tier: 0,
    c: {},
    k: {},
    v: e.v ? e.v[1] : 0,
    by: T === st ? "self" : TAB_ID(st),
    epFree: 1
  });
  return e.n + " imprinted (Strength 200, " + loc + ")" + corrBlessing(T, st);
}
// their Right Hand touches a Body Part of T's, or an Item on T
function dvTouch(st, T, at) {
  const a = dvAuth(st),
    o = at.item,
    part = at.part,
    nm = o ? itemName(o) : tabName(T) + "'s " + part;
  const say = x => (x ? "Divine Right Hand (" + a + "): " + x : "");
  if (a === "Justice") {
    if (o) {
      if (dvItemSafe(T, o)) return say(nm + " is Invulnerable");
      if (!itemProps(BYKEY[o.key], o).od || (o.od != null && o.od <= 0)) return "";
      o.od = 0;
      o.broken = 1;
      const x = itemEvent(T, o, "destroyed");
      if (o.eq && !o.pod) {
        o.eq = false;
        itemEvent(T, o, "unequip");
      }
      return say(nm + " reduced to Zero ID" + (x ? " · " + x : ""));
    }
    const n = computeFor(T).hpOf(part);
    if (!(n > 0)) return "";
    if (dvSafe(T, part)) return say(nm + " is Invulnerable");
    const im = regFirst("trueImmune", T, part, st, { type: "ATT", part, fromId: TAB_ID(st) });
    if (im) return say(im.replace(/^ · /, ""));
    T.hp[part] = 0;
    const h = T.cur.inBattle && isInf(T, part) ? "" : bcDefeatCheck(T);
    return say(n + " True Damage to " + nm + " (Zero HP)" + (h ? " · " + h : ""));
  }
  if (a === "Care") {
    if (o) {
      const mx = itemProps(BYKEY[o.key], o).od;
      if (!mx || (o.od ?? mx) >= mx) return "";
      o.od = mx;
      delete o.broken;
      return say(nm + " Fully Restored (" + mx + "/" + mx + " ID)");
    }
    const c = computeFor(T);
    if (c.hpOf(part) >= c.maxOf(part)) return "";
    return say(tabName(T) + ": " + healPart(T, part, c.maxOf(part)));
  }
  if (a === "Truth") {
    if (o) {
      const L = [];
      if ((o.curses || []).length) L.push(o.curses.length + " Curse(s) removed");
      o.curses = [];
      if ((BYKEY[o.key].s === "Supernatural" || /^Seal/.test(BYKEY[o.key].n)) && !o.dvOff) {
        o.dvOff = 1;
        L.push("its Supernatural Effects are Negated for the rest of the battle");
      }
      return say(L.length ? nm + ": " + L.join(", ") : "");
    }
    const x = dvTruth(st, T, part);
    return say(x ? tabName(T) + ": " + x : "");
  }
  if (a === "Favor") return o ? "" : say(tabName(T) + ": " + dvFavor(st, T, part, at.key));
  if (a === "Protection") {
    if (o) o.dvInv = (T.cur.turn | 0) + 1;
    else
      addEffect(T, {
        name: "Invulnerable (" + part + ")",
        src: "Divine Right Hand",
        unique: 1,
        flags: { dvPart: part, dvTurn: (T.cur.turn | 0) + 1 },
        note: "Invulnerable to All Damage until the start of their next Turn: " + part
      });
    return say(nm + " is Invulnerable to All Damage for 1 Turn");
  }
  return "";
}
// the Item in their Right Arm this roll is made with (Skilled): the Weapon, the Pacification Equipment, or the Item of the Special
function dvSkill(st) {
  if (dvAuth(st) !== "Skilled") return null;
  const R = st.roll,
    sr = String(R.type || "").startsWith("SR:") ? R.type.slice(3) : "";
  return (
    dvHeld(st).find(
      o =>
        isHeldItem(o) &&
        ((R.type === "ATT" && o.id === R.weapon) ||
          (["GRA", "LEW", "VIO"].includes(R.type) && String(R.peUse || "").replace(/^tape:/, "") === o.id) ||
          (sr && BYKEY[o.key].n === sr))
    ) || null
  );
}
REG("Divine Right Hand", {
  order: 32,
  tipNote:
    "A Touch costs 1 AP. A Physical Offensive Roll that lands on, or is made with, the bare Right Arm counts as Physical Contact",
  entryUI(st, o, list, i) {
    const b = list + "." + i + ".";
    return (
      '<div class="flex small" style="margin-top:4px">' +
      (tierName(o) === "Favor"
        ? "Blessing " +
          sel(
            b + "fav",
            dvBless().map(e => [e.key, e.n]),
            o.fav || (dvBless()[0] || {}).key,
            'style="width:auto"'
          )
        : "") +
      chk(b + "noHit", o.noHit, "Rolls that hit their Right Arm don't invoke it") +
      "</div>"
    );
  },
  sync(st, o) {
    if (dvAuth(st) === "Justice")
      dvHeld(st).forEach(x => {
        const t = dvTouch(st, st, { item: x });
        if (t) bcLog(st, "Divine Right Hand", t);
      });
  },
  // Truth: "The Effects of Almost Any Magic Trait or Spell", Dragon Breath, Energy Blast and Authorities stop at the Right Arm
  damaged(st, o, r, p, part) {
    if (!(r.d > 0) || part !== DV_ARM || dvAuth(st) !== "Truth" || p.sr === "Unseen Hand") return r;
    const n = p.sr || p.textSpell || "";
    if (p.type !== "SPELL" && !p.textSpell && !["Dragon Breath", "Energy Blast"].includes(n)) return r;
    r.txt += "Divine Right Hand (Truth): Negated · ";
    r.d = 0;
    return r;
  },
  send(st, o, P, T) {
    const a = dvAuth(st);
    if (a === "Truth" && P.using === DV_ARM && !(P.type === "ATT" && st.roll.weapon)) P.noBar = P.noCha = 1;
    if (dvSkill(st)) {
      P.undodge = 1;
      P.def = [];
      P.label += " (Skilled: automatic success)";
    }
  },
  preRoll(st) {
    if (dvSkill(st)) st.cur.unavoidNext = 1;
  },
  afterRoll(st) {
    const x = dvSkill(st);
    if (x) trueHit(st, DV_ARM, 5, "Divine Right Hand (Skilled): " + itemName(x));
  },
  rangeOK: st => st.roll.part === DV_ARM && dvReachOn(st),
  // an Offensive Action made with the bare Right Hand
  landed(st, o, T, p) {
    if (!T || p.using !== DV_ARM || p.type === "SPELL" || p.textSpell || p.pe || p.dvWpn) return "";
    if (p.item && !p.item.dropped) {
      const x = T.items.find(y => y.id === p.item.id);
      return x ? dvTouch(st, T, { item: x }) : "";
    }
    return dvTouch(st, T, { part: p.part || "Main Body" });
  },
  // "Any Successful Offensive Rolls against their Right Arm can count as Physical Contact": what touched it is affected
  struck(st, o, A, p) {
    if (!A || A === st || o.noHit || p.part !== DV_ARM || p.type === "SPELL" || p.textSpell) return "";
    const w = p.dvWpn && A.items.find(x => x.id === p.dvWpn);
    if (w) return wpnRanged(w) || rangeBetween(A, st) !== "Near" ? "" : dvTouch(st, A, { item: w });
    if (p.pe) return "";
    const c = computeFor(A);
    return dvTouch(st, A, { part: c.parts.some(x => x.n === p.using) ? p.using : "Main Body" });
  },
  turnStart(st, o, notes) {
    if (dvAuth(st) !== "Care") return;
    dvHeld(st)
      .map(x => dvTouch(st, st, { item: x }))
      .concat(dvGrips(st).map(x => dvTouch(st, x.t, { part: x.limb })))
      .filter(Boolean)
      .forEach(x => notes.push(x));
  },
  always: {
    send(st, P) {
      if (P.type === "ATT" && !P.textSpell && st.roll.weapon && TABS.some(t => dvRec(t))) P.dvWpn = st.roll.weapon;
    },
    damaged(st, r, p, part) {
      if (r.d > 0 && dvSafe(st, part)) {
        r.txt += dvSafe(st, part) + ": Invulnerable · ";
        r.d = 0;
      }
      return r;
    },
    trueImmune: (st, part) => (dvSafe(st, part) ? " · " + dvSafe(st, part) + ": Invulnerable" : ""),
    turnStart(st) {
      fxList(st)
        .filter(e => e.flags && e.flags.dvTurn && e.flags.dvTurn <= st.cur.turn)
        .forEach(e => removeEffect(st, e.id));
    },
    battleEnd(st) {
      st.bc.forEach(o => {
        if (o.dvDis) o.dis = false;
        delete o.dvDis;
      });
      (st.items || []).forEach(o => {
        delete o.dvOff;
        delete o.dvInv;
      });
      fxList(st)
        .filter(e => e.flags && e.flags.dvPart)
        .forEach(e => removeEffect(st, e.id));
    }
  },
  ability: {
    name: "Divine Right Hand: Touch",
    cost: { AP: 1 },
    shown: () => !["Skilled", "Reach"].includes(tierName(dvRec(ST) || { key: "" })),
    ok: () =>
      !dvAuth(ST) ? "Disabled: it needs a Right Arm above Zero HP" : ST.bound[DV_ARM] ? "The Right Arm is Bound" : "",
    ui: () => {
      const a = dvAuth(ST);
      const L = [ST].concat(nearAllies()).flatMap(t =>
        computeFor(t)
          .parts.filter(p => t !== ST || p.n !== DV_ARM)
          .map(p => ["P:" + TAB_ID(t) + ":" + p.n, (t === ST ? "Their own " : tabName(t) + "'s ") + p.n])
      );
      const I =
        a === "Favor"
          ? []
          : ST.items.filter(o => BYKEY[o.key] && !o.dropped && !o.stored).map(o => ["I:" + o.id, itemName(o)]);
      return (
        sel("", L.concat(I), "", 'class="abil-in" data-in="to" style="width:auto" aria-label="Touch"') +
        (a === "Favor"
          ? sel(
              "",
              dvBless().map(e => [e.key, e.n]),
              (dvRec(ST) || {}).fav || "",
              'class="abil-in" data-in="k" style="width:auto" aria-label="Blessing"'
            )
          : "")
      );
    },
    use: i => {
      const [k, a, ...r] = String(i.to || "").split(":");
      const T = k === "P" ? tabOf(a) : ST;
      const x = k === "I" ? ST.items.find(o => o.id === a) : null;
      if (!T || (k === "I" && !x)) return false;
      return dvTouch(ST, T, x ? { item: x } : { part: r.join(":"), key: i.k }) || "nothing there to change";
    }
  }
});
