// ======================= TRACKERS =======================
// Per-character counters and resources (st.trk), hooks that run when a roll lands, marks / stacks on targets,
// free follow-up actions, traps on positions, Polarity Charges, minions and created items.
const TRK_DEF = [
  // [key, label, shown when the character has any of these, max]
  [
    "mj",
    "Milk Jugs (MJ)",
    ["Suckle", "Pasteurization", "Refresh", "Cold Storage", "White Armoury", "Creampuff", "Nurse"]
  ],
  ["loan", "Mana Loan owed", ["Mana Loan"], 10000],
  ["ammo", "Ammo", ["Ammo Run", "Trick Shot"]],
  ["med", "Medical Supplies", ["Prepared Aid", "Mobile Pharmacy"]],
  ["food", "Consumables", ["Brown Bagger", "Gourmet Chef"]],
  ["rite", "Stored Ritual Attacks", ["Ritual Channeling"]],
  ["tal_Minor", "Talismans · Minor", ["Talisman User"]],
  ["tal_Moderate", "Talismans · Moderate", ["Talisman User"]],
  ["tal_Major", "Talismans · Major", ["Talisman User"]],
  ["tal_Monumental", "Talismans · Monumental", ["Talisman User"]],
  ["tal_Magnificent", "Talismans · Magnificent", ["Talisman User"]]
];
const trk = st => st.trk || (st.trk = {});
const trkGet = (st, k) => trk(st)[k] | 0;
function trkAdd(st, k, n) {
  const T = trk(st);
  T[k] = Math.max(0, (T[k] | 0) + n);
  return T[k];
}
// ---- Milk: the Milk Jugs a character holds (trk mj) and whose Milk it is (trk mjBy: source id → MJ; shrinks with the pool when Milk
// is spent). milkStore records (Pressure Tank) take sprayed Milk first; otherwise only a gatherer (rule milkGather) keeps it.
// milkContact: Milk from src touches st (ingested: drunk) — the milk calls (Info Seducer; Unsullied Body guards the outside)
function mjGain(st, n, src) {
  if (!(n > 0)) return 0;
  trkAdd(st, "mj", n);
  if (src) {
    const B = (trk(st).mjBy = trk(st).mjBy || {});
    B[src] = (B[src] | 0) + n;
  }
  return n;
}
function mjBy(st) {
  const T = trk(st),
    B = T.mjBy || {};
  const tot = Object.values(B).reduce((a, b) => a + b, 0),
    mj = T.mj | 0;
  if (tot > mj) {
    for (const k in B) {
      B[k] = fl((B[k] * mj) / tot);
      if (!B[k]) delete B[k];
    }
  }
  return B;
}
// the Elementals in the Milk held (trk mjEl: source id → its Elementals, from Suckle): [value "source|Elemental", label]
function milkElems(st) {
  const B = mjBy(st),
    L = trk(st).mjEl || {};
  return Object.keys(L)
    .filter(s => (B[s] | 0) > 0)
    .flatMap(s =>
      L[s].map(n => [
        s + "|" + n,
        n + " (" + (tabOf(s) ? tabName(tabOf(s)) + "'s" : "Imbued") + " Milk, " + B[s] + " MJ)"
      ])
    );
}
// the Imbued Milk picked (v), if n MJ of it are held: {src, el}
function milkElPick(st, v, n) {
  if (!v || !milkElems(st).some(x => x[0] === v)) return null;
  const i = v.indexOf("|"),
    src = v.slice(0, i);
  return (mjBy(st)[src] | 0) >= n ? { src, el: v.slice(i + 1) } : null;
}
function mjSpend(st, n, src) {
  const B = mjBy(st);
  trkAdd(st, "mj", -n);
  if (src && B[src]) {
    B[src] = Math.max(0, B[src] - n);
    if (!B[src]) delete B[src];
  }
  mjBy(st);
}
function milkKeep(st, n, src) {
  if (!(n > 0)) return "";
  const s = REG_N ? regFirst("milkStore", st, n, src) : "";
  if (s) return s;
  if (regRule(st, "milkGather")) {
    mjGain(st, n, src);
    return "gathered";
  }
  return "";
}
function milkContact(st, src, ingested, mj) {
  if (!REG_N || !st || !src || st === src) return "";
  if (regFirst("milkGuard", st, src, !!ingested)) return "";
  const t = regJoin("", regFire("milk", st, src, !!ingested, mj));
  return t ? " · " + t : "";
} // " · …" or ""

// ---- when a roll lands (called from Accept with ST = the target): attacker-side gains and follow-ups
function onLanded(p, dealt) {
  const A = tabOf(p.fromId);
  if (!A || A === ST) return "";
  return (
    landedHooks(A, ST, p, dealt) +
    (p.type === "LEW" || p.type === "VIO" ? willingChance(A, p) + oprLanded(A, p) : "") +
    spRegain(A, dealt > 0 ? "dealt damage" : p.top ? "top-20 % Offensive Roll" : "") +
    (p.top ? coolTop(A) : "")
  );
}
// Orgasm Pleasure Reduction (Base Mechanics): at 1000 PP, a Successful Lewd or Violate Roll made with their Pussy or Ass reduces
// their PP by 800 ("allowing them to have an Orgasm without any negative effects": nothing dropped, no Orgasm prompt)
function oprLanded(A, p) {
  if (!["Pussy", "Ass"].includes(p.using) || (A.cur.pp | 0) < 1000) return "";
  const b = A.cur.pp;
  ppCut(A);
  A.orgasms = (A.orgasms | 0) + 1;
  return " · Orgasm Pleasure Reduction (" + tabName(A) + ", " + p.using + "): PP " + b + " → " + A.cur.pp;
}
// A = attacker, T = target (null when the target has no sheet: the single-sheet "Did it land?" prompt)
const LANDED_TRAITS = [
  "Tension Relief",
  "Excitement",
  "Mana Drip",
  "Life Drain",
  "Soul Absorption",
  "Weapon Mastery",
  "Beastly Desire",
  "Molester",
  "Double Cast",
  "Stylish Finisher",
  "Sadist"
];
// the attacker's landed and the target's struck calls
function landedHooks(A, T, p, dealt) {
  if (!REG_N) return "";
  return (
    regText(regFire("landed", A, T, p, dealt)) +
    (T ? regText(regFire("struck", T, A, p, dealt)) : "") +
    peOffer(A, T, p)
  );
}

// free follow-ups: End Turn turns "next" into "this turn"; a matching roll costs 0 AP and can't chain
function freeTurn(st) {
  st.cur.free = st.cur.freeNext || {};
  st.cur.freeNext = {};
  const L = Object.entries(st.cur.free).filter(([, n]) => n > 0);
  return L.length ? "Free actions: " + L.map(([k, n]) => n + " × " + (RNAME[k] || "Spell")).join(", ") : "";
}
function freeUse(key, spell) {
  const k = spell ? "SPELL" : key;
  const F = ST.cur.free || {};
  if ((F[k] | 0) > 0) {
    F[k]--;
    return true;
  }
  return false;
}

// ---- AP carried into the next turn (carryAP); Mana that runs short (coverMana); casting needs / uses up (castBlock / castPaid)
const carryAP = st => regReduce("carryAP", st, 0);
function loanCover(c) {
  return !!regFirst("coverMana", ST, c);
}
function talismanBlock(tier) {
  return regFirst("castBlock", ST, tier) || "";
}
function talismanUse(tier) {
  regFire("castPaid", ST, tier);
}

// ---- marks and stacks that other characters leave on this one
function stackFx(st, name, src, key, v, note) {
  const o = fxNamed(st, name);
  if (o) {
    o.mods[key] = (o.mods[key] | 0) + v;
    o.count = (o.count | 0) + 1;
    if (note) o.note = note(o);
    return o;
  }
  const e = addEffect(st, { name, src, mods: { [key]: v }, count: 1 });
  if (e && note) e.note = note(e);
  return e;
}
// semen they leave in whoever they penetrate (called when they ejaculate): their cumInto calls, then the receiver's semen.
// A Willing Ejaculation also costs the receiver Mana: Outside 25 (avoided with an Evasion Roll), Oral 50, Ass 100, Pussy 200 (semenGuard blocks it)
const CUM_AT = { Outside: 0, Oral: 1, Ass: 2, Pussy: 3 },
  CUM_MANA = [25, 50, 100, 200];
// CUM_X: the multiplier on the Cum penalties the current Ejaculation leaves (Glutton: ×2, boosted ½), read by the cumInto records
let CUM_X = 1;
// OVF: Overflow's ×2 for the current Ejaculation ("Certain Ball Secondary Effects are Doubled … This includes the Refractory Period
// Penalty"): set by cumHook, read by Purifying / Corrupting / Invigorating Cum, Extra Thick Load's Sticky Legs and refractoryTurns,
// back to 1 once the Refractory Period is set; the Outside and Funnel Gag prompts carry it
let OVF = 1;
// FERT_T: whoever the Semen reaches now (Zepar: its Mana Loss and the Balls' Bonuses and Penalties ×2 or ×½, not the Refractory Period)
let FERT_T = null;
const ovfX = v => Math.floor(v * OVF * fertX(FERT_T));
const cumX = v => Math.floor(v * CUM_X * fertX(FERT_T));
function cumHook(st, willing, cause) {
  if (dryEjac(st)) {
    delete st.cur.cumX;
    return " · Dry Ejaculation (Desertification): no Semen";
  }
  const out = [];
  let inside = 0;
  const gx = st.cur.cumX;
  delete st.cur.cumX;
  const ov = overflowTake(st); // Overflow: this Ejaculation's Semen Mana Loss and Cum effects doubled
  OVF = ov;
  if (ov > 1) out.push("Overflow: Semen Mana Loss and Cum effects doubled");
  if (gx && gx.refr) st.ejac.refrMin = gx.refr; // the refractory set after this Ejaculation is at least this long
  // voo: through a linked Voodoo Onahole (inside them whatever their own Penetration Stage)
  const into = (t, hole, voo) => {
    const gxx = gx && gx.t === TAB_ID(t) ? gx.x : 1,
      deep = voo || (t.pen[hole] | 0) > 0;
    CUM_X = gxx * ov;
    FERT_T = t;
    try {
      if (stillOn(t)) out.push(tabName(t) + ": Stillness (no Effects From Semen)");
      else out.push(...regFire("cumInto", st, t, hole).filter(x => typeof x === "string"));
    } finally {
      if (gxx !== 1) out.push("Glutton: Cum penalties ×" + gxx);
    }
    if (voo) out.push("transported inside " + tabName(t) + " (" + hole + ")");
    if ((willing || voo) && hole in CUM_AT && deep) {
      inside = 1;
      if (!regFirst("semenGuard", t, hole, st) && auto("sensMana")) {
        const m = Math.min(t.cur.mm | 0, cumX(CUM_MANA[CUM_AT[hole]]));
        t.cur.mm = (t.cur.mm | 0) - m;
        out.push(tabName(t) + " Mana −" + m + " (" + hole + ")");
      }
    }
    {
      const b = bcSemen(t, hole, st);
      if (b) out.push(tabName(t) + ": " + b);
    }
    if (hole === "Pussy" && deep && !stillOn(t) && !regFirst("semenGuard", t, hole, st)) out.push(impregCheck(t, st)); // Impregnation (actions-sens.js)
    CUM_X = 1;
    FERT_T = null;
  };
  TABS.forEach(t => {
    if (t === st) return;
    Object.entries(t.penBy || {}).forEach(([hole, b]) => {
      if (b && b.by === TAB_ID(st)) into(t, hole);
    });
  });
  {
    const v = vooInside(st);
    if (v) into(v[0], v[1], 1);
  }
  if (willing && !inside) {
    // Outside (ruling 2026-11-27): it lands on one Near Character of the ejaculator's choice, who loses 25 Mana unless their
    // Evasion Roll beats the roll that caused the Ejaculation (cause, carried by the Willing prompt's button)
    const near = TABS.filter(t => t !== st && rangeBetween(st, t) === "Near");
    if (near.length && st === ST) {
      prompt_(
        "Ejaculation Outside",
        "Who does it land on? They lose " + CUM_MANA[0] + " Mana unless their Evasion Roll beats " + (cause | 0) + ".",
        near
          .map(t => ({ label: tabName(t), fn: "ejacOutside", arg: TAB_ID(t) + "|" + (cause | 0) + "||" + ov }))
          .concat(
            regRule(st, "thickLegs")
              ? near
                  .filter(t => computeFor(t).parts.some(p => /Leg/.test(p.n)))
                  .map(t => ({
                    label: tabName(t) + " (on the Legs)",
                    fn: "ejacOutside",
                    arg: TAB_ID(t) + "|" + (cause | 0) + "|legs|" + ov
                  }))
              : []
          )
          .concat(
            near
              .filter(t => wornRule(t, "funnel"))
              .map(t => ({
                label: "Into " + tabName(t) + "'s Funnel Gag",
                fn: "ejacFunnel",
                arg: TAB_ID(t) + "|" + ov
              }))
          )
          .concat([{ label: "Nobody", fn: "none" }])
      );
      out.push("Outside: pick who it lands on");
    } else out.push("Outside: no one Near");
  }
  return out.length ? " · " + out.join(" · ") : "";
}
// Funnel Gag: the Wearer can intake Semen orally through the Funnel (from the ejaculator st): Oral, as if it was inside the Mouth
// (the cumInto calls, 50 Mana unless guarded, the receiver's semen calls); no Evasion Roll
function ejacFunnel(st, t, ov) {
  OVF = ov > 1 ? ov : 1;
  CUM_X = OVF;
  FERT_T = t;
  try {
    return ejacFunnelIn(st, t);
  } finally {
    FERT_T = null;
    OVF = CUM_X = 1;
  }
}
function ejacFunnelIn(st, t) {
  const g = wornRule(t, "funnel");
  if (!g) return tabName(t) + " wears no Funnel Gag";
  const out = stillOn(t)
    ? [tabName(t) + ": Stillness (no Effects From Semen)"]
    : regFire("cumInto", st, t, "Oral").filter(x => typeof x === "string");
  if (!regFirst("semenGuard", t, "Oral", st) && auto("sensMana")) {
    const m = Math.min(t.cur.mm | 0, cumX(CUM_MANA[CUM_AT.Oral]));
    t.cur.mm = (t.cur.mm | 0) - m;
    out.push(tabName(t) + " Mana −" + m + " (Oral, through the " + g + ")" + (OVF > 1 ? " (Overflow ×2)" : ""));
  } else out.push(tabName(t) + ": Semen swallowed through the " + g);
  const b = bcSemen(t, "Oral", st);
  if (b) out.push(tabName(t) + ": " + b);
  return out.join(" · ");
}
// an Outside Ejaculation landing on t (from the ejaculator st): an Evasion Roll that beats the causing roll avoids it
function ejacOutsideOn(st, t, cause, legs, ov) {
  OVF = ov > 1 ? ov : 1;
  CUM_X = OVF;
  FERT_T = t;
  try {
    return ejacOutsideIn(st, t, cause, legs);
  } finally {
    FERT_T = null;
    OVF = CUM_X = 1;
  }
}
function ejacOutsideIn(st, t, cause, legs) {
  const need = (cause | 0) + 1;
  if (rollCheck(t, "EVA", need, "Ejaculation Outside")) return tabName(t) + " Evaded the Semen";
  const out = [];
  if (legs && regRule(st, "thickLegs")) out.push(thickLoadLegs(st, t));
  if (!regFirst("semenGuard", t, "Outside", st) && auto("sensMana")) {
    const m = Math.min(t.cur.mm | 0, cumX(CUM_MANA[0]));
    t.cur.mm = (t.cur.mm | 0) - m;
    out.push(tabName(t) + " Mana −" + m + " (Outside)" + (OVF > 1 ? " (Overflow ×2)" : ""));
  } else out.push(tabName(t) + ": Semen landed Outside");
  const b = bcSemen(t, "Outside", st);
  if (b) out.push(tabName(t) + ": " + b);
  return out.join(" · ");
}

// ---- traps on a position (Devious Trap, Rune Trap): triggered when an opponent enters or leaves that group
function placeTrap(kind, info) {
  if (terrBuried(ST) > 1) {
    // Buried Surprise (reg/terrain.js)
    ["total", "str"].forEach(k => info[k] && (info[k] *= 2));
    if (info.shin === "Caltrops") info.ev = 100;
  }
  (ENC.traps = ENC.traps || []).push(
    Object.assign({ id: uid(), kind, owner: TAB_ID(ST), ownerName: tabName(ST), group: (groupOf(ST) || {}).id }, info)
  );
}
function trapCheck(st, fromG, toG) {
  const out = [];
  (ENC.traps = ENC.traps || []).slice().forEach(tr => {
    const O = tabOf(tr.owner);
    if (!O || O === st || (isAlly(O, st) && !tr.allies)) return;
    if (tr.devious && tr.launch && !regFirst("trapImmune", st, tr)) {
      const s = dtLaunch(st, tr, fromG, toG); // the Launcher: it reaches whoever becomes Far, whatever their Elevation
      if (s) return void out.push(s);
    }
    if (tr.group !== fromG && tr.group !== toG) return;
    if (tr.gooey) return; // the Gooey Trap stalls them at the Beginning of Every Turn (Sticky Goop's turnStart)
    // Floating, Airborne and Subsurface characters are Immune to the traps (Elevation Levels)
    if (regFirst("trapImmune", st, tr) || elevOf(st) !== "Grounded" || litAll()) return;
    if (tr.devious) {
      const s = dtSpring(st, tr); // made of Items: one Evasion Roll against every roll used (reg/physical.js)
      if (s) out.push(s);
      return;
    }
    if (tr.keep) tr.sprung = 1;
    else ENC.traps = ENC.traps.filter(x => x !== tr); // tr.keep: it stays on its Position
    if (tr.prison) {
      (st.incoming = st.incoming || []).push({
        id: uid(),
        fromId: tr.owner,
        from: tr.ownerName,
        type: "ATT",
        label: "P.R.I.S.O.N (Trap)",
        total: (st.id.type === "Enemy" ? -1 : 0) + ({ 0: 100, 1: 85, 2: 70, 4: 55, 8: 40, 16: 25 }[tr.w | 0] || 100),
        dmg: 0,
        part: "Main Body",
        def: ["EVA"],
        done: [],
        tried: [],
        landBy: tr.kind,
        prisonW: tr.w | 0,
        prisonId: tr.id
      });
      out.push("P.R.I.S.O.N triggered by " + tabName(st));
      return;
    }
    if (tr.shin) {
      (st.incoming = st.incoming || []).push({
        id: uid(),
        fromId: tr.owner,
        from: tr.ownerName,
        type: "ATT",
        label: tr.kind,
        total: st.id.type === "Enemy" ? tr.ev - 1 : tr.ev,
        dmg: 0,
        part: "Main Body",
        def: ["EVA"],
        done: [],
        tried: [],
        landBy: "Shinobi No Jutsu",
        shin: tr.shin
      });
      out.push(tr.kind + " sprung by " + tabName(st));
      return;
    }
    const P = {
      id: uid(),
      fromId: tr.owner,
      from: tr.ownerName,
      type: "ATT",
      label: tr.kind + (tr.tier ? " (" + tr.tier + ")" : ""),
      total: tr.total || 50,
      dmg: tr.dmg | 0,
      part: "Main Body",
      multiParts:
        tr.kind === "Rune Trap"
          ? tr.allParts
            ? computeFor(st).parts.map(x => x.n)
            : ["Main Body", "Left Leg", "Right Leg"]
          : null,
      done: [],
      tried: [],
      textSpell: tr.kind === "Devious Trap" ? "Devious Trap" : null
    };
    if (tr.cdef) Object.assign(P, { cdef: tr.cdef, sr: tr.cdef.name, cboCast: tr.cboCast }); // a Combo Spell's trap: its other Spell lands too
    if (tr.imbue && tr.imbue.length) {
      P.imbue = tr.imbue.slice();
      P.dmgPot = P.dmgPotBase = tr.dmg | 0;
      if (P.imbue.every(n => IMBUE[n] && IMBUE[n].corrupt)) P.dmg = 0; // Corrupted Elementals deal no damage
    }
    // an AOE trap: every opponent of its owner in the trap's group (and whoever set it off)
    const hit = tr.aoe
      ? [st].concat(
          ((ENC.groups.find(g => g.id === tr.group) || {}).members || [])
            .map(tabOf)
            .filter(t => t && t !== st && t !== O && !isAlly(O, t))
        )
      : [st];
    hit.forEach((t, j) =>
      (t.incoming = t.incoming || []).push(
        j
          ? Object.assign({}, P, {
              id: uid(),
              multiParts: tr.allParts ? computeFor(t).parts.map(x => x.n) : P.multiParts,
              done: [],
              tried: []
            })
          : P
      )
    );
    out.push(tr.kind + " triggered on " + tabName(st));
  });
  return out;
}

// ---- Polarity Charge: at most two Charges at once; results applied on the spot
function charged(st) {
  return (ENC.charges || []).find(c => c.t === TAB_ID(st));
}
// Lead Weight (rule chargeFixed) can't be Repelled or Attracted, but still Repels / Attracts others
const chargeFixed = x => regRule(x, "chargeFixed");
// two of the same Charge on two characters: they can't be in the same group. The other one, if it is in group g
function repelPartner(st, g) {
  const ch = ENC.charges || [];
  if (ch.length !== 2 || ch[0].sign !== ch[1].sign || !g || !g.members) return null;
  const me = ch.find(c => c.t === TAB_ID(st));
  if (!me) return null;
  const o = ch.find(c => c !== me);
  return o && g.members.includes(o.t) ? tabOf(o.t) : null;
}
// an Environment Charge of the same sign keeps its Position clear of them
const envRepels = (st, g) => {
  const ev = ENC.envCharge,
    c = charged(st);
  return !!(ev && g && ev.group === g.id && c && c.sign === ev.sign);
};
// a character's Charge ends (a hit, the same Charge again, a third target): the attraction ends and items stuck to them drop
function chargeDrop(id) {
  const c = (ENC.charges || []).find(x => x.t === id);
  if (!c) return "";
  ENC.charges = ENC.charges.filter(x => x !== c);
  const st = tabOf(id);
  if (!st) return "";
  [st].concat(ENC.charges.map(x => tabOf(x.t))).forEach(x => {
    const o = x && fxNamed(x, "Attracted");
    if (o) removeEffect(x, o.id);
  });
  const it = st.items.filter(o => o.stuck);
  it.forEach(o => {
    delete o.stuck;
    o.dropped = true;
  });
  return (
    tabName(st) +
    "'s Charge dispelled" +
    (it.length ? " (" + it.map(itemName).join(", ") + " drop" + (it.length > 1 ? "" : "s") + ")" : "")
  );
}
// the Environment Charge's pull or push on a charged character
function envReact(t) {
  const ev = ENC.envCharge,
    c = charged(t),
    g = ev && ENC.groups.find(x => x.id === ev.group);
  if (!c || !g || chargeFixed(t)) return "";
  if (c.sign === ev.sign ? groupOf(t) === g : groupOf(t) !== g) {
    const an = clawAnchor(t, "Polarity Charge");
    if (an) return an;
  }
  if (c.sign === ev.sign) {
    if (groupOf(t) === g) {
      placeIn(t, "new");
      return tabName(t) + " repelled from " + groupLabel(g);
    }
    return "";
  }
  if (groupOf(t) !== g) {
    placeIn(t, g.id);
    return tabName(t) + " pulled to " + groupLabel(g);
  }
  return "";
}
function chargeApply(t, sign, group) {
  ENC.charges = ENC.charges || [];
  const out = [];
  if (group) {
    const g = groupOf(t);
    const mem = g ? g.members.map(tabOf).filter(Boolean) : [t];
    mem.forEach(m => {
      const d = chargeDrop(TAB_ID(m));
      if (d) out.push(d);
    });
    mem
      .filter(m => !chargeFixed(m))
      .forEach(m => {
        if (groupOf(m) && groupOf(m).members.length > 1 && !clawAnchor(m, "Polarity Charge")) placeIn(m, "new");
      });
    return ["Group charged " + sign + ": everyone repels and scatters Far (Charge dispelled)"]
      .concat(mem.some(chargeFixed) ? ["Lead Weight stays put"] : [], out)
      .join(" · ");
  }
  const had = charged(t);
  if (had && had.sign === sign) return chargeDrop(TAB_ID(t)) + " (same Charge applied again)";
  if (had) chargeDrop(TAB_ID(t));
  else if (ENC.charges.length >= 2) {
    const d = chargeDrop(ENC.charges[0].t);
    if (!d) ENC.charges.shift();
    else out.push("previous: " + d);
  }
  ENC.charges.push({ t: TAB_ID(t), sign, by: TAB_ID(ST) });
  out.unshift(tabName(t) + " Charge " + sign);
  if (ENC.charges.length === 2) {
    const [a, b] = ENC.charges.map(c => tabOf(c.t));
    if (a && b) {
      if (ENC.charges[0].sign === ENC.charges[1].sign) {
        // in the same group: both are placed Far from everyone and the Charges are dispelled; apart: they can't come together
        if (groupOf(a) && groupOf(a) === groupOf(b)) {
          const fix = [a, b].filter(x => chargeFixed(x)),
            dug = [a, b].map(x => (fix.includes(x) ? "" : clawAnchor(x, "Polarity Charge")));
          [a, b].forEach((x, i) => !fix.includes(x) && !dug[i] && placeIn(x, "new"));
          out.push(...dug.filter(Boolean));
          out.push(
            "same Charges repel: " +
              ([a, b]
                .filter((x, i) => fix.includes(x) || !dug[i])
                .map(tabName)
                .join(" and ") || "no one") +
              " placed Far from everyone" +
              ([a, b].some(chargeFixed) ? " (Lead Weight stays put)" : ""),
            chargeDrop(TAB_ID(a)),
            chargeDrop(TAB_ID(b))
          );
        } else out.push("same Charges: they repel and can't share a group");
      } else {
        const dist = rangeBetween(a, b);
        // the one Charged last is pulled to the other; Lead Weight isn't moved, but pulls the other one to them
        const dug = [],
          held = x => {
            if (chargeFixed(x)) return true;
            const d = groupOf(a) !== groupOf(b) && clawAnchor(x, "Polarity Charge");
            if (d) dug.push(d);
            return !!d;
          };
        const mover = !held(b) ? b : !held(a) ? a : null,
          anchor = mover === b ? a : b;
        if (mover && groupOf(anchor) && groupOf(mover) !== groupOf(anchor)) placeIn(mover, groupOf(anchor).id);
        const stuck = [a, b].filter(x => !(isAlly(x, ST) && regFirst("chargeCushion", ST, x)));
        // "Characters with a Different Elevation will be forcibly given the Elevation Level of the Character they were Attracted to"
        if (mover && elevOf(mover) !== elevOf(anchor)) {
          const x = elevForce(mover, elevOf(anchor), "Polarity Charge");
          if (x) out.push(x);
        }
        [a, b].forEach(x => {
          const st1 = stuck.includes(x);
          addEffect(x, {
            name: "Attracted",
            src: tabName(ST),
            unique: 1,
            dis: st1 ? ["EVA"] : [],
            flags: st1 ? { noMove: 1, attracted: 1 } : { attracted: 1 },
            note:
              (st1 ? "Stuck to " : "Attracted to ") +
              tabName(x === a ? b : a) +
              (st1 ? "" : " (Polarity Cushion: not stuck, keeps Evasion)")
          });
        });
        out.push(
          mover
            ? "opposite Charges attract: " + tabName(mover) + " pulled to " + tabName(anchor)
            : "opposite Charges attract, but " +
                (dug.length ? "neither can be moved" : "both are Lead Weight: neither moves"),
          ...dug
        );
        out.push(...regFire("chargeAttract", ST, a, b, dist).filter(x => typeof x === "string"));
      }
    }
  }
  const ev = envReact(t);
  if (ev) out.push("Environment Charge: " + ev);
  return out.filter(Boolean).join(" · ");
}
function chargeClear() {
  (ENC.charges || []).slice().forEach(c => chargeDrop(c.t));
  ENC.charges = [];
}

// ---- created items and copies
const ITEM_KEY = n => (E.find(e => e.n === n) || {}).key;
// an Item given by a Characteristic or Trait is a Unique Item (o.unique: Item Proficiency's Unique category)
function giveItem(st, name, label, extra) {
  const k = ITEM_KEY(name);
  if (!k) return "";
  st.items.push(
    Object.assign(
      {
        id: uid(),
        key: k,
        tier: 0,
        tier2: 0,
        v: 0,
        k: {},
        c: {},
        on: true,
        eq: true,
        qty: 1,
        mods: [],
        label,
        unique: 1
      },
      extra || {}
    )
  );
  return label;
}
function copyTraitOptions(book, used) {
  const seen = new Map();
  TABS.filter(t => t !== ST).forEach(t =>
    t.traits.forEach(o => {
      const e = BYKEY[o.key];
      // Adoptive Muscle Memory: "as long as they qualify for its prerequisites and it has been used at least Once" (used: traitUsedBy)
      if (e && e.b === book && !hasName(ST, e.n) && !reqUnmet(ST, e) && (!used || traitUsedBy(t, e)))
        seen.set(e.key, e.n);
    })
  );
  return [...seen].map(([k, n]) => [k, n]);
}
function copyTrait(key, src) {
  {
    const keep = regReduce("copyKeep", ST, 0, src),
      old = ST.traits.filter(o => o.copied === src),
      drop = old.slice(0, Math.max(0, old.length - keep));
    ST.traits = ST.traits.filter(o => !drop.includes(o));
  }
  ST.traits.push({ id: uid(), key, tier: 0, tier2: 0, v: 0, k: {}, c: {}, on: true, copied: src, free: true });
  return BYKEY[key].n + " copied (" + src + ")";
}

// ---- Trackers card (Combat Dashboard)
function trackersHTML() {
  // one row per tracker, laid out like the Effects table: name (and what gives it), value, details
  const row = (name, src, val, det) =>
    `<tr><td><b>${esc(name)}</b>${src ? `<div class="tiny muted">${esc(src)}</div>` : ""}</td><td>${val}</td><td class="small">${det || ""}</td></tr>`;
  const rows = TRK_DEF.filter(([k, , need]) => need.some(n => hasName(ST, n)) || trkGet(ST, k)).map(
    ([k, l, need, mx]) =>
      row(
        l,
        need.filter(n => hasName(ST, n)).join(", "),
        num("trk." + k, trkGet(ST, k), "s", 'min="0"' + (mx ? ' max="' + mx + '"' : "")),
        mx ? "max " + mx : ""
      )
  );
  const acts = regFire("trackerUI", ST).filter(x => typeof x === "string");
  const F = ST.cur.free || {},
    N = ST.cur.freeNext || {};
  const fr = Object.entries(F)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => n + " free " + (RNAME[k] || "Spell") + " this turn")
    .concat(
      Object.entries(N)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => n + " free " + (RNAME[k] || "Spell") + " next turn")
    );
  const traps = (ENC.traps || [])
    .filter(t => t.owner === TAB_ID(ST))
    .map(t => t.kind + " on " + groupLabel(ENC.groups.find(g => g.id === t.group) || { id: "?" }));
  const ch = charged(ST);
  const any = rows.length || acts.length || fr.length || traps.length || ch;
  if (!any) return "";
  fr.forEach(x => rows.push(row("Free action", "", esc(x), "")));
  traps.forEach(x => rows.push(row("Trap", "", esc(x), "")));
  if (ch)
    rows.push(
      row(
        "Polarity Charge",
        "",
        `<b>${esc(ch.sign)}</b>`,
        `<button class="sm" data-a="chargeClear">Clear all Charges</button>`
      )
    );
  if (acts.length) rows.push(row("Actions", "", `<div class="flex">${acts.join("")}</div>`, ""));
  return `<div class="card"><h4>Trackers</h4><div class="tw"><table><tr><th>Tracker</th><th>Value</th><th>Details</th></tr>${rows.join("")}</table></div></div>`;
}

const TRK_ACT = {
  chargeClear() {
    chargeClear();
    log("Polarity Charge", "All Charges cleared");
    commit();
  }
};
