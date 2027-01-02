// ======================= REGISTRY: SHARED HELPERS =======================
// Small helpers several records use. Entry-specific helpers sit above their record in the book files.
// the record of entry n the character has: their own copy first, else the copy an equipped item grants (Enhanced Armory,
// Malice / Miracle Infused, a Tsukumogami Soul: modVirtuals marks it _item), so its passive rules read the item's choices
let ITEM_REC_IN = false;
function itemRecList(st, n, all) {
  if (ITEM_REC_IN || !st || !st.chars || typeof regOwned !== "function") return [];
  ITEM_REC_IN = true;
  try {
    const L = all ? ownedEntries(st).map(x => [x[0], x[1]]) : regOwned(st);
    return L.filter(([o, e]) => o && o._item && e && e.n === n).map(([o]) => o);
  } finally {
    ITEM_REC_IN = false;
  }
}
const recOf = (st, n) =>
  st.chars.concat(st.traits).find(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === n) || itemRecList(st, n)[0];
// a Fallen Magical Girl: Magical Girl Transformation at its Fallen tier (there is no entry of that name)
const fallenMG = st => {
  const o = recOf(st, "Magical Girl Transformation");
  return !!o && (o.tier | 0) === 1 && !fxFlag(st, "innocent"); // Innocence: the Fallen Status is Removed for the battle
};
// a Fallen Magical Girl (in her Magical Girl State) against a Pure one: her Rolls and the Damage she takes are Doubled
const pureMG = st => {
  const o = recOf(st, "Magical Girl Transformation");
  return !!o && (o.tier | 0) === 0;
};
const mgState = st => isTransformed(st) || !(st.forms && (st.forms.list || []).length);
// a roll sent at t doubled, and a Reactionary Roll doubled against the roll p that came in (Fallen Magical Girl, Inside an Internal Organ)
function sendX2(P, why) {
  P.total = (P.total | 0) * 2;
  if (P.type === "GRA") P.bstr = (P.bstr | 0) * 2;
  P.label += " (×2 " + why + ")";
}
function defendX2(st, win, p, k, lc, title, why) {
  if (win || !p || !lc || p.total == null) return win;
  const t = evaHalfOf(p, k, (lc.total | 0) * 2);
  win = p.under ? t < p.total : st.id.type === "Enemy" && !p.orGreater ? t > p.total : t >= p.total;
  if (win) log(title, RNAME[k] + " doubled " + why + ": " + t);
  return win;
}
const fallenVsPure = (a, b) => !!a && !!b && a !== b && fallenMG(a) && mgState(a) && pureMG(b);
// Clawed Feet: Dangerous Claws of the Feet (or Both) type (there is no entry of that name)
// ("Claws for their Hands, Feet, or Both": Both is two of the entry)
const clawFeetRec = st =>
  st.chars
    .concat(itemRecList(st, "Dangerous Claws"))
    .find(
      o =>
        o.on !== false &&
        BYKEY[o.key] &&
        BYKEY[o.key].n === "Dangerous Claws" &&
        /^(Feet|Both)/.test((tierOf(BYKEY[o.key], o, 1) || [""])[0])
    );
const clawedFeet = st => !!clawFeetRec(st);
const clawFeetIn = st => {
  const o = clawFeetRec(st);
  return !!o && !!o.retr && /Retractable/.test((tierOf(BYKEY[o.key], o, 1) || [""])[0]);
};
// Retractable Claws Disabled for 0 AP (o.retr, a checkbox on the row): no claw effects, and Gloves / Footwear can be Equipped
const clawsIn = st => {
  const o = recOf(st, "Dangerous Claws");
  return !!o && !!o.retr && /Retractable/.test((tierOf(BYKEY[o.key], o, 1) || [""])[0]);
};
// Clawed Feet make Equipping Footwear, Socks, Roller Skates and Jet Boots impossible, "unless they are Disabled with Retractable"
const clawFeetBlock = (st, what) =>
  clawedFeet(st) && !clawFeetIn(st)
    ? what + " can't be Equipped with Clawed Feet (unless Disabled with Retractable)"
    : "";
// "allowing them to prevent the following from moving them by spending 1 AP per use": Extreme Stretchiness, T.I.E.D.U.P, Rope, Steel
// Chain, Leather Bullwhip, Movement Traits, Push & Pull, Gravity Well, Polarity Charge. Asked right before each of those moves t; pays the
// AP and answers what happened, or "" (they are moved). The switch on the row (o.noAnchor) turns it off; an ally isn't resisted; they need the
// ground to dig into (Grounded). by: who moves them (default: the character acting)
function clawAnchor(t, cause, by) {
  by = by || ST;
  if (!t || !clawedFeet(t) || clawFeetIn(t) || clawFeetRec(t).noAnchor) return "";
  if ((by !== t && isAlly(by, t)) || elevOf(t) !== "Grounded" || regFirst("moveBlock", t, "")) return "";
  if (auto("abilityCost")) {
    if ((t.cur.ap | 0) < 1) return "";
    t.cur.ap -= 1;
  }
  const x = tabName(t) + " isn't moved by " + cause + ": Clawed Feet dug into the ground (−1 AP)";
  if (t !== ST) (t.log = t.log || []).unshift({ title: "Clawed Feet", body: x, turn: t.cur.turn, t: Date.now() });
  return x;
}
// Clawed Hands make Equipping Gloves (except Fingerless) impossible "unless they are Disabled with Retractable"
const clawHandsBlock = (st, what) => {
  const o = recOf(st, "Dangerous Claws");
  return o && /^Hands/.test((tierOf(BYKEY[o.key], o, 1) || [""])[0]) && !clawsIn(st)
    ? what + " can't be Equipped with Clawed Hands (unless Disabled with Retractable)"
    : "";
};
// an entry's inc list: an entry name, a group of entries (Sanitization), a modification on one of their items
// a Cybernetic Body Part: Consumables, Apothecary Concoctions, Regeneration, Life Drain and Life Devour can't restore its HP
const cyPart = (st, p) => {
  const c = st && computeFor(st);
  return !!(c && c.cyber && c.cyber.parts.has(p));
};
// (Power Armor Upgrade) or "Cybernetics: <group> Mod" (any Mod of that group installed)
// Idealized Form: a Characteristic owned at the reset to Level 1 (lvl.ideal.keep) keeps the bonuses it gained by Leveling Up, so its
// level-based bonuses count the Levels before the reset as well (only while the Characteristic isn't Removed)
// "Minions with Characteristics that base certain aspects of it on the Level or Enemy Category of the bearer will defer to the Level
// or Enemy Category of their Creator": whose Level / Category counts for st's Characteristics
const rankOf = st => (st && st.cur && st.cur.minionOf && tabOf(st.cur.minionOf)) || st;
function charLv(st, n) {
  st = rankOf(st);
  const L = (st.lvl && st.lvl.level) | 0 || 1,
    I = st.lvl && st.lvl.ideal;
  return I && (I.keep || []).includes(n) && hasName(st, n) ? L + Math.max(0, (I.from | 0) - 1) : L;
}
// Status Effects a hit's target Negates (kind: "phys" a Physical Status Effect n, "elem" an Elemental imbue n, "tox" Toxicology):
// a Shield that met the hit (p.shieldNeg: Shield Bearer "can Negate … Bleed, Severed, Concussed, All Elemental Status Effects,
// Toxicology"), and Indomitable when the Attack does Zero Damage (Physical, Pure Elemental, Toxicology). The reason, or ""
const SHIELD_NEG = ["Bleed", "Severed", "Concussed"];
function statusNeg(st, p, kind, n) {
  if (!p) return "";
  if (p.shieldNeg && (kind === "elem" || kind === "tox" || (kind === "phys" && SHIELD_NEG.includes(n))))
    return "Negated by the Shield";
  if (
    hasName(st, "Indomitable") &&
    p._dealt != null &&
    (p._dealt | 0) === 0 &&
    (kind === "phys" || kind === "tox" || (kind === "elem" && /: Pure$/.test(n || "")))
  )
    return "Negated by Indomitable (the Attack did no Damage)";
  return "";
}
// Once per Opponent per Turn (Ambush, Assassin): true the first time against that opponent this turn, and marks it
function oncePerOpp(st, key, vs) {
  const c = st.cur.oppOnce || (st.cur.oppOnce = {});
  const u = c[key] && c[key].turn === st.cur.turn ? c[key] : (c[key] = { turn: st.cur.turn, ids: [] });
  if (u.ids.includes(vs)) return false;
  u.ids.push(vs);
  return true;
}
const HUMANOID_G = [
  "Form",
  "Height",
  "Mind",
  "Voice",
  "Personality",
  "Hair",
  "Eyes",
  "Lips",
  "Breast",
  "Nipples",
  "Pussy",
  "Clit",
  "Ass",
  "Womb",
  "Cock",
  "Balls"
];
function incHas(st, n) {
  if (hasName(st, n)) return true;
  if (st.bc.some(o => BYKEY[o.key] && BYKEY[o.key].n === n)) return true;
  if (n.startsWith("group:")) return ownsAny(st, [n]);
  if (n.includes(": ") && typeof ownsAny === "function" && ownsAny(st, [n])) return true;
  if (st.chars.concat(st.traits).some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === n)) return true;
  if (st.items.concat(st.clothes || []).some(o => (o.mods || []).some(m => m && m.n === n))) return true;
  const m = n.match(/^Cybernetics: (\w+) Mod$/);
  if (m) {
    const o = recOf(st, "Cybernetics");
    const cy = o ? advOf(o, BYKEY[o.key]).cy || {} : {};
    return Object.entries(cy).some(([k, v]) => (v | 0) > 0 && k.split("|")[1] === m[1]);
  }
  return false;
}
// Items (Item registry plan): the record's static `item` properties, and lookups by name over the equipped copies
function itemRec(e) {
  const R = e && REGS[e.n];
  return (R && R.item) || {};
}
// an Explosive: the Explosive Item, or an Item given the Explosive Categorization (Egg Nuke's Curse Egg: o.explosive)
const itemExplosive = o => !!o && (!!o.explosive || (BYKEY[o.key] || {}).s === "Explosive");
function itemIs(o, flag) {
  const c = o && o.combo && o.combo.craft; // a Combo Item "has the properties of both"
  return !!itemRec(o && BYKEY[o.key])[flag] || !!(c && itemRec(BYKEY[c.key])[flag]);
}
// Bound tables: Any Head Bound (Multi-Headed's extra Heads too) disables Horny, Prehensile Ponytail and Twintail
const headBound = st => Object.entries(st.bound || {}).some(([p, b]) => b && /^Head( \d+)?$/.test(p));
function itemsNamed(st, n) {
  return (st.items || []).filter(o => itemActive(o) && BYKEY[o.key].n === n);
}
function hasItem(st, n) {
  return itemsNamed(st, n).length > 0;
}
function itemCount(st, n) {
  return itemsNamed(st, n).reduce((a, o) => a + (o.qty || 1), 0);
}
// the Item that plays a role (found:"weapon" …) for code that hands one out
function itemFor(role) {
  const n = Object.keys(REGS).find(k => REGS[k].item && REGS[k].item.found === role);
  return n || "";
}
// does a record do anything the sheet runs (not only static Item properties)? "By hand" is offered only then
function regActs(R) {
  return (
    !!R &&
    Object.keys(R).some(
      k => !["name", "order", "orders", "note", "item", "proficiency", "boosts", "boostKey"].includes(k)
    )
  );
}
// an Item's own events and Use (only its own record; "by hand" skips them)
// o.vanish (materialized: Armory Creation): dropped, unequipped or destroyed, it is gone for good
function itemEvent(st, o, ev, ...a) {
  if (o && ev === "destroyed" && o.mods) o.mods = o.mods.filter(m => !(m && m.n === "Item Flux")); // back to its Original Weight
  if (!o || o.manual) return;
  if (o.vanish && ["unequip", "dropped", "destroyed"].includes(ev)) {
    const i = st.items.indexOf(o);
    if (i >= 0) st.items.splice(i, 1);
    return itemName(o) + " vanishes (materialized)";
  }
  const e = BYKEY[o.key] || {},
    R = REGS[e.n];
  if (!R) return;
  if (typeof R[ev] === "function") return regSafe(R, ev, () => R[ev](st, o, ...a));
}
const recsOf = (st, n) =>
  st.chars
    .concat(st.traits)
    .filter(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === n)
    .concat(itemRecList(st, n, true));
const condLabel = (o, start) => {
  const e = BYKEY[o.key];
  const c = entryConds(e, o, false).find(c => c[0].startsWith(start));
  return c ? c[0] : null;
};
const setCond = (o, start, v) => {
  const l = condLabel(o, start);
  if (!l) return;
  o.c = o.c || {};
  o.c[l] = !!v;
};
// whether what is worn covers a zone. A piece can cover only some zones of a clothing part (cov.parts[part].onlyZ, coverZones): a
// Chastity Cage the Cock, not the Pussy. Pasties cover the Pussy / Clit, not the Cock
function zoneCovIn(C, z) {
  const c = C.cov.parts[ZONE_PART[z]];
  return !!(c && c.covered) && !(c.onlyZ && !c.onlyZ.includes(z)) && !(z === "CK" && c.onlyBy === "Pasties");
}
// cover zones whatever the clothing (compute's caps slot): a part nothing else covers is Covered for these zones only, with the
// piece itself on top
function coverZones(C, zones, name, layer) {
  zones.forEach(z => {
    const p = ZONE_PART[z],
      c = C.cov.parts[p] || (C.cov.parts[p] = { covered: false, top: null });
    if (c.covered && !c.onlyZ && c.onlyBy !== "Pasties") return; // clothing covers all of it
    if (!c.onlyZ) c.onlyZ = c.onlyBy === "Pasties" ? ["P", "CT", "B", "N"] : [];
    delete c.onlyBy;
    if (!c.onlyZ.includes(z)) c.onlyZ.push(z);
    c.covered = true;
    if (!c.top) c.top = { layer, name, armor: false };
  });
}
const zoneCovered = (st, z) => zoneCovIn(computeFor(st), z);
const elemOf = n => String(n).split(":")[0].trim();
// fn() with t as the active character
function asTab(t, fn) {
  const pS = ST,
    pC = C;
  ST = t;
  C = compute(t);
  try {
    return fn();
  } finally {
    ST = pS;
    C = pC;
  }
}
const DICE_STEPS = [200, 100, 75, 50, 25, 10];
const diceDown = (d, n) => {
  let i = DICE_STEPS.indexOf(d);
  if (i < 0) i = DICE_STEPS.findIndex(x => x <= d);
  i += n;
  return i >= DICE_STEPS.length ? 0 : DICE_STEPS[i];
};
const ALL_ROLLS = ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES", "BAR", "SHD"];
const ROLL_KEY = /^(ATT|GRA|LEW|CUR|VIO|EVA|ESC|STR|RES|BAR|SHD|OFF|REACT|C5|CORE)$/;
const isRollMod = k => {
  const p = parseKey(k);
  return p.op === "+" && ROLL_KEY.test(p.k);
};
const spMaxOf = st => computeFor(st).stats.SP | 0;
// t makes a Sensitivity Roll now (as the active character); returns the Mana it cost them (Suckle, Refresh)
function sensManaLost(t, zone, label) {
  const pS = ST,
    pC = C;
  ST = t;
  C = compute(t);
  const b = t.cur.mm | 0;
  try {
    sensAs(t, zone, 0, label);
  } finally {
    const lost = Math.max(0, b - (t.cur.mm | 0));
    ST = pS;
    C = pC;
    return lost;
  }
}
// pull t one step closer to st: Far → Near (into their Group), Distant → Far (a Group of their own, Far from st's)
function pullStep(st, t) {
  const rg = rangeBetween(st, t),
    g = groupOf(st);
  if (rg === "Near" || rg === "Self") return rg;
  if (rg === "Far") {
    if (g) placeIn(t, g.id);
    return "Near";
  }
  placeIn(t, "new");
  encNormalize();
  const tg = groupOf(t);
  if (tg && g) ENC.rel[relKey(tg.id, g.id)] = "Far";
  return "Far";
}
// the extraQuiet rule may be a condition (Padded Paws: Grounded, Paws exposed)
const quietOn = t => {
  let q = regRule(t, "extraQuiet");
  if (typeof q === "function") q = q(t);
  // Silence: Opponents can't Target a hidden character under it with Offensive Rolls, nor Evade their Offensive Rolls
  return !!q || !!fxNamed(t, "Silence");
};
// does t's silence (Extra Quiet, Padded Paws, Silence) stop v's Offensive Rolls? Only against someone who would roll the d10 for it:
// not one who smells them (Nosey Snout) or tracks the unseen by ear (Blind Savant). Padded Paws stops Blind Savant and Animal Ears
// too, except Near, where their dice are two tiers down (fxDiceVs)
const pawsQuiet = t => hasName(t, "Padded Paws") && !!REGS["Padded Paws"].rules.extraQuiet(t);
const tracksByEar = v => hasName(v, "Blind Savant") || hasName(v, "Animal Ears");
function quietStops(t, v) {
  const hid = fxFlag(t, "stealth") || fxFlag(t, "invisible"),
    smoke = fxFlag(t, "smoke");
  if (cyBael(t) && pawsQuiet(t) && tracksByEar(v)) return true; // Synthetic Step lists Bael: True Invisibility
  if (!quietOn(t) || !(hid || smoke) || (hid && !smoke && seesThrough(t, v))) return false;
  if (pawsQuiet(t) && tracksByEar(v)) return cyStep(t) || rangeBetween(v, t) !== "Near";
  return !(hid && !smoke && hasName(v, "Blind Savant"));
}
// SP gains go through the spGain calls (Style Is Substance: Flavor of the Moment)
// addSP: a gain never lowers SP that is already above its max
const addSP = (st, n, why) => {
  if (fxFlag(st, "noSPGain")) return; // How Dare You (Dedicated Warrior): no SP gained
  if (typeof n === "number" && REG_N) {
    n = regReduce("spGain", st, n, why);
    if (!n) return;
  }
  const mx = spMaxOf(st);
  const b = st.cur.sp | 0;
  st.cur.sp = Math.max(b, n === "max" ? mx : Math.min(mx, b + n));
  if (st.cur.sp !== b)
    (st.log = st.log || []).unshift({
      title: why,
      body: "SP " + b + " → " + st.cur.sp,
      turn: st.cur.turn,
      t: Date.now()
    });
};
const rollInfoType = info => (info.spell ? "SPELL" : info.key);
// a hit that landed: an Attack / a Spell / a Physical roll (not a special whose record is notPhys: Energy Blast, user ruling 2026-12-26; Breath)
const hitIsAtt = p => p.type === "ATT" && !p.textSpell,
  hitIsSpell = p => p.type === "SPELL" || !!p.textSpell,
  hitIsPhys = p =>
    ["ATT", "GRA", "LEW", "VIO"].includes(p.type) && !p.textSpell && !(p.sr && (REGS[p.sr] || {}).notPhys);
// a free follow-up action next turn (Weapon Mastery, Molester …)
function freeNext(A, k, label) {
  const F = (A.cur.freeNext = A.cur.freeNext || {});
  F[k] = (F[k] | 0) + 1;
  return label + ": a free " + (RNAME[k] || "Spell") + " next turn";
}
// the Shadow made by Shadow Puppetry
const shadowOf = st => TABS.find(t => t.id && t.id.name === "Shadow of " + tabName(st));
// Spells that help an ally (Soteriology, Tribute)
const HELP_SPELLS = ["Cleanse", "Purify", "Purge", "Revive", "Detox"];
// the roll being set up: a Spell (Combat Spell, Magic Trait Spell or Mana Barrier) / a Physical Attack
const rollIsSpell = () => {
  const t = ST.roll.type || "";
  return t.startsWith("SPELL:") || t.startsWith("TSPELL:") || t === "BAR";
};
const physAttack = () => ST.roll.type === "ATT" && !curTraitSpell();
// a Characteristic that turns into another (Clean Conscience → Perverted Thoughts, Starry → Jaded)
// Defeat Condition (Base Mechanics): Main Body at 0 HP; Heroines also need 1000+ PP or an Ejaculation (in Refractory)
// a character converted to another side (Heroic Brainwashing, Heroine Fallen): Short-Term ends at the converter's Defeat,
// Long-Term at their own, Permanent never (convEnd checks at each End Turn)
const CONV_MODES = ["Short-Term", "Long-Term", "Permanent"];
function convertTo(t, by, mode, src) {
  if (!t.conv) t.conv = { was: t.side || null };
  Object.assign(t.conv, { by: TAB_ID(by), mode: mode || "Short-Term", src });
  // Heroine Fallen: when converted, her Corruption Stage is temporarily raised to Damned (engine.js reads conv.stage)
  if (src === "Heroine Fallen") t.conv.stage = "Damned";
  t.side = sideOf(by);
  return "now on " + tabName(by) + "'s side (" + t.conv.mode + ")";
}
function convEnd(st, notes) {
  const c = st.conv;
  if (!c || c.mode === "Permanent") return;
  const by = tabOf(c.by);
  if (c.mode === "Short-Term" ? !by || defeatedNow(by) : defeatedNow(st)) {
    if (c.was) st.side = c.was;
    else delete st.side;
    delete st.conv;
    notes.push(
      c.src + " ended (" + (c.mode === "Short-Term" ? "the converter" : "they") + " Defeated): back to their own side"
    );
  }
}
const convSel = k =>
  sel(
    "",
    CONV_MODES.map(m => [m, m]),
    "Short-Term",
    'class="abil-in" data-in="' + k + '" style="width:auto"'
  );
// Oral Lewd / Violate gives no Pleasure or Sensitivity Roll unless one of these is on either character (Base Mechanics, Oral Pleasure)
const ORAL_SENS = ["Aphrodisiac Cum", "Aphrodisiac Breath", "Aphrodisiac Fluid", "Cumdiction", "Sensitivity"];
// Violove: "All Lewd and Violate Rolls against Oral will be capable of forcing … Oral Sensitivity Rolls while Bound"
const violoveOral = t => {
  const o = cOn(t, "Violove");
  return !!o && !!bcS(o).on && Object.values(t.bound || {}).some(Boolean);
};
const oralSensOk = (...T) =>
  T.some(t => t && (violoveOral(t) || regOwned(t).some(([, e]) => e && ORAL_SENS.includes(e.n))));
// Body Part Actions (Base Mechanics): the rolls each body part makes by default, and those entries add. Shown as a warning on the
// roll panel, not a block (other entries can add actions too). Evasion, Struggle, Resistance and Sensitivity: any part
const PART_ACTS = [
  [/Arm$/, "ATT GRA LEW VIO CUR ESC SPELL", {}],
  [/^Mouth/, "LEW CUR", { ATT: ["Sharp Fangs"], GRA: ["Multi-Legged", "Sharp Fangs"] }],
  [
    /Leg$/,
    "EVA ESC",
    {
      ATT: ["Battle Dancer", "Armless"],
      LEW: ["Battle Dancer"],
      CUR: ["Battle Dancer", "Armless"],
      SPELL: ["Battle Dancer"]
    } // Armless: Legs Attack / Curse
  ],
  [/^Main Body$/, "ESC", { GRA: ["Amorphous Blob"], ATT: ["Armless"] }], // Armless: the Main Body Attacks
  [/^Hair/, "", { ATT: ["Tangled"], GRA: ["Tangled"] }],
  [/^Breast/, "LEW CUR", { GRA: ["Sweet Suffocation"] }],
  [/^Nipple/, "LEW CUR", { ATT: ["Cybernetics"] }],
  [/^Ass$/, "LEW VIO CUR", { ATT: ["Weapon Of Ass Destruction"] }],
  [/^Pussy$/, "LEW VIO CUR", {}],
  [/^Clit$/, "", { SPELL: ["Cybernetics"] }],
  [/^Cock$/, "LEW VIO CUR", {}],
  [/Tentacle|^Roots$/, "ATT GRA LEW VIO CUR ESC SPELL", {}], // Roots: "the Same Actions as a Tentacle"
  [/^Mushroom Cap$/, "", {}],
  [
    /Tongue/,
    "LEW SPELL",
    {
      ATT: ["Beast Tongue"],
      GRA: ["Beast Tongue"],
      VIO: ["Beast Tongue"],
      CUR: ["Beast Tongue"],
      ESC: ["Beast Tongue"]
    }
  ],
  [/Tail/, "ATT GRA LEW VIO CUR", {}],
  [/Horn/, "ATT", { SPELL: ["Horny"] }],
  [/^Snake Body/, "GRA", {}],
  [/Wing/, "ATT GRA", {}] // Body Part Interaction: Wings | Attack | Grapple
];
function partActWarn(st, part, type) {
  if (!part || !type || ["EVA", "STR", "RES", "SEN"].includes(type) || /^Item:/.test(part)) return "";
  // Headless: unable to use Oral Rolls (nothing is done with a Mouth or Tongue they don't have)
  if (/^(Mouth|Tongue|Long Tongue)/.test(part) && hasName(st, "Headless")) return "Headless: no Oral Rolls (no Mouth)";
  const sr = type.startsWith("SR:") ? SR[type.slice(3)] : null; // a Special by the roll it makes
  const k = type.startsWith("SPELL") || type.startsWith("TSPELL") || (sr && sr.spell) ? "SPELL" : sr ? srKey(sr) : type;
  const row = PART_ACTS.find(([re]) => re.test(part));
  if (!row) return "";
  const [, d, opt] = row;
  if (d.split(" ").includes(k)) return "";
  const by = opt[k] || [];
  if (by.some(n => hasName(st, n))) return "";
  return (
    part +
    " doesn't make " +
    (RNAME[k] || "Spells") +
    " Rolls by default" +
    (by.length ? " (needs " + by.join(" or ") + ")" : "")
  );
}
// Metaphysical Actions (Base Mechanics): Mind not at 600+ PP; Voice not during Oral Penetration, gagged or silenced, one a turn; Soul not
// with a Special Status Effect. The Voice once-a-turn mark is a module variable (not saved state)
const META_USED = new Map();
// a rulebook list of what someone has ("Fuzzy Fluff: Slick", "Slippery Slime", "group:Gyrokinesis"): an entry named exactly that, an
// entry with that option (its first or second tier's label starts with it), or any Characteristic / Trait of that group
function ownsAny(st, L) {
  return L.some(x => {
    if (x.startsWith("group:")) {
      const g = x.slice(6);
      return st.chars.concat(st.traits).some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === g);
    }
    if (hasName(st, x)) return true;
    const i = x.indexOf(": ");
    if (i < 0 || E.some(e => e.n === x)) return false;
    const n = x.slice(0, i),
      opt = x.slice(i + 2);
    return st.chars.concat(st.traits).some(o => {
      const e = o.on !== false && BYKEY[o.key];
      if (!e || e.n !== n) return false;
      return [tierOf(e, o, 1), tierOf(e, o, 2)].some(t => t && String(t[0]).startsWith(opt));
    });
  });
}
// Silence (Magic): the sound abilities a Silenced character can neither use nor be affected by (Custom Acoustikinesis Spells are
// by hand), and those only Silence on their owner neutralizes (they can't use them either)
const SILENCE_LIST = [
  "Sticks & Stones",
  "Come Get Some",
  "High-Pitched Shriek",
  "Ventriloquist",
  "Attack Order",
  "Animal Ears",
  "Draconic Spirit: Debilitating Roar",
  "Musical Instrument",
  "Audio Recorder",
  "Hypnotic Suggestion",
  "Honeyed Words",
  "Hypnagogic Tone",
  "Help Me",
  "Sonic Boom",
  "Autosuggestion",
  "Command",
  "Task",
  "Triggered"
];
const SILENCE_OWN = ["Incantation", "Iron Bell", "Purson: Enochian", "Ronove: Dictate", "Bell Collar"];
// (a Voice ability in a Magical Bond goes mind to mind: Wordless Connection ignores Silence)
// Animalistic, Animal Babble (600+ PP): these voice actions are Disabled too (animalBabble, reg/curse.js)
const BABBLE_VOICE = ["Command", "Task", "Incantation", "Purson: Enochian", "Ronove: Dictate"];
// Shan, No Evil (Hearing): the sound abilities they can neither use nor be affected by, and those they only can't use. noEvil: the
// sense Shan's Authority has stolen from them ("Sight" / "Hearing" / "Understanding"), its effect or undefined
const SHAN_HEAR = SILENCE_LIST.filter(n => !["Animal Ears", "Audio Recorder", "Sonic Boom"].includes(n));
const SHAN_OWN = ["Incantation", "Purson: Enochian", "Ronove: Dictate"];
const noEvil = (st, k) => fxList(st).find(e => e.flags && e.flags.noEvil === k);
const silenceBlock = (st, n) => {
  if (sealMute(st, n)) return sealMute(st, n); // Agares
  if (st === ST && BABBLE_VOICE.includes(n) && typeof animalBabble === "function" && animalBabble())
    return animalBabble();
  const sil = fxFlag(st, "silenced") && (SILENCE_LIST.includes(n) || SILENCE_OWN.includes(n));
  if (!sil && !(noEvil(st, "Hearing") && (SHAN_HEAR.includes(n) || SHAN_OWN.includes(n)))) return "";
  if (typeof telepathic === "function" && telepathic(st) && metaKind(E.find(e => e.n === n)) === "Voice") return "";
  return n + " can't be used " + (sil ? "under Silence" : "without Hearing (Shan: No Evil)");
};
const metaKind = e => (((e && e.meta) || "").match(/Metaphysical: (Mind|Voice|Soul)/) || [])[1] || "";
// a Spell header's "Can only be Cast with Anima" and "Requires an Equipped Soul Fragment" (Animakinesis)
const soulFragOn = st => (st.items || []).some(x => x.eq !== false && !x.dropped && /Soul Fragment/.test(itemName(x)));
function soulReqBlock(st, e) {
  const m = (e && e.meta) || "";
  if (/Can only be Cast with Anima/.test(m) && !st.cur.anima) return e.n + " can only be Cast with Anima";
  if (/Requires an Equipped Soul Fragment/.test(m) && !soulFragOn(st)) return e.n + " needs an Equipped Soul Fragment";
  return "";
}
// "All Gags prevent the following": Voice actions, whichever Gag it is (worn: {gag: 1})
const gagged = st => wornRule(st, "gag");
// no Understanding (Shan): only activated Traits stop (user ruling 2026-12-23): those whose meta line says Active, or that are an Action
const activated = e =>
  !!e && ["Physical", "Magic", "BCTrait"].includes(e.b) && /\b(Active|Action)\b/.test(e.meta || "");
const knowOff = (st, e) =>
  activated(e) && (st.temps || []).some(t => t.flags && t.flags.noEvil === "Understanding")
    ? e.n + " can't be used without Understanding (Shan: No Evil)"
    : "";
// a Trait that can't be used now: all Traits Disabled (EMP, Airhead, Henshin untransformed …: regOffTest; user ruling 2026-12-23: that
// stops their use, not just their bonuses), or an activated one without Understanding
const traitBlock = (st, e) => {
  if (!e || !["Physical", "Magic", "BCTrait"].includes(e.b)) return "";
  const T = regOffTest(st);
  // "Traits from Enhanced Items can still be used" (Transformative Mech Suit): a Trait an Item lends isn't the Character's own
  const lent = [itemTraitRecs, tcWTRecs, rapeSpellRecs].some(f => f(st).some(o => o.key === e.key));
  return T && T.all && !lent ? e.n + " can't be used: all Traits are Disabled" : knowOff(st, e);
};
function metaBlock(st, e) {
  const cb = cboLockE(st, e); // inside a Combo Spell
  if (cb) return cb;
  const dc = dcStop(st, e); // an Energized Trait has to be shouted (reg/dramatic-call.js)
  if (dc) return dc;
  const kn = traitBlock(st, e);
  if (kn) return kn;
  if (mustGround(e) && elevOf(st) !== "Grounded") return e.n + " Must Be Grounded (" + elevOf(st) + ")";
  const sb = (e && silenceBlock(st, e.n)) || soulReqBlock(st, e);
  if (sb) return sb;
  const k = metaKind(e);
  if (!k) return "";
  if (k === "Mind" && (st.cur.pp | 0) >= 600) return e.n + " (Metaphysical: Mind) can't be used at 600 PP or more";
  if (k === "Voice") {
    // Devil Horns (Cybernetics): a Characteristic or Trait, not a Spell, is made with the Horns instead
    const horn = !["Magic", "Item"].includes(e.b) && hornVoice(st);
    if (!horn && (st.pen.Oral | 0) > 0) return e.n + " (Metaphysical: Voice) is disabled during Oral Penetration";
    if (!horn && gagged(st)) return e.n + " (Metaphysical: Voice) is disabled while gagged";
    if (fxFlag(st, "silenced")) return e.n + " (Metaphysical: Voice) is disabled by Silence";
    if (noEvil(st, "Hearing") && !telepathic(st))
      return e.n + " (Metaphysical: Voice) is disabled without Hearing (Shan: No Evil)";
    const u = META_USED.get(TAB_ID(st));
    if (u && u.turn === st.cur.turn && u.n !== e.n) return "Only one Voice action a turn (" + u.n + " was used)";
  }
  if (k === "Soul" && (st.status || []).some(s => (STATUS[s.name] || {}).t === "Special"))
    return e.n + " (Metaphysical: Soul) is disabled by a Special Status Effect";
  return "";
}
const metaUsed = (st, e) => {
  if (metaKind(e) === "Voice") META_USED.set(TAB_ID(st), { turn: st.cur.turn, n: e.n });
};
// Defeated: the Main Body at 0 HP (a Heroine only at 1000 PP or on Ejaculation), unless an entry sets its own condition (defeatAt: "yes" / "no")
const defeatVerdict = (st, sC) => regFirst("defeatAt", st, sC || computeFor(st));
// their own condition, before anything that holds it off: the Main Body at 0 HP, a Heroine only at 1000 PP or on Ejaculation
const defeatRaw = st => {
  const sC = computeFor(st);
  if (!sC.parts.some(p => p.n === "Main Body") || sC.hpOf("Main Body") > 0) return false;
  return st.id.type !== "Heroine" || (st.cur.pp | 0) >= 1000 || (st.ejac && st.ejac.refractory > 0);
};
const defeatedNow = st => {
  const v = defeatVerdict(st, computeFor(st));
  return v ? v === "yes" : !!defeatRaw(st);
};
// Key Terms, Defeated: Character can no longer make Any Action (in battle)
const defeatGate = st =>
  st && st.cur && st.cur.inBattle && defeatedNow(st) ? tabName(st) + " is Defeated: no Actions" : "";
const swapChar = (st, from, to, why) => {
  const o = st.chars.find(x => BYKEY[x.key] && BYKEY[x.key].n === from);
  const e = E.find(x => x.n === to && x.b === "Body");
  if (!o || !e) return;
  o.key = e.key;
  delete o.c;
  (st.log = st.log || []).unshift({ title: from + " → " + to, body: why, turn: st.cur.turn, t: Date.now() });
};
// infinite HP: Immortal (the Main Body; every part with Undead) and an Otherworldly Entity (every part)
const entityOf = st => st && st.cur && st.cur.entity;
function infiniteParts(st) {
  if (entityOf(st)) return "all";
  if (!hasName(st, "Immortal") || (st.temps || []).some(e => e.flags && e.flags.triaMortal)) return null; // Tria Prima: 1 HP
  return hasName(st, "Undead") ? "all" : "main";
}
const isInf = (st, part) => {
  const k = infiniteParts(st);
  return k === "all" || (k === "main" && part === "Main Body");
};

// ---- Elemental Status Effects (C5): Frigid halves One Offensive Roll of Choice (Two while Wet), Chilled One Reactionary Roll
const STATUS_PICK = {
  Frigid: ["ATT", "GRA", "LEW", "CUR", "VIO"],
  Chilled: ["EVA", "ESC", "STR", "RES", "BAR"]
};
// one Roll for each affected Body Part (Cold Front: s.parts), Frigid two while Wet
const PICK_F = ["pick", "pick2", "pick3", "pick4", "pick5"];
const statusPickN = (st, s) =>
  Math.max(1, (s.parts || []).length) * (s.name === "Frigid" && (st.status || []).some(x => x.name === "Wet") ? 2 : 1);
function statusPicks(st, s) {
  const L = STATUS_PICK[s.name];
  if (!L) return [];
  const n = statusPickN(st, s);
  if (n >= L.length) return L; // every one of them
  return PICK_F.map(f => s[f])
    .slice(0, n)
    .filter((k, i, a) => L.includes(k) && a.indexOf(k) === i);
}
function statusPickMods(st, s) {
  const P = statusPicks(st, s);
  return P.length ? Object.fromEntries(P.map(k => [k + "/", 2])) : null;
}
function statusPickHTML(st, s, i) {
  if (s.name === "Petrified") return petrifyPickHTML(st, s, i);
  if (s.name === "Dazzled") return dazzPickHTML(st, s, i);
  const L = STATUS_PICK[s.name];
  if (!L) return "";
  if (statusPickN(st, s) >= L.length)
    return `<div class="small">Halved: every ${s.name === "Frigid" ? "Offensive" : "Reactionary"} Roll (${statusPickN(st, s)} Body Parts affected)</div>`;
  const opts = [["", "— pick a roll —"]].concat(L.map(k => [k, RNAME[k] || k]));
  const one = (f, lab) => sel(`status.${i}.${f}`, opts, s[f] || "", `style="width:auto" aria-label="${lab}"`);
  return `<div class="small">Halved: ${one("pick", s.name + ": halved roll")}${PICK_F.slice(1, statusPickN(st, s))
    .map((f, j) => " " + one(f, s.name + ": halved roll " + (j + 2)))
    .join("")}</div>`;
}
// Mindbreak: the threshold (80 from the status; 50 from a Sensitivity result; −10 per failed roll), kept on the status
function mindbreakNeed(st, set) {
  const s = (st.status || []).find(x => x.name === "Mindbreak");
  if (!s) return 80;
  if (set != null && s.need == null) s.need = set;
  return s.need ?? 80;
}
function mindbreakRoll(st) {
  const s = (st.status || []).find(x => x.name === "Mindbreak");
  if (!s) return;
  const need = mindbreakNeed(st);
  if (rollCheck(st, "RES", need, "Mindbreak")) {
    st.status = st.status.filter(x => x !== s);
    log("Mindbreak", "regained their senses");
  } else {
    s.need = Math.max(0, need - 10);
    log("Mindbreak", "failed: the next roll needs " + s.need);
  }
}

// ---- a Virginity taken (Penetration Stage 5 of that hole: Deepthroat / Fully Stuffed / Uterus Pounded): the Characteristic is
// Removed and Automatically replaced (Herbivore → Stud is its own landed hook)
const VIRGIN_SWAP = {
  "Oral Innocence": ["Oral", "Popped Throat Barrier"],
  "Unstretched": ["Ass", "Forbidden Pleasure"],
  "Untouched Flower": ["Pussy", "Deflowered"]
};
function virginSwap(st, o) {
  const e = o && BYKEY[o.key],
    sw = e && VIRGIN_SWAP[e.n];
  if (!sw || ((st.pen || {})[sw[0]] | 0) < 5) return;
  const to = E.find(x => x.n === sw[1] && x.b === "Body");
  if (!to) return;
  o.key = to.key;
  o.tier = 0;
  (st.log = st.log || []).unshift({
    title: e.n + " → " + sw[1],
    body: sw[0] + " Virginity taken: " + e.n + " is replaced with " + sw[1],
    turn: st.cur.turn,
    t: Date.now()
  });
}
REG("Oral Innocence", { order: 30, sync: virginSwap });
REG("Unstretched", { order: 30, sync: virginSwap });
REG("Untouched Flower", { order: 30, sync: virginSwap });

// ---- Brittle (C5): All Attacks against the Brittle Body Part will inflict the appropriate Physical Status Effect (the Head
// Concussed, an Arm or Leg Broken, a Tail / Tentacle / Tongue Severed, any other part Bleed); a Brittle with no part kept: any part
function brittlePick(st, p) {
  if (!p || p.type !== "ATT" || (p.imbue && p.imbue.length)) return "";
  const part = p.part || "Main Body";
  if (!(st.status || []).some(s => s.name === "Brittle" && (s.part == null || s.part === part))) return "";
  return part === "Head"
    ? "Concussed"
    : /Arm|Leg/.test(part)
      ? "Broken"
      : /Tail|Tentacle|Tongue|Hair Tendril/.test(part)
        ? "Severed"
        : "Bleed";
}

// ---- Petrified (C5): the Petrified Body Parts (s.pp: {part: true}; chosen by the Character, the part hit first) behave as if they
// were Bound and are Immune to All Offensive Rolls. The Head cannot be Petrified until All Other Body Parts are; a Petrified Head
// Defeats them. Removed at the End of Battle (the status).
const petrRec = st => (st.status || []).find(s => s.name === "Petrified");
function petrParts(st) {
  const s = petrRec(st);
  return s ? Object.keys(s.pp || {}).filter(k => s.pp[k]) : [];
}
const petrifiedAt = (st, part) => !!part && petrParts(st).includes(part);
function petrHeadOK(st, s) {
  const P = computeFor(st)
    .parts.map(p => p.n)
    .filter(n => n !== "Head");
  return P.every(n => (s.pp || {})[n]);
}
// a zone's clothing part (Chest, Genitalia …) is the Main Body
const petrPart = (st, part) => (computeFor(st).parts.some(p => p.n === part) ? part : "Main Body");
function petrifyAdd(st, s, part) {
  part = petrPart(st, part);
  if (part === "Head" && !petrHeadOK(st, s)) return;
  (s.pp = s.pp || {})[part] = true;
}
function petrifySync(st) {
  const s = petrRec(st);
  if (s && s.pp && s.pp.Head && !petrHeadOK(st, s)) delete s.pp.Head;
  const P = petrParts(st);
  st.bound = st.bound || {};
  st.boundBy = st.boundBy || {};
  P.forEach(p => {
    if (!st.bound[p]) {
      st.bound[p] = true;
      st.boundBy[p] = { by: null, name: "Petrified", petr: 1 };
    }
  });
  for (const p in st.boundBy)
    if (st.boundBy[p] && st.boundBy[p].petr && !P.includes(p)) {
      st.bound[p] = false;
      delete st.boundBy[p];
    }
}
// an Offensive Roll (or Combat Spell) aimed at a Petrified Body Part: Immune
function petrifiedIn(t, P) {
  if (!t || !P || P.blockedBy || !(OFFR.includes(P.type) || P.type === "SPELL")) return;
  const part = P.part || (P.zone && ZONE_PART[P.zone]);
  const pp = part && petrPart(t, part);
  if (pp && petrifiedAt(t, pp)) P.blockedBy = "Petrified " + pp + ": Immune to Offensive Rolls";
}
function petrifyPickHTML(st, s, i) {
  const head = petrHeadOK(st, s);
  return (
    `<div class="small">Petrified: ` +
    computeFor(st)
      .parts.map(p =>
        p.n === "Head" && !head && !(s.pp || {}).Head
          ? `<label class="inline muted" title="The Head cannot be Petrified until All Other Body Parts are"><input type="checkbox" disabled>Head</label>`
          : chk(`status.${i}.pp.${p.n}`, (s.pp || {})[p.n], p.n)
      )
      .join(" ") +
    `</div>`
  );
}
// Being stone, Petrified Body Parts are incapable of performing Reactionary Rolls: one made with a Petrified part (the Main Body
// when the roll names no part)
const PETR_REACT = ["EVA", "ESC", "STR", "RES", "BAR"];
function petrifyBlock(st) {
  const r = st.roll || {};
  if (!PETR_REACT.includes(r.type) || !petrParts(st).length) return;
  const part = r.part ? petrPart(st, r.part) : "Main Body";
  if (petrifiedAt(st, part)) return ["Petrified " + part, "No Reactionary Rolls with a Petrified Body Part"];
}
// ---- Dazzled (C5): Roll Two 5 Sided Dice to Determine which Offensive and Reactionary Rolls they will use. An Offensive Roll that
// can't be used in the current situation wastes their AP; a Reactionary Roll that isn't possible Automatically Fails.
// The Offensive d5 is kept on the status (s.off) until that roll is made or the AP is wasted; the Reactionary d5 is rolled for each
// incoming roll (p.dazzR).
const DAZ_OFF = ["ATT", "LEW", "CUR", "GRA", "VIO"],
  DAZ_REACT = ["EVA", "BAR", "ESC", "STR", "RES"];
const dazzRec = st => (st && st.status ? st.status.find(s => s.name === "Dazzled") : null);
function dazzBlock(st) {
  const s = dazzRec(st),
    t = (st.roll || {}).type;
  if (!s || !OFFR.includes(t)) return;
  if (!s.off && peekMay("Dazzled: a d5 picks the one Offensive Roll they can use")) return;
  if (!s.off) {
    s.off = rnd(5);
    log("Dazzled: d5 = " + s.off, RNAME[DAZ_OFF[s.off - 1]] + " is the Offensive Roll they use");
  }
  const k = DAZ_OFF[s.off - 1];
  if (t !== k)
    return [
      "Dazzled",
      "The d5 picked " +
        RNAME[k] +
        ": only that Offensive Roll can be made (if it can't be used now, Waste the AP on the status row)"
    ];
}
function dazzAfter(st, c) {
  const s = dazzRec(st);
  if (s && s.off && OFFR.includes((c && c.key) || (st.roll || {}).type)) delete s.off;
}
function dazzChain(st, L, p) {
  if (!dazzRec(st) || !p || !L) return L;
  if (p.dazzR == null) {
    p.dazzR = rnd(5);
    p.label = (p.label || "") + " (Dazzled d5 = " + p.dazzR + ": " + RNAME[DAZ_REACT[p.dazzR - 1]] + " only)";
  }
  const k = DAZ_REACT[p.dazzR - 1];
  return L.map(g => [].concat(g).filter(x => x === k)).filter(a => a.length);
}
function dazzPickHTML(st, s, i) {
  const k = s.off && DAZ_OFF[s.off - 1];
  return (
    `<div class="small">Offensive Roll (d5): ` +
    (k
      ? `${s.off} · <b>${esc(RNAME[k])}</b> <button class="sm" data-a="dazzWaste" title="It can't be used now: 1 AP is wasted and the next Offensive Roll rolls the d5 again">Waste the AP</button>`
      : `<span class="muted">rolled at their next Offensive Roll</span>`) +
    ` · Reactionary Roll: a d5 for each incoming roll (none possible = an automatic fail)</div>`
  );
}
const DAZZ_ACT = {
  dazzWaste() {
    const s = dazzRec(ST);
    if (!s || !s.off) return;
    ST.cur.ap = Math.max(0, (ST.cur.ap | 0) - 1);
    log("Dazzled", RNAME[DAZ_OFF[s.off - 1]] + " can't be used: 1 AP wasted");
    delete s.off;
    commit();
  }
};
// ---- Held Items (Items, Secondary Item Categories): "A Limb with a Held Item will have its Actions limited to only the abilities the
// Item is capable of performing": a Grapple, Lewd or Violate made with that limb must use the Item it holds (the roll names its id);
// an Attack with it is the Item's own action (a Weapon, Whirlwind Dance with a Musical Instrument)
const HELD_ACTS = ["GRA", "LEW", "VIO"];
function heldBlock(st) {
  const R = st.roll || {};
  if (!HELD_ACTS.includes(R.type) || !R.part || typeof heldOn !== "function") return;
  if (dsdPart(st)) return; // the Dildo in both: the roll is the Pussy's, whatever part is still picked (item-expendables.js)
  const H = heldOn(st, R.part);
  if (!H.length) return;
  const ids = new Set(Object.values(R).filter(v => typeof v === "string" || typeof v === "number"));
  if (H.some(o => ids.has(o.id))) return;
  return [
    "Holding " + H.map(o => BYKEY[o.key].n).join(", "),
    R.part + " is limited to what the Item can do: use the Item, or a free limb"
  ];
}
