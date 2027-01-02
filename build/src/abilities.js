// ======================= AUTOMATION SETTINGS =======================
// Global switches (saved with the browser data, not per character) for every place the sheet changes values on its own.
// Corruption in play: [switch, what happens, its change] (corrEvent, more.js)
const CORR_EV = [
  ["corrCurse", "Curses inflicted upon them or others", "+2"],
  ["corrPP", "PP forced by an Opponent", "+1 per 200 PP"],
  ["corrForced", "Forced to Orgasm or Ejaculate", "+1"],
  ["corrForcing", "Forcing an Opponent to Orgasm or Ejaculate", "+1"],
  ["corrDefeat", "Defeating an Opponent via Lewd or Violate", "+4"],
  ["corrBless", "Blessing a Character", "−4"],
  ["corrBlessed", "Being Blessed", "−2"],
  ["corrNoSex", "Winning a Battle without taking Sexual Damage", "−2"],
  ["corrNoPP", "Winning a Battle without reaching 1000 PP", "−1"],
  ["corrNoOrg", "No Orgasm or Ejaculation in a Battle", "−1"]
];
const AUTO_INFO = [
  [
    "Rolls",
    [
      [
        "spellMana",
        "Spells cost Mana",
        "Combat Spells, Magic Trait Spells and Charge deduct their Mana cost (or the chosen alternative payment)."
      ],
      [
        "actAP",
        "Actions spend AP",
        "Offensive rolls and Spells spend AP: 1, AOE Spells 2, Omni Spells 4, Whirlwind Dance 2."
      ],
      ["barrierMana", "Mana Barrier costs Mana", "A Barrier roll deducts the rolled amount."],
      [
        "rollLimit",
        "Offensive Roll Limit",
        "At most six Offensive Rolls a turn (Spells included); free rolls from Traits and rolls in place of a reaction don't count. Off: the counter still shows, but nothing is refused."
      ],
      [
        "ruleFree",
        "Allow rolls a rule would prevent",
        "On (default): when a rule stops a roll (out of range, not enough AP or Mana, a Disabled roll, a Held item, a taunt, being Defeated …), the panel says why and the button becomes Roll anyway. AP and Mana are still spent, down to 0, and the Combat Log notes the rule that was ignored. Off: the Roll button is off until the rule allows it."
      ],
      [
        "askLanded",
        "Ask whether a roll landed (single sheet)",
        "When an Offensive Roll or Spell has no target on another sheet, ask whether it hit, so on-hit Traits (Mana Drip, Life Drain, Tension Relief, Weapon Mastery, Double Cast, Stylish Finisher…) can apply."
      ],
      [
        "elemStatus",
        "Elemental Status Effects",
        "A top-20% Elemental-imbued roll that lands on the right body part inflicts the Elemental's Status Effect, unless a Resistance Roll against the roll prevents it."
      ],
      [
        "curseFollow",
        "Offer a Curse Roll after a top-20% hit",
        "After an Attack, Lewd or Violate Roll in the top 20% lands, offer the follow-up Curse Roll."
      ],
      [
        "dmgRules",
        "Automatic damage rules",
        "Armor Piercing Blow ×2, Overcharged ×1.5 and other damage changes from Traits."
      ]
    ]
  ],
  [
    "Sensitivity Rolls",
    [
      [
        "sensAuto",
        "Sensitivity Rolls roll themselves",
        "When a Lewd or Violate Roll lands, its Sensitivity Roll is made at once. Off (default): it waits as a reaction in React, with its Orgasm and ejaculation steps after it."
      ],
      [
        "orgasmAuto",
        "Orgasms handle themselves",
        "An Orgasm (56+) drops the Held items and, at 1000 PP with a Sensitivity Roll of 61+, reduces PP by 800 without asking (off by default)."
      ],
      ["sensPP", "PP gain", "Sensitivity results add PP."],
      ["sensMana", "Mana loss", "Sensitivity results, squirting and ejaculation remove Mana."],
      ["sensDmg", "Main Body damage", "Sensitivity results damage the Main Body."],
      ["sensTemp", "Temporary penalties", "Sensitivity results add their temporary roll penalties."],
      [
        "actionNeg",
        "Action Negation",
        "A result of 26+ on the 2nd or later Sensitivity Roll of a turn Disables Neutral Actions for 1 Turn; 51+ on the 4th or later Disables Offensive Actions."
      ]
    ]
  ],
  [
    "End Turn",
    [
      ["turnAP", "AP resets", "AP refills to the maximum."],
      ["turnMR", "Mana Recovery", "MR is added (or drained by Mana Burn)."],
      ["turnTimers", "Effect timers count down", "Status and temporary effect durations go down by 1 and expire."],
      ["turnOther", "Other counters", "Refractory period, pregnancy and Mana Aura upkeep advance."]
    ]
  ],
  [
    "Incoming rolls",
    [
      [
        "peOffer",
        "Offer to place equipment after a landed roll",
        "The old way: after a Grapple / Lewd / Violate lands, ask whether to place a held piece of Pacification Equipment. Off by default: pick the piece in the roll panel's Use instead."
      ],
      [
        "dnAuto",
        "Damage Negation applies itself",
        "On: Accept rolls and applies the armor, Damage Negation stat and Block-Shield dice by itself. Off (default): an incoming hit shows a Damage Negation button that rolls them once; Accept applies them only if it was pressed."
      ],
      [
        "recvMods",
        "Damage adjustments",
        "Damage Received, Damage Negation, Godly and cybernetic halving are applied when a hit is accepted."
      ],
      [
        "counterAuto",
        "Counter Dodge hits automatically",
        "Undodgeable Counter Dodge rolls are applied to the target without a prompt."
      ],
      [
        "autoReact",
        "Automatic reactions",
        "Reactions the rules make automatic take an incoming roll as it arrives (Wall)."
      ],
      ["openOnIncoming", "Open the Actions and Reactions", "The Actions and Reactions opens when a roll arrives."],
      [
        "intPen",
        "A Violate Interrupt penetrates",
        "An Interrupt that wins with a Violate Roll can penetrate: an unpenetrated hole goes to Stage 1; from Stage 1 on they Struggle against it, and a failed Struggle adds a stage (the Sensitivity Roll is made either way). Off: it only stops their action and brings their Additional Sensitivity Roll."
      ],
      [
        "armorSpread",
        "Armor section hit on the other body parts",
        "In a hit that strikes several body parts at once (Dense, Rune Trap …), the armor section each fully Armored body part other than the targeted one takes it on (Main Body: Chest or Stomach; a limb: Upper or Lower).",
        [
          ["lowCD", "The section with the lowest current CD"],
          ["lowDN", "The section with the lowest Damage Negation die"],
          ["first", "The first section (Chest, Upper Arm, Upper Leg)"]
        ]
      ]
    ]
  ],
  [
    "Abilities & items",
    [
      [
        "abilityCost",
        "Abilities spend their cost",
        "Using an ability in the Abilities panel deducts its AP / SP / PP / Mana / HP and tracks once-per-turn use."
      ],
      [
        "equipAP",
        "Equipping costs AP in battle",
        "Equipping or unequipping an item costs 1 AP and clothing 2 AP during a battle (Quick Draw and Swift Withdraw reduce items, Quick Change reduces clothing, Quick Retrieval makes picking up free)."
      ]
    ]
  ],
  [
    "Spells & effects",
    [
      [
        "sustainUpkeep",
        "Sustained Spell upkeep",
        "Each Sustained Spell's Mana cost is paid at the start of every turn; it is cancelled when the caster can't pay."
      ],
      [
        "corrTrack",
        "Corruption in play",
        "Player Characters' Corruption changes on its own: Curses +2 (theirs or inflicted), +1 per 200 PP forced by opponents, +1 for being forced to Orgasm or Ejaculate and for forcing one, +4 for defeating an opponent via Lewd / Violate; −4 for blessing a character, −2 for being blessed, and after a won battle −2 with no Sexual Damage, −1 under 1000 PP, −1 without Orgasm or Ejaculation. Off by default; Corruption (below) chooses which of these count."
      ],
      [
        "spRegain",
        "SP regained",
        "+2 SP for dealing damage, dodging, or a successful top-20 % Offensive or Resistance Roll (once per roll)."
      ],
      [
        "sustainBreak",
        "Sustained Spells break",
        "A caster's Sustained Spells end on an Orgasm, Forced Ejaculation, a new Status Effect or a body part at 0 HP."
      ],
      ["fxTicks", "Per-turn effects", "Slow Heal, Soothing Aura and Auto-Revive act at the start of every turn."]
    ]
  ],
  // the rulebook's Corruption Options: "Characters are free to choose Any or None"; they count while corrTrack is on
  [
    "Corruption",
    CORR_EV.map(([k, l, n]) => [k, l, n + " Corruption, while “Corruption in play” (Spells & effects) is on."])
  ],
  [
    "Trait automation",
    [
      [
        "regTurnStart",
        "Start-of-turn Trait effects",
        "What Traits, Characteristics, Blessings and Curses do at the start of a turn (Regeneration, Ataraxia, Radiance, Chained …). A single entry can be set to “by hand” on its row instead."
      ],
      [
        "regOnHit",
        "On-hit Trait effects",
        "What entries do when a roll lands, deals damage, is defended or misses (Life Drain, Mana Drip, Exotic Meat, Immortal …), including damage changes."
      ],
      [
        "regAuras",
        "Other characters' auras",
        "Effects other characters' entries put on this one (Reverse Flow, Intimidation, Mana Void, Protector …)."
      ],
      [
        "regPrompts",
        "Trait pop-up questions",
        "Questions entries raise on their own (Cleave, Cracked, Reroute …). Off: the question is written to the log instead."
      ]
    ]
  ],
  [
    "Sheet",
    [
      [
        "notifyAuto",
        "Notify automatic changes",
        "After an action, a card lists what the sheet did on its own: new Status Effects and effects, Bound or penetrated parts, items gained or placed, questions and forced rolls, automatic Sensitivity Rolls."
      ],
      [
        "lockSweep",
        "Clean up locked Characteristics",
        "After Genitals or a Main change, offer to remove Characteristics that no longer qualify."
      ],
      [
        "rmAsk",
        "Confirm before removing an entry",
        "Off (default): ✕ removes a Characteristic, Trait, Blessing, Curse, Item or piece of Clothing at once; Undo brings it back. On: the sheet asks first."
      ]
    ]
  ]
];
const AUTO = {};
AUTO_INFO.forEach(([, L]) => L.forEach(([k, , , opts]) => (AUTO[k] = opts ? opts[0][0] : true)));
AUTO.orgasmAuto = false;
AUTO.sensAuto = false;
AUTO.dnAuto = false;
AUTO.peOffer = false;
AUTO.corrTrack = false; // opt-in
AUTO.rmAsk = false; // opt-in: ✕ removes at once (removeOk); "Turn all on" leaves it too
const AUTO_OPT = ["rmAsk"];
AUTO.armorSpread = "lowCD"; // a choice, not a switch (armorSpreadPick)
// the defaults, before saved settings load (the new layout's Automation dialog marks what differs and can reset)
const AUTO_DEF = Object.assign({}, AUTO);
const auto = k => AUTO[k] !== false;
function openAutoSettings() {
  $("#modal").innerHTML =
    `<div class="box autoset" style="max-width:640px"><h3 style="margin-top:0">Automation settings</h3><p class="small muted">Turn off anything you'd rather track by hand. These apply to every character in this browser.</p>
  ${AUTO_INFO.map(([g, L]) => `<h4 style="margin:12px 0 4px">${esc(g)}</h4>${L.map(([k, l, d, opts]) => (opts ? `<div class="autorow"><span><b>${esc(l)}</b><br><span class="small muted">${esc(d)}</span><br><select data-a="autoPick" data-ev="change" data-k="${k}" style="width:auto;margin-top:4px">${opts.map(([v, t]) => `<option value="${v}" ${AUTO[k] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></span></div>` : `<label class="autorow"><input type="checkbox" data-a="autoSet" data-ev="change" data-k="${k}" ${auto(k) ? "checked" : ""}><span><b>${esc(l)}</b><br><span class="small muted">${esc(d)}</span></span></label>`)).join("")}`).join("")}
  <div class="flex" style="margin-top:14px"><button class="sm" data-a="autoAll" data-v="1">Turn all on</button><button class="sm" data-a="autoAll" data-v="0">Turn all off</button><button class="primary" data-a="closeModal" style="margin-left:auto">Done</button></div></div>`;
  $("#modal").hidden = false;
}

// ======================= MANA PAYMENT & SPELL COSTS =======================
// Cast By Style / Cast From Lewd / Cast From Body let a character pay Mana costs with SP, PP or HP (Spells then roll d100).
const PAY_SRC = {
  SP: "Cast By Style",
  PP: "Cast From Lewd",
  HP: "Cast From Body",
  EROS: "Erotic Casting",
  ID: "Cast By Material"
};
const payWith = () => {
  const p = ST.ui.payWith;
  return p && PAY_SRC[p] && hasName(ST, PAY_SRC[p]) ? p : "MM";
};
const altPay = () => payWith() !== "MM";
// an item's ID now: o.od once it has been damaged or repaired, else its full ID (Cast By Material)
const itemIdNow = o => (o.od != null ? o.od | 0 : BYKEY[o.key] ? itemProps(BYKEY[o.key], o).od | 0 : 0);
// Cast By Style with Dedicated Warrior (~Style~): the SP Cost is Halved (Rounded Down)
const spCostOf = c => spCut(ST, dwFor(ST, PAY_SRC.SP) ? fl(c / 2) : c); // Hot Blooded: Halved
function canPay(c) {
  const p = payWith();
  if (p === "EROS") return ST.cur.pp + c <= C.ppMax;
  if (p === "ID") return ST.items.filter(o => o.eq).reduce((a, o) => a + itemIdNow(o), 0) >= c;
  return p === "MM"
    ? manaHave(ST) >= c || loanCover(c)
    : p === "SP"
      ? ST.cur.sp >= spCostOf(c)
      : p === "PP"
        ? true
        : C.hpOf("Main Body") > c;
}
function payMana(c) {
  const p = payWith();
  if (p === "EROS") {
    ST.cur.pp = Math.min(C.ppMax, ST.cur.pp + c);
    const t = ST.roll.type.startsWith("SPELL:")
      ? ST.roll.type.slice(6)
      : curTraitSpell()
        ? tsTier(curTraitSpell())
        : "Minor";
    const R = ST.roll,
      keep = { sovr: R.sovr, sovrD: R.sovrD };
    R.sovr = true;
    R.sovrD = [10, 25, 50, 75, 100][Math.max(0, TIERS5.indexOf(t))];
    log("Erotic Casting", "+" + c + " PP instead of Mana · " + sensAs(ST, "NE", 0, "Erotic Casting"));
    Object.assign(R, keep);
    return;
  }
  if (p === "ID") {
    let left = c;
    ST.items
      .filter(o => o.eq && itemIdNow(o) > 0)
      .forEach(o => {
        const n = Math.min(left, itemIdNow(o));
        o.od = itemIdNow(o) - n;
        left -= n;
      });
    log("Cast By Material", c - left + " ID spent from equipped items");
    return;
  }
  if (p === "MM") manaSpend(ST, c);
  else if (p === "SP") ST.cur.sp = Math.max(0, ST.cur.sp - spCostOf(c));
  else if (p === "PP") ST.cur.pp = Math.min(C.ppMax, ST.cur.pp + c);
  else ST.hp["Main Body"] = Math.max(0, C.hpOf("Main Body") - c);
}
// Utility Mage halves Spells and Mana Barrier; Motionless Casting triples and Incantation halves the next Spell
function manaAdj(c, spell) {
  if (spell && (ST.cur.freeMana || fxFlag(ST, "freeMana"))) return 0; // an effect with freeMana: every Spell while it lasts (Empyreal Plane: Everlasting)
  if (regRule(ST, "halfMana")) c = fl(c / 2);
  {
    const mx = spell && fxFlag(ST, "manaCostX"); // Leave Luck To The Heavens 87–89: Mana Cost ×4 / ×2 / halved for 1 Turn
    if (mx) c = fl(c * mx.flags.manaCostX);
  }
  if (spell && ST.cur.motionless) c *= 3;
  if (spell && ST.cur.incant) c = typeof pitchIn === "function" && pitchIn(ST, 4, 8) ? 0 : fl(c / 2); // Musical Instrument Pitch 4 ~ 8: 0 Mana
  if (spell && ST.cur.fatigue) c *= 2;
  return c;
}
// AP for an action: Spells 1 / AOE 2 / Omni 4 (Boom Expert 1, Omni-Directional 3), Whirlwind Dance 2; Motionless Casting / Incantation 0; Showboasting −1
function apCostOf(spell, ts) {
  let w = rollMode() === "whirl" ? (dwFor(ST, "whirlwind") ? 1 : 2) : 1; // Whirlwind Dance: 2 AP (Dedicated Warrior: 1)
  if (spell || ts) {
    const tp = ts ? tsType(ts) : ST.roll.spType || "Single";
    if (tp === "AOE") w = regRule(ST, "boomExpert") ? 1 : 2;
    if (tp === "Omni") w = regRule(ST, "omniDirectional") ? (regBoost(ST, "omniCheap") ? 2 : 3) : 4;
  }
  // Selective Casting: an Omni Magic Trait Spell aimed at only Opponents or only Allies costs 1 AP more (after the Omni cost)
  if (
    ts &&
    !ts.key &&
    ST.roll.selCast &&
    regRule(ST, "selectiveCasting") &&
    tsType(ts) === "Omni" &&
    !regBoost(ST, "selectiveFree")
  )
    w++;
  if (fxFlag(ST, "apX")) w *= 2; // every AP cost doubled (Cracked), AOE / Omni included
  w *= permaX(ST); // Permafrost: doubled while Subsurface
  if ((spell || ts) && (ST.cur.motionless || ST.cur.incant)) w = 0;
  if (ST.cur.discount) {
    w = Math.max(0, w - ST.cur.discount);
  }
  if (fxFlag(ST, "apPlus")) w += 1; // Caffeine's side effect: All Actions Cost an Extra +1 AP
  return w;
}
function clearSpellFlags() {
  if (ST.cur.motionless) ST.cur.motionlessLast = ST.cur.turn;
  if (ST.cur.incant) ST.cur.incantCast = ST.cur.turn; // Incantation: this Turn's Spell is delayed (incantDelay)
  delete ST.cur.motionless;
  delete ST.cur.incant;
  delete ST.cur.fatigue;
  delete ST.cur.freeMana;
}

// ======================= ABILITIES PANEL =======================
// Every owned Active entry that isn't a roll option gets a Use button. Known abilities apply their effect; the others spend
// their AP cost, track once-per-turn / once-per-battle use and log a reminder.
const TIER_PURGE = { Minor: 40, Moderate: 80, Major: 120, Monumental: 160, Magnificent: 200 };
const nearAllies = () => TABS.filter(t => t !== ST && rangeBetween(ST, t) === "Near" && isAlly(t, ST));
const nearOpps = () => TABS.filter(t => t !== ST && rangeBetween(ST, t) === "Near" && !isAlly(t, ST));
const allies = () => TABS.filter(t => t !== ST && isAlly(t, ST));
const inBattle = () => !!ST.cur.inBattle;
const heldDown = () => Object.values(ST.bound || {}).some(Boolean) || Object.values(ST.pen || {}).some(v => v > 0);
const pickTab = (list, label) =>
  list.length
    ? sel(
        "",
        list.map(t => [TAB_ID(t), tabName(t)]),
        "",
        'class="abil-in" data-in="t" style="width:auto" title="' + esc(label) + '"'
      )
    : `<span class="tiny muted">no ${esc(label)}</span>`;
const numIn = (ph, def) =>
  `<input type="number" class="n s abil-in" data-in="n" placeholder="${ph}" value="${def ?? ""}">`;
const ABIL = {
  "Repair": {
    name: "Repair item (rest)",
    // only during a Short or Long Rest: a rest sets cur.repaired, the next battle clears it
    ok: () => (inBattle() || !ST.cur.repaired ? "Only during a Short or Long Rest" : ""),
    ui: () => {
      const L = repairable(),
        B = artBodyLost(),
        M = repairMore(ST).filter(x => !(B.length && x[0] === "b:" + TAB_ID(ST)));
      return L.length || B.length || M.length
        ? sel(
            "",
            (B.length ? [["body", "Artificial Body (" + B.map(x => x[0]).join(", ") + ")"]] : []).concat(
              L.map(([o, mx]) => [o.id, (o.label || BYKEY[o.key].n) + " " + (o.od ?? mx) + "/" + mx]),
              M.map(x => [x[0], x[1]])
            ),
            "",
            'class="abil-in" data-in="w" style="width:auto"'
          )
        : '<span class="tiny muted">nothing to repair</span>';
    },
    use: i => {
      const rep = (ST.cur.repaired = ST.cur.repaired || {});
      if (i.w === "body") {
        const B = artBodyLost();
        if (!B.length || rep.body) {
          note(rep.body ? "Already repaired this rest." : "Nothing to repair.");
          return false;
        }
        B.forEach(([p, n]) => (ST.hp[p] = C.hpOf(p) + n));
        rep.body = rep["b:" + TAB_ID(ST)] = 1;
        return "Artificial Body fully restored (Proper Cleaning): " + B.map(x => x[0] + " +" + x[1]).join(", ");
      }
      if (/^[bc]:/.test(i.w || "")) {
        if (rep[i.w]) {
          note("Already repaired this rest.");
          return false;
        }
        const x = repairMore(ST).find(y => y[0] === i.w);
        if (!x) return false;
        const pc = i.w[0] === "c" && ST.clothes.find(c => "c:" + c.id === i.w),
          over = pc && pc.eq !== false && wearFirst(ST, pc);
        if (over) {
          note(pc.name + " is worn under " + over + ": take that off first (Wearable Types).");
          return false;
        }
        const all = regRule(ST, "properCleaning") && !!rep._long && x[0] !== "b:" + TAB_ID(ST),
          two = !all && x[0][0] === "c" && regRule(ST, "blacksmithX") && dwFor(ST, "blacksmithX"), // Double HP / CD earned for Roll. Can exceed Max
          n = all ? x[2] : rnd(x[3]) * (two ? 2 : 1);
        x[4](n, two);
        rep[i.w] = 1;
        return (
          x[1].replace(/ \d+\/\d+ (CD|HP)$/, "") + (all ? " fully restored" : " d" + x[3] + " = " + n + " restored")
        );
      }
      const o = ST.items.find(x => x.id === i.w);
      if (!o) return false;
      if (wearWorn(o) && wearFirst(ST, o)) {
        note(itemName(o) + " is worn under " + wearFirst(ST, o) + ": take that off first (Wearable Types).");
        return false;
      }
      const mx = itemProps(BYKEY[o.key], o).od,
        cur = o.od ?? mx;
      if (rep[o.id]) {
        note("Already repaired this rest.");
        return false;
      }
      const full = regRule(ST, "properCleaning") && !!rep._long, // Proper Cleaning: Fully Restore whenever they have a Long Rest
        top = full && cleanTool(ST, BYKEY[o.key]) ? mx * 2 : mx; // up to Double with the corresponding Handyman's Friend Item
      // Blacksmith with Dedicated Warrior (~Item Mastery~): Double HP / CD earned for Roll. Can exceed Max
      const bs = !full && regRule(ST, "blacksmithX") && dwFor(ST, "blacksmithX");
      const r = full ? Math.max(0, top - cur) : rnd(mx) * (bs ? 2 : 1);
      o.od = bs ? cur + r : Math.min(top, cur + r);
      rep[o.id] = 1;
      return (o.label || BYKEY[o.key].n) + (full ? " fully restored" : " d" + mx + " = " + r) + " → " + o.od + "/" + mx;
    }
  }
};
// abilities that place an effect (effects engine)
const boundByMe = () =>
  TABS.filter(t => t !== ST && Object.values(t.boundBy || {}).some(b => b && b.by === TAB_ID(ST)));

// a High Tech skill issue (Item Proficiency) can't repair Tech Items
function repairable() {
  const noTech = o => ipState(ST, o).bad.has("High Tech");
  return ST.items
    .filter(o => BYKEY[o.key] && !regRec(o, "noRepair") && !(BYKEY[o.key].s === "High Tech" && noTech(o))) // a Prime can't be Repaired
    .filter(o => typeof repairCatOk !== "function" || repairCatOk(ST, BYKEY[o.key])) // each Trait's own categories
    .map(o => [o, itemProps(BYKEY[o.key], o).od])
    .filter(([o, mx]) => mx && (o.od ?? mx) < mx * (cleanDouble(ST) && cleanTool(ST, BYKEY[o.key]) ? 2 : 1));
}
// Proper Cleaning: "ID can be raised above their Max and up to Double its Amount if they have the corresponding Handyman's Friend Items"
const cleanDouble = st => regRule(st, "properCleaning") && !!(st.cur.repaired || {})._long;
const toolHeld = (st, n) =>
  (st.items || []).some(x => !x.dropped && !x.broken && x.od !== 0 && (BYKEY[x.key] || {}).n === n);
const cleanTool = (st, e) =>
  Object.entries(REPAIR_TOOL).some(([n, T]) => T.item && hasName(st, T.trait) && T.item(e) && toolHeld(st, n));
// entries listed in the panel: known abilities, plus Active entries that aren't rolls (special rolls are in the roll-type list), Spells or handled elsewhere
const ABIL_SKIP = new Set([
  "Parry",
  "Counter Dodge",
  DTF,
  "Swift Form",
  "Feint",
  "Shake It Off",
  "Cast By Style",
  "Cast From Lewd",
  "Cast From Body",
  // Active entries the sheet applies elsewhere, so a Use button would only log them (and Whirlwind Dance / Coward would spend their AP twice):
  // roll options and roll rules
  "Charge!",
  "Reversal",
  "Whirlwind Dance",
  "Vacuum Blast",
  "Concealed Surprise",
  "Deflect",
  "Escape Artist",
  "Squeezing Hug",
  "Beastly Desire",
  "Molester",
  "Blinding Draw",
  "Right Back At Ya",
  "Massage Therapist",
  "Professional Dom",
  "Trick Shot",
  "Aggressive Care",
  "Twice Blight",
  "Drag!",
  // buttons on incoming rolls
  "Protector",
  "Coward",
  "Block",
  "Hold Back The Moan",
  "Premonition Of Perversion",
  "Portal Slice",
  // ways to pay a Mana cost
  "Erotic Casting",
  "Cast By Material"
]);
function abilEntries() {
  const seen = new Set(),
    out = [];
  for (const [o, e, kind] of ownedEntries(ST)) {
    if (!e || o.on === false || seen.has(e.n) || ABIL_SKIP.has(e.n)) continue;
    if (kind === "item") continue;
    const m = e.meta || "";
    const known = !!ABIL[e.n];
    const generic =
      /\bActive\b/.test(m) &&
      !(REGS[e.n] || {}).noAbil && // it has no button of its own: a reaction, or a switch on its row
      !/\bSpell\b|Roll\b/.test(m) &&
      !SR[e.n] &&
      (e.b === "Physical" || e.b === "Magic" || e.b === "BCTrait" || e.b === "Body" || e.b === "Soul");
    if (known && ABIL[e.n].shown && !ABIL[e.n].shown()) continue;
    if (known || generic) {
      seen.add(e.n);
      out.push([e, known ? ABIL[e.n] : null, o]);
    }
  }
  // an ability someone without the entry can use now (open: getting on or off a Carrier, stepping through an open Portal)
  for (const n in ABIL)
    if (ABIL[n].open && !seen.has(n) && ABIL[n].open()) {
      const e = E.find(x => x.n === n && x.b !== "Item") || E.find(x => x.n === n); // an Item's: the Reins of a Bridle someone wears
      if (e) out.push([e, ABIL[n], null]);
    }
  return out;
}
function abilCost(e, A) {
  const c = Object.assign({}, (A && (typeof A.cost === "function" ? A.cost() : A.cost)) || {});
  const m = e.meta || "";
  if (!A || !A.cost) {
    const ap = m.match(/(?:Cost: |AP Cost: )(\d+) AP/i);
    if (ap) c.AP = +ap[1];
  }
  // Objectification Stage 3 (effect flag tcTraitAP): "Must Spend 1 AP to use a Trait"
  if (e && c.MM > 0) c.MM = dcManaCut(ST, e, c.MM); // Dramatic Call: Reduced Mana Cost
  if (e && fxFlag(ST, "tcTraitAP") && ["Physical", "Magic", "BCTrait"].includes(e.b)) c.AP = Math.max(c.AP | 0, 1);
  return c;
}
const abilOnce = (e, A) =>
  (A && A.once) ||
  (/Once Per Battle/i.test(e.meta || "") ? "battle" : /Once Per Turn/i.test(e.meta || "") ? "turn" : "");
function abilUsed(e, A) {
  const u = (ST.cur.abilUsed || {})[e.n],
    o = abilOnce(e, A);
  if (againOk(ST, "a:" + e.n)) return false; // Another One (reg/physical.js)
  // an ability Dedicated Warrior lets them use again (A.dwAgain(): true while a re-use is allowed)
  if (A && A.dwAgain && dwFor(ST, e.n) && A.dwAgain()) return false;
  // an ability Dedicated Warrior lets them use twice a turn (A.dwTwice): used up after the second
  if (A && A.dwTwice && o === "turn" && dwFor(ST, e.n))
    return u === ST.cur.turn && ((ST.cur.abilTwice || {})[e.n] | 0) >= 2;
  // Ipos: twice the uses a Turn (reg/item-seals.js)
  if (o === "turn" && u === ST.cur.turn && iposX(ST, e.n))
    return Math.max(1, abilNow(e)) >= 2 * (1 + ((A && A.more && A.more()) | 0)) + (dcAgain(ST, e) ? 1 : 0);
  // A.more(): that many extra uses a Turn (Multi-Headed's Extra Spell Casts), counted in cur.abilN
  // Dramatic Call · Once More: a second time in the Same Turn
  if (o && u === ST.cur.turn && dcAgain(ST, e)) return abilNow(e) >= 2 + ((A && A.more && A.more()) | 0);
  if (A && A.more && o === "turn" && u === ST.cur.turn) return abilNow(e) >= 1 + (A.more() | 0);
  return !!u && (o === "battle" || (o === "turn" && u === ST.cur.turn));
}
const abilNow = e => {
  const x = (ST.cur.abilN || {})[e.n];
  return x && x[0] === ST.cur.turn ? x[1] : 0;
};
// hover tip (the sheet's data-tip; title tooltips aren't used): the rule text, then what Use does on the sheet.
// An entry without its own ability whose effect is a situational toggle (Flex) points at that toggle.
function abilToggle(e, o) {
  return o ? (entryConds(e, o, dwFor(ST, e.n))[0] || [])[0] || "" : "";
}
function abilTip(e, A, c, tg) {
  const x = ((e.d ? e.d + "\n" : "") + (e.x || "")).replace(/\s+/g, " ").trim();
  const rule = x.length > 700 ? x.slice(0, 700) + "…" : x;
  const spend =
    auto("abilityCost") && Object.keys(c).length
      ? " Spends " +
        Object.entries(c)
          .map(([k, v]) => v + " " + k)
          .join(" + ") +
        "."
      : "";
  const use = A
    ? A.toggle
      ? "Use switches it on or off; the sheet applies the effect while it's on."
      : "Use applies the effect on the sheet."
    : tg
      ? `Use spends the cost. For the effect, turn on the ${e.n} toggle (“${tg}”) in Situational toggles.`
      : "Use only logs it: the sheet doesn't apply this effect, so apply it by hand.";
  return tip(
    `<h5>${esc((A && A.name) || e.n)}</h5>${rule ? `<div style="max-width:340px">${esc(rule)}</div>` : ""}<div class="tiny" style="max-width:340px;margin-top:6px">${esc(use + spend)}</div>${implOf(e) ? `<div class="tiny warnline" style="max-width:340px;margin-top:4px">⚠ ${esc(implText(e))}</div>` : ""}`
  );
}
function abilRow(e, A, o) {
  const c = abilCost(e, A),
    once = abilOnce(e, A),
    used = abilUsed(e, A),
    why = A && A.ok ? A.ok() : "";
  const on = A && A.toggle && A.toggle();
  const tg = A ? "" : abilToggle(e, o);
  const costTxt =
    Object.entries(c)
      .map(([k, v]) => v + " " + k)
      .join(" + ") ||
    (e.meta.match(/Cost: ([^|]+)/i) || [])[1] ||
    "";
  return `<div class="abil flex small" data-n="${esc(e.n)}"><b class="abil-n" data-tip="${abilTip(e, A, c, tg)}">${esc((A && A.name) || e.n)}</b>${implChip(e, 1)}${costTxt ? `<span class="chip">${esc(costTxt.trim())}</span>` : ""}${once ? `<span class="chip">once per ${once}</span>` : ""}${A && A.ui ? A.ui() : ""}<button class="sm ${on ? "primary" : "alt"}" data-a="useAbil" data-n="${esc(e.n)}" ${used || why ? "disabled" : ""} title="${esc(why || (used ? "Already used" : ""))}">${on ? "On" : used ? "Used" : "Use"}</button>${why ? `<span class="tiny muted">${esc(why)}</span>` : ""}${!A ? `<span class="tiny muted">${tg ? "effect: its toggle" : "apply by hand"}</span>` : ""}</div>`;
}
// Abilities and Situational toggles: two cards side by side (one column on narrow screens)
function abilitiesHTML() {
  const L = abilEntries(),
    T = activeToggleRows();
  if (!L.length && !T.length) return "";
  // one full-width card: abilities, then the situational toggles
  const ab = L.length
    ? `<h4>Abilities <span class="r tiny muted">${auto("abilityCost") ? "costs spent automatically" : "costs not spent (Automation)"}</span></h4>${L.map(([e, A, o]) => abilRow(e, A, o)).join("")}`
    : "";
  const tg = T.length
    ? `<h4${L.length ? ' style="margin-top:12px"' : ""}>Situational toggles <span class="r tiny muted">same as on the entry cards</span></h4>${T.join("")}`
    : "";
  return `<div class="card abilities abilwide" data-j="abil" style="margin-bottom:12px">${ab}${tg}</div>`;
}
function useAbility(n, inputs) {
  // Soteriology (reg/blessing.js); an Equipped R.A.P.E pays for its own Trait (reg/body-m-r.js)
  return rapePays(ST, n, () => soterWatch(ST, () => useAbilityNow(n, inputs)));
}
function useAbilityNow(n, inputs) {
  if (defeatGate(ST) && !ruleFree()) {
    note(defeatGate(ST) + ".");
    return;
  }
  const row = abilEntries().find(([e]) => e.n === n);
  if (!row) return;
  const [e, A] = row;
  if (abilUsed(e, A)) return;
  const why =
    (A && A.ok ? A.ok() : "") ||
    (A && A.noCast ? traitBlock(ST, e) : metaBlock(ST, e)) ||
    (ST.cur.inBattle ? neutralOff(ST) : "");
  if (why) {
    note(why);
    return;
  }
  const c = abilCost(e, A);
  if (c.SP) c.SP = spCut(ST, c.SP); // Hot Blooded
  if (babbleAP(ST, e.n)) c.AP = (c.AP | 0) + babbleAP(ST, e.n); // Animal Babble on a voice ability
  if (auto("abilityCost")) {
    if ((c.AP | 0) > ST.cur.ap) {
      note(e.n + " needs " + c.AP + " AP.");
      return;
    }
    if ((c.SP | 0) > ST.cur.sp) {
      note(e.n + " needs " + c.SP + " SP.");
      return;
    }
    if ((c.MM | 0) > manaHave(ST)) {
      note(e.n + " needs " + c.MM + " Mana.");
      return;
    }
  }
  // Singularity: a Chronokinesis / Spatiokinesis Spell used as an Ability: paid now, its effects on the Turn it is delayed to
  const sgA = !ST.cur.singRun && typeof singDelay === "function" ? singDelay(ST, e.n) : 0;
  // an Enthrallment or Telepathy Trait on an Opponent with a Mod that Blocks it (reg/cymods.js)
  const cgA = !sgA && inputs && inputs.t && cyGuardTrait(tabOf(inputs.t), e.n, ST);
  CY_JUST = null;
  const dny = denyNow(ST, "Neutral"); // Denied (reg/physical.js)
  const res = dny
    ? dny
    : cgA
      ? tabName(tabOf(inputs.t)) + ": " + cgA
      : sgA
        ? singHold(e.n, inputs, sgA)
        : A && A.use
          ? A.use(inputs || {})
          : "used (apply the effect from its rule text)";
  if (res === false) return;
  metaUsed(ST, e);
  {
    const o = inputs && inputs.t && tabOf(inputs.t),
      at = [actionTriggers(e.n), o && o !== ST ? fetishOn(o, [e.n]) : ""].filter(Boolean).join(" · ");
    if (at) log("Triggered", at);
  }
  if (auto("abilityCost")) {
    if (c.AP) ST.cur.ap -= neutralAP(ST, c.AP)[0];
    if (c.SP) ST.cur.sp -= c.SP;
    if (c.MM) manaSpend(ST, c.MM);
    if (c.PP) ST.cur.pp = Math.min(C.ppMax, ST.cur.pp + c.PP);
  }
  if (abilOnce(e, A)) {
    const U = (ST.cur.abilUsed = ST.cur.abilUsed || {});
    if ((A && A.more) || dcAgain(ST, e) || iposX(ST, e.n))
      (ST.cur.abilN = ST.cur.abilN || {})[e.n] = [
        ST.cur.turn,
        Math.max(abilNow(e), U[e.n] === ST.cur.turn ? 1 : 0) + 1 // an earlier use this Turn that wasn't counted
      ];
    if (A && A.dwTwice) {
      const N = (ST.cur.abilTwice = ST.cur.abilTwice || {});
      N[e.n] = U[e.n] === ST.cur.turn ? (N[e.n] | 0) + 1 : 1;
    }
    U[e.n] = ST.cur.turn;
    againSpend(ST, "a:" + e.n);
  }
  {
    const au = regText(regFire("abilityUsed", ST, e, res, inputs));
    if (au) log("Triggered", au.replace(/^ · /, ""));
  }
  log(
    (A && A.name) || e.n,
    res +
      implLog(e.n) +
      (auto("abilityCost") && Object.keys(c).length
        ? " · −" +
          Object.entries(c)
            .map(([k, v]) => v + " " + k)
            .join(", ")
        : "")
  );
  commit();
  showConfirm((A && A.name) || e.n, res);
}

// ======================= NEUTRAL SPELL EFFECTS =======================
// Effects applied to the chosen target (or the caster) when a Neutral-Action Magic Trait Spell is cast.
const NEG_TEMP = t => t.mods && Object.values(t.mods).some(v => +v < 0);
const SPELL_FX = {};
// spellMulti on the record: an AOE / Omni cast applies the spell slot to every target, not only the one picked
function spellFx(ts) {
  const f = SPELL_FX[ts.name];
  if (!f) return "";
  const R = REGS[ts.name];
  const fx1 = t => {
    const mi = magicImmune(t, ts.name, false);
    return mi ? tabName(t) + ": no effect (" + mi + ")" : terrForceBy(ts.name, t, () => f(t, tsTier(ts)));
  };
  if (R && R.spellMulti && tsType(ts) !== "Single" && !CBO_T) {
    const T = fxTargets(ts).filter(t => t !== ST);
    return T.length ? " · " + T.map(fx1).join(" · ") : " · no one to target";
  }
  const t = CBO_T || (ST.roll.vs && tabOf(ST.roll.vs)) || ST;
  return " · " + fx1(t);
}

const ABIL_ACT = {
  useAbil(el) {
    const row = el.closest(".abil");
    const inp = {};
    row.querySelectorAll(".abil-in").forEach(x => (inp[x.dataset.in] = x.value));
    useAbility(el.dataset.n, inp);
  },
  autoOpen() {
    openAutoSettings();
  },
  autoSet(el) {
    AUTO[el.dataset.k] = el.checked;
    persist();
    render();
  },
  autoPick(el) {
    AUTO[el.dataset.k] = el.value;
    persist();
    render();
  },
  autoAll(el) {
    const v = el.dataset.v === "1";
    for (const k in AUTO) if (typeof AUTO[k] === "boolean" && !(v && AUTO_OPT.includes(k))) AUTO[k] = v; // drop-downs keep their choice
    persist();
    render();
    openAutoSettings();
  },
  shakeOff(el) {
    const i = +el.dataset.i,
      s = ST.status[i];
    if (!s) return;
    const ap = dwFor(ST, "shakeOff") ? 1 : 2; // Dedicated Warrior (~Defense~): Cost 1 Action
    if (auto("abilityCost")) {
      if (ST.cur.ap < ap) {
        note("Shake It Off needs " + ap + " AP.");
        return;
      }
      ST.cur.ap -= ap;
    }
    ST.status.splice(i, 1);
    log("Shake It Off", s.name + " removed" + (auto("abilityCost") ? " · −" + ap + " AP" : ""));
    commit();
  }
};
