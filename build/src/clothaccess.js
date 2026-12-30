// ======================= TARGETING CLOTHING =======================
// A clothing part can only be attacked while no worn, intact, non-displaced piece of a higher layer covers that body part
// (shorts shield the panties under them). Dress Malfunction displaces a part (or a whole piece): it keeps its CD but stops
// covering, exposing what is under it. Armor can't be displaced.
const LAYER_RANK = { Underwear: 0, Outerwear: 1, Overwear: 2, Armor: 2 };
const CLOTH_PEN = {
  Head: -40,
  Shoulders: -5,
  "R Upper Arm": -5,
  "R Lower Arm": -5,
  "L Upper Arm": -5,
  "L Lower Arm": -5,
  Chest: 0,
  Stomach: 0,
  Genitalia: 0,
  Ass: 0,
  Hips: -10,
  "R Upper Leg": -10,
  "R Lower Leg": -10,
  "L Upper Leg": -10,
  "L Lower Leg": -10
};
// ---- Clothing modified for the wearer's limbs (Items, Clothing: "Clothing modified to be worn by Characters with a Missing Limb or
// Multiple Limbs must be added or subtracted to get the correct Total Max CD"): each Extra Arm and Extra Leg gets parts of its own
// ("Extra Arm 1 Upper", "Extra Arm 1 Lower") with the CD of the matching part, a Missing Limb's parts come off. c.fit: the parts it had
// for the Missing Limbs ({part: record}), put back when the piece is no longer modified
const XLIMB = /^Extra (Arm|Leg) \d+ (Upper|Lower)$/;
// the clothing parts a character has: the standard ones, and those their modified pieces add
const clothKeys = st => {
  const X = new Set();
  for (const c of st.simpleCloth ? [] : st.clothes || []) for (const p in c.parts || {}) if (XLIMB.test(p)) X.add(p);
  return X.size ? CLOTH_PARTS.concat([...X]) : CLOTH_PARTS;
};
const limbKeys = n => {
  const m = /^(Left|Right) (Arm|Leg)$/.exec(n);
  return m ? [m[1][0] + " Upper " + m[2], m[1][0] + " Lower " + m[2]] : [];
};
// what modifying c for st would change: {add: [[new part, the part it copies]], off: [parts of Missing Limbs]}
function clothFitPlan(st, c) {
  const P = computeFor(st).parts.map(p => p.n),
    has = p => c.parts[p] || (c.fit && c.fit[p]),
    add = [];
  P.forEach(n => {
    const m = /^Extra (Arm|Leg) \d+$/.exec(n);
    if (!m) return;
    ["Upper", "Lower"].forEach(s => {
      const from = ["R ", "L "].map(x => x + s + " " + m[1]).find(has);
      if (from && !c.parts[n + " " + s]) add.push([n + " " + s, from]);
    });
  });
  const off = ["Left Arm", "Right Arm", "Left Leg", "Right Leg"]
    .filter(n => !P.includes(n))
    .flatMap(limbKeys)
    .filter(p => c.parts[p]);
  return { add, off };
}
function clothFit(st, c, on) {
  if (!on) {
    Object.keys(c.parts)
      .filter(p => XLIMB.test(p))
      .forEach(p => delete c.parts[p]);
    Object.assign(c.parts, c.fit || {});
    delete c.fit;
    return;
  }
  const P = clothFitPlan(st, c);
  c.fit = c.fit || {};
  P.add.forEach(([p, from]) => {
    const x = c.parts[from] || c.fit[from];
    c.parts[p] = { max: x.max, cd: x.max };
  });
  P.off.forEach(p => {
    c.fit[p] = c.parts[p];
    delete c.parts[p];
  });
}
// the switch on a piece's card: shown when their limbs differ from Two Arms and Two Legs, or it was modified
function clothFitUI(st, c, i) {
  const P = c.fit ? null : clothFitPlan(st, c);
  if (P && !P.add.length && !P.off.length) return "";
  return `<label class="inline small" title="Modified to be worn with their limbs: the parts of each Extra Arm or Leg are added to its Total Max CD, those of a Missing Limb subtracted"><input type="checkbox" data-a="clothFit" data-ev="change" data-i="${i}" ${c.fit ? "checked" : ""}>Modified for their limbs</label>`;
}
function clothDisp(c, p) {
  return c.layer !== "Armor" && !!(c.displaced || (c.parts[p] && c.parts[p].disp));
}
function clothBlocks(c, p) {
  return (
    c.eq !== false && !!c.parts[p] && !clothDisp(c, p) && (effCd(c, p) > 0 || !!(STYLES[styleOf(c)] || {}).covered)
  );
}
// what is over a piece on part p: a higher layer, or a worn Item of a higher Wearable Type (all: clothing only, for what hits everything)
function coveredBy(st, c, p, all) {
  const r = LAYER_RANK[c.layer] | 0;
  const o = (st.clothes || []).find(o => o !== c && (LAYER_RANK[o.layer] | 0) > r && clothBlocks(o, p));
  if (o || all) return o || null;
  const it = wearItemOver(st, p, WEAR_CLOTH[c.layer] ?? 9);
  return it ? { name: itemName(it), item: it } : null;
}
function clothAccessible(st, c, p, all) {
  return c.eq !== false && !!c.parts[p] && !coveredBy(st, c, p, all);
}
function accessibleParts(st, c, all) {
  return Object.keys(c.parts).filter(p => clothAccessible(st, c, p, all) && effCd(c, p) > 0);
}
function partStatus(st, c, p) {
  if (c.eq === false) return "not worn";
  if (effCd(c, p) <= 0) return "destroyed";
  const o = coveredBy(st, c, p);
  if (o) return "under " + o.name;
  return clothDisp(c, p) ? "displaced" : "outermost";
}
// hit every exposed part of a piece (or one part); returns the result messages
function hitClothParts(c, parts, amt) {
  const out = [];
  parts.forEach(p => {
    hitCloth(c, p, amt);
    out.push(ST.ui.lastHit);
  });
  ST.ui.lastHit = out.join(" · ");
  return out;
}

// The clothing an attack on body part p actually hits: the outermost reachable piece with CD left there.
// A displaced piece is pulled aside, so whatever is under it takes the hit if there is something.
function outerPieceAt(st, p, all) {
  const L = (st.clothes || []).filter(
    c => c.eq !== false && c.parts[p] && effCd(c, p) > 0 && clothAccessible(st, c, p, all) && !(c.phantom && NULL_HIT)
  );
  L.sort((a, b) => clothDisp(a, p) - clothDisp(b, p) || (LAYER_RANK[b.layer] | 0) - (LAYER_RANK[a.layer] | 0));
  return L[0] || null;
}
function clothTargetParts(st) {
  return clothKeys(st).filter(p =>
    st.simpleCloth ? !!simpleTop(st, p) && !wearItemOver(st, p, WEAR_CLOTH[simpleTop(st, p)]) : !!outerPieceAt(st, p)
  );
}
function clothPartLabel(st, p) {
  if (st.simpleCloth) return p + " · " + simpleTop(st, p) + " (" + (CLOTH_PEN[p] || 0) + ")";
  const c = outerPieceAt(st, p);
  return (
    p +
    " — " +
    c.name +
    " (" +
    effCd(c, p) +
    "/" +
    effMax(c, p) +
    " CD" +
    (clothDisp(c, p) ? ", displaced" : "") +
    ") · " +
    (CLOTH_PEN[p] || 0)
  );
}

// ---- attacker controls (single target): aim at the body or at the clothing on a body part
// Dress Malfunction is its own roll (a Lewd Roll aimed at clothing, which it displaces); a plain Lewd aims at a Zone
const isDressRoll = () => ST.roll.type === "SR:Dress Malfunction";
function canAimCloth() {
  const t = ST.roll.type;
  return t === "ATT" || t.startsWith("SPELL:") || isDressRoll();
}
function clothAimControls(t) {
  const R = ST.roll;
  const ci = canAimCloth(),
    ii = canAimItem(t);
  if (!ci && !ii) return "";
  const opts = isDressRoll()
    ? [["cloth", "Their clothing (pull aside)"]]
    : [["body", "Their body"]].concat(
        ci ? [["cloth", "Their clothing"]] : [],
        ii ? [["item", "An item they carry"]] : []
      );
  if (!opts.some(o => o[0] === R.vsAim)) R.vsAim = opts[0][0];
  // Dress Malfunction only aims at clothing: no choice to make
  let h = opts.length > 1 ? `<div><label>Aim at</label>${sel("roll.vsAim", opts, R.vsAim || "body")}</div>` : "";
  if (R.vsAim === "item") return h + itemAimControls(t);
  if (R.vsAim !== "cloth") return h;
  const parts = clothTargetParts(t);
  if (!parts.includes(R.vsClothPart)) R.vsClothPart = parts[0] || "";
  h += `<div style="flex:2"><label>Clothing on body part</label>${
    parts.length
      ? sel(
          "roll.vsClothPart",
          parts.map(p => [p, clothPartLabel(t, p)]),
          R.vsClothPart
        )
      : '<input disabled value="Nothing is covered">'
  }</div>`;
  h += wornOverTxt(t, parts);
  if (parts.length && !t.simpleCloth && isDressRoll())
    h += `<div class="shrink"><label>&nbsp;</label>${chk("roll.vsWhole", R.vsWhole, "Whole piece")}</div>`;
  return h;
}
// the worn Items that hide clothing from being aimed at (Wearable Types)
function wornOverTxt(t, parts) {
  const K = clothKeys(t).filter(p => !parts.includes(p)),
    W = (t.items || []).filter(o => wearWorn(o) && K.some(p => wearItemOver(t, p, 0) === o)).map(itemName);
  return W.length
    ? `<div class="tiny muted" style="flex-basis:100%">Worn over their clothing: ${esc(W.join(", "))}. Aim at an item to Target ${W.length > 1 ? "them" : "it"} first.</div>`
    : "";
}
function clothAimNote(t) {
  const R = ST.roll;
  if (R.vsAim !== "cloth" || !canAimCloth()) return "";
  const c = !t.simpleCloth && R.vsClothPart ? outerPieceAt(t, R.vsClothPart) : null;
  return `<div class="tiny muted" style="margin-top:2px">The attack lands on the outermost clothing on that body part${c ? " (now: " + esc(c.name) + ")" : ""}; what's underneath can only be hit once it's destroyed or displaced. ${denseAim() ? "Dense: every outermost layer on the body takes the hit, Armor included (each Armor section rolls its Damage Negation die); no body-part penalty." : isDressRoll() && R.vsWhole ? "Every exposed part of that piece; no body-part penalty." : "Single-target: the body part's penalty applies."} ${isDressRoll() ? "Dress Malfunction displaces it instead of damaging it (Armor can't be displaced)." : "SP absorbs the hit first unless the target bypasses SP."}</div>`;
}
// Curse and Violate can't target a Covered body part (Base Mechanics, Covered & Exposed): the part it names when it is, else "".
// Violate aims at a zone (its clothing part); Curse at a body part, Covered when all its clothing parts are (Main Body: Chest and
// Stomach; an Arm or Leg: upper and lower); aimed at the clothing or an item, it isn't aiming at the body
// slipping inside clothing (Base Mechanics, Covered & Exposed): the layers over a clothing part, −1 when Armor covers it
function slipLayers(t, cp) {
  if (t.simpleCloth) return 0;
  const L = (t.clothes || []).filter(
    c => c.eq !== false && c.parts && c.parts[cp] && effCd(c, cp) > 0 && !clothDisp(c, cp)
  );
  return L.some(c => c.layer === "Armor") ? -1 : L.length;
}
function coveredTarget(t, type) {
  const R = ST.roll;
  if (!t || t === ST || (type !== "CUR" && type !== "VIO")) return "";
  const cov = computeFor(t).cov.parts,
    on = p => !!(cov[p] && cov[p].covered);
  if (type === "VIO") {
    const z = R.vsZone || "P";
    return z !== "NE" && ZONE_PART[z] && zoneCovered(t, z) ? ZONENAME[z] : "";
  }
  if (R.vsAim === "cloth" || R.vsAim === "item") return "";
  const L = ARMOR_COVER[R.vsPart || "Main Body"];
  return L && L.every(on) ? R.vsPart || "Main Body" : "";
}
function clothAimPenalty() {
  const R = ST.roll;
  if (R.vsAim !== "cloth" || !canAimCloth()) return null;
  return (R.vsWhole && isDressRoll()) || denseAim() ? 0 : CLOTH_PEN[R.vsClothPart] || 0;
}
// the roll being set up is cast Dense (a Combat Spell's Spell Mode, or Energy Blast's)
function denseAim() {
  const R = ST.roll,
    t = R.type || "";
  return (
    (t.startsWith("SPELL:") && /Dense/.test(R.spMode || "")) ||
    (t === "SR:Energy Blast" && typeof ebMode === "function" && ebMode() === "Dense")
  );
}
function clothPayload(t) {
  const R = ST.roll;
  if (R.vsAim !== "cloth" || !canAimCloth() || !R.vsClothPart) return null;
  const c = t.simpleCloth ? null : outerPieceAt(t, R.vsClothPart);
  return {
    simple: !!t.simpleCloth,
    part: R.vsClothPart,
    whole: !t.simpleCloth && !!R.vsWhole && isDressRoll(),
    dress: isDressRoll(),
    name: t.simpleCloth ? simpleTop(t, R.vsClothPart) || "clothing" : c ? c.name : "clothing"
  };
}
function clothOutText(p) {
  const k = p.cloth;
  const where = k.whole
    ? "every exposed part of the clothing on " + k.part + " (" + k.name + ")"
    : "the clothing on " + k.part + " (" + k.name + ")";
  return k.dress
    ? "Dress Malfunction: " + where + " displaced"
    : (p.dmg | 0) + " damage to " + where + " (SP absorbs it first)";
}
// defender accepts a roll aimed at the clothing on a body part (resolved against what covers it now)
function clothAccept(p) {
  const k = p.cloth;
  if (k.simple) {
    const L = simpleTop(ST, k.part);
    if (!L) return k.part + " is no longer covered";
    ST.simple[L] = ST.simple[L] || {};
    if (k.dress) {
      ST.simple[L][k.part] = "Removed";
      return L + " on " + k.part + " displaced (marked Removed)";
    }
    if (ST.cur.sp > 0 && !ST.ui.hitDirect && p.ds !== "Edged") {
      const b = ST.cur.sp;
      ST.cur.sp = Math.max(0, b - (p.dmg | 0));
      let x = "";
      const A = tabOf(p.fromId);
      if (A && regRule(ST, "fauxPas")) {
        const n = b - ST.cur.sp;
        const n2 = n * (regBoost(ST, "fauxPasDouble") ? 2 : 1);
        A.cur.sp = Math.max(0, A.cur.sp - n2);
        x = " · Social Faux Pas: " + p.from + " −" + n2 + " SP";
      }
      const over = p.ds === "Pointed" && (p.dmg | 0) > b; // Deadly Shape: the Damage past the SP goes on
      if (over) ST.simple[L][k.part] = "Destroyed";
      return (
        "SP " +
        b +
        "→" +
        ST.cur.sp +
        " absorbed the hit" +
        x +
        (over ? " · " + L + " on " + k.part + " Destroyed (Pointed)" : "")
      );
    }
    if (p.ds === "Flat" && !p.dsHot && L !== "Armor") return L + " on " + k.part + ": a Flat Weapon can't Damage it";
    ST.simple[L][k.part] = "Destroyed";
    return L + " on " + k.part + " Destroyed";
  }
  if (p.dense && !k.dress) return denseCloth(p);
  const c = outerPieceAt(ST, k.part);
  if (!c) return "Nothing covers " + k.part + " any more";
  if (p.shatter && c.layer === "Armor") return shatterArmor(c, k.whole ? accessibleParts(ST, c) : [k.part]);
  if (k.dress) {
    if (c.layer === "Armor") return "Armor can't be displaced";
    const P = k.whole ? accessibleParts(ST, c) : [k.part];
    P.forEach(pp => (c.parts[pp].disp = true));
    // Dedicated Warrior (~Perversion~): the Opponent must spend 2 AP to fix it
    const A = tabOf(p.fromId);
    if (A && dwFor(A, "dressPull")) c.dispAP = 2;
    return c.name + " displaced (" + P.join(", ") + ")";
  }
  HIT_FROM = p;
  try {
    return hitClothParts(c, k.whole ? accessibleParts(ST, c) : [k.part], p.dmg | 0).join(" · ");
  } finally {
    HIT_FROM = null;
  }
}
let HIT_FROM = null; // the incoming roll currently hitting clothing (set by clothAccept)
// Social Faux Pas: whoever drains their SP loses the same amount
function fauxPas(n) {
  const A = HIT_FROM && tabOf(HIT_FROM.fromId);
  if (!A || !n || !regRule(ST, "fauxPas")) return "";
  const n2 = n * (regBoost(ST, "fauxPasDouble") ? 2 : 1);
  A.cur.sp = Math.max(0, A.cur.sp - n2);
  return " · Social Faux Pas: " + HIT_FROM.from + " −" + n2 + " SP";
}
const CLOTHAIM_ACT = {
  fixDisplaced(el) {
    const c = ST.clothes[+el.dataset.i];
    if (!c) return;
    const ap = c.dispAP || 1;
    c.displaced = false;
    delete c.dispAP;
    for (const p in c.parts) delete c.parts[p].disp;
    ST.cur.ap = Math.max(0, (ST.cur.ap | 0) - ap);
    log("Clothing fixed", c.name + " put back in place · −" + ap + " AP");
    commit();
  }
};

// ---- items as targets (Base Mechanics p.41): any item in their possession can be Attacked at −20 (records add other targets and penalties:
// itemTargets, Gemstone Host −50); the holder defends with their usual Evasion; a Dropped item is hit without a roll. Damage lowers its OD
// (an imbue's itemX multiplies it: Incendium ×2); at 0 OD it is Destroyed (unequipped, unusable until repaired). The item's own record
// can react (itemHit: Hardening Glue bursts, a Grapple takes off one Pasty)
const ITEM_AIM_PEN = -20;
// item.noAim (a value or a function (st, o)): it can't be aimed at (Cufflink; Eyewear under an Enclosed Helmet; loaded Special Ammo)
const itemNoAim = (st, o) => {
  const n = itemRec(BYKEY[o.key]).noAim;
  if (o.novHat) return true; // a Novelty Hat's Item Effect isn't an Item of its own
  if (sizeNoAim(st, o)) return true; // Size Matters: an unsuitable Shrunken item can't be targeted
  if (typeof tapeGuards === "function" && tapeGuards(st, o)) return true; // Adhesive Surgical Tape over a Dressing
  // an Insertable in a Covered Orifice can't be Targeted
  if (
    o.eq &&
    !o.dropped &&
    insHoleOf(o) &&
    itemProps(BYKEY[o.key] || {}, o).ins &&
    zoneCovered(st, INS_Z[insHoleOf(o)])
  )
    return true;
  // Hidden Stash: Unequipped Items of Weight 1 or Lighter (2 with Dedicated Warrior) are hidden from Opponents (not from a
  // Truth Seeker: rule truthSeer)
  if (
    !o.eq &&
    !regRule(ST, "truthSeer") &&
    regRule(st, "hiddenStash") &&
    BYKEY[o.key] &&
    itemProps(BYKEY[o.key], o).w <= (dwFor(st, "hiddenStash") ? 2 : 1)
  )
    return true;
  return typeof n === "function" ? !!n(st, o) : !!n;
};
// an equipped Unique Item (given by an entry; the Gemstone): Item Proficiency moves the penalty by half Max SP (the holder's when
// proficient, the attacker's on a skill issue)
// the name of the item the roll is aimed at (roll.vsItem) on target t
function aimItemName(t) {
  const x = t && ST.roll.vsItem && itemAimList(t).find(y => y.id === ST.roll.vsItem);
  return x ? x.label.replace(/ \(\d+\/\d+ OD\).*$/, "").replace(/ · .*$/, "") : "";
}
// a record's own modifier to Attacks Targeting the item (aimPen: Extra Storage's size)
const aimPenOf = (t, o) => {
  const R = REGS[BYKEY[o.key].n];
  return R && typeof R.aimPen === "function" ? R.aimPen(t, o) | 0 : 0;
};
function itemAimList(t) {
  const G = pileOwn(t),
    seer = t !== ST && regRule(ST, "truthSeer"); // Truth Seeker: Hidden Compartment and the storages are ignored
  const L = (t.items || [])
    .concat(G)
    .filter(
      o => BYKEY[o.key] && !o.adPart && (seer || (!o.hidden && !o.stored)) && !itemNoAim(t, o) && !wearHidden(t, o)
    )
    .map(o => {
      const ip = itemProps(BYKEY[o.key], o),
        od = o.od ?? ip.od,
        dr = !!o.dropped || G.includes(o);
      return {
        id: o.id,
        label:
          itemName(o) +
          (od != null ? " (" + od + "/" + ip.od + " OD)" : "") +
          (dr ? " · dropped" : "") +
          (o.broken ? " · destroyed" : ""),
        // Dropped: no roll needed (no penalty); Equipped: the Same Penalty As The Body Part It Is Equipped To; Unequipped: −20
        pen: dr
          ? 0
          : (o.eq && o.slot && computeFor(t).parts.some(p => p.n === o.slot)
              ? +(computeFor(t).parts.find(p => p.n === o.slot).pen || 0)
              : ITEM_AIM_PEN) + aimPenOf(t, o),
        dropped: dr,
        unique: !!o.unique && !!o.eq
      };
    });
  tethersOn(t).forEach(r => {
    const pt = computeFor(t).parts.find(p => p.n === r.part);
    L.push({
      id: "pe:" + r.id,
      label: BYKEY[r.key].n + (r.odMax ? " (" + r.od + "/" + r.odMax + " OD)" : "") + " · attached to the " + r.part,
      pen: pt ? +(pt.pen || 0) : 0,
      dropped: false
    });
  });
  gooOn(t).forEach(l => {
    const b = t.boundBy[l],
      pt = computeFor(t).parts.find(p => p.n === l);
    L.push({
      id: "goo:" + l,
      label:
        (b.ice ? (b.superI ? "Superionic Ice" : "Ice") : b.name) + " (" + b.od + "/" + b.odMax + " OD) · on the " + l,
      pen: pt ? +(pt.pen || 0) : 0,
      dropped: false
    });
  });
  const all = REG_N ? L.concat(...regFire("itemTargets", t).filter(Array.isArray)) : L,
    s = ipState(t);
  if (s.pro.has("Unique") || s.bad.has("Unique"))
    all.forEach(x => {
      if (!x.unique || x.dropped) return;
      if (s.pro.has("Unique")) x.pen -= fl((computeFor(t).stats.SP | 0) / 2);
      if (s.bad.has("Unique")) x.pen += fl((computeFor(ST).stats.SP | 0) / 2);
    });
  return all;
}
// a piece attached to them that can be Targeted (a record's tether: Rope, Steel Chains, the Leather Bullwhip), while it holds
function tethersOn(t) {
  return (t.peApplied || []).filter(
    r => !r.dis && BYKEY[r.key] && (REGS[BYKEY[r.key].n] || {}).tether && (r.odMax ? r.od > 0 : true)
  );
}
// a roll aimed at the attached piece: an Attack lowers its OD; at 0 it is Destroyed and comes off (the limbs it bound are freed)
function tetherHit(st, p) {
  const id = ((p.item || {}).id || "").slice(3),
    j = (st.peApplied || []).findIndex(r => r.id === id),
    r = st.peApplied[j];
  if (!r) return (p.item || {}).name + " is no longer there";
  const n = BYKEY[r.key].n;
  if (p.type !== "ATT" && p.type !== "SPELL")
    return p.type === "GRA" ? "Grapple on the attached " + n + ": no effect" : n + ": no effect";
  if (!r.odMax) return n + " (attached) has no OD";
  const x = (p.imbue || []).reduce((m, k) => m * ((IMBUE[k] && IMBUE[k].itemX) || 1), 1),
    d = fl((p.dmg | 0) * x),
    was = r.od | 0;
  r.od = Math.max(0, was - d);
  let t = n + " (attached) −" + d + " OD" + (x !== 1 ? " (×" + x + ")" : "") + " (" + r.od + "/" + r.odMax + ")";
  if (r.od <= 0) {
    st.peApplied.splice(j, 1);
    peEvent(st, r, "removed");
    t += " · Destroyed: it comes off the " + r.part + peOff(st, r);
    // Layering: Damage to one Restraint that exceeds its OD transfers to the next one on the Same Limb
    let left = d - was;
    while (left > 0) {
      const nx = tethersOn(st).find(y => y.part === r.part && y.odMax && BYKEY[y.key].s === "Restraints");
      if (!nx) break;
      const w2 = nx.od | 0;
      nx.od = Math.max(0, w2 - left);
      t += " · " + BYKEY[nx.key].n + " −" + Math.min(left, w2) + " OD (layered, " + nx.od + "/" + nx.odMax + ")";
      left -= w2;
      if (nx.od <= 0) {
        st.peApplied.splice(st.peApplied.indexOf(nx), 1);
        peEvent(st, nx, "removed");
        t += " · Destroyed" + peOff(st, nx);
      }
    }
  }
  return t;
}
// a binding with its own OD held in boundBy (the Gooey Bomb's goo: 100 OD for each Bound Limb): a Target until it breaks; an Attack
// or Spell lowers it, one Imbued with Glacialis destroys it (brittle); at 0 the Limb is freed
function gooOn(t) {
  return Object.keys(t.boundBy || {}).filter(l => t.bound[l] && ((t.boundBy[l] || {}).od | 0) > 0);
}
function gooHit(st, p) {
  const l = ((p.item || {}).id || "").slice(4),
    b = (st.boundBy || {})[l];
  if (!b || !st.bound[l] || !(b.od > 0)) return (p.item || {}).name + " is no longer there";
  const nm = b.ice ? (b.superI ? "Superionic Ice" : "Ice") : b.name,
    im = (p.imbue || []).map(elemOf);
  if (p.type !== "ATT" && p.type !== "SPELL") return nm + " on the " + l + ": no effect";
  if (b.superI && im.length && im.every(n => n === "Incendium")) return nm + " on the " + l + ": Immune to Incendium";
  const zap = !!b.superI && im.includes("Fulgur") && (p.dmg | 0) > 0; // "All it takes is Single Point of Damage"
  const ice = zap || (b.brittle && (p.imbue || []).includes("Glacialis")),
    d = ice ? b.od : fl((p.dmg | 0) * (p.imbue || []).reduce((m, k) => m * ((IMBUE[k] && IMBUE[k].itemX) || 1), 1));
  b.od = Math.max(0, (b.od | 0) - d);
  let t =
    nm +
    " on the " +
    l +
    (zap ? ": Fulgur shatters it" : ice ? ": Glacialis shatters it" : " −" + d + " OD (" + b.od + "/" + b.odMax + ")");
  if (b.od <= 0) {
    st.bound[l] = false;
    if (st.boundStr) delete st.boundStr[l];
    delete st.boundBy[l];
    t += " · " + l + " freed";
  }
  return t;
}
function canAimItem(t) {
  const k = ST.roll.type || "";
  return (
    !!t &&
    (k === "ATT" || k === "GRA" || k === "CUR" || k.startsWith("SPELL:") || (curSR() || {}).aimItem) &&
    itemAimList(t).length > 0
  ); // a Special with aimItem (Time Shift) can aim at items too
}
function itemAimControls(t) {
  const R = ST.roll,
    L = itemAimList(t);
  if (!L.some(x => x.id === R.vsItem)) R.vsItem = (L[0] || {}).id || "";
  const x = L.find(y => y.id === R.vsItem);
  return `<div style="flex:2"><label>Item</label>${sel(
    "roll.vsItem",
    L.map(y => [y.id, y.label + " · " + y.pen]),
    R.vsItem
  )}</div>${x && x.dropped ? '<div class="tiny muted" style="flex-basis:100%">Dropped: hit without a roll.</div>' : ""}`;
}
// Polemokinesis: an AOE or Omni Combat Spell can Target Items instead of Characters; "only those Equipped to the Main Body can be Targeted"
const aoeItemsCan = () => (ST.roll.type || "").startsWith("SPELL:") && ["group", "omni"].includes(rollMode());
const aoeItemsOn = () => !!ST.roll.aoeItems && aoeItemsCan();
function mainItems(t) {
  return itemAimList(t)
    .filter(x => {
      const o = !x.dropped && (t.items || []).find(y => y.id === x.id);
      return !!o && !!o.eq && (BYKEY[o.key].s === "Accessories: Main Body" || slotParts(o.slot).includes("Main Body"));
    })
    .map(x => ({ id: x.id, name: x.label.replace(/ \(.*$/, ""), dropped: false }));
}
function itemAimPenalty() {
  const R = ST.roll,
    T = rollTargets();
  if (R.vsAim !== "item" || T.length !== 1 || !canAimItem(T[0])) return null;
  const x = itemAimList(T[0]).find(y => y.id === R.vsItem);
  return x ? x.pen : null;
}
function itemPayload(t) {
  const R = ST.roll;
  if (R.vsAim !== "item" || !canAimItem(t)) return null;
  const x = itemAimList(t).find(y => y.id === R.vsItem);
  return x ? { id: x.id, name: x.label.replace(/ \(.*$/, ""), dropped: x.dropped } : null;
}
// a Dropped item is hit without a roll: nothing defends it
const itemAimDef = P => {
  if (P.item && P.item.dropped) {
    P.def = [];
    P.label += " (Dropped item: no roll)";
  } else if (P.item && P.type === "CUR") {
    P.def = []; // "Unlike Characters, Resistance Rolls cannot be made for Items" (Miracle Infused)
    P.label += " (an Item can't make a Resistance Roll)";
  }
};
// the defender accepts a roll aimed at one of their items
function itemAccept(p) {
  if (p.itemsMore && p.itemsMore.length)
    return [p.item]
      .concat(p.itemsMore)
      .map(x => itemAccept(Object.assign({}, p, { item: x, itemsMore: null })))
      .join(" · ");
  const k = p.item,
    A = tabOf(p.fromId);
  {
    const t = REG_N && regFirst("itemTargetHit", ST, p, A);
    if (t) return t;
  }
  if (/^pe:/.test(k.id || "")) return tetherHit(ST, p);
  if (/^goo:/.test(k.id || "")) return gooHit(ST, p);
  const o = ST.items.find(x => x.id === k.id) || pileFind(ST, k.id);
  if (!o) return k.name + " is no longer there";
  const e = BYKEY[o.key],
    R = REGS[e.n],
    ip = itemProps(e, o);
  if (p.type === "ATT" || p.type === "SPELL") {
    const ep = itemElemProof(ST, o, p) || dvItemSafe(ST, o);
    if (ep) return itemName(o) + ": no damage (" + ep + ")";
  }
  const own = R && typeof R.itemHit === "function" ? regSafe(R, "itemHit", () => R.itemHit(ST, o, A, p)) : "";
  if (own && own.done) return own.txt;
  if (p.type === "CUR") return (own && own.txt ? own.txt + " · " : "") + itemCurseOn(ST, o, p);
  if (p.type === "GRA") {
    const tk = takeByGrapple(ST, A, o); // a Wearable item at 0 ID is taken (take.js)
    if (tk) return (own && own.txt ? own.txt + " · " : "") + tk;
    return (own && own.txt) || "Grapple on " + itemName(o) + ": no effect";
  }
  const x = (p.imbue || []).reduce((m, n) => m * ((IMBUE[n] && IMBUE[n].itemX) || 1), 1);
  let d = fl((p.dmg | 0) * x);
  if (ip.od == null) return itemName(o) + " has no OD" + (own && own.txt ? " · " + own.txt : "");
  const idl = idealItemHit(o, d, p); // Tsukumogami · Ideal (reg/mods-tsuku.js)
  if (idl.txt && !idl.d) return idl.txt;
  d = idl.d;
  const hm = ST.id.type === "Enemy" && ST.enemy && ST.enemy.horde ? Math.max(1, ST.enemy.members | 0) : 1,
    mx = ip.od * hm; // a Horde's item OD × members
  if (hm > 1 && !p.multi && !p.multiParts && d > ip.od) d = ip.od; // a Single-Target hit takes one copy's OD at most
  const was = o.od ?? mx;
  if (o.superI && d > 0 && (p.imbue || []).some(n => elemOf(n) === "Fulgur")) d = Math.max(d, was); // Superionic Ice
  o.od = o.ghost ? was - d : Math.max(0, was - d); // Ghost In The Machine: into the Negatives
  let t = itemName(o) + " −" + d + " OD" + (x !== 1 ? " (×" + x + ")" : "") + " (" + o.od + "/" + mx + ")";
  {
    const md = mutualDestruction(ST, o, d); // Profane: the same damage to the body part it is equipped to
    if (md) t += " · " + md;
  }
  if (o.od <= 0 && !o.broken && !o.ghost) {
    o.broken = 1;
    const dx = itemEvent(ST, o, "destroyed");
    if (o.eq && !o.pod) {
      o.eq = false;
      itemEvent(ST, o, "unequip");
    }
    t += " · Destroyed (unusable until repaired)" + (dx ? " · " + dx : "");
  }
  if (d > 0 && o.eq && !o.dropped && !o.pod && !isInteg(o) && isHeldItem(o) && !itemIs(o, "shield"))
    t += " · " + heldDropOne(ST, o, "hit");
  return t + (own && own.txt ? " · " + own.txt : "");
}
