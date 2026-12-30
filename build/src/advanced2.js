// ---------------------------------------------------------------- GEMSTONE HOST
// Form comes from the entry's tier (0 Devil's Blessing, 1 Power Core). Damage bonus, Curse vulnerability and lust-check
// strength scale with the Pleasure tier (pptier: 0 / 1–199 / 200–399 / 400–599 / 600–799 / 800+).
const GEM = {
  "Devil’s Blessing": { od: 5, mm: 100, mr: 10, up: { OD: 5, MM: 100, MR: 10 }, dmg: 8, curse: 10 },
  "Power Core": { od: 10, mm: 50, mr: 5, up: { OD: 10, MM: 50, MR: 5 }, dmg: 4, curse: 5 }
};
const GEM_PARTS = [
  ["Head", "Head"],
  ["Tongue", "Head"],
  ["Shoulders", "Shoulders"],
  ["Right Upper Arm", "R Upper Arm"],
  ["Right Lower Arm", "R Lower Arm"],
  ["Left Upper Arm", "L Upper Arm"],
  ["Left Lower Arm", "L Lower Arm"],
  ["Chest", "Chest"],
  ["Breast", "Chest"],
  ["Stomach", "Stomach"],
  ["Genitalia", "Genitalia"],
  ["Ass", "Ass"],
  ["Hips", "Hips"],
  ["Right Upper Leg", "R Upper Leg"],
  ["Right Lower Leg", "R Lower Leg"],
  ["Left Upper Leg", "L Upper Leg"],
  ["Left Lower Leg", "L Lower Leg"]
];
const PP_RANGES = ["0 PP", "1–199 PP", "200–399 PP", "400–599 PP", "600–799 PP", "800+ PP"];
const hasMain = (st, g) =>
  st.chars.some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === g && BYKEY[o.key].s === "Main");
function gemForm(o, e) {
  return (tierOf(e, o, 1) || ["Devil’s Blessing"])[0];
}
function gemStats(o, e) {
  const A = advOf(o, e),
    G = GEM[gemForm(o, e)];
  const lvl = 1 + fl((A.ep | 0) / 100);
  const s = { lvl, od: G.od, mm: G.mm, mr: G.mr };
  for (let L = 2; L <= lvl; L++) {
    const u = (A.ups || {})[L];
    if (u) s[u.toLowerCase()] += G.up[u];
  }
  return s;
}
function gemState(st) {
  const o = advChar(st, "Gemstone Host");
  if (!o) return null;
  const e = BYKEY[o.key];
  const A = advOf(o, e);
  const S = gemStats(o, e);
  if (A.od == null) A.od = S.od;
  if (A.mm == null) A.mm = S.mm;
  return { o, e, A, S, form: gemForm(o, e) };
}
function gemHost(st, A) {
  const w = hasMain(st, "Womb"),
    b = hasMain(st, "Balls");
  if (w && b) return A.host === "Balls" ? "Balls" : "Womb";
  return b ? "Balls" : "Womb";
}
function gemLustStr(st, A, t) {
  return (gemHost(st, A) === "Balls" ? 30 : 15) * t;
}
function gemStoredMana(st) {
  const g = gemState(st);
  return g && g.A.od > 0 ? Math.max(0, g.A.mm | 0) : 0;
}
// Mana loss drains the gemstone first; returns what is left for the character
function gemDrain(n) {
  const g = gemState(ST);
  if (!g || g.A.od <= 0 || !n) return n;
  const take = Math.min(g.A.mm | 0, n);
  g.A.mm -= take;
  return n - take;
}
// Power Core: sexual damage from Pussy penetration stage 5–6 hits its OD instead of the Main Body (overflow still blocked)
function gemAbsorb(dmg, zone) {
  const g = gemState(ST);
  if (!g || g.form !== "Power Core" || g.A.od <= 0 || zone !== "P" || (ST.pen.Pussy | 0) < 5) return null;
  const b = g.A.od;
  g.A.od = Math.max(0, b - dmg);
  if (!g.A.od) g.A.mm = 0;
  return "Power Core absorbed " + dmg + " (OD " + b + "→" + g.A.od + (g.A.od ? "" : ", broken") + ")";
}
function gemTurn(notes) {
  const g = gemState(ST);
  if (!g || g.o.on === false || g.A.od <= 0) return;
  const r = g.S.mr;
  if (g.A.mrTo === "char") {
    const b = ST.cur.mm;
    ST.cur.mm = Math.min(Math.max(C.stats.MM, ST.cur.mm), ST.cur.mm + r);
    notes.push("Gemstone MR → character Mana " + b + "→" + ST.cur.mm);
  } else {
    const b = g.A.mm | 0;
    g.A.mm = Math.min(g.S.mm, b + r);
    notes.push("Gemstone Mana " + b + "→" + g.A.mm);
  }
}
function gemLustPrompt(reason) {
  const g = gemState(ST);
  if (!g || g.o.on === false || g.form !== "Devil’s Blessing") return;
  const t = pptier(ST.cur.pp),
    s = gemLustStr(ST, g.A, t);
  if (!s) return;
  prompt_(
    "Gemstone lust check",
    "Devil’s Blessing (" +
      reason +
      "): make a Resistance Roll of at least " +
      s +
      ". Failing makes the character lose all reason to their lust (submit, rape friend or foe, or spend the whole turn masturbating).",
    [
      { label: "Roll Resistance", fn: "gemLust", arg: s, cls: "primary" },
      { label: "Passed", fn: "gemPass" },
      { label: "Failed", fn: "gemFail" }
    ]
  );
}
function advHooks() {
  const g = gemState(ST);
  if (!g) return;
  if (g.A.lastLvl && g.S.lvl > g.A.lastLvl) {
    g.A.od = g.S.od;
    g.A.mm = g.S.mm;
    log("Gemstone levelled up", "Level " + g.S.lvl + ": OD and Mana restored");
  }
  g.A.lastLvl = g.S.lvl;
  g.A.od = Math.min(g.A.od, g.S.od);
  g.A.mm = Math.min(g.A.mm, g.S.mm);
  const t = pptier(ST.cur.pp);
  const last = g.A.lastT | 0;
  if (t > last) gemLustPrompt("reached Pleasure tier " + t);
  g.A.lastT = t;
}

// ---------------------------------------------------------------- R.A.P.E
const RAPE_BAT = [
  ["Feathery", 0, 500],
  ["Light", 1, 1000],
  ["Medium", 2, 2000],
  ["Heavy", 4, 3000],
  ["Cumbersome", 8, 4000],
  ["Leaden", 16, 5000]
];
const RAPE_PWR = {
  Fulgur: "Magnokinesis & Telepathy",
  Incendium: "Erokinesis & Transmutation",
  Glacialis: "Mana Barrier & Chronokinesis",
  Terra: "Gyrokinesis & Polymorphism",
  Ventus: "Motokinesis & Tychokinesis",
  Nympha: "Vitakinesis & Hemokinesis",
  Sacratus: "Spatiokinesis & Lactokinesis",
  Malignus: "Umbrakinesis & Hallucikinesis"
};
const RAPE_MOVE = {
  "Stationary": ["All Grapple Rolls are doubled (applied).", "Cannot change position without Magic.", 1],
  "Legs": ["Functions the same as normal legs.", "Functions the same as normal legs.", 0],
  "Wheels / Tracks": [
    "Changing position doesn't cost AP. The leg rows in HP & Binding stand for the wheels/tracks.",
    "All wheels/tracks at 0 HP disables changing position.",
    0
  ],
  "Power Efficient Propulsion": [
    "Automatically given Levitation; it costs no Mana.",
    "A successful attack against it disables Levitation and Evasion for 1 turn.",
    1
  ],
  "Powered Propulsion": [
    "Automatically given the Flight Trait at half cost.",
    "A successful attack against it disables Flight and Evasion for 2 turns.",
    1
  ]
};
const RAPE_IMMUNE =
  "All Status Effects, Mana Void, Toxicology, all Apothecary Concoctions, Consumables, all Vitakinesis, Animakinesis, Hemokinesis, Polymorphism and Sanitization Traits, Phantom Pain, Hibernate, Dribble, Lewd Healing, Breath Play, Aphrodisiac Breath / Fluid / Cum, Invigorating Cum, Ointments and all effects from Milk.";
const INIT_ROLL = { Grapple: "GRA", Lewd: "LEW", Violate: "VIO", Attack: "ATT", Curse: "CUR" };
function peInit(e) {
  const m = (e.meta || "").match(/Initiated (?:By|For) ([^|]+)/);
  return m ? m[1].trim() : "";
}
// the rolls an item's record adds to its initiating ones (initRolls: Fuckable Cheeks' Lewd)
function peInitExtra(st, o) {
  const R = REGS[(BYKEY[o.key] || {}).n];
  return (R && typeof R.initRolls === "function" && R.initRolls(o)) || [];
}
function peRolls(e) {
  return (peInit(e).match(/Grapple|Lewd|Violate|Attack|Curse/g) || []).map(x => INIT_ROLL[x]);
}
const PE_LIST = () => E.filter(e => e.b === "Item" && e.g === "Pacification Equipment");
ADV_ORDER.splice(1, 0, "Gemstone Host", "Refined Automatonic Pacification Equipment (R.A.P.E)");

// ---------------------------------------------------------------- BOUND ROLL STRENGTH & APPLIED PACIFICATION EQUIPMENT
const PEN_HOLES = ["Oral", "Pussy", "Ass", "Cock", "Nipples"];
function peMeta(e) {
  const m = e.meta || "";
  const rs = m.match(/Roll Strength: (\d+)/),
    od = m.match(/OD:? (\d+)\/(\d+)/),
    ins = m.match(/Insertable: (\w+)/),
    mx = m.match(/Max Penetration Stage: (\d+)/),
    wear = m.match(/Wearable: ([^|]+)/);
  return {
    str: rs ? +rs[1] : 0,
    od: od ? +od[2] : 0,
    hole: ins ? ins[1] : "",
    maxStage: ins ? (mx ? +mx[1] : 6) : 0,
    wear: wear ? wear[1].trim() : "",
    init: peInit(e)
  };
}
// worn (Wearable / Insertable) rather than a held tool
function peWorn(e) {
  const M = peMeta(e);
  return !!(M.wear || M.hole);
}
// after a landed roll: offer to place each equipped Pacification Equipment the roll can initiate (user decision, 2026-10-23)
const PE_HOLE_OF = { P: "Pussy", A: "Ass", O: "Oral", CK: "Cock", N: "Nipples" };
// the old prompt after a landed roll (AUTO peOffer, off by default): the Use picker replaces it
function peOffer(A, T, p) {
  if (!auto("peOffer") || !A || !T || A === T || p.pe) return "";
  const L = (A.items || []).filter(
    o =>
      itemActive(o) &&
      BYKEY[o.key].g === "Pacification Equipment" &&
      (peRolls(BYKEY[o.key]).includes(p.type) || peInitExtra(A, o).includes(p.type))
  );
  if (!L.length) return "";
  A.prompts = A.prompts || [];
  A.prompts.push({
    id: uid(),
    title: "Place equipment",
    text: "Your " + p.label + " landed on " + tabName(T) + ". Place one of your Pacification Equipment on them?",
    btns: L.map(o => ({
      label: "Place " + itemName(o),
      fn: "pePlace",
      arg: { t: TAB_ID(T), id: o.id, type: p.type, zone: p.zone || "", part: p.part || "" },
      cls: "primary"
    })).concat([{ label: "Not now", fn: "none" }])
  });
  return " · Place equipment? (prompt)";
}
// a.at: a set part (the Rope / Steel Chains lasso)
// a piece that comes off (Remove, Escape, Barrier Burst) lies on the ground at the wearer's Position, its placer's (r.src: the item as placed)
function peOff(st, r) {
  if (r.src && r.src.rpIn) return rapeBack(r); // a R.A.P.E's Integrated piece goes back to its Body Part
  const e = BYKEY[r.key],
    g = e && TABS.includes(st) && groupOf(st);
  if (!g) return "";
  const o = Object.assign(
    r.src
      ? JSON.parse(JSON.stringify(r.src))
      : { key: r.key, tier: 0, tier2: 0, v: 0, k: {}, c: {}, on: true, mods: [] },
    { id: uid(), qty: 1, eq: false }
  );
  delete o.slot;
  delete o.dropped;
  if (r.locked) o.locked = true; // still locked with its Special Key
  if (r.pairId) o.pairId = r.pairId;
  if (r.type) o.type = r.type;
  if (r.odMax && r.od < r.odMax) {
    o.od = r.od;
    if (r.od <= 0) o.broken = 1;
  }
  pileOf(g.id).push({ o, owner: tabOf(r.by) ? r.by : "", why: "came off " + tabName(st) });
  return " · on the ground in " + groupLabel(g);
}
// Placement & Removal: Once Unequipped, the Character can choose to Keep, Equip, Drop, or Destroy it for No Additional AP Cost. The
// piece goes to the ground (peOff) and the wearer is asked: Keep / Equip take it back from the pile, Destroy removes it
function peOffPick(st, r) {
  const t = peOff(st, r),
    g = t && !(r.src && r.src.rpIn) && groupOf(st),
    x = g && pileOf(g.id)[pileOf(g.id).length - 1];
  if (!x) return t;
  const n = itemName(x.o),
    arg = { id: x.o.id };
  st.prompts = st.prompts || [];
  st.prompts.push({
    id: uid(),
    title: n + " came off",
    text: "Keep, Equip, Drop or Destroy the " + n + " (no AP)?",
    btns: [
      { label: "Keep", fn: "peKeep", arg: Object.assign({ how: "keep" }, arg), cls: "primary" },
      { label: "Equip", fn: "peKeep", arg: Object.assign({ how: "equip" }, arg) },
      { label: "Drop", fn: "none" },
      { label: "Destroy", fn: "peKeep", arg: Object.assign({ how: "destroy" }, arg) }
    ]
  });
  return t + " · Keep / Equip / Drop / Destroy? (prompt)";
}
// Insertable Items (Items: Insertable): the Orifice an Item goes in (its "Insertable: Pussy / Ass / Oral" line; "Pussy Or Ass": the
// first), its zone letter. To Equip or Unequip one the Orifice must be Exposed; Only One Insertable per Orifice; one in a Covered
// Orifice can't be Targeted (itemNoAim)
const INS_Z = { Pussy: "P", Ass: "A", Oral: "O", Mouth: "O" };
const insHoles = e =>
  ((((e && e.meta) || "").match(/Insertable: ([A-Za-z ]+?)\s*(\||$)/) || [])[1] || "")
    .split(/ Or /)
    .filter(h => INS_Z[h]);
const insHoleOf = o => (o && BYKEY[o.key] ? insHoles(BYKEY[o.key])[0] || "" : "");
const insOrifice = h => (h === "Mouth" ? "Oral" : h);
// another Insertable in that Orifice: an equipped Insertable Item, or Pacification Equipment inserted there
function insTaken(st, hole, not) {
  const h = insOrifice(hole);
  return (
    (st.items || []).some(
      x => x !== not && x.eq && !x.dropped && itemProps(BYKEY[x.key] || {}, x).ins && insOrifice(insHoleOf(x)) === h
    ) ||
    (st.peApplied || []).some(
      r => r !== not && !r.dis && BYKEY[r.key] && peMeta(BYKEY[r.key]).hole && insOrifice(r.part) === h
    )
  );
}
// why st can't Equip (on) or Unequip an Insertable Item now, or ""
function insEquipBlock(st, o, on) {
  const e = o && BYKEY[o.key];
  if (!e || !itemProps(e, o).ins) return "";
  const h = insHoleOf(o);
  if (!h) return "";
  if (zoneCovered(st, INS_Z[h]))
    return "The " + insOrifice(h) + " must be Exposed to " + (on ? "Equip" : "Unequip") + " an Insertable";
  if (on && insTaken(st, h, o)) return "Only One Insertable can be Equipped to the " + insOrifice(h) + " at a time";
  return "";
}
// Placement & Removal: an Escape Roll against a piece that isn't a Restraint needs a free hand: not while Both Arms are Bound and
// no Extra Limbs (Tails, Tentacles) are free to help ("the Blindfold cannot be Rolled for until the Rope is Removed")
function peArmsBlock(st, e) {
  if (!e || e.s === "Restraints") return "";
  const c = computeFor(st),
    arms = c.parts.filter(p => /Arm/.test(p.n));
  if (!arms.length || !arms.every(p => st.bound[p.n])) return "";
  if (c.parts.some(p => /Tail|Tentacle/.test(p.n) && !st.bound[p.n] && c.hpOf(p.n) > 0)) return "";
  return "Both Arms are Bound (and no free Tail or Tentacle): " + e.n + " can't be Rolled for until they are freed";
}
// Only One Gag can be Placed on or Equipped to the Head at one time (an equipped one, or one applied as Pacification Equipment)
function gagBlock2(st, o) {
  if (!BYKEY[o.key] || BYKEY[o.key].s !== "Gags") return "";
  const other =
    (st.items || []).some(x => x !== o && x.eq && !x.dropped && BYKEY[x.key] && BYKEY[x.key].s === "Gags") ||
    (st.peApplied || []).some(r => !r.dis && BYKEY[r.key] && BYKEY[r.key].s === "Gags");
  return other ? "Only One Gag can be Placed on or Equipped to the Head at a time" : "";
}
function pePlaceOn(A, T, o, a) {
  {
    const sz = sizePEBlock(A, T, o); // Size Matters on a character it doesn't suit
    if (sz) return sz;
    const pb = REGS[BYKEY[o.key].n] && REGS[BYKEY[o.key].n].placeBlock; // a record's own placing condition (Handcuffs)
    const pbx = typeof pb === "function" ? pb(T, o, a) : "";
    if (pbx) return itemName(o) + " can't be placed: " + pbx;
    if (BYKEY[o.key].s === "Ointments" && stillOn(T))
      return itemName(o) + " can't be placed: Stillness prevents Ointments";
    const ac = armorNoPE(T, BYKEY[o.key], a.at || a.part || "");
    if (ac) return itemName(o) + " can't be placed: " + ac;
    const bw = bwHeadBlock(T, BYKEY[o.key], a.part);
    if (bw) return itemName(o) + " can't be placed: " + bw;
    // Headwear and Collars on the Head, One Collar, Chastity Device, a Special Key's lock (reg/item-pacification.js); an
    // Insertable's Orifice Exposed and free
    if (o.nullOn && o.nullPair) return itemName(o) + " can't be placed: a Paired NULL in use can't be worn"; // N.U.L.L
    const pr = typeof pePlaceRule === "function" ? pePlaceRule(T, o, a) : "";
    if (pr) return itemName(o) + " can't be placed: " + pr;
    {
      const M0 = peMeta(BYKEY[o.key]);
      const h = M0.hole && ((a.type === "VIO" && PE_HOLE_OF[a.zone]) || insHoles(BYKEY[o.key])[0] || "");
      if (h && INS_Z[h]) {
        if (zoneCovered(T, INS_Z[h]))
          return itemName(o) + " can't be placed: the " + insOrifice(h) + " must be Exposed";
        if (insTaken(T, h, null))
          return (
            itemName(o) + " can't be placed: Only One Insertable can be Equipped to the " + insOrifice(h) + " at a time"
          );
      }
    }
    // Gags: Must Target the Head to Place; Only One Gag on or Equipped to the Head at one time
    if (BYKEY[o.key].s === "Gags") {
      if (!a.at && a.part && a.part !== "Head" && a.zone !== "O")
        return itemName(o) + " can't be placed: a Gag must Target the Head";
      const g = gagBlock2(T, o);
      if (g) return itemName(o) + " can't be placed: " + g;
    }
  }
  const e = BYKEY[o.key],
    M = peMeta(e);
  const pp = REGS[e.n] && REGS[e.n].placePart; // a piece that always goes on one part (Chastity Device: the Main Body)
  const part = pp
    ? pp
    : e.s === "Headwear" && /^Extra Head/.test(a.part || "")
      ? a.part // Multi-Headed: each Head wears its own
      : a.at
        ? a.at
        : a.type === "VIO" && M.hole
          ? PE_HOLE_OF[a.zone] || peDefaultPart(e, M)
          : a.type === "LEW" && !peWorn(e)
            ? PE_HOLE_OF[a.zone] || a.part || peDefaultPart(e, M)
            : peDefaultPart(e, M);
  if ((o.qty || 1) > 1) o.qty--;
  else A.items.splice(A.items.indexOf(o), 1);
  T.peApplied = T.peApplied || [];
  const r = {
    id: uid(),
    key: e.key,
    part,
    str: M.str,
    od: M.od && o.od != null ? Math.min(o.od | 0, M.od) : M.od, // a damaged piece stays damaged
    odMax: M.od,
    stage: 0,
    dis: false,
    by: TAB_ID(A),
    src: Object.assign(JSON.parse(JSON.stringify(o)), { qty: 1 })
  };
  if (o.type) r.type = o.type; // Chastity Device: Bra, Belt or Cage
  if (o.pairId) r.pairId = o.pairId; // its Special Key
  T.peApplied.push(r);
  const x = peEvent(T, r, "placed");
  peAddHook(r, A, M.init || "");
  (T.log = T.log || []).unshift({
    title: "Pacification Equipment applied",
    body:
      e.n + " → " + part + " by " + tabName(A) + (M.str ? " (Roll Strength " + M.str + ")" : "") + (x ? " · " + x : ""),
    turn: T.cur.turn,
    t: Date.now()
  });
  return e.n + " placed on " + tabName(T) + " (" + part + ")";
}
// ---- applying Pacification Equipment with a roll (user rulings 2026-10-28): the roll panel's Use picks one held piece the roll can
// initiate (one per roll; Devious Trap builds its traps from several items itself). Grapple: the piece is placed (a Restraint on the
// targeted limb, other pieces where they go) instead of a hand binding it. Violate: the piece penetrates (p.using "Item: …"), then stays
// in at the stage reached. Lewd: the piece is only used for that roll. Tape (item.tape) sticks another held piece onto the targeted body
// part (taped). Targeting yourself puts it on yourself.
function peUsable(st, k) {
  return (st.items || []).filter(
    o =>
      itemActive(o) &&
      heldReady(o) &&
      BYKEY[o.key].g === "Pacification Equipment" &&
      !itemRec(BYKEY[o.key]).tape &&
      peRolls(BYKEY[o.key]).concat(cxpPeRolls(BYKEY[o.key])).includes(k)
  );
}
function peTape(st) {
  return (st.items || []).find(o => itemActive(o) && heldReady(o) && itemRec(BYKEY[o.key]).tape) || null;
}
function peUseCtl() {
  const R = ST.roll,
    k = cxpRollAs();
  if (!["GRA", "LEW", "VIO"].includes(k) && !(k === "ATT" && (cxpItem("restraints") || peUsable(ST, "ATT").length)))
    return "";
  const tape = k === "GRA" ? peTape(ST) : null,
    L = peUsable(ST, k)
      .map(o => [o.id, itemName(o)])
      .concat(
        tape
          ? (ST.items || [])
              .filter(o => o !== tape && itemActive(o) && heldReady(o) && BYKEY[o.key].g === "Pacification Equipment")
              .map(o => ["tape:" + o.id, "Tape on: " + itemName(o)])
          : []
      )
      .concat(tape ? [[tape.id, itemName(tape) + " (restrain)"]] : []);
  if (!L.length) return "";
  if (R.peUse && !L.some(x => x[0] === R.peUse)) R.peUse = "";
  return `<div><label>Use</label>${sel("roll.peUse", [["", "Own body"]].concat(L), R.peUse || "")}</div>`;
}
// pieces inserted in the hole a Violate aims at (zone), not yet at their Max Penetration Stage: another character can push them deeper
function peInserted(t, zone) {
  const h = PE_HOLE_OF[zone] || (zone === "TENT" ? "Tentacle" : "");
  if (!t || !h) return [];
  return (t.peApplied || []).filter(
    r =>
      !r.dis &&
      r.part === h &&
      BYKEY[r.key] &&
      peMeta(BYKEY[r.key]).hole !== undefined &&
      peRolls(BYKEY[r.key]).includes("VIO") &&
      (r.stage | 0) <
        Math.max(BYKEY[r.key].s === "Vibrators" && cxpItem("vibrators") ? 5 : 0, peMeta(BYKEY[r.key]).maxStage || 6)
  );
}
// a held piece whose record names a Zone for a roll type (heldZone: {type, zone, sens}): used with that roll it targets the Zone at
// once, whatever the PP, and the Sensitivity Roll gets sens. Returns the heldZone or null
function peHeldZone(type) {
  const R = ST.roll;
  type = type || cxpRollAs();
  if (!R.peUse || /^tape:/.test(R.peUse)) return null;
  const o = (ST.items || []).find(x => x.id === R.peUse),
    e = o && BYKEY[o.key],
    hz = e && REGS[e.n] && REGS[e.n].heldZone;
  return hz && hz.type === type && itemActive(o) && heldReady(o) ? hz : null;
}
// a Restraint that can restrain two limbs at once (record twoLimb: "any" two limbs, or "pair": two Arms or two Legs), used on this
// Grapple: its mode, else ""
function peTwoLimb() {
  const R = ST.roll;
  if (cxpRollAs() !== "GRA" || !R.peUse || /^tape:/.test(R.peUse)) return "";
  const o = (ST.items || []).find(x => x.id === R.peUse),
    e = o && BYKEY[o.key];
  return (e && e.s === "Restraints" && REGS[e.n] && REGS[e.n].twoLimb) || "";
}
const peLimbKind = n => (/Arm/.test(n || "") ? "Arm" : /Leg/.test(n || "") ? "Leg" : "");
// two different limbs the mode allows together
const peTwoOk = (mode, a, b) =>
  !!mode &&
  !!a &&
  !!b &&
  a !== b &&
  !!peLimbKind(a) &&
  !!peLimbKind(b) &&
  (mode !== "pair" || peLimbKind(a) === peLimbKind(b));
const peUsing = () => {
  const R = ST.roll;
  return (["GRA", "LEW", "VIO"].includes(cxpRollAs()) || cxpPeSub() === "Restraints") && !!R.peUse;
};
// the sent roll carries the piece: {id, name, key, tape}
function pePayload(P, type) {
  const R = ST.roll;
  // Breathless Succession: every held tool this roll can be made with
  if (R.breathless && ["ATT", "LEW"].includes(type)) P.tools = peUsable(ST, type).map(o => o.id);
  if (
    !R.peUse ||
    !(
      ["GRA", "LEW", "VIO"].includes(type) ||
      (type === "ATT" && (cxpItem("restraints") || peUsable(ST, "ATT").some(o => o.id === R.peUse)))
    )
  )
    return;
  const tape = /^tape:/.test(R.peUse),
    id = R.peUse.replace(/^tape:/, ""),
    o = ST.items.find(x => x.id === id && itemActive(x) && heldReady(x));
  if (!o || (tape && !peTape(ST))) return;
  P.pe = { id, name: itemName(o), key: o.key, tape: tape ? 1 : 0 };
  P.label += " (" + (tape ? "Tape on: " : "with ") + itemName(o) + ")";
  // the second limb it restrains at once
  const two = !tape && peTwoLimb();
  if (two && peTwoOk(two, R.vsPart, R.vsPart2)) {
    P.pe.part2 = R.vsPart2;
    P.label += " (also the " + R.vsPart2 + ")";
  }
  if (type === "VIO") P.using = "Item: " + itemName(o);
  if (type === "GRA" && !tape && (REGS[BYKEY[o.key].n] || {}).lasso) {
    const t = rollTargets()[0];
    if (t && rangeBetween(ST, t) === "Far") P.lasso = 1; // it pulls them Near instead of binding a limb
  }
  const hz = !tape && peHeldZone(type);
  if (hz) {
    P.zone = hz.zone;
    if (hz.sens) {
      P.sensBonus = (P.sensBonus | 0) + hz.sens;
      P.label += " (Sensitivity Roll +" + hz.sens + ")";
    }
  }
}
// Accept (ST = target): the piece leaves the roller's hands and goes on (taped, at the Violate's stage)
function peLand(p) {
  const A = tabOf(p.fromId);
  if (!A || !p.pe) return "";
  let o =
    (A.items || []).find(x => x.id === p.pe.id) || (A.imported ? (A.items || []).find(x => x.key === p.pe.key) : null);
  if (!o && A.imported && BYKEY[p.pe.key]) {
    o = { id: uid(), key: p.pe.key, qty: 1, eq: true };
    (A.items = A.items || []).push(o);
  } // an imported roll: its stand-in has no inventory
  if (!o) return p.pe.name + " is no longer with " + p.from;
  const e = BYKEY[o.key];
  if (p.pe.tape) {
    const t = peTape(A);
    if (t) {
      if ((t.qty || 1) > 1) t.qty--;
      else A.items.splice(A.items.indexOf(t), 1);
    }
    const txt = pePlaceOn(A, ST, o, { type: "GRA", at: p.part });
    const r = ST.peApplied[ST.peApplied.length - 1];
    if (r) r.taped = 1;
    return txt + " (taped)";
  }
  if (p.type === "GRA") {
    if (p.lasso && rangeBetween(A, ST) === "Far") return lassoFar(A, ST, o);
    const txt = pePlaceOn(A, ST, o, { type: "GRA", at: e.s === "Restraints" ? p.part : "" });
    const r = ST.peApplied[ST.peApplied.length - 1];
    // (not a piece with its own place, placePart: a Chastity Device Covers and Binds nothing)
    if (r && e.s === "Restraints" && !(REGS[e.n] || {}).placePart && C.parts.some(x => x.n === r.part)) {
      ST.bound[r.part] = true;
      (ST.boundBy = ST.boundBy || {})[r.part] = { by: "", name: e.n + " (" + p.from + ")", pe: r.id };
      // Multi-Tailed: Restraint Pacification Equipment can be used to Bind Every Tail Together
      if (/Tail/.test(r.part) && !/Snake/.test(r.part) && tailsBindAll(ST, r.part)) {
        const T = C.parts.filter(x => /Tail/.test(x.n) && !/Snake/.test(x.n)).map(x => x.n);
        T.forEach(n => {
          ST.bound[n] = true;
          ST.boundBy[n] = { by: "", name: e.n + " (" + p.from + ")", pe: r.id };
        });
        r.boundParts = T;
        return txt + " · Every Tail Bound Together by it (" + T.join(", ") + ")" + heldBoundDrop(ST, r.part);
      }
      const p2 = p.pe.part2;
      if (p2 && p2 !== r.part && C.parts.some(x => x.n === p2) && peTwoOk((REGS[e.n] || {}).twoLimb, r.part, p2)) {
        r.part2 = p2;
        ST.bound[p2] = true;
        ST.boundBy[p2] = { by: "", name: e.n + " (" + p.from + ")", pe: r.id };
        return txt + " · " + r.part + " and " + p2 + " Bound by it" + heldBoundDrop(ST, r.part) + heldBoundDrop(ST, p2);
      }
      return txt + " · " + r.part + " Bound by it" + heldBoundDrop(ST, r.part);
    }
    return txt;
  }
  if (p.type === "VIO") {
    const txt = pePlaceOn(A, ST, o, { type: "VIO", zone: p.zone, at: PE_HOLE_OF[p.zone] || "" });
    const r = ST.peApplied[ST.peApplied.length - 1],
      h = holeFor(p.zone);
    if (r && h && h in ST.pen) r.stage = ST.pen[h] | 0;
    return txt + (r && r.stage ? " at Stage " + r.stage : "");
  }
  return "";
}
function peDefaultPart(e, M) {
  if (M.hole) return M.hole === "Mouth" ? "Oral" : M.hole;
  if (e.s === "Gags") return "Oral";
  if (e.s === "Headwear" || e.s === "Collars") return "Head";
  return "Main Body";
}
// Barrier Burst: the Bound limbs' Roll Strength (Tight Hold: a binder with it counts double)
function boundSum() {
  return Object.keys(ST.bound)
    .filter(p => ST.bound[p])
    .reduce((a, p) => {
      const by = tabOf(((ST.boundBy || {})[p] || {}).by);
      return a + ((ST.boundStr || {})[p] | 0) * (by && regRule(by, "tightHold") ? 2 : 1);
    }, 0);
}
function peActive() {
  return (ST.peApplied || []).filter(r => !r.dis && BYKEY[r.key] && (r.odMax ? r.od > 0 : true));
}
function boundCalcHTML() {
  const my = C.stats.BPD;
  const gb = ST.ui.grBPD;
  const v = gb === undefined || gb === "" ? null : 50 + (+gb - my);
  return `<div class="flex small" style="margin-top:6px"><span>Bound Roll Strength = 50 + (grappler BPD − your BPD ${my}):</span><input type="number" class="n s" data-bind="ui.grBPD" value="${esc(gb ?? "")}" placeholder="their BPD"><span>= <b>${v ?? "—"}</b></span><button class="sm" data-a="boundFill" ${v === null ? "disabled" : ""}>Fill bound limbs without a value</button></div>`;
}
function peAppliedHTML() {
  const L = ST.peApplied || (ST.peApplied = []);
  const P = ST.ui.pePick || (ST.ui.pePick = { sub: "Restraints", key: "" });
  const subs = [...new Set(PE_LIST().map(e => e.s))];
  if (!subs.includes(P.sub)) P.sub = subs[0];
  const items = PE_LIST().filter(e => e.s === P.sub);
  if (!items.some(e => e.key === P.key)) P.key = items[0] ? items[0].key : "";
  const types = (REGS[(BYKEY[P.key] || {}).n] || {}).peTypes;
  const parts = C.parts.map(p => p.n).concat(PEN_HOLES.filter(h => !C.parts.some(p => p.n === h)));
  const rows = L.map((r, j) => {
    const e = BYKEY[r.key];
    if (!e) return "";
    const M = peMeta(e);
    const broken = r.odMax && r.od <= 0;
    const isR = e.s === "Restraints";
    const state = broken
      ? '<span class="chip neg">destroyed</span>'
      : r.dis
        ? '<span class="chip">disabled · spend AP to unequip</span>'
        : '<span class="chip pos">active</span>';
    return `<div class="perow ${broken || r.dis ? "muted" : ""}"><div class="flex" style="gap:6px"><b data-tip="${tip(`<h5>${esc(e.n)}</h5><div style="max-width:340px">${esc(entrySummary(e))}</div><div class="tiny muted">${esc(e.meta || "")}</div>${implOf(e) ? `<div class="tiny warnline" style="max-width:340px">⚠ ${esc(implText(e))}</div>` : ""}`)}">${esc(e.n)}</b>${implChip(e, 1)}<span class="tiny muted">${esc(e.s)} · ${esc(M.init || "—")}${M.wear ? " · " + esc(M.wear) : ""}</span>${state}<span style="margin-left:auto" class="nowrap">${!broken && !r.dis && (r.str | 0) > 0 ? `<button class="sm alt" data-a="peEscape" data-j="${j}" title="Escape Roll against its Roll Strength${isR ? "; Restraints come off automatically" : ""}">Escape</button>` : ""}${r.dis || broken ? `<button class="sm" data-a="peRm" data-j="${j}">Unequip</button>` : ""}<button class="sm danger" data-a="peRm" data-j="${j}" title="Remove">✕</button></span></div>
      <div class="flex small" style="gap:10px;margin-top:4px"><label class="inline">On ${sel(`peApplied.${j}.part`, parts, r.part, 'style="width:auto"')}</label><label class="inline">Roll Str. ${num(`peApplied.${j}.str`, r.str | 0, "s", 'min="0" style="width:56px"')}${peStr(r) !== (r.str | 0) ? ` <span class="chip ${r.locked ? "neg" : ""}" title="${r.locked ? "Locked with a Special Key: Roll Strength doubled" : "Roll Strength from its applications"}">→ ${peStr(r)}${r.locked ? " (locked)" : ""}</span>` : ""}</label>${peRowUI(r, j)}${r.odMax ? `<label class="inline">OD ${num(`peApplied.${j}.od`, r.od | 0, "s", `min="0" max="${r.odMax}" style="width:52px"`)}/${r.odMax}</label>` : ""}${
        M.maxStage || peRolls(e).includes("VIO")
          ? `<label class="inline">Penetration ${sel(
              `peApplied.${j}.stage`,
              Array.from({ length: Math.min(M.maxStage || 6, ST.penMax ?? 6) + 1 }, (_, k) => [
                k,
                k ? "Stage " + k : "—"
              ]),
              r.stage | 0,
              'style="width:auto"'
            )}</label>`
          : ""
      }</div></div>`;
  }).join("");
  return `<div style="margin-top:12px"><b class="small">Pacification Equipment Applied</b>
    <div class="row" style="margin-top:4px"><div><label>Category</label>${sel("ui.pePick.sub", subs, P.sub)}</div><div style="flex:2"><label>Equipment</label>${sel(
      "ui.pePick.key",
      items.map(e => [e.key, e.n + (peMeta(e).str ? " (Roll Strength " + peMeta(e).str + ")" : "")]),
      P.key
    )}</div><div><label>Placed on</label>${sel("ui.pePick.part", [["", "Suggested: " + (BYKEY[P.key] ? peDefaultPart(BYKEY[P.key], peMeta(BYKEY[P.key])) : "—")]].concat(parts), P.part || "")}</div>${types ? `<div><label>Type</label>${sel("ui.pePick.type", types, types.includes(P.type) ? P.type : types[0])}</div>` : ""}${TABS.length > 1 ? `<div><label>Applied by</label>${sel("ui.pePick.by", [["", "—"]].concat(TABS.filter(t => t !== ST).map(t => [TAB_ID(t), tabName(t)])), P.by || "")}</div>` : ""}<div class="shrink"><label>&nbsp;</label><button class="sm primary" data-a="peAdd">Apply</button></div></div>
    ${L.length ? `<div style="margin-top:6px">${rows}</div>` : `<div class="muted small" style="margin-top:4px">Nothing applied.</div>`}
    <div class="tiny muted" style="margin-top:4px">Escape Rolls: one per piece of equipment per turn, against its Roll Strength. A Restraint placed by a Grapple binds the limb it is on (one added here by hand doesn't: tick Bound in HP & Binding). Restraints come off on success; anything else becomes disabled and costs AP to unequip. Layered Restraints on one limb each need their own success. Violate-initiated equipment can be delayed with Struggle and stays in until unequipped (1 AP) once it reaches Max Penetration; another character's Violate at that hole can push it deeper (Penetrate with). Its stage also sets that hole's stage above.</div></div>`;
}
// Gemstone Host level beside Level & Experience (same EP field as the Advanced editor)
function gemLvlHTML() {
  const g = gemState(ST);
  if (!g) return "";
  const i = ST.chars.indexOf(g.o);
  return `<div><label>Gemstone Host EP</label>${num(`chars.${i}.adv.ep`, g.A.ep | 0)}<div class="tiny muted">Gemstone Level <b>${g.S.lvl}</b> · next at ${g.S.lvl * 100} EP</div></div>`;
}
