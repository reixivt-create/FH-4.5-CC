// a Sensitivity Roll; prompts made while it (or a follow-up from one of its prompts) runs are reactions (SENS_CTX, actions.js prompt_)
// an Orgasm's own effects on the active character: the Held items dropped and the Pleasure Reduction (on the Empath instead with Empathy Sponge)
function orgasmAfter(total) {
  const held = heldItems(),
    hn = held.map(o => o.label || BYKEY[o.key].n).join(", ");
  // Orgasm: drop the Held items; Orgasm Pleasure Reduction (Base Mechanics): "Once they reach 1000 PP, it will be reduced by 800"
  // on a Sensitivity Roll of 61 or Higher (this roll's PP already added). Automatic with Automation "Orgasms handle themselves",
  // otherwise a prompt
  const ppRed = total >= 61 && (ST.cur.pp | 0) >= 1000 && !ppKept(ST);
  if (auto("orgasmAuto")) {
    if (held.length) PROMPT_FN.dropHeld();
    if (ppRed) PROMPT_FN.ppMinus800();
    orgasmNotice(ST, "Orgasm (" + total + ")" + (held.length ? ": dropped " + hn : "") + (ppRed ? ", PP −800" : ""));
  } else {
    const btns = [];
    if (held.length && ppRed)
      btns.push({ label: "Drop held items and reduce PP by 800", fn: "orgasmBoth", cls: "primary" });
    if (held.length)
      btns.push({ label: "Drop held items" + (ppRed ? " only" : ""), fn: "dropHeld", cls: ppRed ? "" : "primary" });
    if (ppRed)
      btns.push({
        label: "Reduce PP by 800" + (held.length ? " only" : ""),
        fn: "ppMinus800",
        cls: held.length ? "" : "primary"
      });
    if (btns.length) {
      btns.push({ label: "Not now", fn: "none" });
      prompt_(
        "Orgasm (" + total + ")",
        (held.length ? "Drop all equipped Held items (" + hn + ")" : "") +
          (held.length && ppRed ? " and " : "") +
          (ppRed
            ? (held.length ? "reduce" : "Reduce") + " PP by 800 (1000 PP and a Sensitivity Roll of 61 or Higher)"
            : "") +
          ".",
        btns
      );
    }
    orgasmNotice(ST, "Orgasm (" + total + ")");
  }
}
function doSensRoll(extra, label) {
  // Stop a stale Breast or Nipple selection before rolling. GK
  if (!zoneAvailable(ST, ST.roll.zone || "P")) {
    delete ST.cur.sensAnima;
    note("This character has no Breasts.");
    return;
  }
  SENS_CTX++;
  try {
    return sensRollRaw(extra, label);
  } finally {
    SENS_CTX--;
  }
}
function sensRollRaw(extra, label) {
  const R = ST.roll,
    zone = R.zone || "P";
  const forcedBy = ST.cur.sensFrom;
  delete ST.cur.sensFrom;
  const nePl = ST.cur.sensNe ?? (label ? "" : R.nePl); // Strange Sensitivity's place: the attacker's, or picked for one's own roll
  delete ST.cur.sensNe;
  const trigTop = ST.cur.sensTop; // the Roll that Triggered it was in the opponent's Top 20 % (1 / 0; unset: not known)
  delete ST.cur.sensTop;
  const trigPct = ST.cur.sensPct; // its raw roll ÷ its dice (unset: not known): Forced Direct's Top 20 ~ 100 %
  delete ST.cur.sensPct;
  const animaX = ST.cur.sensAnima | 0; // 3: Murmur's Tripled Damage
  const anima = !!ST.cur.sensAnima; // set by an Anima Imbued action (encounter.js): its Sexual Damage cuts Max HP
  delete ST.cur.sensAnima;
  const ct = auto("corrTrack");
  if (forcedBy && ct) ST.cur.lastSensFrom = forcedBy; // an opponent's roll (encounter.js incAccept)
  {
    const sk = bcSensSkip(label);
    if (sk) {
      R.lastS = { total: 0, calc: sk, dmg: 0 };
      log("Poise", sk);
      return;
    }
  }
  const dice = R.sovr ? +R.sovrD || 1 : C.dice.SEN;
  const raw = eliBest(ST, R.best2 ? Math.max(rnd(dice), rnd(dice)) : rnd(dice), dice, 1), // Eligos: the lower of two
    nat = raw === 100 && dice >= 100;
  delete R.best2;
  const sa = C.sen.SEN,
    sz = C.sen[SENKEY[zone]] || { add: 0, list: [] };
  const factor = sa.factor;
  const cp =
    R.cloth === "auto"
      ? nePlaceOf(ST, zone, nePl)
        ? nePlaceCloth(C, nePl)
        : clothPenaltyFor(C, zone)
      : { v: +R.cloth, txt: "manual" };
  // Corruption spent on this Sensitivity Roll (with the character's own sign: Negative Corruption lowers it)
  const corr = sensCorr(R);
  if (R.corr2) {
    ST.cur.corrSpent = (ST.cur.corrSpent | 0) + Math.abs(corr);
    R.corr2 = 0;
  }
  const hyp = nePlaceOf(ST, zone, nePl) ? nePlaceOf(ST, zone, nePl)[3] | 0 : 0; // Hyper Sensitive Body: that Body Part's Additive Modifier
  const sit = (+R.sit2 || 0) + corr + hyp,
    ex = extra || 0;
  const nn = ST.cur.noNegSens;
  delete ST.cur.noNegSens;
  const pos = L => L.filter(c => c.op === "+" && +c.v > 0).reduce((a, c) => a + +c.v, 0);
  let total = nn
    ? Math.max(
        1,
        fl(raw * Math.max(1, factor)) + pos(sa.list) + pos(sz.list) + Math.max(0, cp.v) + Math.max(0, sit) + ex
      )
    : Math.max(1, fl(raw * factor) + sa.add + sz.add + cp.v + sit + ex);
  if (ST.cur.sensFixed) total = ST.cur.sensFixed;
  total = oriasTake(ST, "SEN") || total; // Orias: the chosen Strength
  // Composure: at Negative PP no Sensitivity Roll is made: anything that could trigger one gives the 1 Result
  const composed = (ST.cur.pp | 0) < 0 && regRule(ST, "negativePP");
  if (composed) total = 1;
  if (ST.cur.sensCut) {
    total = Math.max(1, fl(total * (1 - ST.cur.sensCut)));
    delete ST.cur.sensCut;
  }
  const b = band(total);
  const hole = holeFor(zone),
    penAt = R.penAt, // the Stage of the Cock inside a linked Voodoo Onahole counts in place of their own
    stg = penAt != null ? penAt : hole ? Math.max(ST.pen[hole] | 0, devourStage(ST, hole)) : 0, // Vore-ior / Unbirth: the Devour stage counts
    pm = hole === "Nipples" ? NIP_PEN_MULT[stg] : PEN_MULT[stg];
  let ppF = C.pp[zone] ? C.pp[zone].f : 1;
  const ppNotes = [];
  const mainDead = C.parts.some(p => p.n === "Main Body") && C.hpOf("Main Body") <= 0 && ST.id.type === "Heroine";
  if (mainDead) {
    ppF = ppF > 1 ? ppF + 2 : 2;
    ppNotes.push("Main Body 0 HP: PP gained ×2");
  }
  const sexX = C.flags.sexX || 1;
  const numbE = fxFlag(ST, "numb");
  const ignore = superActive() || !!numbE;
  // Don't Feel A Thing: the Additional Effects are held back with the damage, applied when the Spell ends (effects.js numbRelease)
  const hold = numbE && !superActive() ? numbE : null;
  const holdFx = x => {
    hold.deferred = hold.deferred || { hp: 0, mm: 0 };
    (hold.deferred.fx = hold.deferred.fx || []).push(x);
  };
  const addS = n => (hold ? holdFx({ s: n }) : addStatus(n)),
    promptS = (a, b, c) => (hold ? holdFx({ p: [a, b, c] }) : prompt_(a, b, c));
  const genit = ST.id.genitals;
  let row,
    chart = "General",
    mana = 0,
    effect = "";
  if (total <= 50) {
    row = GEN_CHART.find(r => total <= r[0]);
    mana = row[2];
    effect = row[3];
  } else if (zone === "CK" || genit === "Cock") {
    row = COCK_CHART.find(r => total <= r[0]);
    chart = "Cock";
    mana = 0;
    effect = row[3] + " · if ejaculating: Mana −" + row[2] + " · " + row[4];
  } else {
    row = PUSSY_CHART.find(r => total <= r[0]);
    chart = "Pussy";
    mana = row[2];
    effect = row[3];
  }
  const bcMid = bcSensMid(total, zone, chart, label);
  if (!(zone === "N" || zone === "CT")) delete ST.cur.bloomX;
  let pp =
    ST.cur.sensNoPP || fxFlag(ST, "noPPGain") // Paroxetine: Prevent PP Gain
      ? 0
      : fl(
          pleasureOf(ST, zone, b, nePl) *
            ppF *
            pm *
            (+R.ppMult || 1) *
            sexX *
            (ST.cur.sensMul ?? 1) *
            (ST.cur.ppX || 1) *
            (fxFlag(ST, "ppX2") ? 2 : 1) *
            (fxFlag(ST, "ppGainX") ? fxFlag(ST, "ppGainX").flags.ppGainX : 1) // Leave Luck To The Heavens 38–40
        );
  // Reckless Desire (Pussy) / Drill Bit (Cock): Damage and Mana Loss from that zone's Sensitivity Rolls doubled
  const zoneX = (zone === "P" && C.flags.pussyDmgX) || (zone === "CK" && C.flags.cockDmgX) ? 2 : 1;
  let manaLoss = fl(mana * pm * sexX * zoneX);
  if (zone === "P") manaLoss = fl(manaLoss * fertX(ST)); // Zepar
  let dmg = SEXDMG[b] * pm * sexX;
  if (C.flags.sensDmgHalf) dmg = fl(dmg / 2);
  if (C.flags.dmgTakenHalf) dmg = fl(dmg / 2);
  if (C.flags.dmgTakenX) dmg *= 2;
  if (fxFlag(ST, "tcSens")) {
    dmg *= 2; // Parasitization Stage 1: Damage and Mana Loss from Sensitivity Rolls are Doubled
    manaLoss *= 2;
  }
  dmg *= zoneX;
  dmg *= (ST.cur.sensMul ?? 1) * (ST.cur.sexDmgX ?? 1);
  // Profane: Pained Existence (HP damage ×2) and Cracked Basin (Mana lost ×2), each pick
  dmg = fl(dmg * blessedF(ST, "Pained Existence"));
  manaLoss = fl(manaLoss * blessedF(ST, "Cracked Basin"));
  delete ST.cur.sensMul;
  delete ST.cur.sexDmgX;
  delete ST.cur.ppX;
  manaLoss *= ST.cur.manaX ?? 1;
  delete ST.cur.manaX;
  const hsDmg = dmg,
    hsMana = manaLoss; // a Healslut's reward (before Lewd Healing turns them into healing)
  const lewdHeal = !!ST.cur.lewdHeal;
  let healTxt = "";
  if (ST.cur.lewdHeal) {
    delete ST.cur.lewdHeal;
    const mp = C.parts.find(p => p.n === "Main Body") ? "Main Body" : "Head",
      lx = tcForm(ST, "Healslut") ? 20 : 10, // "x 10 (Increased To 20 With Healslut)"
      hx = fl(lx * dmg * blessedF(ST, "Loved Existence")),
      mx = fl(lx * manaLoss * blessedF(ST, "Overflowing Fountain"));
    ST.hp[mp] = Math.min(C.maxOf(mp), C.hpOf(mp) + hx);
    ST.cur.mm = Math.min(C.stats.MM, ST.cur.mm + mx);
    healTxt = "Lewd Healing: +" + hx + " HP, +" + mx + " Mana instead of damage (×" + lx + ")";
    {
      const i = ST.status.findIndex(x => (STATUS[x.name] || {}).t === "Physical");
      if (i >= 0) healTxt += ", " + ST.status.splice(i, 1)[0].name + " removed";
    }
    dmg = 0;
    manaLoss = 0;
  }
  let numbTxt = "";
  if (fxFlag(ST, "numb")) {
    numbTxt = fxNumb(manaLoss, dmg);
  }
  if (ignore) {
    manaLoss = 0;
    dmg = 0;
  }
  const applied = [];
  if (numbTxt) applied.push(numbTxt);
  if (healTxt) applied.push(healTxt);
  if (!ignore) {
    const hs = tcHealslut(ST, forcedBy, hsDmg, hsMana); // Healslut (reg/toolconv.js)
    if (hs) applied.push(hs);
  }
  {
    const wt = tcWarTrophy(ST, forcedBy, total); // War Trophy: a Spell up to the Tier this roll reached
    if (wt) applied.push(wt);
    const ec = tcSSDEcho(ST, forcedBy, dmg); // a Willing Sentient Sex Doll
    if (ec) applied.push(ec);
  }
  {
    const so = sensOrgasm(total);
    if (so) applied.push(so);
  }
  if (auto("sensPP")) {
    const before = ST.cur.pp;
    ST.cur.pp = Math.min(C.ppMax, ST.cur.pp + pp);
    applied.push("PP " + before + "→" + ST.cur.pp);
    if (ct && ST.cur.pp >= 1000) ST.cur.hit1000 = 1;
    if (ct && forcedBy && ST.cur.pp > before) {
      ST.cur.forcedPP = (ST.cur.forcedPP | 0) + (ST.cur.pp - before);
      while (ST.cur.forcedPP >= 200) {
        ST.cur.forcedPP -= 200;
        const c = corrEvent(ST, 1, "200 PP forced by an opponent", "corrPP");
        if (c) applied.push(c.slice(3));
      }
    }
  }
  if (auto("sensMana") && manaLoss) {
    const left = gemDrain(manaLoss);
    ST.cur.mm = Math.max(0, ST.cur.mm - left);
    applied.push("Mana −" + manaLoss + (left < manaLoss ? " (" + (manaLoss - left) + " from the Gemstone)" : ""));
  }
  if ((zone === "B" || zone === "N") && !ignore) {
    const ls = lactSpray(ST, C);
    if (ls) applied.push(ls);
  } else {
    delete ST.cur.lactX;
    delete ST.cur.mjX;
  }
  if (animaX > 1 && dmg) {
    dmg *= animaX;
    applied.push("Murmur: Damage ×" + animaX);
  }
  const gab = auto("sensDmg") && dmg ? gemAbsorb(dmg, zone) : null;
  if (gab) {
    applied.push(gab);
    dmg = 0;
  }
  if (auto("sensDmg") && dmg) {
    const mp = C.parts.find(p => p.n === "Main Body") ? "Main Body" : "Head";
    // Sanctified: Noble Sacrifice: Sexual Damage to the body part goes to the item
    const ns = nobleSacrifice(ST, mp, dmg);
    if (ns[1]) applied.push(ns[1]);
    dmg = ns[0];
  }
  if (auto("sensDmg") && dmg) {
    const mp = C.parts.find(p => p.n === "Main Body") ? "Main Body" : "Head";
    // Anima (Magic, Damage): "both directly from Attacks and Sensitivity Rolls … reduce the Total Max HP they have for that Body
    // Part": the Max drops by the Damage and HP only down to the new Max (as more.js does for Attacks); animaHit pays it another way
    const at = anima ? (REG_N && regFirst("animaHit", ST, dmg, mp)) || "" : "";
    if (anima && !at) {
      const nm = Math.max(1, C.maxOf(mp) - dmg);
      (ST.hpMax = ST.hpMax || {})[mp] = nm;
      ST.hp[mp] = Math.min(C.hpOf(mp), nm);
      (ST.cur.animaLoss = ST.cur.animaLoss || {})[mp] = (ST.cur.animaLoss[mp] | 0) + dmg;
      applied.push("Anima: Max HP of " + mp + " −" + dmg);
    } else {
      ST.hp[mp] = Math.max(0, C.hpOf(mp) - dmg);
      applied.push(mp + " −" + dmg + " HP" + (at ? " · " + at.replace(/ · $/, "") : ""));
    }
    if (ct) ST.cur.sexHit = 1;
  }
  ST.cur.sensThisTurn++;
  // temporary penalties & prompts
  const T = (name, mods, o) => {
    mods = bcPenalty(mods, total);
    if (lewdHeal && mods)
      mods = Object.fromEntries(Object.entries(mods).map(([k, v]) => [k, typeof v === "number" && v < 0 ? -v : v])); // Lewd Healing: subtractive modifiers become additive
    if (mods && auto("sensTemp") && (!ignore || hold)) {
      const x = Object.assign({ id: uid(), name, src: "Sensitivity " + total, mods, fromSens: 1 }, o);
      if (hold) holdFx({ temp: x });
      else ST.temps.push(x);
    }
  };
  const name = row[1];
  consumeNext(["SEN"].concat(Object.values(SENKEY)));
  if (nat) {
    addStatus("Surrender");
    if (auto("sensMana")) ST.cur.mm = 0;
    prompt_(
      "Surrender",
      "Natural 100! The character becomes an obedient slave (Mana −9999) until a Resistance Roll of 90+.",
      [{ label: "Roll Resistance (90+)", fn: "resist90" }]
    );
  }
  if (chart === "General") {
    if (total >= 36 && total <= 40) T(name, { SEN: 5 }, { next: true });
    if (total >= 41 && total <= 45) T(name, { SEN: 10 }, { next: true });
    if (total >= 46) T(name, { SEN: 15 }, { next: true });
  }
  if (chart === "Pussy" && (!ignore || hold) && !bcWombHold(name, total)) {
    if (name === "Intense Orgasm") T(name, { C5: -5 }, { turns: 1 });
    if (name === "Full Body Orgasm") T(name, { C5: -15 }, { turns: 1 });
    if (name === "Ahegao") addS("Ahegao");
    if (name === "Mindbreak") {
      addS("Mindbreak");
      mindbreakNeed(ST, 50);
    }
    if (name === "Orgasm")
      promptS("Orgasm", "Roll another Sensitivity dice.", [{ label: "Roll follow-up", fn: "sensAgain", cls: "alt" }]);
    if (name === "Multiple Orgasms")
      promptS("Multiple Orgasms", "Roll three Sensitivity dice with a −10 modifier.", [
        { label: "Roll 3 × (−10)", fn: "sensThree", cls: "alt" }
      ]);
    if (name === "Squirting Orgasm")
      promptS("Squirting Orgasm", "Roll a d50: the number is extra Mana lost.", [
        { label: "Roll d50 Mana loss", fn: "squirt", cls: "alt" }
      ]);
    if (/Convulsions|Contraction/.test(name)) effect += " (note for the opponent)";
  }
  if (chart === "Cock" && !ignore && !(violateEjacOnly(ST) && ST.roll.src !== "Violate")) {
    if (
      (ST.cur.pp >= 400 || zone === "CK") &&
      !ejacAuto(zone === "CK" ? COCK_CHART.indexOf(row) : -1, trigTop, trigPct)
    )
      prompt_(
        "Ejaculation check",
        (zone === "CK"
          ? "Forced Direct: ejaculates if the opponent's roll was in the " +
            quickShotRow(COCK_CHART.indexOf(row))[3] +
            (regRule(ST, "quickShot") ? " (Quick Shot)" : "") +
            (ST.ejac.bonus ? " (+" + ST.ejac.bonus + "% from earlier failures)" : "") +
            ejacHoleNote(ST)
          : "Forced Indirect: ejaculates if the triggering roll was in the opponent's top 20%") +
          ". Did they ejaculate?",
        [
          { label: "Ejaculated", fn: "ejacForced", arg: zone === "CK" ? COCK_CHART.indexOf(row) : -1, cls: "primary" },
          { label: "No ejaculation", fn: "ejacNo", arg: zone === "CK" ? COCK_CHART.indexOf(row) : -1 }
        ]
      );
  }
  if (genit === "Both" && chart === "Pussy" && ST.cur.pp >= 400 && !ignore && !ejacAuto(-1, trigTop, trigPct))
    prompt_(
      "Ejaculation check (Forced Indirect)",
      "51+ result not targeting the Cock: ejaculates if the triggering roll was in the opponent's top 20%.",
      [
        { label: "Ejaculated", fn: "ejacForced", arg: -1, cls: "primary" },
        { label: "No", fn: "ejacNo", arg: -1 }
      ]
    );
  // Don't Feel A Thing: its 20th Sensitivity Roll ends it, that roll's results held with the rest
  if (hold && (hold.count | 0) >= 20 && fxList(ST).includes(hold))
    applied.push(numbEnd(ST, hold, "20 Sensitivity Rolls"));
  if (total >= 56 && chart !== "Cock") {
    ST.orgasms++;
    if (REG_N) applied.push(...regFire("orgasmed", ST).filter(x => typeof x === "string"));
    if (ct) ST.cur.orgBattle = 1;
    {
      const sb = sustainBreak(ST, "Orgasm");
    }
    if (ct && forcedBy) {
      const c =
        corrEvent(ST, 1, "forced to Orgasm", "corrForced") +
        corrEvent(tabOf(forcedBy), 1, "forced " + tabName(ST) + " to Orgasm", "corrForcing");
      if (c) applied.push(c.slice(3));
    }
    if (empathOf(ST))
      ST.cur._ogTot = total; // Empathy Sponge: tpSensPost gives these to the Empath
    else orgasmAfter(total);
  }
  // Action Negation: the Second or any later Sensitivity Roll in the Turn at 26 Or Higher Disables Neutral Actions for 1 Turn, the
  // Fourth or later at 51 Or Higher Offensive Actions (neutralOff reads noNeutral; the Offensive Rolls are a dis list). Automation:
  // actionNeg (off: only noted on the roll)
  const an = auto("actionNeg") && !ignore;
  if (ST.cur.sensThisTurn >= 2 && total >= 26 && !ignore) {
    if (an && !fxNamed(ST, "Action Negation: Neutral"))
      addEffect(ST, {
        name: "Action Negation: Neutral",
        src: "Sensitivity " + total,
        turns: 1,
        flags: { noNeutral: 1 },
        note: "Neutral Actions Disabled for 1 Turn"
      });
    effect += " · Neutral Actions disabled 1 turn";
  }
  if (ST.cur.sensThisTurn >= 4 && total >= 51 && !ignore) {
    if (an && !fxNamed(ST, "Action Negation: Offensive"))
      addEffect(ST, {
        name: "Action Negation: Offensive",
        src: "Sensitivity " + total,
        turns: 1,
        dis: OFFR.slice(),
        note: "Offensive Actions Disabled for 1 Turn"
      });
    effect += " · Offensive Actions disabled 1 turn";
  }
  delete ST.cur.bloomX;
  delete ST.cur.barPenX;
  if (bcMid) effect += " · " + bcMid;
  {
    const bp = bcSensPost(total, chart, label);
    if (bp) effect += " · " + bp;
  }
  const calc = `d${dice} → ${raw}${factor !== 1 ? " " + factorTxt(factor) + " = " + fl(raw * factor) : ""}${sa.add ? "  " + sgn(sa.add) + " SEN" : ""}${sz.add ? "  " + sgn(sz.add) + " " + ZONENAME[zone] : ""}${cp.v ? "  " + sgn(cp.v) + " clothing" : ""}${sit - corr ? "  " + sgn(sit - corr) + " situational" : ""}${corr ? "  " + sgn(corr) + " Corruption" : ""}${ex ? "  " + sgn(ex) + " " + (label || "extra") : ""} = ${total}${nat ? " (NATURAL 100)" : ""}
${chart} chart ${total > 50 ? "(51+)" : ""}: ${name}${effect ? " — " + effect : ""}
PP:   ${pleasureOf(ST, zone, b, nePl)} (${ZONENAME[zone] || zone} band ${["1–10", "11–25", "26–50", "51–75", "76+"][b]})${ppF !== 1 ? " ×" + ppF + " PP mods" : ""}${pm !== 1 ? " ×" + pm + " " + hole + " stage " + stg : ""}${(+R.ppMult || 1) !== 1 ? " ×" + R.ppMult + " mult" : ""}${sexX !== 1 ? " ×" + sexX : ""} = +${pp}
Mana: −${manaLoss}${pm !== 1 && mana ? " (×" + pm + " " + hole + " stage)" : ""}   Damage: ${dmg}${pm !== 1 && dmg ? " (×" + pm + " " + hole + " stage)" : ""}${ignore ? " (ignored: Super Mode / Heart Knight)" : ""}
${applied.length ? "Applied: " + applied.join(" · ") : "(nothing auto-applied)"}`;
  R.lastS = { total, calc, zone, dmg }; // dmg: the Sexual Damage this roll dealt (Milk Drink, Hold It In)
  R.lastS.summary = rollSummary({
    title: "Sensitivity Roll · " + (ZONENAME[zone] || zone) + (label ? " (" + label + ")" : ""),
    dice,
    raw,
    flat: sa.list
      .concat(sz.list)
      .filter(c => c.op === "+" && c.v)
      .map(c => c.src + " " + sgn(c.v))
      .concat(
        cp.v ? ["Clothing (" + cp.txt + ") " + sgn(cp.v)] : [],
        sit ? ["Situational " + sgn(sit)] : [],
        ex ? [(label || "Extra") + " " + sgn(ex)] : []
      ),
    flatTotal: sa.add + sz.add + cp.v + sit + ex,
    mult: sa.list
      .concat(sz.list)
      .filter(c => c.op !== "+")
      .map(c => c.src + " " + (c.op === "*" ? "×" + c.v : "÷" + c.v)),
    factor,
    total,
    extra: [
      chart + " chart: " + name,
      "+" + pp + " PP",
      "−" + manaLoss + " Mana",
      dmg ? dmg + " damage" : "",
      nat ? "NATURAL 100" : ""
    ]
      .filter(Boolean)
      .join(" · ")
  });
  log(
    "Sensitivity · " + (ZONENAME[zone] || zone) + (label ? " (" + label + ")" : ""),
    `d${dice}=${raw} → ${total} ${name} · +${pp} PP${sensX(pp, pleasureOf(ST, zone, b, nePl))}, −${manaLoss} MM${sensX(manaLoss, mana)}, −${dmg} HP${sensX(dmg, SEXDMG[b])}${nat ? " · NATURAL 100" : ""}`,
    [
      rollBreakdown(sa.list),
      rollBreakdown(sz.list),
      cp.v ? sgn(cp.v) + " " + cp.txt : "",
      sit - corr ? sgn(sit - corr) + " situational" : "",
      corr ? sgn(corr) + " Corruption spent" : "",
      ex ? sgn(ex) + " " + (label || "") : "",
      pm !== 1 ? hole + " Stage " + stg + ": PP, Mana loss and damage ×" + pm + "" : "",
      ppNotes.join(", "),
      (+R.ppMult || 1) !== 1 ? "PP multiplier: PP gained ×" + R.ppMult + "" : "",
      sexX !== 1 ? "PP, Mana loss and damage ×" + sexX + "" : "",
      R.sovr ? "dice override d" + dice : "dice " + C.dice.why.sen
    ]
      .filter(Boolean)
      .join("\n"),
    total >= 56 ? "orgasm" : ""
  );
  if (ST.log[0]) ST.log[0].rt = "SEN";
}
function superActive() {
  const o = ST.chars.find(o => BYKEY[o.key] && BYKEY[o.key].n === "Super Mode Transformation" && o.on !== false);
  if (o && (o.c || {})["Super Mode active (d100, ×2 rolls/BPD/SD/MR/AP)"]) return true;
  return !!fxFlag(ST, "sensIgnore"); // Heart Knight: Mana Loss, Damage and Additional Effects Ignored, PP still gained
}
function heldItems() {
  return ST.items.filter(o => o.eq && !o.dropped && BYKEY[o.key] && itemProps(BYKEY[o.key], o).held);
}
function addStatus(n, turns) {
  if (ST.status.some(s => s.name === n)) return;
  const d = STATUS[n];
  if (d && d.t === "Physical" && fxFlag(ST, "noPhysStatus")) {
    log("Mana Cocoon", n + " prevented");
    return;
  }
  statusHook(ST, n);
  if (n === "Bleed" && fxFlag(ST, "clot")) {
    log("Clot", "Bleed prevented");
    return;
  }
  if (d && d.t === "Special" && fxFlag(ST, "stillness")) {
    log("Stillness", n + " prevented");
    return;
  }
  // immune (Shining Spirit): never afflicted, so nothing Sustained breaks either
  if (d && d.t === "Special" && regRule(ST, "noSpecialStatus")) {
    log("Shining Spirit", n + " blocked (immune to Special Status Effects)");
    return;
  }
  sustainBreak(ST, "afflicted with " + n);
  ST.status.push({ name: n, turns: turns !== undefined ? turns : d && d.turns != null ? d.turns : null });
}
function climax() {
  const before = ST.cur.pp;
  ppCut(ST);
  ST.orgasms++;
  if (auto("corrTrack")) ST.cur.orgBattle = 1;
  const og = REG_N ? regFire("orgasmed", ST).filter(x => typeof x === "string") : [];
  orgasmNotice(ST, "Climax: PP " + before + " → " + ST.cur.pp + (og.length ? " · " + og.join(" · ") : ""));
  log(
    "Climax",
    "PP " + before + " → " + ST.cur.pp + " · Orgasm logged (#" + ST.orgasms + " this battle)",
    "",
    "orgasm"
  );
  const held = heldItems();
  prompt_(
    "Climax",
    "Orgasm logged. Drop all equipped Held items" +
      (held.length ? " (" + held.map(o => o.label || BYKEY[o.key].n).join(", ") + ")?" : "? (none equipped)"),
    held.length
      ? [
          { label: "Drop held items", fn: "dropHeld", cls: "primary" },
          { label: "Keep (GM ruling)", fn: "noop" }
        ]
      : []
  );
}
// Refractory Period after an Ejaculation: 1 turn, +1 for each owned entry with the rule refractoryPlus (they stack); none
// with noEjacDelay (Firehose)
// Overflow doubles the Refractory Period Penalty of the Balls Secondary Characteristics it lists (OVF, trackers.js)
const OVF_REFR = [
  "Extra Thick Load",
  "Aphrodisiac Cum",
  "Brainwashing Cum",
  "Invigorating Cum",
  "Purifying Cum",
  "Corrupting Cum"
];
const refractoryTurns = st =>
  regRule(st, "noEjacDelay")
    ? 0
    : 1 +
      regOwned(st)
        .filter(([, , R]) => R.rules && R.rules.refractoryPlus)
        .reduce((a, [, e]) => a + (OVF_REFR.includes(e.n) ? OVF : 1), 0);
// Base Mechanics, Refractory Period: "Characters cannot Ejaculate back to back … Ejaculation is Disabled for 1 Turn Every time
// they Ejaculate" (Forced or Willing): refused while it lasts. Ejaculating also drops any Willing Ejaculation chance still pending
function ejacRefused(st, what) {
  // R.A.P.E, Object: "Objects are incapable of Ejaculation"
  if (rapeIsObj(st)) {
    log("✕ " + what, "R.A.P.E in the shape of an Object: incapable of Ejaculation");
    return true;
  }
  // Blue Balled: "prevent a Near Opponent from Ejaculating anywhere but inside their Pussy"
  const bb = fxFlag(st, "blueBy"),
    B = bb && tabOf(bb.flags.blueBy);
  if (B && !((B.pen.Pussy | 0) > 0 && ((B.penBy || {}).Pussy || {}).by === TAB_ID(st))) {
    log("✕ " + what, "Blue Balled: they can only Ejaculate inside " + tabName(B) + "'s Pussy");
    return true;
  }
  if (!(st.ejac && st.ejac.refractory > 0)) return false;
  log("✕ " + what, "Refractory Period: Ejaculation is disabled for " + st.ejac.refractory + " more turn(s)");
  return true;
}
// Delays they may still use ("a Total of 3 Times before they inevitably blow their load"; Hold It In 6; Firehose and the like none)
const delaysLeft = st =>
  regRule(st, "noEjacDelay") || wornRule(st, "noEjacDelay")
    ? 0
    : Math.max(0, ejacDelayMax(st) - ((st.ejac && st.ejac.delays) | 0));
// "Once Delay is used, anything that can cause Ejaculation will Automatically Trigger it"
const ejacHeld = st => ((st.ejac && st.ejac.delays) | 0) > 0;
// anything that can Trigger Ejaculation happened this Turn (read by ejacCalm)
const ejacTrig = st => {
  st.cur._ejacT = st.cur.turn | 0;
};
// "The limit for Delay and chance for a Willing Ejaculation can be Reset if they manage to avoid anything that can Trigger
// Ejaculation for 2 Turns" (turn start, after the Turn counts up)
function ejacCalm(st) {
  if ((st.cur._ejacT | 0) > (st.cur.turn | 0)) st.cur._ejacT = st.cur.turn | 0; // a new battle counts its Turns from 1
  if (!ejacStale(st) || !(st.ejac.delays || st.ejac.bonus || st.ejac.consec)) return "";
  st.ejac.delays = 0;
  st.ejac.bonus = 0;
  st.ejac.consec = 0;
  delete st.cur.ejacRun;
  return "2 Turns without anything that can Trigger Ejaculation: Delays and Willing chance reset";
}
// two whole Turns have passed since the last trigger (a new battle restarts the count). A run of rolls on its own is only dropped when
// the next one would add to it (encounter.js willingChance)
const ejacStale = st => st.cur._ejacT != null && (st.cur.turn | 0) - st.cur._ejacT > 2;
const dropWilling = st => {
  st.prompts = (st.prompts || []).filter(p => p.kind !== "willing");
};
// A Forced Ejaculation's chance settled without asking (i: its Cock Chart row, −1 Forced Indirect; top: the triggering roll was in
// the opponent's Top 20 %): yes after a Delay, or for a top roll (every row's range holds the Top 20 %); no for a Forced Indirect
// whose roll wasn't, unless something could widen the range (a hole, a worn piece). "" = still to ask
// the Top … % of the opponent's roll that makes them Ejaculate: Forced Direct's row (Quick Shot: the next one's) and what earlier
// failures added, Forced Indirect's 20 %; both widened by a hole or a worn piece (ejacHoleNote)
function ejacPctOf(i) {
  const plus = (ejacHoleNote(ST).match(/\+(\d+)%/g) || []).reduce((a, x) => a + parseInt(x.slice(1), 10), 0);
  if (i < 0) return Math.min(100, 20 + plus);
  return Math.min(100, 20 * (COCK_CHART.indexOf(quickShotRow(i)) + 1) + ((ST.ejac && ST.ejac.bonus) | 0) + plus);
}
function ejacAuto(i, top, pct) {
  if (ST.ejac && ST.ejac.refractory > 0) return "";
  ejacTrig(ST);
  const held = ejacHeld(ST),
    need = ejacPctOf(i),
    hit = top || need >= 100 || (pct != null && pct > 1 - need / 100);
  if (held || hit) {
    const left = delaysLeft(ST);
    prompt_(
      "Ejaculation check",
      (held
        ? "Delay was used: anything that can cause Ejaculation Automatically Triggers it."
        : need >= 100
          ? "Their chance is 100%: they Ejaculate."
          : "The triggering roll was in the opponent's top " + (top ? 20 : need) + "%: they Ejaculate.") +
        (left ? " They can Delay it for 0 AP (" + left + " left)." : ""),
      [{ label: "Ejaculated", fn: "ejacForced", arg: i, cls: "primary" }].concat(
        left ? [{ label: "Delay (0 AP)", fn: "willingDelay" }] : []
      )
    );
    return "yes";
  }
  if (pct != null || (top === 0 && need <= 20)) {
    log(
      "No Ejaculation",
      (i < 0 ? "Forced Indirect" : "Forced Direct") + ": the triggering roll wasn't in the opponent's top " + need + "%"
    );
    if (i >= 0) PROMPT_FN.ejacNo(i); // "their Ejaculation Chance is Increased on the next attempt for both Forced Direct and Willing"
    return "no";
  }
  return "";
}
const PROMPT_FN = {
  // a Forced Activation's pick by the Character who Triggered it (reg/curse.js faChoose)
  faPick(a) {
    faPickRun(a);
  },
  noop() {},
  statusShake(a) {
    statusShake(a);
  },
  sensAgain() {
    doSensRoll(0, "Orgasm follow-up");
  },
  intSens(a) {
    sensAs(ST, (a && a.zone) || "P", 0, "Interrupted by " + ((a && a.by) || "their target"));
  },
  sensThree() {
    for (let i = 0; i < 3; i++) {
      compute_();
      doSensRoll(-10, "Multiple Orgasms " + (i + 1) + "/3");
    }
  },
  squirt() {
    const r = rnd(50);
    if (auto("sensMana")) ST.cur.mm = Math.max(0, ST.cur.mm - r);
    log("Squirting Orgasm", "d50 = " + r + " extra Mana lost" + (auto("sensMana") ? " (applied)" : ""));
  },
  dropHeld() {
    const h = heldItems();
    h.forEach(o => {
      if (splLinked(ST, o)) return void itemDrop(ST, o, "dropped"); // S.P.L.U.R.T: only Unequipped
      o.eq = false;
      o.dropped = true;
      itemEvent(ST, o, "dropped");
    });
    log("Dropped held items", h.map(o => o.label || BYKEY[o.key].n).join(", ") || "none");
  },
  ppMinus800() {
    const b = ST.cur.pp;
    ppCut(ST);
    log("Orgasm Pleasure Reduction", "PP " + b + " → " + ST.cur.pp);
  },
  orgasmBoth() {
    PROMPT_FN.dropHeld();
    PROMPT_FN.ppMinus800();
  },
  ejacForced(i) {
    if (ejacRefused(ST, "Forced Ejaculation")) return;
    dropWilling(ST);
    sustainBreak(ST, "Forced Ejaculation");
    if (auto("corrTrack")) ST.cur.orgBattle = 1;
    {
      const by = tabOf(ST.cur.lastSensFrom),
        c =
          corrEvent(ST, 1, "forced to Ejaculate", "corrForced") +
          (by && by !== ST ? corrEvent(by, 1, "forced " + tabName(ST) + " to Ejaculate", "corrForcing") : "");
      if (c) log("Corruption", c.slice(3));
    }
    const heldX = regRule(ST, "longEjacDelay") && (ST.ejac.delays | 0) > 3 ? 2 : 1;
    // Hold It In (user ruling 2026-11-24): past the 3rd Delay the Damage of the Sensitivity Roll that forced it is doubled too
    // Sizeable Package / Massive Gonads / Colossal Stones (flag ejacX): Double / Triple / Quadruple Mana Loss & Damage Upon
    // Forced Ejaculation: the Damage of the Sensitivity Roll that forced it is multiplied the same way (with Hold It In's ×2)
    const dmgX = (C.flags.ejacX || 1) * heldX;
    let heldD = 0;
    if (dmgX > 1 && auto("sensDmg")) {
      heldD = ((ST.roll.lastS || {}).dmg | 0) * (dmgX - 1);
      if (heldD) {
        const mp = C.parts.find(p => p.n === "Main Body") ? "Main Body" : "Head";
        ST.hp[mp] = Math.max(0, C.hpOf(mp) - heldD);
      }
    }
    {
      const ch = cumHook(ST);
      if (ch) log("Semen", ch.slice(3));
    }
    const row = i >= 0 ? COCK_CHART[i] : null;
    const mana = row ? quickShotRow(i)[2] : 100;
    if (auto("sensMana")) ST.cur.mm = Math.max(0, ST.cur.mm - bcEjacMana(ST, mana * (C.flags.ejacX || 1) * heldX));
    {
      const be = bcEjac(ST, true);
      if (be) log("Curses", be);
    }
    {
      const iv = invigCum(ST, true, mana * (C.flags.ejacX || 1));
      if (iv) log("Invigorating Cum", iv);
    }
    const b = ST.cur.pp;
    ppCut(ST);
    ST.ejac.refractory = Math.max(refractoryTurns(ST), ST.ejac.refrMin | 0);
    OVF = 1;
    delete ST.ejac.refrMin;
    ST.ejac.bonus = 0;
    ST.ejac.delays = 0;
    ST.orgasms++;
    if (row) {
      if (row[1] === "Ejaculation")
        ST.temps.push({ id: uid(), name: "Ejaculation", src: "Cock chart", mods: { C5: -15 }, turns: 1, fromSens: 1 });
      if (row[1] === "Exhausting Ejaculation")
        ST.temps.push({
          id: uid(),
          name: "Exhausting Ejaculation",
          src: "Cock chart",
          mods: { C5: -30 },
          turns: 1,
          fromSens: 1
        });
      if (row[1] === "Multiple Ejaculations")
        prompt_("Multiple Ejaculations", "Roll three Sensitivity dice with a −10 modifier.", [
          { label: "Roll 3 × (−10)", fn: "sensThree", cls: "alt" }
        ]);
      if (row[1] === "Ahegao") addStatus("Ahegao");
      if (row[1] === "Mindbreak") {
        addStatus("Mindbreak");
        mindbreakNeed(ST, 50);
      }
    } else
      ST.temps.push({
        id: uid(),
        name: "Forced Indirect Ejaculation",
        src: "Sensitivity",
        mods: { C5: -15 },
        turns: 1,
        fromSens: 1
      });
    log(
      "Forced Ejaculation",
      "Mana −" +
        mana * (C.flags.ejacX || 1) * heldX +
        (heldX > 1 ? " (held past 3 Delays: ×2" + (heldD ? ", +" + heldD + " Damage" : "") + ")" : "") +
        (heldX === 1 && heldD ? " (+" + heldD + " Damage: ×" + dmgX + ")" : "") +
        " · PP " +
        b +
        " → " +
        ST.cur.pp +
        " · Refractory " +
        ST.ejac.refractory +
        " turn(s)",
      "",
      "orgasm"
    );
    PROMPT_FN.askDrop();
  },
  ejacNo(i) {
    if (i >= 0 && i < 4) {
      ST.ejac.bonus = [20, 40, 60, 80][i];
      log("No ejaculation", "Ejaculation chance +" + ST.ejac.bonus + "% next attempt");
    }
  },
  askDrop() {
    const held = heldItems();
    if (held.length)
      prompt_("Ejaculation", "Drop all equipped Held items?", [
        { label: "Drop held items", fn: "dropHeld", cls: "primary" }
      ]);
  },
  resist90() {
    const r = rnd(100),
      tot = clamp(r + C.rolls.RES.add, 1, 100);
    log(
      "Resistance vs Surrender",
      "d100=" + r + " → " + tot + (tot >= 90 ? " · regains senses ✓" : " · still obedient"),
      rollBreakdown(C.rolls.RES.list)
    );
    if (tot >= 90) ST.status = ST.status.filter(s => s.name !== "Surrender");
  },
  chaOK() {
    log("Chastity Barrier held", "5 True Damage to the attacking body part / equipment");
  },
  chaFail() {
    const o = ST.chars.find(o => BYKEY[o.key] && BYKEY[o.key].n === "Chastity Barrier");
    if (o) {
      o.fails = (o.fails | 0) + 1;
      log(
        "Chastity Barrier degraded",
        o.fails >= 5
          ? "Destroyed after 5 failures"
          : "Fails: " + o.fails + " → d" + [100, 75, 50, 25, 10][o.fails] + " · repair cost " + o.fails * 100 + " Mana"
      );
    }
  },
  restHalf() {
    const b = restBirth("short"); // One-Off Threat: Automatically Give Birth
    if (b) return log("Short Rest", b);
    rest(0.5, "Short Rest (½)");
  },
  restQuarter() {
    rest(0.25, "Short Rest (¼)");
  },
  restNone() {
    log("Short Rest", "No recovery");
  },
  restRoll(n) {
    const r = rnd(n);
    if (r <= 2 && birthDue(ST) && !cyHoldBirth(ST)) {
      // Hostile Surroundings & Enemy Territory: "Give Birth if a 1 or 2 is Rolled"
      log(
        (n === 4 ? "Hostile Surroundings" : "Enemy Territory") + " rest roll",
        "d" + n + " = " + r + ": " + restBirth("short")
      );
      return;
    }
    // Alert: a Struggle Roll of 50+ ignores the Consequence (Dedicated Warrior ~Survival~: no roll needed)
    const alertDW = regRule(ST, "alert") && dwFor(ST, "alert");
    if (n !== 4 && r > 4 && regRule(ST, "alert") && (alertDW || rollCheck(ST, "STR", 50, "Alert"))) {
      log(
        "Alert",
        "Enemy Territory result " + r + " ignored (" + (alertDW ? "Dedicated Warrior" : "Struggle 50+") + ")"
      );
      rest(0.25, "Short Rest (¼)");
      commit();
      return;
    }
    const T =
      n === 4
        ? ["A peaceful Rest: half", "Too risky: quarter", "No time to Rest", "Enemy stumbles upon them: Battle!"]
        : [
            "Safe place: half",
            "Quick breather: quarter",
            "No opportunity to stop",
            "Immediately discovered: Battle!",
            "Opportunist Enemies: start Battle with two limbs Bound",
            "Sneaky Enemies start Battle with Stealth",
            "Aggressive Enemies: AP halved on first turn",
            "Prepared Enemies: +20 to their rolls this battle"
          ];
    log((n === 4 ? "Hostile Surroundings" : "Enemy Territory") + " rest roll", "d" + n + " = " + r + ": " + T[r - 1]);
    if (r === 1) rest(0.5, "Short Rest (½)");
    else if (r === 2) rest(0.25, "Short Rest (¼)");
    // 4: discovered (Enemy Territory) / stumbled upon (Hostile Surroundings): Characters are forced into a Battle
    if (ST.cur.repaired && r <= 2) ST.cur.repaired.danger = r; // the rest roll (Dedicated Warrior's Short Rest crafting: restCraft)
    if (r === 4 && !ST.cur.inBattle) ACT.startBattle();
    // Enemy Territory, 5–7: when the Battle starts, the Characters start with Two Limbs Bound (5) or Halved AP on their First Turn
    // (7); the Enemies start with Stealth (6) (ENC.terr: the result and who it is for, applied by terrStart)
    if (n !== 4 && r >= 5 && r <= 7)
      ENC.terr = {
        r,
        ids: TABS.filter(t => (r === 6) === (t.id.type === "Enemy")).map(TAB_ID)
      };
    // Enemy Territory, 8: Prepared Enemies: Enemy Offensive, Evasion, Escape, Struggle and Resistance +20 for the Remainder of the Battle
    if (n !== 4 && r === 8)
      TABS.filter(t => t.id.type === "Enemy").forEach(t =>
        addEffect(t, {
          name: "Prepared Enemies",
          src: "Enemy Territory",
          unique: 1,
          mods: { OFF: 20, EVA: 20, ESC: 20, STR: 20, RES: 20 },
          flags: { battleOnly: 1 },
          note: "+20 Offensive, Evasion, Escape, Struggle and Resistance for the Remainder of the Battle"
        })
      );
  }
};
let compute_ = () => {
  C = compute(ST);
};
function rest(f, label) {
  {
    const b = bcRestBlocked(ST);
    if (b) {
      log(label, b);
      return;
    }
  }
  // a Successful Short Rest (one that recovers HP or Mana): what needs one (Repair, Code Swap) can be used now
  if (!ST.cur.repaired) ST.cur.repaired = {};
  const pr = regRule(ST, "powerRest");
  const ff = pr ? 1 : f;
  // Sanctified: Loved Existence (HP recovered ×2) and Overflowing Fountain (Mana gained ×2), each pick
  const hf = blessedF(ST, "Loved Existence"),
    mf = blessedF(ST, "Overflowing Fountain");
  C.parts.forEach(p => {
    if (regRule(ST, "restNoHP") || C.cyber.parts.has(p.n) || (ST.cur.lasting || {})[p.n]) return; // Lasting Damage (Portal Slice): not restored by Resting
    const mx = C.maxOf(p.n);
    ST.hp[p.n] = Math.min(mx, C.hpOf(p.n) + fl(mx * ff * hf));
  });
  ST.cur.mm = Math.min(C.stats.MM, ST.cur.mm + fl(C.stats.MM * ff * mf));
  // Cool Down: −250 PP (Dedicated Warrior: −500); Power Rest with Dedicated Warrior also restores SP to Full
  const dwR = dwFor(ST, "powerRest"),
    cool = dwFor(ST, "coolDown") ? 500 : 250;
  if (regRule(ST, "coolDown")) ST.cur.pp = Math.max(0, ST.cur.pp - cool);
  if (pr && dwR) ST.cur.sp = C.stats.SP;
  log(
    label,
    (pr ? "Power Rest: full" : "Recovered " + Math.round(ff * 100) + "%") +
      " HP & Mana" +
      (pr && dwR ? " · SP full" : "") +
      (regRule(ST, "coolDown") ? " · Cool Down: PP −" + cool : "")
  );
  {
    const L = bcRest(ST, "short");
    if (L.length) log("Blessings & Curses", L.join(" · "));
  }
  // Chaste Blessings: Strength lowered by failed Resistance Rolls is Restored upon a Successful Short Rest (Long Rest: longRest)
  ST.bc.forEach(o => {
    if (BYKEY[o.key] && BYKEY[o.key].b === "Blessing") o.temp = o.str;
  });
}

function endTurn() {
  const s = C.stats;
  const notes = [];
  if (REG_N) regFire("turnEnd", ST, notes); // the end of their turn, before it advances (Sweet Suffocation)
  {
    const k = ST.cur.inBattle ? imbueRollKey() : null;
    if (k) {
      const d = imbueDue(k);
      if (d.L.length) {
        if (ST.cur.ap >= d.ap) notes.push("End of turn: " + imbuePay(d));
        else notes.push("Not enough AP left to Imbue " + d.L.join(", ") + " (" + d.ap + " AP)");
      }
    }
  }
  ST.cur.turn++;
  if (auto("turnOther")) {
    const ec = ejacCalm(ST);
    if (ec) notes.push(ec);
  }
  ST.cur.sensThisTurn = 0;
  ST.cur.discount = 0;
  // outside battle, Pleasure goes down 10 every Post (Base Mechanics, Pleasure Reduction)
  if (!ST.cur.inBattle && auto("turnOther") && (ST.cur.pp | 0) > 0 && !badgeOn(ST, "Hot & Bothered")) {
    const b = ST.cur.pp;
    ST.cur.pp = Math.max(0, b - 10);
    notes.push("Outside battle: PP " + b + " → " + ST.cur.pp);
  }
  {
    const cr = carryAP(ST);
    if (cr && auto("turnAP")) notes.push("Patience Is A Virtue: +" + cr + " AP carried");
    ST.cur.carry = cr;
  }
  {
    const ft = freeTurn(ST);
    if (ft) notes.push(ft);
  }
  if (auto("turnAP")) {
    ST.cur.ap = Math.max(0, s.AP + (ST.cur.carry | 0) - (ST.cur.apDebt | 0));
    if (ST.cur.apDebt) {
      notes.push("−" + ST.cur.apDebt + " AP spent in advance (" + DTF + ")");
      ST.cur.apDebt = 0;
    }
    // Baby Bump (Pregnancy Stage 4 / 5): "a Successful Dice Roll at the start of Every Turn or else suffer -1 Action (Stage 5: -2) …
    // a 2 Sided Dice. Must Roll a 1 to Succeed"; Mother Of A Thousand Young negates it (pregnancyFlip)
    const pg = ST.preg && ST.preg.stage;
    if (ST.cur.inBattle && (pg == 4 || pg == 5) && !regRule(ST, "pregnancyFlip")) {
      const r = rnd(2),
        n = pg == 5 ? 2 : 1;
      if (r === 2) ST.cur.ap = Math.max(0, ST.cur.ap - n);
      notes.push("Baby Bump: d2 = " + r + (r === 2 ? ", −" + n + " AP this turn" : ""));
    }
  }
  if (ST.cur.manaAura && auto("turnOther")) {
    const L = TABS.filter(
      t =>
        t !== ST &&
        (rangeBetween(ST, t) === "Near" || (regBoost(ST, "manaAuraFar") && rangeBetween(ST, t) === "Far")) &&
        isAlly(t, ST)
    );
    const each = ST.cur.manaAura;
    let given = 0;
    L.forEach(t => {
      const n = Math.min(each, manaHave(ST));
      if (n > 0) {
        manaSpend(ST, n);
        t.cur.mm += n * grantX(ST, t);
        given += n;
      }
    });
    if (L.length && ST.cur.ap > 0) ST.cur.ap--;
    notes.push("Mana Aura: " + given + " Mana to " + L.length + " ally/allies" + (L.length ? ", −1 AP" : ""));
  }
  const stunted = ST.status.some(x => x.name === "Stunted" || x.name === "Heartache"),
    dwL = regRule(ST, "dwUpgrades") && dwLockOf(ST), // MR locked in battle: nothing flips it
    burn = !dwL && ST.status.some(x => x.name === "Mana Burn");
  if (!auto("turnMR")) {
  } else if (fxFlag(ST, "noMR")) notes.push("No Mana Recovery (" + fxFlag(ST, "noMR").name + ")");
  else if (!dwL && fxFlag(ST, "mrDrain") && s.MR > 0) {
    // Virtual Illness on a Battery Bitch: "Their Positive MR is reversed, causing them to instead take a Mana Loss Once per Turn"
    const b = ST.cur.mm;
    ST.cur.mm = Math.max(0, b - s.MR);
    notes.push("Virus (Battery Bitch): Mana −" + (b - ST.cur.mm) + " instead of its Recovery");
  } else if (!stunted) {
    const before = ST.cur.mm;
    // Profane: Cracked Basin doubles Mana Burn's loss; Sanctified: Overflowing Fountain doubles the Mana recovered
    if (burn) ST.cur.mm = Math.max(0, ST.cur.mm - fl(Math.max(0, s.MR) * blessedF(ST, "Cracked Basin")));
    else {
      const g = fl(Math.max(0, s.MR - (ST.cur.mrDebtNext | 0)) * blessedF(ST, "Overflowing Fountain")),
        cap = Math.max(s.MM, ST.cur.mm),
        over = Math.max(0, ST.cur.mm + g - cap);
      ST.cur.mm = clamp(ST.cur.mm + g, 0, cap);
      if (over) gemOverflow(ST, over, notes);
    }
    notes.push("Mana " + before + "→" + ST.cur.mm + (burn ? " (Mana Burn)" : ""));
    if (s.HAIRMR && s.HAIRMM) ST.cur.hair = Math.min(s.HAIRMM, (ST.cur.hair | 0) + s.HAIRMR);
  } else notes.push("No Mana recovery (Stunted/Heartache)");
  gemTurn(notes);
  formTurn(ST, notes);
  const tick = a =>
    a.filter(x => {
      if (x.next || x.turns == null) return true;
      x.turns--;
      if (x.turns <= 0) {
        notes.push(x.name + " ended");
        return false;
      }
      return true;
    });
  if (auto("turnTimers")) tickEffects(ST, notes);
  if (ST.cur.rampage === ST.cur.turn - 1)
    addEffect(ST, {
      name: "Rampage: exhausted",
      src: "Rampage",
      turns: 1,
      mods: { "ESC/": 2, "STR/": 2 },
      note: "Escape and Struggle halved this turn"
    }); // Rampage's next turn
  fxTurnStart(ST, notes);
  auraTurnStart(ST, notes);
  bcTurnStart(ST, notes);
  moreTurnStart(ST, notes);
  techTurnStart(ST, notes);
  boostTurnStart(ST, notes);
  rewindSnap(ST);
  ST.items.forEach(o => {
    if (o.hidden === "cleavage" && isExposed(ST, "Chest")) {
      delete o.hidden;
      o.dropped = true;
      o.eq = false;
      itemEvent(ST, o, "dropped");
      notes.push(itemName(o) + " falls out of her cleavage");
    }
  });
  if (auto("turnOther") && ST.ejac.refractory > 0) ST.ejac.refractory--;
  if (auto("turnOther") && ST.preg.due > 0) {
    ST.preg.due--;
    if (!ST.preg.due) {
      delete ST.preg.due;
      ST.preg.stage = 1;
      ST.preg.turn = 0;
      if (!ST.status.some(s => s.name === "Pregnant")) ST.status.push({ name: "Pregnant", turns: null });
      notes.push("Pregnancy begins (stage 1)");
    } else notes.push("Impregnated: the pregnancy begins in " + ST.preg.due + " turn" + (ST.preg.due > 1 ? "s" : ""));
  } else if (auto("turnOther") && ST.preg.stage === "B" && !ST.preg.wait) {
    // "These Effects will last for Five Turns before disappearing"
    ST.preg.turn++;
    if (ST.preg.turn >= 5) {
      ST.preg.stage = 0;
      ST.preg.turn = 0;
      delete ST.preg.babies;
      ST.status = ST.status.filter(s => s.name !== "Pregnant");
      notes.push("The after-birth effects wear off");
    }
  } else if (auto("turnOther") && ST.preg.stage && ST.preg.stage !== "B") {
    ST.preg.turn++;
    const per = ST.preg.mode === "Slow" ? 20 : 2;
    const ns = Math.min(5, 1 + fl(ST.preg.turn / per));
    if (ns !== ST.preg.stage) {
      ST.preg.stage = ns;
      notes.push("Pregnancy stage " + ns);
      if (ns >= 4) lactCause(ST, "Pregnancy"); // Leaky Teats: the Breasts Lactate
    }
    if (birthDue(ST) && !ST.preg.delay)
      prompt_(
        "Birthing",
        "The pregnancy has reached its turn limit. Give birth now" +
          (ST.cur.inBattle ? ", or delay it until the battle is over and she takes a Long or Short Rest?" : "?"),
        [{ label: "Give birth", fn: "birth", cls: "primary" }].concat(
          ST.cur.inBattle ? [{ label: "Delay until a Rest", fn: "birthDelay" }] : []
        )
      );
  }
  if (auto("turnOther")) bleedTick(ST, notes);
  shakePrompts(ST);
  if (ST.status.some(x => x.name === "Mindbreak"))
    prompt_(
      "Mindbreak",
      "Make a Resistance Roll of " +
        mindbreakNeed(ST) +
        " or greater first (80 from the status, 50 from a Sensitivity result; −10 per failure).",
      [{ label: "Roll Resistance", fn: "mindbreakRoll", cls: "alt" }]
    );
  log("End of turn → Turn " + ST.cur.turn, notes.join(" · "));
}
// ---- Impregnation (Base Mechanics): "Every time a Womb is filled with Semen, there is a chance her belly will become swollen with
// children. In order to avoid Impregnation, she will need to make a Resistance Roll … Resistance Roll > or = Opponent Lewd or Violate
// Dice + (10 x Number of Consecutive Creampies During Battle)". The Opponent's side: their Violate Dice, their Lewd or Violate
// Impregnation Roll (IMPR: the Balls, Hyperspermia, Extra Thick Load …) and 10 per creampie this battle (cur.creampies, this one
// included). Her side: Resistance and the Womb's Impregnation Resistance (RES@IMP). "A Mana Barrier can be used to protect her womb
// … if an Opponent has reached Stage 6: Special - Cervix Penetration, a Mana Barrier cannot be used". Pregnancy "will begin Five
// Turns after the Character has become Impregnated" (preg.due)
function impregNeed(t, A) {
  const aC = computeFor(A);
  return (aC.dice.VIO || 100) + (aC.stats.IMPR | 0) + 10 * (t.cur.creampies | 0);
}
// why she can't be Impregnated now ("" = she can): already Pregnant (or due), the noPreg flag, a Sterile giver (rule sterile),
// and the records' pregBlock (Eggs inside her, Breedgasm's Pseudo-Pregnancy, Breedgasm resisted instead)
function impregWhy(t, A) {
  if (t.preg && (t.preg.stage || t.preg.due)) return "already Pregnant";
  if (computeFor(t).flags.noPreg) return "Impregnation is impossible for her";
  if (A && regRule(A, "sterile")) return tabName(A) + " can't Impregnate anyone";
  return (REG_N && regFirst("pregBlock", t, A)) || "";
}
const impregBarOK = t => (computeFor(t).dice.BAR | 0) > 0 && (t.pen.Pussy | 0) < 6;
// Semen inside her Pussy from A (cumHook): count the creampie, then the roll (her prompt) or the reason there is none
function impregCheck(t, A) {
  t.cur.creampies = (t.cur.creampies | 0) + 1;
  // Seedbed: "Any Character who Ejaculates inside her Pussy will immediately Impregnate her, placing her at Impregnation Stage 5"
  if (tcForm(t, "Seedbed")) {
    const w = impregWhy(t, A);
    if (w && !(w === "already Pregnant" && t.preg.stage !== "B")) return tabName(t) + ": no Impregnation (" + w + ")";
    if (fertX(t) < 1) return tabName(t) + ": no Impregnation (Zepar: Lowered Fertility)";
    const c = contraStop(t, A);
    return c ? tabName(t) + ": Impregnation " + c : tcSeedbed(t, A);
  }
  const why = impregWhy(t, A);
  if (why) return tabName(t) + ": no Impregnation (" + why + ")";
  const need = impregNeed(t, A),
    mark = pregSpellOn(t, A, "fertMark");
  // Fertilization Mark: "One Guaranteed Impregnation"
  if (mark) {
    removeEffect(mark[0], mark[1].id);
    return (
      tabName(t) +
      ": " +
      impregnate(t, tabName(mark[0]) + "'s Fertilization Mark: guaranteed", A) +
      " · the Mark is used up"
    );
  }
  if (fertX(t) < 1) return tabName(t) + ": no Impregnation (Zepar: Lowered Fertility)";
  if (fertX(t) > 1) return tabName(t) + ": " + impregnate(t, "Zepar: Heightened Fertility", A);
  // Deep Focus (Forced Activation): theirs and that of whoever they Ejaculate into is Disabled for 1 Turn
  if (fxFlag(t, "impNoRes") || (A && fxFlag(A, "impNoRes")))
    return tabName(t) + ": " + impregnate(t, "Deep Focus: Resistance against Impregnation disabled", A);
  if (regRule(t, "pregNoRes")) return tabName(t) + ": " + impregnate(t, "no Resistance Roll against Impregnation", A);
  (t.prompts = t.prompts || []).push({
    id: uid(),
    title: "Impregnation",
    text:
      "Semen from " +
      tabName(A) +
      " fills her Womb. A Resistance Roll of " +
      need +
      " or more avoids Impregnation" +
      (impregBarOK(t) ? " (or protect the Womb with a Mana Barrier)" : "") +
      ".",
    btns: [{ label: "Resistance Roll", fn: "impregRes", arg: { a: TAB_ID(A), need }, cls: "primary" }].concat(
      impregBarOK(t) ? [{ label: "Mana Barrier", fn: "impregBar", arg: { a: TAB_ID(A), need } }] : []
    )
  });
  return tabName(t) + ": Impregnation Resistance Roll needed (" + need + ")";
}
// A: who fills her Womb. Contraceptive Magic on either of them prevents it (flag contra: how many it still prevents)
function impregnate(t, why, A, tot) {
  const c = continenceStop(t, tot) || contraStop(t, A); // tot: the failed Resistance Roll's Result, when there was one
  if (c) return c + " (" + why + ")";
  statPreg(t);
  t.preg.due = 5;
  return "Impregnated (" + why + "): the pregnancy begins in 5 turns" + focusBreak(t, A) + mateBonds(t, A);
}
const pregSpellOn = (t, A, k) =>
  [t, A]
    .filter((x, i, L) => x && L.indexOf(x) === i)
    .map(x => [x, fxFlag(x, k)])
    .find(x => x[1]);
function contraStop(t, A) {
  const o = pregSpellOn(t, A, "contra");
  if (!o) return "";
  const [st, e] = o;
  e.flags.contra--;
  if (e.flags.contra > 0) {
    e.note =
      "Prevents the next Impregnation (given or received) after a Failed Resistance Roll; it is removed once used";
    return "prevented by " + tabName(st) + "'s Contraceptive Magic (one more)";
  }
  removeEffect(st, e.id);
  return "prevented by " + tabName(st) + "'s Contraceptive Magic, now used up";
}
// Fertilization Mark and Contraceptive Magic: cast on the other, "it will Remove" it "but must be Cast again to properly place its
// effect"; Contraceptive Magic Cast by a Holy Character and a Mark Cast by a Demonic one (flag sealed) "cannot be Removed", nor can
// the other be placed meanwhile. Returns why this cast isn't placed, or ""
function pregSpellClash(t, n) {
  const e = fxNamed(t, n);
  if (!e) return "";
  if (e.flags && e.flags.sealed) return n + " can't be removed: nothing placed";
  removeEffect(t, e.id);
  return n + " removed; cast again to place this one";
}
// her Resistance Roll against Impregnation: Resistance plus the Impregnation Resistance (RES@IMP)
function impregRes(t, need) {
  const sC = computeFor(t);
  const one = () =>
    fl(rnd(sC.dice.RES || 100) * ((sC.rolls.RES || {}).factor || 1)) +
    ((sC.rolls.RES || {}).add | 0) +
    (sC.g("RES", "IMP").add | 0);
  const L = Array.from({ length: 1 + pregExtra(t) }, one); // Clary Sage Oil: more Rolls, every one must Succeed
  const tot = Math.min(...L);
  return { ok: tot >= need, tot: L.length > 1 ? L.join(" / ") : tot };
}
PROMPT_FN.impregRes = a => {
  const A = tabOf(a.a);
  const r = impregRes(ST, a.need);
  if (r.ok) {
    const x = A && REG_N ? regJoin(" · ", regFire("pregResisted", ST, A)) : "";
    log("Impregnation", "Resistance " + r.tot + " vs " + a.need + ": avoided" + (x ? " · " + x : ""));
  } else
    log(
      "Impregnation",
      "Resistance " + r.tot + " vs " + a.need + ": " + impregnate(ST, "failed Resistance Roll", A, r.tot)
    );
};
// a Mana Barrier over the Womb: a Barrier Roll against the same number, paying the Barrier's Mana (the dice rolled) as any Barrier
PROMPT_FN.impregBar = a => {
  const sC = computeFor(ST);
  const raw = rnd(sC.dice.BAR || 100),
    tot = fl(raw * ((sC.rolls.BAR || {}).factor || 1)) + ((sC.rolls.BAR || {}).add | 0);
  const m = auto("barrierMana") ? manaAdj(raw, false) : 0;
  if (m) payMana(m);
  const ok = tot >= a.need;
  log(
    "Impregnation",
    "Mana Barrier " +
      tot +
      " vs " +
      a.need +
      " (−" +
      m +
      " Mana): " +
      (ok ? "the Womb is protected" : impregnate(ST, "the Barrier failed", tabOf(a.a), tot))
  );
};
// Birthing (Base Mechanics): "Once 100 (Slow) or 10 (Fast) Turns have passed, she will give Birth. If the Turn Limit has been
// reached during Battle, Birthing can be delayed until the Battle has concluded and they take a Long or Short Rest. Giving Birth
// during a Short Rest will prevent the Character from Recovering or using Any Survival Traits" (One-Off Threat: Automatically;
// Hostile Surroundings & Enemy Territory: on a 1 or 2 of the rest roll); "If Birthing is done outside Battle, these will take effect
// at the beginning of her Next Battle" (preg.wait: the After-Birth effects wait, startBattle starts them)
const birthDue = st =>
  !!(st.preg && st.preg.stage && st.preg.stage !== "B" && st.preg.turn >= (st.preg.mode === "Slow" ? 100 : 10));
PROMPT_FN.birthDelay = () => {
  ST.preg.delay = 1;
  log("Birthing", "Delayed until the battle is over and she takes a Long or Short Rest");
};
// a Rest with a Birth due: the Birth; on a Short Rest no Recovery (the caller skips it); returns the log text, or ""
function restBirth(kind) {
  if (!birthDue(ST)) return "";
  if (kind === "short" && cyHoldBirth(ST)) {
    ST.preg.delay = 1;
    log("Birthing", "Incubator: she doesn't give Birth during the Short Rest");
    return "";
  }
  PROMPT_FN.birth();
  return kind === "long"
    ? "She gives Birth during the Long Rest"
    : "She gives Birth during the Short Rest: no Recovery or Survival Traits";
}
// the After-Birth effects of a Birth outside Battle start with her next Battle
function birthWaitStart(st) {
  if (!(st.preg && st.preg.wait)) return "";
  delete st.preg.wait;
  st.preg.turn = 0;
  st.temps.push(afterBirthTemp());
  return "After-Birth effects begin (5 turns)";
}
const afterBirthTemp = () => ({
  id: uid(),
  name: "After birth",
  src: "Pregnancy",
  mods: {},
  turns: 5,
  note: "Post-birth Tiredness −24, Pussy Struggle −10, Breast PP ×5, lactation (MJ ×3)."
});
PROMPT_FN.birth = () => {
  ST.preg.stage = "B";
  delete ST.preg.delay;
  delete ST.preg.glow;
  lactCause(ST, "Pregnancy");
  ST.preg.turn = 0;
  const ch = unbirthBorn(ST); // Unbirth Reincarnation's Child
  if (ch) log("Birth", ch);
  const it = ch ? "" : cyBirthItem(ST);
  if (it) log("Birth", it);
  if (!ST.cur.inBattle) {
    ST.preg.wait = 1;
    log("Birth", "Outside Battle: the After-Birth effects begin at the start of her next Battle (5 turns)");
    return;
  }
  log("Birth", "Post-birth effects for 5 turns");
  ST.temps.push(afterBirthTemp());
};
PROMPT_FN.mindbreakRoll = () => mindbreakRoll(ST);

// ---- in-page dialogs (native confirm/prompt/alert are blocked in some viewers) ----
// opts: ok, cancel (resolves false), alt (a third button; resolves "alt"), input (a text box; resolves its text or null)
function dlg(msg, opts) {
  return new Promise(res => {
    const m = $("#modal");
    const inp = opts.input !== undefined;
    m.innerHTML = `<div class="box" role="dialog" aria-modal="true" style="max-width:480px"><div style="white-space:pre-wrap">${esc(msg)}</div>${inp ? `<input id="dlgIn" style="margin-top:10px" value="${esc(opts.input)}">` : ""}<div class="flex" style="margin-top:14px;justify-content:flex-end">${opts.cancel ? `<button id="dlgNo">${esc(opts.cancel)}</button>` : ""}${opts.alt ? `<button id="dlgAlt">${esc(opts.alt)}</button>` : ""}<button class="primary" id="dlgOk">${esc(opts.ok || "OK")}</button></div></div>`;
    m.hidden = false;
    let closed = false;
    const done = v => {
      if (closed) return;
      closed = true;
      m.hidden = true;
      m.innerHTML = "";
      m.removeEventListener("click", bg);
      document.removeEventListener("keydown", kd, true);
      res(v);
    };
    const bg = ev => {
      if (ev.target === m) done(inp ? null : false);
    };
    m.addEventListener("click", bg);
    const kd = ev => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        done(inp ? null : false);
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        done(inp ? $("#dlgIn").value : true);
      }
    };
    document.addEventListener("keydown", kd, true);
    $("#dlgOk").onclick = ev => {
      ev.stopPropagation();
      done(inp ? $("#dlgIn").value : true);
    };
    if (opts.alt)
      $("#dlgAlt").onclick = ev => {
        ev.stopPropagation();
        done("alt");
      };
    if (opts.cancel)
      $("#dlgNo").onclick = ev => {
        ev.stopPropagation();
        done(inp ? null : false);
      };
    (inp ? $("#dlgIn") : $("#dlgOk")).focus();
  });
}
const ask = (msg, ok) => dlg(msg, { ok: ok || "OK", cancel: "Cancel" });
// a Lewd or Violate Roll with one's own Covered Cock, Pussy or Ass: offer to displace every piece covering it (Armor can't be
// displaced) for 1 AP, then roll. false: they cancelled (no roll); true: roll (doCombatRoll still refuses a part left Covered)
function displaceOwn(st, cp) {
  const L = (st.clothes || []).filter(
    c => c.eq !== false && c.parts && c.parts[cp] && c.layer !== "Armor" && !c.parts[cp].disp
  );
  L.forEach(c => (c.parts[cp].disp = true));
  return L;
}
// the clothing over one's own Cock, Pussy or Ass that can be displaced
const ownCovers = part =>
  (ST.clothes || []).filter(c => {
    const cp = ZONE_PART[{ Cock: "CK", Pussy: "P", Ass: "A" }[part]];
    return c.eq !== false && c.parts && c.parts[cp] && c.layer !== "Armor" && !c.parts[cp].disp;
  });
async function coveredOffer(sr) {
  const R = ST.roll,
    key = ROLLS.includes(R.type) ? R.type : sr && !sr.spell ? srKey(sr) : null;
  const z = { Cock: "CK", Pussy: "P", Ass: "A" }[R.part || ""];
  if (!(key === "LEW" || key === "VIO") || !z || !zoneCovered(ST, z)) return true;
  const cp = ZONE_PART[z];
  const L = ownCovers(R.part);
  if (!L.length) return true; // only Armor covers it: the roll explains
  if (inBattle() && ST.cur.ap < 1) return true;
  if (
    !(await ask(
      "Their " +
        R.part +
        " is Covered (" +
        L.map(c => c.name).join(", ") +
        "). Displace all clothing covering it for 1 AP, then make the " +
        RNAME[key] +
        " Roll?",
      "Displace (1 AP) and roll"
    ))
  )
    return false;
  displaceOwn(ST, cp);
  if (inBattle()) ST.cur.ap--;
  log("Displaced", L.map(c => c.name).join(", ") + " off their " + cp + (inBattle() ? " (1 AP)" : ""));
  C = compute(ST); /* computeFor(ST) would return the cached sheet */
  if (zoneCovered(ST, z)) note("Their " + R.part + " is still Covered (Armor can't be displaced).");
  return true;
}
const askText = (msg, def) => dlg(msg, { input: def ?? "", ok: "OK", cancel: "Cancel" });
const note = msg => dlg(msg, { ok: "OK" });
