// adding a Characteristic or Trait that takes MR or Max Mana below 0 (or further below): say so, with Undo
// a group has one Main Characteristic: the one that adding e takes the place of (user 2026-12-25)
const mainOwned = (st, e) =>
  e && e.b === "Body" && e.s === "Main"
    ? st.chars.find(
        x => BYKEY[x.key] && BYKEY[x.key].b === "Body" && BYKEY[x.key].s === "Main" && BYKEY[x.key].g === e.g
      )
    : null;
async function negCheck(kind, o, e, before, old) {
  const L = [
    ["MR", "MR"],
    ["MM", "Max Mana"]
  ]
    .filter(([k]) => C.stats[k] < 0 && C.stats[k] < before[k])
    .map(([k, n]) => n + " " + before[k] + " → " + C.stats[k]);
  if (!L.length) return;
  if (await dlg(e.n + " puts you in the negatives:\n\n• " + L.join("\n• "), { ok: "Keep it", cancel: "Undo" })) return;
  const arr = ST[kind],
    j = arr.indexOf(o);
  if (j >= 0) arr.splice(j, 1, ...(old ? [old] : []));
  const g = e.n === CM_BY ? arr.findIndex(x => x.by === CM_BY) : -1;
  if (g >= 0) arr.splice(g, 1);
  log("Undone", e.n + " removed (it put " + L.join(", ") + ")" + (old ? ", " + BYKEY[old.key].n + " is back" : ""));
  commit();
}
// ======================= EVENTS =======================
const ACT = {
  // Sanctified: Vigilant Defense (reg/mods-blessed.js)
  vigilReroll() {
    vigilReroll();
    commit();
  },
  // taking an item from a Defeated character (take.js)
  takeItem(el) {
    takeAct(el.dataset.t, el.dataset.id);
    commit();
  },
  // Taking Clothing (take.js)
  takeCloth(el) {
    takeClothAct(el.dataset.t, el.dataset.id);
    commit();
  },
  // Place / Give an item (take.js): the item picked in the row's selector
  placeItem(el) {
    const s = el.parentNode && el.parentNode.querySelector('[data-in="placeItem"]');
    handAct("place", el.dataset.t, s ? s.value : "");
    commit();
  },
  giveItem(el) {
    const s = el.parentNode && el.parentNode.querySelector('[data-in="giveItem"]');
    handAct("give", el.dataset.t, s ? s.value : "", el.dataset.eq);
    commit();
  },
  swapItem(el) {
    const v = k => (el.parentNode.querySelector('[data-in="' + k + '"]') || {}).value || "";
    swapAct(el.dataset.t, v("swapMine"), v("swapTheirs"));
    commit();
  },
  // Henshin A Go Go Baby! · Ideal Tsukumogami: switch to the item's other form (reg/mods-tsuku.js)
  henshinSwap(el) {
    const o = ST.items.find(x => x.id === el.dataset.id),
      t = o && henshinSwap(ST, o);
    if (t) log("Henshin A Go Go Baby!", t);
    commit();
  },
  // Profane: the Challenging Roll against one of its Status Effects (reg/mods-blessed.js)
  profChallenge(el) {
    profChallenge(ST, +el.dataset.i);
    commit();
  },
  expand(el) {
    const v = el.dataset.v === "1",
      O = openOf(ST);
    for (const k in O) O[k] = v;
    ["s1", "s2", "s3", "s4", "s5", "s5a", "s6", "s7", "s8", "s9"].forEach(k => (O[k] = v));
    commit();
  },
  async rollCombat() {
    const sr = curSR(),
      L0 = (ST.log || [])[0];
    if (!(await coveredOffer(sr))) return;
    optRun(ST, doCombatRoll); // next-roll actions picked in Options are used and paid for now (reg/toggles.js)
    commit();
    const L1 = (ST.log || [])[0];
    if (sr && L1 && L1 !== L0) showConfirm(sr.name, L1.body);
  }, // a Special roll: brief confirmation
  rollSens() {
    doSensRoll();
    commit();
  },
  climax() {
    climax();
    commit();
  },
  promptBtn(el) {
    const p = ST.prompts.find(x => x.id === el.dataset.id);
    if (!p) return;
    const b = p.btns[+el.dataset.i];
    ST.prompts = ST.prompts.filter(x => x !== p);
    if (p.rx) SENS_CTX++;
    try {
      if (b && PROMPT_FN[b.fn]) PROMPT_FN[b.fn](b.arg);
    } finally {
      if (p.rx) SENS_CTX--;
    }
    commit();
  },
  promptDismiss(el) {
    ST.prompts = ST.prompts.filter(x => x.id !== el.dataset.id);
    commit();
  },
  async clearLog(el, ev) {
    ev && ev.preventDefault();
    ev && ev.stopPropagation();
    if (await ask("Clear the roll log? This cannot be undone.", "Clear log")) {
      ST.log = [];
      commit();
    }
  },
  exportLog(el, ev) {
    ev && ev.preventDefault();
    download(
      (ST.id.name || "character") + "-roll-log.txt",
      ST.log
        .map(
          l =>
            "[Turn " +
            l.turn +
            "] " +
            l.title +
            " — " +
            (l.body || "") +
            (l.mods ? "\n    " + l.mods.replace(/\n/g, "\n    ") : "")
        )
        .join("\n"),
      "text/plain"
    );
  },
  delta(el) {
    const k = el.dataset.k,
      v = +($("#" + el.dataset.src).value || 0);
    const max = { mm: C.stats.MM, sp: C.stats.SP, pp: C.ppMax }[k];
    ST.cur[k] = clamp(
      (ST.cur[k] | 0) + v,
      k === "pp" && regRule(ST, "negativePP") ? (regBoost(ST, "negativePPDouble") ? -2000 : -1000) : 0,
      k === "mm" ? Math.max(max, ST.cur.mm) : max
    );
    commit();
  },
  addMR() {
    ST.cur.mm = Math.min(C.stats.MM, ST.cur.mm + C.stats.MR);
    commit();
  },
  apSpend() {
    ST.cur.ap = Math.max(0, ST.cur.ap - 1);
    commit();
  },
  apReset() {
    ST.cur.ap = C.stats.AP;
    commit();
  },
  endTurn() {
    endTurn();
    commit();
    syncAfterEndTurn(); // charfile.js: Auto-copy after End Turn
  },
  hpSpread() {
    const t = hpSpread(ST);
    if (t) log("Max HP spread", t);
    commit();
  },
  // the Start Battle button: HP that was never handed out is asked about first (not an Enemy's: the GM sets it as they like)
  async startBattleAsk() {
    const st = ST,
      d = st.id.type === "Enemy" ? 0 : hpToGive(st, C);
    if (d) {
      const r = await dlg(
        tabName(st) +
          " has " +
          hpGiveTxt(d) +
          ". Spread it now? Half goes to the Main Body and a tenth to each other part, as with the default 200.",
        { ok: "Spread it", alt: "Start anyway", cancel: "Cancel" }
      );
      if (!r) return;
      if (TABS.includes(st)) ST = st;
      if (r === true) ACT.hpSpread();
    }
    ACT.startBattle();
  },
  // everybody who isn't in battle yet, in one go; one question for all the HP that was never handed out
  async startBattleAll() {
    const T = tableOf(),
      keep = ST,
      L = TABS.filter(t => !t.cur.inBattle && !t.cur.dollOf && !(T.mode === "players" && !t.ctl)),
      H = L.filter(t => t.id.type !== "Enemy" && hpToGive(t));
    if (!L.length) return;
    let spread = false;
    if (H.length) {
      const r = await dlg(
        "Not all HP is handed out:\n• " +
          H.map(t => tabName(t) + ": " + hpGiveTxt(hpToGive(t))).join("\n• ") +
          "\n\nSpread it now? Half goes to the Main Body and a tenth to each other part, as with the default 200.",
        { ok: "Spread it", alt: "Start anyway", cancel: "Cancel" }
      );
      if (!r) return;
      spread = r === true;
    }
    L.filter(t => TABS.includes(t)).forEach(t => {
      ST = t;
      C = compute(ST);
      if (spread && H.includes(t)) ACT.hpSpread();
      ACT.startBattle();
    });
    ST = TABS.includes(keep) ? keep : TABS[0];
    C = compute(ST);
    commit();
  },
  startBattle() {
    ST.cur.inBattle = true;
    delete ST.cur.repaired; // the rest is over: no Repair until the next one
    GRA_N.delete(TAB_ID(ST));
    MOVE_LOG = MOVE_LOG.filter(m => m.who !== TAB_ID(ST));
    ["sexHit", "hit1000", "orgBattle", "forcedPP"].forEach(k => delete ST.cur[k]);
    ST.cur.imbued = {};
    ST.cur.abilUsed = {};
    delete ST.cur.innocence;
    ST.cur.henshinUsed = false;
    if (isTransformed(ST)) formSwitch(ST, "base", "Battles start Untransformed");
    dwLockNote(ST, 1);
    ST.cur.turn = 1;
    ST.cur.ap = C.stats.AP;
    {
      const w = birthWaitStart(ST);
      if (w) log("Pregnancy", w);
    }
    ST.cur.corrSpent = 0;
    ST.cur.sensThisTurn = 0;
    ST.orgasms = 0;
    if (C.flags.startPP) {
      ST.cur.pp = Math.min(C.ppMax, ST.cur.pp + C.flags.startPP);
    }
    {
      const L = bcBattleStart(ST);
      if (L.length) log("Blessings & Curses", L.join(" · "));
    }
    {
      const x = terrStart(ST);
      if (x) log("Enemy Territory", x);
    }
    log("Battle started", C.flags.startPP ? "Primal Desire: +" + C.flags.startPP + " PP" : "");
    gemLustPrompt("Battle start");
    commit();
  },
  endBattle() {
    {
      const c = corrBattleEnd(ST);
      if (c) log("Corruption", c.slice(3));
    }
    ST.cur.inBattle = false;
    delete ST.cur.dwLock;
    sustainCancel(ST, null, "battle ended");
    ST.cur.fxCD = {};
    if (ST.cur.drained) {
      ST.lvl.level += ST.cur.drained;
      ST.cur.drained = 0;
    }
    drainBack(ST);
    delete ST.cur.drainBy;
    delete ST.cur.ldN;
    delete ST.cur.ldHP;
    bcBattleEnd(ST);
    moreBattleEnd(ST);
    ST.cur.imbued = {};
    ST.cur.free = {};
    ST.cur.freeNext = {};
    ST.cur.ventUsed = [];
    delete ST.cur.autoSug;
    delete ST.cur.autoSugNext;
    delete ST.cur.freeMana;
    ST.traits = ST.traits.filter(o => o.copied !== "Pasteurization");
    if (ENC.fistDeep) ENC.fistDeep = ENC.fistDeep.filter(f => f.by !== TAB_ID(ST) && f.t !== TAB_ID(ST));
    ST.cur.aphroBreath = 0;
    ST.cur.adaptPart = null;
    ST.cur.tight = {};
    if (!regRule(ST, "keepMilk")) trk(ST).mj = 0;
    if (ENC.traps) ENC.traps = ENC.traps.filter(t => t.owner !== TAB_ID(ST));
    if (ENC.charges) ENC.charges = ENC.charges.filter(c => c.t !== TAB_ID(ST));
    ST.temps = [];
    ST.status = ST.status.filter(s =>
      ["Broken", "Severed", "Pregnant", "Lactating", "Airborne", "Hidden"].includes(s.name)
    );
    for (const k in ST.pen) ST.pen[k] = 0;
    ST.bound = {};
    ST.boundStr = {};
    ST.penBy = {};
    ST.boundBy = {};
    const mp = C.parts.find(p => p.n === "Main Body") ? "Main Body" : "Head";
    if (C.hpOf(mp) < 1) ST.hp[mp] = 1;
    ST.prompts = [];
    log("Battle ended", "Temporary effects, binding and penetration cleared; Main Body left with at least 1 HP");
    commit();
  },
  shortRest() {
    delete ST.cur.repaired; // set once the rest is Successful (it recovers HP or Mana: rest())
    prompt_("Short Rest", "Choose the danger level (the GM decides it).", [
      { label: "One-Off Threat (½)", fn: "restHalf", cls: "primary" },
      { label: "Hostile Surroundings (roll d4)", fn: "restRoll", arg: 4 },
      { label: "Enemy Territory (roll d8)", fn: "restRoll", arg: 8 },
      { label: "Quarter", fn: "restQuarter" },
      { label: "No recovery", fn: "restNone" }
    ]);
    openSec(ST, "s2");
    commit();
  },
  longRest() {
    {
      const b = bcRestBlocked(ST);
      if (b) {
        log("Long Rest", b);
        commit();
        return;
      }
    }
    ST.cur.repaired = { _long: 1 }; // a Long Rest (Proper Cleaning restores fully only then)
    {
      const b = restBirth("long"); // a Birth delayed until the Rest
      if (b) log("Long Rest", b);
    }
    C.parts.forEach(p => {
      if (!regRule(ST, "restNoHP") && !C.cyber.parts.has(p.n) && !(ST.cur.lasting || {})[p.n])
        ST.hp[p.n] = C.maxOf(p.n); // Lasting Damage stays (Portal Slice)
    });
    ST.cur.mm = C.stats.MM;
    ST.cur.sp = C.stats.SP;
    ST.cur.pp = 0;
    ST.cur.corrSpent = 0;
    delete ST.cur.blessed; // they can Bless again
    ST.clothes.forEach(c => {
      for (const p in c.parts) c.parts[p].cd = effMax(c, p);
    });
    for (const L in ST.simple || {})
      for (const p in ST.simple[L]) if (ST.simple[L][p] === "Destroyed") ST.simple[L][p] = "Covered";
    ST.bc.forEach(o => {
      o.temp = o.str;
    });
    // Baleful Transformation persists until Resisted (a Long Rest only makes the Resistance Rolls possible again)
    ST.temps = ST.temps.filter(e => e.name === "Baleful Transformation");
    ST.status = ST.status.filter(s => ["Broken", "Severed", "Pregnant", "Lactating"].includes(s.name));
    for (const k in ST.pen) ST.pen[k] = 0;
    ST.bound = {};
    ST.boundStr = {};
    ST.penBy = {};
    ST.boundBy = {};
    {
      const L = bcRest(ST, "long");
      if (L.length) log("Blessings & Curses", L.join(" · "));
    }
    log("Long Rest", "HP, Mana, SP, CD and Corruption restored; PP 0");
    commit();
  },
  damagePart() {
    const p = $("#dmgPart").value;
    let a = +($("#dmgAmt").value || 0);
    const half = C.cyber.parts.has(p) && CY_HALVE.test(p);
    if (half) a = fl(a / 2);
    ST.hp[p] = Math.max(0, C.hpOf(p) - a);
    log("Damage", p + " −" + a + " HP" + (half ? " (cybernetic: halved)" : ""));
    commit();
  },
  healPart() {
    const p = $("#dmgPart").value;
    if (C.cyber.parts.has(p)) {
      note(
        "Cybernetic body parts can only be repaired after Battle by spending Mana equal to the HP lost (or with Tinker). Use the repair button in Characteristics - Advanced, or edit the HP directly."
      );
      return;
    }
    const a = +($("#dmgAmt").value || 0);
    ST.hp[p] = Math.min(C.maxOf(p), C.hpOf(p) + a);
    log("Heal", p + " +" + a + " HP");
    commit();
  },
  rollDN() {
    const r = rnd(C.stats.DNEG);
    log("Damage Negation", "d" + C.stats.DNEG + " = " + r + " damage negated");
    commit();
  },
  addStatus(el) {
    const n = el.value;
    if (!n) return;
    addStatus(n);
    if (n === "Pregnant" && !ST.preg.stage) {
      ST.preg.stage = 1;
      ST.preg.turn = 0;
    }
    if (n === "Lactating") {
    }
    commit();
  },
  rmStatus(el) {
    const s = ST.status[+el.dataset.i];
    ST.status.splice(+el.dataset.i, 1);
    if (s && s.name === "Pregnant") ST.preg.stage = 0;
    commit();
  },
  // Restarting Tech a Pulse Grenade shut down (reg/soul-s.js)
  fxRestart(el) {
    techRestart(ST, +el.dataset.i);
    commit();
  },
  rmTemp(el) {
    // an effect with rmAP costs that many AP to remove during battle (Lipstick Marks: 1 AP)
    const e = ST.temps[+el.dataset.i];
    if (e && e.rmAP && ST.cur.inBattle) {
      if ((ST.cur.ap | 0) < e.rmAP) {
        log(e.name, "Needs " + e.rmAP + " AP to remove");
        return commit();
      }
      ST.cur.ap -= e.rmAP;
      log(e.name, "Removed (−" + e.rmAP + " AP)");
    }
    ST.temps.splice(+el.dataset.i, 1);
    commit();
  },
  addTemp() {
    const n = $("#tName").value || "Manual effect",
      k = $("#tKey").value,
      v = +($("#tVal").value || 0),
      tt = $("#tTurns").value,
      nx = $("#tNext").checked;
    ST.temps.push({ id: uid(), name: n, src: "Manual", mods: { [k]: v }, turns: tt === "" ? null : +tt, next: nx });
    commit();
  },
  addClothPreset() {
    const i = ST.ui.clothPick;
    if (i === undefined || i === "") return;
    const c = CLOTHES[+i];
    const parts = {};
    for (const p in c.parts) parts[p] = { cd: c.parts[p], max: c.parts[p] };
    ST.clothes.push({
      id: uid(),
      name: c.n,
      layer: c.layer,
      w: WEIGHTS[c.w] || 0,
      parts,
      eq: true,
      desc: c.d,
      mods: []
    });
    log("Clothing added", c.n + " (" + c.layer + ")");
    clothEnforce(ST.clothes.length - 1, "add");
    commit();
  },
  gotoCloth() {
    openSec(ST, "s7");
    ST.ui.addTab = "cloth";
    ST.ui.cc = ST.ui.cc || {};
    for (const k in ST.ui.cc) if (/^s7:Clothing/.test(k)) ST.ui.cc[k] = false;
    commit();
    const el = $("#clothList") || $('[data-sec="s7"]');
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  },
  addArmor() {
    const w = $("#armorW").value,
      p = $("#armorPart").value;
    ST.clothes.push({
      id: uid(),
      name: w + " Armor (" + p + ")",
      layer: "Armor",
      style: "",
      w: WEIGHTS[w],
      parts: { [p]: { cd: ARMOR_CD[w], max: ARMOR_CD[w] } },
      eq: true,
      mods: []
    });
    clothEnforce(ST.clothes.length - 1, "add");
    commit();
  },
  // a clothing piece's Weight (dropdown): an Armor Piece's CD follows its Weight tier (Light 16 … Leaden 48), keeping the damage
  // it has taken; its default name follows too
  clothW(el) {
    const c = ST.clothes[+el.dataset.i],
      w = +el.value;
    if (!c || c.custom || w === (c.w || 0)) return;
    const tier = v => Object.keys(ARMOR_CD).find(k => WEIGHTS[k] === v);
    const from = tier(c.w || 0),
      to = tier(w);
    const P = Object.keys(c.parts || {});
    if (c.layer === "Armor" && from && to && P.length && P.every(p => (c.parts[p].max | 0) === ARMOR_CD[from])) {
      P.forEach(p => {
        const x = c.parts[p],
          lost = Math.max(0, ARMOR_CD[from] - (x.cd | 0));
        x.max = ARMOR_CD[to];
        x.cd = Math.max(0, ARMOR_CD[to] - lost);
      });
      if (c.name === from + " Armor (" + P[0] + ")") c.name = to + " Armor (" + P[0] + ")";
    }
    log(
      "Clothing",
      c.name + ": Weight " + (c.w || 0) + " → " + w + (c.layer === "Armor" && to ? " (" + ARMOR_CD[to] + " CD)" : "")
    );
    c.w = w;
    commit();
  },
  addClothCustom() {
    const parts = {};
    document.querySelectorAll("[data-cupart]").forEach(el => {
      const v = +el.value;
      if (v > 0) parts[el.dataset.cupart] = { cd: v, max: v };
    });
    if (!Object.keys(parts).length) {
      note("Enter CD for at least one body part.");
      return;
    }
    const t = cuTpl();
    if (t) {
      const miss = cuParts(t.req).filter(p => !parts[p]),
        tot = Object.values(parts).reduce((a, x) => a + x.max, 0);
      if (miss.length) {
        note(t.n + " needs CD on " + miss.join(", ") + " (required).");
        return;
      }
      if (tot > t.max) {
        note(t.n + ": " + tot + " CD is over its Total Max of " + t.max + ".");
        return;
      }
    }
    ST.ui.cuOpen = 1;
    ST.clothes.push({
      id: uid(),
      name: $("#cuName").value || (t ? t.n : "Custom piece"),
      layer: t ? t.layer : $("#cuLayer").value,
      style: "",
      w: t ? WEIGHTS[t.w] || 0 : +($("#cuW").value || 0),
      parts,
      eq: true,
      mods: [],
      custom: t ? t.n : undefined
    });
    clothEnforce(ST.clothes.length - 1, "add");
    commit();
  },
  async rmCloth(el) {
    const w = ST.clothes[+el.dataset.i];
    if (!w || (AUTO.rmAsk && !(await ask("Remove " + w.name + "?", "Remove")))) return;
    const c = ST.clothes.splice(ST.clothes.indexOf(w), 1)[0];
    if (c)
      ST.items.forEach(o => {
        if (o.stored === c.id) delete o.stored;
      });
    commit();
    removedToast(w.name);
  }, // what was stored inside comes back to the inventory
  // a style with spRepair (Classy): outside battle, SP × spRepair = CD restored (as much SP as the missing CD needs, or all they have)
  classySP(el) {
    const c = ST.clothes[+el.dataset.i];
    const x = c && classyX(ST, c);
    if (!x) return;
    if (inBattle()) return note(styleOf(c) + " pieces are restored with SP only outside battle.");
    const P = Object.keys(c.parts).filter(p => effCd(c, p) < effMax(c, p)),
      miss = P.reduce((a, p) => a + effMax(c, p) - effCd(c, p), 0);
    if (!miss) return note(c.name + " is at full CD.");
    const sp = Math.min(ST.cur.sp | 0, Math.ceil(miss / x));
    if (sp < 1) return note("No SP to spend.");
    let left = sp * x;
    P.forEach(p => {
      const d = Math.min(left, effMax(c, p) - effCd(c, p));
      c.parts[p].cd = effCd(c, p) + d;
      left -= d;
    });
    ST.cur.sp -= sp;
    log(styleOf(c) + ": SP into CD", c.name + ": −" + sp + " SP, +" + Math.min(miss, sp * x) + " CD");
    commit();
  },
  clothRepair(el) {
    const c = ST.clothes[+el.dataset.i];
    if (!c) return;
    regFire("clothRepaired", ST, c);
    for (const p in c.parts) c.parts[p].cd = effMax(c, p);
    log("Clothing repaired", c.name + " restored to full CD");
    commit();
  },
  clothDmg(el) {
    const i = +el.dataset.i,
      c = ST.clothes[i];
    const pre = el.dataset.p || "";
    const part = ($("#" + pre + "cdPart-" + i) || {}).value,
      amt = +(($("#" + pre + "cdAmt-" + i) || {}).value || 0);
    if (!amt) return;
    if (ST.ui.hitWhole) {
      const P = accessibleParts(ST, c);
      if (!P.length) return;
      hitClothParts(c, P, amt);
    } else {
      if (!part || !c.parts[part]) return;
      hitCloth(c, part, amt);
    }
    commit();
  },
  dashHit() {
    const part = ($("#dashHitSel") || {}).value;
    const amt = +(($("#dashHitAmt") || {}).value || 0);
    if (!part || !amt) return;
    ST.ui.dashHit = part;
    const c = outerPieceAt(ST, part);
    if (!c) {
      log("Nothing to hit", "No clothing covers " + part);
      commit();
      return;
    }
    hitClothParts(c, ST.ui.hitWhole ? accessibleParts(ST, c) : [part], amt);
    commit();
  },
  repairAllCloth() {
    regFire(
      "clothRepaired",
      ST,
      ST.clothes.find(c => c.eq !== false && c.layer !== "Armor")
    );
    ST.clothes.forEach(c => {
      if (c.eq === false) return;
      for (const p in c.parts) c.parts[p].cd = effMax(c, p);
    });
    log("Clothing repaired", "All worn clothing restored to full CD");
    commit();
  },
  dashHitSimple() {
    const p = ($("#dashHitPart") || {}).value;
    const amt = +(($("#dashHitAmt") || {}).value || 0);
    if (!p) return;
    ST.ui.dashHitS = p;
    let msg = "";
    if (ST.cur.sp > 0 && !ST.ui.hitDirect) {
      const b = ST.cur.sp;
      ST.cur.sp = Math.max(0, ST.cur.sp - amt);
      msg = p + ": SP " + b + "→" + ST.cur.sp + " absorbed the hit, clothing untouched";
      log("Clothing hit (simplified)", msg);
    } else {
      const L = simpleTop(ST, p);
      if (L) {
        ST.simple[L] = ST.simple[L] || {};
        ST.simple[L][p] = "Destroyed";
        msg = L + " on " + p + " Destroyed";
        log("Clothing destroyed (simplified)", msg);
      }
    }
    ST.ui.lastHit = msg;
    commit();
  },
  simpleFill() {
    ST.simple = {};
    ST.clothes.forEach(c => {
      if (c.eq === false) return;
      const L = c.layer === "Armor" ? "Overwear" : c.layer;
      for (const p in c.parts) {
        if (effCd(c, p) > 0) {
          ST.simple[L] = ST.simple[L] || {};
          ST.simple[L][p] = "Covered";
        }
      }
    });
    log("Simplified clothing", "Table filled from worn clothing");
    commit();
  },
  simpleRestore() {
    for (const L in ST.simple)
      for (const p in ST.simple[L]) if (ST.simple[L][p] === "Destroyed") ST.simple[L][p] = "Covered";
    commit();
  },
  async simpleClear() {
    if (await ask("Clear the simplified clothing table?", "Clear")) {
      ST.simple = {};
      commit();
    }
  },
  cards(el) {
    const fold = el.dataset.v === "1";
    ST.ui.cardsFolded = fold;
    ST.ui.cc = ST.ui.cc || {};
    (paneRoot() || document.querySelector("#app")).querySelectorAll(".card[data-ckey]").forEach(c => {
      ST.ui.cc[c.dataset.ckey] = fold;
      c.classList.toggle("collapsed", fold);
    });
    persist();
    render();
  },
  cmDual() {
    const t = cmDualAdd(ST);
    if (t) log("Cock Metamorphose", t);
    commit();
  },
  gotoAdv(el) {
    openSec(ST, "s5a");
    commit();
    const d = $("#adv-" + (el.dataset.tent ? "tent" : el.dataset.i));
    if (d) d.scrollIntoView({ behavior: "smooth", block: "start" });
  },
  addAdv(el) {
    const n = el.dataset.n;
    const e = E.find(x => x.n === n && (x.b === "Body" || x.b === "Soul"));
    if (!e) return;
    const o = { id: uid(), key: e.key, tier: 0, tier2: 0, v: e.v ? e.v[1] : 0, k: {}, c: {}, on: true };
    ST.chars.push(o);
    advOf(o, e);
    log("Characteristic added", e.n);
    commit();
  },
  cyRepair() {
    const lost = [...C.cyber.parts].map(p => [p, Math.max(0, C.maxOf(p) - C.hpOf(p))]).filter(x => x[1] > 0);
    const I = integLost(ST), // "HP / ID can be Restored using anything that Affects Items or Cybernetics"
      need = lost.concat(I).reduce((a, x) => a + x[1], 0);
    if (!need) return;
    if (ST.cur.inBattle) return note("Cybernetic Body Parts can only be repaired after Battle.");
    if (manaHave(ST) < need) {
      note(
        "Repairing every cybernetic part needs " +
          need +
          " Mana; you have " +
          manaHave(ST) +
          ". Edit HP directly to repair some of them, or use Tinker."
      );
      return;
    }
    manaSpend(ST, need);
    lost.forEach(([p]) => (ST.hp[p] = C.maxOf(p)));
    I.forEach(([o, n]) => integFix(o, n));
    log(
      "Cybernetics repaired",
      lost
        .map(x => x[0] + " +" + x[1])
        .concat(I.map(([o, n]) => itemName(o) + " +" + n + " OD"))
        .join(", ") +
        " · −" +
        need +
        " Mana"
    );
    commit();
  },
  castSpell(el) {
    ST.roll.type = "SPELL:" + el.dataset.t;
    openSec(ST, "s2");
    doCombatRoll();
    commit();
  },
  ffiAdd(el) {
    const o = ST.chars[+el.dataset.i];
    const A = advOf(o, BYKEY[o.key]);
    (A.rows = A.rows || []).push({ b: "PR", p: "PR", n: 0 });
    commit();
  },
  ffiRm(el) {
    const o = ST.chars[+el.dataset.i];
    const A = advOf(o, BYKEY[o.key]);
    (A.rows || []).splice(+el.dataset.j, 1);
    commit();
  },
  mbBurst(el) {
    const c = +el.dataset.c;
    if (!c) return;
    const bp = REG_N ? regFirst("burstPay", ST, c, false) : null;
    if (bp && bp.err) {
      note(bp.err);
      return;
    }
    if (!bp) {
      if (manaHave(ST) < c) return;
      manaSpend(ST, c);
    }
    ST.bound = {};
    ST.boundStr = {};
    ST.penBy = {};
    ST.boundBy = {};
    for (const k in ST.pen) ST.pen[k] = 0;
    let off = "";
    ST.peApplied = (ST.peApplied || []).filter(r => {
      const e = BYKEY[r.key];
      if (e && (e.s === "Restraints" || peMeta(e).hole)) {
        off = peOff(ST, r) || off;
        return false;
      }
      return true;
    });
    log(
      "Barrier Burst",
      "Everything Binding or Penetrating is forced off · " + (bp ? bp.txt : "−" + c + " Mana") + off
    );
    commit();
  },
  goto(el) {
    const id = el.dataset.sec;
    openSec(ST, id);
    commit();
    const d = $('[data-sec="' + id + '"]');
    if (d) d.scrollIntoView({ behavior: "smooth", block: "start" });
  },
  addTab(el) {
    ST.ui.addTab = el.dataset.k;
    commit();
  },
  // Rolls card tabs: Offensive / Reactionary pick a roll type of that kind (the last one used there), Sensitivity shows its panel
  rollTab(el) {
    const k = el.dataset.k,
      was = rollKind(ST.roll.type);
    ST.ui["rollLast_" + was] = ST.roll.type;
    ST.ui.rollTab = k === "sens" ? "sens" : "";
    if (k !== "sens" && was !== k) {
      const L = rollTypeOptions(k).map(o => o[0]),
        last = ST.ui["rollLast_" + k];
      ST.roll.type = L.includes(last) ? last : L[0];
      afterBind("roll.type", ST.roll.type);
    }
    commit();
  },
  // Player Character Creation Item Limit: the Leftover Points become EP (the budget shrinks by as much)
  gearToEP() {
    const left = gearBudget() - gearSpent();
    if (left <= 0) return;
    ST.lvl.ep = (ST.lvl.ep | 0) + left;
    ST.lvl.gearEP = (ST.lvl.gearEP | 0) + left;
    log("Creation budget", left + " Leftover Points converted into " + left + " EP");
    commit();
  },
  addMod(el) {
    const o = ST[el.dataset.list][+el.dataset.i];
    const n = ($("#addMod-" + el.dataset.list + "-" + el.dataset.i) || {}).value;
    if (!o || !n) return;
    normMods(o);
    if (o.mods.some(m => m.n === n)) return;
    const m = Object.assign({ n }, (MODS[n] || {}).defaults || {});
    o.mods.push(m);
    commit();
  },
  rmMod(el) {
    const o = ST[el.dataset.list][+el.dataset.i];
    if (!o) return;
    normMods(o);
    const m = o.mods[+el.dataset.j];
    o.mods.splice(+el.dataset.j, 1);
    {
      const R = m && MODS[m.n];
      if (R && R.removed) R.removed(o, m);
    }
    commit();
  },
  async addEntry(el) {
    const kind = el.dataset.k;
    const P = ST.ui["pick_" + kind];
    const e = BYKEY[P && P.sel];
    if (!e) return;
    // Don't let the old picker add Breast picks while No Breasts is on. GK
    if (kind === "chars" && ST.id.noBreasts && breastCharacteristic(e))
      return note("Can't add " + e.n + " while No Breasts is on.");
    if (entryDeny(ST, e)) return note("Can't add " + e.n + ": " + entryDeny(ST, e) + ".");
    const o = { id: uid(), key: e.key, tier: 0, tier2: 0, v: e.v ? e.v[1] : 0, k: {}, c: {}, on: true };
    const old = kind === "chars" ? mainOwned(ST, e) : null;
    if (old && old.key === e.key) return showToast(e.n + " is already chosen");
    // what stands against it is looked up as if the Main it replaces were gone
    const keep = ST.chars;
    if (old) ST.chars = keep.filter(x => x !== old);
    const w = reqCheck(e);
    ST.chars = keep;
    if (kind === "chars" && e.max && !old) {
      const lim = ST.chars.filter(
        x => BYKEY[x.key] && BYKEY[x.key].g === e.g && BYKEY[x.key].s === e.s && BYKEY[x.key].b === e.b
      ).length;
      if (lim >= e.max) w.push("group limit " + e.max + " reached");
    }
    // Cock Metamorphose brings Dual Set, which takes one of the four Cock Secondaries
    if (
      kind === "chars" &&
      e.n === CM_BY &&
      !ST.chars.some(x => BYKEY[x.key] && BYKEY[x.key].n === "Dual Set") &&
      cmCockSec(ST) >= 4
    )
      w.push("it gives Dual Set, but the four Cock Secondaries are taken (Dual Set would be a fifth)");
    if (kind === "traits" && ((REGS[e.n] || {}).rules || {}).levels && ST.traits.some(x => x.key === e.key))
      w.push(e.n + " is already taken: raise its Level on the Trait instead");
    if (w.length && !(await ask("Add " + e.n + " anyway?\n\n• " + w.join("\n• "), "Add anyway"))) return;
    if (kind === "chars") {
      if (old) {
        ST.chars.splice(ST.chars.indexOf(old), 1, o);
        showToast(e.n + " replaced " + BYKEY[old.key].n);
      } else ST.chars.push(o);
      if (e.n === CM_BY) {
        const t = cmDualAdd(ST);
        if (t) log("Cock Metamorphose", t);
      }
    } else if (kind === "items") {
      o.eq = true;
      o.qty = 1;
      o.mods = [];
      ST.items.push(o);
    } else {
      ST.traits.push(o);
      if (e.b === "BCTrait") {
        const g = blessFromTrait(ST, e) || curseFromTrait(ST, e);
        if (g) log(e.g.replace(/s$/, "") + ": " + e.n, g);
      }
    }
    implAdvise(e);
    const before = { MR: C.stats.MR, MM: C.stats.MM };
    commit();
    if (kind !== "items") await negCheck(kind, o, e, before, old);
    // Secondaries that needed the Main that is gone
    if (old && ST.chars.includes(o)) await lockSweep(e.n + " replaced " + BYKEY[old.key].n + ".");
  },
  async rmEntry(el) {
    const arr = ST[el.dataset.k];
    const i = +el.dataset.i;
    const o = arr[i];
    const e = o && BYKEY[o.key];
    const cmGift =
      el.dataset.k === "chars" &&
      e &&
      e.n === "Dual Set" &&
      o.by === CM_BY &&
      ST.chars.some(x => BYKEY[x.key] && BYKEY[x.key].n === CM_BY);
    const cmDual =
      el.dataset.k === "chars" && e && e.n === CM_BY
        ? arr.find(x => x.by === CM_BY && BYKEY[x.key] && BYKEY[x.key].n === "Dual Set")
        : null;
    if (
      !AUTO.rmAsk ||
      (await ask(
        "Remove " +
          (e ? e.n : "entry") +
          "?" +
          (cmDual ? "\n\nThe Dual Set it gave is removed with it." : "") +
          (cmGift
            ? "\n\nCock Metamorphose gives Dual Set: without it the Cock Metamorphose row offers to add it again."
            : ""),
        "Remove"
      ))
    ) {
      const j = arr.indexOf(o);
      if (j >= 0) arr.splice(j, 1);
      if (cmDual && arr.indexOf(cmDual) >= 0) arr.splice(arr.indexOf(cmDual), 1);
      commit();
      removedToast(
        (el.dataset.k === "items" && e ? itemName(o) : e ? e.n : "Entry") + (cmDual ? " and its Dual Set" : "")
      );
      if (el.dataset.k === "chars") lockSweep("Removed " + (e ? e.n : "entry") + ".");
    }
  },
  mvEntry(el) {
    const arr = ST[el.dataset.k],
      i = +el.dataset.i,
      j = i + +el.dataset.d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    commit();
  },
  kset(el) {
    const o = ST[el.dataset.list][+el.dataset.i];
    o.k = o.k || {};
    o.k[+el.dataset.j] = +el.value || 0;
    commit();
  },
  ctog(el) {
    const o = ST[el.dataset.list][+el.dataset.i];
    o.c = o.c || {};
    o.c[el.dataset.label] = el.checked;
    commit();
  },
  // dropping an item on purpose: 0 AP; it lies on the ground at their Position, where anyone there can pick it up (worn
  // Apparel counts as worn clothing: take it off first)
  dropOwn(el) {
    const o = ST.items[+el.dataset.i];
    if (!o || o.dropped) return;
    if (isInteg(o)) return note(itemName(o) + " is an Integrated Item: it can't be Dropped.");
    const e = BYKEY[o.key];
    if (o.eq && e && e.g === "Apparel") {
      note("Take it off first: worn Apparel can't be dropped.");
      return;
    }
    if (o.eq && blessedHas(o, "Stuck")) {
      note(itemName(o) + " is Stuck (Profane): the wearer can't drop it.");
      return;
    }
    const n = itemName(o),
      where = itemDrop(ST, o, "dropped by " + tabName(ST));
    if (splLinked(ST, o))
      log("Unequipped " + n, "Connected to the Pressure Tank: it can't be Dropped by itself"); // S.P.L.U.R.T
    else log("Dropped " + n, "0 AP" + (where ? " · on the ground" + where : " · marked dropped (no Position)"));
    commit();
  },
  pickUp(el) {
    const o = ST.items[+el.dataset.i];
    o.dropped = false;
    o.eq = true;
    itemEvent(ST, o, "equip");
    // Quick Retrieval with Dedicated Warrior (~Item Mastery~): One Extra AP on their Current Turn, Once per Turn
    if (
      ST.cur.inBattle &&
      regRule(ST, "quickRetrieval") &&
      dwFor(ST, "quickRetrieval") &&
      ST.cur.qrTurn !== ST.cur.turn
    ) {
      ST.cur.qrTurn = ST.cur.turn;
      ST.cur.ap++;
      log("Quick Retrieval", "+1 AP (Dedicated Warrior)");
    }
    if (auto("equipAP") && ST.cur.inBattle && !regRule(ST, "quickRetrieval")) {
      const c =
        (regRule(ST, "quickDraw") ? 0 : 1) * (typeof junkOn === "function" && junkOn(ST, "Viscous").length ? 2 : 1); // Junk: Viscous
      if (c) {
        ST.cur.ap = Math.max(0, ST.cur.ap - neutralAP(ST, c)[0]);
        log("Picked up " + (o.label || BYKEY[o.key].n), "−" + c + " AP");
      }
    }
    commit();
  },
  traitTab(el) {
    ST.ui.traitTab = el.dataset.k;
    commit();
  },
  async addBC() {
    const P = ST.ui.pick_bc;
    const e = BYKEY[P.sel];
    if (!e) return;
    // Blessing Placement: A Chaste Blessing cannot be placed on a Body Part that has a Lewd Curse
    if (e.b === "Blessing" && ST.bc.some(o => o.loc === P.loc && BYKEY[o.key] && BYKEY[o.key].b === "Curse"))
      return note("A Chaste Blessing cannot be placed on a Body Part that has a Lewd Curse (" + P.loc + ").");
    if (
      ST.bc.some(o => o.loc === P.loc && BYKEY[o.key] && BYKEY[o.key].b !== e.b) &&
      !(await ask(
        "That location already holds a " +
          (e.b === "Curse" ? "Blessing" : "Curse") +
          ". A Curse cannot be placed on a Blessing (it must corrupt it). Place anyway?",
        "Place anyway"
      ))
    )
      return;
    const e2 = e.b === "Blessing" && P.sel2 && BYKEY[P.sel2];
    const s1 = e2 && !TABS.some(t => regBoost(t, "generousFull")) ? fl((+P.str || 0) / 2) : +P.str || 0;
    ST.bc.push({ id: uid(), key: e.key, str: s1, temp: s1, loc: P.loc, tier: 0, c: {}, k: {}, v: e.v ? e.v[1] : 0 });
    {
      const c = e.b === "Blessing" ? corrBlessing(ST) : corrCursed(ST);
      if (c) log("Corruption", c.slice(3));
    }
    if (e2) {
      ST.bc.push({
        id: uid(),
        key: e2.key,
        str: s1,
        temp: s1,
        loc: P.loc,
        tier: 0,
        c: {},
        k: {},
        v: e2.v ? e2.v[1] : 0
      });
      P.sel2 = "";
    }
    implAdvise(e2 && implOf(e2) && !implOf(e) ? e2 : e);
    log(
      (e.b === "Curse" ? "Cursed" : "Blessed") + ": " + e.n + (e2 ? " and " + e2.n + " (Generous Split)" : ""),
      "Strength " + s1 + " on " + P.loc
    );
    commit();
  },
  addFavored() {
    const e = BYKEY[ST.ui.pick_bc.sel];
    if (e && e.b === "Curse") {
      ST.favored = (ST.favored ? ST.favored + "\n" : "") + e.n;
      commit();
    }
  },
  async resistCurse(el) {
    const o = ST.bc[+el.dataset.i];
    const e = BYKEY[o.key];
    const loc = (BC_LOCS.find(x => x[0] === o.loc) || [0, 0])[1];
    const z = C.g("RES", "CUR");
    const r = rnd(C.dice.RES || 100);
    const tot = clamp(fl(r * C.rolls.RES.factor) + C.rolls.RES.add + z.add + loc, 1, C.dice.cap || 100);
    const str = e.b === "Curse" ? o.str : +(await askText("Strength of the incoming Curse?", "50")) || 0;
    const ok = tot >= str;
    // Curse Removal: during a Successful Short or Long Rest (cur.repaired, out of battle) a Roll Equal or Greater than the Curse
    // Strength Removes it, with All its Penalties; Once per Curse every time they Rest
    const rm = e.b === "Curse" && !inBattle() && ST.cur.repaired;
    if (rm && ST.cur.repaired["curse:" + o.id]) {
      note("Already tried to Remove " + e.n + " during this Rest.");
      return;
    }
    // a Curse that was a Chaste Blessing: "they must also Spend EP Equivalent to the Curse Strength. This will Transform it into its
    // Blessing Counterpart" (o.toBless)
    const back = rm && o.wasB && o.toBless;
    if (back && (ST.lvl.ep | 0) < (o.str | 0)) {
      note("Turning it back into " + BYKEY[o.wasB].n + " needs " + o.str + " EP.");
      return;
    }
    if (rm) ST.cur.repaired["curse:" + o.id] = 1;
    if (e.b === "Blessing" && !ok) {
      const drop = regReduce("blessingDrop", ST, 10, o);
      o.temp = Math.max(0, (o.temp ?? o.str) - drop);
    }
    log(
      "Resistance vs " + (e.b === "Curse" ? e.n : "Curse on " + o.loc),
      "d" +
        (C.dice.RES || 100) +
        "=" +
        r +
        " → " +
        tot +
        " vs Strength " +
        str +
        (ok ? " ✓ resisted" : " ✕ failed") +
        (e.b === "Blessing" && !ok ? " · " + e.n + " weakened to " + o.temp : "") +
        (rm ? (ok ? " · " + e.n + " Removed (Rest)" : " · not Removed (once per Rest)") : ""),
      [rollBreakdown(C.rolls.RES.list), z.add ? "vs Curse " + sgn(z.add) : "", "location " + o.loc + " " + sgn(loc)]
        .filter(Boolean)
        .join("\n")
    );
    if (rm && ok && e.b === "Curse" && badgeOn(ST, "Forever Marked"))
      log("Forever Marked (Challenge Badge)", e.n + " can't be Removed");
    else if (back && ok) {
      ST.lvl.ep -= o.str | 0;
      ST.bc[ST.bc.indexOf(o)] = {
        id: uid(),
        key: o.wasB,
        str: o.str,
        temp: o.str,
        loc: o.loc,
        tier: 0,
        c: {},
        k: {},
        v: BYKEY[o.wasB].v ? BYKEY[o.wasB].v[1] : 0
      };
      log("Purification", e.n + " turns back into " + BYKEY[o.wasB].n + " (Strength " + o.str + ", −" + o.str + " EP)");
    } else if (rm && ok) ST.bc = ST.bc.filter(x => x !== o);
    commit();
  },
  awardEP() {
    // Divide & Conquer: "Defeating a Duplicate will not yield Any EP"; True Doll: "Dolls do not grant EP"
    const w = $("#epWho") && tabOf($("#epWho").value),
      no = w ? (w.cur.dupOf ? "a Duplicate" : w.cur.doll != null ? "a Doll" : "") : "";
    if (no) {
      log("EP", tabName(w) + " is " + no + ": no EP");
      return commit();
    }
    // Gusion: Defeated while it was present
    const gu = w && w.cur.epX2 && ST.id.type !== "Enemy";
    if (gu) log("EP", tabName(w) + ": Double EP (Gusion: Rising Star)");
    const n = (+$("#epPick").value || 0) * ($("#epX2") && $("#epX2").checked ? 2 : 1) * (gu ? 2 : 1),
      g = n > 0 ? regReduce("epGain", ST, n) : n;
    ST.lvl.ep = (ST.lvl.ep | 0) + g;
    if (g !== n) log("EP", "+" + g + " (of " + n + ")");
    commit();
  },
  levelUp() {
    if (ST.lvl.ep < C.epNeed) return;
    ST.lvl.ep -= C.epNeed;
    ST.lvl.level++;
    log("Level up!", "Now level " + ST.lvl.level + ". Choose the upgrade in section 1.");
    commit();
  },
  ejaculate(el) {
    if (auto("corrTrack")) ST.cur.orgBattle = 1;
    if (el.dataset.k === "Forced") PROMPT_FN.ejacForced(-1);
    else if (ejacRefused(ST, "Willing Ejaculation")) {
      commit();
      return;
    } else {
      dropWilling(ST);
      {
        const ch = cumHook(ST, true, +(el.dataset.cause || 0));
        if (ch) log("Semen", ch.slice(3));
      }
      {
        const iv = invigCum(ST, false, 0);
        if (iv) log("Invigorating Cum", iv);
      }
      {
        const be = bcEjac(ST, false);
        if (be) log("Curses", be);
      }
      const b = ST.cur.pp;
      ppCut(ST);
      ST.ejac.refractory = refractoryTurns(ST);
      OVF = 1;
      ST.ejac.consec = 0;
      ST.ejac.delays = 0;
      ST.ejac.bonus = 0;
      ST.orgasms++;
      log("Willing Ejaculation", "PP " + b + " → " + ST.cur.pp, "", "orgasm");
      PROMPT_FN.askDrop();
    }
    commit();
  },
  // Masturbation (Base Mechanics): 1 AP, a Lewd Roll on a chosen part not under Armor; no Sensitivity Roll unless forced; at 1000 PP
  // it brings an Orgasm (Pussy / Ass) without the negative effects, and a Cock rolls the Willing Ejaculation chance
  masturbate() {
    const z = ST.roll.zone || "P",
      cp = ZONE_PART[z];
    if (
      cp &&
      (ST.clothes || []).some(c => c.eq !== false && c.layer === "Armor" && c.parts && c.parts[cp] && effCd(c, cp) > 0)
    ) {
      note("That body part is covered by an Armor Piece.");
      return;
    }
    if (inBattle() && ST.cur.ap < 1) {
      note("Needs 1 AP.");
      return;
    }
    if (inBattle()) ST.cur.ap--;
    const d = C.dice.LEW || 10,
      raw = rnd(d);
    let t = "Lewd Roll " + raw + " (d" + d + ") on their " + (ZONENAME[z] || z);
    if ((z === "P" || z === "A") && ST.cur.pp >= 1000) {
      climax();
      t += " · Orgasm (PP −800, no negative effects)";
    } else if (z === "CK" && !(ST.ejac.refractory > 0)) {
      const held = ejacHeld(ST),
        hit = held || raw > d * 0.8;
      ejacTrig(ST);
      if (hit)
        prompt_(
          "Willing Ejaculation",
          held
            ? "Masturbating after a Delay: it Automatically Triggers the Ejaculation."
            : "Masturbating: roll " + raw + " is in the top 20 %. Ejaculate, or Delay it for 0 AP.",
          [{ label: "Ejaculate", fn: "willingEjac", cls: "primary", arg: raw }].concat(
            // arg: the roll that caused it
            held && !delaysLeft(ST) ? [] : [{ label: "Delay (0 AP)", fn: "willingDelay" }]
          )
        );
      t += hit ? " · Willing Ejaculation chance" : "";
    }
    {
      const v = vooMast(ST, z, raw);
      if (v) t += " · " + v;
    }
    log("Masturbation", t + (inBattle() ? " (1 AP)" : ""));
    lewdSelfOffer(ST, z);
    commit();
  },
  // expose one's own Breasts, Ass or Genitalia without unequipping (1 AP in battle), or cover them again (1 AP; the clothing needs 1+ CD)
  exposeSelf(el) {
    const cp = el.dataset.p,
      on = el.dataset.v === "1";
    if (inBattle() && ST.cur.ap < 1) {
      note("Needs 1 AP.");
      return;
    }
    const L = (ST.clothes || []).filter(c => c.eq !== false && c.parts && c.parts[cp] && c.layer !== "Armor");
    if (!on && !L.some(c => effCd(c, cp) > 0)) {
      note("Nothing with CD left to cover it.");
      return;
    }
    L.forEach(c => {
      if (on) c.parts[cp].disp = true;
      else delete c.parts[cp].disp;
    });
    if (inBattle()) ST.cur.ap--;
    log(on ? "Exposed" : "Covered again", cp + (inBattle() ? " (1 AP)" : ""));
    commit();
  },
  delayEjac() {
    const mx = ejacDelayMax(ST);
    if (regRule(ST, "noEjacDelay") || wornRule(ST, "noEjacDelay")) {
      note((wornRule(ST, "noEjacDelay") || "Firehose") + ": Ejaculation cannot be delayed.");
      return;
    }
    if (ST.ejac.delays >= mx) {
      note("No delays left.");
      return;
    }
    ST.ejac.delays++;
    ejacTrig(ST);
    log("Ejaculation delayed", ST.ejac.delays + "/" + mx);
    commit();
  },
  saves() {
    openSaves();
  },
  dupOnce() {
    ACT.tabDup();
    $("#modal").hidden = true;
    showConfirm("Copy added", tabName(ST) + " opened in a new tab");
  },
  exportJSON() {
    download(fileBase(ST) + verTag() + ".json", JSON.stringify(verStamp(ST), null, 1), "application/json");
  },
  showVersion() {
    $("#modal").innerHTML =
      `<div class="box"><h3 style="margin-top:0">${esc(APP.name)} <span class="muted">v${esc(APP.version)}</span></h3>${APP.changelog.map(c => `<div style="margin-top:8px"><b>v${esc(c.v)}</b> <span class="muted small">${esc(c.date || "")}</span><ul class="small" style="margin:4px 0 0 18px;padding:0">${c.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul></div>`).join("")}<div class="flex" style="margin-top:12px"><button data-a="closeModal" style="margin-left:auto">Close</button></div></div>`;
    $("#modal").hidden = false;
  },
  importJSON() {
    importAnyFile(); // charfile.js: .json, .txt (Text Sheet) and .png (card), read by content
  },
  printSheet() {
    window.print();
  },
  closeModal() {
    $("#modal").hidden = true;
  },
  async saveAs() {
    const n = await askText("Save this character as:", ST.id.name || "Character");
    if (!n) {
      openSaves();
      return;
    }
    const all = loadAll();
    slotWrite(all, n, JSON.parse(JSON.stringify(ST))); // charfile.js: with its Compendium summary
    saveAll(all);
    openSaves();
  },
  async newChar() {
    openTab(newState());
    $("#modal").hidden = true;
    commit();
  }
};
// Import from file: every character in it is saved to the compendium (the saved slots; same uid → that slot is updated), then
// opened in new tabs if the user wants. New tabs join a group by type (IMPORT_GROUP) unless the file is an encounter that keeps its own groups.
function slotPut(s) {
  const all = loadAll();
  all.slots = all.slots || {};
  const c = migrate(JSON.parse(JSON.stringify(s)));
  delete c.cc;
  c.incoming = [];
  c.sensQ = [];
  const base = (c.id.name || "Character").trim() || "Character";
  let n = base,
    k = 2;
  while (all.slots[n] && all.slots[n].uid !== c.uid) n = base + " (" + k++ + ")";
  slotWrite(all, n, c);
  saveAll(all);
  return (loadAll().slots || {})[n] ? n : "";
}
// a new tab joins Group 1 (Heroines), 2 (Enemies, Villains) or 3 (Distinguished); with fewer groups open it keeps its own new group
const IMPORT_GROUP = { Heroine: 0, Enemy: 1, Villain: 1, Distinguished: 2 };
function importGroup(st) {
  const i = IMPORT_GROUP[st.id.type],
    me = TAB_ID(st),
    g = groupOf(st),
    t = i == null ? null : ENC.groups[i];
  if (!g || !t || t === g) return;
  g.members = g.members.filter(m => m !== me);
  t.members.push(me);
  encNormalize();
}
// an entry removed at once: say so, with the way back (only while the removal is still the last change)
function removedToast(n) {
  const mine = UNDO[UNDO.length - 1];
  showToast(n + " removed", "Undo", () =>
    UNDO[UNDO.length - 1] === mine ? undoLast() : showToast("Something else changed since: use Undo at the top")
  );
}
async function importChars(t) {
  let d, L, fixed;
  try {
    ({ data: d, fixed } = readImport(t)); // charfile.js: prototype keys dropped, text / numbers / lists cleaned
    L = (Array.isArray(d) ? d : d && Array.isArray(d.tabs) ? d.tabs : [d]).filter(
      s => s && typeof s === "object" && s.id
    );
    if (!L.length) throw new Error("there are no characters in it");
  } catch (e) {
    note("Could not read that file: " + e.message);
    return;
  }
  const made = verMade(d); // charfile.js: the version it was exported with
  if (!(await verNewerOk(made))) return;
  // pictures are redrawn (charfile.js): whatever else the file held goes; one that won't open is dropped
  {
    const n = await importPictures(L);
    if (n)
      fixed =
        (fixed ? fixed + " " : "") +
        n +
        " picture" +
        (n > 1 ? "s" : "") +
        " couldn't be opened and " +
        (n > 1 ? "were" : "was") +
        " removed.";
  }
  // characters that already exist (the same uid or the same name, in the Compendium or an open tab): replace them, or add these to
  // the Compendium as copies (a numbered name, and a new uid if theirs is taken)
  const remap = {}, // an encounter file's group members follow a copy's new uid
    replaced = []; // the ones replacing what is there
  {
    const key = n =>
      String(n || "")
        .trim()
        .toLowerCase();
    const same = (x, s) => !!x && !!x.id && (x.uid === s.uid || key(x.id.name) === key(s.id.name));
    const slots0 = Object.values(loadAll().slots || {});
    const where = s => {
      const a = slots0.some(x => same(x, s)),
        b = TABS.some(x => same(x, s));
      return a && b ? "in your Compendium and open here" : a ? "in your Compendium" : b ? "open here" : "";
    };
    const dup = L.filter(where);
    const nm = s => s.id.name || "Character";
    const copy = s => {
      if (slots0.some(x => x.uid === s.uid) || TABS.some(x => x.uid === s.uid)) s.uid = remap[s.uid] = uid();
    };
    const replace = s => {
      replaced.push(s);
      const A = loadAll();
      for (const n of Object.keys(A.slots || {}))
        if (same(A.slots[n], s)) {
          delete A.slots[n];
          if (A.slotMeta) delete A.slotMeta[n];
        }
      saveAll(A);
    };
    const askOne = async s =>
      (await dlg(nm(s) + " is already " + where(s) + ". Replace it, or add a new copy to the Compendium?", {
        ok: "Replace",
        cancel: "Add a copy"
      }))
        ? replace(s)
        : copy(s);
    if (dup.length === 1) await askOne(dup[0]);
    else if (dup.length) {
      const r = await dlg(
        dup.length +
          " of these characters already exist:\n• " +
          dup.map(s => nm(s) + " (" + where(s) + ")").join("\n• "),
        {
          ok: "Replace all",
          cancel: "Copies for all",
          alt: "Choose for each"
        }
      );
      if (r === true) dup.forEach(replace);
      else if (r === "alt") for (const s of dup) await askOne(s);
      else dup.forEach(copy);
    }
  }
  const ok = L.map(slotPut).filter(Boolean),
    one = L.length === 1;
  const msg = [
    made ? "Made in v" + made + (made === APP.version ? " (this version)." : "; you have v" + APP.version + ".") : "",
    fixed,
    ok.length
      ? (one ? ok[0] + " was saved" : ok.length + " characters were saved") +
        " to the compendium (Characters → Compendium):\n• " +
        ok.join("\n• ")
      : "",
    ok.length < L.length
      ? L.length -
        ok.length +
        " could not be saved (the browser's storage is full or blocked); they can still be opened in tabs."
      : "",
    "Open " + (one ? "it" : "them") + " in new tabs too?"
  ]
    .filter(Boolean)
    .join("\n\n");
  if (!(await dlg(msg, { ok: one ? "Open in a new tab" : "Open in new tabs", cancel: "Compendium only" }))) {
    openSaves();
    return;
  }
  const before = L.map(s => s.uid);
  // a replaced character takes over its open tab: the old one goes, and the new one ends up in its place
  const place = [],
    tabs0 = TABS.slice();
  replaced.forEach(s => {
    const key = n =>
      String(n || "")
        .trim()
        .toLowerCase();
    const old = TABS.find(x => x.uid === s.uid || key(x.id.name) === key(s.id.name));
    if (!old) return;
    const i = tabs0.indexOf(old);
    TABS.splice(TABS.indexOf(old), 1);
    place.push([s.uid, i, old.uid === s.uid]);
    if (old.uid !== s.uid)
      TABS.forEach(t => {
        t.incoming = (t.incoming || []).filter(p => p.fromId !== old.uid);
        if (t.roll.vs === old.uid) t.roll.vs = "";
      });
  });
  L.forEach(x => openTab(x, true));
  encNormalize();
  if (d && d.enc && L.every((s, i) => !before[i] || TABS.some(t => t.uid === before[i]))) {
    const ids = new Set(before);
    // the file's groups keep only its own characters; distances only between its own groups
    const gs = (Array.isArray(d.enc.groups) ? d.enc.groups : [])
      .filter(g => g && typeof g.id === "string" && Array.isArray(g.members))
      .map(g => ({ id: g.id, members: g.members.map(m => remap[m] || m).filter(m => ids.has(m)) }))
      .filter(g => g.members.length);
    const gids = new Set(gs.map(g => g.id));
    ENC.groups = ENC.groups.filter(g => !g.members.some(m => ids.has(m))).concat(gs);
    for (const [k, v] of Object.entries(d.enc.rel || {}))
      if (typeof v === "string" && k.split("|").every(x => gids.has(x))) ENC.rel[k] = v;
  } else {
    const opened = TABS.slice(-L.length).filter(t => !place.some(p => p[0] === t.uid && p[2])); // the same character stays in its group
    opened
      .slice()
      .sort((a, b) => (IMPORT_GROUP[a.id.type] ?? 9) - (IMPORT_GROUP[b.id.type] ?? 9))
      .forEach(importGroup);
  }
  place
    .sort((a, b) => a[1] - b[1])
    .forEach(([u, i]) => {
      const at = TABS.findIndex(t => t.uid === u);
      if (at >= 0) TABS.splice(Math.min(i, TABS.length - 1), 0, TABS.splice(at, 1)[0]);
    });
  $("#modal").hidden = true;
  commit();
  syncPending(); // charfile.js: a state waiting for these characters (State Sync → Import…)
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

document.addEventListener("click", ev => {
  const ct = ev.target.closest("h4.ctitle");
  if (ct && !ev.target.closest("button,input,select,textarea,label,a,[data-tip]")) {
    const card = ct.parentElement;
    const k = card.dataset.ckey;
    ST.ui.cc = ST.ui.cc || {};
    ST.ui.cc[k] = !card.classList.contains("collapsed");
    card.classList.toggle("collapsed", ST.ui.cc[k]);
    persist();
    return;
  }
  const el = ev.target.closest("[data-a]");
  if (!el || el.dataset.ev === "change" || el.tagName === "DETAILS") return;
  if (el.closest("summary") && el.tagName === "BUTTON") ev.preventDefault();
  const f = ACT[el.dataset.a];
  if (f) f(el, ev);
});
document.addEventListener("change", ev => {
  const el = ev.target;
  if (el.dataset.bind) {
    const sm = el.dataset.bind.match(/^clothes\.(\d+)\.mods\.\d+\.style$/);
    let full = null;
    if (sm) {
      const c = ST.clothes[+sm[1]];
      full = {};
      for (const p in c.parts) full[p] = effCd(c, p) >= effMax(c, p);
    }
    const v = parseVal(el);
    setPath(el.dataset.bind, v);
    if (full) {
      const c = ST.clothes[+sm[1]];
      c.style = v;
      for (const p in c.parts) if (full[p]) c.parts[p].cd = effMax(c, p);
    }
    afterBind(el.dataset.bind, v);
    commit();
    return;
  }
  if (el.dataset.a && el.dataset.ev === "change") {
    const f = ACT[el.dataset.a];
    if (f) f(el, ev);
  }
});
document.addEventListener(
  "toggle",
  ev => {
    const d = ev.target;
    if (!(d instanceof HTMLDetailsElement)) return;
    const pn = d.closest(".pane[data-pane]");
    const S0 = (pn && tabOf(pn.dataset.pane)) || ST;
    if (d.dataset.sec) {
      if (d.dataset.sec === "s0") TABS.forEach(t => (openOf(t).s0 = d.open));
      else openOf(S0)[d.dataset.sec] = d.open;
      persist();
    } else if (d.dataset.a === "rollMore") {
      S0.ui.rollMore = d.open;
      persist();
    } else if (d.dataset.a === "clLine") {
      (S0.ui.clLine = S0.ui.clLine || {})[d.dataset.id] = d.open;
      persist();
    } else if (d.dataset.a === "logToggle") {
      if (layoutOn()) S0.ui.logOpenSplit = d.open;
      else S0.ui.logOpen1 = d.open;
      persist();
    } else if (d.dataset.a === "clothOpen") {
      S0.ui.clothOpen = d.open;
      persist();
    } else if (d.dataset.a === "cyCat") {
      S0.ui["cyc_" + d.dataset.cat] = d.open;
      persist();
    }
  },
  true
);
const tipEl = $("#tip");
document.addEventListener("mouseover", ev => {
  const el = ev.target.closest("[data-tip]");
  if (!el || !TIPS[el.dataset.tip]) {
    tipEl.style.display = "none";
    return;
  }
  tipEl.innerHTML = TIPS[el.dataset.tip];
  tipEl.style.display = "block";
});
document.addEventListener("mousemove", ev => {
  if (tipEl.style.display !== "block") return;
  const w = tipEl.offsetWidth,
    h = tipEl.offsetHeight;
  let x = ev.clientX + 14,
    y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  tipEl.style.left = Math.max(4, x) + "px";
  tipEl.style.top = Math.max(4, y) + "px";
});
document.addEventListener("mouseout", ev => {
  if (!ev.relatedTarget || !ev.relatedTarget.closest || !ev.relatedTarget.closest("[data-tip]"))
    tipEl.style.display = "none";
});
$("#modal").addEventListener("click", ev => {
  if (ev.target.id === "modal") $("#modal").hidden = true;
});

// ======================= UNDO LAST =======================
// Before each click or change, a copy of every character and the encounter (each character's screen state, ui and the composer's
// roll, left out). The first commit after it that changed anything keeps the copy on a stack (the last 30, this session only).
// Undo last puts the newest copy back: every character and the encounter as they were, the screen as it is now. It works on this
// sheet only; another sheet's copy of a character is not changed.
const UNDO = [],
  UNDO_MAX = 30;
let UNDO_PRE = null;
function undoKey() {
  return JSON.stringify({ tabs: TABS, enc: ENC }, function (k, v) {
    return (k === "ui" || k === "roll") && this && this.uid && this.cur ? undefined : v;
  });
}
// what the action was, for the button's tip and the notice: the control's text, else its label
function undoWhat(el) {
  const t = (el.getAttribute("aria-label") || el.textContent || el.title || el.dataset.a || "")
    .replace(/\s+/g, " ")
    .trim();
  return (t.length > 48 ? t.slice(0, 47) + "…" : t) || "the last change";
}
function undoCapture(el) {
  if (!el || el.dataset.a === "undoLast" || !TABS.length) return;
  UNDO_PRE = { key: undoKey(), what: undoWhat(el) };
}
document.addEventListener(
  "click",
  ev => {
    const el = ev.target.closest && ev.target.closest("[data-a]");
    if (el && el.dataset.ev !== "change") undoCapture(el);
  },
  true
);
document.addEventListener(
  "change",
  ev => {
    const el = ev.target;
    if (el && el.dataset && (el.dataset.bind || el.dataset.a)) undoCapture(el);
  },
  true
);
function undoNote() {
  const pre = UNDO_PRE;
  if (!pre) return;
  UNDO_PRE = null;
  if (undoKey() === pre.key) return; // nothing but the screen changed
  UNDO.push(pre);
  if (UNDO.length > UNDO_MAX) UNDO.shift();
}
function undoLast() {
  const pre = UNDO.pop();
  if (!pre) {
    showToast("Nothing to undo");
    return;
  }
  const o = JSON.parse(pre.key),
    keep = new Map(TABS.map(t => [t.uid, t])),
    act = ST && ST.uid;
  TABS = o.tabs.map(t => {
    const was = keep.get(t.uid),
      n = newState();
    t.ui = was ? was.ui : n.ui;
    t.roll = was ? was.roll : n.roll;
    delete t.roll.lastC; // the result card of a roll that is undone
    delete t.roll.lastS;
    return migrate(t);
  });
  ENC = o.enc;
  ST = TABS.find(t => t.uid === act) || TABS[0];
  C = compute(ST);
  UNDO_PRE = null;
  commit();
  showToast("Undone: " + pre.what);
}
ACT.undoLast = () => undoLast();
// Ctrl+Z / Cmd+Z outside a text field
document.addEventListener("keydown", ev => {
  if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey || (ev.key || "").toLowerCase() !== "z") return;
  const t = ev.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (!$("#modal").hidden) return;
  ev.preventDefault();
  undoLast();
});

// ======================= END ROUND =======================
// End Turn for every character still on the round's turn, then everyone on the highest turn: when all are on the same turn, each
// ends their turn; otherwise each character behind the highest turn ends their turn once (the usual End Turn steps) and is then
// set to the highest turn. In Players mode only the characters controlled here.
function endRound() {
  const T = typeof tableOf === "function" ? tableOf() : {};
  const L = TABS.filter(t => !(T.mode === "players" && !t.ctl));
  if (!L.length) return;
  const prev = ST;
  const hi = Math.max(...L.map(t => t.cur.turn | 0)),
    same = L.every(t => (t.cur.turn | 0) === hi);
  const todo = same ? L : L.filter(t => (t.cur.turn | 0) < hi);
  const names = [];
  try {
    todo.forEach(t => {
      ST = t;
      C = compute(ST);
      endTurn();
      names.push(tabName(t));
    });
    const top = Math.max(...L.map(t => t.cur.turn | 0));
    L.forEach(t => {
      if ((t.cur.turn | 0) < top) t.cur.turn = top;
    });
    ST = TABS.includes(prev) ? prev : TABS[0];
    C = compute(ST);
    log("End Round", "Turn ended for " + (names.join(", ") || "nobody") + " · everyone on turn " + top);
  } finally {
    if (!TABS.includes(ST)) ST = TABS[0];
    C = compute(ST);
  }
  commit();
  if (typeof syncAfterEndTurn === "function") syncAfterEndTurn();
}
ACT.endRound = () => endRound();

// ======================= BOOT =======================
(function boot() {
  const all = loadAll();
  TABS = (all.tabs && all.tabs.length ? all.tabs : [all.current || newState()]).map(migrate);
  const ids = new Set();
  TABS.forEach(s => {
    if (ids.has(s.uid)) s.uid = uid();
    ids.add(s.uid);
  });
  ST = TABS[clamp(all.active | 0, 0, TABS.length - 1)];
  ENC = all.enc || { groups: [], rel: {} };
  Object.assign(AUTO, all.auto || {});
  if (!all.autoV) AUTO.ruleFree = AUTO_DEF.ruleFree; // saved while it was off by default: on once, then as the player sets it
  Object.assign(LAYOUT, all.layout || {});
  try {
    render();
  } catch (err) {
    console.error(err);
    document.getElementById("app").innerHTML =
      '<div class="card"><b>Something went wrong loading the saved character.</b><pre>' +
      esc(err.stack || err) +
      "</pre><button onclick=\"localStorage.removeItem('" +
      SAVEKEY +
      "');location.reload()\">Reset saved data</button></div>";
  }
})();

// Base Mechanics: damage to worn clothing first depletes SP, and damage beyond SP is still fully blocked.
// Styles with noSP ignore SP; spX multiplies damage to SP (reg/styles.js). "Bypass SP" (ST.ui.hitDirect) sends the hit straight to CD.
// more: what a Pointed Weapon has left past the SP (the multipliers are already in it)
function hitCloth(c, part, amt, more) {
  if (naberiusOn(ST)) {
    ST.ui.lastHit = c.name + " (" + part + "): Immune to Damage (Naberius)";
    log("Clothing hit", ST.ui.lastHit);
    return;
  }
  if (c.layer === "Armor" && malphasOn(ST)) {
    ST.ui.lastHit = c.name + " (" + part + "): can't be Damaged (Malphas)";
    log("Clothing hit", ST.ui.lastHit);
    return;
  }
  const sty = styleOf(c);
  let msg;
  const ip = ipState(ST);
  if (!more) {
    if (ip.pro.has("Clothing")) amt = fl(amt / 2);
    if (ip.bad.has("Clothing")) amt *= 2;
    amt = fl(amt * blessedF(ST, "To Shreds", "Protected Dignity")); // Profane ×2 / Sanctified ÷2 (rounded down)
  }
  const ds = (HIT_FROM && HIT_FROM.ds) || ""; // Deadly Shape (reg/mods-items.js)
  const SR_ = styleRec(sty);
  if (ST.cur.sp > 0 && !SR_.noSP && !ST.ui.hitDirect && ds !== "Edged") {
    const d = SR_.spX ? amt * SR_.spX : amt,
      b = ST.cur.sp,
      over = ds === "Pointed" ? fl(Math.max(0, d - b) / (SR_.spX || 1)) : 0; // Pointed: the Damage past the SP goes on
    ST.cur.sp = Math.max(0, ST.cur.sp - d);
    msg =
      c.name +
      " (" +
      part +
      "): SP " +
      b +
      "→" +
      ST.cur.sp +
      " absorbed the hit" +
      (SR_.spX ? " (" + sty + ": ×" + SR_.spX + ")" : "") +
      (over ? ", " + over + " goes through (Pointed)" : ", CD unchanged") +
      fauxPas(b - ST.cur.sp);
    log("Clothing hit", msg);
    if (over) {
      hitCloth(c, part, over, 1);
      ST.ui.lastHit = msg + " · " + ST.ui.lastHit;
      ST.ui.spill = over;
      return;
    }
  } else if (ds === "Flat" && !HIT_FROM.dsHot && !dsFlatHits(c)) {
    // it uses up the SP like any hit, but never the CD (the user's ruling, 2026-12-23)
    msg = c.name + " (" + part + "): a Flat Weapon can't Damage it, CD unchanged";
    log("Clothing hit", msg);
  } else if (SR_.hit && amt > 0) {
    // a style that handles the hit at 0 SP itself (reg/styles.js: Cute)
    msg = SR_.hit(c, part, amt);
    log("Clothing hit", msg);
  } else {
    const b = effCd(c, part);
    c.parts[part].cd = Math.max(0, b - amt);
    msg =
      c.name +
      " (" +
      part +
      "): CD " +
      b +
      "→" +
      c.parts[part].cd +
      (c.parts[part].cd === 0 ? " (destroyed, next layer exposed)" : "");
    log("Clothing damaged", msg);
  }
  ST.ui.lastHit = msg;
}

// ---- binding, applied Pacification Equipment, Gemstone Host & R.A.P.E actions
// a hold that needs several successful Escapes in the same turn (st.cur.simEsc = {by, need, label}: Full Nelson / Mating Press, a coil):
// a success on a part it holds counts; when enough different parts succeed in one turn, every part it holds is freed. true = handled
function simEscHit(st, part) {
  const s = st.cur.simEsc,
    b = (st.boundBy || {})[part];
  if (!s || !b || b.by !== s.by) return false;
  if (s.turn !== st.cur.turn) {
    s.turn = st.cur.turn;
    s.got = [];
  }
  if (!s.got.includes(part)) s.got.push(part);
  const held = Object.keys(st.bound).filter(p => st.bound[p] && (st.boundBy || {})[p] && st.boundBy[p].by === s.by),
    need = Math.min(s.need, held.length);
  if (s.got.length < need) {
    st.cur._simTxt = s.label + ": " + s.got.length + " of " + need + " Escapes this turn (all in the same turn)";
    return true;
  }
  held.forEach(p => {
    st.bound[p] = false;
    delete (st.boundStr || {})[p];
    delete st.boundBy[p];
  });
  delete st.cur.simEsc;
  st.temps = st.temps.filter(e => !(e.flags && e.flags.simHold));
  st.cur._simTxt = s.label + ": " + need + " Escapes in one turn, " + held.join(", ") + " freed";
  return true;
}
// "Four Simultaneous Successful Escape Rolls" (simEsc.one): One Action with Four Rolls (user ruling 2026-12-23). The Escape just rolled is the
// first; the others are rolled here, each against the Bound Roll Strength. Every limb held that way has then made its Escape this turn
function simEscFour(st, part, total, bs) {
  const s = st.cur.simEsc,
    b = (st.boundBy || {})[part];
  if (!s || !s.one || !b || b.by !== s.by) return "";
  const held = Object.keys(st.bound).filter(p => st.bound[p] && (st.boundBy || {})[p] && st.boundBy[p].by === s.by),
    L = [total];
  while (L.length < s.need) L.push(rollTotal(st, "ESC").total);
  const n = L.filter(v => v >= bs).length;
  held.forEach(p => ((st.cur.escTry = st.cur.escTry || {})[p] = st.cur.turn));
  const txt =
    " · " +
    s.label +
    ": " +
    L.join(", ") +
    " vs Bound Roll Strength " +
    bs +
    ", " +
    n +
    " of " +
    s.need +
    " Successful";
  if (n < s.need) return txt + ": still bound";
  held.forEach(p => freeLimb(st, p));
  delete st.cur.simEsc;
  return txt + ": " + held.join(", ") + " freed";
}
// an Escape Roll can be made for each Bound limb once per turn (Base Mechanics; cur.escTry: part → the turn it was tried)
function escLimbUsed(st, part) {
  return ((st.cur || {}).escTry || {})[part] === st.cur.turn;
}
// the Escape button for a Bound limb: greyed out once tried this turn
// Escape Roll (Bound Non-Human parts): a Bound Prehensile Tail, any Tail of Multi-Tailed, Wondrous Wings or Hair can't be freed with
// an Escape Roll (a Beast Tongue, a Snake Body and Tentacles can)
function escNoFree(st, part) {
  if (/Tail/.test(part) && !/Snake/.test(part)) return "A Bound Tail can't be freed with an Escape Roll";
  if (/^Wings?$/.test(part)) return "Bound Wings can't be freed with an Escape Roll";
  if (part === "Hair") return "Bound Hair can't be freed with an Escape Roll";
  if (part === "Mushroom Cap") return "A Bound Mushroom Cap can't be freed with an Escape Roll";
  return "";
}
// the Limbs Bound now
function boundLimbs(st) {
  return Object.keys(st.bound || {}).filter(
    p => st.bound[p] && (LIMB_RE.test(p) || /Hand|Foot|Mushroom Cap/.test(p)) && !boundFree(st, p)
  );
}
function escBtnAttr(st, part) {
  {
    const nf = escNoFree(st, part);
    if (nf) return ' disabled title="' + nf + '"';
  }
  return escLimbUsed(st, part) && ((st.boundStr || {})[part] | 0) > 0
    ? ' disabled title="Escape already tried for this limb this turn"'
    : ' title="Escape Roll for this limb (once per turn)"';
}
// the equipment holding a body part that needs several successful Escapes in one turn (Bodysack, Titanium Carbon Fiber Net): {n, need}
function peMultiEscape(st, part) {
  for (const r of st.peApplied || []) {
    if (!(r.boundParts || []).includes(part) && r.part !== part) continue;
    const e = BYKEY[r.key],
      RA = e && (REGS[e.n] || {}).applied,
      need = Math.max(r.escNeed | 0, RA && typeof RA.escNeed === "function" ? RA.escNeed(st, r) | 0 : 1);
    if (need > 1) return { n: e.n, need };
  }
  return null;
}
// Enemy Territory results 5–7 on the Battle's start (st is one of ENC.terr.ids): 5 Two Limbs Bound (Strength 50: Arms first, then
// Legs), 6 Stealth, 7 AP Halved (Rounded Down) on the First Turn
function terrStart(st) {
  const T = ENC.terr,
    id = TAB_ID(st);
  if (!T || !(T.ids || []).includes(id)) return "";
  T.ids = T.ids.filter(x => x !== id);
  if (!T.ids.length) delete ENC.terr;
  if (T.r === 5) {
    const L = computeFor(st)
      .parts.filter(p => /Arm|Leg/.test(p.n) && !st.bound[p.n])
      .sort((a, b) => /Arm/.test(b.n) - /Arm/.test(a.n))
      .slice(0, 2)
      .map(p => p.n);
    L.forEach(p => {
      st.bound[p] = true;
      (st.boundStr = st.boundStr || {})[p] = 50;
      (st.boundBy = st.boundBy || {})[p] = { by: "", name: "Opportunist Enemies" };
    });
    return "Opportunist Enemies: " + (L.length ? L.join(" and ") + " Bound (Strength 50)" : "no Limb to Bind");
  }
  if (T.r === 6) {
    addEffect(st, {
      name: "Stealth",
      src: "Enemy Territory",
      unique: 1,
      flags: { stealth: 1, endOnAttack: 1, endOnHit: 1, freeMove: 1 },
      note: "Opponents use d10 for Offensive and Evasion against them; ends when hit or after an Offensive Roll"
    });
    return "Sneaky Enemies: starts the Battle with Stealth";
  }
  st.cur.ap = fl((st.cur.ap | 0) / 2);
  return "Aggressive Enemies: AP Halved on the First Turn (" + st.cur.ap + ")";
}
function escapeRoll(part) {
  const R = ST.roll;
  const prev = R.lastC;
  const indo = regRule(ST, "indomitable");
  if (indo && C.dice.disabled.has("ESC")) {
    log("✕ Escape disabled", "Indomitable: Resistance can't stand in for it");
    return null;
  }
  R.type = indo ? "RES" : "ESC";
  R._escRes = indo ? 1 : 0;
  if (part && C.parts.some(p => p.n === part)) R.part = part;
  doCombatRoll();
  delete R._escRes;
  return R.lastC !== prev ? R.lastC.total : null;
}
function unbindIfFree(part) {
  if (!part || !ST.bound[part]) return;
  const still = peActive().some(r => r.part === part && BYKEY[r.key].s === "Restraints");
  if (!still && !((ST.boundStr || {})[part] > 0)) ST.bound[part] = false;
}
Object.assign(PROMPT_FN, {
  peKeep(a) {
    const g = a && groupOf(ST),
      P = g && pileOf(g.id),
      i = P ? P.findIndex(x => x.o.id === a.id) : -1;
    if (i < 0) return note("It is no longer on the ground.");
    const o = P[i].o;
    P.splice(i, 1);
    if (a.how === "destroy") return log("Destroyed " + itemName(o), "it came off " + tabName(ST));
    o.eq = false;
    ST.items.push(o);
    let t = "kept in the inventory";
    if (a.how === "equip") {
      o.eq = true;
      const h = typeof heldAssign === "function" ? heldAssign(ST, o) : "";
      if (h) {
        o.eq = false;
        t += " (" + h + ")";
      } else {
        t = "equipped";
        itemEvent(ST, o, "equip");
      }
    }
    log(itemName(o) + ": " + t, "no AP");
  },
  landedYes(a) {
    if (!a) return;
    const t = landedHooks(ST, null, a, a.dmg | 0);
    log("Landed: " + a.label, t ? t.slice(3) : "no on-hit effects");
    if (["ATT", "CUR", "VIO"].includes(a.type) && regRule(ST, "sadist") && !(ST.ejac.refractory > 0))
      prompt_(
        "Sadist",
        "Your " +
          a.label +
          " landed: you may make one extra Lewd or Violate Roll for a Willing Ejaculation regardless of PP." +
          wpFreeGrant(ST, "Sadist"),
        [{ label: "OK", fn: "none" }]
      );
  },
  gemLust(s) {
    const R = ST.roll,
      prev = R.lastC;
    R.type = "RES";
    doCombatRoll();
    if (R.lastC === prev) return;
    const t = R.lastC.total;
    if (t >= s) log("Gemstone lust check passed", t + " ≥ " + s);
    else PROMPT_FN.gemFail(t, s);
  },
  gemPass() {
    log("Gemstone lust check passed", "");
  },
  gemFail(t, s) {
    log(
      "Gemstone lust check FAILED",
      (t != null ? t + " < " + s + ". " : "") +
        "Lost to lust: submit to another character, rape opponents and allies alike, or spend the whole turn masturbating.",
      "",
      "orgasm"
    );
  }
});
Object.assign(ACT, {
  escBound(el) {
    escapeRoll(el.dataset.p);
    commit();
  },
  boundFill() {
    const gb = ST.ui.grBPD;
    if (gb === "" || gb == null) return;
    const v = 50 + (+gb - C.stats.BPD);
    ST.boundStr = ST.boundStr || {};
    Object.keys(ST.bound)
      .filter(p => ST.bound[p] && !(ST.boundStr[p] > 0))
      .forEach(p => (ST.boundStr[p] = v));
    commit();
  },
  peAdd() {
    const P = ST.ui.pePick || {};
    const e = BYKEY[P.key];
    if (!e) return;
    if (peBlock(e)) {
      commit();
      return;
    }
    {
      const bw = bwHeadBlock(ST, e);
      if (bw) {
        note("Brainwashing Headphones can't be placed: " + bw + ".");
        return;
      }
    }
    const M = peMeta(e);
    const part = P.part || peDefaultPart(e, M);
    // a piece with Types (peTypes: Chastity Device): what that Type Covers must be Exposed, added by hand too
    const types = (REGS[e.n] || {}).peTypes,
      typed = types ? { key: e.key, type: types.includes(P.type) ? P.type : types[0] } : null;
    {
      const no = typed && pePlaceRule(ST, typed, {});
      if (no) {
        note(e.n + " can't be placed: " + no + ".");
        return;
      }
    }
    ST.peApplied = ST.peApplied || [];
    ST.peApplied.push({
      id: uid(),
      key: e.key,
      part,
      str: M.str,
      od: M.od,
      odMax: M.od,
      stage: 0,
      dis: false,
      by: P.by || ""
    });
    if (typed) ST.peApplied[ST.peApplied.length - 1].type = typed.type;
    const px = peEvent(ST, ST.peApplied[ST.peApplied.length - 1], "placed");
    implAdvise(e);
    {
      const by = P.by && tabOf(P.by),
        r = ST.peApplied[ST.peApplied.length - 1];
      if (by) {
        const init = M.init || "";
        peAddHook(r, by, init);
      }
    }
    log(
      "Pacification Equipment applied",
      e.n + " → " + part + (M.str ? " (Roll Strength " + M.str + ")" : "") + (px ? " · " + px : "")
    );
    commit();
  },
  peRm(el) {
    const r = ST.peApplied[+el.dataset.j];
    if (!r) return;
    if (r.locked) {
      note("Locked with a Special Key: unlock it first (or Escape).");
      return;
    }
    const e = BYKEY[r.key];
    if (exoKnotted(ST, r)) {
      note("Knotted: the " + e.n + " can't be taken out until one of them is Defeated (Tying The Knot).");
      return;
    }
    // "To Equip or Unequip an Insertable, the Orifice must be Exposed" (clothing or a Chastity Belt over it)
    if (e && !(r.odMax && r.od <= 0) && peMeta(e).hole && INS_Z[r.part] && zoneCovered(ST, INS_Z[r.part])) {
      note("The " + insOrifice(r.part) + " must be Exposed to take the " + e.n + " out.");
      return;
    }
    // Placement & Removal: anything Placed that isn't a Restraint is Unequipped for AP like any other Item (one Placed by a
    // Violate Roll stays inside or on them until Unequipped for 1 AP); so is a Restraint they Equipped themselves (r.self)
    let ap = "";
    if (e && (e.s !== "Restraints" || r.self) && ST.cur.inBattle && auto("equipAP")) {
      if ((ST.cur.ap | 0) < 1) {
        note("Unequipping " + e.n + " costs 1 AP.");
        return;
      }
      ST.cur.ap -= 1;
      ap = " · −1 AP";
    }
    ST.peApplied.splice(+el.dataset.j, 1);
    peEvent(ST, r, "removed");
    const h = r.part === "Mouth" ? "Oral" : r.part;
    if (e && peMeta(e).hole && h in ST.pen) ST.pen[h] = 0;
    log("Pacification Equipment removed", (e ? e.n : "?") + " from " + r.part + ap + peOffPick(ST, r));
    commit();
  },
  peEscape(el) {
    const r = ST.peApplied[+el.dataset.j];
    if (!r) return;
    const e = BYKEY[r.key];
    {
      const ab = peArmsBlock(ST, e);
      if (ab) {
        note(ab + ".");
        return;
      }
    }
    ST.roll._peEsc = 1; // the equipment's own Escape (not refused as a single limb's)
    let t;
    try {
      t = escapeRoll(r.part);
    } finally {
      delete ST.roll._peEsc;
    }
    if (t == null) {
      commit();
      return;
    }
    const str = peStr(r);
    // applied.escNeed: how many successful Escapes it needs within one turn (Bodysack, Titanium Carbon Fiber Net)
    {
      const RA = (REGS[e.n] || {}).applied,
        need = Math.max(r.escNeed | 0, RA && typeof RA.escNeed === "function" ? RA.escNeed(ST, r) | 0 : 1); // r.escNeed: Collars (The Art of War)
      if (t >= str && need > 1) {
        if (r.escTurn !== ST.cur.turn) {
          r.escTurn = ST.cur.turn;
          r.escHits = 0;
        }
        r.escHits++;
        if (r.escHits < need) {
          log(
            "Escape " + r.escHits + " of " + need + ": " + e.n,
            t + " ≥ " + str + ": " + (need - r.escHits) + " more this turn"
          );
          commit();
          return;
        }
      }
    }
    if (t >= str) {
      r.locked = false;
      if (e.s === "Restraints") {
        ST.peApplied.splice(+el.dataset.j, 1);
        peEvent(ST, r, "removed");
        log(
          "Escaped " + e.n,
          t +
            " ≥ " +
            str +
            ": removed (no AP needed)" +
            // applied.escGone: always Destroyed by a Successful Escape (Hardening Glue), not left on the ground
            (((REGS[e.n] || {}).applied || {}).escGone ? " · destroyed" : peOffPick(ST, r)) +
            (ST.bound[r.part] ? ". Untick Bound on " + r.part + " if nothing else holds it" : "")
        );
      } else {
        r.dis = true;
        log("Escaped " + e.n, t + " ≥ " + str + ": disabled; spend AP to unequip it");
      }
    } else {
      const x = peEvent(ST, r, "escapeFail");
      log("Failed to escape " + e.n, t + " < " + str + (x ? " · " + x : ""));
    }
    commit();
  },
  gemXfer(el) {
    const o = ST.chars[+el.dataset.i];
    const g = gemState(ST);
    if (!g) return;
    const amt = +(($("#gemAmt-" + el.dataset.i) || {}).value || 0);
    if (g.A.od <= 0) {
      note("The gemstone's OD is 0: it holds no Mana.");
      return;
    }
    if (el.dataset.d === "out") {
      const n = Math.min(amt || g.A.mm | 0, g.A.mm | 0);
      g.A.mm -= n;
      ST.cur.mm += n;
      log("Gemstone Mana absorbed", "+" + n + " Mana (0 AP)");
    } else {
      if (!regRule(ST, "gemTransfer")) {
        note("Only characters with Energy Blast or Dedicated Warrior can transfer Mana into their gemstone.");
        return;
      }
      const n = Math.min(amt, ST.cur.mm, g.S.mm - (g.A.mm | 0));
      if (n <= 0) return;
      ST.cur.mm -= n;
      g.A.mm = (g.A.mm | 0) + n;
      if (ST.cur.ap > 0) ST.cur.ap--;
      log("Mana transferred to gemstone", n + " Mana · −1 AP");
    }
    commit();
  },
  gemOD(el) {
    const g = gemState(ST);
    if (!g) return;
    const amt = +(($("#gemAmt-" + el.dataset.i) || {}).value || 0);
    if (!amt) return;
    const b = g.A.od;
    g.A.od = Math.max(0, b - amt);
    if (!g.A.od) g.A.mm = 0;
    log("Gemstone damaged", "OD " + b + "→" + g.A.od + (g.A.od ? "" : " · Mana, MR and damage bonus lost"));
    commit();
  },
  gemFull() {
    const g = gemState(ST);
    if (!g) return;
    g.A.od = g.S.od;
    g.A.mm = g.S.mm;
    log("Gemstone restored", "OD " + g.S.od + " · Mana " + g.S.mm);
    commit();
  },
  gemLustNow() {
    gemLustPrompt("manual check");
    commit();
  },
  rapeAdd(el) {
    const o = ST.chars[+el.dataset.i];
    const A = advOf(o, BYKEY[o.key]);
    (A.integ = A.integ || []).push({ key: "", part: "" });
    commit();
  },
  rapeRm(el) {
    const o = ST.chars[+el.dataset.i];
    const A = advOf(o, BYKEY[o.key]);
    (A.integ || []).splice(+el.dataset.j, 1);
    commit();
  },
  rapeHit() {
    const t = rapeDisrupt(ST);
    if (t) log("Propulsion disrupted", t);
    commit();
  }
});

function clothEnforce(i, why) {
  const c = ST.clothes[i];
  if (!c) return;
  {
    const no = c.eq !== false && clothDeny(ST, c);
    if (no) {
      c.eq = false;
      note(c.name + (why === "add" ? " was added but isn't worn: " : " can't be worn: ") + no + ".");
      return;
    }
  }
  const k = clothConflict(c, ST.clothes);
  if (!k) {
    const u = why === "wear" ? clothUnder(c, ST.clothes) : null,
      it =
        why === "wear" && !u
          ? Object.keys(c.parts || {})
              .map(p => wearItemOver(ST, p, WEAR_CLOTH[c.layer] ?? 9))
              .find(Boolean)
          : null;
    if (it) {
      c.eq = false;
      note("Can't wear " + c.name + " under " + itemName(it) + ": take it off first.");
    }
    if (u) {
      c.eq = false;
      note("Can't wear " + c.name + " under " + u.other.name + " (" + u.parts.join(", ") + "): take it off first.");
    }
    return;
  }
  c.eq = false;
  const slot = clothSlotName(c, k.parts);
  note(
    (why === "add"
      ? c.name + " was added but isn't worn: "
      : why === "change"
        ? c.name + " was taken off: "
        : "Can't wear " + c.name + ": ") +
      k.other.name +
      " already occupies " +
      slot +
      ". Take it off first."
  );
}

Object.assign(
  ACT,
  ENC_ACT,
  REACT_ACT,
  COMPACT_ACT,
  ABIL_ACT,
  ITEM_ACT,
  PE_ACT,
  FX_ACT,
  SPEC_ACT,
  TRK_ACT,
  HOOK_ACT,
  BC_ACT
);
Object.assign(PROMPT_FN, EXTRA_PROMPT, {
  pePlace(a) {
    const T = tabOf(a.t),
      o = ST.items.find(x => x.id === a.id);
    if (!T || !o) {
      log("Place equipment", "no longer possible");
      return;
    }
    log("Place equipment", pePlaceOn(ST, T, o, a));
  }
});
Object.assign(PROMPT_FN, {
  willingEjac(cause) {
    ACT.ejaculate({ dataset: { k: "Willing", cause: cause | 0 } });
  },
  willingDelay() {
    ACT.delayEjac();
  },
  // Level Drain / Anima: the Special Status Effect picked (hooks.js specialPick)
  specPick(a) {
    const [id, n, src] = String(a).split("|"),
      t = tabOf(id);
    if (t) log(src || "Special Status Effect", specialSet(t, n));
  },
  ejacOutside(a) {
    const [id, c, legs, ov] = String(a).split("|"),
      t = tabOf(id);
    if (t) log("Ejaculation Outside", ejacOutsideOn(ST, t, +c || 0, legs === "legs", +ov || 1));
  },
  // a Challenge to a Threatened / Surrounded move: ST makes the Offensive Roll (k) at the mover; beating the Escape Roll, it lands
  // Successfully Targeted (no defence)
  moveChal(a) {
    const [id, k] = String(a).split("|"),
      m = tabOf(id),
      C = m && m.moveChal;
    if (!C || !C.asked.includes(TAB_ID(ST)) || C.done.includes(TAB_ID(ST))) return note("Nothing to Challenge.");
    if (C.made >= C.n) return note("Every Challenge allowed has been made.");
    const R = ST.roll,
      n0 = (m.incoming || []).length;
    Object.assign(R, { type: k, vs: id, vsPart: "Main Body", vsZone: R.vsZone || "P" });
    doCombatRoll();
    const P = (m.incoming || []).slice(n0).find(p => p.fromId === TAB_ID(ST));
    if (!P) return;
    C.made++;
    C.done.push(TAB_ID(ST));
    const won = m.id.type === "Enemy" ? C.esc > P.total : C.esc >= P.total;
    if (!won) {
      P.def = [];
      P.label += " (Challenge: Successfully Targeted)";
      C.beat.push(TAB_ID(ST));
    }
    log(
      "Challenge",
      RNAME[k] +
        " " +
        P.total +
        " vs Escape " +
        C.esc +
        (won ? ": held" : ": beaten") +
        (x => (x ? " · " + x : ""))(moveChalEnd(m))
    );
    commit();
  },
  moveChalNo(id) {
    const m = tabOf(id),
      C = m && m.moveChal;
    if (!C) return;
    if (!C.done.includes(TAB_ID(ST))) C.done.push(TAB_ID(ST));
    log("Challenge", "Let " + tabName(m) + " go" + (x => (x ? " · " + x : ""))(moveChalEnd(m)));
    commit();
  },
  goopRopeEsc() {
    log("Sticky Rope: Escape", goopRopeEscape(ST) || "no Rope stuck to them");
  },
  ejacFunnel(a) {
    const [id, ov] = String(a).split("|"),
      t = tabOf(id);
    if (t) log("Ejaculation into the Funnel Gag", ejacFunnel(ST, t, +ov || 1));
  }
});
Object.assign(PROMPT_FN, REACT_FN, {
  escAgain() {
    ST.cur.escArtistN = ST.cur.escArtist === ST.cur.turn ? (ST.cur.escArtistN | 0) + 1 : 1;
    ST.cur.escArtist = ST.cur.turn;
    ST.roll.type = "ESC";
    ST.roll._escAgain = 1;
    doCombatRoll();
    delete ST.roll._escAgain;
  }
});

Object.assign(ACT, EX_ACT, FILE_ACT, CARD_ACT, COMP_ACT, SYNC_ACT, OFFLIM_ACT);

Object.assign(ACT, POS_ACT, FORM_ACT, ELEV_ACT, DAZZ_ACT, TERR_ACT);

Object.assign(ACT, LAYOUT_ACT);

Object.assign(ACT, CLOTHAIM_ACT, {
  clothFit(el) {
    const c = ST.clothes[+el.dataset.i];
    if (!c) return;
    clothFit(ST, c, !!el.checked);
    log(
      c.name,
      (el.checked ? "modified for their limbs" : "back to Two Arms and Two Legs") +
        ": Total Max CD " +
        Object.keys(c.parts).reduce((a, p) => a + effMax(c, p), 0)
    );
    commit();
  },
  dispAll(el) {
    const c = ST.clothes[+el.dataset.i];
    if (!c) return;
    for (const p in c.parts) {
      if (el.checked) c.parts[p].disp = true;
      else delete c.parts[p].disp;
    }
    c.displaced = false;
    log(el.checked ? "Clothing displaced" : "Clothing put back", c.name);
    commit();
  }
});

Object.assign(ACT, HOLD_ACT, GEM_ACT, CLOTH_STORE_ACT, TENT_ACT);

Object.assign(ACT, {
  clearDmgMan() {
    DMG_MAN.forEach(k => delete ST.manual[k]);
    commit();
  }
});
