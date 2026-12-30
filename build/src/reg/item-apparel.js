// ======================= APPAREL (Item registry plan, phase 4) =======================
// Worn accessories. Their modifiers and toggles are data; these records add what data can't: covering a zone,
// immunities (equipped Items take part in immuneTo like any owner), and a few roll effects.
const tierName = o => (tierOf(BYKEY[o.key], o, 1) || [""])[0];
// immunity by tier: {tier name: pattern of names it is immune to}
// map: tier → a name pattern, or [pattern, groups] (a whole entry group: "Telepathy" covers every Telepathy Trait)
const tierImmune = map =>
  function (st, o, n, b, e) {
    const v = map[tierName(o).replace(/ \(pair\)$/, "")];
    if (!v) return false;
    const [re, G] = Array.isArray(v) ? v : [v, []];
    return re.test(n) || !!(e && G.includes(e.g));
  };
const COLD = /^(Frigid|Chilled)$/;
// cover clothing parts while worn (Mask: the Mouth; Pasties: Nipples and Pussy / Clit)
function coverParts(C, parts, name) {
  parts.forEach(p => {
    if (C.cov.parts[p]) {
      if (!C.cov.parts[p].covered) C.cov.parts[p].onlyBy = name;
      else if (C.cov.parts[p].onlyZ && name === "Pasties")
        C.cov.parts[p].onlyZ = [...new Set(C.cov.parts[p].onlyZ.concat(["P", "CT", "B", "N"]))]; // over a Chastity Device
      C.cov.parts[p].covered = true;
    } else C.cov.parts[p] = { covered: true, onlyBy: name, top: { layer: "Body Adornment", name, armor: false } };
  });
} // onlyBy: nothing else covers it
// Armor Pieces on the Head: "Open: Doesn't Cover Oral" (c.open) or "Enclosed: Obscures their Head completely. Oral is Covered … Beast
// Tongue and Mouthful cannot be used"; "Regardless of which type is worn, AP Earned from Secondary Hair Characteristics cannot be used"
const headArmors = st =>
  st.simpleCloth
    ? []
    : (st.clothes || []).filter(c => c.eq !== false && c.layer === "Armor" && c.parts && c.parts.Head);
const headArmorOn = st => headArmors(st).length > 0;
const headEnclosed = st => headArmors(st).some(c => !c.open);
REG("Mask", {
  order: 5,
  always: {
    caps(st, C) {
      if (headEnclosed(st)) C.flags.mouthShut = 1;
    }
  },
  equipBlock(st, o) {
    return itemsNamed(st, "Mask").some(x => x !== o) ? "Only one Mask can be equipped to the Head at a time" : "";
  },
  // Oral stays Covered whatever the clothing's CD; Mouthful can't hold items in the Mouth (flag mouthShut; Beast Tongue: maskOn in body.js)
  caps(st, o, C) {
    coverParts(C, ["Head"], "Mask");
    C.flags.mouthShut = 1;
  }
});
REG("Eyewear", {
  order: 5,
  equipBlock(st, o) {
    return itemsNamed(st, "Eyewear").some(x => x !== o) ? "Only one Eyewear can be equipped to the Head at a time" : "";
  },
  // under an Enclosed Helmet it can't be aimed at
  item: {
    noAim: (st, o) => o.eq && headEnclosed(st)
  },
  immuneTest: tierImmune({ Sunglasses: /Flashbang|Flasher|Dazzled/ }),
  // Prescription: −8 Evasion / Attack / Lewd for its owner while it isn't worn
  always: {
    mods(st) {
      const o = (st.items || []).find(
        x => BYKEY[x.key] && BYKEY[x.key].n === "Eyewear" && /Prescription/.test(tierName(x))
      );
      // This Affects only the Original Owner (an Eyewear taken from someone else gives its holder no penalty)
      if (o && !itemActive(o) && !(o.owner && o.owner !== TAB_ID(st)))
        return [
          ["EVA", -8, "Prescription Eyewear not worn"],
          ["ATT", -8, "Prescription Eyewear not worn"],
          ["LEW", -8, "Prescription Eyewear not worn"]
        ];
    }
  }
});
REG("Earwear", {
  // Earplugs negate voice and sound effects (an opponent's Grapple on them pulls them out); Earmuffs prevent Frigid / Chilled;
  // Headphones boost Sensational Dancer, Battle Dancer and Whirlwind Dance (headphonesOn, read by those records)
  // Only One Earwear on the Head at a time; under an Enclosed Helmet it can't be targeted
  equipBlock(st, o) {
    return itemsNamed(st, "Earwear").some(x => x !== o) ? "Only one Earwear can be equipped to the Head at a time" : "";
  },
  item: {
    noAim: (st, o) => o.eq && headEnclosed(st)
  },
  itemHit(st, o, A, p) {
    if (p.type === "GRA" && (o.tier | 0) === 0 && o.eq) {
      o.eq = false;
      return { done: 1, txt: "Earplugs pulled out" };
    }
  },
  immuneTest: tierImmune({
    Earplugs:
      /^(Sticks & Stones|Come Get Some|High-Pitched Shriek|Ventriloquist|Attack Order|Animal Ears|Debilitating Roar|Draconic Spirit: Debilitating Roar|Hypnotic Suggestion|Honeyed Words|Hypnagogic Tone|Help Me|Autosuggestion|Command|Task|Triggered|Brainwashing Headphones)$/,
    Earmuffs: COLD
  })
});
// ---- Clothing rules: what a preset's rulebook text (its own and its group's) states, read at build time into its r
// (build.js clothRules). A worn piece with rules joins its wearer's records (regOwned), as long as the CD it covers holds.
const CLOTH_R = new Map((typeof CLOTHES !== "undefined" ? CLOTHES : []).filter(c => c.r).map(c => [c.n, c.r]));
const clothHolds = (c, parts) =>
  (parts || Object.keys(c.parts || {})).some(p => c.parts && c.parts[p] && effCd(c, p) > 0);
const clothCovers = (c, part) => clothHolds(c, ARMOR_COVER[part] || [part]);
const CLOTH_BASE = {
  order: 30,
  orders: { targeted: 15 },
  // im: the wearer is immune (Gas Mask); imCov: only the covered body parts are (user, 2026-10-28): a Status Effect from a hit on a
  // part it covers, or any, when it covers every body part they have
  immuneTest(st, c, n, b) {
    const r = clothR(c),
      lc = x => String(x).toLowerCase(),
      has = L => !!L && L.some(x => lc(x) === lc(n) || lc(x) === lc(b));
    if (!clothHolds(c)) return false;
    if (has(r.im)) return true;
    return (
      has(r.imCov) && (STATUS_AT ? clothCovers(c, STATUS_AT) : computeFor(st).parts.every(p => clothCovers(c, p.n)))
    );
  },
  // Pure Damage and Corrupted Effects of an imbued Elemental: ignored (Fire Proximity, Hazmat, Atmospheric Diver) or halved (Apron, Pinafore)
  elemTaken(st, c, el) {
    const r = clothR(c);
    if (!clothHolds(c)) return;
    if ((r.elImm || []).includes(el)) return { x: 0, txt: c.name + ": immune to " + el };
    if ((r.elHalf || []).includes(el)) return { x: 0.5, txt: c.name + ": " + el + " halved" };
  },
  // Robe: MR doubled while worn (one Robe counts)
  caps(st, c, C) {
    const r = clothR(c);
    if (r.mrX && clothRecs(st).find(x => clothR(x[0]).mrX)[0] === c) C.stats.MR *= r.mrX;
  },
  // Skirts and Dresses: −10 to Lewd / Violate at the Genitalia they protect, until its CD is gone
  targetPen(st, c, v, Rl) {
    const r = clothR(c);
    if (
      r.genPen &&
      (Rl.type === "LEW" || Rl.type === "VIO") &&
      ZONE_PART[Rl.vsZone || Rl.zone] === "Genitalia" &&
      clothHolds(c, ["Genitalia"])
    )
      return v - r.genPen;
  },
  // Gas Mask and Helmets: no Lewd or Violate against Oral; Atmospheric Diver: covered body parts can't be targeted with Offensive Rolls
  targeted(st, c, P) {
    const r = clothR(c);
    if (r.noOral && (P.type === "LEW" || P.type === "VIO") && P.zone === "O" && clothHolds(c)) P.blockedBy = c.name;
    if (
      r.noAim &&
      ["ATT", "GRA", "LEW", "VIO"].includes(P.type) &&
      clothCovers(c, P.type === "LEW" || P.type === "VIO" ? ZONE_PART[P.zone] : P.part)
    )
      P.blockedBy = c.name;
  }
};
const CLOTH_RECS = new Map();
function clothRecs(st) {
  const L = [];
  if (st.simpleCloth) return L;
  for (const c of st.clothes || []) {
    if (c.eq === false || !clothR(c)) continue;
    if (!CLOTH_RECS.has(c.name)) CLOTH_RECS.set(c.name, Object.assign({}, CLOTH_BASE, { name: c.name }));
    L.push([c, { n: c.name, b: "Clothing" }, CLOTH_RECS.get(c.name)]);
  }
  return L;
}
// a piece's rules: its preset's, or (a Custom Clothing piece) its template's group rules
const CUSTOM_R = new Map(((typeof DB !== "undefined" && DB.customCloth) || []).filter(t => t.r).map(t => [t.n, t.r]));
function clothR(c) {
  return CLOTH_R.get(c.name) || (c.custom && CUSTOM_R.get(c.custom)) || null;
}
// Taking Clothing in battle (take.js clothTakeList / takeClothAct): the piece's Take limit (its rules' take), a Belt Equipped to it,
// Fashion Coordinator's Practical
const clothZero = (c, pats) =>
  Object.entries(c.parts || {})
    .filter(([p]) => !pats || pats.some(x => p.includes(x.replace(/s$/, "")) || x.includes(p)))
    .every(([, x]) => (x.cd | 0) <= 0);
const clothTotal = (c, k) => Object.values(c.parts || {}).reduce((a, x) => a + (x[k] | 0 || 0), 0);
const clothBelted = (t, c) =>
  (t.items || []).some(o => o.eq && o.beltFor === c.id && BYKEY[o.key] && BYKEY[o.key].n === "Belt");
// why the piece c can't be Taken from t now ("" = it can)
function clothTakeWhy(t, c) {
  if (naberiusOn(t)) return "Naberius: nothing can tamper with it";
  if (clothBelted(t, c)) return "a Belt keeps it on";
  if (!t.cur.inBattle && !ST.cur.inBattle) return "";
  const r = (clothR(c) || {}).take;
  if (typeof fashionStyle === "function" && fashionStyle(t) === "Practical" && !clothZero(c))
    return "Practical (Fashion Coordinator): every Body Part's CD must be Zero";
  if (r && r.half) {
    const mx = clothTotal(c, "max");
    if (clothTotal(c, "cd") > fl(mx / 2)) return "its CD must be reduced by Half (" + fl(mx / 2) + " or less)";
  } else if (r && r.zero && !clothZero(c, r.zero)) return "the " + r.zero.join(" and ") + " CD must be Zero";
  return "";
}
const clothOwner = c => TABS.find(t => (t.clothes || []).includes(c)) || ST;
// Serpentine Creature can't wear Pants or Shorts, nor Underwear on the Genitalia (but Strapless or Custom Panties): the reason, or ""
const SERP_UNDER = [...CLOTH_R.values()].map(r => r.serpUnder).find(Boolean) || [];
function clothDeny(st, c) {
  if (c && !st.simpleCloth && symExt(st) && symOK(st))
    return "An External Symbiont hates Clothing: the Host can't wear any";
  if (c && !st.simpleCloth && c.layer === "Armor" && c.parts && c.parts.Head) {
    const n = ["Whole Body Length", "Rapunzel"].find(x => hasName(st, x));
    if (n) return n + " Hair: no Armor Piece can be Equipped to the Head";
  }
  if (!c || st.simpleCloth || !hasName(st, "Serpentine Creature")) return "";
  const r = clothR(c) || {};
  if (r.serpNo) return "Serpentine Creature can't wear " + (c.name || "it");
  if (
    c.layer === "Underwear" &&
    c.parts &&
    c.parts.Genitalia &&
    !SERP_UNDER.some(x => (c.name + " | " + (c.custom || "")).includes(x))
  )
    return "Serpentine Creature can't wear Underwear on the Genitalia (except " + SERP_UNDER.join(" or ") + ")";
  return "";
}
// Multi-Breasted: one Bra per pair of Breasts may be worn at once (Bras don't clash with each other up to that number)
function clothShare(c, d) {
  const a = clothR(c),
    b = clothR(d);
  if (!(a && a.perPair && b && b.perPair)) return false;
  const st = clothOwner(c);
  return (st.clothes || []).filter(x => x.eq !== false && (clothR(x) || {}).perPair).length <= cyBreastPairs(st);
}
// Pants and Shorts: items stored inside aren't Targeted and weigh nothing (stored = the piece's id), up to Total Max CD ÷ 30 Weight;
// putting one in or taking it out is 1 AP in battle (Place / Take an Item)
const clothStoreCap = c =>
  fl(Object.keys(c.parts || {}).reduce((a, p) => a + effMax(c, p), 0) / ((clothR(c) || {}).storeDiv || 1));
const clothStoreW = (st, c) =>
  st.items.filter(y => y.stored === c.id).reduce((a, y) => a + (itemProps(BYKEY[y.key], y).w || 0) * (y.qty || 1), 0);
function clothStoreUI(st, c, i) {
  const r = clothR(c);
  if (!r || !r.storeDiv) return "";
  const inside = st.items.filter(y => y.stored === c.id && BYKEY[y.key]),
    L = st.items.filter(y => !y.stored && !y.dropped && !drillOn(y) && BYKEY[y.key]);
  return (
    `<div class="flex small" style="margin-top:6px"><span>Inside: ${inside.length ? inside.map(y => `${esc(itemName(y))} <button class="sm" data-a="clothUnstore" data-i="${i}" data-id="${y.id}" title="Take it out (1 AP in battle)">out</button>`).join(" ") : '<span class="muted">nothing</span>'} · ${clothStoreW(st, c)}/${clothStoreCap(c)} W</span>` +
    (L.length
      ? `${sel("", [["", "— put in —"]].concat(L.map(y => [y.id, itemName(y)])), "", `id="cst-${i}" style="width:auto"`)}<button class="sm" data-a="clothStore" data-i="${i}" title="Store it (1 AP in battle): not Targeted, no Weight">Store</button>`
      : "") +
    `</div>`
  );
}
const clothStoreAP = () => {
  if (!inBattleOf(ST)) return true;
  if (ST.cur.ap < 1) {
    note("Needs 1 AP.");
    return false;
  }
  ST.cur.ap--;
  return true;
};
const CLOTH_STORE_ACT = {
  clothStore(el) {
    const c = ST.clothes[+el.dataset.i],
      s = $("#cst-" + el.dataset.i),
      o = c && s && ST.items.find(y => y.id === s.value);
    if (!o) {
      note("Pick the item to store.");
      return;
    }
    const w = clothStoreW(ST, c) + (itemProps(BYKEY[o.key], o).w || 0) * (o.qty || 1);
    if (w > clothStoreCap(c)) {
      note("Too heavy: " + w + " > " + clothStoreCap(c) + " W.");
      return;
    }
    if (!clothStoreAP()) return;
    o.stored = c.id;
    o.eq = false;
    log("Stored", itemName(o) + " inside " + c.name + " (" + w + "/" + clothStoreCap(c) + " W)");
    commit();
  },
  // taking an item out of a Storage Item or a pocket: 1 AP in battle (user ruling 2026-11-15 for Extra Storage)
  itemOut(el) {
    const o = el.dataset.id ? ST.items.find(y => y.id === el.dataset.id) : ST.items[+el.dataset.i];
    if (!o || !o.stored || !clothStoreAP()) return;
    const c = storeOf(o);
    delete o.stored;
    log("Taken out", itemName(o) + " from " + storeName(c));
    commit();
  },
  clothUnstore(el) {
    const c = ST.clothes[+el.dataset.i],
      o = ST.items.find(y => y.id === el.dataset.id);
    if (!c || !o || o.stored !== c.id || !clothStoreAP()) return;
    delete o.stored;
    log("Taken out", itemName(o) + " from " + c.name);
    commit();
  }
};
// ---- Hat tiers that do more than numbers
const hatOn = (st, n) => !!st && itemsNamed(st, "Hat").some(o => tierName(o) === n);
// Ceremonial: One Condition per Hat (o.cer); met during Battle, +10 to Offensive and Reactionary Rolls until the End of Battle
// (its toggle; "Damage Opponent with Legs 3 Times without having them Bound": o.s.legHits, counted when an Attack made with a Leg
// deals Damage to an Opponent while that Leg of the wearer isn't Bound; "them" is the wearer's own Legs, by the user's ruling)
const CER_COND = [
  "One Opponent is Defeated",
  "One Ally is Defeated",
  "PP is Maxed",
  "Last 3 Turns without taking Damage",
  "Damage Opponent with Legs 3 Times without having them Bound",
  "Have 3 Sustained Spells Active"
];
const CER_KEY = "Condition met (+10 OFF & REACT)";
function cerMet(st, o) {
  const i = o.cer | 0,
    s = o.s || {};
  if (i === 0) return TABS.some(t => t !== st && !isAlly(t, st) && defeatedNow(t));
  if (i === 1) return TABS.some(t => t !== st && isAlly(t, st) && defeatedNow(t));
  if (i === 2) return (st.cur.pp | 0) >= computeFor(st).ppMax;
  if (i === 3) return (s.calm | 0) >= 3;
  if (i === 4) return (s.legHits | 0) >= 3;
  const id = TAB_ID(st),
    L = new Set();
  for (const t of TABS) for (const e of fxList(t)) if (e.sus && e.sus.by === id) L.add(e.sus.link || e.name);
  return L.size >= 3;
}
// Rad Wheels' Evasion bonus (Roller Skates a pair, Kick Scooter, the Skateboard while Riding)
const WHEEL_EVA = { "Roller Skates": 4, "Kick Scooter": 8, "Skateboard": 6 };
// Enchanted Jewelry: where each piece is worn (o.jewPart, the sheet's "Accessory [Body Part]" line), or the Wearable Item it is Attached
// to (o.attTo): "If the Item has its ID reduced to Zero, the Attached Jewelry will Drop onto the ground Near the Character"
REG("Enchanted Jewelry", {
  order: 20,
  rules: { jewelry: 1 },
  itemUI: (st, o, i) =>
    `<label class="inline">Worn on ${sel(
      `items.${i}.jewPart`,
      [["", "—"]].concat(computeFor(st).parts.map(p => [p.n, p.n])),
      o.jewPart || "",
      'style="width:auto"'
    )}</label><label class="inline">Attached to ${sel(
      `items.${i}.attTo`,
      [["", "nothing"]].concat(jewHosts(st).map(h => [h[0], h[1]])),
      o.attTo || "",
      'style="width:auto"'
    )}</label>`,
  sync(st, o) {
    if (!o.attTo || !o.eq || o.dropped) return;
    const h = jewHosts(st).find(x => x[0] === o.attTo);
    if (h && h[2]) return;
    const held = h || (st.items || []).concat(st.clothes || []).find(x => x.id === o.attTo),
      name = h ? h[1] : "the Item it was Attached to";
    const broke = h ? !h[2] : !held || held.od === 0 || held.broken;
    delete o.attTo;
    if (!broke) return; // only taken off: the Jewelry isn't Attached to it any more
    const t =
      itemName(o) + " dropped Near them (" + name + " was Destroyed)" + itemDrop(st, o, "its Item was Destroyed");
    (st.log = st.log || []).unshift({ title: "Attached Jewelry", body: t, turn: st.cur.turn, t: Date.now() });
  }
});
// Novelty: "Can be given Any One Item Effect from Any Held Ordinary Item" (o.nov: its key). The Effect is an Item record of its own
// (novHat: the Hat's id) in a slot only the Hat has: no limb, not a Target, gone when the Hat comes off; what breaks it breaks the Hat.
// "Effects that Cost AP … can be done for 0 AP Once per Turn" (novTurn: the turn it was)
const NOV_SLOT = "Novelty Hat";
const novItems = () =>
  E.filter(e => e.b === "Item" && e.s === "Ordinary" && itemProps(e, {}).held).map(e => [e.key, e.n]);
const novHats = st =>
  (st.items || []).filter(
    o => BYKEY[o.key] && BYKEY[o.key].n === "Hat" && itemActive(o) && tierName(o) === "Novelty" && o.nov
  );
const novFree = (st, o) => !!o && !!o.novHat && !(st.cur.inBattle && o.novTurn === st.cur.turn);
// "For Items that come in Multiple Weight Tiers"
const novVaries = o => /Weight: Varies/.test((BYKEY[o.key] || {}).meta || "");
function novSync(st) {
  const H = novHats(st);
  if (!H.length && !(st.items || []).some(o => o.novHat)) return;
  st.items = st.items.filter(o => {
    if (!o.novHat) return true;
    const h = H.find(x => x.id === o.novHat && x.nov === o.key);
    if (h && (o.broken || o.od === 0)) {
      Object.assign(h, { od: 0, broken: 1, eq: false });
      return false;
    }
    return !!h;
  });
  novHats(st).forEach(h => {
    let p = st.items.find(o => o.novHat === h.id);
    if (!p) {
      p = { id: uid(), key: h.nov, novHat: h.id, label: "Novelty Hat: " + BYKEY[h.nov].n };
      st.items.push(Object.assign(p, { tier: 0, tier2: 0, v: 0, k: {}, c: {}, on: true, qty: 1 }));
    }
    p.eq = true;
    p.slot = NOV_SLOT;
    delete p.dropped;
  });
}
REG("Hat", {
  order: 5,
  heldSlots: st => (novHats(st).length ? [{ slot: NOV_SLOT, multi: 1, noWeight: 1, only: o => !!o.novHat }] : []),
  extraWeight(st, o, w) {
    const p = tierName(o) === "Novelty" && st.items.find(x => x.novHat === o.id);
    return p && novVaries(p)
      ? w + (itemProps(BYKEY[p.key], p).w || 0) - (itemProps(BYKEY[o.key], o).w || 0) * (o.qty || 1)
      : w;
  },
  immuneTest: tierImmune({ "Tin Foil": [/Pathokinesis/, ["Telepathy"]] }),
  orders: { "always.defendResult": 30 },
  itemUI: (st, o, i) =>
    tierName(o) === "Ceremonial"
      ? `<label class="inline">Condition ${sel(
          `items.${i}.cer`,
          CER_COND.map((c, j) => [String(j), c]),
          String(o.cer | 0),
          'style="width:auto"'
        )}</label>` + (o.cerOn ? '<span class="muted">met: +10 until the End of Battle</span>' : "")
      : tierName(o) === "Novelty"
        ? `<label class="inline">Item Effect ${sel(`items.${i}.nov`, [["", "— none —"]].concat(novItems()), o.nov || "", 'style="width:auto"')}</label>`
        : "",
  // Ceremonial: the Condition comes into Effect during Battle and lasts until its End
  sync(st, o) {
    if (tierName(o) !== "Ceremonial" || !st.cur.inBattle || o.cerOn || !cerMet(st, o)) return;
    o.cerOn = 1;
    (o.c = o.c || {})[CER_KEY] = true;
  },
  turnStart(st, o) {
    if (tierName(o) === "Ceremonial" && st.cur.inBattle) (o.s = o.s || {}).calm = ((o.s || {}).calm | 0) + 1;
  },
  damaged(st, o, r) {
    if (tierName(o) === "Ceremonial" && r && r.d > 0 && o.s) o.s.calm = 0;
  },
  landed(A, o, T, p, dealt) {
    if (tierName(o) !== "Ceremonial" || (o.cer | 0) !== 4 || !A.cur.inBattle || !T || isAlly(T, A)) return;
    if (!(dealt > 0) || p.type !== "ATT" || !/Leg/.test(p.using || "")) return;
    if ((A.boundBy || {})[p.using]) return;
    (o.s = o.s || {}).legHits = (o.s.legHits | 0) + 1;
    return "Ceremonial Hat: Legs " + Math.min(3, o.s.legHits) + " / 3";
  },
  battleEnd(st, o) {
    if (o.s) {
      delete o.s.calm;
      delete o.s.legHits;
    }
    if (o.cerOn) {
      delete o.cerOn;
      if (o.c) o.c[CER_KEY] = false;
    }
  },
  // Cap: Doubles the Evasion Bonus from Rad Wheels
  mods(st, o) {
    if (tierName(o) !== "Cap") return;
    const L = (st.items || []).filter(x => wheelOn(st, x));
    const v = L.reduce((a, x) => a + (WHEEL_EVA[BYKEY[x.key].n] | 0), 0);
    if (v) return [["EVA", v, "Hat (Cap): Rad Wheels' Evasion doubled"]];
  },
  // Sun: Sacratus Rolls against Head is Halved (Rounded Down)
  targeted(st, o, P) {
    if (tierName(o) !== "Sun" || P.part !== "Head" || !(P.imbue || []).some(n => /^Sacratus/.test(n))) return;
    P.total = fl((P.total | 0) / 2);
    P.label += " (½ Sun Hat)";
  },
  always: {
    sync: novSync,
    // Ranger: riding an Ally with Carry!, an Evasion Roll against an Offensive Roll at the rider or the carrier: the higher of the two
    // characters' Evasion Rolls is chosen
    defendResult(st, win, p, k) {
      if (win || k !== "EVA" || !p || !OFFR.includes(p.type)) return;
      const c = !onBridle(st) && fxNamed(st, "Carried"),
        by = c && tabOf(c.flags.carriedBy);
      const x =
        by && hatOn(st, "Ranger")
          ? by
          : TABS.find(
              r =>
                r !== st &&
                hatOn(r, "Ranger") &&
                !onBridle(r) &&
                ((fxNamed(r, "Carried") || {}).flags || {}).carriedBy === TAB_ID(st)
            );
      if (!x) return;
      const t = rollTotal(x, "EVA"),
        ok = st.id.type === "Enemy" ? t.total > p.total : t.total >= p.total;
      log(
        "Hat (Ranger)",
        tabName(x) +
          "'s Evasion " +
          t.total +
          " vs " +
          p.total +
          (ok ? ": the higher roll avoids it" : ": not enough either")
      );
      if (ok) return true;
    }
  },
  equipBlock(st, o) {
    return itemsNamed(st, "Hat").some(x => x !== o) ? "Only one Hat can be equipped to the Head at a time" : "";
  }
});
REG("Scarf", {
  immune: ["Frigid", "Chilled"],
  // Only One Scarf can be Equipped to the Main Body at a time
  equipBlock(st, o) {
    return itemsNamed(st, "Scarf").some(x => x !== o)
      ? "Only one Scarf can be equipped to the Main Body at a time"
      : "";
  }
});
REG("Tie", {
  equipBlock(st, o) {
    return itemsNamed(st, "Tie").some(x => x !== o) ? "Only one Tie can be equipped to the Main Body at a time" : "";
  }
});
// Skateboard: riding (its toggle) ends on a successful Offensive Roll against the rider; damage while riding knocks them down
const SK_RIDE = "Riding (+6 EVA)";
REG("Skateboard", {
  order: 30,
  moveCost(st, o, c) {
    return wheelMove(st, o, c);
  },
  // 1 AP to jump on (it is dropped to ride) or step off: the Riding toggle
  use: {
    cost: { AP: 1 },
    run(st, o) {
      const on = !(o.c || {})[SK_RIDE];
      (o.c = o.c || {})[SK_RIDE] = on;
      return on
        ? "drops the board and starts Riding (+6 Evasion; still −20 Attack as an equipped item)"
        : "steps off the Skateboard";
    }
  },
  equipBlock(st) {
    return hasName(st, "Serpentine Creature") || hasName(st, "Multi-Legged")
      ? "Characters with Serpentine Creature or Multi-Legged can't ride a Skateboard"
      : "";
  },
  struck(T, o, A, p, dealt) {
    if (!(o.c || {})[SK_RIDE] || (!OFFR.includes(p.type) && p.type !== "SPELL")) return;
    o.c[SK_RIDE] = false;
    let t = "knocked off the Skateboard";
    if (dealt > 0 && T === ST && !immuneTo(T, "Knock Down")) {
      addStatus("Knock Down");
      t += " · Knock Down";
    }
    return t;
  }
});
// Kick Scooter: +8 Evasion while equipped (data); every successful Offensive Roll against the rider makes them drop it
REG("Kick Scooter", {
  order: 30,
  moveCost(st, o, c) {
    return wheelMove(st, o, c);
  },
  // equipped to two Arms (both usable)
  item: { twoArms: 1 },
  equipBlock(st) {
    if (hasName(st, "Serpentine Creature") || hasName(st, "Multi-Legged"))
      return "Characters with Serpentine Creature or Multi-Legged can't ride a Scooter";
    const c = computeFor(st),
      A = c.parts.filter(p => /Arm/.test(p.n) && c.hpOf(p.n) > 0 && !st.bound[p.n]);
    return A.length < 2 ? "A Kick Scooter needs two free Arms" : "";
  },
  struck(T, o, A, p) {
    if (!OFFR.includes(p.type) && p.type !== "SPELL") return;
    o.eq = false;
    o.dropped = true;
    itemEvent(T, o, "dropped");
    return "Kick Scooter dropped";
  }
});
REG("Gloves", {
  order: 5,
  immuneTest: tierImmune({ Wool: COLD }),
  // Fingerless: Attacks don't force them to Drop their Equipped Item unless the Item or the Arm holding it is at 0 HP
  holdFirm(st, o, part) {
    return itemActive(o) && (o.tier | 0) === 0 && /Arm/.test(part || "");
  },
  // Only One Glove per Arm (a pair: one Gloves item); not with a Lower Arm Armor Piece
  equipBlock(st, o) {
    if (itemsNamed(st, "Gloves").some(x => x !== o)) return "Only one Glove per Arm";
    if ((o.tier | 0) !== 0 && clawHandsBlock(st, "Gloves")) return clawHandsBlock(st, "Gloves"); // Fingerless are tier 0
    return !st.simpleCloth &&
      (st.clothes || []).some(
        c => c.eq !== false && c.layer === "Armor" && Object.keys(c.parts || {}).some(p => /Lower Arm/.test(p))
      )
      ? "Gloves can't be used with Lower Arm Armor"
      : "";
  }
});
REG("Socks", {
  immuneTest: tierImmune({ Wool: COLD }),
  // "Only One Sock per Leg": a second pair can't be Equipped
  equipBlock: (st, o) =>
    clawFeetBlock(st, "Socks") ||
    (hasName(st, "Padded Paws") ? "Socks can't be Equipped with Padded Paws" : "") ||
    (itemsNamed(st, "Socks").some(x => x !== o) ? "Only One Sock per Leg (a pair is already Equipped)" : ""),
  // not Targeted while Footwear or a Lower Leg Armor Piece covers them (both legs assumed, as a pair)
  item: {
    noAim: (st, o) =>
      o.eq &&
      (hasItem(st, "Footwear") ||
        (!st.simpleCloth &&
          (st.clothes || []).some(
            c => c.eq !== false && c.layer === "Armor" && c.parts && Object.keys(c.parts).some(p => /Lower Leg/.test(p))
          )))
  }
});
REG("Footwear", {
  immuneTest: tierImmune({ Boots: /Caltrops/ }),
  equipBlock(st) {
    return clawFeetBlock(st, "Footwear")
      ? clawFeetBlock(st, "Footwear")
      : hasName(st, "Padded Paws")
        ? "Footwear can't be worn with Padded Paws"
        : hasItem(st, "Roller Skates") || hasItem(st, "Jet Boots")
          ? "Footwear can't be worn with Roller Skates or Jet Boots"
          : "";
  }
});
REG("Wristwatch", { immune: ["Stop"] });
REG("Cape", {
  order: 5,
  equipBlock(st, o) {
    return itemsNamed(st, "Cape").some(x => x !== o) ? "Only one Cape can be equipped to the Main Body at a time" : "";
  },
  item: { aimEva: -20 },
  manaCost(st, o, v) {
    const ts = curTraitSpell();
    if (ts && /^(Levitation|Flight)$/.test(ts.name) && (!st.roll.vs || st.roll.vs === TAB_ID(st))) return 0;
  },
  // grabbed by the cape: Evasion is disabled while any of their limbs is Bound (Levitation / Flight at 0 Mana is rule text)
  dice(st, o, D) {
    if (Object.values(st.bound || {}).some(Boolean) && D.EVA) {
      D.disabled.add("EVA");
      D.why.cape = "Cape: grabbed (Evasion disabled while Grappled)";
    }
  }
});
REG("Fake Nails", {
  order: 5,
  item: { fixed: 1 }, // Cannot be Dropped, Taken, or Given to an Ally (take.js takeBlock)
  // not with Gloves (except Fingerless) or Lower Arm Armor
  equipBlock(st) {
    if (itemsNamed(st, "Gloves").some(g => !/Fingerless/.test(tierName(g))))
      return "Fake Nails can't be used with Gloves (except Fingerless)";
    return !st.simpleCloth &&
      (st.clothes || []).some(
        c => c.eq !== false && c.layer === "Armor" && Object.keys(c.parts || {}).some(p => /Lower Arm/.test(p))
      )
      ? "Fake Nails can't be used with Lower Arm Armor"
      : "";
  },
  // a Lewd Roll with their hands (no other body part picked) gives +5 to the opponent's Sensitivity Roll
  send(st, o, P) {
    const part = st.roll.part || "";
    if (P.type === "LEW" && (!part || /Arm/.test(part))) P.sensBonus = (P.sensBonus | 0) + 5;
  }
});
// the three pieces; each can be aimed at (Attack or Grapple: Destroyed or Removed) and is listed in o.lost once gone
const PASTY = [
  ["Right Nipple", "Chest", { SEN_N: 10 }],
  ["Left Nipple", "Chest", { SEN_N: 10 }],
  ["Pussy/Clit", "Genitalia", { SEN_P: 10, SEN_CT: 10 }]
];
REG("Pasties", {
  order: 5,
  // Nipples and Pussy / Clit stay Covered while worn (−10 Nipple / Clit Sensitivity is data); taken off or lost in battle,
  // those zones get +10 to Lewd Sensitivity Rolls for the rest of the battle
  caps(st, o, C) {
    const lost = o.lost || [];
    coverParts(
      C,
      ["Chest", "Genitalia"].filter(z => !PASTY.some(([n, zz]) => zz === z && lost.includes(n))),
      "Pasties"
    );
  },
  // a lost piece takes its −10 away too
  mods(st, o) {
    const lost = o.lost || [],
      L = [];
    if (lost.some(n => /Nipple/.test(n))) L.push(["SEN_N", 10, "Pasties (Nipple Pasty gone)"]);
    if (lost.includes("Pussy/Clit")) L.push(["SEN_CT", 10, "Pasties (Pussy/Clit Pasty gone)"]);
    return L;
  },
  itemTargets(st, o) {
    const lost = o.lost || [];
    // under whatever covers that spot (a Body Adornment is the innermost Wearable Type)
    return PASTY.filter(([n, z]) => !lost.includes(n) && !wearOverAt(st, o, z)).map(([n]) => ({
      id: "pasty:" + o.id + ":" + n,
      label: n + " Pasty",
      pen: -20
    }));
  },
  itemTargetHit(st, o, p) {
    const m = /^pasty:([^:]+):(.+)$/.exec((p.item || {}).id || "");
    if (!m || m[1] !== o.id) return;
    const n = m[2],
      pc = PASTY.find(x => x[0] === n);
    if (!pc || (o.lost || []).includes(n)) return n + " Pasty is already gone";
    (o.lost = o.lost || []).push(n);
    if (st.cur.inBattle)
      addEffect(st, {
        name: "Pasties lost (" + n + ")",
        src: "Pasties",
        mods: pc[2],
        flags: { battleOnly: 1 },
        note: "Exposed: +10 to its Sensitivity Rolls until the end of the battle"
      });
    return (
      n +
      " Pasty " +
      (p.type === "GRA" ? "removed" : "destroyed") +
      ": exposed, +10 to its Sensitivity Rolls for the rest of the battle"
    );
  },
  unequip(st, o) {
    if (!st.cur.inBattle) return;
    addEffect(st, {
      name: "Pasties lost",
      src: "Pasties",
      mods: { SEN_N: 10, SEN_P: 10, SEN_CT: 10 },
      flags: { battleOnly: 1 },
      note: "Until the end of the battle"
    });
    return "Nipples, Pussy and Clit exposed: +10 to their Sensitivity Rolls for the rest of the battle";
  },
  dropped(st, o) {
    return REGS.Pasties.unequip(st, o);
  }
});
// ---- Wearable Types (Base Mechanics, Wearable): "There are Five Types of Wearable Items; Body Adornments, Underclothes, Outerwear, Overwear,
// and Over Adornments … Actions can only Target Wearable Items Equipped to or Covering the Same Body Parts in a Specific Order. This
// includes Actions made by the Wearer themselves, such as Equipping, Unequipping, and Restoring ID". Clothing pieces are the middle three
// (Armor counts with the Overwear); worn Items take part by the Type in their own header line
const WEAR_TYPES = ["Body Adornment", "Underclothes", "Outerwear", "Overwear", "Over Adornment"];
const WEAR_CLOTH = { Underwear: 1, Outerwear: 2, Overwear: 3, Armor: 3 };
// where an Item is worn when its category doesn't say it: clothing parts ("" = its Equipped slot)
const WEAR_ON = {
  Pasties: ["Chest", "Genitalia"],
  Belt: ["Hips"],
  "Roller Skates": ["L Lower Leg", "R Lower Leg"],
  "Jet Boots": ["L Lower Leg", "R Lower Leg"],
  Jetpack: ["Chest", "Stomach"],
  "Gravity Drive": ["Chest", "Stomach"],
  "Magnetic Rise": ["Chest", "Stomach"],
  "Pressure Tank": ["Chest", "Stomach"],
  "Suction Cups": ["Chest"],
  "Augmented Reality Visor": ["Head"]
};
const WEAR_CAT = {
  Head: ["Head"],
  "Main Body": ["Chest", "Stomach"],
  Arms: ["L Lower Arm", "R Lower Arm"],
  Legs: ["L Lower Leg", "R Lower Leg"]
};
// an Item's rank among the Five Types (0 = Body Adornment … 4 = Over Adornment), or −1
function wearRank(o) {
  const e = BYKEY[o.key];
  if (!e) return -1;
  if (itemRec(e).mode) return o.mode === "Wearable" ? WEAR_TYPES.indexOf(o.wtype || "Underclothes") : -1;
  if (e.g === "Pacification Equipment" || e.g === "Expendable") return -1; // applied to a Character, not worn from the inventory
  const m = /Body Adornment|Underclothes|Outerwear|Overwear|Over Adornment/.exec(e.meta || "");
  return m ? WEAR_TYPES.indexOf(m[0]) : -1;
}
function wearParts(o) {
  const e = BYKEY[o.key],
    side = /^(Left|Right) (Arm|Leg)$/.exec(o.slot || "");
  if (itemRec(e).mode) return [o.wpart || "Chest"];
  if (side && /: (Arms|Legs)$/.test(e.s || "")) return [side[1][0] + " Lower " + side[2]];
  return WEAR_ON[e.n] || WEAR_CAT[(e.s || "").replace("Accessories: ", "")] || [];
}
const wearWorn = o => !!o.eq && !o.dropped && !o.stored && !o.holdWear && !isInteg(o) && !!BYKEY[o.key];
// a worn Item over a part, of a higher Type than r, that still has OD and can itself be Targeted
function wearItemOver(st, p, r, not) {
  return (
    (st.items || []).find(o => {
      if (o === not || !wearWorn(o) || wearRank(o) <= r || !wearParts(o).includes(p)) return false;
      if ((st.clothes || []).some(c => c.link === o.id)) return false; // Something of Note worn as clothing: its linked piece counts
      return ((o.od ?? itemProps(BYKEY[o.key], o).od) | 0) > 0 && !itemNoAim(st, o);
    }) || null
  );
}
// what is over a worn Item on one part: another Item or a piece of clothing, by name
function wearOverAt(st, o, p) {
  const r = wearRank(o),
    it = wearItemOver(st, p, r, o);
  if (it) return itemName(it);
  if (st.simpleCloth) {
    const L = simpleTop(st, p);
    return L && WEAR_CLOTH[L] > r ? L : "";
  }
  const c = (st.clothes || []).find(x => x.link !== o.id && WEAR_CLOTH[x.layer] > r && clothBlocks(x, p));
  return c ? c.name : "";
}
// an Action can Target a worn Item on any of its parts that nothing covers
const wearHidden = (st, o) => {
  if (!wearWorn(o) || wearRank(o) < 0) return "";
  const P = wearParts(o).map(p => wearOverAt(st, o, p));
  return P.length && P.every(Boolean) ? P[0] : "";
};
// the wearer: anything over it has to come off first (x: an Item, or a piece of clothing)
function wearFirst(st, x) {
  if (x.key)
    return wearRank(x) < 0
      ? ""
      : wearParts(x)
          .map(p => wearOverAt(st, x, p))
          .find(Boolean) || "";
  if (st.simpleCloth || !(x.layer in WEAR_CLOTH)) return "";
  for (const p in x.parts || {}) {
    const c = coveredBy(st, x, p);
    if (c) return c.name;
  }
  return "";
}
