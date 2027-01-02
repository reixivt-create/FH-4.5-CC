// Apothecary: Vials holding a Concoction of up to N effects (the Consumable effects); counts by category for Enemies
const APO_CAT = { Lowly: 0, Monstrous: 1, Devil: 2, Fiend: 3, Lord: 4 };
const apoN = (st, base, up) =>
  (rankOf(st).id.type === "Enemy" ? base + (APO_CAT[rankOf(st).enemy.cat] | 0) : base) + (up | 0); // vials 3–7, combined effects 2–6, Lingering turns 1–5
// the Consumable effects plus Apothecary's own: immunity, a Sustained Spell, an Elemental, a Tainted Trait, a Characteristic (Lasting),
// Milk (25 MJ: every effect of that Concoction ×2)
const APO_FX = () =>
  CONS_FX.filter(([k]) => k !== "other").concat([
    ["immune", "Immunity to a Status Effect"],
    ["spell", "A Sustained Spell"],
    ["elem", "An Elemental"],
    ["taint", "A Tainted Trait"],
    ["char", "A Characteristic (Lasting)"],
    ["milk", "Milk (25 MJ: all ×2)"]
  ]);
// names for the effect's argument (a datalist)
function apoArgList() {
  const L = ROLLS.slice(0, 9)
    .map(r => RNAME[r])
    .concat(
      Object.keys(STATUS),
      Object.keys(IMBUE),
      E.filter(e => (e.b === "BCTrait" && e.s === "Tainted") || e.b === "Body").map(e => e.n),
      E.filter(e => e.b === "Magic" && /Sustained Spell/.test(e.meta || "")).map(e => e.n)
    );
  return `<datalist id="apoArgs">${[...new Set(L)].map(n => `<option value="${esc(n)}">`).join("")}</datalist>`;
}
const apoEntry = n => E.find(e => e.n === n && e.b !== "Item");
// "Every Level will grant them the option to choose one of Five Permanent Upgrades"
const APO_UPS = [
  ["vialUp", "Vials"],
  ["effUp", "Effects"],
  ["mixUp", "Combined"],
  ["turnUp", "Lingering"],
  ["restUp", "Lasting"]
];
const apoUpsUsed = o => APO_UPS.reduce((a, [k]) => a + (o[k] | 0), 0);
const apoUpsMax = st => (rankOf(st).id.type === "Enemy" ? 0 : Math.max(0, ((rankOf(st).lvl || {}).level | 0) - 1));
const apoPickN = (st, o) => apoN(st, 2, st.id.type === "Enemy" ? 0 : o.effUp);
const apoPicks = o =>
  Object.keys(o || {})
    .filter(k => /^pick\d+$/.test(k) && o[k])
    .map(k => o[k]);
const apoKey = c => c.fx + (c.fx === "milk" ? "" : c.sign === "-" ? "-" : "+");
const apoKeyTxt = k => {
  const f = (APO_FX().find(x => x[0] === k.replace(/[+-]$/, "")) || [k, k])[1];
  return /-$/.test(k) ? "− " + f : /\+$/.test(k) ? "+ " + f : f;
};
// what an Apothecary effect does beyond the Consumable ones (t drinks; lt Lingering turns, lr Lasting rests). A Consumable's
// (c.src "Consumable", Consumable Connoisseur) Lasting Characteristic ends on the Rest its weight sets (c.rest: lastRest)
function consSpellNow(t, n, lt) {
  const e = E.find(x => x.n === n && x.b === "Magic" && /Sustained Spell/.test(x.meta || ""));
  if (!e) return "";
  const o = t.traits.find(x => x.on !== false && x.key === e.key) || { id: "cons:" + e.key, key: e.key },
    ts = traitSpell(o);
  if (!ts) return "";
  const prev = ST,
    prevC = C,
    R = t.roll,
    keep = { type: R.type, vs: R.vs, spType: R.spType },
    fc = t.cur.freeCast;
  ST = t;
  C = compute(t);
  try {
    R.type = "TSPELL:" + o.id;
    R.vs = TAB_ID(t);
    R.spType = "Single";
    t.cur.freeCast = { turns: Math.max(1, lt | 0) }; // no upkeep: it lasts the Lingering Turns
    return n + " Cast Immediately (no Mana or AP, " + Math.max(1, lt | 0) + " Turns)" + (spellFx(ts) + castFx(ts, 0));
  } finally {
    if (fc) t.cur.freeCast = fc;
    else delete t.cur.freeCast;
    Object.assign(R, keep);
    ST = prev;
    C = prevC;
  }
}
// the most Secondary Characteristics of each Category ("Choose Up To Three", "Choose Only Four"; a Tentacle's Two, Unique ones apart)
const SEC_MAX = {
  Form: 3,
  Height: 2,
  Mind: 3,
  Voice: 3,
  Personality: 3,
  Hair: 2,
  Eyes: 3,
  Lips: 3,
  Breast: 2,
  Nipples: 2,
  Pussy: 4,
  Clit: 2,
  Ass: 3,
  Womb: 2,
  Cock: 4,
  Balls: 4,
  Tentacle: 2
};
// the Secondaries of e's Category t has now
const lastSecs = (t, e) =>
  (t.chars || []).filter(x => {
    const y = x.on !== false && BYKEY[x.key];
    return y && y.b === "Body" && y.g === e.g && y.s === "Secondary" && !TENT_UNIQUE.includes(y.n);
  });
// "Lead will Replace Feather and vice versa". Armless, Legless and Headless are three Characteristics: they stack (user ruling
// 2026-12-23)
const LAST_KIN = [["Lead Weight", "Feather Weight"]];
// what a Lasting Characteristic e replaces on t (null: nothing)
function lastRep(t, e, c) {
  const on = t.chars.filter(x => x.on !== false && BYKEY[x.key]),
    kin = LAST_KIN.find(L => L.includes(e.n));
  if (e.s === "Main") return on.find(x => BYKEY[x.key].g === e.g && BYKEY[x.key].s === "Main") || null;
  if (kin) return on.find(x => kin.includes(BYKEY[x.key].n)) || null;
  const same = on.find(x => x.key === e.key);
  if (same) return same;
  if (e.s === "Secondary" && SEC_MAX[e.g] && !TENT_UNIQUE.includes(e.n)) {
    const L = lastSecs(t, e);
    if (L.length >= SEC_MAX[e.g]) return L.find(x => x.key === c.fxRep) || L[L.length - 1];
  }
  return null;
}
const lastTime = (o, c, lr) => {
  if (c.rest) o.consRest = c.rest;
  else o.apoRests = lr;
};
function apoApply(st, c, t, lt, lr) {
  const up = c.sign !== "-",
    n = c.fxArg || "",
    src = c.src || "Apothecary",
    pre = src === "Consumable" ? "Consumable: " : "Concoction: ";
  if (!up && src === "Apothecary" && stillOn(t)) return "Stillness: the Negative Effect is prevented";
  if (c.fx === "immune") {
    if (up) {
      addEffect(t, { name: pre + "immune to " + n, src, immune: [n], turns: lt });
      return "immune to " + n + " for " + lt + " turn" + (lt > 1 ? "s" : "");
    }
    const had = fxList(t).filter(e => (e.immune || []).includes(n));
    had.forEach(e => (e.immune = e.immune.filter(x => x !== n)));
    return had.length ? "immunity to " + n + " removed" : "no immunity to " + n + " to remove";
  }
  if (c.fx === "spell") {
    if (up) {
      // a Consumable's Sustained Spell: Cast Immediately upon Consuming, no Mana or Additional AP, for its Lingering Turns
      const now = src === "Consumable" ? consSpellNow(t, n, lt) : "";
      if (now) return now;
      t.cur.freeMana = 1;
      return "their next Spell (" + (n || "a Sustained Spell") + ") is cast at once with no Mana";
    }
    const e = fxList(t).find(x => x.sus && (!n || x.name === n));
    if (!e) return "no Sustained Spell to disable";
    fxEnd(t, e, "Concoction");
    return e.name + " disabled";
  }
  if (c.fx === "elem" || c.fx === "taint") {
    const e = apoEntry(n);
    if (!e) return "choose the " + (c.fx === "elem" ? "Elemental" : "Tainted Trait");
    if (up) {
      if (hasName(t, e.n)) return tabName(t) + " already has " + e.n;
      t.traits.push({
        id: uid(),
        key: e.key,
        tier: 0,
        tier2: 0,
        v: 0,
        k: {},
        c: {},
        on: true,
        copied: src,
        free: true
      });
      addEffect(t, { name: pre + e.n, src, turns: lt, flags: { apoTrait: e.key } });
      return e.n + " for " + lt + " turn" + (lt > 1 ? "s" : "");
    }
    const o = t.traits.find(x => x.key === e.key && x.on !== false);
    if (!o) return "no " + e.n + " to remove";
    o.on = false;
    o.apoOff = 1;
    addEffect(t, { name: pre + "no " + e.n, src, turns: lt, flags: { apoRestore: e.key } });
    return e.n + " removed for " + lt + " turn" + (lt > 1 ? "s" : "");
  }
  if (c.fx === "char") {
    const e = apoEntry(n);
    if (!e || e.b !== "Body") return "choose a Body Characteristic";
    if (up) {
      const have = t.chars.find(x => x.on !== false && x.key === e.key),
        tier = Array.isArray(e.t) && e.t.length ? Math.min(e.t.length - 1, c.fxTier | 0) : 0;
      if (have ? (have.tier | 0) === tier || !(e.t || []).length : hasName(t, e.n))
        return tabName(t) + " already has " + e.n;
      // a Secondary: "Can only be used if the prerequisite for the Characteristic is met"
      if (e.s === "Secondary" && reqUnmet(t, e)) return e.n + ": " + reqText(e);
      const rep = lastRep(t, e, c);
      const id = uid();
      if (rep) {
        rep.on = false;
        rep.apoOff = 1;
        rep.apoBy = id;
      }
      t.chars.push({
        id,
        key: e.key,
        tier,
        tier2: 0,
        v: Array.isArray(e.v) ? e.v[1] : 0,
        k: {},
        c: {},
        on: true,
        copied: src,
        ...(c.rest ? { consRest: c.rest } : { apoRests: lr })
      });
      return (
        e.n +
        (tier || have ? ": " + e.t[tier][0] : "") +
        (rep ? " (replacing " + BYKEY[rep.key].n + ")" : "") +
        " " +
        lastTxt(c, lr)
      );
    }
    // a Tentacle Main: whichever they have ("does not need to specifically target a Main Characteristic to work"), and "Removing will
    // automatically Remove all Tentacle Secondary Characteristics"
    const tent = e.g === "Tentacle" && e.s === "Main",
      o = t.chars.find(
        x =>
          x.on !== false &&
          (tent ? BYKEY[x.key] && BYKEY[x.key].g === "Tentacle" && BYKEY[x.key].s === "Main" : x.key === e.key)
      );
    if (!o) return "no " + (tent ? "Tentacle Main" : e.n) + " to remove";
    const gone = [o].concat(tent ? lastSecs(t, e) : []);
    gone.forEach(x => {
      x.on = false;
      x.apoOff = 1;
      lastTime(x, c, lr);
    });
    return gone.map(x => BYKEY[x.key].n).join(", ") + " removed " + lastTxt(c, lr);
  }
  return consApply(st, Object.assign({ apo: 1 }, c), t, lt);
}
const lastTxt = (c, lr) =>
  c.rest === "never"
    ? "(lasts indefinitely)"
    : c.rest
      ? "until a " + (c.rest === "short" ? "Short" : "Long") + " Rest"
      : "until " + lr + " Rest" + (lr > 1 ? "s" : "");
// a Lasting Characteristic from a Concoction or a Consumable wears off (o: its record on t, or the one it switched off)
function lastEnd(st, o, out) {
  delete o.apoRests;
  delete o.consRest;
  if (o.copied === "Apothecary" || o.copied === "Consumable") {
    st.chars = st.chars.filter(x => x !== o);
    st.chars.forEach(x => {
      if (x.apoBy === o.id) {
        x.on = true;
        delete x.apoOff;
        delete x.apoBy;
      }
    });
    out.push(BYKEY[o.key].n + " (" + (o.copied === "Consumable" ? "Consumable" : "Concoction") + ") wears off");
  } else {
    o.on = true;
    delete o.apoOff;
    out.push(BYKEY[o.key].n + " returns");
  }
}
REG("Apothecary", {
  order: 20,
  trackers: [["vials", "Vials (Apothecary)", ["Apothecary"]]],
  rest(st, o) {
    const n = Math.max(0, apoN(st, 3, o.vialUp) - vialsOf(st).length);
    if (trkGet(st, "vials") < n) {
      trk(st).vials = n;
      return "Apothecary: Vials refilled (" + n + " empty to fill)";
    }
  },
  // Lingering Elemental / Tainted Traits end with their effect; Lasting Characteristics count down by Rests (whoever drank them)
  always: {
    turnStart(st) {
      st.traits = st.traits.filter(
        o =>
          !(
            (o.copied === "Apothecary" || o.copied === "Consumable") &&
            !fxList(st).some(e => e.flags && e.flags.apoTrait === o.key)
          )
      );
      st.traits.forEach(o => {
        if (o.apoOff && !fxList(st).some(e => e.flags && e.flags.apoRestore === o.key)) {
          o.on = true;
          delete o.apoOff;
        }
      });
    },
    rest(st, kind) {
      const out = [];
      st.chars.slice().forEach(o => {
        // a Consumable's Lasting Effect: Light, removed upon a Short Rest (a Long Rest too); Medium, upon a Long Rest; Heavy: indefinitely
        if (o.consRest) {
          if (o.consRest === "short" || (o.consRest === "long" && kind === "long")) lastEnd(st, o, out);
          return;
        }
        if (o.apoRests == null) return;
        o.apoRests--;
        if (o.apoRests > 0) return;
        lastEnd(st, o, out);
      });
      return out.length ? "Lasting Effects: " + out.join(", ") : "";
    }
  },
  // Concoctions are made outside battle (a Vial's Combination can be changed every Rest): the ability fills an empty Vial, a
  // Unique Item (Feathery, 1 OD) used like an Item (Something of Note's use: drink, feed an Ally, force it on an Opponent, coat an
  // Item; reg/item.js)
  ability: {
    name: "Fill a Vial",
    ok: () =>
      ST.cur.inBattle
        ? "Concoctions are made outside battle (on a Rest): Equip a filled Vial and use it"
        : trkGet(ST, "vials") > 0
          ? ""
          : "No empty Vials left (refilled on a Rest)",
    ui: () => {
      const o = soulRec(ST, "Apothecary") || {},
        n = apoN(ST, 2, o.mixUp),
        ix = ST.chars.indexOf(o),
        at = ix >= 0 ? `chars.${ix}` : lentPath(ST, o);
      let h = apoArgList();
      // the chosen Effects: fixed once chosen (a picked one shows as text)
      {
        const pn = apoPickN(ST, o),
          opts = APO_FX().flatMap(([k, l]) =>
            k === "milk"
              ? [[k, l]]
              : [
                  [k + "+", "+ " + l],
                  [k + "-", "− " + l]
                ]
          );
        h += `<span class="tiny muted">Chosen Effects (${pn})</span> `;
        for (let j = 0; j < pn; j++)
          h +=
            at && o["pick" + j]
              ? `<span class="chip">${esc(apoKeyTxt(o["pick" + j]))}</span>`
              : at
                ? sel(`${at}.pick${j}`, [["", "— choose —"]].concat(opts), "", 'style="width:auto"')
                : "";
      }
      for (let j = 0; j < n; j++)
        h +=
          sel(
            "",
            [["", "— effect " + (j + 1) + " —"]].concat(APO_FX()),
            j ? "" : "HP",
            `class="abil-in" data-in="f${j}" style="width:auto"`
          ) +
          sel(
            "",
            [
              ["+", "+ / give"],
              ["-", "− / remove"]
            ],
            "+",
            `class="abil-in" data-in="s${j}" style="width:auto"`
          ) +
          `<input class="abil-in s" data-in="a${j}" list="apoArgs" placeholder="roll / status / name" style="width:130px">`;
      // the level-up upgrades (one per Level): Vials, Effects per Concoction, Lingering turns, Lasting Rests
      if (ix >= 0 && ST.id.type !== "Enemy")
        h += `<span class="tiny muted">Upgrades</span> Vials ${num(`chars.${ix}.vialUp`, o.vialUp | 0, "s", "min=0")} Effects ${num(`chars.${ix}.effUp`, o.effUp | 0, "s", "min=0")} Combined ${num(`chars.${ix}.mixUp`, o.mixUp | 0, "s", "min=0")} Lingering ${num(`chars.${ix}.turnUp`, o.turnUp | 0, "s", "min=0")} Lasting ${num(`chars.${ix}.restUp`, o.restUp | 0, "s", "min=0")}`;
      // lent by an Item (Endow): the same choice, up to one per Level above the first
      if (ix < 0 && at && apoUpsMax(ST)) {
        const left = apoUpsMax(ST) - apoUpsUsed(o);
        h +=
          `<span class="tiny muted">Upgrades (one per Level, ${left} left)</span> ` +
          APO_UPS.map(
            ([k, l]) =>
              l +
              " " +
              sel(
                `${at}.${k}`,
                Array.from({ length: (o[k] | 0) + left + 1 }, (_, i) => [String(i), "+" + i]),
                String(o[k] | 0),
                'style="width:auto"'
              )
          ).join(" ");
      }
      return h;
    },
    use: i => {
      const o = soulRec(ST, "Apothecary") || {};
      const L = [];
      for (let j = 0; j < apoN(ST, 2, o.mixUp); j++)
        if (i["f" + j]) {
          let a = i["a" + j] || "";
          const rk = ROLLS.find(r => RNAME[r] === a);
          if (rk) a = rk;
          L.push({
            fx: i["f" + j],
            sign: i["s" + j] || "+",
            fxArg: a || (i["f" + j] === "status" ? "Bleed" : i["f" + j] === "roll" ? "ATT" : "")
          });
        }
      if (!L.length) return false;
      // only the chosen Effects (none chosen yet: this Concoction's become the choice, up to the number allowed)
      const P = apoPicks(o),
        add = [...new Set(L.map(apoKey))].filter(k => !P.includes(k));
      if (P.length + add.length > apoPickN(ST, o)) {
        note(
          P.length
            ? "Not among the chosen Effects: " + add.map(apoKeyTxt).join(", ") + "."
            : "Only " + apoPickN(ST, o) + " Effects can be chosen."
        );
        return false;
      }
      const milk = L.some(c => c.fx === "milk");
      if (milk && trkGet(ST, "mj") < 25) {
        note("Milk in a Concoction needs 25 MJ.");
        return false;
      }
      const lt = apoN(ST, 1, o.turnUp),
        lr = apoN(ST, 1, o.restUp),
        x = milk ? 2 : 1;
      add.forEach((k, j) => (o["pick" + (P.length + j)] = k)); // fixed once chosen
      if (milk) mjSpend(ST, 25);
      trkAdd(ST, "vials", -1);
      const f = { L, lt, lr, x, milk, by: TAB_ID(ST) };
      vialMake(ST, f);
      return (
        "Filled a Vial: " +
        vialLabel(f) +
        (milk ? " (with Milk: ×2)" : "") +
        " · " +
        trkGet(ST, "vials") +
        " empty Vials left (Equip a Vial to use it: 1 AP)"
      );
    }
  }
});
// Vials: a Unique Item (Feathery, 1 OD) holding a Concoction (o.vial: f, by its maker's id); Something of Note's records
const vialsOf = st => (st.items || []).filter(o => o.vial && o.vial.by === TAB_ID(st));
const vialLabel = f =>
  "Vial: " +
  f.L.map(c =>
    c.fx === "milk"
      ? "Milk"
      : apoKeyTxt(apoKey(c)) + (c.fxArg && c.fx !== "char" ? " " + c.fxArg : c.fxArg ? " " + c.fxArg : "")
  ).join(" + ");
function vialMake(st, f) {
  return giveItem(st, itemFor("other"), vialLabel(f), {
    eq: false,
    wSet: "Feathery",
    od: 1,
    odMax: 1,
    mode: "Held",
    vial: f
  });
}
// a Concoction (f: its effects L, Lingering turns lt, Lasting rests lr, ×x with Milk) drunk by t, made by by
function apoDrink(by, f, t) {
  if (t && t.status) dryQuench(t); // a drink ends Dehydrate
  if (t && t.cur) t.cur.ate = 1; // a Concoction taken since the last Rest (Tool Conversion's Sanitize)
  const F = f.foras || forasX(by); // Foras: Doubled Effects and Turn Duration (f.foras: the holder's, reg/item.js vialUse)
  return (
    f.L.filter(c => c.fx !== "milk")
      .map(c => apoApply(by, Object.assign({ x: f.x, foras: F }, c), t, (f.lt | 0 || 1) * F, f.lr))
      .join(" · ") + (f.milk ? milkContact(t, by, true) : "")
  );
}
// Apparition: no Body (data: Body Characteristics, Physical Traits, Mana, BPD, WC off); purely Physical actions (Attack, Grapple,
// Lewd, Violate without an Elemental imbue) pass through them both ways until they are Made Physical (its toggle); the
// immunities below; "Can only Cast Anima Imbued Spells"; "Cannot carry Any Items except Soul Fragments or Apparition Tsukumogami";
// Made Physical by Contact with Milk or Semen, or Any Anima Imbued Physical Action or Spell (for the Remainder of the Battle).
// One HP pool for every Body Part (engine.js appHP)
const APP_PHYS = ["ATT", "GRA", "LEW", "VIO"];
const appGhost = t => {
  const o = recOf(t, "Apparition");
  return (
    !!o &&
    !(o.c || {})["Made Physical (Milk / Semen / Anima / light)"] &&
    !fxFlag(t, "appLit") &&
    !(typeof succNear === "function" && succNear(t)) // S.U.C.C: vulnerable to Physical Actions while Near the active Device
  );
};
const APP_MP = "Made Physical (Milk / Semen / Anima / light)";
const appMakePhys = (st, o, why) => {
  if (!o || (o.c || {})[APP_MP]) return;
  (o.c = o.c || {})[APP_MP] = true;
  return "Apparition: Made Physical (" + why + ") for the Remainder of the Battle";
};
// an Item an Apparition may carry: a Soul Fragment, or one with the Apparition Tsukumogami
const appItemOK = o =>
  /Soul Fragment/.test(itemName(o)) ||
  (typeof tsukuSouls === "function" && tsukuSouls(o).some(s => s.n === "Apparition"));
const physRoll = st => {
  const t = st.roll.type || "";
  return APP_PHYS.includes(t) && !(curSR() && curSR().spell) && !activeImbues(t).length;
};
REG("Apparition", {
  order: 5,
  rules: { scentless: 1, noHPRestore: 1 }, // Nosey Snout can't smell them; HP cannot be Restored (reg/mods-blessed.js blessedF)
  immune: ["Unseen Hand", "Stop", "Time Shift", "Sonic Boom", "Earthquake"],
  immuneTest(st, o, n, b, e) {
    return !!(e && e.b === "Magic" && ["Gyrokinesis", "Vitakinesis", "Polymorphism"].includes(e.g));
  },
  elemTaken(st, o, el) {
    if (el === "Terra") return { x: 0, txt: "Apparition: Terra immune" };
  },
  block(st, o) {
    if (appGhost(st) && physRoll(st) && !refinedHas(st, "Apparition"))
      return ["Apparition", "Purely Physical actions pass through the mortal plane (not Made Physical)"];
    if (rollIsSpell() && !st.cur.anima) return ["Apparition", "Can only Cast Anima Imbued Spells"];
  },
  equipDeny(st, o, x) {
    if (!appItemOK(x) && !refinedHas(st, "Apparition"))
      return "An Apparition can't carry Items except Soul Fragments or Apparition Tsukumogami";
  },
  ownWarn(st) {
    const L = refinedHas(st, "Apparition") ? [] : (st.items || []).filter(x => !appItemOK(x)); // Refined Gold: can always carry Items
    return L.length
      ? ["Cannot carry Any Items except Soul Fragments or Apparition Tsukumogami (" + L.map(itemName).join(", ") + ")"]
      : [];
  },
  // one HP pool (engine.js appHP), gathered as a Duplicate's is
  sync(st) {
    if (st.cur.dupOf) return;
    const c = compute(st);
    if (!c.hpPool) return;
    if (!st.cur.appPool) {
      // just became one: what their Body Parts have left together
      st.hp = {
        "Main Body": c.parts.reduce((a, p) => a + Math.max(0, st.hp[p.n] ?? st.hpMax[p.n] ?? p.def), 0)
      };
      st.cur._dupHp = st.hp["Main Body"];
      st.cur.appPool = 1;
    }
    dupPoolSync(st, 1);
  },
  semen(st, o) {
    return appMakePhys(st, o, "Semen");
  },
  milk(st, o) {
    return appMakePhys(st, o, "Milk");
  },
  struck(st, o, A, p) {
    if (p && p.anima) return appMakePhys(st, o, "an Anima Imbued action");
  },
  always: {
    // no longer an Apparition: each Body Part keeps the same share of its Max HP
    sync(st) {
      if (!st.cur.appPool) return;
      const c = compute(st);
      if (c.hpPool) return;
      const mx = hpSum(c),
        f = mx > 0 ? Math.min(1, Math.max(0, (st.cur._dupHp ?? mx) / mx)) : 1;
      delete st.cur.appPool;
      delete st.cur._dupHp;
      st.hp = {};
      if (f < 1) c.parts.forEach(p => (st.hp[p.n] = fl(c.maxOf(p.n) * f)));
    },
    block(st) {
      if (!physRoll(st)) return;
      const T = rollTargets().find(t => t !== st && appGhost(t));
      // Through The Veil, while Active: "Allows them to Physically Interact with Apparition Characters"
      if (T && !veilOn(st))
        return ["Apparition", tabName(T) + " is a ghost: purely Physical actions pass through them"];
    }
  },
  orders: { imbueCost: 5.02, battleEnd: 20 },
  imbueCost(st, o, c) {
    return c - 1; // "Imbuement Cost is Reduced by -1 AP" (the Doc of 2026-12-11; it was "dropped to 1 AP")
  },
  // Made Physical (Milk / Semen, Anima, light) lasts for the Remainder of the Battle
  battleEnd(st, o) {
    if (o.c) delete o.c["Made Physical (Milk / Semen / Anima / light)"];
    // "HP cannot be Restored. Does Reset at the End of Battle."
    if (!st.cur.dupOf) {
      st.hp = {};
      delete st.cur._dupHp;
    }
  }
});
REG("Battle Dancer", {
  order: 20,
  // a Leg Attack in the bottom 20% that a Near opponent Evades: the Leg is Grappled and Bound, with a guaranteed Knock Down
  missed(A, o, p, k, T) {
    if (p.type !== "ATT" || k !== "EVA" || !p.bot || !/Leg/.test(p.using || "") || !T || rangeBetween(A, T) !== "Near")
      return;
    // Clawed Feet, Jagged: "Battle Dancer Penalty for Rolling within the Bottom Percent of Dice is Removed"
    const dc = recOf(A, "Dangerous Claws");
    if (dc && /Feet: Jagged/.test((tierOf(BYKEY[dc.key], dc, 1) || [""])[0])) return;
    // Right To Bear Legs with Dedicated Warrior (~Item Mastery~): disabled for Any Leg Equipped with a Weapon
    if (
      regRule(A, "legWeapons") &&
      regRule(A, "dwUpgrades") &&
      A.items.some(x => x.eq && !x.dropped && x.slot === p.using && BYKEY[x.key] && BYKEY[x.key].n === "Weapon User")
    )
      return;
    A.bound[p.using] = true;
    (A.boundBy = A.boundBy || {})[p.using] = { by: TAB_ID(T), name: tabName(T) };
    (A.boundStr = A.boundStr || {})[p.using] = 50;
    let kd = "";
    if (!immuneTo(A, "Knock Down") && !A.status.some(s => s.name === "Knock Down")) {
      A.status.push({ name: "Knock Down", turns: (STATUS["Knock Down"] || {}).turns ?? null });
      statusHook(A, "Knock Down");
      kd = ", Knock Down";
    }
    return " · Battle Dancer: " + p.using + " caught by " + tabName(T) + " (Bound" + kd + ")";
  },
  apOnly: { label: "Legs", re: /Leg/, lost: (st, P, h) => apPartLost(st, P, h, true) }
});
// Carnal Mode Transformation: triggers at 1000 PP (once per battle) and lasts until 0 PP; −100 PP at the start of each turn;
// damage doesn't reduce HP but costs 5 PP per point. Its toggle carries the d100 Lewd / Violate (engine). Left as rule text:
// Penetration can't be interrupted, Lewd / Violate penalties removed
const CARNAL = "Carnal Mode active (Lewd/Violate d100, no Lewd/Violate penalties)";
const carnalOn = o => !!(o.c || {})[CARNAL];
// st is in Carnal Mode; carnalRoll: the roll being set up is a Lewd or Violate made in it (no penalties)
function carnalNow(st) {
  const o = (st.chars || []).find(
    x => BYKEY[x.key] && BYKEY[x.key].n === "Carnal Mode Transformation" && x.on !== false
  );
  return !!o && carnalOn(o);
}
function carnalRoll() {
  const sr = curSR(),
    k = sr && !sr.spell ? srKey(sr) : ST.roll.type;
  return (k === "LEW" || k === "VIO") && carnalNow(ST);
}
function carnalOff(st, o, why) {
  (o.c = o.c || {})[CARNAL] = false;
  (st.log = st.log || []).unshift({ title: "Carnal Mode ended", body: why, turn: st.cur.turn, t: Date.now() });
}
REG("Carnal Mode Transformation", {
  order: 30,
  ppChange(st, o, before, now, fight) {
    if (fight === false) return; // only in battle
    if (now >= 1000 && before < 1000 && !carnalOn(o) && !st.cur.carnalUsed) {
      st.cur.carnalUsed = 1;
      (o.c = o.c || {})[CARNAL] = true;
      (st.log = st.log || []).unshift({
        title: "Carnal Mode",
        body: "Triggered at 1000 PP",
        turn: st.cur.turn,
        t: Date.now()
      });
    } else if (carnalOn(o) && now <= 0) carnalOff(st, o, "0 PP");
  },
  turnStart(st, o, notes) {
    if (!carnalOn(o) || resOn(st, "Carnal Mode Transformation")) return; // Resonate: the −100 PP a turn is disabled
    st.cur.pp = Math.max(0, (st.cur.pp | 0) - 100);
    notes.push("Carnal Mode: −100 PP");
    if (st.cur.pp <= 0) carnalOff(st, o, "0 PP");
  },
  damaged(st, o, r) {
    if (!carnalOn(o) || !(r.d > 0)) return r;
    const pp = 5 * r.d;
    st.cur.pp = Math.max(0, (st.cur.pp | 0) - pp);
    r.txt = (r.txt || "") + "Carnal Mode: no HP lost, −" + pp + " PP · ";
    r.d = 0;
    if (st.cur.pp <= 0) carnalOff(st, o, "0 PP");
    return r;
  },
  battleEnd(st, o) {
    delete st.cur.carnalUsed;
    if (carnalOn(o)) carnalOff(st, o, "battle ended");
  }
});
// Super Mode Transformation: the toggle carries the d100 and the doubling (engine); 0 AP on / off, one use per turn active, uses per
// battle 1 + 1 per 4 Levels (Enemies by category, Lowly 1 … Lord 5). Active: damage received halved, Status Effects removed and
// ignored, Sensitivity results' Mana loss / damage / penalties ignored. Ended: the Aftermath for as many turns as it was active,
// those results doubled. Endures Attacks during Penetration while active (endureWhen). Left as rule text: the Extra Trait(s)
const SUPER = "Super Mode active (d100, ×2 rolls/BPD/SD/MR/AP)",
  SUPER_AFT = "Aftermath (halved)";
const superOn = o => !!(o.c || {})[SUPER],
  superAft = o => !!(o.c || {})[SUPER_AFT];
const superMax = st =>
  (rankOf(st).id.type === "Enemy"
    ? Math.max(1, CAT.indexOf(rankOf(st).enemy.cat) + 1)
    : 1 + fl(charLv(st, "Super Mode Transformation") / 4)) +
  (st.cur.superBonus | 0); // Resonate: +1 per Opponent Defeated while it is active (reg/mods-tsuku.js)
// the Extra Traits while Super Mode is Active: One, and One more Every 2 Uses gained (the per-battle Max above One, from Levels);
// an Enemy: its Category's number (Lowly 1 … Lord 5). Chosen on the ability row (o.smTraits), granted while active (boosts grant)
const superTraitsN = st =>
  st.id.type === "Enemy"
    ? Math.max(1, CAT.indexOf(st.enemy.cat) + 1)
    : 1 + fl(fl(charLv(st, "Super Mode Transformation") / 4) / 2);
function superTraits(st) {
  const o = recOf(st, "Super Mode Transformation");
  if (!o || !superOn(o)) return [];
  return (o.smTraits || []).slice(0, superTraitsN(st)).filter(Boolean);
}
let SUPER_OPTS = null;
function superTraitUI(st) {
  const o = recOf(st, "Super Mode Transformation");
  if (!o) return "";
  const ix = st.chars.indexOf(o),
    n = superTraitsN(st);
  SUPER_OPTS =
    SUPER_OPTS ||
    [["", "— Extra Trait —"]].concat(
      E.filter(e => e.b === "Physical" || e.b === "Magic")
        .map(e => e.n)
        .sort()
    );
  const L = [];
  for (let j = 0; j < n; j++)
    L.push(
      sel(
        `chars.${ix}.smTraits.${j}`,
        SUPER_OPTS,
        (o.smTraits || [])[j] || "",
        `style="width:auto" aria-label="Super Mode Extra Trait ${j + 1}"`
      )
    );
  return `<div class="small">Extra Trait${n > 1 ? "s" : ""} while active: ${L.join(" ")}</div>`;
}
function superEnd(st, o, why) {
  const n = st.cur.superTurns | 0;
  o.c[SUPER] = false;
  delete st.cur.superTurns;
  if (n > 0) {
    o.c[SUPER_AFT] = true;
    st.cur.superAft = n;
  }
  return "Super Mode ended (" + why + ")" + (n ? ": Aftermath for " + n + " turn" + (n > 1 ? "s" : "") : "");
}
REG("Super Mode Transformation", {
  order: 30,
  endureWhen: (st, o) => !!o && superOn(o),
  // the Extra Trait(s) of their choosing while Super Mode is Active (boosts.js grantedTraits)
  boosts: {
    on: st => superTraits(st).length > 0,
    grant: st => superTraits(st),
    traits: {}
  },
  ability: {
    name: "Super Mode",
    toggle: () => {
      const o = recOf(ST, "Super Mode Transformation");
      return !!o && superOn(o);
    },
    ui: () =>
      `<span class="tiny muted">${(ST.cur.superUsed | 0) + " / " + superMax(ST)} uses this battle${ST.cur.superAft ? " · Aftermath " + ST.cur.superAft + " turn(s) left" : ""}</span>` +
      superTraitUI(ST),
    ok: () => {
      const o = recOf(ST, "Super Mode Transformation");
      return o && !superOn(o) && (ST.cur.superUsed | 0) >= superMax(ST) ? "No Super Mode uses left this battle" : "";
    },
    use: () => {
      const o = recOf(ST, "Super Mode Transformation");
      o.c = o.c || {};
      if (superOn(o)) return superEnd(ST, o, "by choice");
      o.c[SUPER] = true;
      o.c[SUPER_AFT] = false;
      delete ST.cur.superAft;
      ST.cur.superUsed = (ST.cur.superUsed | 0) + 1;
      ST.cur.superTurns = 1;
      // "All Status Effects are Removed and Ignored": an Elevation Level (Airborne, Floating, Subsurface) isn't one, so they stay where
      // they are (user ruling 2026-12-25)
      const L = ST.status.filter(x => !ELEV_ST.includes(x.name)).map(x => x.name);
      ST.status = ST.status.filter(x => ELEV_ST.includes(x.name));
      return (
        "Super Mode (use " +
        ST.cur.superUsed +
        " / " +
        superMax(ST) +
        ")" +
        (L.length ? ": " + L.join(", ") + " removed" : "")
      );
    }
  },
  // each further turn active is another use; out of uses it ends. The Aftermath counts down
  turnStart(st, o, notes) {
    o.c = o.c || {};
    if (superOn(o)) {
      if ((st.cur.superUsed | 0) >= superMax(st)) {
        notes.push(superEnd(st, o, "out of uses"));
        return;
      }
      st.cur.superUsed = (st.cur.superUsed | 0) + 1;
      st.cur.superTurns = (st.cur.superTurns | 0) + 1;
      notes.push("Super Mode: use " + st.cur.superUsed + " / " + superMax(st));
      return;
    }
    if (st.cur.superAft) {
      st.cur.superAft--;
      if (st.cur.superAft <= 0) {
        delete st.cur.superAft;
        o.c[SUPER_AFT] = false;
        notes.push("Super Mode Aftermath over");
      }
    }
  },
  damaged(st, o, r) {
    if (superOn(o) && r.d > 0) {
      r.d = fl(r.d / 2);
      r.txt += "Super Mode: halved · ";
    }
    return r;
  },
  immuneTest(st, o, n, b) {
    return superOn(o) && !!STATUS[b || n] && !ELEV_ST.includes(b || n);
  },
  sensPre(st, o) {
    if (superOn(o)) {
      st.cur.manaX = 0;
      st.cur.sexDmgX = 0;
      st.cur.sensIgnore = 1;
    } else if (superAft(o)) {
      st.cur.manaX = (st.cur.manaX ?? 1) * 2;
      st.cur.sexDmgX = (st.cur.sexDmgX ?? 1) * 2;
      st.cur.barPenX = 1;
    }
  },
  battleEnd(st, o) {
    delete st.cur.superUsed;
    delete st.cur.superTurns;
    delete st.cur.superAft;
    if (o.c) {
      o.c[SUPER] = false;
      o.c[SUPER_AFT] = false;
    }
  }
});
// Chastity Barrier: rolled against a Violate or Curse Roll it always protects; equal or higher deals 5 True Damage to what made the
// Violate (the using part), lower degrades it one step (d100 → d75 → … → destroyed after five); repaired outside battle for 100 Mana a step
// Chastity Barrier: "If their Pussy or Cock Virginity is lost, the -10 Corruption gained will be Removed and the Corruption for Loss of
// Virginity is Doubled": its own Corruption back (+10) and the lost Virginity's +10 again
REG("Chastity Barrier", {
  order: 20,
  rules: { chastityBarrier: 1 },
  mods(st) {
    const n = ["Deflowered", "Stud"].filter(x =>
      (st.chars || []).some(o => o.on !== false && (BYKEY[o.key] || {}).n === x)
    );
    if (n.length)
      return [
        ["CORR", 10, "Chastity Barrier: Virginity lost"],
        ["CORR", 10 * n.length, "Loss of Virginity doubled (" + n.join(", ") + ")"]
      ];
  },
  reaction: {
    // Mini Barrier (Cybernetics): also a Lewd Roll against their Clit
    when: p =>
      (["VIO", "CUR"].includes(p.type) ||
        (p.type === "LEW" && p.zone === "CT" && cyMod(ST, "Clit", "Mini Barrier") > 0)) &&
      (!p.magNull || malphasOn(ST)) && // Magic Null ignores it
      !p.noCha && // Divine Right Hand (Truth) too
      chaDice() > 0,
    label: "Chastity Barrier",
    run: p => {
      const o = recOf(ST, "Chastity Barrier"),
        d = chaDice(),
        md = C.g("CHA").add | 0, // Item Modifications, a Dubious Consumable
        r = Math.max(1, rnd(d) + md);
      if (!o) return { txt: "" };
      if (ST.id.type === "Enemy" ? r > (p.total | 0) : r >= (p.total | 0)) {
        const A = tabOf(p.fromId);
        let x = "";
        if (A && p.type === "VIO") {
          trueHit(
            A,
            /Cock|Arm|Leg|Head|Tail|Tentacle/.test(p.using || "") ? p.using : "Main Body",
            5,
            "Chastity Barrier"
          );
          x = " · 5 True Damage to " + tabName(A) + "'s " + (p.using || "Main Body");
        }
        return { negate: 1, txt: "d" + d + " = " + r + " ≥ " + p.total + ": repelled" + x };
      }
      if (malphasOn(ST))
        return { negate: 1, txt: "d" + d + " = " + r + " < " + p.total + ": repelled (Malphas: it can't be Damaged)" };
      if (resOn(ST, "Chastity Barrier"))
        return {
          negate: 1,
          txt: "d" + d + " = " + r + " < " + p.total + ": repelled (Resonate: Unbreakable, it doesn't degrade)"
        };
      o.fails = (o.fails | 0) + 1;
      return {
        negate: 1,
        txt:
          "d" +
          d +
          " = " +
          r +
          " < " +
          p.total +
          ": repelled, but it degrades (" +
          (o.fails >= 5 ? "destroyed" : "now d" + [100, 75, 50, 25, 10][o.fails]) +
          ")"
      };
    }
  },
  ability: {
    name: "Repair Chastity Barrier",
    ok: () => {
      const o = recOf(ST, "Chastity Barrier"),
        f = o ? o.fails | 0 : 0;
      if (ST.cur.inBattle) return "Only outside battle";
      if (!f) return "Not degraded";
      if (f >= 5) return "Destroyed: it can't be repaired";
      if (badgeOn(ST, "Broken Forevermore")) return "Broken Forevermore (Challenge Badge): it can never be Restored";
      return manaHave(ST) < f * 100 ? "Needs " + f * 100 + " Mana" : "";
    },
    use: () => {
      const o = recOf(ST, "Chastity Barrier"),
        f = o.fails | 0;
      manaSpend(ST, f * 100);
      o.fails = 0;
      return "Repaired for " + f * 100 + " Mana (back to d100)";
    }
  }
});
REG("Chosen Discipline", {
  order: 30,
  block(st, o) {
    const t = ST.roll.type || "";
    const ts = curTraitSpell(),
      sr = curSR();
    const phys = (t === "ATT" || (sr && !sr.spell && srKey(sr) === "ATT")) && !ts;
    if ((o.tier | 0) === 0 && rollIsSpell() && !techPowered(st))
      return ["Chosen Discipline", "Physical: Spells are disabled"];
    /* Full Mech with a Power Source, or Power Armor running: Spells allowed */ if ((o.tier | 0) === 1 && phys)
      return ["Chosen Discipline", "Magic: Physical Attacks are disabled"];
  }
});
// this roll spends no Mana: One Spell Pony's chosen Spell (its Mana Barrier included), or a Spell / Trait Spell that costs 0
function dwFreeCast(st) {
  if (hasName(st, "One Spell Pony") && ospAllowed()) return true;
  try {
    return rollManaNow() === 0;
  } catch (e) {
    return false;
  }
}
// a Transformation (change) that mustn't change a Dedicated Warrior's MM or MR: what it changed is kept in cur.dwAdj[slot] and taken
// back in compute. dwDrop: the Transformation is undone.
// Only the Shapeshifters use it. Each Henshin / Magical Girl state has the MM and MR it was built with (user ruling 2026-12-27)
function dwKeep(st, slot, change) {
  const on = !!regRule(st, "dwUpgrades"),
    at = () => {
      const c = compute(st);
      return { MM: c.g("MM").add, MR: c.g("MR").add };
    },
    a = on && at();
  const r = change();
  if (on && regRule(st, "dwUpgrades")) {
    const b = at(),
      w = ((st.cur.dwAdj = st.cur.dwAdj || {})[slot] = st.cur.dwAdj[slot] || { MM: 0, MR: 0 });
    w.MM += a.MM - b.MM;
    w.MR += a.MR - b.MR;
  }
  return r;
}
// "Their MM or MR will remain static regardless of the changes made by ... during the game": while a character is built everything counts.
// In battle both are locked, whatever would change them, the entries the rule doesn't name included (user ruling 2026-12-28): cur.dwLock
// {state: {MM, MR}}, noted when the battle starts and when a state is first transformed into (what it was built with, without the
// effects on them). Decarabia's Switch (cur.blur) moves the stats themselves, so it isn't held back
const dwStateKey = st => (st.forms && st.forms.active) || "base";
const dwLockOf = st => (st.cur.inBattle && !st.cur.blur && (st.cur.dwLock || {})[dwStateKey(st)]) || null;
function dwLockNote(st, start) {
  if (start) delete st.cur.dwLock;
  if (!st.cur.inBattle || !regRule(st, "dwUpgrades") || (st.cur.dwLock && st.cur.dwLock[dwStateKey(st)])) return;
  const temps = st.temps;
  if (!start) st.temps = [];
  const s = compute(st).stats;
  st.temps = temps;
  (st.cur.dwLock = st.cur.dwLock || {})[dwStateKey(st)] = { MM: s.MM, MR: s.MR };
}
// compute: the locked values in place of what the sheet adds up to (once for what is worked out from them, once after the caps slots)
function dwLockStats(st, C) {
  const L = dwLockOf(st);
  if (!L || (C.stats.MM === L.MM && C.stats.MR === L.MR)) return;
  ["MM", "MR"].forEach(k => {
    if (C.stats[k] === L[k]) return;
    C.stats[k] = L[k];
    const x = { k, z: "", op: "+", v: L[k], src: "Dedicated Warrior: " + k + " locked in battle" };
    C.T[k] = { add: L[k], mul: 0, div: 0, zero: false, list: [x], mrPct: 0 };
    if (k === "MM") delete C.T.MMbase;
  });
}
function dwDrop(st, slot, to) {
  const D = st.cur.dwAdj,
    w = D && D[slot];
  if (!w) return;
  delete D[slot];
  if (to != null) D[to] = { MM: (D[to] ? D[to].MM : 0) + w.MM, MR: (D[to] ? D[to].MR : 0) + w.MR };
}
REG("Dedicated Warrior", {
  order: 0, // explicit since v0.7.41.0: the default it always ran at
  rules: { dwUpgrades: 1, gemTransfer: 1 },
  // gained in the middle of a battle, or a battle saved by an older version: locked from then on
  sync(st) {
    dwLockNote(st);
  },
  // incapable of spending Mana: no Spells (nor Barriers, repairs, Curse removal or Mana Traits: manaBarred, reg/tech.js), unless Full
  // Mech runs with a Power Source or Power Armor runs
  // a Spell that costs no Mana spends none, so it is allowed ("incapable of spending Mana", Soul Characteristics; user ruling
  // 2026-11-20: One Spell Pony's 0-Mana Spell bypasses Dedicated Warrior)
  block(st) {
    if (rollIsSpell() && !techPowered(st) && !dwFreeCast(st))
      return ["Dedicated Warrior", "can't spend Mana: no Spells or Barrier Rolls"];
  },
  advanced: {
    init(o, e) {
      const k = o.k || {};
      const b = {};
      DW_BUY.forEach(([key], j) => {
        const idx = [0, 2, 3, 4][j];
        b[key] = { MM: k[idx] | 0, MR: k[idx + 5] | 0 };
      });
      o.adv.buy = b;
      o.adv.roll = { ATT: { MM: k[1] | 0, MR: k[6] | 0 } };
    },
    totals(A) {
      let mm = 0,
        mr = 0;
      DW_BUY.forEach(([key, , cm, cr]) => {
        const x = (A.buy || {})[key] || {};
        mm += (x.MM | 0) * cm;
        mr += (x.MR | 0) * cr;
      });
      for (const r in A.roll || {}) {
        const x = A.roll[r];
        mm += (x.MM | 0) * DW_ROLL[0];
        mr += (x.MR | 0) * DW_ROLL[1];
      }
      return { mm, mr };
    },
    contrib(o, e, X) {
      const A = advOf(o, e);
      DW_BUY.forEach(([key, lab]) => {
        const x = (A.buy || {})[key] || {};
        const n = (x.MM | 0) + (x.MR | 0);
        if (n) X.add(key, n, e.n + " · bought " + lab);
      });
      for (const r in A.roll || {}) {
        const x = A.roll[r];
        const n = (x.MM | 0) + (x.MR | 0);
        if (n) X.add(r, n, e.n + " · bought Roll Bonus");
      }
      const t = this.totals(A);
      if (t.mm) X.add("MM", -t.mm, e.n + " · exchanged Mana");
      if (t.mr) X.add("MR", -t.mr, e.n + " · exchanged MR");
    },
    chips(o, e) {
      const A = advOf(o, e),
        t = this.totals(A);
      return t.mm || t.mr
        ? `<span class="chip neg">MM −${t.mm}</span><span class="chip neg">MR −${t.mr}</span>`
        : `<span class="chip">Nothing bought yet</span>`;
    },
    raw(o, e) {
      const A = advOf(o, e),
        L = [];
      DW_BUY.forEach(([k, lab]) => {
        const x = (A.buy || {})[k] || {};
        const n = (x.MM | 0) + (x.MR | 0);
        if (n) L.push("   +" + n + " " + lab);
      });
      for (const r in A.roll || {}) {
        const n = (A.roll[r].MM | 0) + (A.roll[r].MR | 0);
        if (n) L.push("   +" + n + " " + RNAME[r]);
      }
      return L;
    },
    ui(o, i, e) {
      const A = advOf(o, e);
      A.buy = A.buy || {};
      A.roll = A.roll || {};
      const t = this.totals(A);
      let h = `<div class="small muted" style="margin-bottom:6px">Exchange Max Mana (MM) or Mana Recovery (MR) for permanent bonuses. This character can't spend Mana.</div>
     <div class="grid g2"><div><div class="tw"><table><tr><th>Bonus</th><th class="num">Cost each</th><th class="num">With MM</th><th class="num">With MR</th><th class="num">Total</th></tr>
     ${DW_BUY.map(([k, lab, cm, cr, lim]) => {
       const x = A.buy[k] || {};
       return `<tr><td>+1 ${lab}</td><td class="num tiny">${cm} MM<br>${cr} MR</td><td class="num">${num(`chars.${i}.adv.buy.${k}.MM`, x.MM | 0, "s", `min="0" max="${lim}"`)}</td><td class="num">${num(`chars.${i}.adv.buy.${k}.MR`, x.MR | 0, "s", `min="0" max="${lim}"`)}</td><td class="num"><b>+${(x.MM | 0) + (x.MR | 0)}</b></td></tr>`;
     }).join("")}</table></div></div>
     <div><div class="tw"><table><tr><th>Roll Bonus <span class="tiny muted">(${DW_ROLL[0]} MM or ${DW_ROLL[1]} MR each)</span></th><th class="num">With MM</th><th class="num">With MR</th><th class="num">Total</th></tr>
     ${ADV_ROLLS.map(([r, lab]) => {
       const x = A.roll[r] || {};
       return `<tr><td>${lab}</td><td class="num">${num(`chars.${i}.adv.roll.${r}.MM`, x.MM | 0, "s", 'min="0"')}</td><td class="num">${num(`chars.${i}.adv.roll.${r}.MR`, x.MR | 0, "s", 'min="0"')}</td><td class="num"><b>+${(x.MM | 0) + (x.MR | 0)}</b></td></tr>`;
     }).join("")}</table></div></div></div>
     <div class="small" style="margin-top:6px">Spent: <b>${t.mm}</b> MM · <b>${t.mr}</b> MR → Max Mana now <b>${C.stats.MM}</b>, MR <b>${C.stats.MR}</b>${C.stats.MM < 0 || C.stats.MR < 0 ? ' <span class="warnline">⚠ spent more than the character has</span>' : ""}</div>`;
      return h;
    },
    // the new layout (v0.7.28.0): what is spent and left on top, then each bonus as a tile with its cost and an MM and an MR
    // stepper (the same fields as the tables above)
    bui(o, i, e) {
      const A = advOf(o, e);
      A.buy = A.buy || {};
      A.roll = A.roll || {};
      const t = this.totals(A),
        over = C.stats.MM < 0 || C.stats.MR < 0;
      const pair = (base, x, lim) =>
        `<span class="dwst"><span class="tiny muted">× with MM</span>${num(base + ".MM", x.MM | 0, "xs", `min="0"${lim != null ? ` max="${lim}"` : ""} aria-label="With MM"`)}</span><span class="dwst"><span class="tiny muted">× with MR</span>${num(base + ".MR", x.MR | 0, "xs", `min="0"${lim != null ? ` max="${lim}"` : ""} aria-label="With MR"`)}</span>`;
      const tile = (lab, cost, x, base, lim) => {
        const n = (x.MM | 0) + (x.MR | 0);
        return `<div class="dwt${n ? " on" : ""}"><div class="dwth"><b>${esc(lab)}</b><span class="bptag ${n ? "on" : ""}">+${n}</span></div><span class="tiny muted">${cost}</span><div class="dwsts">${pair(base, x, lim)}</div></div>`;
      };
      return `<div class="small muted">Exchange Max Mana (MM) or Mana Recovery (MR) for permanent bonuses. This character can't spend Mana.</div>
       <div class="cytot"><span class="bprt"><span class="bprtk">MM spent</span><b class="num">${t.mm}</b></span><span class="bprt"><span class="bprtk">MR spent</span><b class="num">${t.mr}</b></span><span class="bprt${over ? " bad" : ""}"><span class="bprtk">Max Mana now</span><b class="num">${C.stats.MM}</b></span><span class="bprt${over ? " bad" : ""}"><span class="bprtk">MR now</span><b class="num">${C.stats.MR}</b></span></div>${over ? '<div class="warnline small">⚠ Spent more than the character has.</div>' : ""}
       <div class="bbol">Bonuses</div><div class="dwts">${DW_BUY.map(([k, lab, cm, cr, lim]) => tile("+1 " + lab, `${cm} MM or ${cr} MR each · up to ${lim}`, A.buy[k] || {}, `chars.${i}.adv.buy.${k}`, lim)).join("")}</div>
       <div class="bbol">Roll bonuses <span class="tiny muted" style="text-transform:none;letter-spacing:0">${DW_ROLL[0]} MM or ${DW_ROLL[1]} MR for each +1</span></div><div class="dwts dwts2">${ADV_ROLLS.map(([r, lab]) => tile(lab, "", A.roll[r] || {}, `chars.${i}.adv.roll.${r}`)).join("")}</div>`;
    }
  }
});
function imbalanceOf(st) {
  const o = recOf(st, "Elemental Imbalance");
  const P = (o && o.pairs) || [];
  return { res: P.map(p => p.res), vul: P.map(p => p.vul) };
}
REG("Demonic", {
  order: 30,
  immune: ["Stop"], // Characters can be Immune to Stop with Demonic (Magic, Stop)
  // Sacratus damage against them doubled (a Weakness: Elemental Immunity to Sacratus cancels it, Elemental Resistance can't), Curse
  // Rolls against them halved. The Sacratus record adds only what Undead / Fallen Magical Girl bring on top (×4 in all until v0.7.163.0)
  elemTaken(st, o, el) {
    if (el === "Sacratus") return { x: 2, dmgOnly: 1, txt: "Demonic: Sacratus ×2" };
  },
  targeted(st, o, P) {
    if (P.type === "CUR") {
      P.total = fl((P.total | 0) / 2);
      P.label += " (½ against Demonic)";
    }
  },
  // Trait boosts while it's active (boosts.js reads TRAIT_BOOSTS, filled from here)
  boosts: {
    grant: ["Malignus"],
    traits: {
      "Malignus": "Automatically given. Rolls with Malignus are doubled if taken again.",
      "Hypnotic Suggestion": "Suggestions can apply to all opponents within a group.",
      "Honeyed Words": "Can be applied to all opponents within a group.",
      "Hypnagogic Tone": "Can be applied to all opponents within a group.",
      "Help Me": "Can be applied to all opponents within a group.",
      "Hibernate": "Resistance Roll thresholds raised by 10.",
      "Heart Knight": "Spell Tier cost lowered to Major.",
      "Heartthrob": "Can affect Near and Far opponents.",
      "Heroine Fallen": "Mindbreak automatically converts Heroines.",
      "Curse Sight":
        "Trigger the Forced Activation Effect of one Curse for 0 AP with their gaze, once per character per turn. Opponents can prevent it with a Resistance Roll against the Curse's Strength.",
      "Malicious Gift": "Target an opponent's item with a Curse Roll and embed it with a Curse Trait.",
      "Twice Blight": "Can afflict a third Curse on the opponent or item.",
      "Clingy Miasma": "Opponents must make three simultaneous successful Resistance Rolls.",
      "Infection": "Affects all Near and Far opponents.",
      "Delayed Disaster": "Zero action cost.",
      "Pestilence": "Allies are not affected.",
      "Profane Article": "Decreased to −5 Corruption per use.",
      "A Little Beastly": "+2 Lewd & Violate per Bestial Characteristic gained by Animalistic.",
      "Mutual Feelings": "All rolls for Far and Distant opponents get −10 as long as they are not Near any opponents.",
      "Egg Nuke": "Damage is doubled.",
      "Autosuggestion": "Two Autosuggestions can be issued per turn.",
      "Glutton": "Halve all Cum penalties instead of doubling (rounded down).",
      "Mating Bond": "The affected opponent deals double damage.",
      "Desperate Strength": "Both Escape and Struggle Rolls are doubled.",
      "Cocky Bitch": "+1 Physical Attack or Spell AP with Cock. Disabled while the Cock is penetrating.",
      "Overflowing Confidence": "Double MR bonus.",
      "Flasher": "Can be used twice per Battle.",
      "Pitiable": "Can affect a group of opponents for 1 AP per turn.",
      "Milk Drink": "Removes one Status Effect per 80 HP or Mana gained.",
      "Rebellious Brat": "All penalties and bonuses from Lesser are doubled.",
      "Freedom": "Bonuses improved from +2 to +4.",
      "Spank Material": "Can compel all Near and Far opponents to masturbate.",
      "Positive Reinforcement": "+2 AP to all Near allies.",
      "Spaced Out":
        "Anything that triggers on an Orgasm can be ignored with a successful Resistance Roll against the attack's Strength.",
      "Charm": "Freely activate or deactivate the Pheromone Curse for 1 action.",
      "White Vampire": "All roll penalties related to Receptacle no longer apply.",
      "Alt-Ego": "Personality can be switched as a Reactionary action.",
      "Mana Overflow": "MR tripled with a successful Resistance Roll against Sensitivity.",
      "Reverse Flow": "All penalties and bonuses from Siphoning are doubled.",
      "Obedience Reward": "All penalties and bonuses from Slave are doubled.",
      "Fatal Obsession":
        "Can manifest a Cursed Chain to stop the opponent who activated Chained from becoming Far or Distant.",
      "Info Seducer": "Double damage and rolls.",
      "Hardcore Masochism": "All penalties and bonuses from Suffer are doubled.",
      "Premonition Of Perversion": "Roll penalties from Sway are reduced to −5.",
      "Compensation": "The opponent must pay 10 HP for every Task given to the character.",
      "Power Word": "All MR and MM bonuses are doubled.",
      "Slutty Upgrade":
        "Freely change Body Attributes afflicted by Vibrancy (General / Upper / Lower) for 0 AP. HP/MM changes affect the max; raising doesn't restore, lowering removes the excess.",
      "Feel The Love": "+50 MR per successful Resistance Roll against Violove.",
      "Blue Balled": "Can prevent any Near or Far opponent from ejaculating anywhere but inside her Pussy."
    },
    ban: [
      ["Sacratus", e => e.n === "Sacratus"],
      ["Sanitization Traits", e => e.g === "Sanitization"],
      ["Blessing Traits", e => e.g === "Blessing Traits"]
    ],
    banUnless: "Silver Heart"
  }
});
// Draconic Spirit: Breath (20 + 20 × AP spent, every character in a group, every body part, once per turn with a turn's cooldown,
// Malignus: the damage becomes a one-use Curse bonus), Debilitating Roar (the 4th talent), the weaknesses (tier2)
const DRAKE_TAL = [
  "Scaly Defense",
  "Reptilian Strength",
  "Mythical Might",
  "Debilitating Roar",
  "Rapid Breath",
  "Power Breath",
  "Long Distant"
];
const drakeTal = st => {
    const o = recOf(st, "Draconic Spirit");
    return o ? DRAKE_TAL[o.tier | 0] : "";
  },
  drakeWeak = st => {
    const o = recOf(st, "Draconic Spirit");
    return o ? o.tier2 | 0 : 0;
  };
// Breath and Debilitating Roar need a Mouth: Headless has none (Headless lists both as unusable)
const mouthShut = () =>
  hasName(ST, "Headless") ? "Headless: no Mouth" : (ST.pen.Oral | 0) > 0 ? "Mouth is penetrated" : "";
// Debilitating Roar: an Item held in the Mouth (Mouthful) blocks it as well, and so does a Gag (Items, Gags)
const roarShut = () =>
  hornVoice(ST) ? "" : mouthShut() || (mouthItem(ST) ? "An item is held in their Mouth" : gagged(ST) ? "Gagged" : "");
// Breath carrying a Corrupted Elemental on a Lewd, Violate or Curse Roll (specials.js corrCast): the Damage Potential is the Breath's
// damage; it costs what Breath costs and cools down with it
function breathCorr() {
  if (!hasName(ST, "Draconic Spirit")) return null;
  const S0 = REGS["Draconic Spirit"].special;
  return { breath: 1, dmg: S0.dmg(), dense: 1, name: "Breath", why: S0.ok(), after: S0.after };
}
// Multi-Headed's Extra Bonus: "+1 Extra AP for Breath Attack per Extra Head above 0 HP. Each Head can perform a Breath Attack and has its
// own individual cooldown": the Head's last Breath, and the Extra AP not used yet this Turn
const breathLast = (st, h) =>
  h && mhBonusOn(st, "Draconic Spirit") ? (st.cur.breathHeads || {})[h] | 0 : st.cur.breathTurn | 0;
const breathFree = st => (st.cur.breathFree === st.cur.turn ? 0 : mhMore(st, "Draconic Spirit"));
REG("Draconic Spirit", {
  order: 20,
  notPhys: true, // Breath is "neither Physical or Magical": no Life Drain (hitIsPhys, reg/shared.js)
  special: {
    roll: "ATT",
    label: "Breath",
    allParts: 1,
    // "Actions made with Breath are neither Physical or Magical": no Characteristic or Trait modifiers on its roll (as T.I.E.D.U.P)
    noMods: 1,
    aoe: "group",
    anyRange: 1,
    noAP: 1,
    ok: () => {
      const m = mouthShut();
      if (m) return m;
      const last = breathLast(ST, ST.roll.breathHead);
      if (last && ST.cur.turn <= last + 1) return "Breath is cooling down (again on turn " + (last + 2) + ")";
      if (ST.roll.breathHead && !mhHeads(ST).includes(ST.roll.breathHead) && mhBonusOn(ST, "Draconic Spirit"))
        return "that Head is at 0 HP";
      const g = ENC.groups.find(x => x.id === ST.roll.vsGroup);
      const far =
        g &&
        g.members
          .map(tabOf)
          .filter(Boolean)
          .find(t => rangeBetween(ST, t) === "Distant");
      return far && drakeTal(ST) !== "Long Distant" ? "Distant groups need the Long Distant talent" : "";
    },
    ui: () =>
      `<div><label>AP into Breath${breathFree(ST) ? " (" + breathFree(ST) + " Extra AP added)" : ""}</label>${num("roll.breathAP", ST.roll.breathAP | 0, "s", "min=0")}</div>` +
      (mhBonusOn(ST, "Draconic Spirit")
        ? `<div><label>Breath of</label>${sel("roll.breathHead", [["", "Head"]].concat(mhHeads(ST).map(h => [h, h])), ST.roll.breathHead || "")}</div>`
        : ""),
    dmg: () => {
      const n = Math.min(ST.roll.breathAP | 0, ST.cur.ap | 0) + breathFree(ST);
      let d = 20 + 20 * n;
      if (drakeTal(ST) === "Rapid Breath") d = fl(d / 4);
      if (drakeTal(ST) === "Power Breath") d *= 3;
      return (ST.roll.imbue || []).includes("Malignus") ? 0 : d;
    },
    after: () => {
      const n = Math.min(ST.roll.breathAP | 0, ST.cur.ap | 0);
      if (auto("abilityCost")) ST.cur.ap -= n;
      const free = breathFree(ST);
      if (mhBonusOn(ST, "Draconic Spirit") && ST.roll.breathHead)
        (ST.cur.breathHeads = ST.cur.breathHeads || {})[ST.roll.breathHead] = ST.cur.turn;
      else ST.cur.breathTurn = ST.cur.turn;
      if (free) ST.cur.breathFree = ST.cur.turn;
      if ((ST.roll.imbue || []).includes("Malignus")) {
        const d = 20 + 20 * (n + free);
        addEffect(ST, {
          name: "Malignus Breath",
          src: "Draconic Spirit",
          mods: { CUR: d },
          next: true,
          note: "+" + d + " to the next Curse Roll"
        });
      }
    }
  },
  // Breath reaches every body part; Rapid / Power Breath change the roll (twice / halved)
  send(st, o, P, t) {
    if ((o.tier2 | 0) === 3 && (st.lvl.level | 0) < 9 && P.bot && OFFR.concat(["SPELL"]).includes(P.type)) {
      P.total = 0;
      P.label += " (Inexperienced: a bottom-20% roll fails)";
    } // Inexperienced, Offensive side
    if (P.sr !== "Draconic Spirit" || !t) return;
    P.multiParts = computeFor(t).parts.map(x => x.n);
  },
  raw(st, o, r, dice, type) {
    if ((st.roll.type || "") !== "SR:Draconic Spirit") return;
    if (drakeTal(st) === "Power Breath") return [fl(r / 2), "Power Breath: roll halved"];
    // Rapid Breath's "Double Roll" rolls twice and keeps the higher (user ruling 2026-11-20; Rapid casting instead doubles the result)
    if (drakeTal(st) === "Rapid Breath") {
      const r2 = rnd(dice);
      return [Math.max(r, r2), "Rapid Breath: rolled twice (" + r + ", " + r2 + ")"];
    }
  },
  // Debilitating Roar (0 AP, once per turn): an Attack Roll at every Near character; landed (not resisted with Struggle / Resistance), they can't spend AP for 1 turn
  ability: {
    name: "Debilitating Roar",
    once: "turn",
    ok: () => (drakeTal(ST) !== "Debilitating Roar" ? "Needs the Debilitating Roar talent" : roarShut()),
    use: () => {
      const r = rollTotal(ST, "ATT"),
        L = TABS.filter(
          t => t !== ST && (voiceFar(ST) || rangeBetween(ST, t) === "Near") && !(amdusiasOn(ST) && isAlly(t, ST)) // Amdusias: "Only Opponents are Targeted"
        ); // Projection, a Photoacoustic Microphone or a Megaphone: Far and Distant too
      L.forEach(t =>
        pushIncoming(t, ST, {
          type: "ATT",
          label: "Debilitating Roar",
          total: r.total,
          dmg: 0,
          def: ["STR", "RES"],
          landBy: "Draconic Spirit"
        })
      );
      return "Attack Roll " + r.total + " sent at " + (L.map(tabName).join(", ") || "no one");
    }
  },
  spellLand(p) {
    addEffect(ST, {
      name: "Debilitating Roar",
      src: p.from,
      turns: 1,
      dis: OFFR.concat(["EVA", "ESC", "STR", "BAR"]),
      note: "Can't spend AP for 1 turn"
    });
    return "Debilitating Roar: no AP for 1 turn";
  },
  // weaknesses: Western / Eastern Origins (damage from Blessed / Damned ×2), Weak Spot (damage ×2 from a top-20% roll), Inexperienced
  // (a bottom-20% roll fails, below Level 9), Hubris (EP halved)
  damaged(st, o, r, p) {
    const w = o.tier2 | 0,
      A = p && tabOf(p.fromId);
    if (!(r.d > 0)) return r;
    if ((w === 1 || w === 2) && A && computeFor(A).stage === (w === 1 ? "Blessed" : "Damned")) {
      r.d *= 2;
      r.txt += (w === 1 ? "Western" : "Eastern") + " Origins ×2 · ";
    }
    if (w === 5 && p.top) {
      r.d *= 2;
      r.txt += "Weak Spot ×2 · ";
    }
    return r;
  },
  defendResult(st, o, win, p, k, lc) {
    return (o.tier2 | 0) === 3 && (st.lvl.level | 0) < 9 && lc && lc.bot ? false : win;
  },
  epGain(st, o, n) {
    return (o.tier2 | 0) === 4 ? fl(n / 2) : n;
  },
  // Mythical Might: Spell Damage (its data) and Mana Cost Doubled
  manaCost(st, o, v) {
    if ((o.tier | 0) === 2) return v * 2;
  },
  // Trait boosts while it's active (boosts.js reads TRAIT_BOOSTS, filled from here)
  boosts: {
    traits: {
      "Wondrous Wings": "One additional Evasion Roll. Suffer −50 Evasion when the wings are lost.",
      "Prehensile Tail":
        "Physical: can inflict Knock Down with the Tail. Spell: +20% chance for Elemental Status Effects.",
      "Animal Ears": "Super heightened awareness: one additional Evasion Roll.",
      "Horny": "All Physical Attacks with their Horn deal double damage.",
      "Nosey Snout": "Avatar, Metallic Frame, R.A.P.E and Apparition characters are not immune to their nose.",
      "Beast Tongue": "All Elemental Combat Spells cast with their Tongue deal double damage.",
      "Sharp Fangs": "A Grapple with Fangs can't be freed with an Escape Roll.",
      "Dangerous Claws": "All Physical Attacks with their Claws deal double damage.",
      "Fuzzy Fluff": { t: "Can choose two effects (pick the second one below).", second: 1 },
      "Shiny Scales": { t: "Can choose two effects (pick the second one below).", second: 1 },
      "Plushy Plumage": { t: "Can choose two effects (pick the second one below).", second: 1 },
      "Slippery Slime": { t: "Can choose two effects (pick the second one below).", second: 1 },
      "Serpentine Creature": "Mana cost for Motokinesis Traits is lowered by one Spell Tier."
    }
  }
});
// ---- Armed & Dangerous (Doc of 2026-12-24): each Arm (with Battle Dancer each Leg) can have One Physical Status Effect and its own
// Gemstone Accessory, Enhanced Armory and Deadly Shape, each for a Sacrifice of Max MM or Max SP. The record keeps the choices
// (o.ad = {limb: {s: the Status Effect, sp: "MM" or "SP", m: {Modification: "MM" or "SP"}}}); a limb with a Modification has an Item
// that is the limb itself (adPart = the limb), so the Modifications work as they do on any Item. It counts as Integrated (never
// Dropped, Taken or Targeted), and stops while the limb is at 0 HP or the Soul is torn out (Soul Rend: the Sacrifices stay). What
// wears down a Weapon (Deadly Shape) wears down the limb's HP. Weapons are never used: not in the Weapon pickers, no Extra Damage
const AD = "Armed & Dangerous";
const AD_COST = {
  "Deadly Shape": [200, 4],
  "Gemstone Accessory": [400, 8],
  "Enhanced Armory": [800, 16]
};
const AD_STAT = [100, 2];
const adUnwilling = st => hasName(st, AD);
const adOwn = st => (st.chars || []).find(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === AD) || null;
const adLimbOK = (st, n) => /Arm/.test(n) || (/Leg/.test(n) && hasName(st, "Battle Dancer"));
const adLimbs = st =>
  computeFor(st)
    .parts.map(p => p.n)
    .filter(n => adLimbOK(st, n));
// "Only Wearable Items can be given a Tsukumogami Modification with Armed & Dangerous"
const adWearable = it => {
  const e = it && BYKEY[it.key];
  if (!e) return !!(it && it.parts); // Clothing
  const p = itemProps(e, it);
  return !p.held && !p.ins;
};
// the limbs an Item lending the Soul is on: where it goes by itself, or the one picked on it (m.adL)
function adLentLimbs(st, it, m) {
  const all = computeFor(st).parts.map(p => p.n),
    spot = it.key ? itemSpot(it) : "";
  if (/^(Arms|Shoulders)$/.test(spot)) return all.filter(n => /Arm/.test(n));
  if (/^(Legs|Hips)$/.test(spot)) return all.filter(n => /Leg/.test(n));
  return m.adL && all.includes(m.adL) ? [m.adL] : [];
}
const adLent = st =>
  adOwn(st)
    ? []
    : koinosWorn(st)
        .concat((st.items || []).filter(o => !o.dropped && !itemActive(o)))
        .filter(adWearable)
        .flatMap(o =>
          tsukuSouls(o)
            .filter(s => s.n === AD && (s.mode === "Gift" ? (s.second ? s.m.giftOn2 : s.m.giftOn) : s.mode === "Endow"))
            .filter(s => s.mode === "Gift" || !o.key || itemActive(o))
            .map(s => ({ o, m: s.m }))
        );
// the Physical Status Effect of a limb ("" for none)
function adStat(st, limb) {
  const o = adOwn(st);
  if (o) return o.rentK || !adLimbOK(st, limb) ? "" : ((o.ad || {})[limb] || {}).s || "";
  const x = adLent(st).find(y => y.m.adS && adLentLimbs(st, y.o, y.m).includes(limb));
  return x ? x.m.adS : "";
}
// the limb this Attack is made with (never a Spell, a held Weapon or another part)
const adAtk = (st, key) =>
  key === "ATT" && !String(st.roll.type || "").startsWith("SPELL:") && !st.roll.weapon && !curTraitSpell()
    ? st.roll.part || ""
    : "";
const adItems = st => (st.items || []).filter(x => x.adPart);
// Deadly Shape: the wear a Weapon would take, on the limb's HP (d: null = to Zero)
function adWear(A, limb, d) {
  const was = computeFor(A).hpOf(limb);
  A.hp[limb] = d == null ? 0 : Math.max(0, was - d);
  return limb + " HP " + was + " → " + A.hp[limb];
}
function adSync(st) {
  const o = adOwn(st),
    had = adItems(st);
  if (!o) {
    if (had.length) st.items = st.items.filter(x => !x.adPart);
    return;
  }
  const L = adLimbs(st),
    c = computeFor(st);
  o.ad = o.ad || {};
  L.forEach(n => {
    const a = (o.ad[n] = o.ad[n] || {});
    a.m = a.m || {};
    if (a.s && !a.sp) a.sp = "MM";
  });
  new Set(L.concat(had.map(x => x.adPart))).forEach(n => {
    const picks = Object.keys(AD_COST).filter(k => ((o.ad[n] || {}).m || {})[k]);
    let x = had.find(y => y.adPart === n);
    if (!picks.length) {
      if (x) st.items = st.items.filter(y => y !== x);
      return;
    }
    if (!x) {
      giveItem(st, "Something of Note", n + " (" + AD + ")", {
        adPart: n,
        mode: "Wearable",
        wtype: "Body Adornment",
        wSet: "Feathery",
        noCost: 1,
        unique: 0,
        slot: n
      });
      x = adItems(st).find(y => y.adPart === n);
      if (!x) return;
    }
    x.eq = true;
    delete x.dropped;
    delete x.stored;
    x.mods = (x.mods || []).filter(m => m && picks.includes(m.n));
    picks.forEach(k => {
      if (!x.mods.some(m => m.n === k)) x.mods.push(Object.assign({ n: k }, (MODS[k] || {}).defaults || {}));
    });
    const stop = !!o.rentK || !L.includes(n) || c.hpOf(n) <= 0;
    if (stop) x.paStop = 1;
    else delete x.paStop;
    if (stop && !o.rentK && L.includes(n)) delete x.gemMM; // at 0 HP: "Any Mana stored inside the Gemstone will be lost"
    x.mods.forEach(m => {
      if (stop && !m.disabled) m.disabled = m.adStop = 1;
      if (!stop && m.adStop) {
        delete m.adStop;
        delete m.disabled;
      }
    });
  });
  // "completely unwilling to ever use Weapons even if Equipped with one"
  adNoWeapon(st);
}
function adNoWeapon(st) {
  const w = st.roll && st.roll.weapon && (st.items || []).find(x => x.id === st.roll.weapon);
  if (w && itemIs(w, "weapon") && adUnwilling(st)) st.roll.weapon = "";
}
const adBusy = (st, n, h) => !!st.bound[n] || h(n) <= 0 || heldOn(st, n).length > 0;
REG(AD, {
  order: 20,
  mods(st, o) {
    const L = [];
    Object.entries(o.ad || {}).forEach(([n, a]) => {
      if (!adLimbOK(st, n)) return;
      const pay = (how, c, what) =>
        how && L.push([how === "SP" ? "SP" : "MM", -c[how === "SP" ? 1 : 0], AD + ": " + what + " (" + n + ")"]);
      if (a.s) pay(a.sp || "MM", AD_STAT, a.s);
      Object.entries(a.m || {}).forEach(([k, how]) => AD_COST[k] && pay(how, AD_COST[k], k));
    });
    return L;
  },
  // Mastery: "+1 AP. Limited to Actions made with Unequipped Arms or Legs"
  apOnly: {
    label: "Unequipped Arms or Legs",
    re: /Arm|Leg/,
    extra: (o, st) => (masteryOn(st, AD) ? 1 : 0),
    lost: (st, P, h) => (P.some(p => !adBusy(st, p.n, h)) ? "" : "every Arm and Leg Bound, at 0 HP or holding an Item")
  },
  physStatus(st, o, L, key) {
    const s = adStat(st, adAtk(st, key));
    return s ? L.concat([{ n: s, src: AD }]) : L;
  },
  entryUI(st, o, list, i) {
    if (o !== adOwn(st) || !o.ad) return "";
    const c = computeFor(st).stats,
      b = list + "." + i + ".ad.",
      pay = (p, v, k) =>
        sel(
          b + p,
          [
            ["", "None"],
            ["MM", "−" + k[0] + " MM"],
            ["SP", "−" + k[1] + " SP"]
          ],
          v || ""
        );
    const rows = adLimbs(st).map(n => {
      const a = o.ad[n] || { m: {} };
      return `<div class="adlimb" style="margin-top:12px"><b>${esc(n)}</b><div class="row" style="margin-top:4px"><div><label>Status Effect</label>${sel(b + n + ".s", [["", "— none —"]].concat(PHYS_ST.map(s => [s, s])), a.s || "")}</div>${
        a.s
          ? `<div><label>Sacrifice</label>${sel(
              b + n + ".sp",
              [
                ["MM", "−100 MM"],
                ["SP", "−2 SP"]
              ],
              a.sp || "MM"
            )}</div>`
          : ""
      }</div><div style="display:grid;gap:8px;margin-top:8px;grid-template-columns:repeat(auto-fit,minmax(215px,1fr))">${Object.entries(
        AD_COST
      )
        .map(([k, v]) => `<div><label>${esc(k)}</label>${pay(n + ".m." + k, (a.m || {})[k], v)}</div>`)
        .join("")}</div></div>`;
    });
    const short = [c.MM <= 0 ? "Max MM" : "", c.SP <= 0 ? "Max SP" : ""].filter(Boolean);
    return `<div class="small" style="margin-top:4px">${o.rentK ? '<div class="warnline">Soul Rend: the Sacrifices stay, the Status Effects and Modifications are Disabled.</div>' : ""}${rows.join("")}${
      adItems(st).length
        ? '<div class="tiny muted" style="margin-top:6px">Choose the Shape, the Gemstone and the Trait on each limb\'s own card under Gear.</div>'
        : ""
    }${short.length ? `<div class="warnline">The Sacrifices take all of their ${short.join(" and ")}.</div>` : ""}</div>`;
  },
  always: {
    mods(st) {
      return masteryOn(st, AD) && adOwn(st) ? [["AP", 1, AD + " (Mastery): Unequipped Arms or Legs only"]] : [];
    },
    sync(st) {
      if (adOwn(st) || (st.items || []).some(x => x.adPart)) adSync(st);
      else if (st.roll && st.roll.weapon) adNoWeapon(st);
    }
  }
});
// the picks on an Item lending the Soul (Endow, Gift): One Status Effect, and the limb when the Item could be on any
function adLentUI(st, it, m, b) {
  if (!adWearable(it)) return '<div class="warnline">Only Wearable Items can hold Armed & Dangerous.</div>';
  const spot = it.key ? itemSpot(it) : "";
  return `<div class="row" style="margin-top:4px"><div><label>Physical Status Effect</label>${sel(b + ".adS", [["", "— none —"]].concat(PHYS_ST.map(s => [s, s])), m.adS || "")}</div>${
    /^(Arms|Shoulders|Legs|Hips)$/.test(spot)
      ? ""
      : `<div><label>Equipped to</label>${sel(
          b + ".adL",
          [["", "— Arm or Leg —"]].concat(
            computeFor(st)
              .parts.filter(p => /Arm|Leg/.test(p.n))
              .map(p => [p.n, p.n])
          ),
          m.adL || ""
        )}</div>`
  }</div>`;
}
// a limb's own card under Gear: only what its Modifications ask for
const adCard = (o, i) =>
  `<div class="small muted" style="margin:4px 0">${o.paStop ? "Not working now (0 HP, or the Soul is torn out). " : ""}Chosen and paid for on ${esc(AD)}, under Build.</div>${gemCtl(o) || ""}${modPanel("items", i, o, false)}`;
