// What stops a roll before it is made: one check, read by the roll panel (the reason shows in red before anything is pressed and the
// Roll button is off) and by doCombatRoll, so the two always agree. It only looks: nothing is spent, rolled or logged here.
// The Automation setting "Allow rolls a rule would prevent" (ruleFree) lets a roll through anyway. A stop marked hard can't be passed:
// there is nothing to roll (a Spell that isn't there, an Item not chosen).
const ruleFree = () => AUTO.ruleFree === true;
// the player pressed Roll anyway: the check stopped this roll and the setting lets it through. What a die decides only as the roll is
// made (Fatigue, a decoy, being jerked around) still counts for a plain Roll
const rollAnyway = () => ruleFree() && RULES_IGNORED.length > 0;
// while the check looks: {may: what a Resistance Roll or a die decides only once the roll is made}
let ROLL_PEEK = null;
const peekMay = txt => {
  if (!ROLL_PEEK) return false;
  if (!ROLL_PEEK.may.includes(txt)) ROLL_PEEK.may.push(txt);
  return true;
};
// a Combat Spell form picked as its own Spell (an older roll setting) is cast as the Combat Spell of its tier in that form
function rollFormFix() {
  const t0 = curTraitSpell();
  if (!t0 || !spellForms(ST).includes(t0.name)) return;
  const sp = C.spell.find(s => s.tier === tsTier(t0)) || C.spell[0];
  if (!sp) return;
  ST.roll.type = "SPELL:" + sp.tier;
  ST.roll.spForm = t0.name;
}
// what the roll panel makes now
function rollParts() {
  const R = ST.roll,
    type = R.type || "",
    ts = curTraitSpell(),
    sr = curSR();
  let key = null,
    spell = null;
  if (ROLLS.includes(type)) key = type;
  else if (type.startsWith("SPELL:")) {
    key = "ATT";
    spell = C.spell.find(s => s.tier === type.slice(6));
    // Grimoire: a stored Combat Spell's Damage is based on the Caster who originally Stored it
    if (spell && ST.cur.freeCast && ST.cur.freeCast.dmg != null)
      spell = Object.assign({}, spell, { dmg: ST.cur.freeCast.dmg });
  }
  if (ts) key = ts.key;
  if (ts && !key && SR[ts.name] && SR[ts.name].spell && SR[ts.name].roll) key = SR[ts.name].roll;
  // a Trait Spell whose record applies it in one go (its spell slot: Fling rolls its own Attack) is cast, not rolled
  if (ts && !sr && SPELL_FX[ts.name]) key = null;
  if (sr && !sr.spell) key = srKey(sr);
  let part = R.part;
  if (sr && sr.cxp && cxpPart(sr.cxp)) part = cxpPart(sr.cxp); // a Custom Physical is made with its Method's part
  if (sr && sr.using) part = sr.using; // a special made with a set body part (Lip Lock: the Mouth)
  return { type, key, spell, ts, sr, part };
}
const imperiousOn = type =>
  ["BAR", "SHD", "CHA"].includes(type) &&
  regRule(ST, "imperiousBarrier") &&
  (!!(C.dice.why || {}).imp || // while Imperious is Active: Full HP and 0 PP
    !!fxNamed(ST, "Imperious (Impeccable Timing)"));
// the roll's die, before what the target does to it (fxDiceVs)
function rollDie(Q) {
  const R = ST.roll,
    d = C.dice,
    { type, key, spell, ts } = Q,
    sk = swiftOn() ? "EVA" : key;
  if (R.override) return +R.ovr || 1;
  let dice = type === "SHD" || type === "CUSTOM" ? 100 : type === "CHA" ? chaDice() : sk ? d[sk] : 0;
  if (type === "BAR") dice = d.BAR;
  if (ST.cur.anima && OFFR.includes(key)) dice = d.RES || dice;
  if ((spell || ts) && altPay()) dice = 100;
  if (imperiousOn(type)) dice = 200;
  const idl = idealDice(ST, type); // Mana Powered · Ideal: the item's Mana sets its dice (reg/mods-tsuku.js)
  if (idl) dice = idl[0];
  const sf = spell ? spellFormOn(ST) : null;
  if (sf && sf.dice) dice = sf.dice; // a Combat Spell form's own dice (before the target's Smoke / unseen dice)
  return dice;
}
// the Mana (or what pays for it) this Spell needs, when they can't pay it: [what, why], else null
function manaStop(Q, extra) {
  const R = ST.roll,
    { spell, ts, key } = Q;
  if (!auto("spellMana")) return null;
  const tp = R.spType || "Single",
    md = R.spMode || "Normal";
  let c,
    what = "";
  if (extra) {
    c = extra.cost;
    what = extra.name;
  } else if (spell) {
    c = castExtras(manaAdj(boostAOE(fociCost(ST, spell.tier, tp, md, spell.pens), tp), true), tp);
    what = spell.tier + " " + tp + " (" + md + ")";
  } else if (ts) {
    c = manaAdj(tsMana(ts), true);
    if (key) c = castExtras(c, tsType(ts));
    what = ts.name;
  } else return null;
  return canPay(c) ? null : ["Not enough " + (payWith() === "MM" ? "Mana" : payWith()), what + " costs " + c];
}
// a move that Charge! makes before the Attack: null when it isn't one, else why it can't move ("" when it can)
function chargeStop(key) {
  if (!ST.roll.charge || !regRule(ST, "charge") || !OFFR.includes(key)) return null;
  const T = rollTargets();
  // only towards a Far Opponent, and not when they can't change Position at all; Threatened / Surrounded don't stop it
  if (T.length !== 1 || rangeBetween(ST, T[0]) !== "Far" || !groupOf(T[0])) return null;
  const nm = noMoveFx(ST);
  return moveHeld(ST)
    .concat(nm ? ["of " + nm.name] : [])
    .join(" and ");
}
// Escape Rolls (an Indomitable one rolls Resistance) from a Bound limb
function escStops(add) {
  const R = ST.roll;
  if (!(R.type === "ESC" || (R.type === "RES" && R._escRes)) || !R.part || !ST.bound[R.part]) return;
  if (!R._peEsc) {
    const nf = escNoFree(ST, R.part);
    if (nf) add("Escape", nf);
    const bb = (ST.boundBy || {})[R.part],
      gb = bb && bb.noEsc != null && tabOf(bb.by);
    if (gb && gb.cur.turn === bb.noEsc)
      add(
        "Escape",
        R.part + " was Grappled under " + tabName(gb) + "'s Autosuggestion: no Escape until their next turn"
      );
    const pm = peMultiEscape(ST, R.part);
    if (pm)
      add(
        "Escape",
        R.part +
          " is held by the " +
          pm.n +
          ": escape from it with its own Escape button (" +
          pm.need +
          " successful Escapes in one turn)"
      );
  }
  if (!R._escAgain && ((ST.boundStr || {})[R.part] | 0) > 0 && escLimbUsed(ST, R.part))
    add(
      "Escape",
      "An Escape Roll can be made for each Bound limb once per turn: " + R.part + " already tried this turn"
    );
}
// the body part the roll is made with
function partStops(Q, add) {
  const R = ST.roll,
    { type, key, spell } = Q,
    part = (typeof dsdPart === "function" && dsdPart(ST)) || Q.part || "";
  // Binding (AP): Actions made with Bound Wings, a Bound Snake Body, a Bound Tentacle, Horns, Tail or Tongue, or Bound Hair (Ponytail &
  // Twintail) are Disabled; with Multi-Tailed, Any Tail Bound Disables the Actions of All Tails
  const tailBound =
    /Tail/.test(part) &&
    Object.entries(ST.bound || {}).some(
      ([p, b]) => b && tailsBindAll(ST, p) && /Tail/.test(p) && !/Snake/.test(p) && !boundFree(ST, p)
    );
  if (
    OFFR.includes(key) &&
    part &&
    (tailBound ||
      ((/^(Tentacle|Roots|Mushroom Cap|Wing|Snake Body|Horn|Tail|Tongue)/.test(part) ||
        (part === "Hair" && !regRule(ST, "tangledHair"))) &&
        ST.bound[part] &&
        !boundFree(ST, part)))
  )
    add(RNAME[key] || key, part + " is Bound: Actions made with it are Disabled");
  // Body Part Interaction: the body parts each roll can target (encounter.js partTargetBlock)
  const why = rollTargets().length === 1 ? partTargetBlock(ST, type, R.vsPart) : "";
  if (why) add(RNAME[type] || type, why);
  // Non-Human Parts: a Tail or Tentacle at 0 HP makes no Offensive Rolls (Undead, rule noZeroPen: no 0 HP penalties but the Main Body)
  if (
    OFFR.includes(key) &&
    /Tail|Tentacle/.test(part) &&
    C.parts.some(p => p.n === part) &&
    C.hpOf(part) <= 0 &&
    !regRule(ST, "noZeroPen")
  )
    add(RNAME[key] || key, part + " is at 0 HP: its Offensive Rolls are Disabled");
  if ((key === "LEW" || key === "VIO") && !spell && /^(Cock|Pussy|Ass)$/.test(part))
    if (zoneCovered(ST, { Cock: "CK", Pussy: "P", Ass: "A" }[part]))
      add(
        RNAME[key],
        "Their " + part + " must be Exposed to Lewd or Violate with it",
        ownCovers(part).length && !(inBattle() && ST.cur.ap < 1) ? "ask" : 0
      );
}
// how often a roll can be made this turn, and the AP a roll of several Actions needs
function countStops(Q, add) {
  const R = ST.roll,
    { key, spell, ts, sr } = Q;
  // Offensive Roll Limit (Base Mechanics): six Offensive Rolls a turn; Combine several of the same Action into one roll (roll.acts)
  const offX = offRollExempt(R, key, spell),
    cmb = offX ? 1 : cmbN(ST);
  if (!offX && auto("rollLimit") && offRollsNow(ST) >= OFF_ROLL_MAX)
    add(
      "Offensive Roll Limit",
      OFF_ROLL_MAX +
        " Offensive Rolls already made this turn: Combine several of the same Action into one roll to use the rest of your AP"
    );
  if (cmb > 1 && auto("actAP") && R.autoAP !== false && (ST.cur.ap | 0) < rollAPBase(sr, spell, ts) * cmb)
    add(
      "Combine",
      cmb + " Actions in one roll need " + rollAPBase(sr, spell, ts) * cmb + " AP (you have " + (ST.cur.ap | 0) + ")"
    );
  if (key === "LEW" && R.slip && !spell) {
    const L = slipNow();
    if (L < 0) add("Lewd", "Armor can't be slipped inside");
    else if (L && ST.cur.ap < L + 1)
      add("Lewd", "Slipping inside " + L + " layer" + (L > 1 ? "s" : "") + " needs " + (L + 1) + " AP");
  }
  if (graRollNow()) {
    const n = graSlots(ST);
    if (n && graCount(ST) >= n)
      add(
        "Grapple",
        "No more Grapple Rolls this turn: " + n + " free body part" + (n > 1 ? "s" : "") + " that can Grapple"
      );
  }
}
// Actions cost AP: in battle, a roll or Spell the AP left can't pay for is stopped (user ruling 2026-12-26). Free ones cost 0: a counter,
// a reaction, a free follow-up, a written Spell, the Womb, Focused Release (it has already spent All AP)
function apStop(Q, add) {
  const R = ST.roll,
    { key, spell, ts, sr } = Q,
    c = ST.cur;
  if (!inBattle() || !auto("actAP") || R.autoAP === false || !(OFFR.includes(key) || ts)) return;
  if (R._interrupt || R._rf || R._rx || R._reroll || R._sloth || c.focus) return;
  if (R.counter && R.vs && R.vs === R.counter.vs) return;
  if (key && ((c.free || {})[spell || ts ? "SPELL" : key] | 0) > 0) return;
  if ((spell || ts) && (c.wombCast || (c.freeCast || {}).noAP || (R.womb && womanhoodOK()))) return;
  const cc = corrCast(key);
  if (cc && cc.breath) return;
  const bd = c.bdraw;
  if (key === "ATT" && R.weapon && bd && bd.id === R.weapon && bd.turn === c.turn)
    if ((bd.used | 0) < (dwFor(ST, "blindingDraw") ? 2 : 1)) return;
  const need = key ? rollAPBase(sr, spell, ts) : apCostOf(null, ts);
  if (need > (c.ap | 0)) add("Not enough AP", "it costs " + need + " AP (you have " + (c.ap | 0) + ")");
}
// the layers a Lewd Roll slips inside of (under 0: Armor)
function slipNow() {
  const t = rollTargets().find(x => x !== ST),
    cp = t && ZONE_PART[ST.roll.vsZone || "P"];
  return cp ? slipLayers(t, cp) : 0;
}
// a Spell needs a limb that isn't Bound, as a Barrier Roll does (user rulings 2026-10-28, 2026-12-26): not with Motionless Casting or
// Incantation on this cast, a written Spell, the Womb, or a Metaphysical Spell (no Body Part)
function castLimbBlock(st, Q, ts) {
  const c = st.cur,
    part = Q.part || st.roll.part || "",
    held = p => !!(st.bound || {})[p] && !boundFree(st, p);
  if (c.motionless || c.incant || c.wombCast || st.roll.womb || (c.freeCast || {}).noAP) return "";
  if (ts && /Metaphysical/.test(ts.e.meta || "")) return "";
  const L = C.parts.map(p => p.n).filter(n => /Arm|Leg|Tail|Tentacle|Tongue|Snake Body/.test(n));
  if (L.length && L.every(held)) return "every limb is Bound: a Spell needs a free one (Motionless Casting doesn't)";
  return L.includes(part) && held(part) ? part + " is Bound: cast with a free limb" : "";
}
// Spells: what forbids casting this one
function spellStops(Q, add) {
  const { key, spell, ts } = Q;
  if (!spell && !ts) return;
  const nm = ts ? ts.name : spell.tier + " Spell",
    tier = spell ? spell.tier : tsTier(ts);
  const lb = castLimbBlock(ST, Q, ts);
  if (lb) add(nm, lb);
  if (fxFlag(ST, "noSpells") && !(ts && ts.name === "Anti-Magic"))
    add("Anti-Magic", "Spells can't be cast or maintained under Anti-Magic");
  if (ts) {
    const blk = fxCastBlock(ts) || soulReqBlock(ST, ts.e);
    if (blk) add(nm, blk);
  }
  const tb = talismanBlock(tier);
  if (tb) add(nm, tb);
  // Infinite Mana limits an Enemy to its Category's Spell Tier (Lowly Minor … Lord Magnificent)
  if (infTierOver(ST, tier))
    add(
      "Infinite Mana",
      ST.enemy.cat + " Enemies with Infinite Mana cast up to " + (ENEMY[ST.enemy.cat] || {}).tier + " Spells"
    );
  if (ts && !key) {
    // a Spell used another way (a reaction answering a roll, an ability): nothing to cast here
    if (!SPELL_FX[ts.name] && !FX_DEFS[ts.name] && !isSustained(ts)) {
      const how = RX[ts.name]
        ? "a reaction: use it from the React card against the roll it answers"
        : ABIL[ts.name]
          ? "use it from Abilities"
          : "";
      if (how) add(nm, how + " (nothing spent)", 1);
    }
    const R0 = REGS[ts.name],
      why = R0 && typeof R0.spellOk === "function" ? R0.spellOk((ST.roll.vs && tabOf(ST.roll.vs)) || ST) : "";
    if (why) add(nm, why + " (nothing spent)", /^(choose|needs|pick)|Fling needs/i.test(why) || nm === "Forge");
  }
  // what the Mana comes from: Anima and the Womb pay for it themselves
  const f0 = ST.cur.freeMana;
  if (ST.cur.anima || (ST.roll.womb && womanhoodOK())) ST.cur.freeMana = 1;
  try {
    const m = manaStop(Q);
    if (m) add(m[0], m[1]);
  } finally {
    if (f0 === undefined) delete ST.cur.freeMana;
    else ST.cur.freeMana = f0;
  }
  if (ST.status.some(s => s.name === "Heartache"))
    add(
      "Heartache",
      "Can't use Mana: Spells are unavailable until it ends (Resistance or Struggle above 50, once per turn)"
    );
  if (spell) {
    const R = ST.roll,
      md = R.spMode || "Normal";
    if (/\+/.test(md) && (!regRule(ST, "denseMix") || (md === "Rapid+Power+Dense" && !regBoost(ST, "tripleMix"))))
      add("Dense Mix", "Combining modes needs Dense Mix");
    if (md === "Charge" && R.counter && R.vs && R.vs === R.counter.vs)
      add("Counter Dodge", "Charge can't be used for a Counter Dodge", 1);
  }
}
// the die: Disabled, or taken below d10 by the target; and what the roll can reach
function dieStops(Q, add) {
  const R = ST.roll,
    d = C.dice,
    { type, key, spell, ts, sr } = Q,
    sk = swiftOn() ? "EVA" : key;
  if (ts && !key) return; // cast, not rolled
  const dice = rollDie(Q);
  if (!dice) add((RNAME[type] || type) + " disabled", d.why.bound || "dice size 0");
  if (sk && d.disabled.has(sk) && !R.override && !(d.rapeOnly && d.rapeOnly.has(sk) && R.type !== sk))
    add(RNAME[sk] + " disabled by a status effect", "");
  if (fxFlag(ST, "noTarget") && R.vs && tabOf(R.vs))
    add("Can't target anyone", "Void / Black Box: targeting is disabled");
  if (key && dice && !R.override) {
    const [dv, dn] = fxDiceVs(key, dice);
    if (dn && !dv) add((RNAME[key] || key) + " disabled", dn); // a dice size taken below d10 (Inferiority): Disabled
  }
  const cc = corrCast(key); // a Corrupted Elemental's roll made as a Combat Spell or Breath (specials.js)
  if (cc && cc.why) add(cc.name, cc.why, 1);
  else if (cc && cc.spell) {
    const c = manaAdj(fociCost(ST, cc.spell.tier, "Single", cc.md, cc.spell.pens), true);
    if (ST.status.some(s => s.name === "Heartache") || (auto("spellMana") && !canPay(c)))
      add("Not enough Mana", cc.name + " costs " + c);
  }
  const chg = chargeStop(key);
  if (chg) add("Charge!", "Can't move: " + chg);
  if (cc || chg === "" || (sr && sr.anyRange) || wcReach(ST, (sr && sr.name) || (ts && ts.name) || "")) return;
  const blk = rangeBlock(key, spell || ts);
  if (blk) add(blk, "Move Near first (Encounter & Positions), or use Sharpshooter / a Spell.");
}
// everything that stops the roll in the panel, in the order it is checked: [{t: what, b: why, hard, ask: pressing Roll offers a way
// past it first (coveredOffer)}]
function rollStops() {
  const L = [],
    add = (t, b, hard) => {
      if (!L.some(x => x.t === t && x.b === b))
        L.push({ t, b, hard: hard === 1 || hard === true ? 1 : 0, ask: hard === "ask" });
    };
  const R = ST.roll,
    Q = rollParts(),
    { type, key, spell, ts, sr } = Q,
    peek0 = ROLL_PEEK;
  if (type.startsWith("TSPELL:") && !ts) add("Spell not found", "Pick the Spell again", 1);
  if (ts && !C.spell.length && spellForms(ST).includes(ts.name))
    add(ts.name, "Cast as a Polemokinesis Combat Spell: no Combat Spell Tier unlocked", 1);
  if (type.startsWith("SR:") && !sr) add("Not available", type.slice(3), 1);
  if (L.length) return Object.assign(L, { may: [] });
  ROLL_PEEK = { may: [] };
  const may = ROLL_PEEK.may;
  try {
    regFire("block", ST)
      .concat([heldBlock(ST)])
      .filter(Boolean)
      .forEach(b => (Array.isArray(b) ? add(b[0], b[1], b[2]) : add("Blocked", b)));
    const b = srBlock(sr);
    if (b) add(sr.name, b);
    // spiral (Spiral Pupils): no roll that inflicts Direct or True Damage this turn: Attacks, damaging specials and Trait Spells, Combat Spells
    if (fxFlag(ST, "spiral") && (key === "ATT" || spell))
      add(fxFlag(ST, "spiral").name, "No actions that inflict Direct or True Damage this turn");
    const xq = OFFR.includes(key) && rollTargets().find(t => t !== ST && quietStops(t, ST));
    if (xq)
      add(
        pawsQuiet(xq) ? "Padded Paws" : "Extra Quiet",
        tabName(xq) + " is hidden: Offensive Rolls against them are disabled"
      );
    if ((OFFR.includes(key) || spell || ts) && defeatGate(ST)) add("Defeated", defeatGate(ST));
    if (ST.cur.conserveTurn === ST.cur.turn && ["ATT", "ESC", "STR"].includes(key) && !spell)
      add("Conserve", "No Attack, Escape or Struggle Rolls this turn (Conserve)");
    escStops(add);
    partStops(Q, add);
    countStops(Q, add);
    if (cmbN(ST) < 2) apStop(Q, add); // several Actions in one roll: Combine (countStops)
    const T = rollTargets().filter(t => t !== ST);
    if (!spell && !ts && T.length && T.every(t => coveredTarget(t, key)))
      add(
        RNAME[key],
        "Curse and Violate can't target a Covered body part (" +
          T.map(t => tabName(t) + ": " + coveredTarget(t, key)).join(", ") +
          ")"
      );
    if (ts && !ts.key && ST.cur.inBattle && neutralOff(ST)) add(ts.name, neutralOff(ST) + " (a Neutral Spell)");
    const im = rollImmuneTxt(sr, ts);
    if (im) add(sr ? sr.name : ts.name, im + ": not rolled, nothing spent");
    regFire("actGate", ST, key, spell, ts, rollTargets())
      .filter(g => g && g !== "fatigue")
      .forEach(g => add(g, ""));
    spellStops(Q, add);
    dieStops(Q, add);
  } finally {
    ROLL_PEEK = peek0;
  }
  return Object.assign(L, { may });
}
// the check when the roll is made: true when it stops here (logged; nothing was spent). With the setting on, what was ignored is logged
// and the roll goes on
let RULES_IGNORED = [];
function rollStopped() {
  RULES_IGNORED = [];
  const L = rollStops(),
    x = ruleFree() ? L.find(s => s.hard) : L[0];
  if (x) {
    log("✕ " + x.t, x.b);
    return true;
  }
  if (L.length) {
    RULES_IGNORED = L.map(s => s.b || s.t);
    log("Rule ignored", L.map(s => s.t + (s.b ? ": " + s.b : "")).join(" · "));
  }
  return false;
}
// the roll panel's view of it (with the actions picked in Options counted)
const stopTxt = s => (s.b ? s.t + ": " + s.b : s.t);
function rollLook(st) {
  try {
    const L0 = optPeek(st, rollStops),
      L = L0.filter(x => !x.ask),
      may = L0.filter(x => x.ask).map(x => x.b + " (Roll asks to displace what covers it first)");
    return {
      L,
      may: may.concat((L0.may || []).map(x => "May be lost: " + x)),
      off: L.some(s => s.hard) || (L.length > 0 && !ruleFree()),
      free: L.length > 0 && ruleFree()
    };
  } catch (e) {
    console.error(e);
    return { L: [], may: [], off: false, free: false };
  }
}
