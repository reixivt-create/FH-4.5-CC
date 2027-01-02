// ======================= ACTIONS =======================
const rnd = n => 1 + Math.floor((window.__testRand ? window.__testRand() : Math.random()) * Math.max(1, n));
const AP_SEEN = new WeakMap();
// a Rapid cast Rapid Fire can repeat (user ruling 2026-11-20): a Combat Spell in Rapid mode, Single-Target, AOE or Omni, or an
// Energy Blast in Rapid mode; Rapid Fire casts it twice for 1 AP, three times when Boosted
const rapidCastNow = () =>
  ((ST.roll.type || "").startsWith("SPELL:") && ST.roll.spMode === "Rapid") ||
  (typeof ebRapidNow === "function" && ebRapidNow());
const rapidFireCasts = () => (regBoost(ST, "rapidTwice") ? 3 : 2);
// only a change of the character's entries (added, removed, switched, a count or option changed) moves current AP; Max AP changes from
// binding, effects or statuses don't
const apSig = st =>
  [st.chars, st.traits, st.bc]
    .map(L =>
      (L || [])
        .map(o => o.key + ":" + (o.v ?? "") + ":" + (o.tier | 0) + ":" + (o.tier2 | 0) + ":" + (o.on === false ? 0 : 1))
        .join(",")
    )
    .join("|");
function apFollow(st) {
  const mx = compute(st).stats.AP | 0,
    sig = apSig(st),
    was = AP_SEEN.get(st);
  AP_SEEN.set(st, { mx, sig });
  if (!was || was.sig === sig || was.mx === mx) return;
  st.cur.ap = mx > was.mx ? (st.cur.ap | 0) + (mx - was.mx) : Math.min(st.cur.ap | 0, mx);
}
// the first drawing of a character records its Max AP, so the next change can be followed
{
  const rd = render;
  render = function () {
    TABS.forEach(t => {
      if (!AP_SEEN.has(t)) AP_SEEN.set(t, { mx: compute(t).stats.AP | 0, sig: apSig(t) });
    });
    return rd.apply(this, arguments);
  };
}
function commit() {
  // Sync Breast picks on every sheet before saving or rendering. GK
  TABS.forEach(syncNoBreastsChars);
  CURSE_ONE.clear();
  advHooks();
  sonSync(ST);
  TABS.forEach(enemyReqGrant);
  TABS.forEach(armorSplit);
  TABS.forEach(heldSweep);
  TABS.forEach(gemSweep);
  TABS.forEach(apFollow);
  TABS.forEach(bcWatch);
  TABS.forEach(virginWatch);
  TABS.forEach(syncMark);
  undoNote(); // actions-events.js: keep the state from before this action for Undo last
  persist();
  render();
  syncWalkStep();
  betaAfterCommit(); // beta.js: in Solo, Enemies answer what reached them when the Table setup says so
}
// Enemy Categories: Picking a Trait that requires Additional Traits to use will Automatically grant the Enemy those Additional Traits
// without cost to their Trait Limit (o.free, o.reqBy). Only a requirement naming one Trait is granted (a choice is left to the GM);
// a granted Trait goes when nothing that requires it is left
function enemyReqGrant(st) {
  if (!st || st.id.type !== "Enemy" || !st.traits) return;
  const TB = new Set(["Physical", "Magic"]);
  st.traits = st.traits.filter(
    o => !o.reqBy || st.traits.some(x => x !== o && x.on !== false && BYKEY[x.key] && BYKEY[x.key].n === o.reqBy)
  );
  for (let n = 0; n < 5; n++) {
    let add = 0;
    st.traits.slice().forEach(o => {
      const e = o.on !== false && BYKEY[o.key];
      if (!e || !e.req || !TB.has(e.b)) return;
      e.req.split("&").forEach(part => {
        if (!reqUnmet(st, { req: part, g: e.g })) return;
        const L = part
          .split("|")
          .map(a => E.find(x => x.n === a.trim() && TB.has(x.b)))
          .filter(Boolean);
        if (L.length !== 1 || st.traits.some(x => x.key === L[0].key)) return;
        st.traits.push({
          id: uid(),
          key: L[0].key,
          tier: 0,
          tier2: 0,
          v: 0,
          k: {},
          c: {},
          on: true,
          free: true,
          reqBy: e.n
        });
        add++;
      });
    });
    if (!add) break;
  }
}
function log(title, body, mods, cls) {
  ST.log.unshift({ title, body, mods, cls, turn: ST.cur.turn, t: Date.now() });
  if (ST.log.length > 500) ST.log.length = 500;
}
// SENS_CTX: inside a Sensitivity Roll or one of its follow-ups (Orgasm, ejaculation …): the prompt is a reaction (rx "sens")
let SENS_CTX = 0;
function prompt_(title, text, btns) {
  ST.prompts = ST.prompts.filter(p => p.title !== title);
  ST.prompts.push(Object.assign({ id: uid(), title, text, btns }, SENS_CTX > 0 ? { rx: "sens" } : {}));
  if (ST.prompts.length > 8) ST.prompts.shift();
}
function setPath(path, val) {
  const ks = path.split(".");
  let o = ST;
  for (let i = 0; i < ks.length - 1; i++) {
    const k = ks[i];
    if (o[k] === undefined || o[k] === null) o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {};
    o = o[k];
  }
  o[ks[ks.length - 1]] = val;
}
function getPath(path) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), ST);
}
function parseVal(el) {
  if (el.type === "checkbox") return el.checked;
  if (el.type === "number") return el.value === "" ? 0 : Number(el.value);
  const v = el.value;
  return /^-?\d+(\.\d+)?$/.test(v) &&
    !/^ui\.pick_.*\.(q|sel)$/.test(el.dataset.bind) &&
    !/\.(name|label|loc|style|layer|slot)$/.test(el.dataset.bind)
    ? Number(v)
    : v;
}
// an Enemy Horde's current HP scales with its members (Base Mechanics, Horde HP = body part HP × members): switching Horde on or off,
// or changing the members, multiplies what each body part has left by the change (enemy._hn: the multiplier last applied)
function hordeHPRescale(st) {
  const n = st.id.type === "Enemy" && st.enemy && st.enemy.horde ? Math.max(1, st.enemy.members | 0) : 1,
    o = (st.enemy && st.enemy._hn) || 1;
  if (!st.enemy || n === o) return;
  for (const k in st.hp) if (st.hp[k] != null) st.hp[k] = Math.round((st.hp[k] * n) / o);
  st.enemy._hn = n;
}
function afterBind(path, val) {
  {
    const m = path.match(/^lvl\.ups\.(\d+)$/);
    if (m) lvlSPMark(ST, +m[1]);
  }
  if (/^enemy\.(horde|members)$|^id\.type$/.test(path)) hordeHPRescale(ST);
  if (path === "id.noBreasts") {
    syncNoBreastsChars(ST);
    if (val) {
      // Clear current Breast selections when No Breasts is enabled. GK
      if (ST.roll.part === "Breasts") ST.roll.part = "";
      if (!zoneAvailable(ST, ST.roll.zone)) ST.roll.zone = "P";
      if (ST.roll.vs === TAB_ID(ST) && !zoneAvailable(ST, ST.roll.vsZone)) ST.roll.vsZone = "A";
    }
  } else if (/^chars\.\d+\.on$/.test(path) && ST.id.noBreasts) {
    // Keep a Breast Characteristic disabled while No Breasts is on. GK
    syncNoBreastsChars(ST);
  }
  if (path === "id.type") {
    if (val !== "Enemy") {
      ST.cur.corrAdj = ST.cur.corrAdj || 0;
    }
  }
  {
    // an Integrated Item is Toggled instead of Equipped (reg/integ.js)
    const m = path.match(/^items\.(\d+)\.eq$/),
      o = m && ST.items[+m[1]],
      why = o && o.bpIn ? integToggle(ST, o, !!val) : "";
    if (why) {
      o.eq = !val;
      note(why);
      return;
    }
    if (o && o.bpIn && val && isHeldItem(o)) o.slot = o.bpIn;
  }
  if (path.startsWith("bound.") && !val) {
    if (ST.boundStr) delete ST.boundStr[path.slice(6)];
    if (ST.boundBy) delete ST.boundBy[path.slice(6)];
  }
  if (/^pen\./.test(path) && !val && ST.penBy) delete ST.penBy[path.slice(4)];
  {
    const m = path.match(/^peApplied\.(\d+)\.stage$/);
    if (m) {
      const r = ST.peApplied[+m[1]];
      const h = r && (r.part === "Mouth" ? "Oral" : r.part);
      if (h && h in ST.pen) ST.pen[h] = Math.min(+val || 0, ST.penMax ?? 6);
    }
  }
  if (/^pen\./.test(path) || path === "penMax") {
    const L = ST.penMax ?? 6;
    for (const k in ST.pen) if (ST.pen[k] > L) ST.pen[k] = L;
  }
  {
    // Profane: Stuck: the wearer can't take it off
    const m = path.match(/^(items|clothes)\.(\d+)\.eq$/),
      o = m && ST[m[1]][+m[2]];
    if (m && !val && o && blessedHas(o, "Stuck")) {
      o.eq = true;
      note((m[1] === "items" ? itemName(o) : o.name) + " is Stuck (Profane): the wearer can't unequip it.");
      return;
    }
    // the Wearable Types' order: what is over it comes off first (Equipping always; taking it off, in Battle)
    if (m && o && (val ? m[1] === "items" : ST.cur.inBattle)) {
      const w = wearFirst(ST, o);
      if (w) {
        o.eq = !val;
        note(
          (m[1] === "items" ? itemName(o) : o.name) + " is worn under " + w + ": take that off first (Wearable Types)."
        );
        return;
      }
    }
    // Action Negation: no Equipping or Unequipping while Neutral Actions are Disabled
    if (m && o && ST.cur.inBattle && neutralOff(ST)) {
      o.eq = !val;
      note(neutralOff(ST) + ".");
      return;
    }
    const dny = m && o && ST.cur.inBattle ? denyNow(ST, "Neutral") : ""; // Denied (reg/physical.js)
    if (dny) {
      o.eq = !val;
      if (auto("equipAP")) ST.cur.ap = Math.max(0, ST.cur.ap - neutralAP(ST, 1)[0]);
      log((val ? "Equip " : "Unequip ") + (m[1] === "items" ? itemName(o) : o.name), dny);
      return;
    }
  }
  {
    const m = path.match(/^clothes\.(\d+)\.(eq|layer)$/);
    if (m) clothEnforce(+m[1], m[2] === "eq" ? "wear" : "change");
  }
  {
    // Blessing Strength tops out at 100 (blessCap: Saintly Aura raises it to 200, reg/bctrait.js)
    const m = path.match(/^bc\.(\d+)\.(str|temp)$/),
      o = m && ST.bc[+m[1]];
    if (o && BYKEY[o.key] && BYKEY[o.key].b === "Blessing") {
      const cap = blessCap(ST);
      if (+val > cap) {
        o[m[2]] = cap;
        note("Blessing Strength can't go above " + cap + ".");
      }
    }
  }
  if (path.startsWith("hpMax.")) {
    const p = path.slice(6);
    if (ST.hp[p] !== undefined && ST.hp[p] > val) ST.hp[p] = val;
  }
  if (path === "lvl.level" && val < 1) ST.lvl.level = 1;
  {
    const m = path.match(/^bc\.(\d+)\.by$/);
    if (m && val === "self") {
      const o = ST.bc[+m[1]];
      if (o && !o.corrSelf) {
        o.corrSelf = 1;
        const c = corrEvent(ST, -4, "blessed a character (themselves)", "corrBless");
        if (c) log("Corruption", c.slice(3));
      }
    }
  }
  if (path === "lvl.surcharge") {
    const prev = ST.cur.surSeen | 0,
      v = +val || 0;
    if (v > prev) {
      const c = corrEvent(ST, -4, "blessed another character", "corrBless");
      if (c) log("Corruption", c.slice(3));
    }
    ST.cur.surSeen = v;
  }
  if (path === "roll.vs" && ST.roll.counter && val !== ST.roll.counter.vs) ST.roll.counter = null;
  if (path === "roll.weapon" && val) {
    const w = ST.items.find(o => o.id === val),
      lp = w && slotParts(w.slot).find(x => C.parts.some(q => q.n === x));
    if (lp) ST.roll.part = lp;
  }
  if (path === "roll.part" && val) {
    const w =
      !adUnwilling(ST) &&
      heldNow(ST)
        .concat(integOn(ST, val).filter(itemActive))
        .find(o => itemIs(o, "weapon") && slotParts(o.slot).includes(val));
    if (w) ST.roll.weapon = w.id;
  }
  {
    // Unequipping an Insertable: the Orifice must be Exposed
    const m = path.match(/^items\.(\d+)\.eq$/),
      o = m && !val ? ST.items[+m[1]] : null,
      w =
        (o && isBadge(o) ? "A Challenge Badge can't be Removed once Equipped" : "") ||
        (o && o.pod && !o.podAway ? "Piece of Divine can't be Unequipped while manifested" : "") ||
        (o && drillOn(o) && !o.dropped ? "The S.C.R.E.W must be Toggled Off before it goes in the Inventory" : "") ||
        (o && typeof goopStuckWhy === "function" && goopStuckWhy(ST, o)) || // Sticky Goop: stuck unless Escape 50+
        (o && insEquipBlock(ST, o, false));
    if (w) {
      o.eq = true;
      note(w);
      return;
    }
  }
  {
    const m = path.match(/^items\.(\d+)\.eq$/);
    if (m && val) {
      const o = ST.items[+m[1]],
        R = o && REGS[(BYKEY[o.key] || {}).n];
      const why =
        (R && typeof R.equipBlock === "function" ? regSafe(R, "equipBlock", () => R.equipBlock(ST, o)) : "") ||
        (o && gagBlock2(ST, o)) ||
        (o && insEquipBlock(ST, o, true)) || // Insertable: the Orifice Exposed, one per Orifice
        (o && o.locked && BYKEY[o.key] && BYKEY[o.key].g === "Pacification Equipment"
          ? "Locked with a Special Key: unlock it before Equipping it"
          : "") ||
        (o && o.stuck ? "An Attracted Item (stuck by a Charge) can't be Equipped" : "") ||
        (REG_N && o ? regFirst("equipDeny", ST, o) : "");
      if (why) {
        o.eq = false;
        note(why);
        return;
      }
      if (o) {
        const h = heldAssign(ST, o);
        if (h) {
          o.eq = false;
          note(h + ".");
          return;
        }
      }
    }
  } // equipDeny: the character can't equip it (Handicapped); twoArms: held in both Arms
  {
    const m = path.match(/^items\.(\d+)\.slot$/);
    if (m) heldSwap(ST, ST.items[+m[1]]);
  }
  {
    const m = path.match(/^items\.(\d+)\.eq$/);
    if (m) itemEvent(ST, ST.items[+m[1]], val ? "equip" : "unequip");
  }
  {
    const m = path.match(/^items\.(\d+)\.eq$/);
    if (m && val && ST.items[+m[1]] && ST.items[+m[1]].hordeGained) {
      ST.items[+m[1]].eq = false;
      note("An Enemy Horde can't Equip items it gained from other characters.");
    }
  }
  {
    // Clothing: Equipping and Unequipping needs the Character not to have Any Limbs Bound
    const m = path.match(/^clothes\.(\d+)\.eq$/),
      b = m ? boundLimbs(ST) : [];
    if (b.length && ST.clothes[+m[1]]) {
      ST.clothes[+m[1]].eq = !val;
      note("Clothing can't be " + (val ? "Equipped" : "Unequipped") + " while a Limb is Bound (" + b.join(", ") + ").");
      return;
    }
  }
  {
    const m = path.match(/^(items|clothes)\.(\d+)\.eq$/);
    if (m && auto("equipAP") && ST.cur.inBattle) {
      const cl = m[1] === "clothes";
      let c = cl
        ? ((clothR(ST.clothes[+m[2]]) || {}).eqAP ?? 2)
        : val && typeof (itemRec(BYKEY[ST.items[+m[2]].key]) || {}).eqAP === "function"
          ? itemRec(BYKEY[ST.items[+m[2]].key]).eqAP(ST.items[+m[2]]) // an item's own Equip cost (Special Ammo: Modern 2 AP)
          : 1;
      if (!cl && val) {
        const it = ST.items[+m[2]];
        it.eqTurn = ST.cur.turn;
        delete it.qdN; // Quick Draw with Dedicated Warrior (reg/physical.js)
        // Hidden Stash: Weight 1 or lighter (Dedicated Warrior: up to 2 Weight)
        if (
          regRule(ST, "hiddenStash") &&
          BYKEY[it.key] &&
          itemProps(BYKEY[it.key], it).w <= (dwFor(ST, "hiddenStash") ? 2 : 1)
        )
          it.wasHidden = 1;
      }
      if (!cl && val && regRule(ST, "blindingDraw") && !(ST.cur.bdraw && ST.cur.bdraw.turn === ST.cur.turn))
        ST.cur.bdraw = { id: ST.items[+m[2]].id, turn: ST.cur.turn };
      if (!cl && val && regRule(ST, "quickDraw")) c--;
      if (!cl && !val && regRule(ST, "swiftWithdraw")) {
        c--;
        // Dedicated Warrior (~Item Mastery~): One Extra AP to use on their Current Turn, Once per Turn
        if (ST.cur.inBattle && dwFor(ST, "swiftWithdraw") && ST.cur.swTurn !== ST.cur.turn) {
          ST.cur.swTurn = ST.cur.turn;
          ST.cur.ap++;
          log("Swift Withdraw", "+1 AP (Dedicated Warrior)");
        }
      }
      if (cl && regRule(ST, "quickChange")) c--;
      if (cl && !val && regRule(ST, "quickChange") && dwFor(ST, "quickChange")) c = 0; // Dedicated Warrior (~Style~): Unequipping Clothing Cost 0 AP
      if (!cl && val && slowLoader(ST, ST.items[+m[2]])) c++; // Reload: Slow Loader
      c = Math.max(0, c);
      if (!cl && typeof junkOn === "function" && junkOn(ST, "Viscous").length) c *= 2; // Junk: Viscous
      if (c) {
        ST.cur.ap = Math.max(0, ST.cur.ap - neutralAP(ST, c)[0]); // Neutral Action: Strenuous / Worthwhile Effort
        log(
          (val ? "Equipped " : "Unequipped ") +
            (cl ? ST.clothes[+m[2]].name : ST.items[+m[2]].label || BYKEY[ST.items[+m[2]].key].n),
          "−" + c + " AP"
        );
      }
    }
  }
  if (path === "id.genitals") setTimeout(() => lockSweep("Genitals changed to " + val + "."), 0);
  if (/^chars\.\d+\.on$/.test(path) && !val) setTimeout(() => lockSweep(), 0);
  // Dedicated Warrior's exchange: a count typed past its limit, or past the Mana or MR there is, stops at what can be bought
  {
    const m = path.match(/^chars\.\d+\.adv\.(buy|roll)\.(\w+)\.(MM|MR)$/);
    if (m && val > 0) {
      const b = m[1] === "buy" ? DW_BUY.find(x => x[0] === m[2]) : null,
        cost = b ? b[m[3] === "MM" ? 2 : 3] : DW_ROLL[m[3] === "MM" ? 0 : 1];
      let n = Math.min(val | 0, b ? b[4] : 999),
        k = 0;
      setPath(path, n);
      while (n > 0 && k++ < 6) {
        const left = compute(ST).stats[m[3]];
        if (left >= 0) break;
        n = Math.max(0, n - Math.ceil(-left / cost));
        setPath(path, n);
      }
      if (n !== val) setTimeout(() => showToast("Only " + n + " can be bought (" + cost + " " + m[3] + " each)"), 0);
    }
  }
  if (path === "preg.stage" && val && !ST.status.some(s => s.name === "Pregnant"))
    ST.status.push({ name: "Pregnant", turns: null });
  if (path === "preg.stage" && !val) ST.status = ST.status.filter(s => s.name !== "Pregnant");
  if (/^bc\.\d+\.str$/.test(path)) {
    const o = getPath(path.replace(/\.str$/, ""));
    if (o.temp == null || o.temp > val) o.temp = val;
  }
}
function curMaxClamp() {
  const s = C.stats;
  ST.cur.mm = clamp(ST.cur.mm, 0, Math.max(s.MM, ST.cur.mm > s.MM ? s.MM : ST.cur.mm));
}

// a weapon's Extra Physical Damage including its modifications (Material Means, Size Matters: Enlarged)
function itemEPD(o) {
  const e = BYKEY[o.key];
  if (!e) return 0;
  const t = tierOf(e, o, 1);
  const base = ((t && t[1]) || {}).EPD || 0;
  let ep = base;
  for (const m of o.mods || []) {
    if (!m || typeof m === "string") continue;
    const R = MODS[m.n];
    if (R && R.epd) ep += R.epd(o, m, base);
  }
  if (o.combo && o.combo.craft) ep += itemEPD(o.combo.craft); // Combo Craft: both Items' effects
  return ep + idealEPD(o, base); // Tsukumogami · Ideal (reg/mods-tsuku.js)
}
function rollBreakdown(list) {
  return list
    .filter(c => c.v !== 0 || c.op !== "+")
    .map(c => (c.op === "+" ? sgn(c.v) : c.op === "*" ? "×" + c.v : "÷" + c.v) + " " + c.src)
    .join(" · ");
}

// Charge (Polemokinesis, Energy Blast): damage held for the holder's next Attack, up to 3, lost when an Offensive Roll lands on them
let LAST_BAR_COST = 0; // the Mana the last Barrier Roll cost (Barrier Refund)
let ATK_PD = 0; // the Physical Damage (BPD + EPD) of the Attack being rolled (Deadly Shape: Flat)
function chargeAdd(t, v, src) {
  const L = (t.cur.charged = t.cur.charged || []);
  const mx = chargeMax(t); // three, or six with Battery Charge
  if (L.length >= mx) {
    note(tabName(t) + " already holds " + mx + " Charges.");
    return "";
  }
  L.push({ v, src });
  return "+" + v + " damage held for " + tabName(t) + "'s next Attack (" + L.length + " of " + mx + ")";
}
function doCombatRoll() {
  HID_E = null;
  SENT_LAST = [];
  const R = ST.roll,
    d = C.dice;
  const frag0 = fragSnap(R); // the sheet before this roll, for a Reroll (Fragment) of it
  // what stops a roll was looked up before it got here (rollgate.js, reg/core.js)
  const Q = rollParts(),
    { type, key, spell, ts, sr } = Q;
  R.part = Q.part;
  if (sr)
    metaUsed(
      ST,
      E.find(e => e.n === sr.name)
    );
  // Offensive Roll Limit (Base Mechanics): Combine several of the same Action into one roll (roll.acts)
  const offX = offRollExempt(R, key, spell),
    cmb = offX ? 1 : cmbN(ST);
  delete R._slipN;
  if (key === "LEW" && R.slip && !spell) {
    const L = slipNow();
    if (L > 0) {
      ST.cur.ap = Math.max(0, ST.cur.ap - L);
      R._slipN = L;
    }
  }
  const swift = swiftOn(),
    sk = swift ? "EVA" : key,
    counter = !!(R.counter && R.vs && R.vs === R.counter.vs);
  if (ST.cur.anima && (spell || ts || OFFR.includes(key))) {
    const mc =
      spell || ts
        ? Math.max(
            0,
            fl(
              (spell ? fociCost(ST, spell.tier, R.spType || "Single", "Normal", spell.pens) : tsMana(ts)) /
                (regRule(ST, "animaHalf") ? 2 : 1) /
                cxAnimaX(ts)
            )
          )
        : 10;
    if (spell || ts) ST.cur.freeMana = 1;
    if (regFirst("animaPay", ST, mc)) {
    } else {
      const e = fxNamed(ST, "Anima cost");
      if (e) e.mods.HP = (e.mods.HP | 0) - mc;
      else
        addEffect(ST, {
          name: "Anima cost",
          src: "Anima",
          mods: { HP: -mc },
          note: "Max HP spent on Anima (restored when the battle ends)"
        });
      log("Anima", "Max HP −" + mc);
    }
  }
  if ((spell || ts) && R.womb && womanhoodOK()) {
    ST.cur.freeMana = 1;
    ST.cur.wombCast = 1;
    const tier = spell ? spell.tier : tsTier(ts),
      tp = ts ? tsType(ts) : R.spType || "Single";
    const v = (WOMB_COST[tier] || [0, 0, 0])[["Single", "AOE", "Omni"].indexOf(tp)] | 0;
    ST.cur.mrDebtNext = (ST.cur.mrDebtNext | 0) + v;
    log("Womanhood", "Cast with the Womb: 0 AP, 0 Mana · MR −" + v + " next turn");
  }
  {
    const g = actGate(key, spell, ts);
    if (g === "fatigue") {
      ST.cur.fatigue = 1;
      log("Fatigue", "Failed Resistance: this Spell costs double Mana");
    } else if (g && rollAnyway()) {
      if (!RULES_IGNORED.includes(g)) log("Rule ignored", g);
    } else if (g) {
      log("✕ Action lost", g);
      if (OFFR.includes(key) && auto("actAP") && ST.cur.ap > 0) ST.cur.ap--;
      commit();
      return;
    }
  }
  // a Spell that Fatigue made dearer just now
  if (ST.cur.fatigue && !rollAnyway()) {
    const m = manaStop(Q);
    if (m) {
      log("✕ " + m[0], m[1]);
      commit();
      return;
    }
  }
  if (ts && !key) {
    const c = manaAdj(tsMana(ts), true);
    if (auto("spellMana")) payMana(c);
    const w = ST.cur.wombCast ? 0 : apCostOf(null, ts);
    delete ST.cur.wombCast;
    let apT = "";
    if (ST.roll.autoAP !== false && auto("actAP") && w && ST.cur.ap > 0) {
      ST.cur.ap = Math.max(0, ST.cur.ap - w);
      apT = " · −" + w + " AP";
      ST.cur.discount = 0;
    }
    // Singularity: a Chronokinesis / Spatiokinesis Spell's effects are delayed (paid now; singRun applies them on that Turn)
    // Incantation: the effects are delayed to their Next Turn (the same queue)
    const sgS = !ST.cur.singRun && typeof singDelay === "function" ? singDelay(ST, ts.name) : 0,
      incD = !sgS && !ST.cur.singRun && ST.cur.incant && !amdusiasOn(ST) ? 1 : 0, // Amdusias: no delay
      sgD = sgS || incD;
    if (sgD)
      (ST.cur.singQ = ST.cur.singQ || []).push(
        Object.assign(
          {
            type: R.type,
            vs: R.vs || "",
            spType: R.spType || "",
            at: ST.cur.turn + sgD,
            name: ts.name,
            cost: c
          },
          incD ? { incant: 1 } : {}
        )
      );
    const dny = denyNow(ST, "Neutral"); // Denied (reg/physical.js)
    if (dny && sgD) ST.cur.singQ.pop();
    const fx = dny
      ? " · " + dny
      : incD
        ? " · Incantation: its effects come on their Next Turn (Damage or an Oral Lewd interrupts it)"
        : sgD
          ? " · Singularity: its effects are delayed " + sgD + " Turns (to Turn " + (ST.cur.turn + sgD) + ")"
          : spellFx(ts) + castFx(ts, c);
    cyAbsorb(ST, c, fxTargets(ts));
    CY_JUST = null;
    talismanUse(tsTier(ts));
    clearSpellFlags();
    ST.cur.actedTurn = ST.cur.turn;
    log(
      "Spell: " + ts.name,
      tsTier(ts) +
        " " +
        tsType(ts) +
        " (Neutral Action) · −" +
        c +
        " " +
        (payWith() === "MM" ? "Mana" : payWith()) +
        apT +
        (fx || " · apply its effect from the rule text")
    );
    if (REG_N) regFire("spellCast", ST, ts.name);
    commit();
    return;
  }
  let dice = rollDie(Q) || 10; // a Disabled die rolled anyway (ruleFree): d10
  const imperious = imperiousOn(type);
  const sf = spell ? spellFormOn(ST) : null;
  if (key) {
    const [dv, dn] = fxDiceVs(key, dice);
    if (dn && !R.override) dice = dv || 10;
  }
  if (sr && sr.dice && !R.override) {
    const d = typeof sr.dice === "function" ? sr.dice() : sr.dice;
    if (d) dice = d;
  }
  if (chargeStop(key) === "") {
    const T = rollTargets();
    placeIn(ST, groupOf(T[0]).id);
    R.charge = false;
    if (dwFor(ST, "charge")) R._chargeDW = 1; // Dedicated Warrior (~Movement~): +10 Extra Physical Damage on this Attack
    log("Charge!", "Moved Near " + tabName(T[0]));
  }
  const cc = corrCast(key); // a Corrupted Elemental's roll made as a Combat Spell or Breath (specials.js)
  let ccCost = 0;
  if (cc && cc.spell) ccCost = manaAdj(fociCost(ST, cc.spell.tier, "Single", cc.md, cc.spell.pens), true);
  let spCost = 0;
  if (spell) {
    const md = R.spMode || "Normal",
      tp = R.spType || "Single";
    spCost = manaAdj(boostAOE(fociCost(ST, spell.tier, tp, md, spell.pens), tp), true);
    spCost = castExtras(spCost, tp);
    if (md === "Charge") {
      const ct = R.vs && tabOf(R.vs) && isAlly(tabOf(R.vs), ST) ? tabOf(R.vs) : ST;
      const cr = chargeAdd(ct, spell.dmg, "Charge · " + spell.tier + " (" + tabName(ST) + ")");
      if (!cr) {
        commit();
        return;
      }
      if (auto("spellMana")) payMana(spCost);
      if (auto("actAP") && ST.cur.ap > 0) ST.cur.ap--;
      clearSpellFlags();
      log(
        "Charge · " + spell.tier,
        cr +
          " · −" +
          spCost +
          " Mana · −1 AP. Lost if " +
          tabName(ct) +
          " is hit; used up by the next Attack." +
          regText(regFire("chargeSpell", ST, spell))
      );
      commit();
      return;
    }
  }
  if (ts) spCost = castExtras(manaAdj(tsMana(ts), true), tsType(ts));
  const flatL = [],
    mulL = [];
  const use = l =>
    l.forEach(c => {
      if (c.op === "+") {
        if (c.v) flatL.push(c);
      } else mulL.push(c);
    });
  let [raw, fxRawNotes] = fxRaw(type, rnd(dice), dice, key);
  const diso = DISO; // Disoriented: [lower, higher] raw roll
  let add = 0,
    mul = 0,
    div = 0,
    lines = fxRawNotes.slice();
  if (R.feint && regRule(ST, "feint") && ["ATT", "GRA", "LEW", "VIO"].includes(key)) {
    // Dedicated Warrior (~Technique~): Two Additional Physical Offensive Rolls
    const more = Array.from({ length: dwFor(ST, "feint") ? 2 : 1 }, () => rnd(dice));
    lines.push(
      "Feint: rolled " +
        (more.length > 1 ? [raw].concat(more).join(", ") + ", highest kept" : raw + " and " + more[0] + ", higher kept")
    );
    raw = Math.max(raw, ...more);
    R.feint = false;
  }
  if (sr && sr.cxp && !swift) {
    const [r, t] = cxpRaw(sr.cxp, raw, dice);
    raw = r;
    if (t) lines.push(t);
  }
  if (key) {
    const dn = fxDiceVs(key, dice)[1];
    if (dn) lines.push(dn);
  }
  let total;
  if (type === "CHA") {
    add = C.g("CHA").add | 0; // Item Modifications, a Dubious Consumable
    lines.push(rollBreakdown(C.g("CHA").list));
  }
  if (sk) {
    const mk = (sr && sr.modKey && sr.modKey()) || sk, // the Modifiers of a Different Roll (Deception)
      tt = C.g(mk);
    if (mk !== sk) lines.push("Modifiers of " + RNAME[mk]);
    add = tt.add;
    mul = tt.mul;
    div = tt.div;
    if (tt.zero) mul = 0;
    lines.push(rollBreakdown(tt.list));
    use(tt.list);
    if (R.zone2) {
      const z = C.g(sk, R.zone2);
      add += z.add;
      mul += z.mul;
      div += z.div;
      if (z.list.length) {
        lines.push("zone " + ZONENAME[R.zone2] + ": " + rollBreakdown(z.list));
        use(z.list);
      }
    }
    // defending an incoming roll: its "vs" mods (vs Curse, vs Violate, vs Enthrallment), set by incDefend
    (R.vsKind || [])
      .filter(k => k !== R.zone2)
      .forEach(k => {
        const z = C.g(sk, k);
        if (z.list.length) {
          add += z.add;
          mul += z.mul;
          div += z.div;
          lines.push((ZONENAME[k] || k.replace(/^PART:/, "")) + ": " + rollBreakdown(z.list));
          use(z.list);
        }
      });
    if (sk === "EVA" && (R.vsKind || []).includes("SPELL") && crocellOn(ST)) {
      mul += 2;
      lines.push("×2 against Spells (Crocell)");
      mulL.push({ src: "Crocell: Flow", op: "*", v: 2 });
    }
    if (R.part) {
      const z = C.g(sk, "PART:" + R.part);
      if (z.list.length) {
        add += z.add;
        mul += z.mul;
        div += z.div;
        lines.push(R.part + ": " + rollBreakdown(z.list));
        use(z.list);
      }
    }
    if (ST.cur.persona && regRule(ST, "persona")) {
      add = -add;
      lines.push("Alt-Ego persona: modifiers flipped");
    }
    {
      const uz = useZone(R.part);
      if (uz && R.zone2 !== uz) {
        const z = C.g(sk, uz);
        if (z.list.length) {
          add += z.add;
          mul += z.mul;
          div += z.div;
          lines.push(R.part + ": " + rollBreakdown(z.list));
          use(z.list);
        }
      }
    }
    if (spell || (cc && cc.spell)) {
      const md = R.spMode || "Normal";
      // Rapid's "Double Roll" doubles the number rolled (user ruling 2026-11-20; Rapid Breath instead rolls twice, soul-a-d.js)
      if ((/Rapid/.test(md) && md !== "Rapid+Power+Dense") || md === "Rapid+Power+Dense") {
        mul += 2;
        lines.push("×2 Rapid casting");
        mulL.push({ src: "Rapid casting", op: "*", v: 2 });
      }
      if (/Power/.test(md) && md !== "Rapid+Power+Dense") {
        div += 2;
        lines.push("÷2 Power casting");
        mulL.push({ src: "Power casting", op: "/", v: 2 });
      }
    }
    // Long Reach: All Physical Offensive Rolls made with Arms (an Arm, or a held weapon) are Doubled against Near Opponents
    if (
      ["ATT", "GRA", "LEW", "VIO"].includes(key) &&
      !spell &&
      !ts &&
      (/Arm/.test(R.part || "") || (R.weapon && !R.part)) &&
      regRule(ST, "longReach")
    ) {
      const T = rollTargets().filter(t => t !== ST);
      if (T.length && T.every(t => rangeBetween(ST, t) === "Near")) {
        mul += 2;
        lines.push("×2 Long Reach (Arms vs Near)");
        mulL.push({ src: "Long Reach", op: "*", v: 2 });
      }
    }
    // an Exotic Dildo's (or a Strap-On's) Exotic Meat: Drill Bit, Prehensile Worm, Bumpy Ride (reg/item-expendables.js exoUse)
    const exo = key === "VIO" && !spell && !ts ? exoUse(ST).fx : "";
    if (exo === "drill") {
      mul += 2;
      lines.push("×2 Drill Bit");
      mulL.push({ src: "Drill Bit", op: "*", v: 2 });
    }
    if (exo === "worm") {
      div += 2;
      lines.push("÷2 Prehensile Worm");
      mulL.push({ src: "Prehensile Worm", op: "/", v: 2 });
    }
    if (exo === "bumpy") {
      add -= 5;
      lines.push("−5 Bumpy Ride");
    }
    if (
      OFFR.includes(key) &&
      /Arm/.test(R.part) &&
      C.hpOf(R.part) <= 0 &&
      !(key === "GRA" && regRule(ST, "deathGrip"))
    ) {
      div += 2;
      lines.push("÷2 " + R.part + " at 0 HP");
      mulL.push({ src: R.part + " at 0 HP", op: "/", v: 2 });
    }
  }
  // a special's own roll bonus (sr.bonus(st) → [n, label]; Waist Grab with Dedicated Warrior)
  if (sr && sr.bonus && !sr.noMods) {
    const b = sr.bonus(ST);
    if (b) {
      add += b[0];
      lines.push(sgn(b[0]) + " " + b[1]);
    }
  }
  ((sr && sr.factor && sr.factor()) || []).forEach(([m, v, t]) => {
    mul += m;
    div += v;
    lines.push((m ? "×" + m : "÷" + v) + " " + t);
    mulL.push({ src: t, op: m ? "*" : "/", v: m || v });
  });
  terrRollX(ST, key, !!spell || !!ts).forEach(([m, v, t]) => {
    mul += m;
    div += v;
    lines.push((m ? "×" + m : "÷" + v) + " " + t);
    mulL.push({ src: t, op: m ? "*" : "/", v: m || v });
  });
  const mo = soulRec(ST, "Master of One"); // their own, or an item's (Endow: the roll picked on the item)
  if (swift) lines.push("Swift Form: rolled with Evasion dice & modifiers");
  let factor = factorOf(mul, div);
  if (sk && C.g(sk).zero) factor = 0;
  if (mo && key) {
    const r = (tierOf(BYKEY[mo.key], mo, 1)[5] || {}).static100;
    if (r && r !== key && !masteryOn(ST, "Master of One")) {
      // Mastery: the other rolls aren't halved
      factor = factorOf(mul, div + 2);
      lines.push("÷2 Master of One (not chosen roll)");
      mulL.push({ src: "Master of One (not chosen roll)", op: "/", v: 2 });
    }
  }
  if ((sr && sr.noMods) || (sf && sf.noMods)) {
    add = 0;
    factor = 1;
    lines.push((sf || sr).name + ": dice modifiers don't apply");
  }
  if (R.noBonus) {
    if (add > 0) {
      lines.push("Sacratus: Evasion bonuses ignored (" + sgn(add) + ")");
      add = 0;
    }
    if (factor > 1) {
      lines.push("Sacratus: Evasion multipliers ignored");
      factor = 1;
    }
  }
  // a Super Giant's Power Attack: "Any Attack Bonuses they have will not be applied"
  if (key === "ATT" && sizeAtk(ST) === "power") {
    const b = flatL.filter(c => c.v > 0).reduce((a, c) => a + c.v, 0);
    if (b || factor > 1) lines.push("Power Attack: Attack Bonuses ignored" + (b ? " (" + sgn(b) + ")" : ""));
    add -= b;
    if (factor > 1) factor = 1;
  }
  const imbDue = key && !(sf && sf.noImbue) && !(sr && sr.noImbue) ? imbueDue(key) : { L: [], ap: 0 };
  if (imbDue.ap && ST.cur.ap < imbDue.ap) {
    log(
      "✕ Not enough AP to Imbue",
      imbDue.L.join(", ") + " costs " + imbDue.ap + " AP the first time on this action (have " + ST.cur.ap + ")"
    );
    commit();
    return;
  }
  const imb = key && !(sf && sf.noImbue) && !(sr && sr.noImbue) ? activeImbues(key) : [];
  if (imb.length) lines.push("Imbued: " + imb.join(", "));
  {
    const ip = imbuePay(imbDue);
    if (ip) lines.push(ip);
  }
  const corr = corrSpend(R),
    sit = +R.sit || 0,
    tgt = (() => {
      let v = vsPenalty();
      if (v === null) v = R.target === "" ? 0 : +R.target;
      const cf = key === "ATT" && v < 0 && fxFlag(ST, "cocoonFlip"), // Mana Cocoon Imbued with Ventus
        T1 = cf ? rollTargets() : [];
      if ((imb.some(n => IMBUE[n].flipPen) || (T1.length === 1 && TAB_ID(T1[0]) === cf.flags.cocoonFlip)) && v < 0) {
        lines.push("Ventus: " + v + " → +" + -v);
        v = -v;
      }
      return v;
    })(),
    rp = rangePenalty(!!(spell || ts), !!(spell || ts) || OFFR.includes(key), key);
  const foc = ST.cur.focus | 0,
    focX = dwFocus(ST) ? 2 : 1; // Dedicated Warrior (~Technique~): 1 AP = +10 To Roll & +20 Damage
  if (foc) lines.push("+" + 5 * focX * foc + " Focused Release (" + foc + " AP)");
  // No Need for Spells with Dedicated Warrior (~Technique~): Immunity to Attack Penalties on Physical Attacks
  const nnfs = key === "ATT" && !spell && !ts && C.flags.attackD100 && dwFor(ST, "attackD100");
  // a Marked target: Offensive Rolls against it ignore negative modifiers
  const mk =
      nnfs ||
      (OFFR.includes(key) &&
        (() => {
          const T0 = rollTargets();
          return T0.length === 1 && markAim(T0[0]);
        })()),
    pos = v => (mk ? Math.max(0, v) : v);
  if (mk) {
    const neg = flatL.filter(c => c.v < 0).reduce((a, c) => a + c.v, 0);
    add -= neg;
    if (factor < 1) factor = 1;
    if (neg || corr < 0 || sit < 0 || tgt < 0 || rp < 0)
      lines.push((nnfs ? "No Need for Spells" : "Marked target") + ": negative modifiers ignored");
  }
  if (cmb > 1 && (key === "GRA" || key === "CUR")) {
    const v = 4 * (cmb - 1);
    flatL.push({ src: "Combined ×" + cmb, v, op: "+" });
    add += v;
    lines.push("Combined ×" + cmb + ": +" + v);
  }
  total = fl(raw * factor) + add + pos(corr) + pos(sit) + pos(tgt) + pos(rp) + 5 * focX * foc;
  const cap = imperious ? 200 : Math.max(d.cap || 100, (sf && sf.dice) || 0);
  let staticNote = "";
  if (C.flags.static50 && key && (OFFR.includes(key) || ["EVA", "BAR", "RES", "SHD", "CHA"].includes(key))) {
    total = typeof refinedHas === "function" && refinedHas(ST, "Master Of None") ? 70 : 50; // Refined Gold: Static Strength 70
    staticNote = "Master of None: static " + total;
  } else if (idealStatic50(ST, type)) {
    total = 50;
    staticNote = "Master Of None (Ideal item): static 50";
  }
  if (mo && key && (tierOf(BYKEY[mo.key], mo, 1)[5] || {}).static100 === key) {
    total = d.cap === 200 ? 200 : 100;
    staticNote = "Master of One: static " + total;
  }
  {
    const w0 = R.weapon && ST.items.find(o => o.id === R.weapon),
      vs0 = R.vs || "";
    if (
      w0 &&
      regRule(ST, "concealedSurprise") &&
      w0.wasHidden &&
      w0.eqTurn === ST.cur.turn &&
      ((w0.csUsed || {})[vs0] | 0) < (dwFor(ST, "concealedSurprise") ? 2 : 1)
    ) {
      total *= 2;
      (w0.csUsed = w0.csUsed || {})[vs0] = (w0.csUsed[vs0] | 0) + 1;
      staticNote = (staticNote ? staticNote + "; " : "") + "Concealed Surprise ×2";
    }
  }
  if (imb && imb.includes("Malignus") && regBoost(ST, "malignusAgain")) {
    total *= 2;
    staticNote = (staticNote ? staticNote + "; " : "") + "Malignus taken again ×2";
  }
  if (!fxFlag(ST, "noClamp")) total = clamp(total, 1, d.noCap && d.noCap.has(key) ? Infinity : cap); // dice noCap: those rolls can pass the cap
  {
    const bc = !spell && !ts && bcRoll(ST); // through Portals: two d100 are the Strength (Border Crossing, reg/magic-a-e.js)
    if (bc) {
      total = bc.v;
      staticNote = bc.txt;
    }
  }
  {
    const T0 = rollTargets()[0],
      sn = t => {
        staticNote = (staticNote ? staticNote + "; " : "") + t;
      };
    if (key === "VIO" && T0 && R.vsZone === "O" && fxFlag(T0, "vacuum")) {
      total = fl(total / 2);
      sn("Vacuum Sealed ½");
    }
    if (key === "STR" && holdsOf(ST).pen.some(x => x.hole === "Oral" && fxFlag(x.t, "vacuum"))) {
      total = fl(total / 2);
      sn("Vacuum Sealed ½");
    }
    if (ST.cur.reuse && ST.cur.reuse.turn != null && ST.cur.reuse.turn !== ST.cur.turn) delete ST.cur.reuse; // only from their Current Turn
    if (key && ST.cur.reuse && (ST.cur.reuse.any || ST.cur.reuse.type === key)) {
      total = ST.cur.reuse.total;
      sn("Mother of Learning: reused " + total);
      delete ST.cur.reuse;
    }
    if (key) rollHistAdd(key, total);
  }
  {
    const gg = gigoNow(ST, key, spell || ts);
    if (gg) {
      total = gg.flags.gigo;
      staticNote = (staticNote ? staticNote + "; " : "") + "GIGO: " + total;
    }
    const [ft, fn] = fxResult(raw, dice, total, cap);
    if (fn) {
      total = ft;
      staticNote = (staticNote ? staticNote + "; " : "") + fn;
    }
  }
  // Audacious: the d2 doubles (1) or zeroes (2) the chosen one, the Roll Result here or the Damage Dealt (aud, applied after
  // every other damage multiplier below)
  let aud = 1;
  if (ST.cur.audacious) {
    const r2 = rnd(2),
      onDmg = ST.cur.audacious === "dmg";
    const x = r2 === 1 ? 2 : 0;
    if (onDmg) aud = x;
    else total = x ? total * 2 : 0;
    staticNote =
      (staticNote ? staticNote + "; " : "") +
      "Audacious d2 = " +
      r2 +
      (x ? ": ×2" : ": 0") +
      (onDmg ? " (Damage)" : " (Roll)");
    delete ST.cur.audacious;
  }
  {
    const ow = oriasTake(ST, key || (spell || ts ? "ATT" : ""));
    if (ow) {
      total = ow;
      staticNote = (staticNote ? staticNote + "; " : "") + "Orias, chosen: static " + ow;
    }
  }
  // Disoriented: the total the higher of the two rolls would have made (both failing: 5 True Damage to one of their own parts)
  const disoHi = diso
    ? /static/i.test(staticNote)
      ? total
      : clamp(total + fl(diso[1] * factor) - fl(diso[0] * factor), 1, fxFlag(ST, "noClamp") ? Infinity : cap)
    : null;
  const top = raw >= dice - fl(dice * 0.2) + 1,
    bot = raw <= fl(dice * 0.2);
  if (corr) {
    ST.cur.corrSpent += Math.abs(corr);
    R.corr = 0;
  }
  let dmgTxt = "",
    outDmg = 0,
    apbX = 0; // 1: the damage was doubled by Armor Piercing Blow
  if (type === "ATT" || spell || (sr && !sr.spell && key === "ATT" && !sr.noDmg && !sr.dmg)) {
    const s = C.stats;
    let epd = s.EPD;
    const weps = ST.items.filter(i => i.eq && itemIs(i, "weapon"));
    if (R.weapon && !R.breathless && !(sr && sr.allWeapons)) {
      const all = weps.reduce((a, o) => a + itemEPD(o), 0);
      const w = weps.find(o => o.id === R.weapon);
      epd = s.EPD - all + (w ? itemEPD(w) : 0) - ammoElsewhere(ST, R.weapon);
      if (w && ST.cur.dispose === w.id) {
        const dx = dwFor(ST, "disposeWeapon") ? 4 : 3; // Dedicated Warrior (~Item Mastery~): Extra Physical Damage is Quadrupled
        epd += itemEPD(w) * (dx - 1);
        w.od = 0;
        w.eq = false;
        w.label = (w.label || "Weapon") + " (broken)";
        delete ST.cur.dispose;
        lines.push("Disposable Weapon: EPD ×" + dx + ", weapon broken");
      }
    }
    // Silk Hiding Steel (pdFixed): no Extra Physical Damage, except a Ranged Weapon's (a Melee Weapon's with Sharpshooter: rule
    // anyRange); Explosives and Items shot with R.O.C.K.E.T carry their own damage
    if (C.flags && C.flags.pdFixed) {
      const w = R.weapon && !R.breathless && weps.find(o => o.id === R.weapon);
      epd = w && (/^Ranged/.test((tierOf(BYKEY[w.key], w, 2) || [""])[0]) || regRule(ST, "anyRange")) ? itemEPD(w) : 0;
    }
    const pe = R.part && !(C.flags && C.flags.pdFixed) ? C.g("EPD", "PART:" + R.part).add : 0;
    if (pe) epd += pe;
    const mw = type === "ATT" && !spell && !R.weapon ? morphEPD(ST, R.part) : 0; // True Shapeshifter: only on Attacks made with it
    if (mw) {
      epd += mw;
      lines.push("Morphed Weapon (" + R.part + "): +" + mw);
    }
    const uhd = type === "ATT" && !spell ? uhWeaponDmg(ST, C) : null; // a Weapon wielded with Unseen Hand (reg/magic-r-y.js)
    let dmg = spell ? spell.dmg : uhd !== null ? uhd : fl((s.BPD + epd) * C.pdFactor);
    ATK_PD = spell ? 0 : dmg;
    if (uhd !== null) lines.push("Unseen Hand: the Weapon's own damage (no BPD)");
    const md = R.spMode || "Normal";
    if (spell && /Rapid/.test(md)) dmg = fl(dmg / 4);
    if (spell && /Power/.test(md)) dmg *= expOn() ? 6 : 3; // Explosive Power
    if (spell && md === "Rapid+Power+Dense") dmg = spell.dmg * (expOn() ? 6 : 3);
    const extra = [];
    if (sf && sf.dmgX) {
      const x = sf.dmgX(ST);
      if (x && x !== 1) {
        dmg *= x;
        extra.push(sf.name + " ×" + x);
      }
    }
    {
      const ch = type === "ATT" ? ST.cur.charged : null;
      if (ch && ch.length) {
        const v = ch.reduce((a, c) => a + (c.v | 0), 0);
        dmg += v;
        extra.push("+" + v + " Charge");
        delete ST.cur.charged;
      }
    }
    const sac = type === "ATT" ? ST.cur.sacrifice | 0 : 0;
    if (sac) {
      dmg += sac;
      extra.push("+" + sac + " Body Sacrifice");
      delete ST.cur.sacrifice;
    }
    if (foc) {
      dmg += 10 * focX * foc;
      extra.push("+" + 10 * focX * foc + " Focused Release");
    }
    {
      if (R._chargeDW) {
        if (type === "ATT" && !spell) {
          dmg += 10;
          extra.push("+10 Charge!");
        }
        delete R._chargeDW;
      }
      const xb = type === "ATT" && !spell ? ST.cur.xDmg : null;
      if (xb && xb.v) {
        dmg += xb.v;
        extra.push("+" + xb.v + " " + xb.src);
      }
    }
    // Armor Piercing Blow: Double Damage on a top-20% roll; Dedicated Warrior (~Damage~): the Top Sixty Percent
    const apb =
      auto("dmgRules") &&
      (top || (dwFor(ST, "armorPiercing") && raw > dice - fl(dice * 0.6))) &&
      !spell &&
      regRule(ST, "armorPiercing");
    if (apb) {
      dmg *= 2;
      apbX = 1;
    }
    {
      const ocB = regBoost(ST, "overchargeTop40"),
        ocTop = ocB ? raw >= dice - fl(dice * 0.4) + 1 : top;
      if (auto("dmgRules") && spell && ocTop && regRule(ST, "overcharged")) {
        dmg = Math.ceil(dmg * 1.5);
        extra.push("Overcharged ×1.5 (top " + (ocB ? 40 : 20) + "%)");
      }
    }
    if (auto("dmgRules") && !spell && type === "ATT") {
      const pt = R.part || "";
      const cl = ST.chars.find(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === "Dangerous Claws"),
        cn = cl && BYKEY[cl.key].t ? (BYKEY[cl.key].t[cl.tier | 0] || [""])[0] : "";
      if (/Horn/.test(pt) && regBoost(ST, "hornDouble")) {
        dmg *= 2;
        extra.push("Horns ×2 (Draconic Spirit)");
      } else if (
        !R.weapon &&
        cl &&
        !clawsIn(ST) &&
        regBoost(ST, "clawDouble") &&
        ((/Hands/.test(cn) && /Arm/.test(pt)) || (/Feet/.test(cn) && /Leg/.test(pt)))
      ) {
        dmg *= 2;
        extra.push("Claws ×2 (Draconic Spirit)");
      }
    }
    if (auto("dmgRules") && spell && imb.length && castTongue(ST) && regBoost(ST, "tongueDouble")) {
      dmg *= 2;
      extra.push("Tongue ×2 (Draconic Spirit)");
    }
    if (auto("dmgRules") && spell && castTongue(ST) && amdusiasOn(ST)) {
      dmg *= 2;
      extra.push("Tongue ×2 (Amdusias)");
    }
    if (sr && sr.halfDmg) {
      dmg = fl(dmg / 2);
      extra.push(sr.name + " ½");
    }
    if (quickStrikeNow(ST)) {
      dmg = fl(dmg / 2);
      extra.push("Quick Strike ½");
    }
    if (C.horde && C.horde.idx > 1 && key === "ATT") {
      dmg *= C.horde.idx;
      extra.push("Horde (" + C.horde.name + ") ×" + C.horde.idx);
    } // Direct Damage by Unit Size (Spells too, key ATT: ruling)
    {
      const T0 = rollTargets()[0];
      if (T0 && T0.enemy && T0.enemy.horde && regBoost(ST, "hordeDouble")) {
        dmg *= 2;
        extra.push("One-Man Army ×2 vs a Horde");
      }
      if (T0 && (ENC.infoSeduced || []).some(x => x.t === TAB_ID(T0) && x.side === sideOf(ST))) {
        dmg *= 2;
        extra.push("Info Seducer ×2");
      }
    }
    {
      const ak = spell ? "SPELL" : "PHYS";
      if (autoSugNow(ak)) {
        dmg *= 3;
        extra.push("Autosuggestion ×3");
      }
      const aq = ST.cur.autoSugQuarter;
      if (aq && aq.turn === ST.cur.turn && aq.k.includes(ak)) {
        dmg = fl(dmg / 4);
        extra.push("Autosuggestion backlash ¼");
      }
    }
    if (R.assassin && regRule(ST, "assassin")) {
      const ax = dwFor(ST, "assassin") ? 3 : 2; // Dedicated Warrior (~Deception~): Triple Damage
      if (oncePerOpp(ST, "assassin", R.vs || "")) {
        dmg *= ax;
        extra.push("Assassin ×" + ax);
      } else extra.push("Assassin: once per Opponent per Turn (already used on them)");
      R.assassin = false;
    }
    {
      const ex = elemDmgX(ST, imb);
      if (ex.x !== 1) {
        dmg = fl(dmg * ex.x);
        extra.push(ex.txt);
      }
    }
    outDmg = dmg;
    dmgTxt = spell
      ? ` · ${spell.tier} ${R.spType || "Single"} spell (${md}) ${dmg} dmg · −${spCost} Mana`
      : ` · ${dmg} dmg (BPD ${s.BPD} + EPD ${epd}${pe ? " incl. " + pe + " from " + R.part : ""}) ${factorTxt(C.pdFactor)}`;
    if (spell && auto("spellMana") && !ST.cur.freeCast) payMana(spCost);
    if (spell && spell.wtBy) dmgTxt += tcWTUsed(ST, { o: spell });
    if (apb) dmgTxt += " · Armor Piercing Blow: ×2 (top 20%) included";
    if (extra.length) dmgTxt += " · " + extra.join(" · ");
    if (ST.dmgOnce && DMG_MAN.some(k => +(ST.manual || {})[k])) {
      DMG_MAN.forEach(k => delete ST.manual[k]);
      dmgTxt += " · one-roll damage modifiers applied and cleared";
    }
  }
  if (cc) {
    if (cc.spell && auto("spellMana")) payMana(ccCost);
    if (cc.after) cc.after();
    dmgTxt += " · as " + cc.name + (cc.spell ? " (−" + ccCost + " Mana)" : "") + ", Damage Potential " + cc.dmg;
  }
  if (ts) {
    if (auto("spellMana") && !ST.cur.freeCast) payMana(spCost);
    dmgTxt =
      ` · ${ts.name} (${tsTier(ts)} ${tsType(ts)} Spell) · ` +
      (ST.cur.freeCast ? "cast from " + ST.cur.freeCast.from + " (no Mana)" : "−" + spCost + " Mana") +
      (sr ? "" : " · effect from the rule text") +
      tcWTUsed(ST, ts);
  }
  if (sr && sr.dmg) {
    const sdF = (C.g("SD").mul || 1) / (C.g("SD").div || 1);
    apbX = 0;
    outDmg = sr.dmg({ tier: ts ? tsTier(ts) : null, sdF, top, raw, dice });
    if (C.horde && C.horde.idx > 1 && outDmg) {
      outDmg *= C.horde.idx;
      dmgTxt += " · Horde (" + C.horde.name + ") ×" + C.horde.idx;
    }
    if (R.assassin && regRule(ST, "assassin")) {
      if (oncePerOpp(ST, "assassin", R.vs || "")) outDmg *= dwFor(ST, "assassin") ? 3 : 2;
      else dmgTxt += " · Assassin: once per Opponent per Turn (already used on them)";
      R.assassin = false;
    }
    {
      const ex = elemDmgX(ST, imb);
      if (ex.x !== 1) {
        outDmg = fl(outDmg * ex.x);
        dmgTxt += " · " + ex.txt;
      }
    }
    dmgTxt += " · " + outDmg + " dmg" + (sr.note ? " (" + sr.note + ")" : "");
  }
  if (sr && sr.noDmg) outDmg = 0;
  if (cmb > 1 && key === "ATT" && outDmg) {
    outDmg *= cmb;
    dmgTxt += " · Combined ×" + cmb + ": " + outDmg + " damage (each Action added together)";
  }
  if (aud !== 1 && outDmg) {
    outDmg *= aud;
    dmgTxt += " · Audacious (applied last) " + (aud ? "×2" : "→ 0") + ": " + outDmg + " damage";
  }
  if (sr && sr.cost && sr.cost.SP) {
    ST.cur.sp = Math.max(0, ST.cur.sp - spCut(ST, sr.cost.SP));
    dmgTxt += " · −" + spCut(ST, sr.cost.SP) + " SP";
  }
  if (sr && sr.once) {
    const k = srUseKey(sr),
      U = (ST.cur.srUsed = ST.cur.srUsed || {});
    if (sr.dwTwice || dcAgainN(ST, sr.name) || iposX(ST, sr.name)) {
      const N = (ST.cur.srTwice = ST.cur.srTwice || {});
      N[k] = U[k] === ST.cur.turn ? Math.max(1, N[k] | 0) + 1 : 1;
    } else if (ST.cur.srTwice) delete ST.cur.srTwice[k];
    U[k] = ST.cur.turn;
    againSpend(ST, "s:" + k);
  }
  if (type === "BAR" && auto("barrierMana")) {
    const bc = manaAdj(raw, false);
    payMana(bc);
    LAST_BAR_COST = bc;
    dmgTxt += " · Barrier costs " + bc + " " + (payWith() === "MM" ? "Mana" : payWith());
  }
  if (counter) dmgTxt += " · " + (R.counter.kind === "parry" ? "Parry counter" : "Counter Dodge") + " (no AP)";
  const freeNow = ((ST.cur.free || {})[spell || ts ? "SPELL" : key] | 0) > 0; // spent at 0 AP too
  if (OFFR.includes(key) && R.autoAP !== false && auto("actAP") && !counter && (ST.cur.ap > 0 || freeNow)) {
    let w =
      ((sr && sr.noAP) || (cc && cc.breath)
        ? 0
        : sr && sr.cost && sr.cost.AP != null
          ? sr.cost.AP
          : apCostOf(spell, ts)) + babbleAP(ST, (sr && sr.name) || (ts && ts.name) || ""); // Animal Babble
    if (cmb > 1) w *= cmb; // each Combined Action pays its AP; extras (spreading the cheeks, slipping inside) once
    {
      const T0 = rollTargets()[0];
      if (key === "VIO" && T0 && R.vsZone === "A" && regRule(T0, "thickCheeks") && !(T0.pen.Ass | 0)) {
        w += 1;
        dmgTxt += " · +1 AP to spread " + tabName(T0) + "'s cheeks";
      }
    }
    if (w && freeUse(key, spell || ts)) {
      w = 0;
      R._free = 1;
      dmgTxt += " · free follow-up (0 AP)";
    }
    if (w && ST.cur.freeCast && ST.cur.freeCast.noAP) {
      w = 0;
      dmgTxt += " · a written Spell (0 AP)";
    }
    if (w && ST.cur.wombCast) {
      w = 0;
      dmgTxt += " · cast with the Womb (0 AP)";
    }
    delete ST.cur.wombCast;
    {
      const bd = ST.cur.bdraw;
      // Dedicated Warrior (~Item Mastery~): used Twice immediately afterwards for 0 AP
      if (
        w &&
        key === "ATT" &&
        R.weapon &&
        bd &&
        bd.id === R.weapon &&
        bd.turn === ST.cur.turn &&
        (bd.used | 0) < (dwFor(ST, "blindingDraw") ? 2 : 1)
      ) {
        w = 0;
        bd.used = (bd.used | 0) + 1;
        dmgTxt += " · Blinding Draw (0 AP)";
      }
    }
    if (w) {
      ST.cur.ap = Math.max(0, ST.cur.ap - w);
      dmgTxt += " · −" + w + " AP";
    }
    {
      // Pregnancy Glow (Stage 5): "+1 AP to All Opponents who Target her": once per turn for each Opponent who aims an Offensive
      // Roll at her (user ruling 2026-12-13; preg.glow keeps the turn each Opponent last had it)
      const T0 = rollTargets()[0];
      if (T0 && T0 !== ST && !isAlly(T0, ST) && T0.preg && String(T0.preg.stage) === "5" && !T0.preg.wait) {
        const G = (T0.preg.glow = T0.preg.glow || {});
        if (G[TAB_ID(ST)] !== ST.cur.turn) {
          G[TAB_ID(ST)] = ST.cur.turn;
          ST.cur.ap++;
          dmgTxt += " · +1 AP (" + tabName(T0) + "'s Pregnancy Glow)";
        }
      }
    }
    if (ST.cur.discount) {
      dmgTxt += " · Showboasting −" + ST.cur.discount + " AP";
      ST.cur.discount = 0;
    }
  }
  if (type === "ESC" && R.part && ST.bound[R.part]) {
    const bb = (ST.boundBy || {})[R.part],
      BB = bb && tabOf(bb.by);
    if (BB && /Fangs/.test(bb.with || "") && regBoost(BB, "fangHold")) {
      log("✕ Escape", R.part + " is held in " + tabName(BB) + "'s Fangs: Escape Rolls can't free it");
      commit();
      return;
    }
  }
  if (
    (type === "ESC" || (type === "RES" && R._escRes)) &&
    R.part &&
    ST.bound[R.part] &&
    ((ST.boundStr || {})[R.part] | 0) > 0
  ) {
    const bs = ST.boundStr[R.part] | 0,
      mate = (ST.boundPair || {})[R.part]; // held or Tied together: One Escape Roll per Turn frees both (holds.js)
    (ST.cur.escTry = ST.cur.escTry || {})[R.part] = ST.cur.turn;
    if (mate) ST.cur.escTry[mate] = ST.cur.turn;
    const tb = (ST.boundBy || {})[R.part],
      TH = tb && tabOf(tb.by);
    // Tight Hold: one more successful Escape (Dedicated Warrior ~Restrain~: Three in all)
    const thN = TH && regRule(TH, "tightHold") ? (dwFor(TH, "tightHold") ? 2 : 1) : 0,
      four = simEscFour(ST, R.part, total, bs);
    if (total >= bs) dmgTxt += epiphany(ST); // Haagenti
    if (four) dmgTxt += four;
    else if (total >= bs && tb && tb.need > 1 && (tb.hits | 0) + 1 < tb.need) {
      tb.hits = (tb.hits | 0) + 1;
      dmgTxt += " · " + tb.name + ": " + (tb.need - tb.hits) + " more Successful Escape Roll needed";
    } else if (total >= bs && thN && ((ST.cur.tight || {})[R.part] | 0) < thN) {
      const n = ((ST.cur.tight = ST.cur.tight || {})[R.part] = ((ST.cur.tight || {})[R.part] | 0) + 1);
      dmgTxt +=
        " · Tight Hold: " + (thN - n + 1) + " more successful Escape" + (thN - n + 1 > 1 ? "s" : "") + " needed";
    } else if (total >= bs && simEscHit(ST, R.part)) {
      dmgTxt += " · " + ST.cur._simTxt;
      delete ST.cur._simTxt;
    } else if (total >= bs) {
      if (ST.cur.tight) delete ST.cur.tight[R.part];
      ST.bound[R.part] = false;
      delete ST.boundStr[R.part];
      if (tb && tb.glob) {
        const gi = ST.items.findIndex(x => x.id === tb.glob);
        if (gi >= 0) ST.items.splice(gi, 1);
        dmgTxt += " · the Clingy Glob is removed";
      }
      if (ST.boundBy) delete ST.boundBy[R.part];
      if (mate && ST.bound[mate]) {
        ST.bound[mate] = false;
        if (ST.boundStr) delete ST.boundStr[mate];
        if (ST.boundBy) delete ST.boundBy[mate];
        dmgTxt += " · " + mate + " freed with it (held together)";
      }
      if (mate) {
        delete ST.boundPair[R.part];
        delete ST.boundPair[mate];
      }
      dmgTxt += " · vs Bound Roll Strength " + bs + ": " + R.part + " freed";
    } else {
      dmgTxt += " · vs Bound Roll Strength " + bs + ": still bound";
      if (disoHi != null && disoHi < bs) dmgTxt += disoBoth(ST);
      // Escape Artist: one more Escape after a failed one a turn (Dedicated Warrior ~Defense~: two)
      if (
        regRule(ST, "escapeArtist") &&
        (ST.cur.escArtist !== ST.cur.turn || (dwFor(ST, "escapeArtist") && (ST.cur.escArtistN | 0) < 2))
      )
        prompt_("Escape Artist", "The Escape failed. Roll one more Escape for " + R.part + "?", [
          { label: "Roll Escape again", fn: "escAgain", cls: "alt" },
          { label: "No", fn: "none" }
        ]);
    }
  }
  if (foc) delete ST.cur.focus;
  if (spell || ts) clearSpellFlags();
  if (OFFR.includes(key)) {
    if (!offX) offRollAdd(ST);
    ST.cur.actedTurn = ST.cur.turn;
    // an Attack Roll made on their own turn (Sneak Peek Distraction can't follow one)
    if (key === "ATT" && !R._interrupt && !R._rx) ST.cur.atkTurn = ST.cur.turn;
    HID_E = fxFlag(ST, "invisible") || fxFlag(ST, "stealth") || null;
    dmgTxt += fxOnAttack();
  }
  if (type === "BAR" || type === "SHD") dmgTxt += fxOnAttack();
  if (type === "RES") dmgTxt += hibernateCheck(total);
  if (spell || ts) {
    const cf = ts ? castFx(ts, spCost) : "";
    if (cf) dmgTxt += cf;
  }
  const rTitle =
    (spell
      ? (sf ? sf.name + " · " : "") + "Combat Spell " + spell.tier
      : ts
        ? "Spell: " + ts.name
        : sr
          ? (sr.label || sr.name) + (sr.rolls ? " (" + RNAME[key] + ")" : "")
          : swift
            ? "Attack (Swift Form)"
            : RNAME[type] || type) +
    (R.part && key ? " with " + R.part : "") +
    (R.zone2 ? " (" + ZONENAME[R.zone2] + ")" : "") +
    (cmb > 1 ? " ×" + cmb + " (combined)" : "") +
    (R._reroll ? " (reroll)" : "");
  if (sr && sr.trap) {
    placeTrap(sr.trapName || sr.name, {
      ...(sr.cbo ? { cdef: sr.cbo, cboCast: CBO_CAST } : {}),
      tier: ts ? tsTier(ts) : "",
      dmg: ts ? PK_BASE(tsTier(ts)) + (C.stats.SD | 0) : 0,
      total,
      // cast as an AOE it reaches every opponent in the group; its Elementals (Pure: damage, Corrupted at Sinful or Higher) go with it
      ...(ts && tsType(ts) === "AOE" ? { aoe: 1 } : {}),
      ...(imb.length ? { imbue: imb.slice() } : {}),
      allParts: sr.name === "Rune Trap" && regBoost(ST, "runeAllParts") ? 1 : 0
    });
    dmgTxt +=
      " · " +
      sr.name +
      (sr.name === "Rune Trap" && regBoost(ST, "runeAllParts") ? " (all body parts)" : "") +
      (ts && tsType(ts) === "AOE" ? " (AOE: every opponent in the group)" : "") +
      (imb.length ? " (imbued: " + imb.join(", ") + ")" : "") +
      " set on your position";
  }
  if ((type === "ATT" || (sr && sr.cxp && key === "ATT")) && R.weapon) {
    const wo = ST.items.find(o => o.id === R.weapon);
    const t2 = wo && tierOf(BYKEY[wo.key], wo, 2);
    if (t2 && /^Ranged/.test(t2[0]) && trkGet(ST, "ammo")) {
      const n = cxpItem("unload") ? trkGet(ST, "ammo") : 1;
      trkAdd(ST, "ammo", -n);
      dmgTxt += " · −" + n + " Ammo (" + trkGet(ST, "ammo") + " left)";
    }
  }
  if (spell || ts) cyAbsorb(ST, spCost, rollTargets());
  if (spell || ts) talismanUse(spell ? spell.tier : tsTier(ts));
  if (sr && sr.name === "Stalker Tentacle" && regBoost(ST, "stalkerUnavoid")) ST.cur.unavoidNext = 1;
  if (OFFR.includes(key)) {
    dmgTxt += regText(regFire("offensiveRoll", ST, key, sr));
    if ((key === "ATT" && autoSugNow("ATT")) || fxFlag(ST, "clairvoyant")) ST.cur.unavoidNext = 1;
    if (ST.cur.autoWin) {
      ST.cur.unavoidNext = 1;
      if ((ST.cur.autoWin | 0) > 1) ST.cur.autoWin--;
      else delete ST.cur.autoWin;
    }
    if (fxFlag(ST, "autoWin"))
      ST.cur.unavoidNext = 1; /* an effect (Empyreal Plane: Absolute): every roll while it lasts */
    if (quietOn(ST) && (fxFlag(ST, "stealth") || fxFlag(ST, "invisible") || fxFlag(ST, "smoke") || cyBael(ST))) {
      ST.cur.unavoidNext = 1;
      dmgTxt += " · Extra Quiet: their Evasion is disabled";
    }
  }
  let gateTxt = "";
  if (sr && sr.gate) {
    gateTxt = sr.gate(raw, dice, ts ? tsTier(ts) : "");
    if (gateTxt) dmgTxt += " · " + gateTxt;
  }
  // Quick Strike / Lock On: Unavoidable, past Mana Barrier and Shields, and the reactions they name (only this roll)
  const pierce = [
    sr && sr.unavoid ? sr.name : "",
    (spell || ts) && lockOnNow(ST, spell ? R.spType || "Single" : tsType(ts)) ? "Lock On" : "",
    quickStrikeNow(ST) ? "Quick Strike" : ""
  ].filter(Boolean);
  const bypass = pierce.length
    ? ["Block"].concat((sr && sr.bypass) || [], pierce.includes("Quick Strike") ? ["Portal Creation"] : [])
    : [];
  const vsT = R.vs && tabOf(R.vs);
  const sent =
    key && type !== "BAR" && !(sr && sr.trap) && !gateTxt
      ? sendIncoming({
          key,
          spell,
          label: rTitle,
          total,
          top,
          bot,
          rawRoll: raw,
          disoHi,
          rawDice: dice,
          relent: flatL.filter(c => c.src === "Temp: Relentless").reduce((a, c) => a + c.v, 0), // Relentless: kept out of a Curse's Strength
          // Multiple Rolls (Action Order): another roll for another target re-rolls the dice with the same modifiers
          sep: staticNote
            ? null
            : { factor, cap: fxFlag(ST, "noClamp") ? Infinity : d.noCap && d.noCap.has(key) ? Infinity : cap },
          dmg: outDmg,
          foc,
          ts: ts && !(sr && (sr.dmg || sr.land || sr.def)) ? ts.name : null,
          magic: ts
            ? sr && sr.cx && !sr.ghost
              ? null
              : ts.name
            : sr && sr.spell && type.startsWith("SR:")
              ? type.slice(3)
              : null,
          counter: counter && R.counter.kind !== "parry",
          parry: counter && R.counter.kind === "parry",
          sr,
          imb,
          spellForm: sf,
          pct: raw / dice,
          apbX,
          anima: !!ST.cur.anima,
          dense: spell && /Dense/.test(R.spMode || ""),
          cc,
          unavoid: !!ST.cur.unavoidNext || pierce.length > 0,
          pierce,
          bypass,
          acts: cmb > 1 ? cmb : 0
        })
      : "";
  if (sent) {
    if (sr && sr.dmgAdd) dmgTxt += sr.dmgAdd(); // damage a special roll adds for each target after the total above
    dmgTxt += sent;
    delete ST.cur.unavoidNext;
  }
  if (OFFR.includes(key) || spell || ts)
    fragKeep(R, frag0, !!sent && cmb === 1 && !offX && !(sr && sr.trap), total, rTitle);
  if (counter && sent && rollMode() !== "single") ST.cur.cntAOE = ST.cur.turn; // the turn's AOE counter (Dedicated Warrior)
  if (counter) R.counter = null;
  HID_E = null;
  if (sr && sr.after && !gateTxt) sr.after();
  if (sent && (spell || ts)) {
    ENC.lastSpell = {
      by: TAB_ID(ST),
      type: spell ? "SPELL" : key,
      label: rTitle,
      total,
      dmg: outDmg,
      textSpell: ts && !spell ? ts.name : null,
      part: R.vsPart,
      turn: ST.cur.turn
    };
    (ENC.spellHist = ENC.spellHist || []).push(ENC.lastSpell);
    if (ENC.spellHist.length > 20) ENC.spellHist.shift();
  }
  {
    const at = actionTriggers(sr ? sr.name : ts ? ts.name : null, spell || ts ? [] : rollItems(ST));
    if (at) dmgTxt += " · " + at;
  }
  dmgTxt += implLog(sr ? sr.name : ts ? ts.name : null); // a marked entry: what is still by hand
  if (sent && sr && (WHISPER.includes(sr.name) || sr.audible)) dmgTxt += whisperAt(rollTargets());
  if (
    sent &&
    top &&
    ["ATT", "LEW", "VIO"].includes(key) &&
    !spell &&
    !ts &&
    !sr &&
    auto("curseFollow") &&
    ST.id.curseApp
  )
    prompt_(
      "Curse Roll",
      "Top 20%: if the targeted body part is exposed, you can follow up with a Curse Roll (its total is the Curse Strength).",
      [
        { label: "Set up a Curse Roll", fn: "curseFollow", cls: "primary" },
        { label: "No", fn: "none" }
      ]
    );
  if (
    !sent &&
    key &&
    type !== "BAR" &&
    !(sr && (sr.trap || sr.replace)) &&
    auto("askLanded") &&
    !R._interrupt &&
    !rollTargets().length &&
    (OFFR.includes(key) || spell || ts) &&
    LANDED_TRAITS.some(n => hasName(ST, n))
  ) {
    const arg = {
      type: spell ? "SPELL" : key,
      label: rTitle,
      dmg: outDmg | 0,
      zone: R.vsZone,
      freeRoll: R._free ? 1 : 0,
      textSpell: ts ? ts.name : null
    };
    const btn = [{ label: "Landed", fn: "landedYes", arg, cls: "primary" }];
    if (outDmg && regRule(ST, "finisherPrompt"))
      btn.push({ label: "Landed and defeated them", fn: "landedYes", arg: Object.assign({ defeated: 1 }, arg) });
    btn.push({ label: "Missed", fn: "none" });
    prompt_(
      "Did it land?",
      rTitle + " (" + total + "): did it hit? If so: " + LANDED_TRAITS.filter(n => hasName(ST, n)).join(", ") + ".",
      btn
    );
  }
  if (!sent) delete R._free;
  if (rapidCastNow() && R.rapidFire && regRule(ST, "rapidFire") && !R._rf && sent) {
    R._rf = 1;
    const d0 = ST.cur.discount;
    const nrf = rapidFireCasts() - 1;
    for (let i = 0; i < nrf; i++) {
      ST.cur.discount = 99;
      doCombatRoll();
    }
    ST.cur.discount = d0;
    delete R._rf;
    dmgTxt += " · Rapid Fire: " + (nrf + 1) + " casts rolled";
  }
  const calc = `d${dice} → ${raw}  ${factorTxt(factor)} = ${fl(raw * factor)}\n${add ? sgn(add) + " modifiers " : ""}${corr ? sgn(corr) + " corruption " : ""}${sit ? sgn(sit) + " situational " : ""}${tgt ? sgn(tgt) + " target " : ""}${rp ? sgn(rp) + (rp === -10 ? " distant " : " range ") : ""}\n= ${total}${staticNote ? " (" + staticNote + ")" : ""}  (clamped 1–${cap})\nTop 20%? ${top ? "YES" : "no"} (≥${dice - fl(dice * 0.2) + 1})${bot ? "  · Bottom 20%" : ""}${dmgTxt}`;
  R.lastC = { total, calc, dmg: outDmg, top, bot, raw };
  if (disoHi != null) R.lastC.disoHi = disoHi;
  R.lastC.summary = rollSummary({
    title: rTitle,
    vs:
      sent && multiTarget()
        ? rollTargets().map(tabName).join(", ") + " (Main Body)"
        : sent && vsT
          ? tabName(vsT) +
            " (" +
            (type === "VIO" || R.type === "LEW"
              ? ZONENAME[R.vsZone] || R.vsZone
              : R.vsAim === "cloth" && canAimCloth() && clothPayload(vsT)
                ? (k => k.part + " clothing — " + k.name + (k.whole ? ", whole piece" : ""))(clothPayload(vsT))
                : R.vsAim === "item" && aimItemName(vsT)
                  ? "item: " + aimItemName(vsT)
                  : R.vsPart || "Main Body") +
            ")"
          : "",
    dice,
    raw,
    flat: flatL
      .map(c => c.src + " " + sgn(c.v))
      .concat(
        corr ? ["Corruption " + sgn(corr)] : [],
        sit ? ["Situational " + sgn(sit)] : [],
        tgt ? [tgtLabel() + " " + sgn(tgt)] : [],
        rp ? [(terrOn() && rp !== -10 ? "Range and Terrain " : "Distant target ") + sgn(rp)] : []
      ),
    flatTotal: add + corr + sit + tgt + rp,
    mult: mulL.map(c => c.src + " " + (c.op === "*" ? (c.v === 0 ? "=0" : "×" + c.v) : "÷" + c.v)),
    factor,
    total,
    extra: [top ? "Top 20%" : "", bot ? "Bottom 20%" : "", staticNote, outDmg ? outDmg + " damage" : ""]
      .filter(Boolean)
      .join(" · ")
  });
  R.lastC.code = rollImportCode();
  const title =
    (spell
      ? "Combat Spell " + spell.tier
      : ts
        ? "Spell: " + ts.name
        : swift
          ? "Attack (Swift Form)"
          : RNAME[type] || type) +
    (R.zone2 ? " (" + ZONENAME[R.zone2] + ")" : "") +
    (cmb > 1 ? " ×" + cmb + " (combined)" : "");
  log(
    title,
    `d${dice}=${raw} → ${total}${top ? " · Top 20% ✓" : ""}${bot ? " · Bottom 20%" : ""}${dmgTxt}`,
    lines
      .filter(Boolean)
      .concat([
        corr ? "corruption " + sgn(corr) : "",
        sit ? "situational " + sgn(sit) : "",
        tgt ? "target " + sgn(tgt) : "",
        rp ? (rp === -10 ? "distant " : "range ") + sgn(rp) : "",
        R.override ? "dice override d" + dice : "dice: " + Object.values(d.why).join("; ")
      ])
      .filter(Boolean)
      .join("\n")
  );
  if (R.lastC.code && ST.log[0]) ST.log[0].code = R.lastC.code;
  if (ST.log[0]) ST.log[0].rt = spell || ts ? "SPELL" : key || type; // the roll type, for the log's colour label   // the log line copies the roll's import code too
  consumeNext(key ? [key] : []);
  fragHeads();
  if (type === "CHA") {
    prompt_("Chastity Barrier", "Did " + total + " beat the opponent's Violate roll?", [
      { label: "Success (5 True Damage to attacker)", fn: "chaOK" },
      { label: "Failed (barrier degrades)", fn: "chaFail" }
    ]);
  }
}
// ---- Offensive Roll Limit (Base Mechanics): at most six Offensive Rolls a turn (cur.offRolls {turn, n}); not AP. Rolls a Trait or
// Characteristic grants on top (free follow-ups, Rapid Fire, Blinding Draw, Sloth) and rolls in place of a Reactionary Roll (Interrupt,
// counters, Challenge, defences) don't count. Condensing: several of the same Action (same target, body part and zone) in one roll
// (roll.acts): Attack damage added together, Grapple / Curse +4, Lewd +10 PP, Violate +1 Penetration Stage (at Stage 5+: +4 to their
// Sensitivity Roll) per Additional Action; one reaction, one Struggle; extras (Quick Strike, Lock On) paid once (user 2026-11-23).
// Fragmenting: a single-Action roll can be rolled again (Reroll) for no AP while no one has reacted to it; the new roll replaces the
// last, even if lower, and counts towards the six; they react only to the last.
const OFF_ROLL_MAX = 6,
  CMB_KEYS = ["ATT", "GRA", "LEW", "VIO", "CUR"],
  FRAG = {}; // per character (uid): the last single-Action roll that can still be rerolled {turn, snap, ids, total, label}
const offRollsNow = st => (st.cur.offRolls && st.cur.offRolls.turn === st.cur.turn ? st.cur.offRolls.n | 0 : 0);
function offRollAdd(st) {
  st.cur.offRolls = { turn: st.cur.turn, n: offRollsNow(st) + 1 };
}
function offRollExempt(R, key, spell) {
  if (!OFFR.includes(key)) return true;
  if (R.autoAP === false || R._interrupt || R._rf || R._rx || R._reroll || R._sloth) return true;
  if (R.counter && R.vs && R.vs === R.counter.vs) return true;
  if (((ST.cur.free || {})[spell ? "SPELL" : key] | 0) > 0) return true; // a free follow-up (Beastly Desire, Molester …)
  if (!spell && qdFree(ST, qdWeapon(ST, key))) return true;
  const bd = ST.cur.bdraw;
  return !!(
    key === "ATT" &&
    R.weapon &&
    bd &&
    bd.id === R.weapon &&
    bd.turn === ST.cur.turn &&
    (bd.used | 0) < (dwFor(ST, "blindingDraw") ? 2 : 1)
  );
}
// the roll key a Combine applies to: a plain Attack / Grapple / Lewd / Violate / Curse, a Combat Spell (Attack), or a special roll or
// Trait Spell that makes one of those rolls. Not: an Attack that does no damage (an effect-only Spell or special), a trap (user 2026-11-23)
function cmbKey(st) {
  const R = st.roll,
    t = R.type || "";
  if (CMB_KEYS.includes(t)) return curTraitSpell() ? null : t;
  if (t.startsWith("SPELL:")) return "ATT";
  const sr = curSR(),
    ts = curTraitSpell();
  if (sr && (sr.trap || sr.noCondense)) return null;
  const k = sr && !sr.spell ? srKey(sr) : ts ? ts.key || (SR[ts.name] && SR[ts.name].roll) || null : null;
  if (!CMB_KEYS.includes(k)) return null;
  if (k === "ATT" && ((sr && sr.noDmg) || (ts && !(sr && sr.dmg)) || (sr && sr.spell && !sr.dmg))) return null;
  return k;
}
const cmbOK = st => !!cmbKey(st);
const cmbN = st => (cmbOK(st) ? Math.max(1, Math.min(20, st.roll.acts | 0 || 1)) : 1);
// the AP one Action of the roll costs (a special's own AP cost, else the roll's)
function rollAPBase(sr, spell, ts) {
  return (
    (sr && sr.noAP ? 0 : sr && sr.cost && sr.cost.AP != null ? sr.cost.AP : apCostOf(spell, ts)) +
    babbleAP(ST, (sr && sr.name) || (ts && ts.name) || "")
  );
}
function cmbText(k, n) {
  const x = n - 1;
  return {
    ATT: "damage ×" + n,
    GRA: "+" + 4 * x + " to the Grapple Roll",
    LEW: "+" + 10 * x + " PP to them if it lands",
    VIO:
      "+" +
      x +
      " Penetration Stage" +
      (x > 1 ? "s" : "") +
      " if it lands (at Stage 5+: +" +
      4 * x +
      " to their Sensitivity Roll)",
    CUR: "+" + 4 * x + " to the Curse Roll"
  }[k];
}
// Reroll (Fragment): a snapshot of every sheet (but their logs and view settings) and the encounter before the roll, so the roll's
// effects on anyone (Mana, uses, a Spell's cast effects) are undone before it is made again
const FRAG_SKIP = ["log", "ui"];
function fragSnap(R) {
  const t = R.type || "";
  if (R._reroll || R._interrupt || R._rx || R._rf || R.autoAP === false) return null;
  if (!(OFFR.includes(t) || /^(SPELL|TSPELL|SR):/.test(t)) || !rollTargets().length) return null;
  return JSON.stringify({
    tabs: TABS.map(s => {
      const o = {};
      for (const k in s) if (!FRAG_SKIP.includes(k)) o[k] = s[k];
      return o;
    }),
    enc: ENC
  });
}
function fragKeep(R, snap, ok, total, label) {
  if (R._rf) return; // Rapid Fire's extra casts: the first cast is the one rerolled
  const ids = SENT_LAST.filter(([n]) => n).map(([, p]) => p.id),
    F = FRAG[ST.uid];
  if (R._reroll && F) Object.assign(F, { ids, total, heads: null });
  else if (ok && snap && ids.length) FRAG[ST.uid] = { turn: ST.cur.turn, snap, ids, total, label, heads: null };
  else delete FRAG[ST.uid];
}
// after the roll's own log line: every sheet's newest log line, so anything that happens afterwards ends the Reroll
function fragHeads() {
  const F = FRAG[ST.uid];
  if (F && !F.heads) F.heads = TABS.map(t => [t.uid, (t.log || [])[0] || null]);
}
// the last roll can still be rerolled: same turn, nothing logged since, every copy still waiting on its target unanswered
function fragLive(st) {
  const F = FRAG[st.uid];
  if (!F || F.turn !== st.cur.turn || !F.heads) return null;
  if (
    F.heads.some(([u, l]) => {
      const t = TABS.find(x => x.uid === u);
      return t && ((t.log || [])[0] || null) !== l;
    })
  )
    return null;
  const L = F.ids.map(id => {
    for (const t of TABS) {
      const p = (t.incoming || []).find(x => x.id === id);
      if (p) return [t, p];
    }
    return null;
  });
  return L.length && L.every(x => x && !(x[1].done || []).length && !(x[1].tried || []).length && !x[1].intOpen)
    ? Object.assign({ live: L }, F)
    : null;
}
// the six-roll counter
function offRollChip() {
  const t = ST.roll.type || "";
  if (!(OFFR.includes(t) || /^(SPELL|TSPELL|SR):/.test(t))) return "";
  const n = offRollsNow(ST),
    lim = auto("rollLimit");
  return `<span class="chip ${lim && n >= OFF_ROLL_MAX ? "bad" : ""}" title="Offensive Roll Limit: ${OFF_ROLL_MAX} Offensive Rolls a turn (not a limit on AP)${lim ? "" : "; not enforced (Automation)"}. Free rolls from Traits and rolls in place of a reaction don't count.">Rolls ${n} / ${OFF_ROLL_MAX}</span>`;
}
// the Reroll button (Play view: on the last roll's card; the classic panel: beside the cost)
function rerollBtn(st, cls) {
  const F = st === ST ? fragLive(st) : null;
  return F
    ? `<button class="${cls || "sm"}" data-a="offReroll" title="Fragment the Action: roll the ${esc(F.label)} again for no AP. The new roll replaces this one (${F.total}), even if it's lower, and counts towards the ${OFF_ROLL_MAX}; they react only to the last.">Reroll (replaces ${F.total})</button>`
    : "";
}
// the classic roll panel: the counter, the Actions field, Reroll
function offRollUI() {
  let h = offRollChip();
  if (cmbOK(ST)) {
    const c = cmbN(ST);
    h += `<label class="inline" title="Condense several of the same Action (same target, body part and zone) into one roll: AP × Actions">Actions × ${num("roll.acts", c, "s", 'min="1" max="20" style="width:3.5em"')}</label>${c > 1 ? `<span class="small muted">${esc(cmbText(cmbKey(ST), c))}</span>` : ""}`;
  }
  return h + rerollBtn(ST);
}
// the roll the panel is set to would go over the limit (the Roll button greys out)
function offLimitHit() {
  if (!auto("rollLimit") || offRollsNow(ST) < OFF_ROLL_MAX) return false;
  const R = ST.roll,
    t = R.type || "",
    spell = t.startsWith("SPELL:"),
    sr = curSR(),
    ts = curTraitSpell();
  const key = ROLLS.includes(t) ? t : spell ? "ATT" : sr && !sr.spell ? srKey(sr) : ts ? ts.key : null;
  return !offRollExempt(R, key, spell);
}
const OFFLIM_ACT = {
  bpActs(el) {
    const R = ST.roll;
    R.acts = Math.max(1, Math.min(20, cmbN(ST) + (+el.dataset.v | 0)));
    commit();
  },
  offReroll() {
    const F = fragLive(ST);
    if (!F) {
      log(
        "✕ Reroll",
        "Nothing to reroll: they have reacted to the roll, something happened since, or it was from an earlier turn"
      );
      commit();
      return;
    }
    if (auto("rollLimit") && offRollsNow(ST) >= OFF_ROLL_MAX) {
      log("✕ Reroll", OFF_ROLL_MAX + " Offensive Rolls already made this turn");
      commit();
      return;
    }
    const n = offRollsNow(ST) + 1,
      old = F.total,
      S = JSON.parse(F.snap);
    // every sheet and the encounter as they were before the roll (logs kept): the new roll spends its AP, Mana and uses again
    S.tabs.forEach(o => {
      const t = TABS.find(x => x.uid === o.uid);
      if (!t) return;
      for (const k of Object.keys(t)) if (!FRAG_SKIP.includes(k) && !(k in o)) delete t[k];
      Object.assign(t, o);
    });
    ENC = S.enc;
    C = compute(ST);
    ST.roll._reroll = 1;
    try {
      doCombatRoll();
    } finally {
      delete ST.roll._reroll;
    }
    ST.cur.offRolls = { turn: ST.cur.turn, n };
    if (ST.log[0]) ST.log[0].body = "Reroll (Fragment): replaces " + old + " · " + ST.log[0].body;
    const rc = ST.ui && ST.ui.bpRes;
    if (rc && rc.k === "c" && ST.roll.lastC) {
      rc.total = ST.roll.lastC.total;
      rc.label = (rc.label || "").replace(/ (reroll)$/, "") + " (reroll)";
      (rc.sent || []).forEach(x => {
        const t = tabOf(x.u);
        x.ids = SENT_LAST.filter(([, p]) => t && (t.incoming || []).includes(p)).map(([, p]) => p.id);
      });
    }
    const G = FRAG[ST.uid];
    if (G) G.heads = TABS.map(t => [t.uid, (t.log || [])[0] || null]);
    commit();
  }
};
// every target of this special / Spell is immune to it by name (their Traits' immunity lists): the reason, else ""
function rollImmuneTxt(sr, ts) {
  const nm = sr ? sr.name : ts ? ts.name : "";
  if (!nm) return "";
  const T = rollTargets().filter(t => t !== ST);
  const why = t => immuneTo(t, nm) || (sr && typeof sr.immuneWhy === "function" ? sr.immuneWhy(t) : "");
  if (!T.length || !T.every(t => why(t))) return "";
  return T.map(t => immuneTxt(t, nm, why(t))).join(" · ");
}
function consumeNext(keys) {
  const before = ST.temps.length;
  ST.temps = ST.temps.filter(t => {
    if (!t.next) return true;
    const ks = Object.keys(t.mods || {})
      .map(k => parseKey(k).k)
      .flatMap(k => ALIAS[k] || [k]);
    return !ks.some(k => keys.includes(k));
  });
  return before !== ST.temps.length;
}

const SENKEY = {
  NE: "SEN_NE",
  O: "SEN_O",
  B: "SEN_B",
  N: "SEN_N",
  A: "SEN_A",
  P: "SEN_P",
  CT: "SEN_CT",
  CK: "SEN_CK",
  TAIL: "SEN_TAIL",
  EARS: "SEN_EARS",
  SNAKE: "SEN_SNAKE",
  TENT: "SEN_TENT"
};
// "(×2)" after PP / Mana loss / damage when multipliers (penetration stage, Main Body 0 HP, …) changed it from the chart value
const sensX = (v, base) => {
  if (!base || !v) return "";
  const x = Math.round((v / base) * 100) / 100;
  return x !== 1 ? " (×" + x + ")" : "";
};
