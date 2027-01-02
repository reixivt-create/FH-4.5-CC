// Higher Dimensional Body (0–49 PP): Evasion can't be Disabled or Reduced by Opponents in Battle (engine.js computeDice) and can
// Challenge anything Targeting them (encounter.js defenseChain); against something with no Roll, Evasion needs 50 or more
function hdbOn(st) {
  return !!st && !!st.cur && st.cur.pp <= 49 && !!regRule(st, "higherDim");
}
// Piece of Divine (0–299 PP): a Feathery item on their Soul, OD = Max SP; it can't be Taken (take.js), Unequipped (actions.js) or
// Permanently Destroyed (clothaccess.js), and Physical damage doesn't touch it. At 300+ PP it disappears; it returns as it was
function podSync(st) {
  const L = st.items || [];
  let o = L.find(x => x.pod);
  if (!bOn(st, "Ascension") || st.cur.pp >= 300) {
    if (!o || o.podAway) return "";
    o.podAway = 1;
    o.eq = false;
    o.on = false;
    return "Piece of Divine disappears";
  }
  if (!o) {
    giveItem(st, "Something of Note", "Piece of Divine", { pod: 1, tier: 0 });
    o = L.find(x => x.pod);
    o.podOD = computeFor(st).stats.SP | 0;
    return "Piece of Divine manifests (OD " + o.podOD + ")";
  }
  o.podOD = computeFor(st).stats.SP | 0;
  if (!o.podAway) return "";
  delete o.podAway;
  o.eq = true;
  o.on = true;
  return "Piece of Divine returns";
}
REG("Ascension", {
  order: 10,
  orders: { turnStart: 10.01, blessingDrop: 10, itemTargetHit: 10, defendResult: 10 },
  rules: { higherDim: 1 },
  blessing: {
    on(st) {
      const t = podSync(st);
      if (t) log("Ascension", t);
    }
  },
  // Piece of Divine: Immune to All Physical Damage
  itemTargetHit(st, o, p) {
    const it = p && p.item && (st.items || []).find(x => x.id === p.item.id);
    if (it && it.pod && p.type !== "SPELL" && p.type !== "CUR")
      return "Piece of Divine is Immune to All Physical Damage";
  },
  // Higher Dimensional Body: Evasion against an Action with no Roll needs 50 or more
  defendResult(st, o, win, p, k, c) {
    if (k === "EVA" && p && p.total == null && hdbOn(st) && c) return (c.total | 0) >= 50;
    return win;
  },
  // Downward (1000+ PP): a Curse Roll that hits a Blessing takes 20 Strength
  blessingDrop(st, o, v) {
    return st.cur.pp >= 1000 ? 20 : v;
  },
  // Overflowing Soul (0–99 PP): Mana over the cap burns every body part
  turnStart(st, o, notes) {
    {
      const t = podSync(st);
      if (t) notes.push("Ascension: " + t);
    }
    if (st.cur.pp > 99) return;
    const sC = computeFor(st);
    const over = fl((st.cur.mm + sC.stats.MR - sC.stats.MM) / 10);
    if (over > 0) {
      sC.parts.forEach(p => (st.hp[p.n] = Math.max(0, sC.hpOf(p.n) - over)));
      notes.push("Ascension (Overflowing Soul): " + over + " True Damage to every body part");
    }
  }
});
REG("Ataraxia", {
  order: 10,
  orders: { turnStart: 10.02 },
  turnStart(st, o, notes) {
    // "Any Negative Corruption used": a positive one isn't recovered
    if (!nearOf(st).length && st.cur.corrSpent > 0 && computeFor(st).corr < 0) {
      st.cur.corrSpent = Math.max(0, st.cur.corrSpent - 2);
      notes.push("Ataraxia: −2 Corruption recovered");
    }
  }
});
// ---- Bless an Ally (Blessing Manifestation): 1 AP, a Near Ally, at any time, by a Heroine, Distinguished or Villain; once until a Long
// Rest. Their EP needed for Level Ups rises by the Strength given (half with Reverence on either of them); one already there grows.
// Generous Split: two at once, the Strength split between them
function blessWhy(st) {
  if (st.id.type === "Enemy") return "Enemies can't Bless";
  if (st.cur.blessed) return "Already Blessed someone: not again until a Long Rest";
  return "";
}
function blessUI(st) {
  if (st.id.type === "Enemy" || !TABS.some(t => t !== st && isAlly(t, st))) return "";
  const why = blessWhy(st),
    L = nearOf(st).filter(t => isAlly(t, st)),
    B = E.filter(e => e.b === "Blessing" && e.g === "Chaste Blessing").map(e => [e.key, e.n]),
    f = (k, opts, v, lab) => sel("", opts, v, `data-bless="${k}" aria-label="${lab}" style="width:auto"`);
  return `<div class="bxsect bpbless"><div class="bpbch"><b>Bless an Ally</b> <span class="tiny muted">1 AP · raises the EP the giver's Level Ups need</span></div>${
    why || !L.length
      ? `<div class="small muted">${esc(why || "No Ally is Near")}.</div>`
      : `<div class="flex small" style="gap:4px;flex-wrap:wrap;margin-top:4px">${f(
          "t",
          L.map(t => [TAB_ID(t), tabName(t)]),
          "",
          "Ally"
        )}${f("k", B, "", "Blessing")}${hasName(st, "Generous Split") ? f("k2", [["", "— no second Blessing —"]].concat(B), "", "Second Blessing") : ""}${f("s", BLESS_TIERS, "20", "Strength")}${f(
          "l",
          BC_LOCS.map(x => x[0]),
          "Stomach",
          "Where"
        )}<button class="sm primary" data-a="blessAlly">Bless</button></div>`
  }</div>`;
}
// give t the Blessing e at this Strength (or add it to the one they have), at loc; the text, or "" with why in BLESS_NO
let BLESS_NO = "";
function blessPut(st, t, e, str, loc) {
  const cap = Math.max(blessCap(st), blessCap(t)),
    has = t.bc.find(o => o.key === e.key && !o.radiance);
  BLESS_NO = "";
  if (e.counter && t.bc.some(o => BYKEY[o.key] && BYKEY[o.key].n === e.counter))
    BLESS_NO = tabName(t) + " is marked with its Curse Counterpart (" + e.counter + ")";
  else if (has && (has.str | 0) >= cap) BLESS_NO = e.n + " is already at " + cap;
  else if (!has && t.bc.some(o => o.loc === loc && BYKEY[o.key] && BYKEY[o.key].b === "Curse"))
    BLESS_NO = "A Chaste Blessing cannot be placed on a Body Part that has a Lewd Curse (" + loc + ")";
  if (BLESS_NO) return "";
  if (has) {
    const n = Math.min(cap, (has.str | 0) + str) - (has.str | 0);
    has.str += n;
    has.temp = Math.min(has.str, bStr(has) + n);
    return e.n + " Strength " + has.str;
  }
  t.bc = t.bc.filter(o => !(o.key === e.key && o.radiance));
  t.bc.push({
    id: uid(),
    key: e.key,
    str,
    temp: str,
    loc,
    s: {},
    tier: 0,
    c: {},
    k: {},
    v: e.v ? e.v[1] : 0,
    by: TAB_ID(st)
  });
  return e.n + " (Strength " + str + ", " + loc + ")";
}
ENC_ACT.blessAlly = function (el) {
  const box = el.closest(".bpbless"),
    val = k => (box.querySelector('[data-bless="' + k + '"]') || {}).value || "",
    t = tabOf(val("t")),
    L = [val("k"), val("k2")].filter((k, i, a) => k && a.indexOf(k) === i).map(k => BYKEY[k]),
    str = +val("s") || 20;
  if (!t || !L.length || blessWhy(ST)) return;
  if (inBattle() && auto("abilityCost") && ST.cur.ap < 1) return note("Blessing needs 1 AP.");
  const each = L.length > 1 && !regBoost(ST, "generousFull") ? fl(str / 2) : str,
    out = [],
    no = [];
  L.forEach(e => {
    const r = blessPut(ST, t, e, each, val("l"));
    (r ? out : no).push(r || BLESS_NO);
  });
  if (!out.length) return note(no.join(". ") + ".");
  if (inBattle() && auto("abilityCost")) ST.cur.ap--;
  const ep = regRule(ST, "blessEPHalf") || regRule(t, "blessEPHalf") ? fl(str / 2) : str;
  ST.lvl.surcharge = (ST.lvl.surcharge | 0) + ep;
  ST.cur.surSeen = ST.lvl.surcharge;
  ST.cur.blessed = 1;
  log(
    "Bless",
    tabName(t) +
      ": " +
      out.join(", ") +
      " · Level Ups need +" +
      ep +
      " EP" +
      (no.length ? " · " + no.join(". ") : "") +
      corrBlessing(t, ST)
  );
  t.log.unshift({ title: "Blessed by " + tabName(ST), body: out.join(", "), turn: t.cur.turn, t: Date.now() });
  commit();
};
// ======================= REGISTRY: Blessings =======================
// One REG("Name", { … }) per entry, in alphabetical order. Slots and their arguments: see reg/core.js.
REG("Bountiful", {
  blessing: {
    on(st) {
      giveItem(
        st,
        "Something of Note",
        "Miracle Egg",
        Object.assign({ eq: false }, hasName(st, "Panacea") ? { panacea: 1 } : {})
      );
      log("Bountiful", "A Miracle Egg is created");
    }
  },
  rowUI(st) {
    if (st.items.some(x => x.label === "Miracle Egg"))
      return `<button class="sm" data-a="bcEgg" style="margin-top:4px">Eat a Miracle Egg</button>`;
  },
  actions: {
    bcEgg() {
      const j = ST.items.findIndex(x => x.label === "Miracle Egg");
      if (j < 0) return;
      const egg = ST.items.splice(j, 1)[0];
      const n = ST.status.length;
      ST.status = ST.status.filter(s => ["Pregnant", "Lactating"].includes(s.name));
      ST.temps = ST.temps.filter(t => !NEG_TEMP(t) && !(t.flags && t.flags.toxin)); // Temporary Roll Penalties and Toxicology
      let x = "";
      // "Effects of Tool Conversion": the one an Opponent put them through
      if (ST.cur.conv && !ST.cur.conv.self) {
        delete ST.cur.conv;
        tcSync(ST);
        x += " · Tool Conversion undone";
      }
      const ill = fxList(ST).filter(t => /Strange Illness/.test(t.name));
      ill.forEach(t => removeEffect(ST, t.id));
      if (ill.length) x += " · Strange Illness cured";
      if (egg.panacea || hasName(ST, "Panacea")) {
        C.parts.forEach(p => (ST.hp[p.n] = C.maxOf(p.n)));
        ST.cur.mm = C.stats.MM;
        x += " · Panacea: HP and Mana fully restored";
      }
      log(
        "Miracle Egg",
        n -
          ST.status.length +
          " Status Effects and temporary penalties removed" +
          x +
          (boosted(ST, "Panacea") ? " · may also remove one Curse (if willing)" : "")
      );
      commit();
    }
  },
  manual: ["Consensual sex with an ally", 0, 0]
});
REG("Camaraderie", {
  order: 10,
  // Partners who are Near can't be forced apart (voluntary moves still work)
  always: {
    moveBlock(st, gid) {
      const g = groupOf(st);
      if (!g || g.id === gid) return;
      const pairs = [];
      TABS.forEach(t => {
        const o = bOn(t, "Camaraderie");
        if (o && bcS(o).partner) pairs.push([t, tabOf(bcS(o).partner)]);
      });
      const hit = pairs.find(([a, b]) => b && (a === st || b === st) && groupOf(a) === groupOf(b));
      if (hit) return "Camaraderie: " + tabName(hit[0]) + " and " + tabName(hit[1]) + " can't be separated";
    }
  },
  rowUI(st, o, i) {
    return `<div class="tiny" style="margin-top:4px">Partner ${sel(`bc.${i}.s.partner`, [["", "—"]].concat(allies().map(t => [TAB_ID(t), tabName(t)])), (o.s || {}).partner || "")}</div>`;
  }
});
REG("Conduct", {
  order: 10,
  orders: { "always.rest": 10.03 },
  blessing: {
    on(st, o) {
      bcS(o).broke = 1;
      o.dis = true;
      const dC = corrGain(st, 10);
      log("Conduct", "Oath broken: +" + dC + " CM, Conduct disabled until a Long Rest");
    }
  },
  // while the Oath holds: +20% of the EP they receive
  epGain(st, o, n) {
    if (!bcS(o).broke) return n + fl(n * 0.2);
  },
  manualUI(st, o, i) {
    return `<input class="s" data-bind="bc.${i}.s.oath" value="${esc((o.s || {}).oath || "")}" placeholder="Righteous Oath" style="width:160px">`;
  },
  rowStatus(st, o) {
    if ((o.s || {}).broke) return "Oath broken: disabled until a Long Rest";
  },
  // a Long Rest turns a broken Conduct back on (its row is disabled until then)
  always: {
    rest(st, kind) {
      if (kind !== "long") return;
      const cd = st.bc.find(o => BYKEY[o.key] && BYKEY[o.key].n === "Conduct" && bcS(o).broke);
      if (cd) {
        cd.dis = false;
        delete bcS(cd).broke;
        return "Conduct enabled again";
      }
    }
  },
  manual: ["Oath broken", 0, 0]
});
// "Chance of … Impregnation is Nullified … as long as the Blessing Strength is Greater than Zero before the Loss": the failed
// Resistance Roll's Result is the Strength lost, 100 when they could make no Roll
function continenceStop(t, tot) {
  const o = bOn(t, "Continence");
  if (!o || bStr(o) < 1) return "";
  const lost =
    tot == null
      ? 100
      : Math.max(
          0,
          +String(tot)
            .split(" / ")
            .sort((a, b) => a - b)[0] || 0
        );
  o.temp = Math.max(0, bStr(o) - lost);
  return "Continence: Impregnation nullified (−" + lost + " Strength)";
}
REG("Continence", {
  order: 10,
  orders: { semen: 10.01 },
  // Semen into an orifice (on the outside only with Unsullied Body, which nullifies its contact): −5 Strength
  semen(st, o, hole) {
    const out = hole === "Outside";
    if (out && !hasName(st, "Unsullied Body")) return;
    const lost = 5;
    o.temp = Math.max(0, bStr(o) - lost);
    return out
      ? "Unsullied Body: Semen contact nullified (Continence −" + lost + " Strength)"
      : "Continence: Mana loss nullified (−" + lost + " Strength)";
  },
  // their own Forced Ejaculation: no Mana lost, for a fifth of it in Strength
  ejacMana(st, o, mana) {
    const drop = fl(mana / 5);
    o.temp = Math.max(0, bStr(o) - drop);
    bcLog(st, "Continence", "Ejaculation Mana loss " + mana + " nullified (−" + drop + " Strength)");
    return 0;
  }
});
// Faith: nullify one action per opponent per turn (at 20% Main Body HP, or 1000+ PP for a Heroine)
const faithActive = () => {
  if (!bOn(ST, "Faith")) return false;
  const m = C.maxOf("Main Body");
  return (m && C.hpOf("Main Body") <= fl(m * 0.2)) || (ST.cur.pp >= 1000 && ST.id.type === "Heroine");
};
// the Corruption they still have to spend this battle
const corrLeft = st => Math.abs(computeFor(st).corr | 0) - (st.cur.corrSpent | 0);
REG("Deliberation", {
  order: 20,
  orders: { animaPay: 20 },
  // Anima costs Corruption instead (a Spell's Mana ÷ 10)
  animaPay(st, o, mc) {
    if (corrLeft(st) < fl(mc / 10)) return;
    st.cur.corrSpent = (st.cur.corrSpent | 0) + fl(mc / 10);
    log("Deliberation", "Anima paid with " + fl(mc / 10) + " Corruption");
    return true;
  },
  // Anima costs Corruption instead of Max HP
  animaHit(st, o, d) {
    const c = fl(d / 10);
    if (corrLeft(st) < c) return;
    st.cur.corrSpent = (st.cur.corrSpent | 0) + c;
    return "Deliberation: " + c + " Corruption spent instead of Max HP · ";
  }
});
REG("Faith", {
  reaction: {
    has: faithActive,
    when: p => !(ST.cur.faith || {})[p.fromId + "@" + ST.cur.turn],
    label: "Faith (nullify, 0 AP)",
    run: p => {
      (ST.cur.faith = ST.cur.faith || {})[p.fromId + "@" + ST.cur.turn] = 1;
      return { negate: 1, txt: "Faith: nullified" };
    }
  }
});
REG("Galvanize", {
  order: 10,
  // as Allies come and go (every commit); an Ally's own BPD, without what Galvanize gives them, so two of them don't feed each other
  sync(st, o) {
    const v = nearOf(st)
      .filter(t => isAlly(t, st))
      .reduce((a, t) => {
        const c = computeFor(t);
        return (
          a +
          (c.stats.BPD | 0) -
          c.contrib.filter(x => x.k === "BPD" && /^Galvanize/.test(x.src)).reduce((b, x) => b + (+x.v | 0), 0)
        );
      }, 0);
    if (o.v !== v) o.v = v;
    if (!!(o.c || {})["Near Allies"] !== v > 0) (o.c = o.c || {})["Near Allies"] = v > 0;
  }
});
// Figuration (300 PP or lower): no Pussy or Cock (Genitals "None": nothing to Target, no Pussy / Cock Sensitivity), every Pussy,
// Clit, Womb, Cock and Balls Characteristic switched off (figOff) and none can be added (their lock reads the Genitals); back
// as they were once it ends
const FIG_GROUPS = ["Pussy", "Clit", "Womb", "Cock", "Balls"];
const figOn = st => !!bOn(st, "Figuration") && (st.cur.pp | 0) <= 300;
REG("Figuration", {
  order: 10,
  always: {
    sync(st) {
      const o = (st.bc || []).find(x => BYKEY[x.key] && BYKEY[x.key].n === "Figuration");
      const S = o ? bcS(o) : {};
      if (!o && !st.chars.some(x => x.figOff)) return;
      if (figOn(st)) {
        st.chars.forEach(x => {
          const e = BYKEY[x.key];
          if (e && e.b === "Body" && FIG_GROUPS.includes(e.g) && x.on !== false) {
            x.on = false;
            x.figOff = 1;
          }
        });
        if (st.id.genitals !== "None") {
          S.gen = st.id.genitals;
          st.id.genitals = "None";
        }
      } else {
        if (S.gen) st.id.genitals = S.gen;
        delete S.gen;
        st.chars.forEach(x => {
          if (x.figOff) {
            x.on = true;
            delete x.figOff;
          }
        });
      }
    }
  }
});
const glitterOn = (st, t) =>
  addEffect(t, {
    name: "Glitter Glue",
    src: tabName(st),
    unique: 1,
    turns: 3,
    flags: { gleamed: 1 },
    note: "Can't hide (Gleam)"
  });
REG("Gleam", {
  order: 10,
  orders: { turnStart: 10.06 },
  // whoever comes Near is revealed at once
  sync(st) {
    if (st.cur.glitterOff || st.cur.gleaming) return;
    st.cur.gleaming = 1;
    nearOf(st)
      .concat([st])
      .forEach(t => {
        unhide(t);
        if (hasName(st, "Glitter Glue") && !fxFlag(t, "gleamed")) glitterOn(st, t);
      });
    delete st.cur.gleaming;
  },
  // no one Near can hide (Glitter Glue: for 3 turns)
  turnStart(st) {
    if (st.cur.glitterOff) return;
    nearOf(st)
      .concat([st])
      .forEach(t => {
        unhide(t);
        if (hasName(st, "Glitter Glue")) glitterOn(st, t);
      });
  }
});
REG("Lajja", {
  order: 10,
  orders: { sensMid: 10.02, lactManaFree: 10 },
  // no Mana lost from Lactation (Milker Tentacle)
  lactManaFree() {
    return true;
  },
  // Breast / Nipple Sensitivity while Lactating: no penalties (bcPenalty) and no Lactation Mana loss
  sensMid(st, o, total, zone) {
    if ((zone === "B" || zone === "N") && st.status.some(s => s.name === "Lactating")) st.cur.lajja = 1;
  }
});
REG("Lofty", {
  order: 10,
  orders: { defended: 10.01, resPre: 10, resDone: 10, "always.targeted": 10.04, "always.battleStart": 10.01 },
  // any Resistance Roll they are forced to make (resCheck; 50 when the action states no number): resisted once, Immune to
  // that Trait / Status Effect for the rest of the battle (user ruling 2026-11-24)
  resPre(st, o, need, label) {
    if (label && (st.cur.lofty || []).includes(label)) return "Lofty: Immune to " + label + " this battle";
  },
  resDone(st, o, need, label, ok) {
    if (ok && label && st.cur.inBattle && !(st.cur.lofty || []).includes(label))
      (st.cur.lofty = st.cur.lofty || []).push(label);
  },
  // a special roll or Spell they resisted can't target them again this battle
  defended(st, o, p, k) {
    if (k !== "RES") return;
    const nm = p.sr || p.textSpell;
    if (nm) {
      (st.cur.lofty = st.cur.lofty || []).push(nm);
      return " · Lofty: immune to " + nm + " this battle";
    }
  },
  always: {
    targeted(st, P) {
      const lf = st.cur.lofty || [];
      const nm = P.sr || P.textSpell;
      if (nm && lf.includes(nm)) P.immuneLofty = 1;
    },
    battleStart(st) {
      st.cur.lofty = [];
    }
  }
});
REG("Loom", {
  order: 10,
  orders: { rest: 10.01, "always.turnStart": 50.04 },
  // Weaved Fate (Holy): +SP equal to half its Strength
  always: {
    turnStart(st) {
      const lo = bOn(st, "Loom");
      st.temps = st.temps.filter(e => e.name !== "Weaved Fate (Holy)");
      if (lo && boosted(st, "Weaved Fate"))
        addEffect(st, { name: "Weaved Fate (Holy)", src: "Holy", mods: { SP: Math.ceil(bEff(st, lo) / 2) } });
    }
  },
  rest(st) {
    st.clothes.forEach(c => {
      for (const p in c.parts) c.parts[p].cd = effMax(c, p);
    });
    return "Loom: CD fully restored";
  }
});
REG("Love", {
  order: 10,
  battleEnd(st, o) {
    delete bcS(o).used;
  }, // once per completed battle
  blessing: {
    on(st, o) {
      if (bcS(o).used) {
        note("Love can activate once per battle.");
        return false;
      }
      bcS(o).used = 1;
      st.cur.corrAdj = (st.cur.corrAdj | 0) - 10;
      log("Love", "CM −10");
    }
  },
  manual: ["Consensual sex with an ally", 0, 0]
});
REG("Memorandum", {
  order: 10,
  orders: { rest: 10.06 },
  rest(st, o, kind) {
    if (kind === "long") return "Memorandum: the GM shares a hint about what's to come";
  }
});
REG("Memorize", {
  order: 10,
  orders: { ppChange: 10.01 },
  // losing PP: Traits opponents disabled (Mindmelt) come back
  ppChange(st, o, was, p) {
    if (p >= was) return;
    const L = st.traits.filter(x => x.mindmelt);
    L.forEach(x => {
      x.on = true;
      delete x.mindmelt;
    });
    if (L.length) bcLog(st, "Memorize", L.length + " Trait(s) disabled by opponents re-enabled");
  }
});
REG("Poise", {
  order: 10,
  sensSkip(st) {
    if (st.cur.sp < 1) return;
    st.cur.sp = Math.max(0, st.cur.sp - 4);
    return "Sensitivity Roll nullified for 4 SP (SP " + st.cur.sp + ")";
  }
});
REG("Reverence", {
  rules: { blessEPHalf: 1 }, // the EP increase for blessing themselves is halved (Strength 20 → 10 … 100 → 50)
  rowUI() {
    return `<div class="tiny muted" style="margin-top:3px">EP surcharge to Bless them or for them to Bless: Strength 20 → 10, 40 → 20, 60 → 30, 80 → 40, 100 → 50</div>`;
  }
});
// Rite doubling their maximums now (maxFollow, beta-build.js)
const riteOn = st => !!fxNamed(st, "Rite");
REG("Rite", {
  order: 10,
  // when it ends, HP and Mana above the normal maximum are lost
  turnStart(st, o, notes) {
    if (!st.cur.riteOn || fxNamed(st, "Rite")) return;
    delete st.cur.riteOn;
    const c = st === ST ? (C = compute(st)) : computeFor(st); // fresh: the doubled maximums are gone
    let lost = 0;
    c.parts.forEach(p => {
      const mx = c.maxOf(p.n),
        h = c.hpOf(p.n);
      if (h > mx) {
        lost += h - mx;
        st.hp[p.n] = mx;
      }
    });
    const mm = Math.max(0, st.cur.mm - c.stats.MM);
    st.cur.mm -= mm;
    notes.push("Rite ended: excess lost (" + lost + " HP, " + mm + " Mana)");
  },
  blessing: {
    on(st) {
      st.cur.riteOn = 1;
      addEffect(st, {
        name: "Rite",
        src: "Rite",
        unique: 1,
        turns: 10,
        mods: { "HP*": 2, "MM*": 2 },
        flags: { hpX2: 1 }, // the HP stat and every body part's Max HP doubled (as Baleful Transformation)
        note: "Max HP and MM doubled for 10 turns (no HP / Mana recovered from this Rest)"
      });
      log("Rite", "Max HP and MM doubled for 10 turns");
    }
  },
  manual: ["Perform Rite (instead of resting)", 0, 0]
});
REG("Self-Sufficiency", {
  order: 10,
  sync(st, o) {
    const d = groupDyn(st);
    const on = !nearOf(st).some(t => isAlly(t, st)) && d.dyn === "Surrounded",
      n = on ? d.opps : 0,
      k = entryConds(BYKEY[o.key], o, false)[0][0];
    if (o.v !== n) o.v = n;
    if (!!(o.c || {})[k] !== on) (o.c = o.c || {})[k] = on;
  },
  // active: Offensive / Evasion / Escape / Struggle / Resistance dice +5 per surrounding opponent (up to d200), results past 100
  dice(st, o, D) {
    const n = o.v | 0;
    if (!n || !(o.c || {})[entryConds(BYKEY[o.key], o, false)[0][0]]) return;
    ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"].forEach(k => {
      if (D[k]) D[k] = Math.min(200, D[k] + 5 * n);
    });
    D.cap = Math.max(D.cap || 100, 200);
    D.why.selfSuff = "Self-Sufficiency: +" + 5 * n + " dice";
  }
});
// Pacification Equipment used by them on a Demonic character or a summoned Demon: Hold Strength + Blessing Strength (peStr)
function solomonStr(r) {
  const A = r.by && tabOf(r.by),
    o = A && bOn(A, "Solomon"),
    t = o && TABS.find(x => (x.peApplied || []).includes(r));
  return t && t !== A && (hasName(t, "Demonic") || entityOf(t)) ? bEff(A, o) : 0;
}
REG("Solomon", {
  order: 10,
  orders: { send: 10.01 },
  // Grapples on a Demonic character or a summoned Demon
  send(st, o, P, t) {
    if (P.type === "GRA" && t && (hasName(t, "Demonic") || entityOf(t))) {
      P.bstr += bEff(st, o);
      P.label += " (+" + bEff(st, o) + " Solomon)";
    }
  }
});
// Soteriology: +1 EP for helping an ally (helpful Spells here; other records call soter too)
let SOTER_ACT = null; // the act being watched (soterWatch): {n: EP already given by it}
// what an act of salvation changes on every ally of A
const soterSnap = A =>
  TABS.filter(t => t !== A && isAlly(t, A)).map(t => ({
    t,
    hp: Object.assign({}, t.hp),
    mm: t.cur.mm | 0,
    sp: t.cur.sp | 0,
    st: (t.status || []).map(s => s.name),
    held: Object.keys(t.bound || {}).filter(l => t.bound[l] && soterFoe(t, (t.boundBy || {})[l])),
    pen: Object.keys(t.pen || {}).filter(h => (t.pen[h] | 0) >= 1 && soterFoe(t, (t.penBy || {})[h])),
    down: defeatedNow(t)
  }));
const tribHp = t => {
  const c = computeFor(t);
  return c.parts.reduce((a, p) => a + c.hpOf(p.n), 0);
};
const soterFoe = (t, b) => {
  const x = b && b.by && tabOf(b.by);
  return !!x && x !== t && !isAlly(x, t);
};
const soterHelp = b => {
  const t = b.t,
    c = Object.keys(b.hp).some(p => b.hp[p] != null && (t.hp[p] == null ? computeFor(t).hpOf(p) : t.hp[p]) > b.hp[p]);
  return b.down && !defeatedNow(t)
    ? "no longer Defeated"
    : b.held.some(l => !(t.bound || {})[l])
      ? "let go of"
      : b.pen.some(h => !(t.pen[h] | 0))
        ? "Penetration interrupted"
        : c
          ? "HP restored"
          : (t.cur.mm | 0) > b.mm
            ? "Mana restored"
            : (t.cur.sp | 0) > b.sp
              ? "SP restored"
              : b.st.some(n => !(t.status || []).some(s => s.name === n))
                ? "Status Effect removed"
                : "";
};
// run fn (one act of A's: a landed roll, an ability, an Item, a Spell) and give A +1 EP when it saved an Ally in any of the ways
// Soteriology lists; one act of salvation is +1 EP, whatever the number of Allies or ways
function soterWatch(A, fn) {
  if (SOTER_ACT || !A || !TABS.includes(A)) return fn();
  // Tribute: an Ally whose HP, Mana or SP this act restores (helpful Spells and gifts tell it themselves: tribute)
  const tr = TABS.filter(t => t !== A && isAlly(t, A) && bOn(t, "Tribute")).map(t => [
    t,
    tribHp(t),
    t.cur.mm | 0,
    t.cur.sp | 0,
    bOn(t, "Tribute").v | 0
  ]);
  if (tr.length) {
    const fn0 = fn;
    fn = () => {
      const r = fn0();
      let n = 0;
      tr.forEach(([t, h, m, s, v]) => {
        const o = TABS.includes(t) && bOn(t, "Tribute");
        if (!o || (o.v | 0) !== v || !(tribHp(t) > h || (t.cur.mm | 0) > m || (t.cur.sp | 0) > s)) return;
        bcLog(t, "Tribute", tabName(A) + " helped" + tribute(t, A));
        n = 1;
      });
      if (n) commit();
      return r;
    };
  }
  if (!bOn(A, "Soteriology")) return fn();
  const L = soterSnap(A);
  SOTER_ACT = { n: 0 };
  let r;
  try {
    r = fn();
  } finally {
    const n = SOTER_ACT.n;
    SOTER_ACT = null;
    const b = n ? null : L.find(x => TABS.includes(x.t) && soterHelp(x));
    if (b) {
      soter(A, tabName(b.t) + ": " + soterHelp(b));
      commit();
    }
  }
  return r;
}
function soter(st, why) {
  const o = bOn(st, "Soteriology");
  if (!o) return "";
  if (SOTER_ACT) {
    if (SOTER_ACT.n) return "";
    SOTER_ACT.n++;
  }
  st.lvl.ep = (st.lvl.ep | 0) + 1;
  bcLog(st, "Soteriology", why + ": +1 EP");
  return " · Soteriology +1 EP";
}
REG("Soteriology", {
  order: 10,
  onSpellCast: Object.fromEntries(
    HELP_SPELLS.map(n => [n, (st, o, t, r) => (t !== st && isAlly(t, st) ? r + soter(st, n + " on " + tabName(t)) : r)])
  )
});
REG("Steadfast", {
  order: 10,
  orders: { defeat: 10.3, turnStart: 10.09, "always.defeatGuard": 10, "always.defeatAt": 1 },
  // while it holds, no defeat check, and they aren't Defeated
  always: {
    defeatAt: st => (fxNamed(st, "Steadfast") ? "no" : undefined),
    defeatGuard(st) {
      return !!fxNamed(st, "Steadfast");
    }
  },
  // Defeat: d(Strength) against 10 (+10 each time) nullifies it for 1 turn
  defeat(st, o) {
    const S = bcS(o);
    if (!defeatedNow(st) || S.out) return; // a Heroine at 0 HP isn't Defeated until 1000 PP or an Ejaculation
    const need = S.need || 10;
    const r = rnd(Math.max(1, bEff(st, o)));
    S.need = need + 10;
    if (r >= need) {
      addEffect(st, { name: "Steadfast", src: "Steadfast", unique: 1, turns: 1, note: "Defeat nullified this turn" });
      return " · Steadfast: d" + bEff(st, o) + " = " + r + " vs " + need + ": Defeat nullified for 1 turn";
    }
    S.out = 1;
    return " · Steadfast: d" + bEff(st, o) + " = " + r + " vs " + need + ": Defeated";
  },
  // Defeated some other way than a hit (1000 PP, an Ejaculation, True Damage)
  sync(st, o) {
    const S = o.s || {};
    if (!st.cur.inBattle || fxNamed(st, "Steadfast")) return;
    if (!defeatedNow(st)) {
      if (S.out) delete S.out;
    } else if (!S.out) {
      const t = REGS.Steadfast.defeat(st, o);
      if (t) bcLog(st, "Steadfast", t.replace(/^ · Steadfast: /, ""));
    }
  },
  turnStart(st, o, notes) {
    if (!fxNamed(st, "Steadfast") && defeatedNow(st) && bcS(o).need) {
      const t = bcDefeatCheck(st).replace(/^ · /, "");
      if (t) notes.push(t);
    }
  }
});
REG("Stringent", {
  order: 10,
  orders: { defended: 10.02 },
  defended(st, o, p) {
    if (p.type !== "LEW" && p.type !== "VIO") return;
    const b = st.cur.pp;
    st.cur.pp = Math.max(hasName(st, "Composure") ? (boosted(st, "Composure") ? -2000 : -1000) : 0, st.cur.pp - 10);
    return " · Stringent: PP " + b + " → " + st.cur.pp;
  }
});
REG("Tithe", {
  order: 10,
  orders: { "always.hurt": 10.5 },
  // an opponent who damages them or an ally with Tithe takes 1 True Damage (once per hit)
  always: {
    hurt(st, p, part, d, A) {
      if (!(d > 0 && A && !isAlly(A, st))) return;
      const ti = [st].concat(TABS.filter(x => x !== st && isAlly(x, st))).find(x => bOn(x, "Tithe"));
      if (ti) {
        const n = trueFrom(ti, A, "Main Body", 1, "Tithe (" + tabName(ti) + ")");
        return " · Tithe: " + tabName(A) + " " + n + " True Damage";
      }
    }
  }
});
// Tribute: +10 per help from an ally until their next turn (helpful Spells here; other records call tribute too)
function tribute(t, by) {
  const o = bOn(t, "Tribute");
  if (!o || !by || by === t || !isAlly(by, t)) return "";
  o.v = (o.v | 0) + 1;
  (o.c = o.c || {})["Active"] = true;
  bcS(o).until = t.cur.turn + 1;
  return " · Tribute: " + tabName(t) + " +" + 10 * o.v;
}
REG("Tribute", {
  order: 10,
  orders: { turnStart: 10.05 },
  onSpell: Object.fromEntries(
    HELP_SPELLS.map(n => [n, (t, o, by, r) => (t !== by && isAlly(t, by) ? r + tribute(t, by) : r)])
  ),
  turnStart(st, o) {
    if (bcS(o).until < st.cur.turn) {
      o.v = 0;
      (o.c = o.c || {}).Active = false;
    }
  }
});
REG("Vestal", {
  order: 10,
  orders: { rest: 10.02 },
  rest(st, o, kind) {
    if (kind !== "long") return;
    const sw = {
      "Popped Throat Barrier": "Oral Innocence",
      "Deflowered": "Untouched Flower",
      "Forbidden Pleasure": "Unstretched",
      "Stud": "Herbivore"
    };
    let n = 0;
    st.chars.forEach(c => {
      const e = BYKEY[c.key];
      if (e && sw[e.n]) {
        const k = Object.keys(BYKEY).find(x => BYKEY[x].n === sw[e.n]);
        if (k) {
          c.key = k;
          n++;
        }
      }
    });
    return "Vestal: " + (n ? n + " Virginities restored" : "Virginities intact");
  }
});
REG("Violence", {
  order: 10,
  // their hits on an opponent also deal Strength / 5 True Damage
  landed(st, o, T, p) {
    if (!T || isAlly(st, T)) return;
    const n = fl(bEff(st, o) / 5);
    if (n < 1) return;
    const d = trueFrom(
      st,
      T,
      p.part && computeFor(T).parts.some(x => x.n === p.part) ? p.part : "Main Body",
      n,
      "Violence (" + tabName(st) + ")"
    );
    return "Violence: " + d + " True Damage";
  }
});
// Womanhood: Spells cast with the Womb cost 0 AP and 0 Mana; MR drops next turn instead (actions.js, ui.js)
const WOMB_COST = {
  Minor: [10, 30, 50],
  Moderate: [20, 60, 100],
  Major: [30, 90, 150],
  Monumental: [40, 120, 200],
  Magnificent: [50, 150, 250]
};
const womanhoodOK = () =>
  !!bOn(ST, "Womanhood") &&
  (ST.pen.Pussy | 0) <= 1 &&
  ST.chars.some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === "Womb");
REG("Womanhood", {
  order: 10,
  orders: { "always.turnStart": 10.25 },
  // the MR debt comes due at the start of the next turn
  always: {
    turnStart(st, notes) {
      if (st.cur.mrDebtNext) {
        st.cur.mrDebt = st.cur.mrDebtNext;
        delete st.cur.mrDebtNext;
        notes.push("Womanhood: MR −" + st.cur.mrDebt + " this turn");
      } else delete st.cur.mrDebt;
    }
  }
});
