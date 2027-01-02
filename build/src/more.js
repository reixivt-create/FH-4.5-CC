// ======================= SHARED MECHANICS (formerly "remaining entries") =======================
// Bonds, movement with companions, item / tech / form helpers, effects that resist once per turn, and the hook points
// whose records came from here (turn start, damage, defence, targets, casting). The entries themselves are registry records.
const TIERS5 = ["Minor", "Moderate", "Major", "Monumental", "Magnificent"];
const tierN = t => Math.max(0, TIERS5.indexOf(t));
const isRanged = p => /Ranged|Sharpshooter|Vacuum Blast|Think Fast/i.test((p.label || "") + " " + (p.using || ""));
const curTotalHP = st => {
  const c = computeFor(st);
  return c.parts.reduce((a, p) => a + c.hpOf(p.n), 0);
};
const pctOf = p => (p.pct != null ? p.pct : 0.5);
const pctMult = (p, arr) => (p > 0.8 ? arr[0] : p > 0.6 ? arr[1] : p > 0.4 ? arr[2] : p > 0.2 ? arr[3] : arr[4]);
function rollTotal(st, k) {
  const sC = computeFor(st);
  const d = sC.dice[k] || 100,
    r = eliBest(st, rnd(d), d);
  return {
    raw: r,
    dice: d,
    total: oriasTake(st, k) || fl(r * ((sC.rolls[k] || {}).factor || 1)) + ((sC.rolls[k] || {}).add | 0)
  };
}
// a new character tab beside `near` (minions, duplicates, bodies)
function spawnTab(st, near, side) {
  st.uid = uid();
  st.incoming = [];
  st.sensQ = [];
  st.log = [];
  st.prompts = [];
  if (side) st.side = side;
  const s = migrate(st) || st;
  TABS.push(s);
  const g = groupOf(near);
  if (g) g.members.push(TAB_ID(s));
  return s;
}
const removeTab = t => {
  const i = TABS.indexOf(t);
  if (i >= 0) TABS.splice(i, 1);
  ENC.groups.forEach(g => (g.members = g.members.filter(m => m !== TAB_ID(t))));
  encNormalize();
};
// direct incoming roll built by hand (reflections, redirections, Magic Mimicry)
function pushIncoming(to, from, o) {
  if (REG_N && pillarStop(to, from, o)) return; // a standing Pillar takes it (reg/elemental-tech.js)
  (to.incoming = to.incoming || []).push(
    Object.assign(
      {
        id: uid(),
        fromId: TAB_ID(from),
        from: tabName(from),
        done: [],
        tried: [],
        part: "Main Body",
        zone: "P",
        bstr: 50
      },
      o
    )
  );
}

// ======================= DEFENSIVE REACTIONS =======================

// ======================= STATUS UPGRADES & NEW EFFECTS =======================
// start of a turn (turnStart orders 20–21, in four bands around the shared steps): effects resisted once per turn
// (Phantom Pain, Time Shift, Baleful Transformation, Possession, Meld, Aphrodisiac Fluid), Pain To Pleasure, Forced Bond, Voodoo Protection
function moreTurnStart(st, notes) {
  const N = x => {
    if (x) notes.push(x);
  };
  const sC = computeFor(st);
  regFire("turnStart@20-20.1", st, notes);
  // resist-once-per-turn effects: [effect name prefix, flag key holding the original roll]
  [
    ["Phantom Pain", "phantomStr"],
    ["Time Shift", "resistStr"],
    ["Baleful Transformation", "resistStr"],
    ["Possessed", "resistStr"],
    ["Meld", "resistStr"],
    ["Aphrodisiac Fluid", "aphroFluid"]
  ].forEach(([n, k]) => {
    st.temps
      .filter(e => e.name.startsWith(n) && e.flags && e.flags[k])
      .forEach(e => {
        // Defeated while Transformed: "unable to make Resistance Rolls to Remove the Transformation until they have a Long Rest"
        if (e.flags.balefulLock) return N(n + ": Defeated while Transformed, no Resistance Roll until a Long Rest");
        const bonus = e.bonus | 0;
        const rt = rollTotal(st, "RES"),
          r = rt.total + bonus;
        const need = n === "Meld" ? 50 : e.flags[k];
        if (r >= need) {
          if (n === "Baleful Transformation" && !e.stage2) {
            e.stage2 = 1;
            e.mods = {};
            e.dis = [];
            e.flags = Object.assign({ resistStr: e.flags.resistStr }, e.flags.balefulLock ? { balefulLock: 1 } : {});
            const bc = computeFor(st);
            bc.parts.forEach(x => {
              if (st.hp[x.n] != null) st.hp[x.n] = Math.min(st.hp[x.n], bc.maxOf(x.n));
            });
            e.note = "Special Effects removed; one more successful Resistance ends the Transformation";
            N(n + ": Resistance " + r + " vs " + need + ": Special Effects removed");
            return;
          }
          if (n === "Meld" && r < 90) {
            N("Meld: Resistance " + r + ": not influenced this turn");
            return;
          }
          removeEffect(st, e.id);
          N(n + ": Resistance " + r + " vs " + need + ": undone");
        } else {
          e.bonus = bonus + 5;
          N(n + ": Resistance " + r + " vs " + need + ": failed (+5 next time)");
          // Aphrodisiac Fluid: a failed Resistance Roll in the bottom 20% of its dice inflicts Weakness (Base Mechanics, ruling 2026-11-27)
          if (k === "aphroFluid" && rt.raw <= fl(rt.dice * 0.2))
            N(specialOnHit(st, "Weakness", "Aphrodisiac Fluid", { defBot: 1 }));
        }
      });
  });
  regFire("turnStart@20.1-20.2", st, notes);
  regFire("turnStart@20.2-20.25", st, notes);
  regFire("turnStart@20.25-21", st, notes);
  regFire("turnStart@21-45", st, notes);
}

// the Special Six Stages (Vore-ior: Oral; Unbirth Reincarnation: Pussy): the swallower's Pleasure ×2 / ×3 / ×4 (devourStage, the
// Sensitivity Roll), the Opponent's Attack Disabled from Stage 3, Defeated at Stage 6 (Vore-ior's always defeatAt)
const DEVOUR = [
  "",
  "Licking Lips / Labia Shut Tight",
  "Partly Inside (Pleasure ×2)",
  "Halfway Devoured (Pleasure ×2) · their Attacks disabled",
  "Pleasure ×3 · their Attacks disabled",
  "Pleasure ×3 · their Attacks disabled",
  "Full (Pleasure ×4) · Defeated"
];
// the highest Devour stage st is at as the swallower through hole (Oral: Vore, Pussy: Unbirth)
function devourStage(st, hole) {
  const kind = hole === "Oral" ? "Vore" : hole === "Pussy" ? "Unbirth" : "";
  if (!kind) return 0;
  return TABS.reduce((m, t) => {
    const e = t !== st && fxNamed(t, "Devoured (" + kind + ")");
    return e && e.by === TAB_ID(st) ? Math.max(m, e.stage | 0) : m;
  }, 0);
}
function devour(p, kind) {
  const n = "Devoured (" + kind + ")";
  const o = fxNamed(ST, n);
  // Vore-ior: a failed Escape Roll against it "will advance them by Two Stages"
  const esc = !!o && (p.done || []).includes("ESC");
  const s = Math.min(6, (o ? o.stage | 0 : 0) + (esc ? 2 : 1));
  if (o) removeEffect(ST, o.id);
  const A = tabOf(p.fromId),
    emb = kind === "Vore" && !!A && voreEmbig(A); // swallowing under a Magnificent Embiggen (Vore-ior: spat out if it ends early)
  addEffect(ST, {
    name: n,
    src: p.from,
    by: p.fromId,
    emb: emb || (o && o.emb) || undefined,
    stage: s,
    dis: s >= 3 ? ["ATT"] : [],
    flags: s >= 6 ? { noMove: 1, devoured: p.fromId } : {},
    note: "Stage " + s + ": " + DEVOUR[s]
  });
  const more =
    kind === "Vore"
      ? (s >= 6 ? voreFull(A, ST) : "") + (esc ? voreSens(A) : "")
      : (A ? " · " + sensAs(A, "P", 0, "Unbirth (Pussy)") : "") + (s >= 6 ? unbirthFull(A, ST) : "");
  return kind + " Stage " + s + ": " + DEVOUR[s] + (esc ? " (failed Escape: +2 Stages)" : "") + more;
}

// Embiggen / Miniaturize: the Height Characteristics they Disable (switched off while it lasts, like the Mech Suit's) and those
// whose Roll Bonuses and Penalties they multiply (engine.js, by the effect's sizeX)
const SIZE_OFF = {
  1: ["Mini", "Shorty", "Petite", "Side Step", "Lost In The Crowd", "Ankle Biter"],
  "-1": ["Lanky", "Statuesque", "Giant", "Unneeded Aggression", "Intimidation", "Long Reach"]
};
const SIZE_UP = {
  1: ["Lanky", "Statuesque", "Giant", "Unneeded Aggression", "Intimidation"],
  "-1": ["Mini", "Shorty", "Petite", "Side Step", "Ankle Biter"]
};
const sizeDir = st => {
  const e = typeof fxFlag === "function" ? fxFlag(st, "heightShift") : null;
  return e ? Math.sign(e.flags.heightShift | 0) : 0;
};
function sizeSync(st) {
  const off = SIZE_OFF[sizeDir(st)] || [];
  st.chars.forEach(x => {
    const n = (BYKEY[x.key] || {}).n;
    if (off.includes(n)) {
      if (x.on !== false) {
        x.on = false;
        x.sizeOff = 1;
      }
    } else if (x.sizeOff) {
      x.on = true;
      delete x.sizeOff;
    }
  });
}
function sizeShift(t, tier, dir) {
  if (ssdHeight(t)) return ssdHeight(t); // reg/toolconv.js
  const i = tierN(tier),
    x = dir > 0 ? [2, 3, 4, 5, 5][i] : [2, 3, 4, 5, 6][i];
  const opp = dir > 0 ? "Miniaturize" : "Embiggen";
  const o = fxNamed(t, opp);
  if (o && tierN(o.tier) <= i) {
    removeEffect(t, o.id);
    return opp + " neutralised";
  }
  t.temps = t.temps.filter(e => e.name !== (dir > 0 ? "Embiggen" : "Miniaturize"));
  const mods = dir > 0 ? { "HP*": x, "MM*": x, "MR/": x } : { "HP/": x, "MM/": x, "MR*": x };
  let extra = "";
  addEffect(t, {
    name: dir > 0 ? "Embiggen" : "Miniaturize",
    src: tabName(ST),
    tier,
    mods,
    flags: Object.assign(
      { heightShift: dir * (i + 1), sizeX: x },
      i === 4 ? (dir > 0 ? { bigMax: 1 } : { miniMax: 1 }) : {}
    ),
    // Magic, Embiggen / Miniaturize: "If Cast as a Magnificent Spell, the Character under its influence will gain Super Giant /
    // Super Mini"
    ...(i === 4 ? { grant: [dir > 0 ? "Super Giant" : "Super Mini"] } : {}),
    note:
      (dir > 0 ? "Bigger" : "Smaller") +
      " (" +
      tier +
      "): Height Characteristic bonuses ×" +
      x +
      "; listed Heights disabled" +
      (i === 4 ? (dir > 0 ? "; Super Giant" : "; Super Mini") : "")
  });
  if (!regFirst("resizeKeep", t, "all")) {
    if (i >= 2) {
      // the exceptions: Enchanted Piercings and Enchanted Jewelry
      const keep = o => /Enchanted/.test((BYKEY[o.key] && BYKEY[o.key].n) || "");
      if (dir > 0) {
        t.clothes.forEach(c => {
          for (const p in c.parts) c.parts[p].cd = 0;
        });
        // Insertables Drop; Most Wearable Items have their Durability reduced to Zero (assumed ruling: their OD)
        t.items.slice().forEach(o => {
          if (!o.eq || o.dropped || keep(o) || !BYKEY[o.key]) return;
          const ip = itemProps(BYKEY[o.key], o);
          if (ip.ins) itemDrop(t, o, "grew");
          else if (!ip.held && ip.od) o.od = 0;
        });
        extra = " · clothing torn apart, Insertables dropped, Wearables broken";
      } else {
        t.items.slice().forEach(o => {
          if (!keep(o)) itemDrop(t, o, "shrank");
        });
        t.clothes.forEach(c => (c.eq = false)); // too small to wear anything: Dropping everything
        extra = " · items and clothing dropped";
      }
    } else if (i === 1) {
      t.clothes.forEach(c => {
        if (c.layer === "Armor" && !regFirst("resizeKeep", t, "armor")) {
          if (dir > 0) for (const p in c.parts) c.parts[p].cd = 0;
          else c.eq = false;
        }
      });
      extra = " · Armor " + (dir > 0 ? "broken" : "dropped");
    }
  }
  return tabName(t) + (dir > 0 ? " grows" : " shrinks") + " (" + tier + ")" + extra;
}

// ======================= MOVEMENT =======================
// voluntary moves drag Followers, Carried allies and Dragged opponents along
function moveCompanions(st, gid) {
  const out = [];
  const g = ENC.groups.find(x => x.id === gid) || groupOf(st);
  TABS.forEach(t => {
    if (t === st) return;
    const f = fxNamed(t, "Following"),
      fb = f && f.flags.follow === TAB_ID(st) && typeof followBlock === "function" ? followBlock(t, st) : "";
    if (fb) out.push(fb);
    else if (f && f.flags.follow === TAB_ID(st)) {
      BC_VOLUNTARY++;
      try {
        placeInRaw(t, (groupOf(st) || {}).id);
      } finally {
        BC_VOLUNTARY--;
      }
      // Follow! with Dedicated Warrior (~Movement~): One Extra Action each time they follow someone (user ruling 2026-11-21)
      if (regRule(t, "followAction") && dwFor(t, "followAction")) {
        t.cur.ap = (t.cur.ap | 0) + 1;
        out.push(tabName(t) + " follows (+1 AP)");
      } else out.push(tabName(t) + " follows");
    }
    const c = fxNamed(t, "Carried");
    if (c && c.flags.carriedBy === TAB_ID(st)) {
      BC_VOLUNTARY++;
      try {
        placeInRaw(t, (groupOf(st) || {}).id);
      } finally {
        BC_VOLUNTARY--;
      }
      out.push(tabName(t) + " is carried along");
    }
  });
  out.push(
    ...regFire("companions", st, g)
      .flat()
      .filter(x => typeof x === "string")
  );
  if (out.length) st.log.unshift({ title: "Moved together", body: out.join(" · "), turn: st.cur.turn, t: Date.now() });
}
let placeInRaw = null;
{
  const pi = placeIn;
  placeInRaw = pi;
  placeIn = function (st, gid) {
    const r = pi(st, gid);
    symMoved(st); // a Symbiont and its Host can't be separated
    if (BC_VOLUNTARY === 1 && !st._moving) {
      st._moving = 1;
      try {
        moveCompanions(st, gid);
      } finally {
        delete st._moving;
      }
    }
    return r;
  };
}

// ======================= LINKED CHARACTERS (bonds) =======================
// Intertwined Stars (the Telepathy bonds are ENC.links: reg/telepathy.js)
const BOND_KINDS = { "Intertwined Stars": "" };
function bondsOf(st, kind) {
  return (ENC.bonds || []).filter(b => (!kind || b.kind === kind) && b.members.includes(TAB_ID(st)));
}
function endBond(st, kind) {
  ENC.bonds = (ENC.bonds || []).filter(b => !(b.kind === kind && b.members.includes(TAB_ID(st))));
  TABS.forEach(t => {
    t.temps = t.temps.filter(e => !e.name.startsWith(kind));
    if (kind === "Intertwined Stars") t.traits = t.traits.filter(o => o.copied !== "Intertwined Stars");
  });
}
// the bond Spells share one effect
const bondSpell = k => t => {
  if (t === ST) return "choose another character";
  ENC.bonds = (ENC.bonds || []).filter(b => !(b.kind === k && b.members.includes(TAB_ID(t))));
  const role = BOND_KINDS[k];
  ENC.bonds.push({
    kind: k,
    members: [TAB_ID(ST), TAB_ID(t)],
    special: role ? TAB_ID(role === "Protector" ? ST : t) : null,
    by: TAB_ID(ST)
  });
  [ST, t].forEach(x =>
    addEffect(x, {
      name: k + (role ? " (" + (TAB_ID(x) === ENC.bonds[ENC.bonds.length - 1].special ? role : "bonded") + ")" : ""),
      src: tabName(ST),
      note: "Bonded with " + tabName(x === ST ? t : ST)
    })
  );
  if (k === "Intertwined Stars") {
    const cp = (a, b) =>
      a.traits.forEach(o => {
        if (!o.copied && !b.traits.some(x => x.key === o.key))
          b.traits.push({
            id: uid(),
            key: o.key,
            tier: o.tier | 0,
            tier2: 0,
            v: 0,
            k: {},
            c: {},
            on: true,
            copied: "Intertwined Stars",
            free: true
          });
      });
    cp(ST, t);
    cp(t, ST);
  }
  return (
    k +
    ": " +
    tabName(ST) +
    " and " +
    tabName(t) +
    (role ? " (" + (role === "Protector" ? tabName(ST) : tabName(t)) + " is the " + role + ")" : "")
  );
};

// ======================= CASTING OPTIONS =======================
// characters Sacratus hits harder (the Sacratus record's imbue and damage)
const UNHOLY = ["Undead", "Demonic"],
  unholy = st => fallenMG(st) || UNHOLY.some(n => hasName(st, n)); // and a Fallen Magical Girl

// ======================= ITEMS =======================
// Held items sit on a limb (o.slot): an Arm, Tail, Long Tongue or Tentacle (Legs with rule legWeapons, the mouth with mouthWeapon), one item
// per limb. Items held in two Arms (item.twoArms: Kick Scooter; Two-Handed weapons, tier flag hands:2) take "Both Arms" or, with more arms,
// a pair ("Extra Arm 1 + Extra Arm 2"); one Two-Handed weapon at a time, one per pair of arms with rule multiArmed.
// Records add slots of their own (heldSlots → [{slot, multi: any number of items, dropOn: body part, noWeight}]).
// Binding the limb or damaging it drops the item (a Shield only when bound or brought to 0 HP; Block never drops its item; a hit through
// armor only at 0 HP); so does damaging a held item. A record slot's items drop when its dropOn part takes a successful Attack or Grapple.
function heldExtra(st) {
  return REG_N && st ? [].concat(...regFire("heldSlots", st).filter(Array.isArray)) : [];
}
const extraOf = (st, s) => (!!s && heldExtra(st).find(x => x.slot === s)) || null;
function heldLimbs(st, c) {
  c = c || computeFor(st);
  return c.parts
    .filter(p => /Arm|Tail|Tentacle|Tongue/.test(p.n) && !(st.cur.morph || {})[p.n]) // a Morphed one is the Weapon / Shield itself
    .map(p => p.n)
    .sort((a, b) => (/Right Arm/.test(b) ? 1 : 0) - (/Right Arm/.test(a) ? 1 : 0))
    .concat(regRule(st, "legWeapons") ? c.parts.filter(p => /Leg/.test(p.n)).map(p => p.n) : [])
    .concat(
      regRule(st, "mouthWeapon") && !c.flags.mouthShut && c.parts.some(p => p.n === "Head") ? ["Head (Mouthful)"] : []
    )
    .concat(heldExtra(st).map(x => x.slot));
}
// Wearable Items: "All Wearable Items can be Held, but their effects cannot be used unless Equipped as a Wearable" (o.holdWear: in any
// limb that holds items: Right To Bear Legs adds the Legs, Mouthful the Mouth)
function wearHoldSlots(st, c) {
  return heldLimbs(st, c || computeFor(st)).filter(s => !extraOf(st, s));
}
const canHoldWear = (st, o) => {
  const e = o && BYKEY[o.key];
  return !!e && !o.holdWear && itemProps(e, o).wear && !isAmmo(o) && wearHoldSlots(st).length > 0;
};
// the pairs of arms an item held in two Arms can take
function armPairs(c) {
  const A = c.parts.filter(p => /Arm/.test(p.n)).map(p => p.n),
    L = [];
  if (A.includes("Left Arm") && A.includes("Right Arm")) L.push("Both Arms");
  const X = A.filter(n => !/^(Left|Right) Arm$/.test(n));
  for (let i = 0; i + 1 < X.length; i += 2) L.push(X[i] + " + " + X[i + 1]);
  return L;
}
const isHeldItem = o => {
  const e = o && BYKEY[o.key];
  return !!(e && itemProps(e, o).held) && !isAmmo(o) && !(o.goop && o.goop.stuck); // a Clingy Glob stuck to a Limb holds it, not the other way
};
// Special Ammo is Equipped to a Ranged Weapon, not held in a limb (Items, Special Ammo: "To use Ammo, it must be Equipped to a
// Ranged Weapon"): o.load is that weapon's id; it is unloaded (unequipped) when the weapon is dropped or unequipped
const isAmmo = o => !!o && itemIs(o, "loaded"); // item.loaded: Special Ammo (reg/item-expendables.js)
const rangedWeapons = st =>
  (st.items || []).filter(
    o => itemActive(o) && itemIs(o, "weapon") && /^Ranged/.test((tierOf(BYKEY[o.key], o, 2) || [""])[0])
  );
// a Weapon's Era (its second tier: "Ranged · Modern"); "" when it has none (it takes any Ammo)
const weaponEra = w => (((tierOf(BYKEY[w.key], w, 2) || [""])[0] || "").match(/Antiquated|Modern|Energy/) || [""])[0];
// "The Era of the Ammo must match the Era of the Weapon" (o.era, Antiquated by default)
const ammoFits = (o, w) => !weaponEra(w) || weaponEra(w) === (o.era || "Antiquated");
function ammoLoad(st, o) {
  const all = rangedWeapons(st),
    W = all.filter(w => ammoFits(o, w));
  if (o.load && W.some(w => w.id === o.load)) return "";
  if (!W.length)
    return all.length
      ? itemName(o) + " (" + (o.era || "Antiquated") + ") must match the Era of the Ranged Weapon"
      : itemName(o) + " is Equipped to a Ranged Weapon: equip one first";
  o.load = W[0].id;
  return "";
}
const twoHanded = o => {
  const e = BYKEY[o.key],
    t = e && tierOf(e, o, 1);
  return !!(t && t[5] && t[5].hands === 2);
};
const bothArmsItem = o => !!(BYKEY[o.key] && (itemRec(BYKEY[o.key]).twoArms || twoHanded(o)));
// the body parts a held item's slot stands for (the mouth counts as the Head)
const slotParts = s =>
  !s
    ? []
    : s === "Both Arms"
      ? ["Left Arm", "Right Arm"]
      : s === "Head (Mouthful)"
        ? ["Head"]
        : / \+ /.test(s)
          ? s.split(" + ")
          : [s];
const heldNow = st =>
  (st.items || []).filter(o => (itemActive(o) || (o.frz && o.eq)) && isHeldItem(o) && !o.bpIn && !o.rpOf); // an Integrated Item is in the limb, not held by it
function heldOn(st, part) {
  return heldNow(st).filter(o => slotParts(o.slot).includes(part) || o.slot === part);
}
// the slots o can take now: limbs that exist, aren't bound and hold nothing else (a multi record slot takes any number)
function heldChoices(st, o, c) {
  c = c || computeFor(st);
  const X = heldExtra(st),
    xs = s => X.find(y => y.slot === s);
  const ok = s =>
    xs(s)
      ? !(xs(s).max && heldNow(st).filter(x => x !== o && x.slot === s).length >= xs(s).max)
      : slotParts(s).every(p => c.parts.some(x => x.n === p) && (s === "Head (Mouthful)" || !(st.bound || {})[p]));
  const used = new Set();
  heldNow(st)
    .filter(x => x !== o && !(xs(x.slot) || {}).multi)
    .forEach(x => {
      used.add(x.slot);
      slotParts(x.slot).forEach(p => used.add(p));
      if (/Tongue/.test(x.slot || "")) used.add("Head (Mouthful)"); // Mouthful: "Items cannot be Held if they are already holding an Item with their Tongue"
    });
  Object.keys(st.cur.talEq || {}).forEach(l => used.add(l)); // Talismans (Talisman User) are Held Items: their Limb is taken
  let L = bothArmsItem(o) ? armPairs(c).concat(X.map(x => x.slot)) : heldLimbs(st, c);
  if (o.holdWear) L = wearHoldSlots(st, c); // a Held Wearable: one limb
  // a record slot for some Items only (only: White Armoury's)
  L = L.filter(s => !(xs(s) && xs(s).only && !xs(s).only(o)));
  return L.filter(s => ok(s) && ((xs(s) || {}).multi || (!used.has(s) && !slotParts(s).some(p => used.has(p)))));
}
// give a held item a limb (keeps a valid one); "" or why it can't be held
function heldAssign(st, o, c) {
  if (isAmmo(o)) return ammoLoad(st, o);
  if (!isHeldItem(o) || o.bpIn || o.rpOf) return "";
  c = c || computeFor(st);
  if (twoHanded(o)) {
    const n = heldNow(st).filter(x => x !== o && twoHanded(x) && x.slot && !extraOf(st, x.slot)).length,
      mx = regRule(st, "multiArmed") ? Math.max(1, armPairs(c).length) : 1;
    if (n >= mx)
      return mx > 1
        ? "Every pair of Arms already holds a Two-Handed Weapon"
        : "Only one Two-Handed Weapon can be equipped at a time";
  }
  const ch = heldChoices(st, o, c);
  if (o.slot && ch.includes(o.slot)) return "";
  if (!ch.length)
    return bothArmsItem(o)
      ? itemName(o) + " needs two free Arms"
      : "No free Arm, Tail, Long Tongue or Tentacle to hold " + itemName(o);
  o.slot = ch[0];
  return "";
}
// the picker: free slots, plus limbs another one-limb item holds (picking one swaps the two)
function heldPicker(st, o, c) {
  c = c || computeFor(st);
  const L = heldChoices(st, o, c).map(s => [s, s]);
  if (o.slot && !L.some(x => x[0] === o.slot)) L.unshift([o.slot, o.slot]);
  if (!bothArmsItem(o) && o.slot && !extraOf(st, o.slot))
    heldNow(st)
      .filter(
        x =>
          x !== o &&
          x.slot &&
          !bothArmsItem(x) &&
          !extraOf(st, x.slot) &&
          !L.some(y => y[0] === x.slot) &&
          !(st.bound || {})[x.slot]
      )
      .forEach(x => L.push([x.slot, x.slot + " (swap with " + itemName(x) + ")"]));
  return L;
}
// o was moved onto a limb another item holds: that item takes the limb o left
function heldSwap(st, o) {
  if (extraOf(st, o.slot)) return;
  const x = heldNow(st).find(y => y !== o && y.slot === o.slot);
  if (x) {
    delete x.slot;
    heldAssign(st, x);
  }
}
// a dropped item lies on the ground at its holder's Position (pileDrop; a materialized one vanishes instead)
function itemDrop(st, o, why) {
  if (isInteg(o)) return " (Integrated: never Dropped)";
  // S.P.L.U.R.T: Connected to the Tank, only Unequipped; the Tank takes the other Two along
  if (splLinked(st, o)) {
    if (o.eq) {
      o.eq = false;
      itemEvent(st, o, "unequip");
    }
    return " (Connected to the Pressure Tank: only Unequipped)";
  }
  const along = splWith(st, o);
  o.eq = false;
  o.dropped = true;
  itemEvent(st, o, "dropped");
  along.forEach(x => itemDrop(st, x, why));
  const g = st.items.includes(o) && pileDrop(st, o, why);
  return g ? " in " + groupLabel(g) : "";
}
function heldDropOne(st, o, why) {
  if (o.novHat) return itemName(o) + " stays on (it is the Hat's)";
  if (isInteg(o)) return itemName(o) + " is Integrated: it can't be Dropped";
  if (st.id.type === "Enemy" && st.enemy && st.enemy.horde)
    return itemName(o) + " stays Equipped (an Enemy Horde only unequips its own items)";
  if (splLinked(st, o)) return itemName(o) + " (" + why + ")" + itemDrop(st, o, why); // S.P.L.U.R.T: only Unequipped
  return itemName(o) + " dropped (" + why + ")" + itemDrop(st, o, why);
}
// the limb took damage: what it holds is dropped (a Shield, or any item when the hit came through armor, only at 0 HP; Block keeps its item)
function heldHitDrop(st, part, keep, zeroOnly) {
  const c = computeFor(st);
  if (REG_N && regFirst("holdFirm", st, part)) zeroOnly = true; // a firm grip (Fingerless Gloves): dropped only at 0 HP
  return heldOn(st, part)
    .filter(o => o.id !== keep && ((!itemIs(o, "shield") && !zeroOnly) || c.hpOf(part) <= 0))
    .map(o => " · " + heldDropOne(st, o, part + " hit"))
    .join("");
}
function heldBoundDrop(st, part) {
  // Multi-Tailed: Binding Any Tail will Drop All Held Items from Every Tail
  if (/Tail/.test(part || "") && !/Snake/.test(part) && tailsBindAll(st, part))
    return computeFor(st)
      .parts.filter(p => /Tail/.test(p.n) && !/Snake/.test(p.n))
      .flatMap(p => heldOn(st, p.n).map(o => " · " + heldDropOne(st, o, part + " bound")))
      .join("");
  return heldOn(st, part)
    .map(o => " · " + heldDropOne(st, o, part + " bound"))
    .join("");
}
// a successful Attack or Grapple on a body part: record slots that drop then (dropOn)
function heldTargetDrop(st, part) {
  const X = heldExtra(st)
    .filter(x => x.dropOn === part)
    .map(x => x.slot);
  return X.length
    ? heldNow(st)
        .filter(o => X.includes(o.slot))
        .map(o => " · " + heldDropOne(st, o, part + " hit"))
        .join("")
    : "";
}
// after each change: held items get a limb; a bound limb drops what it holds (damage drops at the hit: heldHitDrop)
function heldSweep(st) {
  if (!st || !st.items || !st.items.length) return;
  const c = computeFor(st),
    out = [],
    put = [];
  // Ammo whose Ranged Weapon is gone: loaded into another equipped one, else unloaded
  const W = rangedWeapons(st);
  st.items
    .filter(o => isAmmo(o) && itemActive(o) && !W.some(w => w.id === o.load))
    .forEach(o => {
      if (W.length) o.load = W[0].id;
      else {
        o.eq = false;
        delete o.load;
        itemEvent(st, o, "unequip");
        st.log.unshift({
          title: "Ammo unloaded",
          body: itemName(o) + ": no Ranged Weapon equipped to hold it",
          turn: st.cur.turn,
          t: Date.now()
        });
      }
    });
  heldNow(st).forEach(o => {
    if (extraOf(st, o.slot)) return;
    const P = slotParts(o.slot);
    if (o.slot && P.every(p => c.parts.some(x => x.n === p))) {
      const b = P.find(p => o.slot !== "Head (Mouthful)" && (st.bound || {})[p]);
      if (b) out.push(heldDropOne(st, o, b + " bound"));
      return;
    }
    const was = o.slot;
    delete o.slot;
    const why = heldAssign(st, o, c);
    if (why) {
      o.eq = false;
      delete o.slot;
      itemEvent(st, o, "unequip");
      put.push(itemName(o) + (was ? " (was in " + was + ")" : ""));
    }
  });
  if (out.length)
    st.log.unshift({ title: "Dropped held items", body: out.join(" · "), turn: st.cur.turn, t: Date.now() });
  if (put.length)
    st.log.unshift({
      title: "Held items put away",
      body:
        put.join(", ") +
        ": no free limb to hold " +
        (put.length > 1 ? "them" : "it") +
        " (a held item has to be on a limb to be used)",
      turn: st.cur.turn,
      t: Date.now()
    });
}
// a held item is usable only from its limb (o.slot); other items always
const heldReady = o => !isHeldItem(o) || !!o.slot;
const ITEM_SPELLS = [
  "Item Flux",
  "Material Alteration",
  "Perfect Fit",
  "Weapon Alteration",
  "Item Shift",
  "Replicate",
  "Enhancement",
  "Disenchant",
  "Fashionista",
  "Living Item",
  "Item Charge"
];
const pickItem = () => {
  const v = ST.roll.srItem2 || "";
  const [tid, iid] = v.split("|");
  const t = tabOf(tid) || ST;
  const o = t.items.find(x => x.id === iid) || t.clothes.find(x => x.id === iid);
  return { t, o };
};
const itemName = o => (o ? o.label || o.name || (BYKEY[o.key] || {}).n || "item" : "item");
// ---- Item Shift: what an item can become (the kinds the Spell lists, the Same Weight Tier as its Original Form) and the way back.
// A target is "key|tier": an entry with weight tiers (Weapon, Shield …) at the tier of that weight, or an entry of that weight.
const SHIFT_KINDS = [
  ["Weapon", e => e.s === "Weapons"],
  ["Shield", e => e.s === "Shields"],
  ["Ammo", e => e.s === "Ammo"],
  ["Explosive", e => e.s === "Explosive"],
  ["Apparel", e => e.g === "Apparel"],
  ["Utility", e => /^(Ordinary|Supernatural|High Tech)$/.test(e.s || "")],
  ["Pacification Equipment", e => e.g === "Pacification Equipment"],
  ["Something", e => e.s === "Something"]
];
function shiftTargets(o) {
  const w = itemProps(BYKEY[o.key] || {}, o).w,
    L = [];
  SHIFT_KINDS.forEach(([k, f]) =>
    E.filter(e => e.b === "Item" && f(e) && e.key !== o.key).forEach(e => {
      const T = e.t || [];
      const i = T.length
        ? T.findIndex((x, j) => itemProps(e, { key: e.key, tier: j }).w === w)
        : itemProps(e, { key: e.key }).w === w
          ? 0
          : -1;
      if (i >= 0) L.push([e.key + "|" + i, k + ": " + e.n + (T.length ? " (" + T[i][0] + ")" : "")]);
    })
  );
  return L;
}
// why Item Shift can't change it ("" = it can): not Tool Conversion: Sentient Sex Doll, Consumables, or Items being worn
function shiftRefuse(o) {
  if (!o || o.parts) return "choose an item (not clothing)";
  const e = BYKEY[o.key] || {};
  if (e.s === "Consumable" || /Sentient Sex Doll/.test(itemName(o))) return itemName(o) + " can't be Shifted";
  if (o.eq && itemProps(e, o).wear) return itemName(o) + " is being worn";
  return "";
}
function shiftRevert(o) {
  if (!o.shiftFrom) return;
  Object.assign(o, o.shiftFrom);
  delete o.shiftFrom;
  delete o.shiftOD;
}
// Material Alteration / Perfect Fit: the Changed Form (m, spell-made; null: back to Normal) lasts until the End of Battle; the Item's
// own modification of that kind waits in o.formWas and comes back then, unless the Owner keeps the Changed Form (o.keepForm)
function formChange(o, n, m) {
  const L = o.mods || [];
  o.formWas = (o.formWas || []).concat(L.filter(x => x && x.n === n && !x.spell));
  if (!o.formWas.length) delete o.formWas;
  o.mods = L.filter(x => !(x && x.n === n));
  if (m) o.mods.push(Object.assign({ n }, m, { spell: 1, form: 1 }));
}
// at the End of Battle: kept, the Changed Form becomes the Item's own; otherwise it goes and the Item's own comes back
function formEnd(o) {
  if (o.keepForm) {
    (o.mods || []).forEach(m => {
      if (m && m.form) {
        delete m.spell;
        delete m.form;
      }
    });
  } else {
    o.mods = (o.mods || []).filter(m => !(m && m.form)).concat(o.formWas || []);
  }
  // Weapon Alteration: the Weapon's own Status Effect comes back with its shape
  if (o.pstatWas != null) {
    if (!o.keepForm) o.pstat = o.pstatWas;
    delete o.pstatWas;
  }
  delete o.formWas;
  delete o.keepForm;
}
const addMod = (o, m) => {
  o.mods = (o.mods || []).filter(x => !(x && x.n === m.n && m.replace));
  delete m.replace;
  o.mods.push(m);
};

function scavenge() {
  let cat = rnd(6);
  while (cat === 6) cat = rnd(6);
  const wt = rnd(6);
  const W = ["Feathery", "Light", "Medium", "Heavy", "Cumbersome", "Leaden"][wt - 1];
  const OD = [5, 10, 20, 40, 80, 160, 320],
    EP = [1, 2, 4, 8, 16, 32, 64];
  let label,
    extra = { eq: false, wSet: W }; // the rolled Weight (itemProps)
  if (cat === 1) {
    const h = rnd(2),
      od = OD[rnd(7) - 1],
      ep = EP[rnd(7) - 1];
    label =
      "Dubious Weapon (" + (h === 1 ? "one-handed" : "two-handed") + ", OD " + od + ", +" + ep + " EPD, " + W + ")";
    extra.od = od;
    extra.odMax = od;
    extra.epd = ep;
    return giveItem(ST, itemFor("weapon"), label, extra)
      ? "Found: " + label
      : "Found something, but there's no item to hold it";
  }
  if (cat === 2) {
    const od = [10, 25, 50, 100, 200, 400][rnd(6) - 1];
    label = "Dubious Shield (OD " + od + ", " + W + ")";
    extra.dubShield = 1; // its Limb can't make Offensive Rolls (Something of Note's block)
    extra.od = od;
    extra.odMax = od;
  }
  if (cat === 3) {
    const e = rnd(60),
      pos = rnd(2) === 1,
      m = e <= 23 ? rnd(5) : 1,
      d = rnd(5);
    extra.dubious = { e, pos, m, d }; // eaten with Something of Note's Use (reg/item.js)
    label =
      "Dubious Consumable (effect " +
      e +
      (e <= 23 ? " ×" + m : "") +
      ", " +
      (pos ? "positive" : "negative") +
      ", " +
      d +
      " turns)";
  }
  if (cat === 4) {
    const r = rnd(72),
      row = SCAV_Q[r - 1],
      n = scavItemName(row);
    label = "Something Questionable (d72 = " + r + "): " + row;
    if (n) {
      giveItem(ST, n, row, extra);
      return "Found: " + label;
    }
  }
  if (cat === 5) {
    // All Junk has 1 OD and is considered a Held Item; a d6 for its Category
    const J = SCAV_JUNK[rnd(6) - 1];
    label = "Junk: " + J + " (" + W + ")";
    extra.junk = J;
    extra.od = 1;
    extra.odMax = 1;
    extra.mode = "Held";
  }
  giveItem(ST, itemFor("other"), label, extra);
  return "Found: " + label;
}

// ======================= TECH =======================
const GREMLIN = [
  ["Loop", 20, "Tech repeats its last action; Struggle Roll to avoid hitting themselves or an ally"],
  ["Crossed Wires", 40, "Tech only usable with an Offensive Roll the Hacker picks"],
  ["Resource Mismanagement", 60, "Actions with the Tech cost double AP and Mana"],
  ["Power Off", 80, "Tech disabled (Frame / R.A.P.E / Mech / Tool characters can't act except Resistance and Restart)"],
  ["Trash Bin", 10, "Traits of the Tech disabled; recordings wiped"],
  ["Malfunction", 30, "Failed actions with the Tech deal 5 damage to it"],
  ["Memory Leak", 50, "Every action with the Tech: cumulative −5"],
  ["Hazard", 70, "Every action with the Tech: 10 Physical Damage to the part it's equipped to"],
  ["GIGO", 30, "The Hacker's d100 is the Roll Strength of every Tech roll"],
  ["Toggle Trouble", 50, "The Hacker toggles anything on or off"],
  ["Drained Batteries", 70, "Mana Battery loses 20% of its max once per turn"],
  ["BSOD", 90, "Tech crashes: disabled, and they lose half their current Total HP"]
];
const VIRUS = {
  Cybernetics: "Resistance and MR penalties from Mods doubled",
  "Metallic Frame": "All Sensitivity Rolls doubled",
  "Refined Automatonic Pacification Equipment (R.A.P.E)": "Sensitivity Rolls they cause are halved",
  "Transformative Mech Suit": "Locked in Compact Mode",
  "Power Armor": "Mana Battery costs quadrupled",
  "War Trophy": "Sensitivity locked to d10",
  "Perverse Palladium": "Tool Damage Negation disabled",
  "Battery Bitch": "Positive MR becomes a Mana loss"
};
// a Mech or a Metallic Frame needs Cybernetics, so Cybernetics is the Tech only when nothing more specific is there
const techOf = t =>
  Object.keys(VIRUS)
    .filter(n => hasName(t, n) || !!tcTechForm(t, n))
    .sort((a, b) => (a === "Cybernetics") - (b === "Cybernetics"))[0] ||
  (t.items.some(o => /Power Armor/.test(itemName(o))) || paPieces(t).length ? "Power Armor" : "");
// where Multipartite's 5 True Damage lands, by the Tech it infected
function virusParts(st, c) {
  const t = techOf(st),
    has = n => c.parts.some(p => p.n === n),
    cy = c.parts.filter(p => c.cyber.parts.has(p.n)).map(p => p.n);
  const L =
    t === "Perverse Palladium"
      ? c.parts.map(p => p.n)
      : t === RAPE_N && rapeInteg(st).length
        ? [...new Set(rapeInteg(st).map(r => r.part))].filter(has) // Multipartite: Body Parts with Integrated Items
        : t === "Metallic Frame"
          ? ["Main Body", "Head"]
          : t === "Transformative Mech Suit"
            ? ["Head"]
            : t === "Cybernetics" && cy.length
              ? cy
              : ["Main Body"];
  return L.filter(has);
}

// viruses tick: Multipartite True Damage, Companion bonus grows
function techTurnStart(st, notes) {
  st.temps
    .filter(e => e.flags && e.flags.virus)
    .forEach(e => {
      e.age = (e.age | 0) + 1;
      if (e.flags.multipartite) {
        const c = computeFor(st);
        const tp = regFirst("techPart", st),
          P = tp ? [tp] : virusParts(st, c);
        const d = e.flags.multipartite === 10 ? 10 : 5; // Dedicated Warrior: 10
        P.forEach(part => (st.hp[part] = Math.max(0, c.hpOf(part) - d)));
        notes.push("Multipartite: " + d + " True Damage to " + P.join(", "));
      }
    });
  const d = fxNamed(st, "Hacked: Drained Batteries");
  if (d) {
    const c = computeFor(st);
    // Full Mech's Internal Battery or Power Armor's Mana Batteries; a Cybernetic, Metallic Frame or Tool character (or R.A.P.E,
    // whose MM is its battery): the character's own Mana
    const bat = mechFull(st) ? "mech" : paPieces(st).length && paPowCap(st) > 0 ? "pa" : "";
    const n = fl((bat === "mech" ? mechCapNow(st) : bat === "pa" ? paPowCap(st) : c.stats.MM) * 0.2);
    if (bat === "mech") mechBatSet(st, mechBat(st) - n);
    else if (bat === "pa") paSet(st, paPowMM(st) - n);
    else st.cur.mm = Math.max(0, st.cur.mm - n);
    notes.push("Drained Batteries: −" + n + (bat ? " battery" : "") + " Mana");
  }
}

// ======================= FORMS =======================
const SHAPE_GROUPS = ["Form", "Non-Human", "Tentacle", "Breast"];
// True Shapeshifter (and False Shapeshifter) change Body Characteristics by category: Form, the Non-Human ones (never the
// shapeshifting Characteristic itself), Tentacle, Breast, and every other Secondary Body Characteristic but Mind and
// Personality (Body Characteristics: "Secondary Body Characteristics can be Added, Changed, or Removed … Mind and
// Personality cannot be altered")
const SHAPE_SELF = ["True Shapeshifter"];
const SHAPE_CATS = [
  ["form", "Form", e => e.g === "Form"],
  ["bestial", "Non-Human · Bestial", e => e.g === "Non-Human" && e.s === "Bestial"],
  [
    "fantastical",
    "Non-Human · Fantastical",
    e => e.g === "Non-Human" && e.s === "Fantastical" && !SHAPE_SELF.includes(e.n)
  ],
  ["tentacle", "Tentacle", e => e.g === "Tentacle"],
  ["breast", "Breast", e => e.g === "Breast"],
  // the other General, Upper and Lower Main Characteristics ("Mind and Personality cannot be altered")
  [
    "main",
    "Other Main (General / Upper / Lower)",
    e => e.s === "Main" && !["Form", "Breast", "Tentacle", "Non-Human", "Mind", "Personality"].includes(e.g)
  ],
  [
    "secondary",
    "Other Secondary",
    e => e.s === "Secondary" && !["Form", "Tentacle", "Breast", "Mind", "Personality"].includes(e.g)
  ]
];
// a long name with its acronym in brackets shows the acronym (Refined … Equipment (R.A.P.E) → R.A.P.E)
const shapeName = e => {
  const m = /\(([^)]+)\)\s*$/.exec(e.n);
  return m && e.n.length > 28 ? m[1] : e.n;
};
function shapeOptions(st, cat) {
  const C0 = SHAPE_CATS.find(c => c[0] === cat);
  // never the Characteristics nothing can change (fl.formFixed: Unstretched, Untouched Flower…, the same as transformations)
  const inCat = e =>
    e &&
    e.b === "Body" &&
    !(e.fl && e.fl.formFixed) &&
    !(REGS[e.n] || {}).partMods &&
    (C0 ? C0[2](e) : SHAPE_CATS.some(c => c[2](e)));
  const grp = e => (C0 && C0[0] !== "secondary" ? "" : " (" + e.g + (C0 ? "" : e.s ? " · " + e.s : "") + ")");
  const own = st.chars
    .filter(o => !o.futa && inCat(BYKEY[o.key])) // what Futafication gave can't be changed
    .map(o => ["rm:" + o.id, "Remove " + shapeName(BYKEY[o.key]) + grp(BYKEY[o.key])]);
  const add = E.filter(e => inCat(e) && !st.chars.some(o => o.key === e.key))
    .slice(0, 300)
    .flatMap(e => {
      const t = (e.s === "Main" ? "Change to " : "Add ") + shapeName(e);
      // one that comes in an amount (Multi-Armed: 2 to 6 Extra Arms): one option for each ("add:key*n")
      const many = e.b === "Body" && /^Multi-/.test(e.n) && e.v;
      return many
        ? Array.from({ length: e.v[2] - e.v[1] + 1 }, (_, i) => [
            "add:" + e.key + (i ? "*" + (e.v[1] + i) : ""),
            t + (i ? " ×" + (e.v[1] + i) : "") + grp(e)
          ])
        : [["add:" + e.key, t + grp(e)]];
    });
  return own.concat(add);
}
// the two drop-downs: a category (kept in ST.ui.tsCat, so the second list follows it), then what to change. extra: more
// categories ahead of the Body Characteristics ([value, label]), e.g. True Shapeshifter's Slow-only actions
function shapeUI(st, extra) {
  const cats = (extra || []).concat(SHAPE_CATS.map(c => [c[0], c[1]]));
  const cat = cats.some(c => c[0] === ST.ui.tsCat) ? ST.ui.tsCat : "form";
  const catSel = sel("ui.tsCat", cats, cat, 'class="abil-in" data-in="c" style="width:auto" aria-label="Category"');
  if ((extra || []).some(c => c[0] === cat)) return catSel;
  const L = shapeOptions(st, cat);
  return (
    catSel +
    (L.length
      ? sel("", L, "", 'class="abil-in" data-in="k" style="width:auto" aria-label="Change"')
      : `<span class="small muted">Nothing to change here</span>`)
  );
}
// mode: 1 False Shapeshifter's alterations (o.shaped 1: undone at the End of Battle), 3 Baleful Transformation's (undone with it), else
// True Shapeshifter's, which stay (o.shaped 2). What a temporary alteration removes waits in cur.shapeOff ([{o, m}]) until it is undone
function shapeApply(st, v, mode) {
  const [k, x0] = (v || "").split(/:(.*)/),
    [x, n] = (x0 || "").split("*"),
    m = mode === true ? 1 : mode | 0 || 2;
  const off = L => {
    if (m !== 2)
      L.filter(o => !o.shaped || o.shaped === 2).forEach(o => (st.cur.shapeOff = st.cur.shapeOff || []).push({ o, m }));
    st.chars = st.chars.filter(c => !L.includes(c));
  };
  if (k === "rm") {
    const o = st.chars.find(c => c.id === x);
    if (!o) return "";
    const t = shapeHP(st, m, () => off([o]));
    return "removed " + BYKEY[o.key].n + t;
  }
  if (k === "add" && BYKEY[x]) {
    const e = BYKEY[x];
    const t = shapeHP(st, m, () => {
      if (e.s === "Main")
        off(st.chars.filter(c => BYKEY[c.key] && BYKEY[c.key].g === e.g && BYKEY[c.key].s === "Main"));
      st.chars.push({
        id: uid(),
        key: x,
        tier: 0,
        tier2: 0,
        v: +n || (e.v ? e.v[1] : 0),
        k: {},
        c: {},
        on: true,
        shaped: m
      });
    });
    return "added " + e.n + (n ? " ×" + n : "") + t;
  }
  return "";
}
// "The HP for All Newly Added Body Parts must be taken from Any Existing Body Parts they have. Inversely, the HP from All Removed Body
// Parts is preserved and can be freely distributed" (cur.shapeHP, shared out with Move Max HP); "Any Items Equipped to a Body Part
// that has been Removed will be Unequipped". change() alters st.chars. Max HP set another way (Duplicates, Enemies: hpCap) is left alone
function shapeHP(st, m, change) {
  return cyKeep(st, () => shapeHP0(st, m, change));
}
// Cybernetics: "Cybernetic Body Parts, with the exception of the Main Body, can be Temporarily Removed by Removing the corresponding Body
// Part" with these Spells. A part that comes back has the HP it left with (cur.cyGone {part: HP}): none of them Restores a Cybernetic part
function cyKeep(st, change) {
  const a = compute(st),
    had = Object.fromEntries(a.parts.filter(p => a.cyber.parts.has(p.n)).map(p => [p.n, a.hpOf(p.n)])),
    was = new Set(a.parts.map(p => p.n)),
    r = change(),
    b = compute(st),
    now = new Set(b.parts.map(p => p.n)),
    G = Object.assign({}, st.cur.cyGone);
  Object.keys(had).forEach(n => now.has(n) || (G[n] = had[n]));
  Object.keys(G).forEach(n => {
    if (!now.has(n) || was.has(n)) return;
    if (b.cyber.parts.has(n)) st.hp[n] = Math.min(G[n], b.maxOf(n));
    delete G[n];
  });
  if (Object.keys(G).length) st.cur.cyGone = G;
  else delete st.cur.cyGone;
  return r;
}
function shapeHP0(st, m, change) {
  const a = compute(st),
    was = Object.fromEntries(a.parts.map(p => [p.n, a.maxOf(p.n)]));
  if (m !== 2 && !st.cur.shapeSnap) st.cur.shapeSnap = { m, max: Object.assign({}, st.hpMax) };
  if (m === 3) change();
  else dwKeep(st, m, change); // True and False Shapeshifter (3: another Spell's)
  const b = compute(st),
    now = b.parts.map(p => p.n),
    gone = Object.keys(was).filter(n => !now.includes(n)),
    came = now.filter(n => !(n in was)),
    out = [];
  st.items
    .filter(o => o.eq && !o.dropped && o.slot && gone.length && slotParts(o.slot).some(n => gone.includes(n)))
    .forEach(o => {
      o.eq = false;
      delete o.slot;
      out.push(itemName(o) + " Unequipped");
    });
  if (b.hpCap || m === 3) return out.length ? " (" + out.join(", ") + ")" : "";
  if (gone.length) {
    const v = gone.reduce((s, n) => s + was[n], 0);
    gone.forEach(n => {
      delete st.hpMax[n];
      delete st.hp[n];
    });
    st.cur.shapeHP = (st.cur.shapeHP | 0) + v;
    out.push(v + " Max HP kept to share out");
  }
  came.forEach(n => {
    let need = b.maxOf(n);
    const pool = Math.min(need, st.cur.shapeHP | 0);
    if (pool) st.cur.shapeHP -= pool;
    need -= pool;
    if (need <= 0) return;
    const from = b.parts.filter(p => p.n in was).sort((x, y) => b.maxOf(y.n) - b.maxOf(x.n))[0];
    if (!from || b.maxOf(from.n) <= need) return;
    st.hpMax[from.n] = (st.hpMax[from.n] ?? from.def) - need;
    st.hp[from.n] = Math.min(b.hpOf(from.n), st.hpMax[from.n]);
    out.push(n + ": " + need + " Max HP from the " + from.n);
  });
  return out.length ? " (" + out.join(", ") + ")" : "";
}
// undoes the alterations of one kind (mode 1 or 3); keep: they stay for good instead
function shapeUndo(st, m, keep) {
  return cyKeep(st, () => shapeUndo0(st, m, keep));
}
function shapeUndo0(st, m, keep) {
  dwDrop(st, m, keep ? 2 : null);
  const L = (st.cur.shapeOff || []).filter(x => x.m === m);
  if (keep) st.chars.forEach(o => o.shaped === m && (o.shaped = 2));
  else {
    st.chars = st.chars.filter(o => o.shaped !== m);
    L.forEach(x => st.chars.some(o => o.key === x.o.key) || st.chars.push(x.o));
  }
  const rest = (st.cur.shapeOff || []).filter(x => x.m !== m);
  if (rest.length) st.cur.shapeOff = rest;
  else delete st.cur.shapeOff;
  const S0 = st.cur.shapeSnap;
  if (S0 && S0.m === m) {
    if (!keep) {
      st.hpMax = Object.assign({}, S0.max);
      delete st.cur.shapeHP;
      const c = computeFor(st);
      c.parts.forEach(p => {
        if (st.hp[p.n] != null) st.hp[p.n] = Math.min(st.hp[p.n], c.maxOf(p.n));
      });
    }
    delete st.cur.shapeSnap;
  }
}
// moving Max HP between Body Parts (from "" = what Removed parts left): the controls, and the move itself (the reason it can't, or "")
function shapeMoveUI(st) {
  const c = compute(st);
  if (c.hpCap) return `<span class="small muted">Max HP here is set by ${esc(c.hpCap.why)}</span>`;
  const P = c.parts.map(p => [p.n, p.n + " (Max " + c.maxOf(p.n) + ")"]),
    F = (st.cur.shapeHP | 0 ? [["*", "Removed parts' HP (" + st.cur.shapeHP + ")"]] : []).concat(P);
  return (
    sel("", F, F[0] && F[0][0], 'class="abil-in" data-in="f" style="width:auto" aria-label="From"') +
    `<span class="small">→</span>` +
    sel("", P, P[1] && P[1][0], 'class="abil-in" data-in="t2" style="width:auto" aria-label="To"') +
    `<input type="number" class="n s abil-in" data-in="a" min="1" value="10" aria-label="Max HP to move">`
  );
}
function shapeMoveBlock(st, f, t, a) {
  const c = compute(st);
  if (c.hpCap || !f || !t || f === t || a < 1 || !c.parts.some(p => p.n === t))
    return "Pick two different body parts and how much Max HP to move.";
  if (f === "*")
    return a > (st.cur.shapeHP | 0) ? "Only " + (st.cur.shapeHP | 0) + " Max HP was kept from Removed parts." : "";
  const mf = c.maxOf(f);
  return a >= mf ? "The " + f + " would be left with no Max HP (it has " + mf + ")." : "";
}
// the Max moves; a lowered part loses any HP over its new Max, a raised one recovers nothing
function shapeMove(st, f, t, a) {
  const c = compute(st),
    pt = c.parts.find(p => p.n === t),
    ht = c.hpOf(t);
  if (f === "*") st.cur.shapeHP -= a;
  else {
    const pf = c.parts.find(p => p.n === f);
    st.hpMax[f] = (st.hpMax[f] ?? pf.def) - a;
    st.hp[f] = Math.min(c.hpOf(f), st.hpMax[f]);
  }
  st.hpMax[t] = (st.hpMax[t] ?? pt.def) + a;
  st.hp[t] = ht;
  return a + " Max HP from " + (f === "*" ? "Removed parts" : "the " + f) + " to the " + t;
}

// ======================= EXTRA SHEETS =======================
// ======================= ONE-OFFS =======================
// Detachable: detach / reattach parts (penalties applied); strong blows knock a part off
const DETACH = {
  "Head": { EVA: -20, OFF: -20 },
  "Arm": { OFF: -20 },
  "Lower Body": {}, // Evasion Disabled (below)
  "Hips": { EVA: -10, OFF: -10 },
  "Tail": { EVA: -5, OFF: -5 },
  "Ass": { EVA: -10 },
  "Genitalia": {},
  "Leg": { EVA: -20 },
  "Tentacle": {},
  "Snake Body": { EVA: -20, OFF: -20 }
};
function detachSync(st) {
  st.temps = st.temps.filter(e => e.name !== "Detached parts");
  const L = Object.keys(st.cur.detached || {}).filter(k => st.cur.detached[k]);
  if (!L.length) return;
  const m = {};
  L.forEach(p => {
    const d = DETACH[Object.keys(DETACH).find(k => p.includes(k))] || {};
    for (const k in d) m[k] = (m[k] | 0) + d[k];
  });
  const dis = L.some(p => p.includes("Lower Body")) ? ["EVA"] : [];
  addEffect(st, {
    name: "Detached parts",
    src: "Detachable",
    mods: m,
    ...(dis.length ? { dis } : {}),
    note: "Detached: " + L.join(", ")
  });
}

// Rewind: snapshots of every sheet at the start of each of the caster's turns
const REWIND = {};
function rewindSnap(st) {
  regFire("turnStart@60-70", st, []);
} // the last step of End Turn (Rewind's snapshot)

// ======================= BLESSING / CURSE leftovers =======================
// CM adjustment watched on every commit (corrWatch: Virgin Hope)
const VIRGIN = ["Oral Innocence", "Unstretched", "Untouched Flower", "Herbivore"],
  LOST = ["Popped Throat Barrier", "Forbidden Pleasure", "Deflowered", "Stud"];
function virginWatch(st) {
  regFire("corrWatch", st, st.cur._corrAdj);
  st.cur._corrAdj = st.cur.corrAdj | 0;
}

// ---- damage on an accepted hit (ST = target; a Shield taking it by Block has gone first, incAccept), in order: Shadowless, damaged 20–20.04, Block with another Item, bonds, damaged 20.04–20.07,
// Anima (animaHit pays it another way), damaged 20.07–30 (the core runs 30 and up afterwards)
function moreDamage(p, part, d0) {
  let r = { d: d0, txt: "" };
  const band = lv => {
    if (REG_N) r = regReduce("damaged@" + lv, ST, r, p, part, d0);
  };
  if (fxFlag(ST, "shadowless") && (p.imbue || []).some(n => /Incendium|Sacratus/.test(n))) {
    r.d *= 2;
    r.txt += "Shadowless ×2 · ";
  }
  band("-20.04");
  let d = r.d,
    txt = r.txt;
  // Block with an Item other than a Shield (item.blockTake: handled in incAccept): its OD takes it,
  // its limb (p.part, set by Block) a quarter, or all of it past the OD; Block never drops the Item
  if (p.blockItem) {
    const it = ST.items.find(o => o.id === p.blockItem),
      bt = it && itemRec(BYKEY[it.key]).blockTake;
    if (it && !bt && !p.ignoreDN) {
      const ip = itemProps(BYKEY[it.key], it),
        od = it.od ?? ip.od | 0;
      const idl = idealItemHit(it, d, p); // Tsukumogami · Ideal: what reaches the item (reg/mods-tsuku.js)
      if (idl.txt) txt += idl.txt + " · ";
      it.od = Math.max(0, od - idl.d);
      {
        const md = mutualDestruction(ST, it, d); // Profane: the same damage to the body part it is equipped to
        if (md) txt += md + " · ";
      }
      if (d <= od) {
        txt += "Block: " + itemName(it) + " takes " + d + " (OD " + it.od + ") · ";
        d = fl(d / 4);
      } else txt += "Block: " + itemName(it) + " broke through (OD " + od + ") · ";
    }
  }
  r = { d, txt };
  band("20.04-20.07");
  d = r.d;
  txt = r.txt;
  if (p.anima && d > 0) {
    const a = REG_N && regFirst("animaHit", ST, d, part);
    if (a) txt += a;
    else {
      // Anima (Magic, Damage): the Damage reduces the Body Part's Max HP; its HP only drops to the new Max (100/100 → 90/90,
      // 50/100 → 50/90): the HP Damage applied after this is given back first
      const mx = C.maxOf(part),
        nm = Math.max(1, mx - d);
      (ST.hpMax = ST.hpMax || {})[part] = nm;
      ST.hp[part] = Math.min(C.hpOf(part), nm) + d;
      (ST.cur.animaLoss = ST.cur.animaLoss || {})[part] = ((ST.cur.animaLoss || {})[part] | 0) + d;
      txt += "Anima: Max HP of " + part + " −" + d + " · ";
    }
  }
  r = { d, txt };
  band("20.07-30");
  band("30-");
  return r;
}
// after the hit and the defeat check (afterHit: Leave No Witnesses)
function moreAfterHit(p) {
  return regText(regFire("afterHit", ST, p, tabOf(p.fromId)));
}
// a defence succeeded: the defender's defended and the attacker's missed calls, orders 20–30 (the core runs 30 and up)
function moreDefended(p, k) {
  const A = tabOf(p.fromId);
  let t = regText(regFire("defended@20-30", ST, p, k, A));
  if (A) t += regText(regFire("missed@-30", A, p, k, ST));
  t += regText(regFire("defended@30-", ST, p, k, A));
  if (A) t += regText(regFire("missed@30-", A, p, k, ST));
  return t;
}
// Corruption gained or lost in play; a gain is multiplied by corrGainX (Holy). Returns the change
// SP regained (Base Mechanics, SP & CD): +2 for dealing damage, dodging, or a successful top-20 % Offensive or Resistance Roll; once a roll
function spRegain(st, why) {
  if (!st || !why || !auto("spRegain")) return "";
  if (REG_N && regFirst("spDefaultOff", st, why)) return ""; // Envy: the Default methods for gaining SP do not apply
  const b = st.cur.sp | 0;
  addSP(st, 2, why);
  return st.cur.sp > b ? " · " + tabName(st) + " +" + (st.cur.sp - b) + " SP (" + why + ")" : "";
}
// Corruption in play (Base Mechanics, Corruption Meter): an event's change, for Player Characters with the Automation on; its text
// k: which of the rulebook's Corruption Options it is (CORR_EV, abilities.js), each with its own switch
function corrEvent(st, n, why, k) {
  if (!n || !st || !auto("corrTrack") || (k && !auto(k)) || st.id.type === "Enemy") return "";
  const d = corrGain(st, n);
  if (!d) return "";
  const t = tabName(st) + " Corruption " + sgn(d) + " (" + why + ")";
  if (st !== ST) st.log.unshift({ title: "Corruption", body: t, turn: st.cur.turn, t: Date.now() });
  return " · " + t;
}
// a Curse placed on t (by: who did it, when known), and a Blessing given to t
const corrCursed = (t, by) =>
  corrEvent(t, 2, "Cursed", "corrCurse") +
  (by && by !== t ? corrEvent(by, 2, "Cursed " + tabName(t), "corrCurse") : "");
const corrBlessing = (t, by) =>
  corrEvent(t, -2, "blessed", "corrBlessed") +
  (by ? corrEvent(by, -4, "blessed " + (by === t ? "themselves" : tabName(t)), "corrBless") : "");
function corrBattleEnd(st) {
  if (!auto("corrTrack") || st.id.type === "Enemy" || defeatedNow(st)) return "";
  let t = ""; // a won battle: not Defeated at its end
  if (!st.cur.sexHit) t += corrEvent(st, -2, "won without Sexual Damage", "corrNoSex");
  if (!st.cur.hit1000) t += corrEvent(st, -1, "won without reaching 1000 PP", "corrNoPP");
  if (!st.cur.orgBattle) t += corrEvent(st, -1, "no Orgasm or Ejaculation", "corrNoOrg");
  return t;
}
function corrGain(st, n) {
  if (n > 0 && REG_N) n = fl(n * regReduce("corrGainX", st, 1));
  if (n < 0) n = -fl(-n * blessedF(st, "Cleansing Influence")); // Sanctified: Negative Corruption gained ×2
  const c = computeFor(st).corr;
  n = Math.max(-200 - c, Math.min(200 - c, n));
  st.cur.corrAdj = (st.cur.corrAdj | 0) + n;
  return n;
} // no further than −200 / 200
// forced Lactation happens unless a record resists it (lactResist: Stubborn Teats)
function lactForce(st) {
  return !regFirst("lactResist", st);
}
// a cause of Lactation: they stack, each one adds to the Milk and Mana sprayed
function lactCause(st, src) {
  let s = st.status.find(x => x.name === "Lactating");
  if (!s) {
    s = { name: "Lactating", turns: null };
    st.status.push(s);
  }
  const L = (s.causes = s.causes || []);
  if (src && !L.includes(src)) L.push(src);
  return s;
}
// a Breast / Nipple Sensitivity Roll while Lactating sprays Max MM ÷ 25 Milk Jugs (×mjX) and Mana (×lactX) per cause; at 0 Mana, the HP stat ÷ 5 Milk Jugs.
// Lactation Mana loss is skipped by lactManaFree (Lajja); the Milk is kept by a store or a gatherer (milkKeep)
function lactSpray(st, c) {
  // Pregnancy's Leaky Teats: from Stage 4 the Breasts Lactate; Stage 5 Doubles, after birth Triples the MJ and Mana Loss
  const pg = st.preg && st.preg.stage,
    leak = pg === "B" ? 3 : pg === 5 ? 2 : 1;
  const s = st.status.find(x => x.name === "Lactating") || (pg === "B" || pg >= 4 ? lactCause(st, "Pregnancy") : null),
    x = (st.cur.lactX ?? 1) * leak,
    mx = (st.cur.mjX ?? 1) * leak;
  delete st.cur.lactX;
  delete st.cur.mjX;
  if (!s) return "";
  const n = Math.max(1, (s.causes || []).length);
  const dry = (st.cur.mm | 0) <= 0;
  // Milk Tap (Cybernetics): +10 MJ each, "Added before Multipliers"
  const tap = 10 * cyMod(st, "Breast", "Milk Tap");
  let mj,
    mana = 0;
  if (!dry) {
    const b = fl(c.stats.MM / 25) * n;
    mj = (b + tap) * mx;
    if (!regFirst("lactManaFree", st)) mana = Math.min(st.cur.mm, fl(b * x));
  } else mj = (fl((c.stats.HP | 0) / 5) * n + tap) * mx; // Total Max HP = the HP stat (user ruling 2026-11-26)
  if (auto("sensMana")) st.cur.mm -= mana;
  symMilk(st, mj); // a Symbiont drinking it
  const kept = milkKeep(st, mj, TAB_ID(st));
  if (thermHere()) st.cur.lactN = { t: st.cur.turn, n: kept ? 0 : mj }; // what a Thermos can still collect
  return (
    "Lactation: " +
    mj +
    " MJ sprayed" +
    (n > 1 ? " (" + n + " causes)" : "") +
    (mana ? ", Mana −" + mana : dry ? " (no Mana: Max HP ÷ 5)" : "") +
    (kept ? " (" + kept + ")" : "")
  );
}
// actions that trigger a Non-Erotic Sensitivity Roll for the roller (Aphrodisiac Fluid, Fetish Fuel)
// more: the Items the action is made with (the Weapon, the piece used)
function actionTriggers(name, more) {
  const out = [];
  // the Magic Traits each character has used this encounter (Copycat: "used at least Once")
  if (name && (E.find(e => e.n === name) || {}).b === "Magic") {
    const u = (ENC.used = ENC.used || {}),
      k = TAB_ID(ST);
    if (!(u[k] = u[k] || []).includes(name)) u[k].push(name);
  }
  if (fxFlag(ST, "aphroFluid")) out.push("Aphrodisiac Fluid: " + sensAs(ST, "NE", -10, "Aphrodisiac Fluid"));
  const f = fxFlag(ST, "fetish");
  if (f && [name].concat(more || []).some(n => n && f.flags.fetish === n))
    out.push("Fetish Fuel: " + sensAs(ST, "NE", 0, "Fetish Fuel"));
  return out.join(" · ");
}
// … and when the chosen Characteristic, Trait or Item is used on them (names: what was used on t)
function fetishOn(t, names) {
  const f = t && t !== undefined && fxFlag(t, "fetish");
  if (!f || !names.some(n => n && f.flags.fetish === n)) return "";
  return "Fetish Fuel: " + (sensAs(t, "NE", 0, "Fetish Fuel") || tabName(t) + " makes a Non-Erotic Sensitivity Roll");
}
// the Items the roll being made uses: [names]
const rollItems = st =>
  [st.roll.weapon, st.roll.peUse]
    .map(id => id && (st.items || []).find(o => o.id === String(id).replace(/^tape:/, "")))
    .filter(Boolean)
    .map(o => (BYKEY[o.key] || {}).n);
// target selection: the records' targets calls
// the roller with this id is binding or penetrating them
function heldBy(t, id) {
  return (
    id != null &&
    (Object.entries(t.boundBy || {}).some(([l, b]) => b && t.bound[l] && b.by === id) ||
      Object.entries(t.penBy || {}).some(([h, b]) => b && (t.pen[h] | 0) > 0 && b.by === id))
  );
}
function heldByOpp(t) {
  return (
    Object.entries(t.boundBy || {}).some(([l, b]) => b && t.bound[l] && tabOf(b.by) && !isAlly(tabOf(b.by), t)) ||
    Object.entries(t.penBy || {}).some(([h, b]) => b && (t.pen[h] | 0) > 0 && tabOf(b.by) && !isAlly(tabOf(b.by), t))
  );
}
// hidden (flags stealth / invisible): opponents can't target them with a Neutral Action Spell or a Physical Trait
function hiddenFromAction() {
  const ts = curTraitSpell(),
    sr = curSR();
  const n = ts ? ts.name : sr ? sr.name : "";
  const e = n && E.find(x => x.n === n && x.b !== "Item");
  return !!e && ((ts && /Neutral Action/.test(e.meta || "")) || (!!sr && e.b === "Physical"));
}
{
  const rt = rollTargets;
  rollTargets = function () {
    let L = rt();
    if (L.length && hiddenFromAction() && !litAll())
      L = L.filter(t => t === ST || isAlly(t, ST) || !(fxFlag(t, "stealth") || fxFlag(t, "invisible")));
    return REG_N ? regReduce("targets", ST, L) : L;
  };
}

function moreBattleEnd(st) {
  pileBattleEnd(st);
  elevClear(st); // Elevation Levels: back to Grounded at the End of Battle
  delete st.cur.elevGM;
  delete st.cur.elevEnv;
  delete st.cur.jumpT;
  st.temps = st.temps.filter(
    e =>
      !["Anima cost", "Divided", "Fetish Fuel", "Gravity Shift: Lead", "Gravity Shift: Feather", "Shadowless"].includes(
        e.name
      )
  );
  if (st.cur.animaLoss) {
    for (const p in st.cur.animaLoss) {
      if (st.hpMax && st.hpMax[p] != null) st.hpMax[p] += st.cur.animaLoss[p];
    }
    delete st.cur.animaLoss;
  }
  st.items.forEach(o => {
    formEnd(o);
    o.mods = (o.mods || []).filter(m => !(m && m.spell));
    (o.mods || []).forEach(m => {
      if (m) delete m.disabled;
    });
    shiftRevert(o);
    delete o.csUsed;
  });
  st.clothes.forEach(c => {
    if (c.formWas || (c.mods || []).some(m => m && m.form)) formEnd(c);
    if (c.styleWas != null) {
      c.style = c.styleWas;
      delete c.styleWas;
    }
  });
  shapeUndo(st, 1, st.cur.shapeKeep); // False Shapeshifter's alterations end with the battle, unless they keep them
  delete st.cur.shapeKeep;
  delete st.cur.fsLeft;
  delete st.cur.rewound;
  delete st.cur.phaseInv;
  delete st.cur.teats;
  delete st.cur.creampies; // Impregnation: Consecutive Creampies During Battle
  delete st.cur.anima;
  ENC.bonds = (ENC.bonds || []).filter(b => !b.members.includes(TAB_ID(st)));
  // effects flagged battleOnly end for everyone, then the records' battleEnd (the Blessing & Curse band ran in bcBattleEnd)
  st.temps = fxList(st).filter(e => !(e.flags && e.flags.battleOnly));
  regFire("battleEnd@out", st);
}
// a Spell's Mana after the casting options (castCost: Lock On, Malignus)
// ---- the HP pool (a level's HP is "freely distributed to any of their Body Parts"): what the parts' Max HP leave of it, over 0 still to
// give out, under 0 more than there is; 0 when the sheet sets each part's Max itself
function hpToGive(st, c) {
  c = c || computeFor(st);
  if (c.hpCap || (st.cur && st.cur.dupOf) || (st.cur.blur && st.cur.blur.hpMax)) return 0;
  return (c.stats.HP | 0) - c.parts.reduce((a, p) => a + (st.hpMax[p.n] ?? p.def), 0);
}
// hand it all out in the shape of the Default 200 (half to the Main Body, a tenth to each other part). An Extra Part (Default 1 HP)
// gets its 1 HP; what doesn't divide goes to the Main Body. A part at full HP stays full
function hpSpread(st) {
  const c = computeFor(st);
  if (!hpToGive(st, c)) return "";
  const P = c.parts,
    small = P.filter(p => p.def <= 1),
    big = P.filter(p => p.def > 1),
    total = (c.stats.HP | 0) - small.length,
    w = big.reduce((a, p) => a + p.def, 0);
  if (!big.length || total < big.length) return "";
  const mb = big.find(p => p.n === "Main Body") || big[0],
    max = {};
  small.forEach(p => (max[p.n] = 1));
  big.forEach(p => (max[p.n] = Math.max(1, fl((total * p.def) / w))));
  max[mb.n] += c.stats.HP - Object.values(max).reduce((a, v) => a + v, 0);
  P.forEach(p => {
    const full = c.hpOf(p.n) >= c.maxOf(p.n);
    st.hpMax[p.n] = max[p.n];
    st.hp[p.n] = full ? max[p.n] : Math.min(c.hpOf(p.n), max[p.n]);
  });
  return P.map(p => p.n + " " + max[p.n]).join(", ");
}
const hpGiveTxt = d => (d > 0 ? d + " HP not handed out" : -d + " HP more than the pool");
const hpGiveHTML = (st, c) => {
  const d = hpToGive(st, c);
  return d
    ? `<div class="hpgive"><span>${hpGiveTxt(d)}</span><button class="sm" data-a="hpSpread" title="Half to the Main Body, a tenth to each other part (the shape of the default 200). You can change it on Body & Pleasure.">Spread it for me</button></div>`
    : "";
};
// the Defeated get one line in the log when it happens (every commit: reg/core.js)
function downMark(st) {
  const d = !!(st.cur && st.cur.inBattle && defeatedNow(st));
  if (d === !!(st.cur && st.cur.downSaid)) return;
  if (!d) return delete st.cur.downSaid;
  st.cur.downSaid = 1;
  st.log.unshift({
    title: "Defeated",
    body: "no Actions for the rest of the battle",
    turn: st.cur.turn,
    t: Date.now()
  });
}
// "def": Defeated; "zero": a Heroine whose Main Body is at 0 HP but who isn't Defeated yet; "" otherwise
function downState(st, c) {
  if (defeatedNow(st)) return "def";
  c = c || computeFor(st);
  return st.id.type === "Heroine" && c.maxOf("Main Body") > 0 && c.hpOf("Main Body") <= 0 && !defeatVerdict(st, c)
    ? "zero"
    : "";
}

function castExtras(c, tp) {
  return regReduce("castCost", ST, c, tp);
}

function moreRollUI(rtype, ts, R) {
  let x = "";
  const nm = ts && ts.name;
  if (nm && (ITEM_SPELLS.includes(nm) || nm === "Forge")) {
    const T = [ST].concat(R.vs && tabOf(R.vs) && tabOf(R.vs) !== ST ? [tabOf(R.vs)] : []);
    const L = [];
    T.forEach(t =>
      t.items
        .concat((nm === "Fashionista" || nm === "Forge") && !t.simpleCloth ? t.clothes : []) // Simplified Clothing: not Transmutation
        .forEach(o => L.push([TAB_ID(t) + "|" + o.id, (t === ST ? "" : tabName(t) + ": ") + itemName(o)]))
    );
    x += `<div><label>Item</label>${sel("roll.srItem2", [["", "— choose —"]].concat(L), R.srItem2 || "")}</div>`;
    if (nm === "Forge")
      for (const [f, lab] of [
        ["forgeX1", "Also sacrifice"],
        ["forgeX2", "And"]
      ])
        x += `<div><label>${lab}</label>${sel("roll." + f, [["", "— none —"]].concat(L.filter(([v]) => v.startsWith(TAB_ID(ST) + "|"))), R[f] || "")}</div>`;
    const OPT =
      {
        "Item Flux": [
          ["+", "Heavier"],
          ["-", "Lighter"]
        ],
        "Material Alteration": Object.keys(MATERIALS).map(k => [k, k]),
        "Weapon Alteration": waOpts(pickItem().o),
        "Perfect Fit": [
          ["Enlarged", "Enlarged"],
          ["Shrunken", "Shrunken"],
          ["Normal", "Normal size"]
        ],
        "Item Shift": (() => {
          const { o } = pickItem();
          return o && !shiftRefuse(o) ? shiftTargets(o) : [["", "— choose the item first —"]];
        })(),
        "Fashionista": ((REGS.Fashionista || {}).itemOpts || []).map(k => [k, k]),
        "Enhancement": ST.traits
          .filter(o => o.on !== false && !o.copied && BYKEY[o.key] && BYKEY[o.key].b !== "BCTrait")
          .map(o => [BYKEY[o.key].n, BYKEY[o.key].n]),
        "Forge": E.filter(e => e.b === "Item").map(e => [e.key, e.n])
      }[nm] || ((REGS[nm] || {}).itemOpts || []).map(k => (Array.isArray(k) ? k : [k, k]));
    if (OPT && OPT.length)
      x += `<div><label>${nm === "Forge" ? "Forge" : "Option"}</label>${sel("roll.itemOpt", OPT, R.itemOpt || (OPT[0] || [])[0])}</div>`;
  }
  return (
    x +
    regFire("rollUI", ST, rtype, ts, R)
      .filter(v => typeof v === "string")
      .join("")
  );
}

// voluntary moves (moveTo) don't pass through placeIn: run traps and companions after them too
{
  const mv2 = moveTo;
  moveTo = async function (st, tg, to) {
    const g0 = (groupOf(st) || {}).id;
    const r = await mv2.apply(this, arguments);
    const g1 = (groupOf(st) || {}).id;
    if (g0 !== g1) {
      if (ENC.traps && ENC.traps.length) {
        const L = trapCheck(st, g0, g1);
        if (L.length) st.log.unshift({ title: "Trap!", body: L.join(" · "), turn: st.cur.turn, t: Date.now() });
      }
      moveCompanions(st, g1);
      commit();
    }
    return r;
  };
}

// ======================= LAST ENTRIES =======================

// Event Horizon: Spells and ranged attacks made Near it can only target the one making them
{
  const rt = rollTargets;
  rollTargets = function () {
    const L = rt();
    const R = ST.roll;
    const sp = R.type.startsWith("SPELL:") || !!curTraitSpell();
    const w = R.weapon && ST.items.find(o => o.id === R.weapon);
    const ranged = w && /Ranged/.test(JSON.stringify(tierOf(BYKEY[w.key], w, 2) || ""));
    if ((sp || ranged) && TABS.some(t => fxFlag(t, "horizon") && (t === ST || rangeBetween(ST, t) === "Near")))
      return [ST];
    return L;
  };
}

// ======================= BOOSTS THAT CHANGE NUMBERS =======================
// scale an entry's modifiers when a boost doubles or caps them (applied in compute): the entry's own boostScale
function boostScale(st, e) {
  const R = REG_N && REGS[e.n];
  return R && typeof R.boostScale === "function" ? regSafe(R, "boostScale", () => R.boostScale(st)) || null : null;
}
// boosts that need a per-turn effect, Mana Loan debt, the end of an Adrenaline Rush: turnStart orders 50–60
function boostTurnStart(st, notes) {
  regFire("turnStart@50-60", st, notes);
}

Object.assign(RX, {
  "Second Evasion (Draconic)": {
    has: () => !!regBoost(ST, "secondEvasion"),
    when: p => (p.tried || []).some(x => /^Evasion/.test(x)) && !(p.tried || []).some(x => /Second Evasion/.test(x)),
    roll: "EVA",
    label: "Second Evasion (Draconic Spirit)",
    win: () => "evaded on the second try"
  }
});

// a move away can be stopped (moveStop: Fatal Obsession)
{
  const mv3 = moveTo;
  moveTo = async function (st, tg, to) {
    const b = REG_N && !gaapOn(st) && regFirst("moveStop", st, tg, to);
    if (b) {
      note(b);
      return;
    }
    return mv3.apply(this, arguments);
  };
}
// nothing triggers on this Orgasm (sensSkipPost: Spaced Out)
{
  const sp = bcSensPost;
  bcSensPost = function (total, chart, label) {
    const x = REG_N && regFirst("sensSkipPost", ST, total, chart, label);
    if (x) {
      delete ST.cur.lajja;
      delete ST.cur.sensIgnore;
      return x;
    }
    return sp(total, chart, label);
  };
}

// ======================= GEM MANA (user rulings 2026-10-28) =======================
// Each item that stores Mana (its share of Accessory Mana: a Gemstone Accessory, a Power Armor battery, Enchanted Jewelry and
// Piercings) keeps its own Mana in o.gemMM, up to gemCap. While equipped: Fill (0 AP) moves the character's Mana in, Absorb (0 AP)
// takes it back up to Max Mana. A destroyed item loses its Mana. Mana Recovery past Max Mana flows into the items (gemOverflow).
// Draw (st.cur.draw: one source at a time, an item id or "host"): every Mana cost is paid from that source first (manaHave /
// manaSpend), the rest from the character. The Gemstone Host's gem (Power Core / Devil's Blessing) is a source with its own rules:
// filling it and casting from it need Energy Blast or Dedicated Warrior (rule gemTransfer; filling costs 1 AP), absorbing is 0 AP.
function gemCap(st, o) {
  const c = computeFor(st);
  const v = (c.contrib || [])
    .filter(x => x.it === o.id && x.k === "ACCMM" && x.op === "+" && !x.z)
    .reduce((a, x) => a + x.v, 0);
  // Tsukumogami · Ideal (reg/mods-tsuku.js): Extra Extraordinary doubles it, Fundamental Force Imbalance's Max MM lowers it
  return v > 0 ? Math.max(0, v * (idealOn(o, "Extra Extraordinary") ? 2 : 1) + ffiItem(o).MM) : v;
}
// where an Accessory storing Mana sits: the Wearable Item it is Attached to, the Body Part picked for it, its slot, else its name
const jewHosts = st =>
  (st.items || [])
    .filter(x => x.eq && !x.dropped && BYKEY[x.key] && BYKEY[x.key].g === "Apparel" && !regRec(x, "jewelry"))
    .map(x => [x.id, itemName(x), (x.od ?? itemProps(BYKEY[x.key], x).od) !== 0 && !x.broken])
    .concat(
      (st.clothes || [])
        .filter(c => c.eq !== false)
        .map(c => [c.id, c.name, !c.parts || Object.keys(c.parts).some(p => effCd(c, p) > 0)])
    );
const regRec = (x, k) => !!((REGS[BYKEY[x.key].n] || {}).rules || {})[k];
const gemPlace = (st, o) => {
  const h = o.attTo && jewHosts(st).find(x => x[0] === o.attTo);
  return h ? h[1] : o.jewPart || o.slot || itemName(o);
};
const gemItems = st => (st.items || []).filter(o => itemActive(o) && gemCap(st, o) > 0);
// Mana stores (user ruling 2026-11-27): filling and absorbing cost 0 AP, but 1 AP for a character with Energy Blast or Dedicated
// Warrior (rule gemTransfer). The Hair of a Rapunzel character (rule hairStore) is a store too: st.cur.hair, up to Hair MM
const gemAP = st => (regRule(st, "gemTransfer") ? 1 : 0);
function gemPayAP(st, what) {
  const n = gemAP(st);
  if (!n) return "";
  if ((st.cur.ap | 0) < n) {
    note("Transferring Mana " + what + " costs 1 AP (Energy Blast / Dedicated Warrior).");
    return null;
  }
  st.cur.ap -= n;
  return " · −1 AP";
}
const hairStore = st => !!regRule(st, "hairStore") && (computeFor(st).stats.HAIRMM | 0) > 0;
function drawSrc(st) {
  const d = st.cur && st.cur.draw;
  if (!d) return null;
  if (d === "bb") {
    // Battery Bitch: the one they Penetrate at Stage 5 (reg/toolconv.js)
    const b = tcBBOf(st);
    return b ? { kind: "bb", st, b } : null;
  }
  if (d === "hair") return hairStore(st) ? { kind: "hair", st } : null;
  if (d === "host") {
    const g = gemState(st);
    return g && g.o.on !== false && g.A.od > 0 && regRule(st, "gemTransfer") ? { kind: "host", g, st } : null;
  }
  if (d === "mech") {
    const m = mechRec(st);
    return m && mechBat(st) > 0 ? { kind: "mech", o: m, st } : null;
  } // Transformative Mech Suit's Internal Battery (reg/tech.js)
  if (d === "pa") return paOn(st) && paPowMM(st) > 0 ? { kind: "pa", st } : null; // Power Armor's batteries (or its Special Gemstone)
  if (d === "bond") return tpProvMM(st) > 0 ? { kind: "bond", st } : null; // Spiritual Dependence's Providers (reg/telepathy.js)
  const o = (st.items || []).find(x => x.id === d);
  return o && itemActive(o) && gemCap(st, o) > 0 ? { kind: "item", o, st } : null;
}
const srcMM = s =>
  s.kind === "bb"
    ? Math.max(0, s.b.cur.mm | 0)
    : s.kind === "hair"
      ? Math.max(0, s.st.cur.hair | 0)
      : s.kind === "bond"
        ? tpProvMM(s.st)
        : s.kind === "mech"
          ? mechBat(s.st)
          : s.kind === "pa"
            ? paPowMM(s.st)
            : Math.max(0, (s.kind === "host" ? s.g.A.mm : s.o.gemMM) | 0);
// a Draw source's limit, and setting its Mana
const srcCap = s =>
  s.kind === "bb"
    ? computeFor(s.b).stats.MM | 0
    : s.kind === "hair"
      ? computeFor(s.st).stats.HAIRMM | 0
      : s.kind === "mech"
        ? mechCapNow(s.st)
        : s.kind === "pa"
          ? paPowCap(s.st)
          : s.kind === "host"
            ? s.g.S.mm | 0
            : gemCap(s.st, s.o);
function srcSet(s, v) {
  v = Math.max(0, v | 0);
  if (s.kind === "bb") s.b.cur.mm = v;
  else if (s.kind === "hair") s.st.cur.hair = v;
  else if (s.kind === "mech") mechBatSet(s.st, v);
  else if (s.kind === "pa") paSet(s.st, v);
  else if (s.kind === "host") s.g.A.mm = v;
  else s.o.gemMM = v;
}
const srcLabel = s =>
  s.kind === "bb"
    ? tabName(s.b) + "'s Mana (Battery Bitch)"
    : s.kind === "hair"
      ? "their Hair"
      : s.kind === "mech"
        ? mechPwrName(s.st)
        : s.kind === "pa"
          ? paGem(s.st)
            ? "the Special Gemstone (Power Armor)"
            : "the Power Armor batteries"
          : s.kind === "host"
            ? "the Special Gemstone"
            : itemName(s.o);
// Mana restored to st (Elemental Absorption, Incendium: Pure, Mana Drip, Magic Devour, Life Devour): into the active Mana source,
// up to its limit (Full Mech's power, else the Draw source), else the Mana Meter (up to cap; no limit when cap is left out).
// from: the Trait restoring it; Power Armor takes it instead when that Trait is integrated (or is Elemental Absorption).
// manaRoom: how much fits; manaGain → {n: Mana restored, to: " (into …)" when it went to a source}
function manaRoom(st, cap, from) {
  const s = paFeeds(st, from) ? { kind: "pa", st } : drawSrc(st) && drawSrc(st).kind !== "bb" ? drawSrc(st) : null; // Mana restored isn't a Battery Bitch's
  return s ? Math.max(0, srcCap(s) - srcMM(s)) : cap == null ? Infinity : Math.max(0, cap - (st.cur.mm | 0));
}
function manaGain(st, n, cap, from) {
  if (typeof fxFlag === "function" && fxFlag(st, "noManaGain")) return { n: 0, to: "" }; // Task (Spiral Pupils): no Mana Recovered
  n = Math.max(0, n | 0);
  n = fl(n * blessedF(st, "Overflowing Fountain")); // Sanctified: All Mana gained is Doubled
  const s = paFeeds(st, from) ? { kind: "pa", st } : drawSrc(st) && drawSrc(st).kind !== "bb" ? drawSrc(st) : null; // Mana restored isn't a Battery Bitch's
  if (s) {
    const t = Math.min(n, Math.max(0, srcCap(s) - srcMM(s)));
    srcSet(s, srcMM(s) + t);
    return { n: t, to: " (into " + srcLabel(s) + ")" };
  }
  const b = st.cur.mm | 0;
  st.cur.mm = cap == null ? b + n : Math.max(b, Math.min(cap, b + n));
  return { n: st.cur.mm - b, to: "" };
}
// the Mana a cost can use: the Draw source's, then the character's
// an Enemy the GM gave Infinite Mana (Base Mechanics, Enemy Default Stats) never runs out and pays nothing
const infMana = st => !!(st && st.id && st.id.type === "Enemy" && st.enemy && st.enemy.infMana);
const infTierOver = (st, tier) =>
  infMana(st) && TIERS5.indexOf(tier) > TIERS5.indexOf((ENEMY[st.enemy.cat] || {}).tier); // above its Category's Spell Tier
// cur.manaFrom: another character pays this one's Mana (Twilight: the Shadow casts with its Caster's)
const manaPayer = st => {
  const w =
    (typeof tcWTPayer === "function" ? tcWTPayer(st) : null) ||
    (typeof rapePayer === "function" ? rapePayer(st) : null); // a War Trophy's Spell: the War Trophy's Mana; an Equipped R.A.P.E's Trait: its own
  if (w && w !== st) return w;
  const p = st && st.cur && st.cur.manaFrom && tabOf(st.cur.manaFrom);
  return p && p !== st ? p : null;
};
function manaHave(st) {
  if (manaPayer(st)) return manaHave(manaPayer(st));
  if (artifactLost(st) && computeFor(st).flags.mundane) return 0; // Mundane: no Mana to spend once the Artifact of Power is lost
  if (infMana(st)) return 1e9;
  const s = drawSrc(st);
  return (s ? srcMM(s) : 0) + Math.max(0, st.cur.mm | 0);
}
function manaSpend(st, n) {
  n = Math.max(0, n | 0);
  if (!n) return;
  if (manaPayer(st)) return manaSpend(manaPayer(st), n);
  if (infMana(st)) return;
  const s = drawSrc(st);
  let left = n;
  if (s && s.kind === "bond") left -= tpProvPay(s.st, n);
  else if (s) {
    const t = Math.min(srcMM(s), n);
    if (s.kind === "host") s.g.A.mm = srcMM(s) - t;
    else if (s.kind === "mech") mechBatSet(s.st, srcMM(s) - t);
    else if (s.kind === "pa") paSet(s.st, srcMM(s) - t);
    else if (s.kind === "bb") {
      s.b.cur.mm = srcMM(s) - t;
      tcBBDrain(s.b, st);
    } else {
      gemPaid(s.st, s.o, t >= n); // Marax
      s.o.gemMM = srcMM(s) - t;
    }
    left -= t;
  }
  st.cur.mm = Math.max(0, st.cur.mm - left);
}
// Mana Recovery past Max Mana: into the items with room, in their order
function gemOverflow(st, n, notes) {
  let left = n;
  for (const o of gemItems(st)) {
    if (left <= 0) break;
    const room = gemCap(st, o) - (o.gemMM | 0);
    if (room <= 0) continue;
    const t = Math.min(room, left);
    o.gemMM = (o.gemMM | 0) + t;
    left -= t;
    notes.push(itemName(o) + ": +" + t + " Mana (past Max Mana)");
  }
  if (left > 0 && hairStore(st)) {
    const t = Math.min(left, (computeFor(st).stats.HAIRMM | 0) - (st.cur.hair | 0));
    if (t > 0) {
      st.cur.hair = (st.cur.hair | 0) + t;
      notes.push("Hair: +" + t + " Mana (past Max Mana)");
    }
  }
}
// after each change: destroyed items lose their Mana; stored Mana within its cap; the old single pool (cur.acc) shared out once
function gemSweep(st) {
  if (!st || !st.items) return;
  if ((st.cur.acc | 0) > 0) {
    let left = st.cur.acc | 0;
    gemItems(st).forEach(o => {
      const t = Math.min(left, gemCap(st, o) - (o.gemMM | 0));
      if (t > 0) {
        o.gemMM = (o.gemMM | 0) + t;
        left -= t;
      }
    });
    delete st.cur.acc;
  }
  st.items.forEach(o => {
    if (o.gemMM == null) return;
    if (o.broken && !(o.od > 0)) o.gemMM = 0;
    else if (itemActive(o)) {
      const c = gemCap(st, o);
      if (c > 0 && o.gemMM > c) o.gemMM = c;
    }
  });
  if (st.cur.draw && !drawSrc(st)) delete st.cur.draw;
}
// the controls on an item's row (Items & Clothing and the Combat Dashboard): stored / cap, Fill, Absorb, Draw
function gemCtl(o) {
  if (!itemActive(o))
    return o.gemMM > 0 ? `<span class="tiny muted">${o.gemMM | 0} Mana stored (equip it to use)</span>` : "";
  const cap = gemCap(ST, o);
  if (!cap) return "";
  return gemCtlHTML(o.id, o.gemMM | 0, cap, "", "");
}
function gemCtlHTML(id, mm, cap, fillWhy, drawWhy) {
  const on = ST.cur.draw === id;
  return (
    `<span class="gemctl flex tiny"><span title="Stored Mana / what it can hold">Mana <b>${mm}</b>/${cap}</span><input type="number" class="n xs" id="gm-${id}" placeholder="all" min="0" style="width:56px" title="How much to move (blank: as much as fits)">` +
    `<button class="sm" data-a="gemFill" data-id="${id}" ${fillWhy ? `disabled title="${esc(fillWhy)}"` : 'title="Move your Mana in (0 AP)"'}>Fill</button><button class="sm" data-a="gemAbsorb" data-id="${id}" title="Take its Mana back, up to Max Mana (0 AP)">Absorb</button>` +
    `<label class="inline" title="${esc(drawWhy || "While on, every Mana cost is paid from this first")}"><input type="checkbox" data-a="gemDraw" data-ev="change" data-id="${id}" ${on ? "checked" : ""} ${drawWhy ? "disabled" : ""}> Draw</label></span>`
  );
}
// the Gemstone Host's gem as an item row
// Rapunzel's Hair as a Mana store row
function hairStoreRow() {
  if (!hairStore(ST)) return "";
  return `<div class="itrow flex small"><b>Hair</b><span class="tiny muted">Rapunzel · stores Mana${gemAP(ST) ? " · transfers 1 AP" : ""}</span><span class="itctl">${gemCtlHTML("hair", ST.cur.hair | 0, computeFor(ST).stats.HAIRMM | 0, "", "")}</span></div>`;
}
function hostGemRow() {
  return hostGemRow0() + hairStoreRow();
}
function hostGemRow0() {
  const g = gemState(ST);
  if (!g || g.o.on === false) return "";
  const why = regRule(ST, "gemTransfer")
    ? ""
    : "Only characters with Energy Blast or Dedicated Warrior can fill it or cast from it";
  return `<div class="itrow flex small"><b>${esc(g.form)}</b><span class="tiny muted">Gemstone Host · Unique · OD ${g.A.od}/${g.S.od}${g.A.od <= 0 ? " · broken" : ""}</span><span class="itctl">${g.A.od > 0 ? gemCtlHTML("host", g.A.mm | 0, g.S.mm, why ? why : "", why) : '<span class="tiny warnline">OD 0: no Mana</span>'}</span></div>`;
}
const amtOf = id => {
  const el = $("#gm-" + id);
  const v = el && el.value !== "" ? +el.value : null;
  return v != null && v >= 0 ? v : null;
};
const GEM_ACT = {
  gemFill(el) {
    const id = el.dataset.id,
      a = amtOf(id);
    if (id === "host") {
      const g = gemState(ST);
      if (!g) return;
      if (!regRule(ST, "gemTransfer")) {
        note("Only characters with Energy Blast or Dedicated Warrior can transfer Mana into their gemstone.");
        return;
      }
      const n = Math.min(a ?? Infinity, ST.cur.mm, g.S.mm - (g.A.mm | 0));
      if (n <= 0) return;
      ST.cur.mm -= n;
      g.A.mm = (g.A.mm | 0) + n;
      if (ST.cur.ap > 0) ST.cur.ap--;
      log("Mana transferred to " + g.form, n + " Mana · −1 AP");
      commit();
      return;
    }
    if (id === "hair") {
      if (!hairStore(ST)) return;
      const n = Math.min(a ?? Infinity, ST.cur.mm, (C.stats.HAIRMM | 0) - (ST.cur.hair | 0));
      if (n <= 0) return;
      const ap = gemPayAP(ST, "to their Hair");
      if (ap == null) return;
      ST.cur.mm -= n;
      ST.cur.hair = (ST.cur.hair | 0) + n;
      log("Mana stored in their Hair", n + " Mana" + (ap || " (0 AP)"));
      commit();
      return;
    }
    const o = ST.items.find(x => x.id === id);
    if (!o || !itemActive(o)) return;
    const n = Math.min(a ?? Infinity, ST.cur.mm, gemCap(ST, o) - (o.gemMM | 0));
    if (n <= 0) return;
    const ap = gemPayAP(ST, "into " + itemName(o));
    if (ap == null) return;
    ST.cur.mm -= n;
    o.gemMM = (o.gemMM | 0) + n;
    log("Mana stored in " + itemName(o), n + " Mana" + (ap || " (0 AP)"));
    commit();
  },
  gemAbsorb(el) {
    const id = el.dataset.id,
      a = amtOf(id),
      room = Math.max(0, C.stats.MM - ST.cur.mm);
    if (id === "host") {
      const g = gemState(ST);
      if (!g || g.A.od <= 0) return;
      const n = Math.min(a ?? Infinity, g.A.mm | 0, room);
      if (n <= 0) return;
      g.A.mm -= n;
      ST.cur.mm += n;
      log("Mana absorbed from " + g.form, "+" + n + " Mana (0 AP)");
      commit();
      return;
    }
    if (id === "hair") {
      if (!hairStore(ST)) return;
      const n = Math.min(a ?? Infinity, ST.cur.hair | 0, room);
      if (n <= 0) return;
      const ap = gemPayAP(ST, "from their Hair");
      if (ap == null) return;
      ST.cur.hair -= n;
      ST.cur.mm += n;
      log("Mana absorbed from their Hair", "+" + n + " Mana" + (ap || " (0 AP)"));
      commit();
      return;
    }
    const o = ST.items.find(x => x.id === id);
    if (!o || !itemActive(o)) return;
    const n = Math.min(a ?? Infinity, o.gemMM | 0, room);
    if (n <= 0) return;
    const ap = gemPayAP(ST, "from " + itemName(o));
    if (ap == null) return;
    o.gemMM -= n;
    ST.cur.mm += n;
    log("Mana absorbed from " + itemName(o), "+" + n + " Mana" + (ap || " (0 AP)"));
    commit();
  },
  gemDraw(el) {
    const id = el.dataset.id;
    if (el.checked) {
      ST.cur.draw = id;
      if (!drawSrc(ST)) {
        delete ST.cur.draw;
        note("That can't be drawn from now.");
      }
    } else if (ST.cur.draw === id) delete ST.cur.draw;
    commit();
  }
};
