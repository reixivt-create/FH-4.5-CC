// registry plan: code that wraps or loops over the per-entry tables (ABIL, SR, …) waits until the records exist (reg/views.js)
var REG_LIVE = false; // set once reg/core.js has loaded (regRule answers nothing before)

("use strict");
// "Limbs | This refers to Arms, Legs, Tails, Wings, and Tentacles" (Base Mechanics)
const LIMB_RE = /Arm|Leg|Tail|Wing|Tentacle|Roots/;
// ======================= DATA INDEX =======================
const DB = window.DB;
const E = DB.entries;
E.forEach((e, i) => {
  e.id = i;
  e.key = e.b + "|" + e.n;
});
const BYKEY = {};
E.forEach(e => (BYKEY[e.key] = e));
const byName = (b, n) => BYKEY[b + "|" + n];
const CLOTHES = DB.clothing,
  ITEMMODS = DB.itemMods;

// ======================= CONSTANTS =======================
const ROLLS = ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES", "BAR"];
const OFFR = ["ATT", "GRA", "LEW", "CUR", "VIO"],
  REACTR = ["EVA", "ESC", "STR", "RES"];
const RNAME = {
  ATT: "Attack",
  GRA: "Grapple",
  LEW: "Lewd",
  CUR: "Curse",
  VIO: "Violate",
  EVA: "Evasion",
  ESC: "Escape",
  STR: "Struggle",
  RES: "Resistance",
  BAR: "Barrier",
  SHD: "Shield"
};
const ALIAS = { OFF: OFFR, REACT: REACTR, C5: ["ATT", "EVA", "RES", "ESC", "STR"], ALL: ROLLS.slice(0, 9) };
const SENZ = [
  ["SEN", "All", "All Sensitivity"],
  ["SEN_NE", "NE", "Non-Erotic"],
  ["SEN_O", "O", "Oral"],
  ["SEN_B", "B", "Breasts"],
  ["SEN_N", "N", "Nipples"],
  ["SEN_A", "A", "Ass"],
  ["SEN_P", "P", "Pussy"],
  ["SEN_CT", "CT", "Clit"],
  ["SEN_CK", "CK", "Cock"],
  ["SEN_TAIL", "TAIL", "Tail"],
  ["SEN_EARS", "EARS", "Ears"],
  ["SEN_SNAKE", "SNAKE", "Snake Body"],
  ["SEN_TENT", "TENT", "Tentacle"]
];
const ZONENAME = {
  O: "Oral",
  B: "Breasts",
  N: "Nipples",
  A: "Ass",
  P: "Pussy",
  CT: "Clit",
  CK: "Cock",
  NE: "Non-Erotic",
  H: "Hair",
  TAIL: "Tail",
  TENT: "Tentacle",
  TONGUE: "Tongue",
  SNAKE: "Snake Body",
  ARM: "Arms",
  CUR: "vs Curse",
  ENTH: "vs Enthrallment",
  IMP: "vs Impregnation",
  VIO: "vs Violate"
};
const STATNAME = {
  PDN: "Physical Damage Negation",
  SDN: "Spell Damage Negation",
  PDR: "Physical Damage received",
  SDR: "Spell Damage received",
  HP: "Max HP",
  MM: "Max Mana",
  MR: "Mana Recovery",
  SP: "Max SP",
  AP: "Action Points",
  TP: "Trait Points",
  TPM: "Magic Trait slots",
  TPP: "Physical Trait slots",
  BPD: "Base Physical Dmg",
  EPD: "Extra Physical Dmg",
  SD: "Spell Damage",
  WC: "Weight Capacity",
  CORR: "Corruption",
  HAIRMM: "Hair Mana",
  HAIRMR: "Hair MR",
  ACCMM: "Accessory Mana",
  DNEG: "Damage Negation dice",
  IMPR: "Impregnation roll",
  PD: "Physical Damage",
  PP: "Pleasure gain",
  HPbase: "Default HP",
  MMbase: "Default MM"
};
const PLEASURE = {
  NE: [0, 0, 5, 10, 15],
  O: [0, 5, 10, 15, 20],
  A: [5, 10, 15, 20, 25],
  B: [10, 15, 20, 25, 30],
  N: [15, 20, 25, 30, 35],
  P: [20, 25, 30, 35, 40],
  CT: [25, 30, 35, 40, 45],
  CK: [30, 35, 40, 45, 50],
  TAIL: [30, 35, 40, 45, 50],
  EARS: [20, 25, 30, 35, 40],
  SNAKE: [10, 15, 20, 25, 30],
  TENT: [35, 40, 45, 50, 55]
};
const SEXDMG = [2, 4, 6, 8, 10];
const GEN_CHART = [
  [4, "Nothing", 0, ""],
  [10, "Light Breathing", 5, ""],
  [20, "Heavy Breathing", 10, ""],
  [25, "Moaning", 15, ""],
  [30, "Loud Moaning", 20, ""],
  [35, "Screaming", 25, ""],
  [40, "Orgasmic Convulsion", 30, "+5 To Next Sensitivity Roll"],
  [45, "Intense Orgasmic Convulsions", 35, "+10 To Next Sensitivity Roll"],
  [50, "Full Body Convulsions", 40, "+15 To Next Sensitivity Roll"]
];
const PUSSY_CHART = [
  [
    55,
    "Deep Vaginal Convulsions",
    45,
    "Ejaculation threshold for Cocks/Tentacles in her Pussy lowered by 20% next turn"
  ],
  [60, "Orgasm", 50, "Roll Another Sensitivity Dice"],
  [65, "Intense Orgasm", 55, "−5 to Attack, Evasion, Resistance, Escape & Struggle next turn"],
  [70, "Anal Contraction Climax", 60, "Ejaculation threshold for Cocks/Tentacles in her Ass lowered by 40% next turn"],
  [
    75,
    "Vaginal Contraction Climax",
    65,
    "Ejaculation threshold for Cocks/Tentacles in her Pussy lowered by 40% next turn"
  ],
  [80, "Multiple Orgasms", 70, "Roll Three Sensitivity Dice with a −10 Modifier"],
  [85, "Squirting Orgasm", 75, "Roll a d50: extra Mana lost"],
  [90, "Full Body Orgasm", 80, "−15 to Attack, Evasion, Resistance, Escape & Struggle next turn"],
  [96, "Ahegao", 85, "Cannot make Resistance Rolls for 1 turn"],
  [1e9, "Mindbreak", 90, "Lose all will to fight: Resistance ≥50 at start of every turn (−10 per failure)"]
];
const COCK_CHART = [
  [
    60,
    "Ejaculation",
    100,
    "Top 20% of opponent roll",
    "−15 to Attack, Evasion, Resistance, Escape & Struggle next turn"
  ],
  [
    70,
    "Exhausting Ejaculation",
    150,
    "Top 40% of opponent roll",
    "−30 to Attack, Evasion, Resistance, Escape & Struggle next turn"
  ],
  [80, "Multiple Ejaculations", 200, "Top 60% of opponent roll", "Roll Three Sensitivity Dice with a −10 Modifier"],
  [90, "Ahegao", 250, "Top 80% of opponent roll", "Cannot make Resistance Rolls for 1 turn"],
  [1e9, "Mindbreak", 300, "100%", "Lose all will to fight (Resistance ≥50 each turn)"]
];
const PEN_DESC = {
  Oral: [
    "—",
    "Cock Pressing Against Lips",
    "Tongue Tasting Glans",
    "Nearly Choking",
    "Battering The Throat Barrier",
    "Deepthroat / Oral Virginity Lost",
    "All The Way Through (Tentacle & Tail only)"
  ],
  Ass: [
    "—",
    "Unwilling Rosebud",
    "Tight Squeeze",
    "Struggling To Hold",
    "Sphincter Surrendering",
    "Fully Stuffed / Ass Virginity Lost",
    "All The Way Through (Tentacle & Tail only)"
  ],
  Pussy: [
    "—",
    "Labia Shut Tight",
    "Cunt Spreading Apart",
    "Stretching Wider",
    "Hymen Tearing / Digging Deeper",
    "Uterus Pounded / Pussy Virginity Lost",
    "Cervix Penetration"
  ],
  Cock: [
    "—",
    "Head Teased",
    "Just The Tip",
    "Halfway In",
    "Nearly Devoured",
    "Fully Enveloped / Cock Virginity Lost",
    "Cervix Penetration (Pussy only)"
  ],
  Nipples: [
    "—",
    "What Are You Doing?!",
    "That Doesn't Go In There!",
    "Stop Pushing!",
    "Isn't That Deep Enough!?",
    "Too Much!",
    "AHHHHHH!"
  ]
};
const PEN_MULT = [1, 1, 2, 2, 3, 3, 4];
const NIP_PEN_MULT = [1, 1, 2, 2, 2, 3, 4];
const CAT = ["Lowly", "Monstrous", "Devil", "Fiend", "Lord"];
const ENEMY = {
  Lowly: { SP: 20, MM: 1000, MR: 20, AP: 1, dice: 10, traits: 5, ep: 10, tier: "Minor", horde: 100 },
  Monstrous: { SP: 30, MM: 1500, MR: 40, AP: 2, dice: 25, traits: 6, ep: 25, tier: "Moderate", horde: 125 },
  Devil: { SP: 40, MM: 2000, MR: 60, AP: 3, dice: 50, traits: 7, ep: 50, tier: "Major", horde: 150 },
  Fiend: { SP: 50, MM: 2500, MR: 80, AP: 4, dice: 75, traits: 8, ep: 75, tier: "Monumental", horde: 175 },
  Lord: { SP: 60, MM: 3000, MR: 100, AP: 5, dice: 100, traits: 9, ep: 100, tier: "Magnificent", horde: 200 }
};
const UNITS = [
  ["Team", 1, 4, 1, "Small"],
  ["Squad", 5, 12, 2, "Small"],
  ["Section", 13, 25, 3, "Small"],
  ["Platoon", 26, 50, 4, "Small"],
  ["Company", 51, 300, 5, "Medium"],
  ["Battalion", 301, 3000, 6, "Medium"],
  ["Brigade", 3001, 6000, 7, "Medium"],
  ["Division", 6001, 20000, 8, "Medium"],
  ["Corps", 20001, 50000, 9, "Large"],
  ["Field Army", 50001, 200000, 10, "Large"],
  ["Army Group", 200001, 500000, 11, "Large"],
  ["Army Region", 500001, 1e9, 12, "Large"]
];
const TYPE_CORR = { Heroine: -20, Villain: 40, Distinguished: 0, Enemy: 0 };
const CORR_STAGE = v =>
  v < 20 ? "Blessed" : v < 40 ? "Blemished" : v < 60 ? "Sinful" : v < 80 ? "Perverse" : "Damned";
const STAGE_ORDER = ["Blessed", "Blemished", "Sinful", "Perverse", "Damned"];
// each character's Corruption Stage at their last compute (Blessed Affinity reads it: bc.js blessAff)
const STAGE_OF = new WeakMap();
const HUMAN_PARTS = [
  ["Head", 20, -40],
  ["Main Body", 100, 0],
  ["Left Arm", 20, -5],
  ["Right Arm", 20, -5],
  ["Left Leg", 20, -10],
  ["Right Leg", 20, -10]
];
const CLOTH_PARTS = [
  "Head",
  "Shoulders",
  "R Upper Arm",
  "R Lower Arm",
  "L Upper Arm",
  "L Lower Arm",
  "Chest",
  "Stomach",
  "Hips",
  "Ass",
  "Genitalia",
  "R Upper Leg",
  "R Lower Leg",
  "L Upper Leg",
  "L Lower Leg"
];
const CLOTH_SECTIONS = {
  "Head": ["Head"],
  "Upper Body": ["Shoulders", "R Upper Arm", "R Lower Arm", "L Upper Arm", "L Lower Arm", "Chest", "Stomach"],
  "Lower Body": ["Hips", "Ass", "Genitalia", "R Upper Leg", "R Lower Leg", "L Upper Leg", "L Lower Leg"]
};
const LAYERS = ["Underwear", "Outerwear", "Overwear"];
const LAYER_SEN = { Underwear: -4, Outerwear: -6, Overwear: -10 };
const ARMOR_CD = { Light: 16, Medium: 24, Heavy: 32, Cumbersome: 40, Leaden: 48 };
const WEIGHTS = { Feathery: 0, Light: 1, Medium: 2, Heavy: 4, Cumbersome: 8, Leaden: 16, Varies: 0, Various: 0 };
const ITEM_COST = {
  Warfare: 10,
  Expendable: 2,
  Apparel: 2,
  Utility: 20,
  "Pacification Equipment": 10,
  Narrative: 1,
  Unique: 0
}; // Narrative 1 (Base Mechanics; user ruling 2026-10-28 over the Items book's 0)
const STYLES = {}; // clothing styles: filled from the STYLE records (reg/styles.js)
const STATUS = {
  "Mana Burn": { t: "Pure Elemental", turns: 3, d: "MR bonuses become Mana loss." },
  "Paralyzed": {
    t: "Pure Elemental",
    turns: 1,
    d: "No Evasion, Escape, Struggle, Offensive rolls, or non-magic position change."
  },
  "Frigid": { t: "Pure Elemental", turns: 3, d: "Halve one Offensive roll of choice per affected body part." },
  "Brittle": {
    t: "Pure Elemental",
    turns: 1,
    d: "Attacks vs the brittle part inflict the appropriate Physical Status Effect."
  },
  "Lightheaded": {
    t: "Pure Elemental",
    turns: 2,
    d: "Offensive/EVA/ESC/STR/RES dice drop one tier (d10 → disabled).",
    tier: -1
  },
  "Wet": { t: "Pure Elemental", turns: 3, d: "Enables Paralyzed on Main Body; Frigid can pick two rolls." },
  "Dazzled": {
    t: "Pure Elemental",
    turns: 2,
    d: "A d5 picks the Offensive Roll used (wasted AP if it can't be used) and the Reactionary Roll (an automatic fail if it isn't possible)."
  },
  // Zagan: Miracle Liquid (reg/item-seals.js)
  "Drunk": {
    t: "Pure Elemental",
    turns: null,
    d: "+10 to Offensive Rolls, Double Damage, −20 Evasion and Resistance; a d6 at the start of each Turn sets that Turn's focus.",
    m: { OFF: 10, EVA: -20, RES: -20 }
  },
  "Flushed": { t: "Corrupted Elemental", turns: 1, d: "All Pleasure doubled.", m: { "PP*": 2 } },
  "Ahegao": { t: "Corrupted Elemental", turns: 1, d: "Cannot make Resistance Rolls.", dis: ["RES"] },
  "Chilled": { t: "Corrupted Elemental", turns: 3, d: "Halve one Reactionary roll of choice per affected body part." },
  "Petrified": {
    t: "Corrupted Elemental",
    turns: null,
    d: "Chosen parts behave as Bound, immune to Offensive Rolls, no Reactionary Rolls."
  },
  "Airhead": { t: "Corrupted Elemental", turns: 2, d: "All Traits disabled.", flag: "airhead" },
  "Thirsty": { t: "Corrupted Elemental", turns: 2, d: "All Struggle Rolls disabled.", dis: ["STR"] },
  "Mindbreak": {
    t: "Corrupted Elemental",
    turns: null,
    d: "All will to fight lost. Resistance ≥80 (status) / ≥50 (sensitivity) at start of turn; −10 per failure."
  },
  "Bleed": {
    t: "Physical",
    turns: null,
    d: "−2 HP on the bled part at end of first turn, doubling each turn; re-applying adds −2."
  },
  "Concussed": { t: "Physical", turns: null, d: "Max AP halved.", m: { "AP/": 2 } },
  "Broken": { t: "Physical", turns: null, d: "Broken arm: its attacks deal half damage. Broken leg: +1 AP to Evade." },
  "Severed": { t: "Physical", turns: null, d: "Tentacle/Tail/Tongue reduced to 0 HP (disabled)." },
  "Knock Down": {
    t: "Physical",
    turns: 1,
    d: "No Evasion, Offensive rolls or physical position change.",
    dis: ["EVA", "ATT", "GRA", "LEW", "CUR", "VIO"]
  },
  "Heartache": { t: "Special", turns: 3, d: "Cannot use Mana." },
  "Stunted": { t: "Special", turns: 3, d: "Cannot recover Mana (MR skipped at end of turn).", flag: "stunted" },
  "Vulnerable": { t: "Special", turns: 3, d: "Cannot defend against Lewd or Violate (except Chastity Barrier)." },
  "Weakness": { t: "Special", turns: 3, d: "Physical Traits disabled; Base Physical Damage 0.", flag: "weakness" },
  "Overdosed": {
    t: "Special",
    turns: null,
    d: "−50 to all Offensive and Reactionary rolls (except Sensitivity).",
    m: { OFF: -50, REACT: -50 }
  },
  "Surrender": { t: "Sensitivity", turns: null, d: "Natural 100: obedient slave until a Resistance roll of 90+." },
  "Airborne": { t: "State", turns: null, d: "Airborne." },
  "Hidden": { t: "State", turns: null, d: "Cannot be targeted." },
  "Lactating": { t: "State", turns: null, d: "Breast/Nipple sensitivity rolls spray Milk & Mana (Max MM ÷ 25)." },
  "Pregnant": { t: "State", turns: null, d: "Pregnancy stage effects (set stage in Pleasure & Penetration)." },
  "Super Mode": { t: "State", turns: null, d: "Use the Super Mode toggle on the characteristic." },
  "Femininity/Masculinity berserk": { t: "State", turns: 1, d: "ATT/EVA/GRA/ESC/STR dice drop to d10.", dice10: 1 }
};
const PREG = {
  1: { tired: 4, horm: 2, mr: 20, w: 2 },
  2: { tired: 8, horm: 4, mr: 40, w: 4, flow: 2 },
  3: { tired: 12, horm: 6, mr: 60, w: 6, flow: 4, breast: 2 },
  4: { tired: 16, horm: 8, mr: 80, w: 8, flow: 6, breast: 3 },
  5: { tired: 20, horm: 10, mr: 100, w: 10, flow: 8, breast: 4 },
  B: { tired: 24, flow: 10, breast: 5 }
};

// ======================= HELPERS =======================
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fl = Math.floor;
// test mode (build/test): window.__testUid / __testRand give ids and dice their own seeded sources
const uid = () => (window.__testUid ? window.__testUid() : Math.random().toString(36).slice(2, 9));
const sgn = v => (v > 0 ? "+" + v : "" + v);
function parseKey(k) {
  const m = k.match(/^([A-Za-z0-9_]+?)(?:@([A-Z]+))?([*\/])?$/);
  if (!m) return { k, z: "", op: "+" };
  return { k: m[1], z: m[2] || "", op: m[3] || "+" };
}
function diceTierDown(d, n) {
  const T = [100, 75, 50, 25, 10];
  let i = T.indexOf(d);
  if (i < 0) {
    return n > 0 ? d : Math.max(0, fl(d * 0.75));
  }
  i += n;
  return i >= T.length ? 0 : T[Math.max(0, i)];
}
function ppDice(pp) {
  return pp < 200 ? 100 : pp < 400 ? 75 : pp < 600 ? 50 : pp < 800 ? 25 : 10;
}
function corrDice(c) {
  return c < 20 ? 10 : c < 40 ? 25 : c < 60 ? 50 : c < 80 ? 75 : 100;
}
function senDiceFor(pp) {
  return pp < 50 ? 10 : pp < 100 ? 25 : pp < 300 ? 50 : pp < 600 ? 75 : 100;
}
function band(total) {
  return total <= 10 ? 0 : total <= 25 ? 1 : total <= 50 ? 2 : total <= 75 ? 3 : 4;
}
function pptier(pp) {
  return pp <= 0 ? 0 : pp < 200 ? 1 : pp < 400 ? 2 : pp < 600 ? 3 : pp < 800 ? 4 : 5;
}
function evalExpr(expr, env) {
  try {
    const keys = Object.keys(env);
    return Number(new Function(...keys, "return (" + expr + ");")(...keys.map(k => env[k]))) || 0;
  } catch (err) {
    return 0;
  }
}
function evalCond(c, S) {
  if (!c) return true;
  try {
    return !!new Function("S", "return (" + c + ");")(S);
  } catch (e) {
    return false;
  }
}
function factorOf(mul, div) {
  const d = mul - div;
  if (d > 1) return d;
  if (d < -1) return 1 / -d;
  return 1;
}
function factorTxt(f) {
  return f === 1 ? "×1" : f > 1 ? "×" + +f.toFixed(2) : "÷" + +(1 / f).toFixed(2);
}

// ======================= STATE =======================
function newState() {
  return {
    v: 2,
    uid: uid(),
    incoming: [],
    id: {
      name: "New Character",
      player: "",
      type: "Heroine",
      genitals: "Pussy",
      heroineDice: false,
      notes: "",
      kinks: "",
      other: ""
    },
    lvl: { level: 1, ep: 0, surcharge: 0, ups: {}, sac: {} },
    enemy: { cat: "Devil", hp: 150, infMana: false, horde: false, members: 18 },
    base: { HP: 200, MM: 1000, MR: 20, SP: 20, AP: 2, TP: 2, BPD: 2, EPD: 0, SD: 0 },
    hpMax: {},
    hp: {},
    bound: {},
    cur: {
      mm: 1000,
      sp: 20,
      ap: 2,
      pp: 0,
      corrAdj: 0,
      corrSpent: 0,
      hair: 0,
      acc: 0,
      turn: 1,
      sensThisTurn: 0,
      cdLostBattle: 0,
      inBattle: false,
      henshinUsed: false
    },
    pen: { Oral: 0, Ass: 0, Pussy: 0, Cock: 0, Nipples: 0 },
    status: [],
    temps: [],
    manual: {},
    chars: [],
    traits: [],
    items: [],
    clothes: [],
    bc: [],
    favored: "",
    penMax: 6,
    penBy: {},
    boundBy: {},
    simpleCloth: false,
    simple: {},
    boundStr: {},
    peApplied: [],
    ejac: { delays: 0, consec: 0, refractory: 0, bonus: 0 },
    preg: { stage: 0, mode: "Fast", turn: 0 },
    orgasms: 0,
    log: [],
    prompts: [],
    roll: {
      type: "ATT",
      vs: "",
      vsPart: "",
      vsZone: "P",
      vsGroup: "",
      whirl: false,
      omniSelf: false,
      vsAim: "body",
      vsCloth: "",
      vsClothPart: "",
      vsWhole: false,
      override: false,
      ovr: 100,
      corr: 0,
      sit: 0,
      target: "",
      part: "Right Arm",
      weapon: "",
      zone: "P",
      src: "Violate",
      cloth: "auto",
      ppMult: 1,
      sovr: false,
      sovrD: 100,
      sit2: 0,
      autoPP: true,
      autoMM: true,
      autoDmg: true,
      autoTemp: true,
      lastC: null,
      lastS: null
    },
    ui: {
      open: {
        s0: true,
        s1: true,
        s2: true,
        s3: true,
        s4: false,
        s5: true,
        s5a: true,
        s6: false,
        s7: false,
        s8: false,
        s9: false
      },
      traitTab: "Physical",
      charBook: "Body",
      theme: "auto"
    }
  };
}
let ST;
const SAVEKEY = "tabletop-sheet.v2";
function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(SAVEKEY) || "{}");
  } catch (e) {
    return {};
  }
}
function saveAll(o) {
  try {
    localStorage.setItem(SAVEKEY, JSON.stringify(o));
  } catch (e) {}
}
function persist() {
  const all = loadAll();
  if (TABS.length) {
    all.tabs = TABS;
    all.active = Math.max(0, TABS.indexOf(ST));
    all.enc = ENC;
    all.layout = LAYOUT;
  }
  all.current = ST;
  all.auto = AUTO;
  all.autoV = 1; // settings saved since ruleFree is on by default (v0.8.5.7)
  saveAll(all);
}
const OIL_NEW = { Aphrodisiac: "Ylang Ylang", Sedative: "Lavender", Brainwash: "Sandalwood" };
function migrate(s) {
  if (typeof cxRegAll === "function") cxRegAll(s); // Custom Spells and Physicals (reg/custom.js)
  // an entry renamed in the Doc of 2026-12-07
  (s.items || []).forEach(o => {
    if (o.key === "Item|S.P.L.U.R (Super Pressurized Lactation Udder Rifle)")
      o.key = "Item|S.P.L.U.R.T (Super Pressurized Lactation Udder Rifle and Tank)";
  });
  // Ointments renamed in the Doc of 2026-12-24
  (s.items || []).concat(s.peApplied || []).forEach(o => {
    const m = String(o.key).match(/^Item\|(\w+) Oil$/);
    if (m && OIL_NEW[m[1]]) o.key = "Item|" + OIL_NEW[m[1]] + " Oil";
  });
  (s.items || []).forEach(o => normMods(o));
  ["chars", "traits"].forEach(k =>
    (s[k] || []).forEach(o => {
      const e = BYKEY[o.key];
      if (e && e.v && o.v == null) o.v = e.v[1];
    })
  );
  (s.clothes || []).forEach(c => normMods(c));
  const d = newState();
  for (const k in d) {
    if (s[k] === undefined) s[k] = d[k];
    else if (d[k] && typeof d[k] === "object" && !Array.isArray(d[k])) {
      for (const kk in d[k]) if (s[k][kk] === undefined) s[k][kk] = d[k][kk];
    }
  }
  if (!s.uid) s.uid = uid();
  if (!Array.isArray(s.incoming)) s.incoming = [];
  if (Array.isArray(s.chars)) tentMigrate(s);
  // Keep saved Breast picks off while No Breasts is on. GK
  syncNoBreastsChars(s);
  return s;
}

// a part held only by Restraint Pacification Equipment (no Grapple on it) doesn't count as Bound for Evasion or movement while
// restraintFree is on (Floating or Airborne, reg/elevation.js; an effect flag; or a rule, possibly a function of st)
function restraintFree(st) {
  if (typeof elevRestraintFree === "function" && elevRestraintFree(st)) return true;
  if (typeof fxFlag === "function" && fxFlag(st, "restraintFree")) return true;
  const r = typeof regRule === "function" ? regRule(st, "restraintFree") : undefined;
  return typeof r === "function" ? !!r(st) : !!r;
}
function boundFree(st, part) {
  return (
    !!st.bound[part] &&
    !((st.boundStr || {})[part] > 0) &&
    (st.peApplied || []).some(r => r.part === part && !r.dis && BYKEY[r.key] && BYKEY[r.key].s === "Restraints") &&
    restraintFree(st)
  );
}
// ======================= TENTACLES =======================
// Each Tentacle has its own Main and Secondary Tentacle Characteristics (Body Characteristics, Multi-Tentacled). The Main
// Tentacle's are ordinary Characteristics (its Main, and its Non-Unique Secondaries: the Unique ones don't take a slot, user
// ruling 2026-11-08); Multi-Tentacled's Tentacle 2, 3 … each pick a Main and one Secondary, kept on the Multi-Tentacled
// record (o.adv.tents[i] = {main, sec}: entry keys). Those picks are owned as virtual entries (_tent: the Tentacle), whose
// "Tentacle" modifiers apply to that Tentacle only (compute, curTent)
const TENT_UNIQUE = ["Multi-Tentacled", "Tentacle Polymorphism", "Tentacle Abomination"];
const tentE = o => (o && o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === "Tentacle" ? BYKEY[o.key] : null);
const tentMulti = st =>
  (st.chars || []).find(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === "Multi-Tentacled");
function tentSlots(st) {
  const ch = (st.chars || []).filter(tentE);
  const main = ch.find(o => BYKEY[o.key].s === "Main"),
    secs = ch.filter(o => BYKEY[o.key].s !== "Main" && !TENT_UNIQUE.includes(BYKEY[o.key].n));
  const out = [{ part: "Tentacle", main: main ? main.key : "", secs: secs.map(o => o.key), own: true }];
  const m = tentMulti(st);
  if (m) {
    const T = (m.adv && m.adv.tents) || [];
    for (let i = 0; i < vOf(m); i++) {
      const t = T[i] || {};
      out.push({ part: "Tentacle " + (i + 2), main: BYKEY[t.main] ? t.main : "", secs: BYKEY[t.sec] ? [t.sec] : [] });
    }
  }
  return out;
}
// the Tentacle (body part name) making this roll has the named Main or Secondary
function tentWith(st, name, part) {
  if (!st || !/^Tentacle( \d+)?$/.test(part || "")) return false;
  const s = tentSlots(st).find(x => x.part === part);
  return !!s && [s.main].concat(s.secs).some(k => BYKEY[k] && BYKEY[k].n === name);
}
// "Aggressive Knotty Tentacle 2": its Main, its Secondaries (without "Tentacle"), and its number
function tentLabel(st, part) {
  const s = tentSlots(st).find(x => x.part === part);
  if (!s) return part;
  const w = [s.main]
    .concat(s.secs)
    .filter(k => BYKEY[k])
    .map(k => BYKEY[k].n.replace(/ Tentacle$/, ""));
  return w.length ? w.join(" ") + " " + part : part;
}
// the Body Parts chip: "Aggressive · Knotty Tentacle" ("" when nothing is picked)
function tentChip(st, part) {
  const s = tentSlots(st).find(x => x.part === part);
  return s
    ? [s.main]
        .concat(s.secs)
        .filter(k => BYKEY[k])
        .map(k => BYKEY[k].n)
        .join(" · ")
    : "";
}
// a save from before per-Tentacle picks: extra Main Tentacle Characteristics go to Tentacle 2, 3 … (in order)
function tentMigrate(s) {
  const m = tentMulti(s);
  if (!m) return;
  const mains = s.chars.filter(o => tentE(o) && BYKEY[o.key].s === "Main");
  if (mains.length < 2) return;
  m.adv = m.adv || {};
  const T = (m.adv.tents = m.adv.tents || []);
  for (const o of mains.slice(1)) {
    let i = 0;
    while (i < vOf(m) && T[i] && T[i].main) i++;
    if (i >= vOf(m)) break;
    T[i] = Object.assign(T[i] || {}, { main: o.key });
    s.chars = s.chars.filter(x => x !== o);
  }
}
// ======================= GRANTED LEAD / FEATHER WEIGHT =======================
// Gravity Shift (its effect, flags lead / feather) and an equipped item with item.grants (Gravity Drive: Feather Weight, whenever equipped: user ruling
// 2026-11-12) grant the Characteristic as a virtual entry; an owned opposite one (Lead / Feather Weight are incompatible) is set
// aside while it lasts, not removed. Gravity Shift, cast later, wins over the Drive.
const WEIGHT_OPP = { "Lead Weight": "Feather Weight", "Feather Weight": "Lead Weight" };
function weightGrant(st) {
  const fx = (st.temps || []).find(t => t.flags && (t.flags.lead || t.flags.feather));
  if (fx) return { n: fx.flags.lead ? "Lead Weight" : "Feather Weight", via: fx.name };
  const gd = (st.items || []).find(
    o => typeof itemActive === "function" && itemActive(o) && itemRec(BYKEY[o.key]).grants === "Feather Weight"
  );
  return gd ? { n: "Feather Weight", via: itemName(gd) } : null;
}
// ======================= OWNERSHIP HELPERS =======================
// an effect switching off a group's other Secondary Characteristics (flags.secOff: the group; the effect's source stays usable)
const secOff = (st, e) => {
  if (sizeOff(st, e)) return true; // Super Giant / Super Mini under the opposite Spell (reg/body-s-w.js)
  const f = e && e.s === "Secondary" && (st.temps || []).find(t => t.flags && t.flags.secOff === e.g);
  return !!f && e.n !== f.src;
};
function ownedEntries(st) {
  const out = [];
  const wg = st.chars ? weightGrant(st) : null;
  for (const o of st.chars) {
    const e = BYKEY[o.key];
    if (wg && e && e.n === WEIGHT_OPP[wg.n]) continue; // set aside by the granted one
    if (secOff(st, e)) continue;
    if (e && tcCharOff(st, e)) continue; // Tool Conversion's Forms (reg/toolconv.js)
    out.push([o, e, "char"]);
  }
  if (wg && !st.chars.some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === wg.n)) {
    const e = E.find(x => x.n === wg.n && x.b === "Body");
    if (e) out.push([{ key: e.key, on: true, _via: wg.via }, e, "virt"]);
  }
  // an effect's grant: the Characteristics it gives while it lasts (Miniaturize / Embiggen cast as a Magnificent Spell: Super
  // Mini / Super Giant), like weightGrant
  for (const fx of st.chars ? st.temps || [] : [])
    for (const n of fx.grant || []) {
      if (st.chars.some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === n)) continue;
      const e = E.find(x => x.n === n && x.b === "Body") || E.find(x => x.n === n && x.b === "Soul"); // Soul: Amy (Holy, Demonic)
      if (e && !sizeOff(st, e)) out.push([{ key: e.key, on: true, _via: fx.name }, e, "virt"]);
    }
  for (const s of st.chars ? tentSlots(st).slice(1) : [])
    for (const k of [s.main].concat(s.secs))
      if (BYKEY[k]) out.push([{ key: k, on: true, _via: s.part, _tent: s.part }, BYKEY[k], "virt"]);
  for (const o of st.traits) out.push([o, BYKEY[o.key], "trait"]);
  for (const [k, s] of grantedTraits(st))
    if (!st.traits.some(o => o.key === k)) out.push([{ key: k, on: true, _via: boostLabel(s) }, BYKEY[k], "virt"]);
  if (typeof possessedTraits === "function")
    for (const [o, via] of possessedTraits(st))
      if (!st.traits.some(x => x.key === o.key)) out.push([Object.assign({}, o, { _via: via }), BYKEY[o.key], "virt"]);
  for (const o of st.bc) out.push([o, BYKEY[o.key], "bc"]);
  for (const o of st.items) {
    out.push([o, BYKEY[o.key], "item"]);
    const c = o.combo && o.combo.craft; // Combo Craft: "The effects from Both Items are inherited by the Combo Item"
    if (!c || !BYKEY[c.key]) continue;
    Object.assign(c, {
      eq: !!o.eq,
      slot: o.slot || "",
      dropped: !!o.dropped,
      stored: o.stored || "",
      holdWear: o.holdWear
    });
    out.push([c, BYKEY[c.key], "item"]);
  }
  for (const o of st.items) {
    if (o.dropped || !BYKEY[o.key]) continue;
    // an unequipped item still lends a Gift Soul (Tsukumogami: anywhere in the inventory)
    out.push(...modVirtuals(o, o.label || BYKEY[o.key].n, o.eq || isInteg(o) ? "" : "Gift", st)); // an Integrated Item: On or Off
  }
  for (const c of st.simpleCloth ? [] : st.clothes) {
    if (c.eq === false || clothSpent(c)) continue;
    out.push(...modVirtuals(c, c.name, "", st));
  }
  // a Trait integrated into a Power Armor piece at 0 CD is disabled (reg/tech.js)
  const off = typeof offKeys === "function" ? offKeys(st) : null; // Grounded: the flight / jump entries too (reg/tech.js)
  return out.filter(
    x => x[1] && !(off && off.size && (x[2] === "trait" || x[2] === "virt" || x[2] === "char") && off.has(x[0].key))
  );
}
function itemGrantedKeys(st) {
  const out = [];
  const scan = o =>
    !hackTrashed(st, o) && // Gremlin, Trash Bin (reg/physical.js)
    (o.mods || []).forEach(m => {
      if (!m || typeof m === "string") return;
      if (m.disabled || m.supp) return;
      const R = MODS[m.n];
      if (!R) return;
      if (R.grantKeys && !only) R.grantKeys(m, o).forEach(k => out.push(k));
      if (R.soulKey) {
        const k = R.soulKey(m, o, only, st);
        if (k) out.push(k);
      }
    });
  let only = "";
  (st.items || []).forEach(o => {
    if (o.dropped) return;
    only = o.eq || isInteg(o) ? "" : "Gift"; // unequipped: only a Gift Soul (an Integrated Item: everything, On or Off)
    if (!only || (o.mods || []).length) scan(o);
  });
  only = "";
  (st.simpleCloth ? [] : st.clothes || []).forEach(c => {
    if (c.eq !== false && !clothSpent(c)) scan(c);
  });
  return out;
}
function hasName(st, n) {
  const off = typeof offKeys === "function" && st.clothes ? offKeys(st) : null; // integrated into a Power Armor piece at 0 CD; Grounded
  const ok = k => !(off && off.has(k));
  if (WEIGHT_OPP[n] && st.chars) {
    const wg = weightGrant(st);
    if (wg) return wg.n === n; // granted, or set aside by the granted opposite
  }
  return (
    grantedTraits(st).some(([k]) => BYKEY[k].n === n && ok(k)) ||
    (typeof possessedTraits === "function" && possessedTraits(st).some(([o]) => BYKEY[o.key].n === n)) ||
    ((st.temps || []).some(fx => (fx.grant || []).includes(n)) && !sizeOff(st, { n })) ||
    st.chars.some(
      o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === n && !secOff(st, BYKEY[o.key]) && ok(o.key)
    ) ||
    st.traits.some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === n && ok(o.key)) ||
    itemGrantedKeys(st).some(k => BYKEY[k] && BYKEY[k].n === n && ok(k))
  );
}
// o.tierSet: a copy that carries its own first tier (materialized items: Armory Creation)
function tierOf(e, o, which) {
  if (which !== 2 && o && o.tierSet) return o.tierSet;
  const T = which === 2 ? e.t2 : e.t;
  if (!T || !T.length) return null;
  const i = clamp((which === 2 ? o.tier2 : o.tier) | 0, 0, T.length - 1);
  return T[i];
}
function entryConds(e, o, dwOn) {
  const base = dwOn && e.dw && e.dw.c ? e.dw.c : e.c || [];
  const t1 = tierOf(e, o, 1),
    t2 = tierOf(e, o, 2),
    tB = ST ? secondTier(ST, e, o) : null;
  return base.concat((t1 && t1[3]) || [], (t2 && t2[3]) || [], (tB && tB[3]) || []);
}
function entryFlags(e, o) {
  const f = Object.assign({}, e.fl || {});
  const t1 = tierOf(e, o, 1),
    t2 = tierOf(e, o, 2);
  if (t1 && t1[5]) Object.assign(f, t1[5]);
  if (t2 && t2[5]) Object.assign(f, t2[5]);
  const tB = ST ? secondTier(ST, e, o) : null;
  if (tB && tB[5]) Object.assign(f, tB[5]);
  return f;
}
function entryParts(e, o) {
  let p = (e.parts || []).slice();
  const t1 = tierOf(e, o, 1);
  if (t1 && t1[4]) p = p.concat(t1[4]);
  const tB = ST ? secondTier(ST, e, o) : null;
  if (tB && tB[4]) p = p.concat(tB[4]);
  return p;
}
function itemProps(e, o) {
  // weight, od, slot from meta or tier
  const t1 = tierOf(e, o, 1);
  let w = null,
    od = null,
    dn = null;
  if (t1 && t1[5]) {
    if (t1[5].w !== undefined) w = t1[5].w;
    if (t1[5].od !== undefined) od = t1[5].od;
    if (t1[5].dn !== undefined) dn = t1[5].dn;
  }
  // the type's own OD and Weight from its rulebook text (build.js: e.tn)
  const tn = t1 && e.tn && !(o && o.tierSet) && e.tn[e.t.indexOf(t1)];
  if (tn) {
    if (w === null && tn.w != null) w = tn.w;
    if (od === null && tn.od != null) od = tn.od;
  }
  // "Weight: Varies" items whose record picks the Weight (and the OD that goes with it) from the item row: item.byWeight(o) → [weight, od]
  if (o && itemRec(e).byWeight) {
    const bw = itemRec(e).byWeight(o);
    if (bw) {
      if (w === null) w = WEIGHTS[bw[0]] ?? 0;
      if (od === null && bw[1] != null) od = bw[1];
    }
  }
  const meta = e.meta || "";
  if (w === null && itemRec(e).w != null) w = itemRec(e).w;
  if (w === null) {
    const m = meta.match(/Weight: (\w+)/);
    w = m ? (WEIGHTS[m[1]] ?? 0) : 0;
  }
  if (o && itemRec(e).weightX) w *= itemRec(e).weightX(o, e); // Explosives: by Blast Radius
  if (o && o.shroom) [w, od] = [0, 1]; // a Mushroom Piece (Funny Funga): Feathery, OD 1/1
  if (o && o.dollW != null) w = o.dollW; // a Living Doll: half of their WC
  if (o && o.pod && o.podOD != null) od = o.podOD | 0; // Piece of Divine (Ascension): OD Based On Max SP
  if (od === null) {
    const m = meta.match(/OD:? (\d+)\/(\d+)/);
    od = m ? +m[2] : 0;
  }
  // Pacification Equipment is held until it is applied (a Grapple / Violate with it, or Tape): then it is on the target (peApplied)
  const isPE = e.g === "Pacification Equipment";
  let held = /\bHeld\b/.test(meta) || e.g === "Warfare" || isPE,
    ins = /Insertable/.test(meta) && !isPE;
  if (itemRec(e).mode) {
    const m = (o && o.mode) || "Held";
    held = m === "Held";
    ins = m === "Insertable";
  }
  let wear = !held && !ins;
  // Wearable Items: "All Wearable Items can be Held, but their effects cannot be used unless Equipped as a Wearable": a Wearable Held
  // (o.holdWear) is a Held Item, not worn (Right To Bear Legs and Mouthful add the Legs and the Mouth; user ruling 2026-12-11)
  if (o && o.holdWear && wear) {
    held = true;
    wear = false;
  }
  if (o && o.wSet && WEIGHTS[o.wSet] != null) w = WEIGHTS[o.wSet]; // a rolled Weight (Scavenger)
  if (o && o.odMax != null && o.wSet) od = o.odMax; // and its rolled OD
  if (o && o.combo && o.combo.craft && BYKEY[o.combo.craft.key])
    w += itemProps(BYKEY[o.combo.craft.key], o.combo.craft).w | 0; // Combo Craft: Base + Craft
  if (dn === null && o && o.combo && o.combo.craft && BYKEY[o.combo.craft.key])
    dn = itemProps(BYKEY[o.combo.craft.key], o.combo.craft).dn; // a Shield as its Craft Item
  w = modWeight(o, w, false);
  od = modOD(o, od);
  if (o && o.superI && od > 0) od *= 2; // Imbued with Superionic Ice
  if (o && o.shiftOD != null) od = o.shiftOD; // Item Shift: always the OD of its Original Form
  if (o && o.vanish) w = 0; // materialized: Feathery
  if (o && o.wPlus) w += o.wPlus; // what it carries inside (Extra Storage)
  if (o && o.gold) {
    // Berith: Quadruple Weight, Quarter ID (Rounded Down, at least 1)
    w *= 4;
    if (od > 0) od = Math.max(1, fl(od / 4));
  }
  return { w, od, dn, held, ins, wear };
}

// Hair can be Grappled / Bound when the character has Hair (any Hair Characteristic except Bald); Prehensile Hair can also act
const hasHair = st =>
  st.chars.some(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === "Hair" && BYKEY[o.key].n !== "Bald");
// Tangled: how many Hair Tendrils are Bound (st.tendrilB counts the Grapples on the Bound "Hair Tendrils" part)
const tendrilsBound = st => ((st.bound || {})["Hair Tendrils"] ? Math.max(1, st.tendrilB | 0) : 0);
const hairActs = st => ["Prehensile Ponytail", "Prehensile Twintail", "Tangled"].some(n => hasName(st, n));
// AP that only one body part can spend; lost(st, matching parts, hpOf) returns why it is unavailable ("" = usable)
const apPartLost = (st, P, hpOf, need) => {
  if (!P.length) return need ? "no such body part" : "";
  const b = P.find(p => st.bound[p.n]);
  if (b) return b.n + " Bound";
  const z = P.find(p => hpOf(p.n) <= 0);
  return z ? z.n + " at 0 HP" : "";
};
const AP_ONLY = {};
// Max Total HP: every Body Part's Max HP, or the one pool they share (a Duplicate, an Apparition)
const hpSum = c => (c.hpPool ? c.maxOf("Main Body") : c.parts.reduce((a, p) => a + (c.maxOf(p.n) | 0), 0));

// ======================= COMPUTE =======================
function compute(st) {
  // Make sure disabled Breast picks stay off before computing. GK
  syncNoBreastsChars(st);
  const C = {
    contrib: [],
    flags: {},
    notes: [],
    warnings: [],
    parts: [],
    dice: {},
    rolls: {},
    sen: {},
    stats: {},
    cyber: { parts: new Set(), total: 0 }
  };
  const isEnemy = st.id.type === "Enemy";
  const statusOn = n => st.status.some(s => s.name === n);
  const owned = ownedEntries(st);
  {
    const wg = weightGrant(st);
    if (wg) C.notes.push(wg.n + " from " + wg.via);
  }
  const hasDW = regRule(st, "dwUpgrades"),
    formUp = hasDW ? [] : formTraits(st); // Form Fitting: its housed Traits use the Upgraded Version (reg/styles.js)
  const traitsOff =
    (st.temps || []).some(t => t.flags && t.flags.traitsOff) ||
    statusOn("Airhead") ||
    (regRule(st, "henshin") &&
      !isTransformed(st) &&
      !henshinFree(st) &&
      (!st.forms || st.forms.disableTraits !== false)) ||
    (regRule(st, "downTraitsOff") && st.hp && st.hp["Main Body"] != null && st.hp["Main Body"] <= 0) ||
    (regRule(st, "mechSuit") && !mechFull(st)) ||
    artifactLost(st); // Artifact of Power lost (reg/mods-items.js); Transformative Mech Suit: Traits are disabled in Compact Mode   // Undead / Avatar: the Main Body at 0 HP disables their Traits
  // Slutty Upgrade: the Main Body Characteristic groups Vibrancy has changed (its rows' counts)
  const vibUp = new Set();
  if (regRule(st, "vibrancyUpOnly")) {
    const v = (st.bc || []).find(o => !o.dis && BYKEY[o.key] && BYKEY[o.key].n === "Vibrancy");
    const ve = v && BYKEY[v.key];
    if (ve && ve.k)
      ve.k.forEach((kk, i) => {
        if (((v.k || {})[i] | 0) > 0) {
          const g = kk[0].split(":")[0].trim();
          vibUp.add(g === "Arms" ? "Form" : /^Hips/.test(g) ? "Womb" : g);
        }
      });
  }
  // ---- flags first ----
  const F = C.flags;
  F.blank = {};
  F.mainX = {};
  const noop = () => {};
  for (const o of st.items)
    if (o.eq && !o.dropped && !o.holdWear && BYKEY[o.key])
      modEffects(o, o.label || BYKEY[o.key].n, false, noop, noop, F);
  for (const c of st.simpleCloth ? [] : st.clothes) if (c.eq !== false) modEffects(c, c.name, true, noop, noop, F);
  for (const [o, e, kind] of owned) {
    if (o.on === false) continue;
    if (kind === "item" && (!o.eq || o.holdWear)) continue; // a Held Wearable: no Wearable effects
    if (kind === "trait" && (traitsOff || knowOff(st, e))) continue;
    if (o.s && o.s.inert) continue; // a Curse resisted for this battle (Sensitivity at the Start of Battle) gives no flags
    let f = entryFlags(e, o);
    if ((hasDW || formUp.includes(e)) && e.dw && e.dw.fl) f = Object.assign({}, f, e.dw.fl);
    if (ADV[e.n] && ADV[e.n].flags) {
      f = Object.assign({}, f);
      ADV[e.n].flags(o, e, f);
    }
    for (const k in f) {
      if (k === "formFixed") continue;
      if (k === "blank") F.blank[f.blank] = e.n;
      else if (k === "ejacX") F.ejacX = (F.ejacX || 0) + f.ejacX; /* multipliers add: ×2 + ×2 = ×4 (user ruling) */
      else if (k === "replacesMain") (F.replaced = F.replaced || {})[f.replacesMain] = e.n;
      else if (k === "mainX") F.mainX[f.mainX.g] = { k: f.mainX.k, only: f.mainX.only, src: e.n };
      else F[k] = f[k];
    }
  }
  if (statusOn("Weakness")) F.weakness = 1;
  // ---- current situational state S (for auto conditions) ----
  const PP = st.cur.pp;
  // parts list
  const parts = [];
  // a part a Characteristic adds (extra limbs, heads, tails, tentacles, wings…) has its Default HP (an Extra Part: 1, below), but it
  // doesn't grow the HP pool: its Max HP comes out of the pool like any other part's (user ruling 2026-11-20; the Body page shows
  // the pool over-allocated until the player lowers other parts)
  const addPart = (n, hp, pen, sen, src) => {
    if (!parts.find(p => p.n === n)) parts.push({ n, def: hp, pen, sen, src });
  };
  // Handicapped: the Missing Arm(s) / Leg(s) are not on the body (handicapGone: the single one is the Left)
  const hGone = typeof handicapGone === "function" ? handicapGone(st, owned) : [];
  if (F.onlyHead) addPart("Head", 20, -40);
  else {
    if (!F.noHead) addPart("Head", 20, -40);
    addPart("Main Body", 100, 0);
    if (!F.noArms) {
      if (!hGone.includes("Left Arm")) addPart("Left Arm", 20, -5);
      if (!hGone.includes("Right Arm")) addPart("Right Arm", 20, -5);
    }
    if (!F.noLegs) {
      if (!hGone.includes("Left Leg")) addPart("Left Leg", 20, -10);
      if (!hGone.includes("Right Leg")) addPart("Right Leg", 20, -10);
    }
  }
  for (const [o, e] of owned) {
    if (o.on === false || !e) continue;
    for (const p of entryParts(e, o)) addPart(p[0], p[1], p[2], p[3], e.n);
    if (e.n === "Multi-Armed") {
      for (let i = 1; i <= vOf(o); i++) addPart("Extra Arm " + i, 20, -5, null, e.n);
    }
    if (e.n === "Multi-Legged") {
      for (let i = 1; i <= vOf(o); i++) addPart("Extra Leg " + i, 20, -10, null, e.n);
    }
    if (e.n === "Multi-Headed") {
      for (let i = 1; i <= vOf(o); i++) addPart("Extra Head " + i, 20, -40, null, e.n);
      mhExtraParts(st, o).forEach(p => addPart(p[0], p[1], p[2], null, e.n)); // the Horns or Tongues of the Extra Heads
    }
    if (e.n === "Multi-Tailed") {
      for (let i = 1; i <= vOf(o); i++) addPart("Tail " + (i + 1), 20, -20, "SEN_TAIL", e.n);
    }
    if (e.n === "Multi-Tentacled") {
      for (let i = 1; i <= vOf(o); i++) addPart("Tentacle " + (i + 1), 20, -20, "SEN_TENT", e.n);
    }
  }
  // Shadow Puppetry: "they possess the Same Number of Body Parts as them": the Shadow's parts are its Caster's
  {
    const sp = (typeof shadowParts === "function" && shadowParts(st)) || symParts(st); // or a Symbiont's body (reg/symbiont.js)
    if (sp) parts.splice(0, parts.length, ...sp.map(p => Object.assign({}, p)));
  }
  // the Extra Parts (Default HP, Doc of 2026-11-21: extra Heads, Arms and Legs, Horns, Tongue, Tails, Snake Body, Tentacles) start at
  // 1 HP; they 'must be distributed at least 1 HP from their Max Total' (user ruling 2026-11-21: start them at 1 HP)
  // The Snake Body keeps its own 40 HP Default: it replaces the Legs (user ruling 2026-11-24)
  parts.forEach(p => {
    if (p.src && /Arm|Leg|Head|Horn|Tongue|Tail|Tentacle/.test(p.n)) p.def = 1;
  });
  detachParts(st, parts); // Detachable: what is Detached isn't on them; a Detached Body Part is only itself
  C.parts = parts;
  // an Enemy Horde: every body part's HP × the number of members (Base Mechanics p.91)
  const hordeN = st.id.type === "Enemy" && st.enemy && st.enemy.horde ? Math.max(1, st.enemy.members | 0) : 1;
  // a Duplicate (Divide & Conquer): "do not have individual HP for each Body Part, but a Single HP Pool": every part shows the Main
  // Body's; dupSync (reg/body-a-e.js) gathers what each part took
  // An Apparition: "All Body Parts share the Same HP": one pool of what its Body Parts' Max HP add up to (appHP)
  const appHP = !st.cur.dupOf && F.apparition ? parts.reduce((a, p) => a + (st.hpMax[p.n] ?? p.def), 0) : 0;
  const blurHP = (st.cur.blur && st.cur.blur.hpMax) | 0; // another Main Stat with the Mechanics of HP: one pool (Blurred Horizon)
  const pool = (!!st.cur.dupOf && st.hpMax["Main Body"] != null) || appHP > 0 || blurHP > 0;
  C.hpPool = pool;
  // Tentacle Abomination, Internal Organ Type: "each Tentacle it possesses has only 1 HP"
  const ioTent = owned.some(([o, e]) => e && e.n === "Tentacle Abomination" && o.on !== false && (o.tier | 0) === 2);
  const rawMax = n => {
    const p = parts.find(x => x.n === n);
    if (!p) return 0;
    if (pool) n = "Main Body";
    if (blurHP) return blurHP;
    // Baleful Transformation: every part's Max HP set to 1 or doubled while its Special Effect lasts
    const bal = typeof fxFlag === "function" ? (fxFlag(st, "hpSet1") ? 1 : fxFlag(st, "hpX2") ? 2 : 0) : 0;
    if (bal === 1) return 1;
    if (ioTent && /^Tentacle( \d+)?$/.test(n)) return 1;
    const v = (appHP || (st.hpMax[n] ?? p.def)) * hordeN * (mechFull(st) ? 2 : 1) * (bal || 1),
      cut = Math.min(100, (st.cur.ldHP || 0) | 0); // Level Drain on an Enemy: this percentage of it lost, Rounded Down
    return cut ? Math.max(0, v - fl((v * cut) / 100)) : v;
  }; // Full Mech Mode: every part's Max HP doubled
  // Permanent HP caps, before any total is counted: Extra Extraordinary fixes every body part at 1 and overrides Ethereal
  // Beauty (Soul Characteristics, 2026-11-12 text; Immortal no longer overrides it); Ethereal Beauty sets the character's total
  // HP (user ruling 2026-11-08), shared out in proportion to each part's own Max HP, at least 1 each, the remainder on the Main Body
  const xxHP = !blurHP && !!F.extraX && !(typeof refinedHas === "function" && refinedHas(st, "Extra Extraordinary"));
  const ethCap = !xxHP && !blurHP && typeof etherealCap === "function" ? etherealCap(st) : 0;
  let capMax = null;
  if (xxHP) capMax = Object.fromEntries(parts.map(p => [p.n, 1]));
  else if (ethCap) {
    const sum = parts.reduce((a, p) => a + rawMax(p.n), 0) || 1;
    capMax = Object.fromEntries(parts.map(p => [p.n, Math.max(1, fl((rawMax(p.n) * ethCap) / sum))]));
    const left = ethCap - Object.values(capMax).reduce((a, v) => a + v, 0),
      core = capMax["Main Body"] != null ? "Main Body" : parts[0] && parts[0].n;
    if (core && left > 0) capMax[core] += left;
  }
  C.hpCap = capMax
    ? { total: Object.values(capMax).reduce((a, v) => a + v, 0), why: xxHP ? "Extra Extraordinary" : "Ethereal Beauty" }
    : null;
  const maxOf = n => {
    if (!parts.find(x => x.n === n)) return 0;
    return capMax ? capMax[n] : rawMax(n);
  };
  const hpOf = n => {
    const p = parts.find(x => x.n === n);
    if (!p) return 0;
    const mx = blurHP || (appHP || (st.hpMax[pool ? "Main Body" : n] ?? p.def)) * hordeN;
    const v = st.hp[n] ?? (pool ? (st.cur._dupHp ?? st.hp["Main Body"]) : null) ?? mx;
    if (ioTent && /^Tentacle( \d+)?$/.test(n)) return Math.min(v, 1);
    return capMax ? Math.min(v, capMax[n]) : v;
  };
  const arms = parts.filter(p => /Arm/.test(p.n)),
    legs = parts.filter(p => /Leg/.test(p.n));
  const armsBound = arms.filter(p => st.bound[p.n]).length,
    legsBound = legs.filter(p => st.bound[p.n]).length;
  const anyLimbBound = parts.some(p => LIMB_RE.test(p.n) && st.bound[p.n]);
  const anyPen = Object.values(st.pen).some(v => v > 0);
  const totalHPmax = pool ? maxOf("Main Body") : parts.reduce((a, p) => a + maxOf(p.n), 0),
    totalHP = pool ? Math.max(0, hpOf("Main Body")) : parts.reduce((a, p) => a + Math.max(0, hpOf(p.n)), 0);
  const mainMax = maxOf("Main Body") || maxOf("Head") || 1;
  const legDown = legs.some(p => hpOf(p.n) <= 0),
    limbDown = parts.some(p => LIMB_RE.test(p.n) && hpOf(p.n) <= 0 && (/Arm|Leg/.test(p.n) || maxOf(p.n) > 0)),
    hold =
      typeof holdsOf === "function" && typeof TABS !== "undefined" && TABS.includes(st)
        ? holdsOf(st)
        : { pen: [], bind: [] };
  const S = {
    pp: PP,
    transformed: isTransformed(st),
    anyBound: Object.values(st.bound).some(Boolean),
    anyLimbBound,
    armsBound,
    legsBound,
    legBound: legsBound > 0,
    legDown,
    limbDown,
    holding: hold.pen.length + hold.bind.length > 0,
    curses: (st.bc || [])
      .filter(o => !o.dis && (o.str | 0) > 0 && BYKEY[o.key] && BYKEY[o.key].b === "Curse")
      .map(o => BYKEY[o.key].n),
    airborne: typeof elevOf === "function" && elevOf(st) === "Airborne",
    grounded: typeof elevOf !== "function" || elevOf(st) === "Grounded",
    forlorn: typeof forlornOn === "function" && forlornOn(st), // Forlorn Active (Desperate Strength)
    allLimbsBound: arms.length + legs.length > 0 && armsBound === arms.length && legsBound === legs.length,
    anyPen,
    mainPct: (100 * hpOf(parts.find(p => p.n === "Main Body") ? "Main Body" : "Head")) / mainMax,
    fullHP: totalHP >= totalHPmax,
    turn: st.cur.turn
  };
  C.S = S;
  // ---- contribution helpers ----
  // curIt: the item copy whose data is being added (its contributions carry it, so one item's share of a stat can be read: gemCap)
  let curIt = null;
  // curTent: the Tentacle whose Characteristic is being added (with Multi-Tentacled): its "Tentacle" (TENT) modifiers become
  // that Tentacle's own (PART:Tentacle 2), so they apply only to rolls made with or aimed at it
  let curTent = null;
  // Scanned (the Visor's Scanner): "All Positive Roll Modifiers from Body Characteristics of a Scanned Opponent will be ignored"
  // Only in Rolls against the wearer (user ruling 2026-12-16): an Offensive Roll aimed at them, or a Reactionary Roll at theirs
  // (roll._scanFrom: incDefend)
  const scan = fxFlag(st, "scanned"),
    scanOff = !!scan && !!scan.by && (st.roll || {}).vs === scan.by,
    scanRx = !!scan && !!scan.by && (st.roll || {})._scanFrom === scan.by;
  let curBody = false;
  const combed = typeof fxFlag === "function" && !!fxFlag(st, "hairEvaFree"); // Comb: no Evasion Penalty from Hair
  const add = (key, v, src, extra) => {
    if (combed && key === "EVA@H" && v < 0) return;
    if (!v && v !== 0) return;
    const p = parseKey(key);
    if (
      (scanOff || scanRx) &&
      curBody &&
      (scanOff ? SCAN_OFF : SCAN_RX).includes(p.k) &&
      (!p.op || p.op === "+" ? +v > 0 : p.op === "*" && +v > 1)
    )
      return;
    const z = curTent && p.z === "TENT" ? "PART:" + curTent : p.z;
    C.contrib.push(Object.assign({ k: p.k, z, op: p.op, v: +v, src }, curIt ? { it: curIt } : {}, extra || {}));
  };
  const multiT = !!tentMulti(st);
  const fpend = []; // pending formulas
  const addMods = (mods, src, opts) => {
    for (const key in mods) {
      let v = mods[key];
      if (opts && opts.scale) v = opts.scale(key, v);
      add(key, v, src, opts && opts.extra);
    }
  };
  // ---- base stats & type ----
  const t = st.id.type;
  if (isEnemy) {
    const ec = ENEMY[st.enemy.cat] || ENEMY.Devil;
    add("HPbase", st.enemy.hp, "Enemy HP (GM set)");
    add("MMbase", ec.MM, st.enemy.cat + " default");
    add("MR", ec.MR, st.enemy.cat + " default");
    add("SP", ec.SP, st.enemy.cat + " default");
    add("AP", ec.AP, st.enemy.cat + " default");
  } else {
    add("HPbase", st.base.HP, "Base");
    add("MMbase", st.base.MM, "Base");
    add("MR", st.base.MR, "Base");
    add("SP", st.base.SP, "Base");
    add("AP", st.base.AP, "Base");
    // Semen Conversion: "Her Default Amount of Traits will be Zero"
    if (regRule(st, "semConvTP")) add("TP", 0, "Base (Semen Conversion: Default Traits Zero)");
    else add("TP", st.base.TP, "Base");
    add("CORR", TYPE_CORR[t] || 0, t + " starting Corruption");
    if (st.cur.corrAdj) add("CORR", st.cur.corrAdj, "Gained/lost in play");
  }
  add("EPD", st.base.EPD || 0, "Base");
  add("SD", st.base.SD || 0, "Base");
  // level ups
  if (!isEnemy) {
    // Semen Conversion: "she will be unable to earn Traits through Level Ups or Sacrifice Exchange"
    const semConv = regRule(st, "semConvTP");
    // Early Sacrifice Exchange: one exchange before the game begins (stored as level 1)
    const noSac = typeof noSacrifice === "function" && noSacrifice(st);
    if (regRule(st, "earlySacrifice") && !noSac) {
      const s = st.lvl.sac[1];
      if (s && s.stat) {
        const R = { HP: 40, MM: 100, MR: 10, SP: 4 };
        const sign = s.dir === "toStat" ? 1 : -1;
        add(s.stat, sign * R[s.stat], "Early Sacrifice Exchange (Lv 1)");
        if (!(semConv && sign < 0)) add("TP", -sign, "Early Sacrifice Exchange (Lv 1)");
      }
    }
    for (let L = 2; L <= st.lvl.level; L++) {
      const u = (isMG(st) && !isTransformed(st)) || artifactLost(st) ? null : st.lvl.ups[L]; // Artifact of Power lost: no Level Up bonuses
      if (st.cur.compOf) {
        // a Faithful Companion: Two of its own Permanent Upgrades every Level Up (lvl.ups, lvl.ups2; reg/soul-e-h.js FC_UP)
        for (const q of [u, (st.lvl.ups2 || {})[L]])
          if (FC_UP[q]) add(q, FC_UP[q], "Level " + L + " upgrade", { lvl: 1 });
      } else if (u) {
        const map = {
          HP: ["HP", 20],
          MM: ["MM", 50],
          MR: ["MR", 5],
          SP: ["SP", 2],
          HAIRMR: ["HAIRMR", 5],
          HAIRMM: ["HAIRMM", 50]
        };
        const [k, v] = map[u] || [];
        if (k) {
          let vv = v;
          if (F.mundane && (k === "HP" || k === "SP")) vv *= 2;
          if (k === "SP" && st.lvl.upsX && st.lvl.upsX[L] != null) vv *= st.lvl.upsX[L]; // Style Is Substance (Flavor of the Moment)
          if (F.extraX && (k === "MM" || k === "MR") && vv > 0) vv *= 2;
          if (F.mundane && !artifactOwned(st) && (k === "MM" || k === "MR")) vv = 0; // Mundane with an Artifact of Power: MM / MR Level Ups
          add(k, vv, "Level " + L + " upgrade", { lvl: 1 });
        }
      }
      const s = st.lvl.sac[L];
      if (s && s.stat && !noSac) {
        const R = { HP: 40, MM: 100, MR: 10, SP: 4 };
        const sign = s.dir === "toStat" ? 1 : -1;
        add(s.stat, sign * R[s.stat], "Sacrifice Exchange (Lv " + L + ")");
        if (!(semConv && sign < 0)) add("TP", -sign, "Sacrifice Exchange (Lv " + L + ")");
      }
    }
    // Idealized Form (lvl.ideal, kept when it reset them to Level 1): the stats earned from those Level Ups and the stats lost
    // (and TP gained) from those Sacrifice Exchanges persist; stats gained from Sacrifice Exchange don't
    if (st.lvl.ideal) {
      const I = st.lvl.ideal,
        map = {
          HP: ["HP", 20],
          MM: ["MM", 50],
          MR: ["MR", 5],
          SP: ["SP", 2],
          HAIRMR: ["HAIRMR", 5],
          HAIRMM: ["HAIRMM", 50]
        },
        SX = { HP: 40, MM: 100, MR: 10, SP: 4 };
      Object.keys(I.ups || {}).forEach(L => {
        const [k, v] = map[I.ups[L]] || [];
        if (k) add(k, v, "Kept from Level " + L + " (Idealized Form)", { lvl: 1 });
      });
      Object.keys(I.sac || {}).forEach(L => {
        const s = I.sac[L];
        if (s && s.stat && s.dir !== "toStat" && SX[s.stat]) {
          add(s.stat, -SX[s.stat], "Sacrifice Exchange Lv " + L + " kept (Idealized Form)");
          if (!semConv) add("TP", 1, "Sacrifice Exchange Lv " + L + " kept (Idealized Form)");
        }
      });
    }
    // trait schedule
    const rate = F.tpRate || 1;
    let interval = 2 / rate,
      next = 1 + interval,
      earned = 0,
      inBlock = 0;
    for (let L = 2; L <= st.lvl.level; L++) {
      if (L >= next) {
        earned++;
        inBlock++;
        if (inBlock >= 5) {
          interval *= 2;
          inBlock = 0;
        }
        next += interval;
      }
    }
    if (st.cur.compOf) earned = 0; // a Faithful Companion's Traits are among its Upgrades
    if (earned && !semConv) add("TP", earned, "Traits from levels");
    C.levelTraits = earned;
  }
  // ---- entries ----
  const CHARBOOK = b => b === "Body" || b === "Soul";
  for (const [o, e, kind] of owned) {
    curIt = kind === "item" ? o.id : null;
    curBody = !!e && e.b === "Body";
    curTent = o._tent || (multiT && kind === "char" && e && e.g === "Tentacle" ? "Tentacle" : null);
    if (o.on === false) continue;
    if (kind === "item" && (!o.eq || o.holdWear)) continue; // a Held Wearable: no Wearable effects
    if (kind === "trait" && (traitsOff || knowOff(st, e))) continue;
    if (kind === "trait" && (F.weakness || F.apparition) && e.b === "Physical") continue;
    if ((kind === "trait" || kind === "virt") && mustGroundOff(e) && elevOf(st) !== "Grounded") {
      C.notes.push(e.n + " disabled (Must Be Grounded)");
      continue;
    }
    if (kind === "trait" && e.b === "Magic" && regRule(st, "magicNull")) continue; // Magic Null: their own Magic Traits are disabled
    if ((kind === "char" || kind === "virt") && ((F.bodyOff && e.b === "Body") || (F.soulOff && e.b === "Soul"))) {
      C.notes.push(e.n + (F.apparition && e.b === "Body" ? " disabled (Apparition)" : " disabled (Profane)"));
      continue;
    }
    if (kind === "virt" && knowOff(st, e)) continue;
    if (kind === "virt" && traitsOff && (e.b === "Physical" || e.b === "Magic" || e.b === "BCTrait")) continue;
    if ((kind === "char" || kind === "virt") && e.b === "Soul" && e.g === "Idios Kosmos" && artifactLost(st)) {
      C.notes.push(e.n + " disabled (Artifact of Power lost)");
      continue;
    }
    if (kind === "bc") {
      if (o.dis) continue;
      if (e.b === "Blessing" && !bLive(st, o)) continue;
      if (
        e.b === "Blessing" &&
        PP >= 600 &&
        e.n !== "Ascension" &&
        !regRule(st, "keepBlessings") &&
        st.bc.some(x => BYKEY[x.key] && BYKEY[x.key].n === "Ascension")
      )
        continue;
    }
    const src =
      e.n + (kind === "item" && o.label ? " (" + o.label + ")" : "") + (kind === "virt" ? " (via " + o._via + ")" : "");
    // characteristic transforms
    let scale = null;
    if (CHARBOOK(e.b)) {
      if ((F.blank[e.g] || (F.replaced || {})[e.g]) && e.s === "Main") {
        if (!F.blank[e.g]) {
          C.notes.push(e.n + " ignored (replaced by " + F.replaced[e.g] + ")");
          continue;
        }
        C.notes.push(e.n + " ignored (" + F.blank[e.g] + ")");
        continue;
      }
      const mx = F.mainX[e.g];
      const vib = e.s === "Main" && vibUp.has(e.g);
      // Embiggen / Miniaturize: the listed Heights' Roll Bonuses and Penalties ×2 … ×6 by the Tier Cast
      const szE = typeof fxFlag === "function" && typeof SIZE_UP !== "undefined" ? fxFlag(st, "sizeX") : null,
        szX = szE && (SIZE_UP[Math.sign(szE.flags.heightShift | 0)] || []).includes(e.n) ? szE.flags.sizeX | 0 : 0;
      scale = (key, v) => {
        const p = parseKey(key);
        // Mundane with an Artifact of Power keeps the default MM / MR (its own ×0 doesn't apply)
        if (p.op === "*" && (p.k === "MM" || p.k === "MR") && (e.fl || {}).mundane && artifactOwned(st)) return 1;
        if (p.op !== "+") return v;
        let r = v;
        // Super Giant / Super Mini and an Embiggen / Miniaturize Tier: the larger multiplier (assumed ruling: they don't stack)
        let mk = mx && e.s === "Main" && (!mx.only || mx.only.includes(p.k)) ? mx.k : 1;
        if (szX && (ROLLS.includes(p.k) || !!ALIAS[p.k])) mk = Math.max(mk, szX);
        r *= mk;
        // Slutty Upgrade: a Main Body Characteristic changed by Vibrancy loses its Roll Penalties (not Sensitivity) and has its Roll
        // Bonuses and Mana doubled
        if (vib && !p.k.startsWith("SEN")) {
          const roll = ROLLS.includes(p.k) || !!ALIAS[p.k];
          if (r < 0 && roll) r = 0;
          else if (r > 0 && (roll || p.k === "MM" || p.k === "MR")) r *= 2;
        }
        if (F.mainPenaltyX && e.g === "Form" && e.s === "Main" && r < 0) r *= 2;
        const flippable = ROLLS.includes(p.k) || ALIAS[p.k] || p.k.startsWith("SEN") || p.k === "MM" || p.k === "MR";
        if (F.contrarian && flippable) r = -r;
        if (F.doubleDown && flippable) r *= 2;
        if (F.mundane && (p.k === "MM" || p.k === "MR")) {
          return 0;
        }
        if (F.extraX && e.b === "Body" && (p.k === "MM" || p.k === "MR") && r > 0) r *= 2; // MM / MR gained, not penalties
        if (F.mundane && e.b === "Body" && (p.k === "HP" || p.k === "SP")) r *= 2;
        return r;
      };
      if (F.mundane && e.b === "Body") {
        const mm = (e.m || {}).MM || 0,
          mr = (e.m || {}).MR || 0;
        const t1 = tierOf(e, o, 1);
        const tm = t1 ? t1[1] : {};
        const r = fl((mm + (tm.MM || 0)) / 25) + fl((mr + (tm.MR || 0)) / 5);
        if (r) add("RES", r, e.n + " (Mundane conversion)");
      }
    }
    {
      const bx = typeof boostScale === "function" ? boostScale(st, e) : null;
      if (bx) {
        const prev = scale;
        scale = (k, v) => bx(k, prev ? prev(k, v) : v);
      }
    }
    {
      const hx = CHARBOOK(e.b) ? mhScale(st, e, o) : null; // Multi-Headed: Hair and Lips per Head, Mana Porosity's Extra Bonus
      if (hx) {
        const prev = scale;
        scale = (k, v) => hx(k, prev ? prev(k, v) : v);
      }
    }
    // an item given away with a multiplier (o.charityX: Virtue Embodiment's Charity): its MM is multiplied
    if (kind === "item" && o.charityX) {
      const prev = scale;
      scale = (k, v) => {
        const r = prev ? prev(k, v) : v,
          p = parseKey(k);
        return p.k === "MM" && p.op === "+" ? r * o.charityX : r;
      };
    }
    const gated = e.gate && !entryConds(e, o, false).some((c, i) => i === 0 && (o.c || {})[c[0]]);
    let base = (hasDW || formUp.includes(e)) && e.dw && e.dw.m ? e.dw.m : e.m || {};
    // Armed & Dangerous: a Weapon they are Equipped with is never used, so no Extra Physical Damage from it
    const noWpn = kind === "item" && itemRec(e).weapon && adUnwilling(st);
    if (noWpn) {
      const prev = scale;
      scale = (k, v) => (k === "EPD" ? 0 : prev ? prev(k, v) : v);
    }
    const heldPE = kind === "item" && e.g === "Pacification Equipment"; // its effects are for whoever it is applied to
    if (!gated) {
      if (!heldPE) addMods(base, src, { scale });
      const t1 = tierOf(e, o, 1),
        t2 = tierOf(e, o, 2);
      if (t1 && !(typeof tierGate === "function" && tierGate(st, e, o))) {
        addMods(t1[1] || {}, src + " · " + t1[0], { scale });
        for (const k in t1[2] || {}) fpend.push([k, t1[2][k], src + " · " + t1[0], o, scale]);
      }
      if (t2) {
        addMods(t2[1] || {}, src + " · " + t2[0], { scale });
        for (const k in t2[2] || {}) fpend.push([k, t2[2][k], src + " · " + t2[0], o, scale]);
      }
      const tB = secondTier(st, e, o);
      if (tB) {
        addMods(tB[1] || {}, src + " · " + tB[0] + " (second effect)", { scale });
        for (const k in tB[2] || {}) fpend.push([k, tB[2][k], src + " · " + tB[0] + " (second effect)", o, scale]);
      }
      for (const [bs, , b] of boostsFor(st, e))
        if (b.m && boostOn(o, bs)) addMods(b.m, src + " · " + boostLabel(bs) + " boost", { scale });
    }
    const fsrc = (hasDW || formUp.includes(e)) && e.dw && e.dw.f ? e.dw.f : e.f || {};
    for (const k in fsrc) fpend.push([k, fsrc[k], src, o, scale]);
    if (ADV[e.n]) {
      const sc = (k, v) => (scale ? scale(k, v) : v);
      ADV[e.n].contrib(o, e, {
        st,
        C,
        parts,
        hpOf,
        add: (k, v, s) => add(k, sc(k, v), s),
        addPart: (k, part, v, s) => {
          const p = parseKey(k);
          C.contrib.push({ k: p.k, z: "PART:" + part, op: p.op, v: +sc(k, v), src: s });
        }
      });
    } else if (e.k) {
      let tot = 0;
      e.k.forEach((kk, i) => {
        const n = (o.k || {})[i] | 0;
        if (n > 0) {
          tot += n;
          addMods(
            e.n === "Vibrancy" && regRule(st, "vibrancyUpOnly")
              ? Object.fromEntries(Object.entries(kk[1]).filter(([a, b]) => b > 0 || /^SEN/.test(a)))
              : kk[1],
            src + " · " + kk[0] + (n > 1 ? " ×" + n : ""),
            { scale: (key, v) => (scale ? scale(key, v) : v) * n }
          );
        }
      });
      if (e.kAll && tot) addMods(e.kAll, src + " (" + tot + " total)", { scale: (key, v) => v * tot });
    }
    if (e.cp) add("CORR", e.cp, src + " (Corruption Points)");
    // conditionals
    entryConds(e, o, hasDW || formUp.includes(e)).forEach(c => {
      const [label, mods, def, cond, forms] = c;
      const user = (o.c || {})[label];
      const now = togNow(st, e, o, label, user, def); // a roll's own toggle (reg/toggles.js)
      const on =
        now !== undefined ? now : cond ? evalCond(cond, S) && user !== false : user === undefined ? !!def : !!user;
      if (!on) return;
      addMods(mods || {}, src + ": " + label, { scale, extra: { cond: 1 } });
      if (forms) for (const k in forms) fpend.push([k, forms[k], src + ": " + label, o, scale]);
    });
    if (kind === "item" && o.mods)
      modEffects(
        o,
        src,
        false,
        noWpn ? (k, ...a) => (k === "EPD" ? undefined : add(k, ...a)) : add,
        noWpn
          ? (m, ...a) => addMods(Object.fromEntries(Object.entries(m).filter(([k]) => k !== "EPD")), ...a)
          : addMods,
        {}
      );
  }
  curIt = null;
  curTent = null;
  // Pacification Equipment placed on this character: its data modifiers, once per application (Item registry plan, phase 2)
  for (const r of st.peApplied || []) {
    if (r.dis || (r.odMax && !(r.od > 0))) continue;
    const e = BYKEY[r.key];
    if (!e || !e.m) continue;
    const k = Math.max(1, r.stk | 0);
    addMods(
      k > 1 ? Object.fromEntries(Object.entries(e.m).map(([a, v]) => [a, v * k])) : e.m,
      e.n + " (placed" + (k > 1 ? ", ×" + k : "") + ")",
      {}
    );
  }
  // clothing
  let cdMaxTotal = 0,
    cdCurTotal = 0,
    cdPenTotal = 0;
  for (const c of st.simpleCloth ? [] : st.clothes) {
    if (c.eq === false) continue;
    const sty = styleOf(c),
      st2 = STYLES[sty];
    let mx = 0,
      cu = 0;
    for (const p in c.parts) {
      mx += effMax(c, p);
      cu += effCd(c, p);
    }
    cdMaxTotal += mx;
    cdCurTotal += cu;
    if (!(st2 && st2.nocd)) cdPenTotal += mx;
    if (st2) addMods(st2.m, c.name + " (" + sty + " style)");
    if (st2 && st2.fx) st2.fx(st, c, add);
    if (c.mods) modEffects(c, c.name, true, add, addMods, {});
  }
  C.cd = { max: cdMaxTotal, cur: cdCurTotal, pen: fl(cdPenTotal / 30) };
  if (C.cd.pen) {
    add("LEW", -C.cd.pen, "Clothing CD " + cdPenTotal + " ÷ 30");
    add("VIO", -C.cd.pen, "Clothing CD " + cdPenTotal + " ÷ 30");
  }
  // status effects
  for (const s of st.status) {
    const d = STATUS[s.name];
    if (d && d.m) addMods(d.m, "Status: " + s.name);
    {
      const pk = typeof statusPickMods === "function" ? statusPickMods(st, s) : null; // Frigid / Chilled: the halved roll(s)
      if (pk) addMods(pk, "Status: " + s.name + " (halved)");
    }
  }
  // pregnancy
  const pg = st.preg.wait ? 0 : st.preg.stage; // a Birth outside Battle: the After-Birth effects wait for her next Battle
  if (pg) {
    const P = PREG[pg];
    const lab = "Pregnancy " + (pg === "B" ? "(after birth)" : "stage " + pg);
    const motherFlip = regRule(st, "pregnancyFlip");
    if (P.tired)
      ["ATT", "GRA", "EVA", "ESC", "STR", "RES"].forEach(r =>
        add(
          r,
          (motherFlip && pg !== "B" ? 1 : -1) * P.tired * (pg === "B" ? st.preg.babies | 0 || 1 : 1),
          lab + ": Tiredness" + (pg === "B" && st.preg.babies > 1 ? " ×" + st.preg.babies + " babies" : "")
        )
      );
    if (P.horm && !motherFlip) add("SEN", P.horm, lab + ": Hormone Flood");
    if (P.mr) add("MR*", 0, lab, { mrPct: (motherFlip && pg !== "B" ? -1 : 1) * P.mr });
    if (P.flow) add("STR@P", -P.flow, lab + ": Increased Flow");
    if (P.breast) {
      add("PP_B*", P.breast, lab + ": Swelling Breasts");
      add("PP_N*", P.breast, lab + ": Swelling Breasts");
    }
  }
  // temps
  for (const t of st.temps) {
    const tm = typeof tempMods === "function" ? tempMods(st, t) : t.mods;
    if (tm) addMods(tm, "Temp: " + t.name, { extra: { temp: 1, next: !!t.next } });
  }
  // manual
  for (const k in st.manual) {
    const v = +st.manual[k];
    if (v) add(k, v, "Manual");
  }
  for (const [k, v, s] of encMods(st)) add(k, v, s);
  // horde
  if (isEnemy && st.enemy.horde) {
    const u = hordeUnit(st.enemy.members);
    C.horde = hordeDown(
      u,
      parts.reduce((a, p) => a + maxOf(p.n), 0),
      parts.reduce((a, p) => a + Math.max(0, hpOf(p.n)), 0)
    );
  }

  // ======== stat totals (two passes for formulas) ========
  const env0 = () => ({});
  // Carnal Mode: "All Roll Penalties for Lewd and Violate Rolls are Removed"
  const carnal = carnalNow(st);
  function totals(list) {
    const T = {};
    const get = (k, z) => {
      const id = k + (z ? "@" + z : "");
      return T[id] || (T[id] = { add: 0, mul: 0, div: 0, zero: false, list: [], mrPct: 0 });
    };
    for (const c of list) {
      const keys = ALIAS[c.k] ? ALIAS[c.k] : [c.k];
      for (const k of keys) {
        if (carnal && (k === "LEW" || k === "VIO") && (c.op === "/" || (c.op === "+" ? c.v < 0 : c.v === 0))) continue;
        const tt = get(k, c.z);
        tt.list.push(c);
        if (c.mrPct) {
          tt.mrPct += c.mrPct;
          continue;
        }
        if (c.op === "+") tt.add += c.v;
        else if (c.op === "*") {
          if (c.v === 0) tt.zero = true;
          else tt.mul += c.v;
        } else tt.div += c.v;
      }
      if (c.k === "PD") {
        /* expand later */
      }
    }
    return T;
  }
  function statsFrom(T) {
    const g = (k, z) => T[k + (z ? "@" + z : "")] || { add: 0, mul: 0, div: 0, zero: false, list: [], mrPct: 0 };
    const dmgF = t => {
      const m = t.mul || 1,
        d = t.div || 1;
      return m / d;
    };
    const sv = (k, base) => {
      const t = g(k);
      if (t.zero) return 0;
      let v = (base || 0) + t.add;
      v = v * dmgF(t);
      return fl(v);
    };
    const R = {};
    const hb = g("HPbase");
    R.HPbase = fl(hb.add * dmgF(hb));
    const mb = g("MMbase");
    R.MMbase = fl(mb.add * dmgF(mb));
    R.HP = sv("HP", R.HPbase);
    R.MM = (F.mundane && !artifactOwned(st)) || F.apparition ? 0 : sv("MM", R.MMbase);
    if (C.mmFixed) R.MM = C.mmFixed.v;
    let mr = sv("MR", 0);
    const mrp = g("MR").mrPct;
    if (mrp) mr -= fl((mr * mrp) / 100); // the share Lost is Rounded Down (integer maths: 20 × (1 − 0.8) is 3.99…)
    R.MR = g("MR").zero ? 0 : mr;
    R.SP = sv("SP", 0);
    R.TP = sv("TP", 0);
    R.TPM = sv("TPM", 0);
    R.TPP = sv("TPP", 0);
    let ap = sv("AP", 0);
    if (armsBound > 0 && !regRule(st, "multiArmed")) ap = fl(ap / 2);
    if (regRule(st, "multiArmed")) ap -= armsBound;
    R.AP = Math.max(0, ap);
    let bpdBase = st.cur && (st.cur.minionDice || st.cur.symOf) ? st.base.BPD | 0 : st.base.BPD || 2; // a Minion: only what its Creator spent
    // Professional Warrior: the Default of 2 becomes 10 (Dedicated Warrior: 20); with Stout Strength it is +10 (+20) instead
    if (F.bpdBase) bpdBase = regRule(st, "keepBaseBPD") ? bpdBase + F.bpdBase : F.bpdBase;
    if (F.bpdFromHP) bpdBase = fl(totalHPmax / 10) + (F.bpdBase ? F.bpdBase : 0);
    R.BPDbase = bpdBase;
    R.BPD = F.pdFixed ? 2 : F.weakness || F.apparition ? 0 : sv("BPD", bpdBase);
    R.EPD = F.pdFixed ? 0 : sv("EPD", 0);
    R.SD = g("SD").zero ? 0 : fl(g("SD").add); // ×/÷ on SD scale the whole spell (see spells()), not the flat bonus
    // Stance Change, Technical: its Base Physical Damage sacrifice doesn't lower WC
    const techBPD = (g("BPD").list || [])
      .filter(c => /^Stance Change · Technical/.test(c.src || ""))
      .reduce((a, c) => a + (+c.v || 0), 0);
    R.WC = F.apparition ? 0 : sv("WC", fl((R.BPD - techBPD) / 2));
    R.CORR = g("CORR").add;
    R.HAIRMM = sv("HAIRMM", 0);
    R.HAIRMR = sv("HAIRMR", 0);
    R.ACCMM = sv("ACCMM", 0);
    R.DNEG = g("DNEG").add;
    R.PDN = g("PDN").add;
    R.SDN = g("SDN").add;
    R.PDR = g("PDR").add;
    R.SDR = g("SDR").add;
    R.IMPR = g("IMPR").add;
    return R;
  }
  let T0 = totals(C.contrib);
  let S0 = statsFrom(T0);
  // weight
  const noW = new Set(
    typeof heldExtra === "function"
      ? heldExtra(st)
          .filter(x => x.noWeight)
          .map(x => x.slot)
      : []
  );
  let weight = 0,
    armorW = 0;
  for (const o of st.items) {
    if (o.dropped || o.stored || o.hordeGained || o.rpIn || (o.eq && noW.has(o.slot))) continue;
    if (o.eq && o.uh && regRule(st, "unseenCarry")) continue; // carried with Unseen Hand: its Weight doesn't affect them
    const e = BYKEY[o.key];
    if (!e) continue;
    weight +=
      (itemProps(e, o).w || 0) * (o.qty || 1) * (typeof greedX === "function" ? greedX(st, o) : 1) * sizeWeightX(st, o);
  }
  for (const c of st.simpleCloth ? [] : st.clothes) {
    if (c.eq === false) continue;
    {
      const w = modWeight(c, c.w || 0, true);
      if (c.layer === "Armor" && regRule(st, "armorLight") && !endowOn(st, "Habitual Defense"))
        armorW += w; // Endow: weight not lowered
      else weight += w;
    }
  }
  if (F.weightX && F.weightX !== 1) weight = fl(weight * F.weightX);
  // Baby Bump (the pregnancy Weight); Mother Of A Thousand Young Negates it
  if (st.preg.stage && PREG[st.preg.stage] && PREG[st.preg.stage].w && !regRule(st, "pregnancyFlip"))
    weight += PREG[st.preg.stage].w;
  weight = regReduce("extraWeight", st, weight);
  weight += (st.temps || []).reduce((a, e) => a + ((e.flags && e.flags.addWeight) | 0), 0);
  weight += fl(armorW / 4);
  // "Every 1 Point in Weight over their WC": whole points only, so the total carried (Ammo's 0.25 and the like) is rounded down
  weight = fl(weight);
  C.weight = weight;
  const exposedInfo = coverage(st);
  const soulCount = st.chars.filter(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].b === "Soul").length;
  const bstr = name => {
    const o = st.bc.find(x => BYKEY[x.key] && BYKEY[x.key].n === name);
    return o ? bEff(st, o) : 0;
  };
  const mkEnv = (SS, o) => ({
    V: vOf(o),
    BPD: SS.BPD,
    WAD: wadDmg(st), // Weapon Of Ass Destruction's Extra Damage
    HPMAX: totalHPmax,
    HPMAIN: maxOf("Main Body"),
    MMMAX: SS.MM,
    APMAX: SS.AP,
    WCMAX: SS.WC,
    WEIGHT: weight,
    PP: PP,
    PPT: pptier(PP),
    HAIRCUR: st.cur.hair | 0,
    TENDB: tendrilsBound(st) + claspOn(st), // a Clasp Disables One Tendril
    HEADFREE: headArmorOn(st) ? 0 : 1, // Head Armor: no AP from Secondary Hair Characteristics
    CDLOST: Math.max(0, cdMaxTotal - cdCurTotal),
    EXPOSED: exposedInfo.idolExposed,
    COVERED: exposedInfo.idolCovered,
    SOULS: soulCount,
    LEGS: legs.length,
    LEGSBOUND: legs.filter(p => st.bound[p.n] || hpOf(p.n) <= 0).length,
    BSTR: bstr,
    floor: Math.floor,
    ceil: Math.ceil,
    max: Math.max,
    min: Math.min,
    abs: Math.abs
  });
  for (const [k, expr, src, o, scale] of fpend) {
    curIt = o && o.id && (st.items || []).includes(o) ? o.id : null;
    let v = evalExpr(expr, mkEnv(S0, o));
    if (scale) v = scale(k, v);
    const p = parseKey(k);
    if (p.op !== "+" && v <= 1 && k.includes("*") && v === 1) continue;
    add(k, v, src + " [= " + expr + "]", { formula: 1 });
  }
  curIt = null;
  // encumbrance (needs WC)
  let T1 = totals(C.contrib);
  let S1 = statsFrom(T1);
  const over = Math.max(0, weight - S1.WC);
  if (over > 0) {
    ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR"].forEach(r =>
      add(r, -2 * over, "Encumbered (" + weight + "/" + S1.WC + " WC)")
    );
  }
  // zero HP consequences (Multi-Headed: its −10 per Head replaces the −20, the main Head included; user ruling 2026-11-24)
  // Phantom Pain: the targeted body part has the Same Penalties as at Zero HP
  const phantomP = new Set((st.temps || []).filter(x => x.flags && x.flags.phantom).map(x => x.flags.phantom));
  // Undead: with the exception of their Main Body, no Penalties for Any Body Part with 0 HP (Phantom Pain still applies); an
  // Appendage cut by Portal Slice (cur.lasting) has its 0 HP Penalty Applied
  const noZero = regRule(st, "noZeroPen") || !!fxFlag(st, "ghost"), // Undead, Ghost In The Machine
    sliced = (st.cur && st.cur.lasting) || {};
  // Acetaminophen (Pills & Injectables): Negate Zero HP Penalties for Arms, Legs, and Head
  const limbOK = typeof fxFlag === "function" && !!fxFlag(st, "limbZeroOK");
  const hp0 = n => (hpOf(n) <= 0 && (!noZero || !!sliced[n]) && !(limbOK && /Head|Arm|Leg/.test(n))) || phantomP.has(n);
  if (!regRule(st, "multiHeaded") && parts.find(p => p.n === "Head") && hp0("Head"))
    ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"].forEach(r => add(r, -20, "Head at 0 HP"));
  const legs0 = legs.filter(p => hp0(p.n)).length;
  if (legs0) {
    if (regRule(st, "multiLegged")) add("EVA", -10 * legs0, "Legs at 0 HP");
    else add("EVA/", 2, "Leg at 0 HP (Evasion halved)");
  }
  // Snake Body at 0 HP: Evasion is Halved (for the Snake Body and the Main Body)
  if (!legs0 && parts.find(p => p.n === "Snake Body") && hp0("Snake Body"))
    add("EVA/", 2, "Snake Body at 0 HP (Evasion halved)");
  // Multi-Armed / Multi-Headed penalties
  if (regRule(st, "multiArmed") && armsBound) add("EVA", -10 * armsBound, "Multi-Armed: bound arms");
  if (regRule(st, "multiHeaded")) {
    const h0 = parts.filter(p => /Head/.test(p.n) && hp0(p.n)).length;
    if (h0)
      ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"].forEach(r => add(r, -10 * h0, "Heads at 0 HP"));
  }
  // specialised AP (usable by one body part only): lost while that part is Bound or at 0 HP
  C.apSpec = [];
  let tentMains = 0;
  for (const [o, e, kind] of owned) {
    const sp = e && AP_ONLY[e.n];
    if (!sp || o.on === false || (kind === "trait" && (traitsOff || knowOff(st, e)))) continue;
    if (CHARBOOK(e.b) && (F.blank[e.g] || (F.replaced || {})[e.g]) && e.s === "Main") continue;
    const ap = ((e.m && e.m.AP) | 0) + (sp.extra ? sp.extra(o, st, hpOf) | 0 : 0); // extra: a tier's own AP on that part (Tail types)
    if (!ap) continue;
    if (sp.label === "Tentacle") {
      tentMains++;
      continue;
    } // counted once below, for every Tentacle
    const P = parts.filter(p => sp.re.test(p.n));
    const why = sp.lost(st, P, hpOf);
    C.apSpec.push({ src: e.n, label: sp.label, ap, lost: why });
    if (why) add("AP", -ap, e.n + ": " + sp.label + " AP lost (" + why + ")");
  }
  // Tentacle AP (Body Characteristics, Tentacle): +1 per Tentacle, usable by Tentacles only; Multi-Tentacled's extra
  // Tentacles each add one (one Main per Tentacle, not one AP per Main as well); Internal Organ Type adds Main Body Max HP ÷ 10
  // on top (user ruling 2026-11-08). A Tentacle at 0 HP or Bound takes its AP away; with Multi-Tentacled, all Tentacles at
  // 0 HP set their AP to 1
  let allTentDown = false,
    hydraAP = null;
  {
    const tP = parts.filter(p => /^Tentacle( \d+)?$/.test(p.n));
    const abom = owned.find(([o, e]) => e && e.n === "Tentacle Abomination" && o.on !== false);
    const io = abom && (abom[0].tier | 0) === 2 ? fl(maxOf("Main Body") / 10) : 0;
    const multi = owned.find(([o, e]) => e && e.n === "Multi-Tentacled" && o.on !== false);
    const mv = multi ? vOf(multi[0]) : 0;
    // (a Symbiont's Tentacle is all of it: its AP is its own)
    if ((tP.length || io) && !st.cur.symOf && !(abom && (abom[0].tier | 0) < 2)) {
      const have = tentMains + mv + io, // what the Mains, Multi-Tentacled and Internal Organ Type already added
        want = tP.length + io;
      if (want !== have)
        add("AP", want - have, "Tentacle AP: one per Tentacle" + (tentMains > 1 ? " (not one per Main)" : ""));
      const down = tP.filter(p => hpOf(p.n) <= 0 || st.bound[p.n]);
      C.apSpec.push({ src: "Tentacles", label: "Tentacle", ap: want - down.length, lost: "" });
      if (down.length) {
        const why = down.map(p => p.n + (st.bound[p.n] ? " Bound" : " at 0 HP")).join(", ");
        C.apSpec.push({ src: "Tentacles", label: "Tentacle", ap: down.length, lost: why });
        add("AP", -down.length, "Tentacle AP lost (" + why + ")");
      }
      allTentDown = !!multi && tP.length > 1 && tP.every(p => hpOf(p.n) <= 0);
      if (!allTentDown && want > down.length && terrMaw(st)) {
        C.apSpec.push({ src: "Tentacles", label: "Tentacle", ap: want - down.length, lost: "" });
        add("AP", want - down.length, "Tentacle Maw (Terrain): Tentacle AP doubled");
      }
    }
    // Hydra Type: the Number of Actions is the Number of Tentacles above Zero HP
    if (abom && (abom[0].tier | 0) === 1 && tP.length)
      hydraAP = tP.filter(p => hpOf(p.n) > 0).length * (terrMaw(st) ? 2 : 1);
  }
  if (hasDW)
    for (const [slot, w] of Object.entries(st.cur.dwAdj || {}))
      ["MM", "MR"].forEach(
        k =>
          w[k] && slot !== "form" && add(k, w[k], "Dedicated Warrior: " + k + " kept static through a Transformation")
      );
  const T = totals(C.contrib);
  const SS = statsFrom(T);
  if (allTentDown) {
    SS.AP = 1;
    C.notes.push("Multi-Tentacled: every Tentacle at 0 HP, AP set to 1");
  }
  if (hydraAP !== null) {
    SS.AP = hydraAP;
    C.notes.push("Hydra Type: " + hydraAP + " Actions (Tentacles above 0 HP)");
  }
  if (C.hpCap) SS.HP = C.hpCap.total;
  C.T = T;
  C.stats = SS;
  if (hasDW) dwLockStats(st, C);
  C.totalHPmax = totalHPmax;
  C.totalHP = totalHP;
  C.maxOf = maxOf;
  C.hpOf = hpOf;
  C.armsBound = armsBound;
  C.legsBound = legsBound;
  C.over = over;
  C.cov = exposedInfo;
  const g = (k, z) => T[k + (z ? "@" + z : "")] || { add: 0, mul: 0, div: 0, zero: false, list: [] };
  C.g = g;
  // rolls
  const flip = st.cur.persona && regRule(st, "persona") ? -1 : 1;
  for (const r of ROLLS) {
    const t = g(r);
    C.rolls[r] = { add: t.add * flip, factor: t.zero ? 0 : factorOf(t.mul, t.div), list: t.list };
  }
  for (const [k] of SENZ) {
    const t = g(k);
    C.sen[k] = { add: t.add, factor: factorOf(t.mul, t.div), list: t.list };
  }
  // zone-specific roll mods list
  C.zoneMods = Object.keys(T)
    .filter(id => id.includes("@") && T[id].list.length)
    .map(id => ({ id, add: T[id].add, mul: T[id].mul, div: T[id].div, list: T[id].list }));
  // damage
  const pd = g("PD");
  const pdF = (pd.mul || 1) / (pd.div || 1);
  C.pdFactor = pdF;
  C.pdList = pd.list;
  // spell tiers
  C.spell = [];
  const pole = st.chars.find(o => BYKEY[o.key] && BYKEY[o.key].n === "Polemokinesis" && o.on !== false);
  if (pole && !(st.cur && st.cur.entity)) C.spell = ADV.Polemokinesis.spells(pole, SS, g);
  else if ((st.cur && st.cur.entity) || endowOn(st, "Polemokinesis"))
    C.spell = ADV.Polemokinesis.spells(pkEndowRec(), SS, g); // Endow: every tier, no bonuses; an Entity: "Any Spell Tier can be Cast"
  C.spell = tcWTSpells(st, C.spell); // a War Trophy's Combat Spells it was made to cast (reg/toolconv.js)
  // PP multipliers
  C.pp = {};
  const ppAll = g("PP");
  for (const z of ["NE", "O", "B", "N", "A", "P", "CT", "CK", "TAIL", "EARS", "SNAKE", "TENT"]) {
    const zt = g("PP_" + z);
    const mul = ppAll.mul + zt.mul;
    C.pp[z] = { f: mul > 1 ? mul : 1, list: ppAll.list.concat(zt.list) };
  }
  // corruption
  C.corr = isEnemy ? 0 : Math.max(-200, Math.min(200, SS.CORR));
  C.stage = CORR_STAGE(C.corr); // held between −200 and 200 (Base Mechanics)
  // Sanctified: Truly Blessed / Profane: Truly Damned (an equipped item): that stage regardless of Corruption
  if (F.trulyBlessed) C.stage = "Blessed";
  else if (F.trulyDamned) C.stage = "Damned";
  if (st.conv && st.conv.stage) C.stage = st.conv.stage; // converted (Heroine Fallen): that Stage while it lasts
  STAGE_OF.set(st, C.stage);
  // dice
  C.dice = computeDice(st, C, F, S);
  // trait points used
  if (!isEnemy) {
    // Traits assimilated with Semen Conversion are earned by it, not paid with Trait Points
    const scv = regRule(st, "semConvTP");
    C.tpUsed = st.traits.filter(o => !o.free && !(scv && o.by === "Semen Conversion")).length;
  } else {
    const ec = ENEMY[st.enemy.cat] || ENEMY.Devil;
    let lim = ec.traits;
    if (regRule(st, "doubleTraits")) lim *= 2;
    if (regRule(st, "halfTraits")) lim = fl(lim / 2);
    C.traitLimit = lim;
    C.tpUsed = st.traits.filter(o => !o.free).length;
  }
  C.epNeed =
    (100 + 20 * (st.lvl.level - 1) + (st.lvl.surcharge | 0) + (typeof blessEP === "function" ? blessEP(st) : 0)) *
    (regRule(st, "doubleEPNeed") ? 2 : 1);
  C.ppMax = F.ppMax || 1000;
  return C;
}
// Downsizing (Base Mechanics, Enemy Horde Management): tiers dropped per 20 % HP lost, by the starting Unit Size
const HORDE_DROP = {
  Team: 0,
  Squad: 1,
  Section: 1,
  Platoon: 1,
  Company: 2,
  Battalion: 2,
  Brigade: 2,
  Division: 2,
  Corps: 3,
  "Field Army": 3,
  "Army Group": 3,
  "Army Region": 3
};
function hordeDown(u, max, cur) {
  const steps = max > 0 ? Math.min(4, fl((1 - cur / max) * 5 + 1e-9)) : 0,
    idx = Math.max(1, u.idx - steps * (HORDE_DROP[u.name] || 0));
  if (idx === u.idx) return u;
  const v = UNITS[idx - 1];
  return { name: v[0], idx, size: v[4], from: u.name };
}
function hordeUnit(n) {
  const u = UNITS.find(u => n >= u[1] && n <= u[2]) || UNITS[0];
  return { name: u[0], idx: u[3], size: u[4] };
}
function coverage(st) {
  if (st.simpleCloth) return simpleCoverage(st);
  // per clothing part: outermost intact layer
  const res = {};
  let idolExposed = 0,
    idolCovered = 0;
  for (const p of clothKeys(st)) {
    let top = null,
      covered = false,
      forceExposed = false;
    for (const L of ["Overwear", "Outerwear", "Underwear"]) {
      for (const c of st.simpleCloth ? [] : st.clothes) {
        if (c.eq === false) continue;
        const lay = c.layer === "Armor" ? "Overwear" : c.layer;
        if (lay !== L || !c.parts[p]) continue;
        if (clothDisp(c, p)) continue;
        if (p === "Head" && c.layer === "Armor" && c.open) continue; // an Open helmet doesn't Cover Oral
        const sty = STYLES[styleOf(c)] || {};
        const intact = effCd(c, p) > 0 || sty.covered;
        if (sty.exposed) {
          forceExposed = true;
          continue;
        }
        if (intact && !top) {
          top = { layer: c.layer, name: c.name, armor: c.layer === "Armor" };
          covered = true;
        }
      }
    }
    res[p] = { covered: covered && !forceExposed, top: forceExposed ? null : top };
  }
  const idolParts = [
    "Head",
    "Shoulders",
    "R Upper Arm",
    "R Lower Arm",
    "Chest",
    "Stomach",
    "Genitalia",
    "Ass",
    "Hips",
    "R Upper Leg",
    "R Lower Leg"
  ];
  idolParts.forEach(p => {
    if (res[p] && res[p].covered) idolCovered++;
    else idolExposed++;
  });
  return { parts: res, idolExposed, idolCovered };
}
const ZONE_PART = {
  B: "Chest",
  N: "Chest",
  P: "Genitalia",
  CT: "Genitalia",
  CK: "Genitalia",
  A: "Ass",
  O: "Head",
  NE: "Stomach",
  TAIL: "Hips"
};
// No Breasts removes Breast/Nipple zones and temporarily disables their Characteristics. GK
const breastZone = z => z === "B" || z === "N";
const breastCharacteristic = e => e && e.b === "Body" && (e.g === "Breast" || e.g === "Nipples");
// Save active Breast/Nipple Characteristics while No Breasts is on, then restore them later. GK
function syncNoBreastsChars(st) {
  if (!st || !Array.isArray(st.chars)) return;
  st.chars.forEach(o => {
    const breast = breastCharacteristic(BYKEY[o.key]);
    if (st.id && st.id.noBreasts && breast) {
      if (!Object.prototype.hasOwnProperty.call(o, "noBreastsRestore")) o.noBreastsRestore = o.on !== false;
      o.on = false;
    } else if (Object.prototype.hasOwnProperty.call(o, "noBreastsRestore")) {
      o.on = o.noBreastsRestore === true;
      delete o.noBreastsRestore;
    }
  });
}
const zoneAvailable = (st, z) => !(breastZone(z) && st && st.id && st.id.noBreasts);
// erogenous zones used for a roll ("Using body part"): picking one applies that zone's roll modifiers (Lips "Full": Lewd (Oral) +4)
const USE_ZONE = { Cock: "CK", Mouth: "O", Pussy: "P", Ass: "A", Breasts: "B" };
// the zone mods a roll made with this part takes: a Tentacle's are its "Tentacle …" mods (LEW@TENT and the like)
const useZone = part => USE_ZONE[part] || (/^Tentacle( \d+)?$/.test(part || "") ? "TENT" : "");
const ZONE_ROLLS = ["LEW", "VIO", "CUR"];
function zoneUseParts(st, C) {
  const g = st.id.genitals;
  return [["Mouth", "Mouth (Oral)"], ...(zoneAvailable(st, "B") ? [["Breasts", "Breasts"]] : [])]
    .concat(g === "Pussy" || g === "Both" ? [["Pussy", "Pussy"]] : [], [["Ass", "Ass"]])
    .map(([v, l]) => {
      const p = v !== "Mouth" && C.cov.parts[ZONE_PART[USE_ZONE[v]]];
      return [v, l + (p && p.covered ? " (covered)" : "")];
    });
}
function clothPenaltyFor(C, zone) {
  const part = ZONE_PART[zone];
  if (!part) return { v: 0, txt: "no clothing" };
  const c = C.cov.parts[part];
  if (!c || !c.covered || !c.top || (c.onlyZ && !c.onlyZ.includes(zone))) return { v: 0, txt: "Exposed" };
  if (c.top.armor) return { v: 0, txt: "Armor (" + c.top.name + "): immune to Lewd", armor: true };
  const lay = c.top.layer;
  return { v: LAYER_SEN[lay] || 0, txt: lay + " (" + c.top.name + ")" };
}

// Evasion while Bound (Base Mechanics, Bound Limb Consequences, humanoid chart): [row, arms bound (0 / 1 / 2 = both or more), legs bound
// (0 / 1 / 2 = both or all), % reduction]. "All Arms & Legs", "One Arm & Both Legs" fall in the both-legs row
const BOUND_EVA = [
  ["One Arm", 1, 0, 20],
  ["Both Arms", 2, 0, 40],
  ["One Leg", 0, 1, 60],
  ["One Arm & One Leg", 1, 1, 80],
  ["Both Arms & One Leg", 2, 1, 80],
  ["Both Legs", null, 2, 100]
];
// an entry's count (o.v); unset counts as its minimum, as its field shows
const vOf = o => +((o && (o.v ?? ((BYKEY[o.key] || {}).v || [])[1])) || 0);
function computeDice(st, C, F, S) {
  const t = st.id.type,
    D = {},
    why = {};
  const pp = st.cur.pp;
  const combat = ["ATT", "GRA", "EVA", "ESC", "STR"],
    lewd = ["LEW", "CUR", "VIO"];
  let cd,
    ld,
    rd = 100;
  if (t === "Enemy") {
    const ec = ENEMY[st.enemy.cat] || ENEMY.Devil;
    cd = ld = rd = ec.dice;
    why.base = st.enemy.cat + " dice";
    if (st.enemy.horde) {
      D.hordeOff = ec.horde;
    }
  } else if (t === "Villain" && !st.id.heroineDice) {
    cd = ld = rd = 100;
    why.base = "Villain: d100";
  } else if (t === "Distinguished" && !st.id.heroineDice) {
    cd = 100;
    ld = corrDice(C.corr);
    why.base = "Distinguished: combat d100, Lewd/Curse/Violate by Corruption";
  } else {
    cd = ppDice(pp);
    ld = corrDice(C.corr);
    why.base = "PP " + pp + " → combat d" + cd + "; Corruption " + C.corr + " → Lewd/Curse/Violate d" + ld;
  }
  const mode = F.dice;
  const thr = (v, arr) => (v >= arr[0] ? 100 : v >= arr[1] ? 75 : v >= arr[2] ? 50 : v >= arr[3] ? 25 : 10);
  const inv = d => ({ 100: 10, 75: 25, 50: 50, 25: 75, 10: 100 })[d] || d;
  if (mode) {
    let v = null,
      lab = "";
    if (mode === "MM" || mode === "invMM") {
      const gm = gemStoredMana(st);
      v = thr(st.cur.mm + gm, [800, 600, 400, 200]);
      lab = "Mana " + st.cur.mm + (gm ? " + " + gm + " gemstone" : "");
    }
    if (mode === "HP" || mode === "invHP") {
      v = thr(C.totalHP, [160, 120, 80, 40]);
      lab = "Total HP " + C.totalHP;
    }
    // Simplified GM Clothing Rules Option: Clothing Powered is exempted (no CD is tracked): the dice stay the default
    if ((mode === "CD" || mode === "invCD") && st.simpleCloth)
      why.mode = "Simplified Clothing Rules: no CD, so no Powered dice";
    else if (mode === "CD" || mode === "invCD") {
      v = thr(C.cd.cur, [160, 120, 80, 40]);
      lab = "CD " + C.cd.cur;
    }
    if (mode === "invPP") {
      v = inv(ppDice(pp));
      lab = "Inverted PP " + pp;
    }
    if (
      (mode === "HP" && rentKept(st, "Vitality Powered")) ||
      (mode === "CD" && v !== null && rentKept(st, "Clothing Powered"))
    ) {
      v = 10;
      lab = "Soul Rend";
    }
    if (v !== null) {
      if (mode.startsWith("inv") && mode !== "invPP") v = inv(v);
      cd = v;
      why.mode = lab + " → d" + v;
    }
    if (mode === "SP" && st.cur.sp > 0) {
      cd = ld = rd = Math.max(1, st.cur.sp);
      why.mode = "Popularity Contest: current SP d" + st.cur.sp;
    }
  }
  for (const r of combat) D[r] = cd;
  for (const r of lewd) D[r] = ld;
  D.RES = rd;
  if (F.artifact) {
    combat.forEach(r => (D[r] = 100));
    why.artifact = "Artifact of Power (" + F.artifact + "): ATT/GRA/EVA/ESC/STR d100";
  }
  if (artifactLost(st)) {
    OFFR.concat(["EVA", "ESC", "STR"]).forEach(r => (D[r] = 10));
    why.artifactLost = "Artifact of Power not equipped: Offensive, Evasion, Escape and Struggle d10";
  }
  if (F.attackD100) {
    D.ATT = 100;
    why.att = "No Need for Spells: Attack d100";
  }
  // conditionals that set dice
  const condOn = (n, label) => {
    const o = st.chars.concat(st.traits, st.bc).find(x => BYKEY[x.key] && BYKEY[x.key].n === n && x.on !== false);
    if (!o) return false;
    const e = BYKEY[o.key];
    if (e.b === "Blessing" && !bOn(st, n)) return false; // disabled, or its Strength at 0
    const c = entryConds(e, o, false).find(c => c[0].startsWith(label));
    if (!c) return false;
    return c[3] ? evalCond(c[3], C.S) && (o.c || {})[c[0]] !== false : !!(o.c || {})[c[0]];
  };
  if (condOn("Super Mode Transformation", "Super Mode active")) {
    combat.forEach(r => (D[r] = 100));
    why.super = "Super Mode: d100";
  }
  if (condOn("Carnal Mode Transformation", "Carnal Mode active")) {
    D.LEW = D.VIO = 100;
    why.carnal = "Carnal Mode: Lewd/Violate d100";
  }
  if (condOn("Magical Girl Transformation", "Civilian State")) {
    ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR"].forEach(r => (D[r] = 10));
    why.civ = "Civilian State: d10";
  }
  if (condOn("Imperious", "Active")) {
    ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"].forEach(r => (D[r] = 200));
    why.imp = "Imperious: d200";
    D.cap = 200;
  }
  if (st.cur && st.cur.entity) {
    ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES", "BAR"].forEach(r => (D[r] = 200));
    why.ent = "Otherworldly Entity: d200";
    D.cap = 200;
  }
  // Higher Dimensional Body (Ascension, 0–49 PP, in Battle): Opponents can't Disable their Evasion or Reduce its Dice Size
  const hdb = typeof hdbOn === "function" && hdbOn(st) && !!st.cur.inBattle;
  // statuses
  if (st.status.some(s => s.name === "Lightheaded")) {
    ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"]
      .filter(r => !(hdb && r === "EVA"))
      .forEach(r => (D[r] = diceTierDown(D[r], 1)));
    why.lh = "Lightheaded: −1 tier";
  }
  if (st.status.some(s => s.name === "Femininity/Masculinity berserk")) {
    ["ATT", "EVA", "GRA", "ESC", "STR"].forEach(r => (D[r] = 10));
    why.berserk = "Berserk: d10";
  }
  // Legless: Evasion on a d10 unless their Elevation is Subsurface, Floating or Airborne
  if (F.evaDice && elevOf(st) === "Grounded") {
    D.EVA = F.evaDice;
    why.leg = "Legless: Evasion d10";
  }
  if (condOn("Rooted", "Entrenched")) {
    D.EVA = 10;
    why.root = "Rooted: Evasion d10";
  }
  const evaHDB = D.EVA; // their own Evasion die, before what Opponents do to it
  // binding → evasion dice
  const iceB = re =>
    C.parts.filter(p => re.test(p.n) && st.bound[p.n] && (((st.boundBy || {})[p.n] || {}).ice || boundFree(st, p.n)))
      .length; // Glacialis Ice keeps Evasion; so do Restraints for boundFree
  const aB = C.armsBound - iceB(/Arm/),
    lB = C.legsBound - iceB(/Leg/),
    legsN = C.parts.filter(p => /Leg/.test(p.n)).length,
    armsN = C.parts.filter(p => /Arm/.test(p.n)).length;
  // the chart's reduction in percent (BOUND_EVA): the Evasion die × (100 − %) ÷ 100, rounded down; 100% is Disabled. Multi-Armed: arms don't count
  // (−10 Evasion each instead, in its data), legs follow the leg rows; Multi-Legged: any bound leg disables it
  let pct = 0,
    blab = "";
  if ((st.bound["Head"] && !boundFree(st, "Head")) || (st.bound["Snake Body"] && !boundFree(st, "Snake Body"))) {
    pct = 100;
    blab = st.bound["Head"] ? "Head bound" : "Snake Body bound";
  } else if (regRule(st, "multiLegged") && lB > 0) {
    pct = 100;
    blab = "Multi-Legged: a leg is bound";
  } else if (aB || lB) {
    const arms = regRule(st, "multiArmed") ? 0 : Math.min(2, aB),
      legs = lB <= 0 ? 0 : lB >= 2 || lB >= legsN ? 2 : 1;
    const row =
      BOUND_EVA.find(r => r[1] === arms && r[2] === legs) || BOUND_EVA.find(r => r[1] === null && r[2] === legs);
    if (row) {
      pct = row[3];
      blab = row[0] + " bound";
    }
  }
  for (const p of C.parts) {
    if (/Tail/.test(p.n) && st.bound[p.n] && !/Snake/.test(p.n)) {
      pct = 100;
      blab = "Tail bound";
    }
    if (/Tongue/.test(p.n) && st.bound[p.n]) {
      pct = 100;
      blab = "Tongue bound";
    }
    // Roots (Fresh Flora) and a Mushroom Cap (Funny Funga): Bound, Evasion Disabled; the Roots at 0 HP too
    if (/^(Roots|Mushroom Cap)$/.test(p.n) && (st.bound[p.n] || (p.n === "Roots" && C.hpOf(p.n) <= 0))) {
      pct = 100;
      blab = p.n + (st.bound[p.n] ? " bound" : " at 0 HP");
    }
    // Wondrous Wings: Evasion Disabled only if Bound by a Character
    if (/^Wings?$/.test(p.n) && st.bound[p.n] && ((st.boundBy || {})[p.n] || {}).by) {
      pct = 100;
      blab = "Wings bound by a character";
    }
  }
  // Stages of Penetration: once Penetration is at the First Stage, the Penetrated Character's Evasion is Disabled (the Character
  // Penetrating with a Cock: cockPenetrating below; with a Tentacle, only that Tentacle's: encounter.js defenseChain)
  if (Object.values(st.pen || {}).some(v => (v | 0) > 0)) {
    pct = 100;
    blab = "Penetrated";
  }
  if (st.bound.Hair && !regRule(st, "tangledHair")) {
    pct = 100;
    blab = "Hair bound";
  }
  if (pct && !regRule(st, "boundEvaFree")) {
    const was = D.EVA;
    D.EVAraw = was;
    D.EVA = fl((was * (100 - pct)) / 100);
    why.bound = blab + " −" + pct + "%" + (D.EVA ? " (d" + was + " → d" + D.EVA + ")" : " (Evasion disabled)");
  }
  // Horny: a bound Horn halves it (−50%, rounded down)
  if (D.EVA && C.parts.some(p => /Horn/.test(p.n) && st.bound[p.n]) && !regRule(st, "boundEvaFree")) {
    D.EVAraw = D.EVAraw || D.EVA;
    const was = D.EVA;
    D.EVA = fl((was * 50) / 100);
    why.horn = "Horn bound −50% (d" + was + " → d" + D.EVA + ")";
  }
  D.BAR = regReduce("barrierDice", st, 0);
  if (st.status.some(s => s.name === "Heartache") && D.BAR) {
    D.BAR = 0;
    why.heart = "Heartache: can't use Mana (no Barrier Rolls or Spells)";
  }
  // a Barrier Roll needs a limb that isn't bound (rule motionless: casting without limbs); Barrier Burst is paid in Mana, not rolled
  if (D.BAR && !regRule(st, "motionless")) {
    const L = C.parts.filter(p => /Arm|Leg|Tail|Tentacle|Tongue|Snake Body/.test(p.n));
    if (L.length && L.every(p => st.bound[p.n])) {
      D.BAR = 0;
      why.barBound = "Every limb is bound: no Barrier Rolls (Barrier Burst still works)";
    }
  }
  // "must have a minimum of 100 Mana to initiate the Roll, unless stated otherwise": the Barrier Dice in Mana (Energy Efficient
  // Barrier: 50); not when it is paid another way (Anima, a Pay With source) or Mana isn't spent automatically
  if (
    D.BAR &&
    mode !== "SP" &&
    !st.cur.anima &&
    auto("barrierMana") &&
    !(
      st.ui &&
      st.ui.payWith &&
      typeof PAY_SRC !== "undefined" &&
      PAY_SRC[st.ui.payWith] &&
      hasName(st, PAY_SRC[st.ui.payWith])
    ) &&
    typeof manaHave === "function" &&
    typeof mbMin === "function" &&
    manaHave(st) < mbMin(st)
  ) {
    why.barMana = "Mana Barrier needs " + mbMin(st) + " Mana to initiate the Roll (has " + manaHave(st) + ")";
    D.BAR = 0;
  }
  D.SHD = 100;
  // Popularity Contest (dice mode SP): the Shield and Mana Barrier Dice use the Current SP too
  if (mode === "SP" && st.cur.sp > 0) {
    D.SHD = Math.max(1, st.cur.sp);
    if (D.BAR) D.BAR = D.SHD;
  }
  // sensitivity dice
  let sd = senDiceFor(pp);
  why.sen = "PP " + pp + " → d" + sd;
  if (F.senD100) {
    sd = 100;
    why.sen = "Sensitivity curse: d100";
  }
  if (condOn("Seal", "Active")) {
    sd = Math.min(sd, 10);
    why.sen += " · Seal: max d10";
  }
  sd = regReduce("senDice", st, sd);
  D.SEN = sd;
  // statuses that disable rolls
  const dis = new Set();
  st.status.forEach(s => {
    const d = STATUS[s.name];
    if (d && d.dis) d.dis.forEach(r => dis.add(r));
    if (s.name === "Paralyzed") ["EVA", "ESC", "STR", "ATT", "GRA", "LEW", "CUR", "VIO"].forEach(r => dis.add(r));
  });
  st.temps.forEach(t => {
    if (t.dis && !(t.flags && t.flags.freeBpd && (C.stats.BPD | 0) >= t.flags.freeBpd)) t.dis.forEach(r => dis.add(r)); // freeBpd: strong enough (BPD) to act anyway (Immoveable)
    if (t.dice)
      for (const k in t.dice) {
        (ROLLSETS[k] || [k]).forEach(r => {
          D[r] = t.dice[k];
        });
        why["fx" + t.id] = t.name + ": d" + t.dice[k];
      }
  });
  if (hdb) {
    if (dis.delete("EVA")) why.hdbDis = "Higher Dimensional Body: Evasion can't be Disabled";
    if ((D.EVA | 0) < (evaHDB | 0)) {
      D.EVA = evaHDB;
      why.hdb = "Higher Dimensional Body: Evasion stays d" + evaHDB;
    }
  }
  // Special Note For Airborne Characters: one kept Airborne only by their grip on an Airborne character, and the one they hold:
  // both have their Evasion Disabled
  if (typeof elevGripLock === "function" && TABS.includes(st) && elevGripLock(st)) {
    dis.add("EVA");
    why.grip = "Airborne grip: Evasion disabled";
  }
  if (typeof cockPenetrating === "function" && TABS.includes(st) && !isHordeT(st) && cockPenetrating(st).length) {
    dis.add("EVA");
    why.pen = "Penetrating with a Cock: Evasion disabled";
  }
  if (F.rapeAllowed) {
    D.rapeOnly = new Set();
    OFFR.filter(r => !F.rapeAllowed.includes(r)).forEach(r => {
      if (!dis.has(r)) D.rapeOnly.add(r); // a Trait's roll of this kind can still be made
      dis.add(r);
    });
  }
  D.disabled = dis;
  D.why = why;
  // horde offensive dice
  if (D.hordeOff) for (const r of OFFR) D[r] = D.hordeOff;
  return D;
}

// ---- Simplified Clothing rules: a Covered / Destroyed / Removed table per layer & body part ----
const SIMPLE_STATES = ["", "Covered", "Destroyed", "Removed"];
function simpleTop(st, p) {
  const T = st.simple || {};
  for (const L of ["Overwear", "Outerwear", "Underwear"]) if ((T[L] || {})[p] === "Covered") return L;
  return null;
}
function simpleCoverage(st) {
  const res = {};
  let idolExposed = 0,
    idolCovered = 0;
  for (const p of CLOTH_PARTS) {
    const L = simpleTop(st, p);
    res[p] = { covered: !!L, top: L ? { layer: L, name: "simplified", armor: false } : null };
  }
  [
    "Head",
    "Shoulders",
    "R Upper Arm",
    "R Lower Arm",
    "Chest",
    "Stomach",
    "Genitalia",
    "Ass",
    "Hips",
    "R Upper Leg",
    "R Lower Leg"
  ].forEach(p => {
    if (res[p].covered) idolCovered++;
    else idolExposed++;
  });
  return { parts: res, idolExposed, idolCovered };
}
