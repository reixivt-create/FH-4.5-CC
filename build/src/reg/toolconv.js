// ======================= TOOL CONVERSION (Soul) =======================
// "Characters can transform captured Opponents into powerful living Tools": the converter owns the Characteristic (its tier is the
// Method); the Opponent being converted carries the state, st.cur.conv = {m: Method, s: Stage 1–6 (6 = a Tool), by: the converter's
// tab, forms: [Tool Forms], hold: Medication's recovery (no advance until the Conversion is gone), self: 1 when Support Slut did it
// (no Method, m "")}. Each Stage's Penalty (the lower
// ones persist) is one effect on them, rebuilt by tcSync; a Tool has All Offensive, Barrier and Escape Rolls Disabled instead.
// Cures (Heat, Medication, Sanitize; Light, Exonerate, Form Transfer; Electricity, Degaussing, Hacking) are a row under Abilities
// for whoever can perform them; Short Rests lower an Incomplete Conversion one Stage, Long Rests remove it.
const TC_M = ["Parasitization", "Objectification", "Robotification"];
const TC_FORMS = {
  Parasitization: ["Healslut", "Perverse Palladium", "Seedbed", "Willing Tool"],
  Objectification: ["Healslut", "War Trophy", "Sentient Sex Doll", "Willing Tool"],
  Robotification: ["War Trophy", "Perverse Palladium", "Battery Bitch", "Willing Tool"]
};
const TC_ALL = [
  "Healslut",
  "War Trophy",
  "Perverse Palladium",
  "Seedbed",
  "Sentient Sex Doll",
  "Battery Bitch",
  "Willing Tool"
];
const tcOf = st => (st && st.cur && st.cur.conv) || null;
const tcSelf = st => !!tcOf(st) && !!tcOf(st).self;
const tcTool = st => !!tcOf(st) && tcOf(st).s >= 6;
const tcForm = (st, f) => tcTool(st) && (tcOf(st).forms || []).includes(f);
// the converter's Method (the Characteristic's tier)
const tcMethod = st => {
  const o = recOf(st, "Tool Conversion");
  return o && BYKEY[o.key] && BYKEY[o.key].n === "Tool Conversion" ? TC_M[o.tier | 0] || TC_M[0] : "";
};
// the Stage Penalties, the lower Stages' included
function tcFx(c) {
  const s = c.s,
    fx = { mods: {}, dice: {}, dis: [], flags: { tcFx: 1 } },
    say = [];
  if (s >= 6) {
    // a Willing Tool: "They retain their autonomy, allowing them to make Rolls"
    if ((c.forms || []).includes("Willing Tool")) say.push("a Willing Tool: keeps its autonomy (makes its own Rolls)");
    else {
      fx.dis = OFFR.concat(["ESC"]);
      fx.flags.tcTool = 1;
      say.push("a Tool: All Offensive, Barrier and Escape Rolls Disabled");
    }
    if ((c.forms || []).length) say.push("Form: " + c.forms.join(" + "));
    // Perverse Palladium: "Each one will Disable Any Height Characteristics they have" (tcCharOff)
    if ((c.forms || []).includes("Perverse Palladium")) {
      fx.flags.noHeight = 1;
      say.push("Height Characteristics Disabled");
    }
    // a shrunk Sentient Sex Doll: Mini and Super Mini; Equipped as a Bad Dildo, a Behemoth Main Cock (forced: Pussy Disabled or Dual Set)
    if ((c.forms || []).includes("Sentient Sex Doll") && c.ssd) {
      fx.flags.ssdShrink = 1;
      fx.grant = ["Mini", "Super Mini"];
      say.push("a Sentient Sex Doll: Mini, Super Mini");
      const d = c.ssd.dildo;
      if (d) {
        fx.flags.ssdCock = 1;
        fx.grant.push("Behemoth");
        if (d.forced && d.dual) fx.grant.push("Dual Set");
        else if (d.forced) fx.flags.noPussy = 1;
        say.push("a Bad Dildo: a Behemoth Cock" + (d.forced ? (d.dual ? " (Dual Set)" : " (Pussy Disabled)") : ""));
      }
    }
    return [fx, say];
  }
  if (c.m === "Parasitization") {
    if (s >= 1) ((fx.flags.tcSens = 1), say.push("Sensitivity Damage and Mana Loss doubled"));
    if (s >= 2) ((fx.mods["PD/"] = 2), (fx.mods["SD/"] = 2), say.push("Physical and Spell Damage halved"));
    if (s >= 3)
      (["EVA", "ESC", "STR"].forEach(k => (fx.dice[k] = 10)), say.push("Evasion, Escape and Struggle on d10"));
    if (s >= 4) ((fx.dice.OFF = 10), say.push("Offensive Rolls on d10"));
    if (s >= 5) ((fx.flags.tcAP1 = 1), say.push("AP reduced to 1"));
  } else if (c.m === "Objectification") {
    if (s >= 1) ((fx.flags.tcMove = 1), say.push("Movement AP doubled"));
    if (s >= 2) ((fx.flags.tcOffAP = 1), say.push("Offensive Roll AP doubled"));
    if (s >= 3) ((fx.flags.tcTraitAP = 1), say.push("1 AP to use a Trait"));
    if (s >= 4) ((fx.flags.rxAP = ["EVA", "ESC"]), say.push("1 AP for Evasion and Escape Rolls"));
    if (s >= 5) ((fx.flags.rxAP = ["EVA", "ESC", "STR", "RES"]), say.push("and for Struggle and Resistance Rolls"));
  } else {
    const f = Math.max(0, 1 - 0.2 * s);
    fx.mods["MM*"] = f;
    fx.mods["MR*"] = f;
    say.push("Max MM and MR −" + 20 * s + "%");
  }
  return [fx, say];
}
function tcSync(st) {
  if (tcSelf(st) && !hasName(st, "Support Slut")) delete st.cur.conv; // a Tool by Support Slut only while they have it
  const c = tcOf(st),
    old = fxList(st).find(e => e.flags && e.flags.tcFx);
  if (!c) {
    if (old) removeEffect(st, old.id);
    return;
  }
  const [fx, say] = tcFx(c),
    name = c.self ? "Willing Tool (Support Slut)" : c.s >= 6 ? "Tool (" + c.m + ")" : c.m + ": Stage " + c.s,
    note = say.join(" · ") + (c.hold ? " · recovering: can't advance" : "");
  if (old) {
    Object.assign(old, fx, { name, note });
    if (!fx.grant) delete old.grant; // the Characteristics a Form grants (Sentient Sex Doll)
  } else addEffect(st, Object.assign({ name, src: "Tool Conversion", note }, fx));
}
// Robotification: "Characters with Dedicated Warrior or Mundane are Immune. Likewise, Characters with 0 or Negative MR are Immune."
const tcImmune = (t, m) =>
  m === "Robotification" &&
  (hasName(t, "Dedicated Warrior") || hasName(t, "Mundane") || (computeFor(t).stats.MR | 0) <= 0);
// one exchange (A converting t with Method m): t advances a Stage
function tcAdvance(A, t, m, how) {
  if (!t || t === A || isAlly(t, A) || !m) return "";
  const c = tcOf(t);
  if (c && c.m !== m) return ""; // "Once Conversation has been started by one, the Opponent becomes Immune to the remaining two"
  if (!c && tcImmune(t, m)) return " · " + tabName(t) + " is immune to Robotification";
  // Ivermectin "Prevents and Removes Parasitization" (the Effect Chart): no advance while its effect lasts
  if (m === "Parasitization" && fxFlag(t, "paraBlock"))
    return " · " + tabName(t) + ": Ivermectin, the Parasitization can't advance";
  if (c && (c.s >= 6 || c.hold))
    return c.hold ? " · " + tabName(t) + ": recovering, the Parasitization can't advance" : "";
  const n = c ? c.s + 1 : 1;
  t.cur.conv = Object.assign(c || { m, by: TAB_ID(A), forms: [] }, { s: n });
  tcSync(t);
  if (n >= 6) {
    tcFormAsk(A, t);
    return " · " + m + " (" + how + "): " + tabName(t) + " is Converted into a Tool";
  }
  return " · " + m + " (" + how + "): " + tabName(t) + " to Stage " + n;
}
// the Forms the converter can give: the Method's (Refined Gold / Resonate: Any Tool Form regardless of the Method). Up to Two,
// "as long as Both Forms can be achieved with the Same Method"
const tcFormsFor = (A, m) => (resOn(A, "Tool Conversion") ? TC_ALL : TC_FORMS[m] || []);
function tcCombos(A, t) {
  const c = tcOf(t),
    L = tcFormsFor(A, c.m).filter(
      f => (f !== "Willing Tool" || tcWillingOK(A, t)) && !(f === "Seedbed" && hasName(t, "Mother Of A Thousand Young")) // Incompatible
    ),
    out = L.map(f => [f]);
  L.forEach((a, i) =>
    L.slice(i + 1).forEach(b => {
      if (resOn(A, "Tool Conversion") || TC_M.some(m => TC_FORMS[m].includes(a) && TC_FORMS[m].includes(b)))
        out.push([a, b]);
    })
  );
  return out;
}
function tcFormAsk(A, t) {
  if (A !== ST && !TABS.includes(A)) return;
  (A.prompts = A.prompts || []).push({
    id: uid(),
    title: "Tool Conversion: " + tabName(t),
    text: "Pick their Tool Form (up to Two Forms of the same Method).",
    btns: tcCombos(A, t)
      .map(f => ({ label: f.join(" + "), fn: "tcForms", arg: TAB_ID(t) + "|" + f.join("|") }))
      .concat([{ label: "Later (the Abilities row)", fn: "none" }])
  });
}
// ---- the converter's exchanges
function tcLanded(st, o, T, p) {
  const m = tcMethod(st);
  if (!T || !p) return "";
  if (
    m === "Robotification" &&
    ((p.type === "ATT" && !/^SPELL/.test(p.type) && !p.spell) || ["LEW", "VIO"].includes(p.type))
  )
    return tcAdvance(st, T, m, "Nanomachines");
  if (m === "Objectification" && p.type === "CUR") return tcAdvance(st, T, m, "Curse Roll");
  return "";
}
// Parasitization: "Having their Pussy Juices swallowed when making a Lewd Roll against Oral during an Orgasm" (their own Lewd
// Roll with the Pussy at the Oral zone) and "Orgasming while having a Cock or Tentacle inside their Pussy" (whoever is inside)
function tcOrgasm(st) {
  if (tcMethod(st) !== "Parasitization") return "";
  const out = [];
  const b = (st.penBy || {}).Pussy;
  if (b && (st.pen.Pussy | 0) > 0) out.push(tcAdvance(st, tabOf(b.by), "Parasitization", "Orgasm with them inside"));
  const R = st.roll || {};
  if (R.type === "LEW" && R.using === "Pussy" && /^O/.test(R.vsZone || ""))
    (typeof rollTargets === "function" ? rollTargets() : []).forEach(t =>
      out.push(tcAdvance(st, t, "Parasitization", "Pussy Juices swallowed"))
    );
  return out.join("");
}
// ---- Rests: "A Successful Short Rest will Lower them by One Stage. If done on Stage 1, this will Cancel the Conversion. A Long
// Rest will Completely Remove the Conversion." (an Incomplete one only)
function tcRest(st, kind) {
  const c = tcOf(st);
  if (!c || c.s >= 6) return "";
  if (/Long/i.test(kind) || c.s <= 1) {
    delete st.cur.conv;
    tcSync(st);
    return c.m + " removed";
  }
  c.s--;
  tcSync(st);
  return c.m + " lowered to Stage " + c.s;
}
// ---- the cures ("These cures can be used during an Incomplete Conversion as well")
function tcClear(t, how) {
  const c = tcOf(t);
  if (!c) return "";
  delete t.cur.conv;
  tcSync(t);
  return tabName(t) + ": " + (c.s >= 6 ? "Tool Form" : c.m) + " removed (" + how + ")";
}
// Medication (Ivermectin, the Anti-Parasite Concoction): a Tool goes back to Stage 4 and recovers (can't advance); an Incomplete
// Conversion drops Two Stages
function tcMedicate(t, how) {
  const c = tcOf(t);
  if (!c || c.m !== "Parasitization") return "";
  if (c.s >= 6) {
    Object.assign(c, { s: 4, hold: 1, forms: [] });
    tcSync(t);
    return " · " + tabName(t) + ": back to Stage 4 Parasitization, recovering (" + how + ")";
  }
  if (c.s <= 2) return " · " + tcClear(t, how);
  c.s -= 2;
  tcSync(t);
  return " · " + tabName(t) + ": Parasitization down to Stage " + c.s + " (" + how + ")";
}
// Elemental Immunity or Absorption against el
const tcElemSafe = (t, el) => {
  const L = regFire("elemTaken", t, el, { imbue: [el] }).filter(v => v && (v.x != null || v.up));
  return L.length > 0 && elemCombine(L).f === 0;
};
// owning an Elemental (Pure or Corrupted; Sacratus and Malignus have one form)
const tcElem = (st, el) => hasName(st, el) || hasName(st, el + ": Pure") || hasName(st, el + ": Corrupted");
const tcOwnsTrait = (st, g) => st.traits.some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === g);
// [key, label, AP, need a Method, fn(t)]
const TC_CURES = [
  [
    "heat",
    "Heat (Incendium, d100)",
    2,
    "Parasitization",
    st => tcElem(st, "Incendium"),
    t => {
      if (ST.cur.tcHeat === ST.cur.turn) return "Heat: once per Turn";
      ST.cur.tcHeat = ST.cur.turn;
      const r = rnd(100);
      if (r <= 40) return "Heat d100 = " + r + ": the Parasites survive";
      let x = "Heat d100 = " + r + ": " + tcClear(t, "Heat");
      if (r > 60) {
        if (tcElemSafe(t, "Incendium")) x += " · no Damage (Incendium Immunity / Absorption)";
        else {
          const tC = computeFor(t),
            d = fl(tC.maxOf("Main Body") / 2);
          t.hp["Main Body"] = Math.max(0, tC.hpOf("Main Body") - d);
          x += " · Main Body −" + d;
        }
      }
      return x;
    }
  ],
  [
    "conc",
    "Anti-Parasite Concoction (Apothecary; the Host just Orgasmed)",
    0,
    "Parasitization",
    st => hasName(st, "Apothecary"),
    t => {
      if (!t.cur.orgFresh) return "Needs fresh Sexual Fluids: the Host must have Orgasmed just now";
      delete t.cur.orgFresh;
      return tcMedicate(t, "Anti-Parasite Concoction").replace(/^ · /, "");
    }
  ],
  [
    "san",
    "Sanitize (a Sanitization Trait)",
    1,
    "Parasitization",
    st => tcOwnsTrait(st, "Sanitization"),
    t => {
      let x = tcClear(t, "Sanitize");
      if (t.cur.ate || unholy(t)) {
        addEffect(t, {
          name: "Nausea (Sanitize)",
          src: "Sanitize",
          turns: 5,
          mods: { "ALL/": 2 },
          note: "Extreme nausea and dizziness: All Rolls Halved"
        });
        x += " · nausea for 5 Turns (All Rolls Halved)";
      }
      return x;
    }
  ],
  [
    "light",
    "Light (Sacratus)",
    2,
    "Objectification",
    st => tcElem(st, "Sacratus"),
    t => {
      let x = tcClear(t, "Light");
      const k = computeFor(t).corr | 0;
      if (k > 0) {
        const tC = computeFor(t);
        tC.parts.forEach(p => (t.hp[p.n] = Math.max(0, tC.hpOf(p.n) - k)));
        x += " · burning: −" + k + " HP to All Body Parts (Positive Corruption)";
      }
      return x;
    }
  ],
  [
    "xfer",
    "Form Transfer (Malignus): onto the Target, after 1 Turn without Damage",
    1,
    "Objectification",
    st => tcElem(st, "Malignus"),
    (t, u) => {
      if (!u || u === t || tcOf(u)) return "Pick someone else to receive it (with no Conversion of their own)";
      ST.cur.tcXfer = { from: TAB_ID(t), to: TAB_ID(u), turn: ST.cur.turn };
      return (
        "Form Transfer begun: " +
        tabName(t) +
        " → " +
        tabName(u) +
        " (complete if " +
        tabName(ST) +
        " lasts 1 Turn without Damage)"
      );
    }
  ],
  [
    "zap",
    "Electricity (Fulgur, d100 against their Struggle)",
    2,
    "Robotification",
    st => tcElem(st, "Fulgur"),
    t => {
      if (tcElemSafe(t, "Fulgur")) return tcClear(t, "Electricity; no Roll: Fulgur Immunity / Absorption");
      const tC = computeFor(t),
        r = rnd(100),
        d = tC.dice.STR | 0,
        s = d && !tC.dice.disabled.has("STR") ? rnd(d) + ((tC.rolls.STR || {}).add | 0) : 0;
      let x = "Electricity d100 = " + r + " vs Struggle " + s + ": " + tcClear(t, "Electricity");
      if (s < r) {
        t.hp.Head = 0;
        if (!immuneTo(t, "Paralyzed"))
          t.status.push({ name: "Paralyzed", turns: (STATUS.Paralyzed || {}).turns ?? null });
        x += " · Paralyzed, Head to 0 HP";
      }
      return x;
    }
  ],
  [
    "hack",
    "Hacking (a Tech Savvy Trait): Shut Down for 1 Turn",
    1,
    "Robotification",
    st => tcOwnsTrait(st, "Tech Savvy"),
    t => {
      addEffect(t, {
        name: "Shut Down (Hacking)",
        src: "Hacking",
        turns: 1,
        dis: ROLLS.slice(),
        flags: { noAct: 1 },
        note: "No Actions for 1 Turn"
      });
      return tcClear(t, "Hacking") + " · Shut Down for 1 Turn";
    }
  ]
];
// the converted characters within reach of a cure, and what ST can do now: [key, label, AP, fn]
function tcActs(st) {
  const out = [],
    conv = TABS.filter(t => tcOf(t));
  if (!conv.length) return out;
  TC_CURES.forEach(([k, l, ap, m, can, fn]) => {
    if (!can(st)) return;
    conv
      .filter(t => tcOf(t).m === m)
      .forEach(t =>
        out.push([
          k + ":" + TAB_ID(t),
          l.replace(/^(\w+( \w+)?)/, "$1 on " + tabName(t)),
          ap,
          u => fn(t, u),
          k === "xfer"
        ])
      );
  });
  // Battery Bitch: feeding off her Mana instead of their own (the Draw source "bb", more.js)
  {
    const b = tcBBOf(st);
    if (b)
      out.push([
        "bbDraw",
        st.cur.draw === "bb"
          ? "Stop feeding off " + tabName(b) + "'s Mana"
          : "Feed off " + tabName(b) + "'s Mana (Battery Bitch) instead of your own",
        0,
        () => {
          if (st.cur.draw === "bb") {
            delete st.cur.draw;
            return "Mana from their own again";
          }
          st.cur.draw = "bb";
          return "Feeding off " + tabName(b) + "'s Mana (Battery Bitch)";
        }
      ]);
  }
  // Perverse Palladium: Equipping one (its Form picked then) and Unequipping it
  TABS.filter(t => t !== st && tcForm(t, "Perverse Palladium") && !tcPPWearer(t)).forEach(t =>
    ["shield", "armor"].forEach(f =>
      out.push([
        "ppEq:" + f + ":" + TAB_ID(t),
        "Equip " + tabName(t) + " as a " + PP_FORMS[f],
        0,
        () => tcPPEquip(st, t, f)
      ])
    )
  );
  (st.items || [])
    .filter(o => o.ppTab && tabOf(o.ppTab))
    .forEach(o =>
      out.push([
        "ppOff:" + o.ppTab,
        "Unequip " + tabName(tabOf(o.ppTab)) + " (" + TC_ITEM_FORMS[o.ppForm] + ")",
        0,
        () => tcPPOff(st, tabOf(o.ppTab))
      ])
    );
  // Sentient Sex Doll: a shrunk one Equipped as a Stretchable Onahole or a Bad Dildo (forced to have a Cock: Pussy Disabled or Dual Set)
  TABS.filter(t => t !== st && tcSSDReady(t) && !tcPPWearer(t)).forEach(t => {
    out.push([
      "ppEq:onahole:" + TAB_ID(t),
      "Equip " + tabName(t) + " as a Stretchable Onahole",
      0,
      () => tcPPEquip(st, t, "onahole")
    ]);
    if (tcHasCock(t))
      out.push([
        "ppEq:dildo:" + TAB_ID(t),
        "Equip " + tabName(t) + " as a Bad Dildo",
        0,
        () => tcPPEquip(st, t, "dildo")
      ]);
    else
      [
        ["", "Pussy Characteristics Disabled"],
        ["dual", "Dual Set"]
      ].forEach(([k, l]) =>
        out.push([
          "ppEq:dildo" + k + ":" + TAB_ID(t),
          "Equip " + tabName(t) + " as a Bad Dildo (a Behemoth Cock; " + l + ")",
          0,
          () => tcPPEquip(st, t, "dildo", !!k)
        ])
      );
  });
  // a Willing Seedbed: "Can give Birth whenever they want when Impregnated"
  if (tcForm(st, "Seedbed") && tcForm(st, "Willing Tool") && st.preg && st.preg.stage && st.preg.stage !== "B")
    out.push(["seedBirth", "Give Birth (Willing Seedbed)", 0, () => tcSeedBorn(st)]);
  // the converter: choosing the Form of a Tool of theirs
  conv
    .filter(t => tcTool(t) && tcOf(t).by === TAB_ID(st) && !(tcOf(t).forms || []).length)
    .forEach(t =>
      tcCombos(st, t).forEach(f =>
        out.push([
          "form:" + TAB_ID(t) + ":" + f.join("+"),
          tabName(t) + "'s Tool Form: " + f.join(" + "),
          0,
          () => tcSetForms(t, f)
        ])
      )
    );
  return out;
}
function tcSetForms(t, f) {
  const c = tcOf(t);
  if (!c || c.s < 6) return "";
  c.forms = f.slice(0, 2);
  tcSync(t);
  return tabName(t) + " becomes a " + c.forms.join(" + ");
}
const TC_ABILITY = {
  name: "Tool Conversion",
  open: () => tcActs(ST).length > 0,
  shown: () => tcActs(ST).length > 0,
  ui: () => {
    const L = tcActs(ST),
      xf = L.some(x => x[4]);
    return (
      sel(
        "",
        L.map(x => [x[0], x[1] + " (" + x[2] + " AP)"]),
        "",
        'class="abil-in" data-in="k" style="width:auto"'
      ) +
      (xf
        ? pickTab(
            TABS.filter(t => t !== ST),
            "who receives a Form Transfer"
          )
        : "")
    );
  },
  use: i => {
    const x = tcActs(ST).find(a => a[0] === i.k);
    if (!x) return false;
    const ap = inBattle() && auto("abilityCost") ? x[2] : 0;
    if (ST.cur.ap < ap) {
      note("Needs " + ap + " AP.");
      return false;
    }
    if (ap) ST.cur.ap -= ap;
    return x[3](tabOf(i.t)) + (ap ? " (" + ap + " AP)" : "");
  }
};
// Form Transfer: completes at the start of the initiator's next Turn unless they took Damage (a hurt call ends it)
function tcTurnStart(st, notes) {
  const x = st.cur.tcXfer;
  if (x && x.turn !== st.cur.turn) {
    delete st.cur.tcXfer;
    const t = tabOf(x.from),
      u = tabOf(x.to);
    if (t && u && tcOf(t) && !tcOf(u)) {
      u.cur.conv = tcOf(t);
      delete t.cur.conv;
      tcSync(t);
      tcSync(u);
      notes.push("Form Transfer: " + tabName(t) + "'s Conversion is now on " + tabName(u));
    }
  }
  // Seedbed: "On her Next Turn, she will attempt to give Birth" (once a Turn while the Seedbed pregnancy lasts)
  {
    const pg = st.preg;
    if (pg && pg.seed && pg.stage === 5 && !tcForm(st, "Willing Tool") && pg.seed.asked !== st.cur.turn) {
      pg.seed.asked = st.cur.turn;
      tcSeedAsk(st);
      notes.push("Seedbed: she attempts to give Birth (a Struggle Roll of 50+ delays it)");
    }
  }
  // Degaussing: "A Charge must be placed onto the Tool and allowed to Remain for 3 Consecutive Turns without being Removed"
  const c = tcOf(st);
  if (c && c.m === "Robotification") {
    if (charged(st)) {
      st.cur.tcDeg = (st.cur.tcDeg | 0) + 1;
      if (st.cur.tcDeg >= 3) {
        delete st.cur.tcDeg;
        notes.push(tcClear(st, "Degaussing: a Charge for 3 Consecutive Turns"));
      }
    } else delete st.cur.tcDeg;
  }
}
function tcHurt(st, p, part, d) {
  if (st.cur.tcXfer && d > 0) {
    delete st.cur.tcXfer;
    return "Form Transfer broken (Damage taken)";
  }
}
// ---- the Tool Forms (cur.conv.forms; "Up to Two Forms can be used at Once as long as Both Forms can be achieved with the Same
// Method"; Willing Tool counts as one of the Two)
// War Trophy and Perverse Palladium (Robotification Only) and Battery Bitch are Tech (EMP, Hacking, Virtual Illness, Code Swap,
// Gremlin, Tech Savvy): the Form it is, or ""
function tcTechForm(t, n) {
  if (!tcTool(t)) return "";
  return (
    ["War Trophy", "Perverse Palladium", "Battery Bitch"].find(
      f => (!n || f === n) && tcForm(t, f) && (f === "Battery Bitch" || tcOf(t).m === "Robotification")
    ) || ""
  );
}
// a Tool converted by Robotification (EMP Ray's 5 True Damage; Power Off / BSOD stop its rolls)
const tcRobot = t => tcTool(t) && tcOf(t).m === "Robotification";
// Willing Tool: "only obtainable by Heroines who have been converted by Heroine Fallen, turned into a Tool by a Character with
// Possessive, or Any Character with Support Slut"
const tcWillingOK = (A, t) =>
  (t.id.type === "Heroine" && !!t.conv && t.conv.src === "Heroine Fallen") ||
  hasName(A, "Possessive") ||
  hasName(t, "Support Slut");
// Healslut: "Anybody who forces them to make a Sensitivity Roll will be rewarded with HP and Mana ... Sexual Damage & Mana Loss
// x 10 = HP & Mana Restored. HP and Mana Gained is Doubled if the Healslut has Lewd Healing." A Willing Tool's: "All Near Allies
// receive Healing regardless if they have touched them" (and the one who forced it). Healing goes to the Main Body
function tcHealslut(st, by, dmg, mana) {
  if (!tcForm(st, "Healslut") || (dmg <= 0 && mana <= 0)) return "";
  const x = regRule(st, "lewdHealing") ? 20 : 10,
    A = by ? tabOf(by) : null,
    L = A && A !== st ? [A] : [];
  if (tcForm(st, "Willing Tool"))
    TABS.filter(t => t !== st && !L.includes(t) && isAlly(t, st) && rangeBetween(st, t) === "Near").forEach(t =>
      L.push(t)
    );
  if (!L.length) return "";
  const hp = fl(dmg * x),
    mm = fl(mana * x);
  L.forEach(t => {
    const c = computeFor(t),
      mp = c.parts.find(p => p.n === "Main Body") ? "Main Body" : "Head";
    t.hp[mp] = Math.min(c.maxOf(mp), c.hpOf(mp) + hp);
    t.cur.mm = Math.max(t.cur.mm | 0, Math.min(c.stats.MM, (t.cur.mm | 0) + mm));
  });
  return "Healslut: " + L.map(tabName).join(", ") + " +" + hp + " HP, +" + mm + " Mana (×" + x + ")";
}
// War Trophy: "Characters can force a War Trophy to Cast Spells against their will. The Spell Tier for what can be Cast is
// Determined by their Sensitivity Roll Result" (1~20 Minor ... 81~100 Magnificent). The one who forced the roll gets an effect
// (wtFrom, wtTier) that lists the War Trophy's Spells up to that Tier among their own (ownedTraitSpells); the War Trophy's Mana
// pays (manaPayer); "Rolls for Spells are done by the Character". A Willing Tool chooses and rolls it themselves
const tcWTTier = total => PK_NAMES[Math.min(4, Math.max(0, Math.ceil(total / 20) - 1))];
function tcWarTrophy(st, by, total) {
  if (!tcForm(st, "War Trophy")) return "";
  const tier = tcWTTier(total),
    willing = tcForm(st, "Willing Tool"),
    A = willing ? st : by ? tabOf(by) : null;
  if (!A) return "";
  const old = fxList(A).find(e => e.flags && e.flags.wtFrom === TAB_ID(st));
  if (old) removeEffect(A, old.id);
  addEffect(A, {
    name: "War Trophy: " + tabName(st) + " (up to " + tier + ")",
    src: "Tool Conversion",
    turns: 1,
    flags: Object.assign({ wtFrom: TAB_ID(st), wtTier: tier }, willing ? {} : { wtSpell: tcWTPole(st, tier) }),
    note: willing
      ? "A Spell of theirs up to " + tier + " is triggered: chosen and rolled by them"
      : "Cast one of " + tabName(st) + "'s Spells up to " + tier + " (its Mana), rolled by " + tabName(A)
  });
  return (
    "War Trophy: " +
    (willing ? tabName(st) + " can cast a Spell" : tabName(A) + " can make " + tabName(st) + " cast a Spell") +
    " up to " +
    tier
  );
}
// its Combat Spells (Polemokinesis) up to that Tier, as it would cast them: their Damage is the War Trophy's
const tcWTPole = (st, tier) =>
  regRule(st, "noCombatSpells")
    ? []
    : (computeFor(st).spell || []).filter(s => !s.wtBy && PK_NAMES.indexOf(s.tier) <= PK_NAMES.indexOf(tier));
// a character's Combat Spells with a War Trophy's among them: the Tiers they lack, and the ones they have too while roll.wtPole is ticked
const tcWTPoles = st =>
  fxList(st)
    .filter(e => e.flags && (e.flags.wtSpell || []).length && tabOf(e.flags.wtFrom))
    .flatMap(e => e.flags.wtSpell.map(s => Object.assign({}, s, { wtBy: e.flags.wtFrom })));
function tcWTSpells(st, own) {
  if (!st.temps || !st.temps.some(e => e.flags && e.flags.wtSpell)) return own;
  const L = tcWTPoles(st),
    first = regRule(st, "noCombatSpells") || (st.roll && st.roll.wtPole);
  return PK_NAMES.map(n => {
    const a = own.find(s => s.tier === n),
      b = L.find(s => s.tier === n);
    return first ? b || a : a || b;
  }).filter(Boolean);
}
// the tick beside the Spell type, when both can cast Combat Spells
const tcWTPick = st => {
  const L = tcWTPoles(st);
  return L.length
    ? `<div class="shrink"><label>&nbsp;</label>${chk("roll.wtPole", !!st.roll.wtPole, "Cast by " + tabName(tabOf(L[0].wtBy)) + " (War Trophy: its Mana and Damage) where both can")}</div>`
    : "";
};
// the War Trophies' Spell records a character can cast now (copies of theirs, with wtBy and wtTop, the highest Tier index)
function tcWTRecs(st) {
  const out = [];
  fxList(st)
    .filter(e => e.flags && e.flags.wtFrom && e.flags.wtFrom !== TAB_ID(st))
    .forEach(e => {
      const W = tabOf(e.flags.wtFrom),
        top = PK_NAMES.indexOf(e.flags.wtTier);
      if (!W) return;
      (W.traits || [])
        .filter(o => o.on !== false)
        .forEach(o => {
          const ts = traitSpell(o);
          if (ts && ts.tiers.some(t => PK_NAMES.indexOf(t) <= top))
            out.push(Object.assign({}, o, { wtBy: e.flags.wtFrom, wtTop: top }));
        });
    });
  return out;
}
// a War Trophy Spell's Tiers: only up to the one its Sensitivity Roll reached
const tcWTLimit = ts =>
  ts && ts.o && ts.o.wtBy ? Object.assign(ts, { tiers: ts.tiers.filter(t => PK_NAMES.indexOf(t) <= ts.o.wtTop) }) : ts;
// the War Trophy whose Spell the roll in hand is (it pays the Mana)
function tcWTPayer(st) {
  const t = (st && st.roll && st.roll.type) || "";
  if (t.startsWith("SPELL:") && (st.temps || []).some(e => e.flags && e.flags.wtSpell)) {
    const s = computeFor(st).spell.find(x => x.tier === t.slice(6));
    return s && s.wtBy ? tabOf(s.wtBy) : null;
  }
  if (!t.startsWith("TSPELL:")) return null;
  const o = tcWTRecs(st).find(x => x.id === t.slice(7));
  return o ? tabOf(o.wtBy) : null;
}
// cast: the War Trophy's effect on the caster is used up
function tcWTUsed(st, ts) {
  if (!ts || !ts.o || !ts.o.wtBy) return "";
  const e = fxList(st).find(x => x.flags && x.flags.wtFrom === ts.o.wtBy);
  if (e) removeEffect(st, e.id);
  if (st.roll) delete st.roll.wtPole;
  return " · War Trophy: cast by " + tabName(tabOf(ts.o.wtBy)) + " (its Mana)";
}
// Seedbed: "Any Character who Ejaculates inside her Pussy will immediately Impregnate her, placing her at Impregnation Stage 5 and
// forcing her to give Birth" (impregCheck calls this; preg.seed = {by, n: Struggle Rolls won}). "On her Next Turn, she will attempt
// to give Birth" (tcTurnStart)
function tcSeedbed(t, A) {
  statPreg(t);
  t.preg.stage = 5;
  t.preg.turn = 0;
  t.preg.delay = 1; // her own Birth (the Seedbed prompt), not the Turn limit's
  delete t.preg.due;
  t.preg.seed = { by: TAB_ID(A), n: 0 };
  if (!t.status.some(s => s.name === "Pregnant")) t.status.push({ name: "Pregnant", turns: null });
  lactCause(t, "Pregnancy");
  return (
    tabName(t) +
    ": Seedbed, Impregnated by " +
    tabName(A) +
    " at Stage 5" +
    (tcForm(t, "Willing Tool") ? " (gives Birth whenever she wants)" : " (she gives Birth on her Next Turn)")
  );
}
// "The Opponent, if she chooses, can make a Struggle Roll to delay the Birth. Challenging Rolls require a Roll Strength of 50 or
// Greater. This can be done Once per Turn. After succeeding the initial Struggle Roll, all following Rolls on each Turn will add a
// - 10 Modifier until the Opponent can no longer hold back. This Penalty is Cumulative."
function tcSeedAsk(st) {
  const s = st.preg.seed,
    pen = 10 * (s.n | 0);
  (st.prompts = st.prompts || []).push({
    id: uid(),
    title: "Seedbed: giving Birth",
    text:
      "She attempts to give Birth. A Struggle Roll of 50 or more" +
      (pen ? " (−" + pen + ")" : "") +
      " delays it until her next Turn.",
    btns: [
      { label: "Give Birth", fn: "tcSeedBirth", cls: "primary" },
      { label: "Struggle Roll (50+" + (pen ? ", −" + pen : "") + ")", fn: "tcSeedHold" }
    ]
  });
}
function tcSeedHold() {
  const s = ST.preg && ST.preg.seed;
  if (!s) return;
  if (s.turn === ST.cur.turn) {
    log("Seedbed", "One Struggle Roll per Turn");
    return;
  }
  s.turn = ST.cur.turn;
  const pen = 10 * (s.n | 0),
    r = rollTotal(ST, "STR"),
    tot = r.total - pen;
  if (tot >= 50) {
    s.n = (s.n | 0) + 1;
    log(
      "Seedbed",
      "Struggle " + tot + (pen ? " (−" + pen + ")" : "") + " ≥ 50: the Birth is delayed until her next Turn"
    );
    return;
  }
  log("Seedbed", "Struggle " + tot + (pen ? " (−" + pen + ")" : "") + " < 50: " + tcSeedBorn(ST));
}
// the Birth: "All Penalties will be removed upon giving birth, but they will suffer both Birthing Effects and Ahegao" (a Willing
// Tool: "will not suffer Any Birthing Effects or Ahegao"); "The baby will be a twisted abomination of either the Opponent or the
// Character that implanted her" (a prompt: which one)
function tcSeedBorn(t) {
  const s = t.preg.seed;
  delete t.preg.seed;
  delete t.preg.delay;
  let x;
  if (tcForm(t, "Willing Tool")) {
    t.preg.stage = 0;
    t.preg.turn = 0;
    delete t.preg.babies;
    t.status = t.status.filter(z => z.name !== "Pregnant");
    x = "she gives Birth (Willing Tool: no Birthing Effects or Ahegao)";
  } else {
    PROMPT_FN.birth();
    addStatus("Ahegao");
    x = "she gives Birth: Birthing Effects and Ahegao";
  }
  const A = s && tabOf(s.by);
  if (A)
    (t.prompts = t.prompts || []).push({
      id: uid(),
      title: "Seedbed: the Copy",
      text: "The baby is a twisted abomination: a Copy of her or of " + tabName(A) + ". Which one?",
      btns: [
        { label: "Of " + tabName(t), fn: "tcSeedCopy", arg: TAB_ID(t) + "|" + TAB_ID(A), cls: "primary" },
        { label: "Of " + tabName(A), fn: "tcSeedCopy", arg: TAB_ID(A) + "|" + TAB_ID(A) }
      ]
    });
  return x;
}
// "Its stats will be nearly identical to a Lowly Enemy with a few differences: 1 HP for All Body Parts. Only Bestial, Fantastical,
// Tentacle, and Idios Kosmos Characteristics possessed by their parents can be choosen. No Traits." A new Enemy tab Near her, on
// the implanter's side
const seedGroup = e =>
  !!e && (e.s === "Bestial" || e.s === "Fantastical" || e.g === "Tentacle" || e.g === "Idios Kosmos");
// why e can't be added to st by hand (the picker hides it, addEntry refuses it), or "": the twisted Copy's Characteristics and Traits,
// and a Sentient Sex Doll's Height ("It will be impossible to change their Height as long as they are in this Form")
function entryDeny(st, e) {
  if (!e || !st || !st.cur) return "";
  if (st.cur.seedKeys) {
    if (["Physical", "Magic", "BCTrait"].includes(e.b)) return "a Seedbed's Copy has No Traits";
    if ((e.b === "Body" || e.b === "Soul") && !st.cur.seedKeys.includes(e.key))
      return "a Seedbed's Copy can only have the Bestial, Fantastical, Tentacle and Idios Kosmos Characteristics its parents have";
  }
  if (e.n === "Mother Of A Thousand Young" && tcForm(st, "Seedbed")) return "Incompatible with Seedbed";
  return e.g === "Height" ? ssdHeight(st) : "";
}
const ssdHeight = st => (fxFlag(st, "ssdShrink") ? tabName(st) + "'s Height can't change: a Sentient Sex Doll" : "");
function tcSeedCopy(a) {
  const [mid, bid] = String(a).split("|"),
    M = tabOf(mid),
    B = tabOf(bid);
  if (!M) return;
  const m = newState();
  m.id.name = "Twisted Copy of " + tabName(M);
  m.id.type = "Enemy";
  m.enemy.cat = "Lowly";
  m.id.genitals = M.id.genitals;
  m.cur.seedCopy = TAB_ID(M);
  const P = TAB_ID(ST) === mid ? B : ST; // the other parent
  m.cur.seedKeys = [...new Set([M, P].filter(Boolean).flatMap(t => t.chars.map(o => o.key)))].filter(k =>
    seedGroup(BYKEY[k])
  );
  const s = spawnTab(m, ST, sideOf(B || ST));
  computeFor(s).parts.forEach(p => {
    s.hpMax[p.n] = 1;
    s.hp[p.n] = 1;
  });
  log(
    "Seedbed",
    tabName(s) +
      " is born: a Lowly Enemy, 1 HP on All Body Parts, No Traits; only the Bestial, Fantastical, Tentacle and Idios Kosmos Characteristics its parents have can be chosen"
  );
}
// Battery Bitch: "transforms them into an amazing Power Source for Any Character with the following: Metallic Frame, Cybernetics,
// Power Armor, Transformative Mech Suit, R.A.P.E. Characters can feed off their Mana to power their tech instead of using their
// Mana or Limited Mana Battery by reaching Stage 5 Penetration."
const tcBBTech = st =>
  [
    "Metallic Frame",
    "Cybernetics",
    "Transformative Mech Suit",
    "Refined Automatonic Pacification Equipment (R.A.P.E)"
  ].some(n => hasName(st, n)) || paPieces(st).length > 0;
// the Battery Bitch A Penetrates at Stage 5
function tcBBOf(A) {
  if (!A || !tcBBTech(A)) return null;
  for (const t of TABS) {
    if (t === A || !tcForm(t, "Battery Bitch")) continue;
    for (const h in t.penBy || {}) if (t.penBy[h] && t.penBy[h].by === TAB_ID(A) && (t.pen[h] | 0) >= 5) return t;
  }
  return null;
}
// a power source for Power Armor or the Mech Suit: that one, or a Willing Battery Bitch's own ("They can use their own Mana as a
// Power Source if they have Power Armor or Transformative Mech Suit")
const tcBBFor = A =>
  tcBBOf(A) ||
  (tcForm(A, "Battery Bitch") &&
  tcForm(A, "Willing Tool") &&
  (paPieces(A).length > 0 || hasName(A, "Transformative Mech Suit"))
    ? A
    : null);
// the Battery Bitch as the Mech's or Power Armor's power (o.pwr / cur.paPwr "bb"): shaped like a Gemstone Host's Special Gemstone
// (mechGem / paGem read and write A.mm, S.mm is the limit)
function tcBBGem(A) {
  const b = tcBBFor(A);
  if (!b) return null;
  return {
    bb: b,
    o: { on: true },
    S: { mm: computeFor(b).stats.MM | 0 },
    A: {
      od: 1,
      get mm() {
        return b.cur.mm | 0;
      },
      set mm(v) {
        if (b !== A && v < (b.cur.mm | 0)) tcBBDrain(b, A);
        b.cur.mm = Math.max(0, v | 0);
      }
    }
  };
}
// "every Offensive Roll or Spell that requires the spending of Mana will force the Battery Bitch to make a Non-Erotic Sensitivity
// Roll. The Size is Determined by the Spell Tier" (Non-Spell 10, Minor 25, Moderate 50, Major 75, Monumental 100; Magnificent
// 100 as well): a prompt on her, one per roll (the largest)
const TC_BB_DICE = { Minor: 25, Moderate: 50, Major: 75, Monumental: 100, Magnificent: 100 };
function tcBBDrain(b, A) {
  const t = (A.roll && A.roll.type) || "",
    ts = A === ST && t.startsWith("TSPELL:") ? curTraitSpell() : null,
    tier = t.startsWith("SPELL:") ? t.slice(6) : ts ? tsTier(ts) : "",
    d = TC_BB_DICE[tier] || 10,
    P = (b.prompts = b.prompts || []),
    old = P.find(p => p.tcBB);
  const txt = n => tabName(A) + " fed off your Mana: make a Non-Erotic Sensitivity Roll (d" + n + ").";
  if (old) {
    if (d > old.tcBB)
      Object.assign(old, {
        tcBB: d,
        text: txt(d),
        btns: [{ label: "Roll (d" + d + ")", fn: "tcBBSens", arg: d, cls: "primary" }]
      });
    return;
  }
  P.push({
    id: uid(),
    tcBB: d,
    title: "Battery Bitch",
    text: txt(d),
    btns: [{ label: "Roll (d" + d + ")", fn: "tcBBSens", arg: d, cls: "primary" }]
  });
}
// "Reaching Stage 5 Penetration will allow the Character to freely Change Positions with the Opponent attached to their body and
// will not release them from Penetration until Defeated"
const tcBBCarry = st => {
  const h = holdsOf(st);
  return !h.bind.length && h.pen.length > 0 && h.pen.every(x => x.stage >= 5 && tcForm(x.t, "Battery Bitch"));
};
function tcBBMoved(st) {
  if (!tcBBCarry(st)) return "";
  const L = holdsOf(st)
    .pen.map(x => x.t)
    .filter((t, i, a) => a.indexOf(t) === i && groupOf(t) !== groupOf(st));
  L.forEach(t => moveApply(t, groupOf(t), groupOf(st), "Near"));
  return L.length ? " · " + L.map(tabName).join(", ") + " carried along (Battery Bitch)" : "";
}
// Perverse Palladium: "There are Two Different Perverse Palladium Forms they can become ... transform them into an Unique Item. Their
// Weight is Determined by whether the Perverse Palladium has Feather or Lead Weight" (Feather 0, Lead 16, Neither 8). Whoever Equips
// one carries a Something of Note item {ppTab: the Tool's tab, ppForm: "shield" | "armor"} (Held / Wearable, no clothing layer);
// the Form is picked when it is Equipped. "Both forms can Negate Damage ... Max HP ÷ 5 = Damage Negation Dice Size" (the Main
// Body's Max HP; the Virus's ppNegOff Disables it). "While Equipped, Evasion is Disabled" (the wearer's; a Willing one Enables it)
const PP_FORMS = { shield: "Victim Shield", armor: "Living Armor" };
const tcPPItem = (A, f) =>
  ((A && A.items) || []).find(
    o =>
      o.ppTab &&
      PP_FORMS[o.ppForm] &&
      o.eq &&
      !o.dropped &&
      (!f || o.ppForm === f) &&
      tabOf(o.ppTab) &&
      tcForm(tabOf(o.ppTab), "Perverse Palladium")
  ) || null;
// "The Victim Shield cannot be used once it is Defeated" (the Living Armor as well)
const tcPPUse = (A, f) => {
  const o = tcPPItem(A, f);
  return o && !defeatedNow(tabOf(o.ppTab)) ? o : null;
};
const tcPPWilling = A => {
  const o = tcPPItem(A);
  return !!o && tcForm(tabOf(o.ppTab), "Willing Tool");
};
const tcPPWearer = t => TABS.find(A => A !== t && (A.items || []).some(o => o.ppTab === TAB_ID(t))) || null;
const tcPPWeight = t =>
  hasName(t, "Feather Weight") ? "Feathery" : hasName(t, "Lead Weight") ? "Leaden" : "Cumbersome";
const tcPPDie = t =>
  fxFlag(t, "ppNegOff") || dsPartOff(t, "Main Body") ? 0 : fl((computeFor(t).maxOf("Main Body") | 0) / 5);
function tcPPEquip(A, t, f, dual) {
  if (SSD_FORMS[f]) {
    if (!tcSSDReady(t) || tcPPWearer(t)) return "";
    giveItem(A, itemFor("other"), SSD_FORMS[f] + ": " + tabName(t), {
      ppTab: TAB_ID(t),
      ppForm: f,
      mode: "Held",
      wtype: "Sentient Sex Doll",
      wSet: "Light"
    });
    if (f === "dildo") tcOf(t).ssd.dildo = { forced: !tcHasCock(t), dual: !!dual };
    else delete tcOf(t).ssd.dildo;
    tcSync(t);
    return tabName(t) + " Equipped as a " + SSD_FORMS[f] + " (Weight 1)";
  }
  if (!tcForm(t, "Perverse Palladium") || tcPPWearer(t)) return "";
  if (f === "armor" && tcPPItem(A, "armor"))
    return "Only One Living Armor can be Equipped to the Main Body at one time";
  const n = itemFor("other");
  giveItem(A, n, PP_FORMS[f] + ": " + tabName(t), {
    ppTab: TAB_ID(t),
    ppForm: f,
    mode: f === "shield" ? "Held" : "Wearable",
    wtype: "Perverse Palladium",
    wSet: tcPPWeight(t)
  });
  return tabName(t) + " Equipped as a " + PP_FORMS[f] + " (Weight " + WEIGHTS[tcPPWeight(t)] + ")";
}
function tcPPOff(A, t) {
  const i = (A.items || []).findIndex(o => o.ppTab === TAB_ID(t));
  if (i < 0) return "";
  A.items.splice(i, 1);
  if (tcOf(t) && tcOf(t).ssd && tcOf(t).ssd.dildo) {
    delete tcOf(t).ssd.dildo;
    tcSync(t);
  }
  return tabName(t) + " Unequipped";
}
// an item whose Tool is gone or no longer a Perverse Palladium goes too
function tcPPSync(st) {
  if (!(st.items || []).some(o => o.ppTab)) return;
  st.items = st.items.filter(
    o =>
      !o.ppTab ||
      (tabOf(o.ppTab) &&
        (PP_FORMS[o.ppForm] ? tcForm(tabOf(o.ppTab), "Perverse Palladium") : tcSSDReady(tabOf(o.ppTab))))
  );
}
// its Damage Negation (Fulgur bypasses it) and what reaches the Tool's Main Body
function tcPPHit(t, p) {
  const fulg = (p.imbue || []).some(n => /^Fulgur/.test(n)),
    die = fulg || dsNoDN(p) ? 0 : tcPPDie(t),
    dn = die && dnOn() ? dnRoll("shield", die) : 0,
    d = Math.max(0, (p.dmg | 0) - dn),
    out = [];
  if (!fulg && tcPPDie(t)) {
    const was = ST;
    ST = t; // a Pointed Weapon Disables the Tool's own Main Body
    dsMeet(p, { part: "Main Body" });
    ST = was;
  }
  dsClash(p, dn);
  if (dn) out.push("Damage Negation d" + die + " = " + dn);
  if (fulg && tcPPDie(t)) out.push("Fulgur bypasses its Damage Negation");
  if (d > 0) out.push(hitTab(t, "Main Body", d));
  return { d, fulg, txt: out.join(", ") };
}
// Victim Shield: a Shield Roll (d100) against Any Offensive Roll (not a Curse, Rune Trap or Devious Trap, as the Shield). "All Physical
// and Spell Damage blocked or directed at the Victim Shield will always Target its Main Body"; the Limb takes a Quarter (Rounded Down) of
// what it took (Lower Arm Armor first; Fulgur: the full damage), dropped only at 0 HP on that Limb. "The Character Equipped with the
// Victim Shield can dictate what Body Parts are Targeted when blocking Lewd or Violate Rolls": the roll goes on to the Tool, and a
// prompt picks the part (Lewd) or the hole (Violate)
function tcPPShield(A, p) {
  const o = tcPPUse(A, "shield"),
    t = o && tabOf(o.ppTab);
  if (!t) return "";
  const nm = tabName(t) + " (Victim Shield)";
  if (p.type === "ATT" || p.type === "SPELL") {
    const h = tcPPHit(t, p),
      out = h.txt ? [h.txt] : [],
      q = h.fulg ? h.d : fl(h.d / 4);
    if (q > 0) {
      const { limb, lap } = shieldLimb(o);
      if (lap && armorAt(A, lap)) {
        HIT_FROM = p;
        let r;
        try {
          r = armorHit(p, lap, q);
        } finally {
          HIT_FROM = null;
        }
        out.push(q + " to " + lap + ": " + r.txt);
        if (r.body > 0 && limb) out.push(hitTab(A, limb, r.body));
      } else if (limb) out.push((h.fulg ? q : "¼ = " + q) + " to the " + limb + ": " + hitTab(A, limb, q));
      if (limb && (A.hp[limb] | 0) <= 0 && A.items.includes(o)) {
        o.eq = false;
        o.dropped = true;
        out.push("the Victim Shield is dropped");
      }
    }
    return "blocked with " + nm + (out.length ? ": " + out.join(", ") : "");
  }
  if (p.type === "LEW" || p.type === "VIO") {
    const tC = computeFor(t),
      q = Object.assign({}, p, {
        id: uid(),
        tried: [],
        done: [],
        cloth: null,
        item: null,
        label: p.label + " (blocked with " + tabName(A) + "'s Victim Shield)"
      });
    q.part = tC.parts.some(x => x.n === p.part) ? p.part : "Main Body";
    (t.incoming = t.incoming || []).push(q);
    const opts =
      p.type === "VIO"
        ? [
            ["O", "Oral"],
            ["P", "Pussy"],
            ["A", "Ass"]
          ]
        : tC.parts.map(x => [x.n, x.n]);
    (A.prompts = A.prompts || []).push({
      id: uid(),
      title: "Victim Shield",
      text:
        "Which of " +
        tabName(t) +
        "'s " +
        (p.type === "VIO" ? "holes" : "Body Parts") +
        " does " +
        p.from +
        "'s " +
        RNAME[p.type] +
        " Roll Target?",
      btns: opts.map(([v, l]) => ({ label: l, fn: "tcPPPart", arg: TAB_ID(t) + "|" + q.id + "|" + v }))
    });
    return "blocked with " + nm + ": the roll goes on to " + tabName(t);
  }
  return "blocked with " + nm;
}
// Living Armor: "It can only prevent Offensive Rolls from Targeting the Main Body of the Character who has it Equipped, but unlike
// traditional Armor, the Main Body will not receive Any Damage whatsoever whenever Living Armor itself is Damaged". Aimed at the Side,
// a roll in the Top Forty Percent avoids it; at the Back (Double AP), one not in the Bottom Twenty Percent. Any other roll that hits it
// goes on to the Tool's Main Body
// the Tool whose Living Armor this roll hits (null: it goes past)
function tcPPArmorOf(A, p) {
  if (!p || !(OFFR.includes(p.type) || p.type === "SPELL") || (p.part && p.part !== "Main Body") || p.multiParts)
    return null;
  const o = tcPPUse(A, "armor"),
    t = o && tabOf(o.ppTab);
  if (!t) return null;
  const pc = pctOf(p);
  if (p.laAim === "side" && pc > 0.6) return null;
  if (p.laAim === "back" && !(p.bot || pc <= 0.2)) return null;
  return t;
}
function tcPPArmor(A, p) {
  const t = tcPPArmorOf(A, p);
  if (!t) return "";
  const nm = tabName(t) + " (Living Armor)",
    aim = p.laAim ? " (aimed at the " + (p.laAim === "side" ? "Side" : "Back") + ")" : "";
  if (p.type === "ATT" || p.type === "SPELL") {
    const h = tcPPHit(t, p);
    return (
      p.from + "'s " + p.label + aim + " hits " + nm + (h.txt ? ": " + h.txt : "") + "; the Main Body takes no Damage"
    );
  }
  const q = Object.assign({}, p, {
    id: uid(),
    tried: [],
    done: [],
    cloth: null,
    item: null,
    part: "Main Body",
    label: p.label + " (hit " + tabName(A) + "'s Living Armor)"
  });
  (t.incoming = t.incoming || []).push(q);
  return p.from + "'s " + p.label + aim + " hits " + nm + ": the roll goes on to " + tabName(t);
}
// the attacker: where they aim at a Living Armor's wearer (roll.laAim)
const tcPPAimable = st => st === ST && rollTargets().some(t => t && t !== st && tcPPUse(t, "armor"));
function tcPPRollUI(st, rtype) {
  if (!(OFFR.includes(rtype) || /^SPELL/.test(rtype || "")) || !tcPPAimable(st)) return "";
  return `<div><label>Living Armor</label>${sel(
    "roll.laAim",
    [
      ["", "Front (hits the Living Armor)"],
      ["side", "Side (Top 40% avoids it)"],
      ["back", "Back (Double AP; not the Bottom 20%)"]
    ],
    st.roll.laAim || ""
  )}</div>`;
}
// "Any Limb Equipped with a Shield cannot be used to perform Offensive Rolls"
function tcPPBlock(st) {
  if (!OFFR.includes(st.roll.type)) return;
  const o = tcPPItem(st, "shield"),
    p = st.roll.part || "";
  if (o && p && o.slot && slotParts(o.slot).includes(p))
    return ["Victim Shield", "the " + p + " holds a Victim Shield: no Offensive Rolls with it"];
}
// a Willing Perverse Palladium: "Evasion Rolls are Enabled while Equipped. This will allow both themselves and the one who they are
// Equipped to to Evade if either Roll is successful": its own Evasion Roll, from its sheet
RX["Perverse Palladium: Evasion"] = {
  dodge: 1,
  has: () => {
    const o = tcPPUse(ST);
    return !!o && tcForm(tabOf(o.ppTab), "Willing Tool");
  },
  when: p =>
    (OFFR.includes(p.type) || p.type === "SPELL") &&
    !p.undodge &&
    !(p.tried || []).some(x => /^Perverse Palladium/.test(x)),
  label: "Perverse Palladium: Evasion",
  run: p => {
    const t = tabOf(tcPPUse(ST).ppTab),
      r = rollTotal(t, "EVA");
    if (r.total >= p.total)
      return { negate: 1, txt: tabName(t) + " Evades: d" + r.dice + " → " + r.total + " vs " + p.total };
    (p.tried = p.tried || []).push("Perverse Palladium " + r.total);
    return { txt: tabName(t) + "'s Evasion " + r.total + " vs " + p.total + ": failed" };
  }
};
RX["Victim Shield"] = {
  has: () => !!tcPPUse(ST, "shield"),
  when: p =>
    (OFFR.includes(p.type) || p.type === "SPELL") &&
    p.type !== "CUR" &&
    !["Rune Trap", "Devious Trap"].includes(p.sr) &&
    !(p.pierce && p.pierce.length) &&
    !p.noShield &&
    !(p.tried || []).some(x => /^Victim Shield/.test(x)),
  roll: "SHD",
  label: "Victim Shield (d100)",
  win: p => tcPPShield(ST, p)
};
// Sentient Sex Doll: "Initiated By Lewd or Violate Roll": the first Lewd or Violate Roll that lands on a Tool with the Form shrinks
// it (cur.conv.ssd): "changing their Height to Mini and giving them the Super Mini Secondary. Any Height Secondary that Requires
// Lanky, Statuesque, or Giant will be Disabled ... they will become an Unique Item" (an effect grant, tcFx / tcCharOff). Equipped
// like a Perverse Palladium, as a Stretchable Onahole or a Bad Dildo (Weight: Light, Held)
const SSD_FORMS = { onahole: "Stretchable Onahole", dildo: "Bad Dildo" };
const TC_ITEM_FORMS = Object.assign({}, PP_FORMS, SSD_FORMS);
const tcSSDReady = t => tcForm(t, "Sentient Sex Doll") && !!tcOf(t).ssd;
const tcSSDItem = (A, f) =>
  ((A && A.items) || []).find(
    o =>
      o.ppTab &&
      SSD_FORMS[o.ppForm] &&
      o.eq &&
      !o.dropped &&
      (!f || o.ppForm === f) &&
      tabOf(o.ppTab) &&
      tcSSDReady(tabOf(o.ppTab))
  ) || null;
// the doll as which item, on whoever has it Equipped
const tcSSDAs = t => {
  const A = tcPPWearer(t),
    o = A && (A.items || []).find(x => x.ppTab === TAB_ID(t));
  return o && SSD_FORMS[o.ppForm] ? o.ppForm : "";
};
const tcHasCock = t =>
  (t.chars || []).some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === "Cock" && BYKEY[o.key].s === "Main");
// the Characteristics the Forms Disable: Perverse Palladium "will Disable Any Height Characteristics they have"; a shrunk Sex Doll's
// Main Height (Mini comes from the grant) and the Height Secondaries that Require Lanky, Statuesque or Giant; a Bad Dildo's Main Cock
// ("its size changed to Behemoth") and, when it was forced to have one, its Pussy Characteristics (unless it took Dual Set)
function tcCharOff(st, e) {
  if (!st.temps || !st.temps.length) return false;
  if (e.g === "Height") {
    if (fxFlag(st, "noHeight")) return true;
    if (fxFlag(st, "ssdShrink"))
      return (e.s === "Main" && e.n !== "Mini") || /Lanky|Statuesque|Giant/.test(e.req || "");
  }
  if (e.g === "Cock" && e.s === "Main" && e.n !== "Behemoth" && fxFlag(st, "ssdCock")) return true;
  if (e.g === "Pussy" && fxFlag(st, "noPussy")) return true;
  return false;
}
function tcSSDShrink(t, A) {
  const c = tcOf(t);
  if (!c || c.s < 6 || !(c.forms || []).includes("Sentient Sex Doll") || c.ssd) return "";
  c.ssd = {};
  ["Embiggen", "Miniaturize"].forEach(n => fxNamed(t, n) && removeEffect(t, fxNamed(t, n).id)); // their Height is Mini now
  tcSync(t);
  return tabName(t) + " shrinks into a Sentient Sex Doll (Mini, Super Mini): an Unique Item now";
}
// the doll used for this roll (roll.ssdUse: the item's id)
const tcSSDUsed = st => {
  const id = st.roll && st.roll.ssdUse,
    o = id && (st.items || []).find(x => x.id === id && x.ppTab && SSD_FORMS[x.ppForm] && x.eq && !x.dropped);
  return o && tabOf(o.ppTab) && tcSSDReady(tabOf(o.ppTab)) ? o : null;
};
// "A Bonus to Lewd is gained when using them ... PP ÷ 4 = Lewd Bonus (Rounded Down)"
function tcSSDMods(st) {
  const o = st.roll && st.roll.type === "LEW" && tcSSDUsed(st);
  if (!o) return;
  const b = fl((tabOf(o.ppTab).cur.pp | 0) / 4);
  if (b) return [["LEW", b, "Sentient Sex Doll (" + tabName(tabOf(o.ppTab)) + "): PP ÷ 4"]];
}
const SSD_ZONES = [
  ["O", "Mouth"],
  ["P", "Pussy"],
  ["A", "Ass"],
  ["B", "Breasts"],
  ["N", "Nipples"],
  ["CK", "Cock"]
];
function tcSSDRollUI(st, rtype) {
  if (rtype !== "LEW" && rtype !== "VIO") return "";
  const L = (st.items || []).filter(o => o.ppTab && SSD_FORMS[o.ppForm] && o.eq && !o.dropped && tabOf(o.ppTab));
  if (!L.length) return "";
  // The doll cannot choose zones its character does not have. GK
  const o = tcSSDUsed(st),
    t = o && tabOf(o.ppTab),
    zones = SSD_ZONES.filter(([z]) => !t || zoneAvailable(t, z)),
    z =
      o && !(rtype === "VIO" && o.ppForm === "dildo")
        ? `<div><label>Its body part</label>${sel(
            "roll.ssdZone",
            rtype === "VIO" ? zones.slice(0, 3) : zones,
            zones.some(([zone]) => zone === st.roll.ssdZone) ? st.roll.ssdZone : zones[0][0]
          )}</div>`
        : "";
  return (
    `<div><label>Sex Doll</label>${sel(
      "roll.ssdUse",
      [["", "— not used —"]].concat(L.map(x => [x.id, SSD_FORMS[x.ppForm] + ": " + tabName(tabOf(x.ppTab))])),
      st.roll.ssdUse || ""
    )}</div>` + z
  );
}
// used with a Lewd Roll, "the Sex Doll [makes] Sensitivity Rolls depending on what Body Part is being used to pleasure others with";
// Violate with a Stretchable Onahole: the hole used; with a Bad Dildo: "Cock Sensitivity Rolls" (a prompt on the doll)
function tcSSDSent(st, key) {
  const o = (key === "LEW" || key === "VIO") && tcSSDUsed(st);
  if (!o) return "";
  const t = tabOf(o.ppTab),
    z = key === "VIO" && o.ppForm === "dildo" ? "CK" : st.roll.ssdZone || "P",
    zn = (/^[AEIOU]/.test(ZONENAME[z] || z) ? "an " : "a ") + (ZONENAME[z] || z);
  // Skip the prompt if a saved doll zone is unavailable. GK
  if (!zoneAvailable(t, z)) return tabName(t) + ": no Breasts";
  (t.prompts = t.prompts || []).push({
    id: uid(),
    title: "Sentient Sex Doll",
    text: tabName(st) + " used you for a " + RNAME[key] + " Roll: make " + zn + " Sensitivity Roll.",
    btns: [
      { label: (ZONENAME[z] || z) + " Sensitivity Roll", fn: "tcSSDSens", arg: z + "|" + TAB_ID(st), cls: "primary" }
    ]
  });
  return tabName(t) + " (" + SSD_FORMS[o.ppForm] + ") makes " + zn + " Sensitivity Roll";
}
// "Struggle Rolls against Violate are Disabled" (a Willing Sex Doll: "no longer Disabled")
const tcSSDChain = (st, L, p) =>
  p && p.type === "VIO" && tcSSDReady(st) && !tcForm(st, "Willing Tool") ? noStrChain(L) : L;
// a Stretchable Onahole: "Penetration of All Holes can reach Stage 6" (without the Top Twenty Percent)
const tcSSDDeep = t => tcSSDReady(t) && tcSSDAs(t) === "onahole";
// a Willing Sex Doll: "Sensitivity Damage inflicted on them during Penetration will also affect the Character who caused it"
function tcSSDEcho(st, by, dmg) {
  if (!(dmg > 0) || !tcSSDReady(st) || !tcForm(st, "Willing Tool")) return "";
  const A = by && tabOf(by);
  if (!A || A === st || !Object.values(st.pen || {}).some(v => (v | 0) > 0)) return "";
  return "Sentient Sex Doll (Willing): " + hitTab(A, "Main Body", dmg);
}
// the AP the Stage Penalties add
function tcAPCost(st, w, spell, ts) {
  if (fxFlag(st, "tcOffAP") && !spell && OFFR.includes(st.roll.type)) w *= 2;
  if (fxFlag(st, "tcTraitAP") && ts && ts.e && ["Physical", "Magic", "BCTrait"].includes(ts.e.b)) w = Math.max(w, 1);
  // Living Armor: "Offensive Rolls will Cost Double AP" aimed at the Back
  if (st.roll.laAim === "back" && (OFFR.includes(st.roll.type) || spell || ts) && tcPPAimable(st)) w *= 2;
  return w;
}
// Support Slut: "The Character is free to become a Tool for their Allies. This will give them access to becoming a Willing Tool and
// One Additional Tool Form": by themselves, in or out of battle, for 0 AP; any of the other Forms (no Method is named), changed or
// ended the same way. Not while an Opponent's Conversion is on them
const tcSelfForms = st =>
  TC_ALL.filter(f => f !== "Willing Tool" && !(f === "Seedbed" && hasName(st, "Mother Of A Thousand Young")));
function tcSelfSet(st, k) {
  const c = tcOf(st);
  if (c && !c.self) return "";
  const A = tcPPWearer(st),
    off = k === "stop" || !c || !c.forms.includes(k);
  if (c && off && A) tcPPOff(A, st); // Equipped as an Item: the Form it was goes
  if (k === "stop") {
    if (!c) return "";
    delete st.cur.conv;
    tcSync(st);
    return tabName(st) + " is no longer a Tool";
  }
  if (k !== "alone" && !tcSelfForms(st).includes(k)) return "";
  if (c && !off) return tabName(st) + " is already a " + c.forms.join(" + ");
  st.cur.conv = { m: "", s: 6, by: TAB_ID(st), self: 1, forms: k === "alone" ? ["Willing Tool"] : [k, "Willing Tool"] };
  tcSync(st);
  return tabName(st) + " becomes a " + st.cur.conv.forms.join(" + ") + " for their Allies";
}
// the same choice on the Build page, as cards: under Identity and in Support Slut's own row. A Tool an Opponent converted is told
const TC_SUB = {
  "Healslut": "heals Allies from Sensitivity Rolls",
  "War Trophy": "Spells triggered by Sensitivity Rolls",
  "Perverse Palladium": "an Ally's Shield or Living Armor",
  "Seedbed": "Impregnated at once, gives Birth at will",
  "Sentient Sex Doll": "shrinks after a Lewd or Violate Roll",
  "Battery Bitch": "powers an Ally's tech"
};
function tcBuildUI(st) {
  const c = tcOf(st);
  if (c && !c.self)
    return `<div class="small muted">${esc(c.s >= 6 ? "Converted into a Tool (" + c.m + ")" + (c.forms.length ? ": " + c.forms.join(" + ") : "") : c.m + ": Stage " + c.s)} · by an Opponent's Tool Conversion</div>`;
  if (!hasName(st, "Support Slut")) return "";
  const now = !c ? "stop" : c.forms.find(f => f !== "Willing Tool") || "alone",
    chip = ([k, n, s]) =>
      `<button class="bbch ${k === now ? "on" : ""}" data-a="tcSelfPick" data-v="${esc(k)}" aria-pressed="${k === now}"><b>${esc(n)}</b><span>${esc(s)}</span></button>`;
  return `<div class="bbchips" role="group" aria-label="Tool state">${[
    ["stop", "Not a Tool", "their usual self"],
    ["alone", "Willing Tool", "no additional Form"]
  ]
    .concat(tcSelfForms(st).map(f => [f, f, TC_SUB[f]]))
    .map(chip)
    .join("")}</div>`;
}
// under Identity (beta-build.js): only for a character with Support Slut or under a Conversion
function tcBuildRow(st) {
  const h = tcBuildUI(st);
  return h
    ? `<div class="bblbl">Tool state${tcOf(st) && !tcSelf(st) ? "" : ' <span class="muted">· Support Slut: a Willing Tool with one additional Form</span>'}</div>${h}`
    : "";
}
REG("Support Slut", {
  entryUI: (st, o, list) => (list === "chars" ? tcBuildUI(st) : ""),
  actions: {
    tcSelfPick(el) {
      const c = tcOf(ST),
        k = el.dataset.v;
      if (k === "stop" ? !c : c && c.self && (k === "alone" ? c.forms.length === 1 : c.forms.includes(k))) return; // already so
      useAbility("Support Slut", { k });
    }
  },
  ability: {
    name: "Become a Tool (Support Slut)",
    ok: () => {
      const c = tcOf(ST);
      return c && !c.self
        ? c.s >= 6
          ? "Already converted into a Tool"
          : "Being converted: " + c.m + " Stage " + c.s
        : "";
    },
    ui: () => {
      const c = tcSelf(ST) ? tcOf(ST) : null;
      return sel(
        "",
        (c ? [["stop", "Stop being a Tool"]] : [])
          .concat(tcSelfForms(ST).map(f => [f, "Willing Tool + " + f]))
          .concat([["alone", "Willing Tool only"]]),
        "",
        'class="abil-in" data-in="k" style="width:auto" aria-label="Tool Form"'
      );
    },
    use: i => tcSelfSet(ST, i.k) || false
  }
});
REG("Tool Conversion", {
  order: 40,
  orders: { "always.sync": 40, "always.turnStart": 40 },
  ability: TC_ABILITY,
  landed: tcLanded,
  cumInto: (st, o, t, hole) =>
    tcMethod(st) === "Parasitization"
      ? tcAdvance(st, t, "Parasitization", "Ejaculation, " + hole).replace(/^ · /, "")
      : "",
  feedMilk: (st, o, t) =>
    tcMethod(st) === "Parasitization" ? tcAdvance(st, t, "Parasitization", "Milk").replace(/^ · /, "") : "",
  orgasmed: st => tcOrgasm(st).replace(/^ · /, ""),
  prompts: {
    tcForms(a) {
      const [tid, ...f] = String(a).split("|"),
        t = tabOf(tid);
      if (t) log("Tool Conversion", tcSetForms(t, f));
      commit();
    },
    tcSeedBirth() {
      if (ST.preg && ST.preg.seed) log("Seedbed", tcSeedBorn(ST));
      commit();
    },
    tcSeedHold() {
      tcSeedHold();
      commit();
    },
    tcSeedCopy(a) {
      tcSeedCopy(a);
      commit();
    },
    tcPPPart(a) {
      const [tid, qid, v] = String(a).split("|"),
        t = tabOf(tid),
        q = t && (t.incoming || []).find(x => x.id === qid);
      if (q) {
        if (q.type === "VIO") q.zone = v;
        else q.part = v;
        log(
          "Victim Shield",
          q.from +
            "'s " +
            RNAME[q.type] +
            " Roll Targets " +
            tabName(t) +
            "'s " +
            (q.type === "VIO" ? { O: "Mouth", P: "Pussy", A: "Ass" }[v] : v)
        );
      }
      commit();
    },
    tcSSDSens(a) {
      const [z, by] = String(a).split("|");
      const keep = ST.cur.sensFrom;
      if (by) ST.cur.sensFrom = by;
      const x = sensAs(ST, z || "P", 0, "Sentient Sex Doll");
      ST.cur.sensFrom = keep;
      log("Sentient Sex Doll", x);
      commit();
    },
    tcBBSens(d) {
      const R = ST.roll,
        keep = { sovr: R.sovr, sovrD: R.sovrD };
      R.sovr = true;
      R.sovrD = +d || 10;
      const x = sensAs(ST, "NE", 0, "Battery Bitch");
      Object.assign(R, keep);
      log("Battery Bitch", "Non-Erotic Sensitivity Roll (d" + (+d || 10) + ") · " + x);
      commit();
    }
  },
  always: {
    sync: st => {
      tcSync(st);
      tcPPSync(st);
    },
    rollUI: (st, rtype) => tcPPRollUI(st, rtype) + tcSSDRollUI(st, rtype),
    mods: tcSSDMods,
    chain: tcSSDChain,
    offensiveRoll: (st, key) => tcSSDSent(st, key) || undefined,
    struck: (st, A, p) => (p && (p.type === "LEW" || p.type === "VIO") ? tcSSDShrink(st, A) || undefined : undefined),
    block: tcPPBlock,
    turnStart: tcTurnStart,
    hurt: tcHurt,
    rest: (st, kind) => {
      delete st.cur.ate;
      return tcRest(st, kind) || undefined;
    },
    orgasmed: st => {
      if (tcOf(st) && tcOf(st).m === "Parasitization") st.cur.orgFresh = 1; // fresh Sexual Fluids until their Turn ends (the Anti-Parasite Concoction)
    },
    turnEnd: st => {
      if (st.cur.orgFresh) delete st.cur.orgFresh;
    },
    apCost: tcAPCost,
    moveCost: (st, w) => (fxFlag(st, "tcMove") ? w * 2 : w),
    caps: (st, C0) => {
      if (fxFlag(st, "tcAP1")) C0.stats.AP = Math.min(C0.stats.AP | 0, 1);
    },
    dice: (st, D) => {
      if (fxFlag(st, "tcTool") && D.BAR) {
        D.BAR = 0;
        D.why.tcTool = "a Tool: Barrier Rolls Disabled";
      }
      // Virtual Illness on a War Trophy: "Sensitivity Rolls are locked to a 10 Sided Dice regardless of their PP"
      // Perverse Palladium: "While Equipped, Evasion is Disabled" (a Willing one: Enabled)
      if (D.EVA && tcPPItem(st) && !tcPPWilling(st)) {
        D.disabled.add("EVA");
        D.why.ppEva = "Perverse Palladium Equipped: Evasion Disabled";
      }
      if (fxFlag(st, "sensD10") && D.SEN) {
        D.SEN = 10;
        D.why.sensD10 = "Virus (War Trophy): Sensitivity on d10";
      }
    },
    // Battery Bitch: Stage 5 Penetration "will not release them from Penetration until Defeated"
    releaseBlock: (t, hole, A) =>
      tcForm(t, "Battery Bitch") &&
      A &&
      (t.pen[hole] | 0) >= 5 &&
      t.penBy &&
      t.penBy[hole] &&
      t.penBy[hole].by === TAB_ID(A) &&
      !defeatedNow(t) &&
      !defeatedNow(A)
        ? "Battery Bitch: held at Stage 5 Penetration until Defeated"
        : ""
  }
});
