// ======================= ENTRY REGISTRY: CORE (registry plan, phases 1–5) =======================
// One record per Characteristic / Trait / Blessing / Curse holds everything its rule does beyond the data:
//   REG("Regeneration", { order: 30, turnStart(st, o, notes){ … } })
// The core calls fixed hook points (below); records never need a name check for themselves. Three ways a record joins in:
//   own     rec.<slot>(st, o, …)            for the character who has the entry (o = its record on that character)
//   aura    rec.aura.<slot>(owner, o, st, …) for every *other* character st, from each character who has the entry
//   always  rec.always.<slot>(st, …)        for every character, whether or not they have the entry (state the entry left
//                                           on them: its effects, flags on a roll, per-battle counters everyone keeps)
//
// Order: a record keeps the layer its code came from as `order` (bc 10, more 20, missed 30, large 40; the old layers ran
// inner → outer in that order). "After" slots run in ascending order, "before" slots (REG_BEFORE) in descending order,
// like a wrapper's code after / before the inner call. At the same order: always, then own, then aura. A slot can move
// with rec.orders = {"always.turnStart": 41, …} (orders can be fractions: 10.5 runs after 10). The Blessing & Curse
// records use 10.01, 10.02 … to keep the sequence bc.js had when several of them answer the same call.
// Bands: where one slot is called from several places in sequence (End Turn calls auraTurnStart, bcTurnStart,
// moreTurnStart, techTurnStart, boostTurnStart, rewindSnap), each place fires only its band of orders: "slot@a-b" fires
// orders a ≤ order < b ("slot@30-" has no upper end). "slot@in" is the Blessing & Curse band 10–20, "slot@out" is 20 and
// up. A slot without @ fires every order. Bands in use: turnStart 0–10 auraTurnStart, 10–20 bcTurnStart, 20–21
// moreTurnStart, 21–45 after it, 50–60 boostTurnStart, 60–70 rewindSnap; damaged / defended / missed 20–30 inside
// moreDamage / moreDefended, 30 and up after them.
// A Blessing other than Ascension does nothing while the character is Earth-bound (Ascension at 600+ PP, bc.js).
//
// Hook points (slot → where it fires → arguments after (st, o) → what to return):
//   Sheet          mods         encMods             —                        [[key, value, source], …]
//                  dice         compute             D (dice), C              change D in place
//                  caps         compute             C                        change C in place (maxOf / hpOf / stats / notes)
//                  tierGate     engine tier mods    —                        true = skip the entry's tier modifiers (own row)
//                  tempMods     engine temp effects mods, effect             the effect's mods to use
//                  itemWeightX  engine weight       factor, item             the factor
//                  noSacrifice  engine level-ups    —                        true = no Sacrifice Exchange
//   Every commit   sync         commit (before)     —                        —      (rec.commit() runs once per commit)
//   Own rolls      block        doCombatRoll        —                        [title, reason] or a reason: stop the roll
//                  preRoll      doCombatRoll        —                        —
//                  raw          fxRaw               raw, dice, type          [raw, note] or a new raw
//                  damageX      elemDmgX            imbues                   {x, txt} damage multiplier
//                  afterRoll    doCombatRoll        result, sent [[t, P]]    —
//                  spellCast    doCombatRoll (a Trait Spell cast as a Neutral Action, no roll)   Spell name   —
//                  rollAborted  doCombatRoll        —                        —      (the roll didn't happen)
//                  apCost       apCostOf            AP, Spell, trait Spell   AP
//                  manaCost     manaAdj             cost, spell?             cost
//                  send         sendIncoming        P, target, info          change P (the roll the owner sent)
//                  targeted     sendIncoming        P, attacker, info        change P (a roll sent at the owner)
//                               (order < 20: bcSend, per target before immunities: P, target / P, attacker)
//   Being targeted chain        defenseChain        list, p                  the defence chain
//                  targetPen    vsPenalty           value, roll              the body-part penalty
//                  diceVs       fxDiceVs (attacker) [dice, note], key, target, dice     [dice, note]
//                  diceAgainst  fxDiceVs (target)   [dice, note], key, attacker, dice   [dice, note]
//   Hits           landed       landedHooks (A)     target, p, dealt         text   (T is null on a single sheet)
//                  struck       landedHooks (T)     attacker, p, dealt       text
//                  damaged      moreDamage          r = {d, txt}, p, part, d r
//                  defended     moreDefended (def.) p, roll key, attacker    text
//                  missed       moreDefended (att.) p, roll key, defender    text
//                  resPre       resCheck            need, label              text: resisted without a roll (first wins; Lofty)
//                  resDone      resCheck            need, label, ok          —
//                  accepted     incAccept           p, accept(id)            —
//                  curseInflicted curseLanded (A)   p, result                —
//                  curseLimit   curseLanded (A)     limit, target            how many Curses they can keep on one character
//                  cursePlaced  curseLanded (A)     target, curse entry, Strength, location, by   text (a new Curse was placed)
//                  hurt         bcDamaged (target)  p, part, dealt, attacker text (after the damage)
//                  afterHit     moreAfterHit (target) p, attacker            text (after the defeat check)
//                  animaHit     moreDamage (target) dmg, part                text: the Anima cost is paid another way (first wins)
//                  trueOut      trueApply (attacker) True Damage, target, p  True Damage
//                  trueImmune   trueApply (target)  part, attacker, p        text: immune (first answer wins)
//                  trueParts    trueApply (attacker) target, part, p         [parts, label] instead of one part
//                  trueTaken    trueApply (target)  part, amount, attacker, p   —
//                  trueDealt    trueApply (attacker) target, p               text
//                  defeat       bcDefeatCheck       —                        text: kept standing at 0 HP (first answer wins)
//                  bound        bcBound (target)    p                        text (a Grapple landed)
//                  lewdHit      bcLewd (target)     p, attacker              text (a Lewd / Violate landed)
//   Effects        effectIn     addEffect           def                      def (or null to stop it)
//                  resizeKeep   sizeShift (target)  "all" | "armor"          true = Embiggen / Miniaturize leaves that alone
//                  statusAdded  statusHook          name                     —
//   Sensitivity    sensSkip     bcSensSkip          label, from              text: the roll doesn't happen (first answer wins)
//                  sensSkipPost bcSensPost (more.js) total, chart, label     text: nothing triggers on this Orgasm (first wins)
//                  orgasm       sensOrgasm          total                    text
//                  ejacRow      quickShotRow        Cock chart row           the row a Forced Direct ejaculation uses
//                  ejacGift     invigCum            forced, Mana lost        text (whoever they're penetrating)
//                  cumInto      cumHook             receiver, hole           text (before the receiver's semen calls)
//                  lactResist   lactForce           —                        true = forced Lactation resisted
//                  releaseBlock releaseBlocked (held)  hole, by              text: can't be released (first wins)
//                  releaseBlockBy releaseBlocked (penetrator)  held, hole    text: can't be released (first wins)
//                  sensPre      doSensRoll          extra, label             —
//                  sensPost     doSensRoll          result (roll.lastS), label   —
//                  sensMid      bcSensMid           total, zone, chart, label, orgasm   text (before PP / Mana / damage)
//                  sensPenalty  bcPenalty           mods, total              the penalties to apply (null: none)
//                  sensResult   bcSensPost          total, chart, label      text
//                  ejac         bcEjac              forced                   text
//                  ejacMana     bcEjacMana          Mana lost                Mana lost (their own Forced Ejaculation)
//                  corrGainX    corrGain            multiplier               positive Corruption they gain (Holy ×2)
//                  imbueAllow   imbueOptions        true / false             whether an Elemental can be imbued (Elemental Affinity)
//                  rxBlock      reaction buttons    truthy = hidden          a reaction (Block, Parry …) that can't be used (Gremory)
//                  elemSure     elemStatus          Elemental name           truthy: its Elemental Status Effect lands on them, no roll (Extreme Stretchiness)
//                  itemTargets  itemAimList         —                        more things on them that can be aimed at: [{id, label, pen, dropped}] (Gemstone Host)
//                  itemTargetHit itemAccept         p, attacker              text: it handled a roll aimed at one of those (first wins)
//                  equipDeny    equipping an item   the item copy            text: the character can't equip it (Handicapped)
//                  staysAirborne fallDown           what failed              truthy: they have another way to stay in the air (Wondrous Wings)
//                  milkStore    milkKeep            MJ, source id            text: it stored the Milk (Pressure Tank)
//                  milkGuard    milkContact         source, ingested         truthy: the Milk doesn't touch them (Unsullied Body)
//                  milk         milkContact         source, ingested         text: Milk from someone touched them (Info Seducer)
//                  burstPay     mbBurst / its UI    cost, dry                {txt} paid another way, or {err} (Talisman User: Barrier Talismans)
//                  abilityUsed  useAbility          entry, result            text: an ability was used (Silver Heart)
//                  inflicted    incAccept (attacker) target, status names, p text: their roll added these Status Effects (Bulldozed)
//                  spGain       addSP               n, why                   the SP gained (Style Is Substance)
//                  spDefaultOff spRegain            why                      truthy: the default ways of gaining SP don't apply (Sin Embodiment: Envy)
//                  armorDN      armorDie            die, clothing part, p    the armor Damage Negation die (Habitual Defense, Nitro Charge)
//   Items          heldSlots    heldExtra (held items) —                     [{slot, multi, max, dropOn, noWeight}]: slots of its own for held items (max: how many it holds)
//                  curseOn      curseAct (others)   the cursed, curse name   —: a Curse activated on someone else (Sin Embodiment: Envy)
//                  autoReact    autoReact           the incoming roll        {negate, txt, name}: a reaction that happens by itself as the roll arrives (Wall)
//                  upkeep       sustained upkeep    the sustained entry      text: it kept the Spell up instead of Mana (Talisman User)
//   item records:  itemHit(st, o, attacker, p) → {txt, done}: the item itself was aimed at (Hardening Glue, Pasties); done skips the OD damage
//                  destroyed(st, o) → text: its OD reached 0 (Pressure Tank loses its Milk)
//                  semenGuard   bcSemen (receiver)  hole, from               true = the semen slots get guarded = true
//                  pregBlock    impregWhy (receiver) giver                   text: why she can't be Impregnated now
//                  pregResisted impregRes (receiver) giver                   text: she resisted Impregnation from the giver
//                  semen        bcSemen (receiver)  hole, from, guarded      text
//                  cum          bcSemen (giver)     hole, receiver           text
//   Clothing       clothHitBefore hitCloth          piece, part, amount      true = SP doesn't protect it
//                  clothHit     hitCloth            piece, part, CD before   —
//                  clothHitBy   hitCloth (attacker) piece, part              —
//                  itemEPD      itemEPD             EPD, item                EPD
//                  peApplied    peAdd (applier)     equipment row, initiated by   —
//   Time           turnStart    moreTurnStart       notes                    —      (push to notes)
//                  turnEnd      endTurn (before the turn advances)  notes    —      (push to notes)
//                  battleStart  bcBattleStart       —                        text
//                  battleEnd    moreBattleEnd       —                        —
//                  rest         bcRest              "short" | "long"         text
//                  restBlock    bcRestBlocked       —                        text: the Rest gives no benefits (first answer wins)
//                  pp100        bcWatch (commit)             —               —      (once per 100 PP earned)
//                  ppChange     bcWatch (commit)   PP before, PP now, in battle?    —
//                  moved        posChanged          voluntary                —
//                  moveBlock    placeIn (bc.js)     group id                 text: a forced move doesn't happen (first answer wins)
//                  moveStop     moveTo (more.js)    target, range            text: no move away (first answer wins)
//                  companions   moveCompanions      group                    text(s): who comes along on a voluntary move
//                  trapImmune   trapCheck           trap                     true = the trap doesn't trigger on them
//                  corrWatch    virginWatch (commit) CM adjustment before    —
//   Groups         groupMods    auraMods            group dynamics, group members   [[key, value, source], …]
//                  actGate      actGate (before a roll)  key, spell, trait Spell, targets   text: the action is lost
//                                                                            ("fatigue": the Spell costs double Mana); first wins
//                  targets      rollTargets (more.js) the target list         the target list
//                  grantOut     grantX (giver)      factor, receiver         factor (bonuses / Mana / HP to an ally)
//                  grantIn      grantX (receiver)   factor, giver            factor
//   Casting        imbueMax     imbueMax            max Elementals           max Elementals per roll
//                  imbueCap     activeImbues        max                      max for the roll set up now
//                  imbueCombo   imbueComboOk        ok, list of Elementals   true when this record allows them in one roll
//                  imbueRollOk  imbueOptions        ok, Elemental, roll key  true: the Elemental may go on this roll when combined
//                  imbueAnyStage imbueOptions       ok, Elemental            true: the Elemental is usable at any Corruption Stage
//                  physStatus   physOptions (roller)  list, roll key ("SPELL" for Spells)  list + {n, g (guaranteed), src}: Physical Status Effects this roll can inflict
//                  imbueCost    imbueCostOf         AP, Elemental            AP
//                  castCost     castExtras          Mana, Spell type         Mana
//                  castBlock    talismanBlock       tier                     text: can't cast (first wins)
//                  castPaid     talismanUse         tier                     —
//                  coverMana    loanCover           Mana needed              true = covered
//                  voiced       whisperAt           targets                  text (a voice action used on them)
//                  chargeCushion chargeApply (caster)  attracted character   true = they keep Evasion
//                  chargeAttract chargeApply (caster)  a, b, range           text
//                  shadowFree   Shadow Puppetry     —                        text: the Shadow moves on its own
//   Items etc.     feedMilk     mjFeed (feeder)     drinker, MJ              text
//                  copyKeep     copyTrait           kept copies, source      copies kept
//                  carryAP      carryAP             AP carried               AP carried into the next turn
//                  techPart     techTurnStart       —                        the body part a virus hits
//                  trackerUI    trackersHTML        —                        HTML (buttons on the Trackers card)
//                  rxButtons    rxButtons           p                        HTML (buttons beside Accept)
//   UI             rollUI       moreRollUI          roll type, trait Spell, roll   HTML
//                  vAuto        entry rows / sync   st, o                    the entry's count (o.v) when an option sets it (field locked); vAutoWhy: its note
//                  magicPierce  magicImmune: this Spell still reaches characters immune to Magic (Magic Null, Anti-Magic): true, or "attack" (only its Attacks)
//                  notPhys      its Attack is no Physical Offensive Roll, though it rolls as one (hitIsPhys: Life Drain, a coated Item): true
//                  spellForm    doCombatRoll (a Combat Spell cast in this form: roll.spForm = the record's name)   {dice, noMods, noImbue, dmgX(), info()}
//                  entryUI      entryControls (own Characteristic / Trait row)  list, row index   HTML under the row's tier selects
//                  integrates   reg/integ.js (Integrated Items)  {parts(st, c) → the parts that house them, max(st, c) → how many}
//                  tipNote      entrySummary (a string, not a function)                       a ruling added to every tooltip / summary
//                  rowUI        bcRowHTML (own row) row index                HTML under the row's buttons
//                  manualUI     bcRowHTML (own row) row index                HTML before a Blessing's trigger button
//                  rowStatus    bcRowHTML (own row) row index                status text
//                  bcRowUI      bcRowHTML (any row) row index, row, entry    HTML
//                  curseControls bcRowHTML (each Curse row)  row index, row   HTML next to its Forced Activation button
//   Curses         resistCurse  curseResist         the Curse's row          a result {ok, total, txt} instead of rolling
//   Binding        bindBase     Grapple payload (target)  base, grappler       the Bound Roll Strength's base (50)
//                  curseIgnore  curseAct            Curse name, who set it off   text: the Curse's effect is ignored
//   Immunities     immune       immuneTo            (a list of names)
//                  immuneTest   immuneTo            name, base name, entry   true = immune
//   Named tables   onSpecial    SR[name].land (target)    {name: (st, o, p, result) → result}
//                  onSpecialUsed SR[name].land (attacker) {name: (A, o, p, result) → result}
//                  onSpell      SPELL_FX[name] (target)   {name: (t, o, caster, result) → result}
//                  onSpellCast  SPELL_FX[name] (caster)   {name: (caster, o, t, result) → result}   (neither runs on an immune target)
//                  onAbility    ABIL[name].use (user)     {name: (st, o, inputs, result) → result, or {before(st, o, inputs) → x,
//                                                          after(st, o, inputs, result, x) → result}} (not when the use fails)
//                  boostScale   compute (direct)          (st) → (key, value) → value: scales this entry's own modifiers
// Rules           rules        regRule(st, key)          {key: value}: a switch the shared code reads (Multi-Armed, Quick Draw …)
// Boosts          boostRules   regBoost(st, key)         {key: 1 or (st) → bool}: what its boost changes in the shared code
//                  boosts       TRAIT_BOOSTS view         the Trait boosts a source entry gives (Holy, Demonic …; boostKey
//                                                          names the source when it isn't the record's name)
//                  boostTier    BOOST_TIER view           the Spell tier its boosted Mana cost uses
// More slots (phase 6): extraWeight (compute: weight → weight), barrierDice (compute: Mana Barrier dice), senDice (compute:
//   Sensitivity dice), animaPay (doCombatRoll: Mana → true = paid another way), chargeSpell (Charge: Spell → text),
//   clothRepaired (a repair: piece), offensiveRoll (an Offensive roll sent: key, special → text), lactManaFree (Milker:
//   true = no Mana lost), defeatGuard (bcDefeatCheck: true = no check), bindBlock (incAccept, the target of a landed Grapple: p → text: it doesn't Bind them), defeatAt (defeatedNow / bcDefeatCheck: computed sheet → "yes" / "no": an entry's own Defeat condition, in place of the Main Body at 0 HP and the Heroine rule), blessingDrop (a Curse Roll hits a Blessing:
//   Strength lost, row → Strength lost).
// Range (v0.4.20): rangeOK (rangeBlock: roll key → true = a Physical roll reaches Far / Distant targets), rangeMod
//   (rangePenalty, own Offensive rolls: value, roll key, targets → value; a Ranged weapon's −10 / +10). elemTaken (incAccept,
//   target: Element, p → {x, txt, dmgOnly}: what an Elemental imbue does to them, x = 0 immune; encounter.js elemTakenApply).
//   epGain (awardEP: EP awarded → EP received; Conduct). barrierResult (incDefend, the defender after a Barrier Roll:
//   {win, txt}, p, total → {win, txt}; Mana Barrier's Specialties; a lost one marks p.barFail).
//   defendResult (incDefend, the defender after any Reactionary Roll: win, p, roll type, lastC {total, raw, top, bot} → win).
//                  actions      BC_ACT                    {data-a name: function(el)} for buttons a record draws
//                  prompts      EXTRA_PROMPT             {fn name: function}
//                  trackers     TRK_DEF                  [[key, label, shown-for names, max?], …]
// Table slots (reg/views.js copies them into the old tables): ability → ABIL, special → SR, spell → SPELL_FX,
// spellFx → FX_DEFS, reaction → RX, curse → CURSE, manual → BC_MANUAL, apOnly → AP_ONLY, advanced → ADV. An ability can
// have skipOnce(inputs) → true: that use doesn't count toward (or check) its once-per-turn limit.
// blessing: {on(st, o)} runs when a Blessing's trigger button (its manual slot) is pressed; false = no commit.
// imbue → IMBUE (an Elemental imbue: rolls, send, flipPen, corrupt, spellOnly (its ATT means Combat Spells only), land).
const REGS = {};
let REG_N = 0;
const REG_ALWAYS = {},
  REG_AURA = {},
  REG_APPLIED = {};
const REG_BEFORE = new Set(["block", "preRoll", "sensPre", "sync", "clothHitBefore", "effectIn"]);
const REG_HOOKS = [
  "spellCast",
  "heldSlots",
  "mods",
  "dice",
  "caps",
  "tierGate",
  "tempMods",
  "itemWeightX",
  "noSacrifice",
  "sync",
  "block",
  "preRoll",
  "raw",
  "damageX",
  "afterRoll",
  "rollAborted",
  "apCost",
  "manaCost",
  "send",
  "targeted",
  "chain",
  "targetPen",
  "diceVs",
  "diceAgainst",
  "landed",
  "struck",
  "damaged",
  "defended",
  "missed",
  "accepted",
  "curseInflicted",
  "effectIn",
  "statusAdded",
  "sensPre",
  "sensPost",
  "sensResult",
  "ejac",
  "semen",
  "cum",
  "clothHitBefore",
  "clothHit",
  "clothHitBy",
  "itemEPD",
  "peApplied",
  "turnStart",
  "turnEnd",
  "battleStart",
  "battleEnd",
  "rest",
  "moved",
  "rollUI",
  "rowUI",
  "bcRowUI",
  "immuneTest",
  "hurt",
  "defeat",
  "bound",
  "lewdHit",
  "sensSkip",
  "sensMid",
  "sensPenalty",
  "ejacMana",
  "corrGainX",
  "imbueAllow",
  "rxBlock",
  "elemSure",
  "itemTargets",
  "itemTargetHit",
  "equipDeny",
  "staysAirborne",
  "milkStore",
  "milkGuard",
  "milk",
  "autoReact",
  "upkeep",
  "burstPay",
  "abilityUsed",
  "inflicted",
  "spGain",
  "spDefaultOff",
  "curseOn",
  "armorDN",
  "semenGuard",
  "pregBlock",
  "pregResisted",
  "restBlock",
  "ppChange",
  "pp100",
  "moveBlock",
  "curseLimit",
  "cursePlaced",
  "resistCurse",
  "holdFirm",
  "bindBase",
  "curseIgnore",
  "curseControls",
  "afterHit",
  "animaHit",
  "trueOut",
  "trueImmune",
  "trueParts",
  "trueTaken",
  "trueDealt",
  "sensSkipPost",
  "orgasm",
  "orgasmed", // a real Orgasm (a Sensitivity Roll of 56+ outside the Cock chart, a Climax): not every Sensitivity Roll as orgasm
  "ejacRow",
  "ejacGift",
  "cumInto",
  "lactResist",
  "releaseBlock",
  "releaseBlockBy",
  "resizeKeep",
  "moveStop",
  "companions",
  "trapImmune",
  "corrWatch",
  "groupMods",
  "actGate",
  "targets",
  "grantOut",
  "grantIn",
  "imbueMax",
  "imbueCap",
  "imbueCombo",
  "imbueRollOk",
  "imbueAnyStage",
  "physStatus",
  "imbueCost",
  "castCost",
  "castBlock",
  "castPaid",
  "coverMana",
  "voiced",
  "chargeCushion",
  "chargeAttract",
  "shadowFree",
  "feedMilk",
  "copyKeep",
  "carryAP",
  "techPart",
  "trackerUI",
  "rxButtons",
  "moveCost",
  "extraWeight",
  "barrierDice",
  "senDice",
  "animaPay",
  "chargeSpell",
  "clothRepaired",
  "offensiveRoll",
  "lactManaFree",
  "defeatGuard",
  "defeatAt",
  "bindBlock",
  "blessingDrop",
  "rangeOK",
  "rangeMod",
  "elemTaken",
  "resPre",
  "resDone",
  "epGain",
  "barrierResult",
  "defendResult",
  "defendLost"
];
const REG_SLOTS = new Set(
  REG_HOOKS.concat([
    "name",
    "book",
    "order",
    "orders",
    "note",
    "spellForm",
    "magicPierce",
    "notPhys",
    "vAuto",
    "vAutoWhy",
    "commit",
    "immune",
    "carriedImmune",
    "endureWhen",
    "placePart",
    "peTypes",
    "ownWarn",
    "aura",
    "always",
    "onSpecial",
    "onSpecialUsed",
    "onSpell",
    "onSpellCast",
    "onAbility",
    "boostScale",
    "rules",
    "boostRules",
    "boosts",
    "boostKey",
    "boostTier",
    "prompts",
    "trackers",
    "actions",
    "manualUI",
    "rowStatus",
    "entryUI",
    "selfOnly", // a Spell that only changes its caster, whoever is picked as the target (effects.js fxTargetsRaw)
    "integrates",
    "partMods",
    "tipNote",
    "ability",
    "special",
    "spell",
    "spellFx",
    "spellLand",
    "spellOk",
    "spellMulti",
    "reaction",
    "curse",
    "manual",
    "apOnly",
    "advanced",
    "imbue",
    "blessing",
    "boosts",
    "item",
    "proficiency",
    "use",
    "equip",
    "unequip",
    "dropped",
    "itemUI",
    "applied",
    "worn",
    "peUI",
    "peActions",
    "stack",
    "peStr",
    "initRolls",
    "burstCost",
    "twoLimb",
    "itemOpts",
    "equipBlock",
    "placeBlock",
    "pullBack",
    "tether",
    "lasso",
    "aimPen",
    "wornImmune",
    "itemHit",
    "destroyed",
    // read by the sheet but missing from this list until v0.7.41.0 (they printed console warnings)
    "noTierPick",
    "heldZone",
    "summon",
    "summoned",
    "noAbil", // no button of its own in Abilities (abilEntries)
    "notSpell" // a Magic entry whose line mentions Spells but isn't one (traitSpell)
  ])
); // the last line: Item slots (reg/item.js)
const REG_BOOKS = ["Body", "Soul", "Physical", "Magic", "BCTrait", "Blessing", "Curse", "Item"];
function REG(name, rec) {
  if (REGS[name]) throw new Error("REG: " + name + " registered twice");
  const bad = Object.keys(rec)
    .filter(k => !REG_SLOTS.has(k))
    .concat(
      ["aura", "always", "applied"].flatMap(g =>
        Object.keys(rec[g] || {})
          .filter(
            s =>
              !REG_HOOKS.includes(s) &&
              !(g === "applied" && ["placed", "removed", "escapeFail", "escNeed", "escGone", "used"].includes(s))
          )
          .map(s => g + "." + s)
      )
    );
  if (bad.length) console.warn("REG " + name + ": unknown slot(s) " + bad.join(", "));
  // a modification (Profane, Sanctified) may have a record of its own for its always slots
  if (
    !E.some(e => (e.n === name && REG_BOOKS.includes(e.b)) || e.g === name) && // a whole group's record (Koinos Kosmos) too
    !((window.DB || {}).itemMods || []).some(m => m.n === name)
  )
    console.warn("REG " + name + ": no Characteristic, Trait, Blessing, Curse or Item has this name");
  if (
    !("order" in rec) && // order: 0 is a choice (run with the default group)
    (Object.keys(rec).some(k => REG_HOOKS.includes(k) && !["rowUI", "immuneTest", "tierGate"].includes(k)) ||
      rec.always ||
      rec.aura ||
      rec.applied)
  )
    console.warn("REG " + name + ": hook slots need an order");
  const R = (REGS[name] = Object.assign({ name, order: 0 }, rec));
  REG_N++;
  regCache = new WeakMap();
  for (const s in R.always || {}) (REG_ALWAYS[s] = REG_ALWAYS[s] || []).push(R);
  for (const s in R.aura || {}) REG_AURA[s] = 1;
  for (const s in R.applied || {}) REG_APPLIED[s] = 1;
  return R;
}
// the records a character has: [o, entry, record]; cached until their entries change
let regCache = new WeakMap();
const regSig = st =>
  [st.chars, st.traits, st.bc, st.items, st.simpleCloth ? [] : st.clothes]
    .map(L =>
      (L || [])
        .map(
          o =>
            o.key +
            ":" +
            (o.on === false ? 0 : 1) +
            ":" +
            (o.dis ? 1 : 0) +
            ":" +
            bEff(st, o) +
            ":" +
            (o.eq === false ? 0 : o.eq ? 1 : 2) +
            ":" +
            (o.dropped ? 1 : 0) +
            ":" +
            (o.mods ? JSON.stringify(o.mods) : 0) + // the whole of it: a changed setting (a Tsukumogami tier) keeps its length
            (o.adv && o.adv.tents ? ":t" + JSON.stringify(o.adv.tents) + vOf(o) : "") + // Multi-Tentacled's per-Tentacle picks (owned as virtual entries)
            (o.manual ? ":m" : "") +
            (o.key ? "" : ":" + o.name) +
            (o.stored ? ":s" : "") +
            (isInteg(o) ? ":pi" + (o.bpIn || "") + (o.paStop ? 1 : 0) : "") +
            (o.parts && o.mods && o.mods.length && paDead(o) ? ":x" : "") // a piece at 0 CD disables the Traits it houses
        )
        .join(",")
    )
    .join("|") +
  (st.bc && earthBound(st) ? "|eb" : "") +
  (typeof ammoTraits === "function" ? ammoTraits(st).map(n => "|am" + n) : []).join("") + // the Trait of the Ammo this roll fires
  (st.temps || [])
    .filter(t => t.flags && (t.flags.lead || t.flags.feather))
    .map(t => "|gs" + t.name)
    .join("") + // Gravity Shift's granted Lead / Feather Weight
  (st.temps || [])
    .filter(t => t.grant && t.grant.length)
    .map(t => "|gr" + t.grant.join("+"))
    .join("") +
  (st.temps || [])
    .filter(t => t.flags && Math.abs(t.flags.heightShift | 0) >= 2)
    .map(t => "|hs" + t.flags.heightShift)
    .join("") +
  (st.temps || [])
    .filter(t => t.flags && t.flags.trash)
    .map(t => "|tb" + t.flags.tech)
    .join("") +
  (st.temps || [])
    .filter(t => t.traits && t.traits.length)
    .map(t => "|ft" + t.traits.join("+"))
    .join("") +
  (st.chars || []).map(o => (o.rentK ? "|rk" + o.key : "")).join("") +
  (st.items || []).map(o => (o.dollTab && o.eq && !o.dropped ? "|ld" + o.dollTab : "")).join(""); // an effect's granted Characteristics (Magnificent Miniaturize / Embiggen)
function regOwned(st) {
  if (!REG_N || !st || !st.chars) return [];
  const inner = REG_OFF_IN, // while the Disabled test itself runs: unfiltered, not cached
    off = inner ? null : regOffTest(st);
  const sig = regSig(st) + "|off" + (off ? off.sig : "-"),
    c = inner ? null : regCache.get(st);
  if (c && c.sig === sig) return c.list;
  const seen = new Set(),
    list = [];
  for (const [o, e, kind] of ownedEntries(st)) {
    if (!e || kind === "item" || !REG_BOOKS.includes(e.b) || o.on === false || o.manual || seen.has(e.n)) continue;
    if (off && off.on && off.why(o, e, kind)) continue; // Disabled (C2): its hooks stop
    const R = REGS[e.n];
    if (!R) continue;
    if (kind === "bc" && (o.dis || (e.b === "Curse" ? (o.str | 0) <= 0 : !bLive(st, o)))) continue;
    if (e.b === "Blessing" && e.n !== "Ascension" && earthBound(st)) continue;
    seen.add(e.n);
    list.push([o, e, R]);
  }
  // Items (Item registry plan): one row per equipped copy, no de-duplication by name
  for (const o of st.items || []) {
    if (!itemActive(o) || o.manual || o.holdWear) continue;
    const e = BYKEY[o.key],
      R = REGS[e.n];
    if (R) list.push([o, e, R]);
  }
  // worn clothing whose rulebook text states rules (reg/item.js clothRecs)
  if (typeof clothRecs === "function") list.push(...clothRecs(st));
  if (!inner) regCache.set(st, { sig, list });
  return list;
}
// ---- Disabled Traits and Characteristics (C2): the tests compute() uses for the sheet's numbers (engine.js), so a Disabled entry's
// record stops as well: its hooks (regOwned) and its rules (regRule). Airhead, an effect's traitsOff (EMP, …), Henshin untransformed,
// Undead / Avatar at 0 Main Body HP, the Mech Suit compact, the Artifact of Power lost: all Traits; Weakness / Apparition: Physical
// Traits; Magic Null: their own Magic Traits; Profane's Body Shame / Soul Suppression (and Apparition): Body / Soul Characteristics.
// regOffTest(st) → { sig, on, why(o, e, kind) → the reason, or "" }
let REG_OFF_IN = false;
const regOffMemo = new WeakMap();
function regOffTest(st) {
  if (REG_OFF_IN || !REG_LIVE || !st || !st.chars) return null;
  REG_OFF_IN = true;
  try {
    const sig0 = regSig(st);
    let m = regOffMemo.get(st);
    if (!m || m.sig !== sig0) {
      const F = { blank: {}, mainX: {} },
        noop = () => {};
      for (const o of st.items || [])
        if (o.eq && !o.dropped && BYKEY[o.key]) modEffects(o, o.label || BYKEY[o.key].n, false, noop, noop, F);
      for (const c of st.simpleCloth ? [] : st.clothes || [])
        if (c.eq !== false) modEffects(c, c.name, true, noop, noop, F);
      for (const o of st.chars.concat(st.traits || [])) {
        const e = BYKEY[o.key];
        if (!e || o.on === false || o.manual) continue;
        for (const x of ["apparition", "bodyOff", "soulOff"]) if ((e.fl || {})[x]) F[x] = 1;
      }
      m = {
        sig: sig0,
        F,
        henshin: !!regRuleRaw(st, "henshin"),
        down: !!regRuleRaw(st, "downTraitsOff"),
        mech: !!regRuleRaw(st, "mechSuit"),
        mnull: !!regRuleRaw(st, "magicNull")
      };
      regOffMemo.set(st, m);
    }
    const F = m.F,
      statusOn = n => (st.status || []).some(s => s.name === n);
    const artLost = typeof artifactLost === "function" && artifactLost(st);
    const allOff =
      (st.temps || []).some(t => t.flags && t.flags.traitsOff) ||
      statusOn("Airhead") ||
      (m.henshin && !isTransformed(st) && !henshinFree(st) && (!st.forms || st.forms.disableTraits !== false)) ||
      (m.down && st.hp && st.hp["Main Body"] != null && st.hp["Main Body"] <= 0) ||
      (m.mech && typeof mechFull === "function" && !mechFull(st)) ||
      artLost;
    const weak = statusOn("Weakness") || !!F.weakness;
    const ungr = typeof elevOf === "function" && elevOf(st) !== "Grounded"; // "Must Be Grounded" entries (Jump!, Zoom!, Afterimage)
    const know = (st.temps || []).some(t => t.flags && t.flags.noEvil === "Understanding"); // activated Traits only (shared.js knowOff)
    const fl = [allOff, weak, F.apparition, F.bodyOff, F.soulOff, m.mnull, artLost, ungr, know];
    const why = (o, e, kind) => {
      if (!e) return "";
      const tr = kind === "trait",
        cv = kind === "char" || kind === "virt",
        tv = tr || kind === "virt";
      if (tv && allOff && (tr || e.b === "Physical" || e.b === "Magic" || e.b === "BCTrait"))
        return "all Traits Disabled";
      if (tv && know && knowOff(st, e)) return "no Understanding (Shan: No Evil)";
      if (tv && e.b === "Physical" && (weak || F.apparition)) return weak ? "Weakness" : "Apparition";
      if (tr && e.b === "Magic" && m.mnull) return "Magic Null";
      if (tv && ungr && mustGroundOff(e)) return "Must Be Grounded (" + elevOf(st) + ")";
      if (cv && F.bodyOff && e.b === "Body") return F.apparition ? "Apparition" : "Body Shame";
      if (cv && F.soulOff && e.b === "Soul") return "Soul Suppression";
      if (cv && e.b === "Soul" && e.g === "Idios Kosmos" && artLost) return "Artifact of Power lost";
      return "";
    };
    return { sig: fl.map(b => (b ? 1 : 0)).join(""), on: fl.some(Boolean), all: !!allOff, why };
  } finally {
    REG_OFF_IN = false;
  }
}
// "Must Be Grounded" on an entry's meta line (the Doc of 2026-12-11: Jump!, Zoom!, Afterimage): an Active one can't be used while
// not Grounded (metaBlock); a Passive one (Zoom!) is Disabled meanwhile
const mustGround = e => !!e && /\bMust Be Grounded\b/.test(e.meta || "");
const mustGroundOff = e => mustGround(e) && /^Passive/.test(e.meta || "");
// "Trait itself is Disabled" (Base Mechanics, Sustained Spells; Enhanced Armory's item Traits): a Sustained Spell whose Trait is
// Disabled is Canceled (run on every commit, after itemModSync)
function sustainOffSync(st) {
  if (!st || !st.cur || !(st.cur.sustain || []).length) return;
  const T = regOffTest(st);
  if (!T || !T.on) return;
  for (const s of st.cur.sustain.slice()) {
    let ent = null;
    if (s.item) {
      const it = (st.items || []).find(x => x.id === s.item),
        ea =
          it &&
          (it.mods || []).find(m => m && m.n === "Enhanced Armory" && BYKEY[m.trait] && BYKEY[m.trait].n === s.name);
      if (ea) ent = [{ key: ea.trait, _item: 1 }, BYKEY[ea.trait], "virt"];
    } else {
      const o = (st.traits || []).find(x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].n === s.name);
      if (o) ent = [o, BYKEY[o.key], "trait"];
      else {
        const g = grantedTraits(st).find(([k]) => BYKEY[k] && BYKEY[k].n === s.name);
        if (g) ent = [{ key: g[0] }, BYKEY[g[0]], "virt"];
      }
    }
    const why = ent && T.why(...ent);
    if (why) sustainCancel(st, s.link, "its Trait is Disabled: " + why);
  }
}
// an Item copy whose record runs: equipped, not dropped, not stored away
function itemActive(o) {
  return !!(
    o &&
    o.eq &&
    !o.dropped &&
    !o.stored &&
    !o.paStop &&
    o.empOff == null &&
    !o.gold && // turned into Gold (Berith: All That Glitters, reg/item-seals.js)
    !o.frz && // on a Frigid or Chilled Body Part in range of Frostbite (reg/elemental-tech.js)
    !o.dvOff && // a Supernatural Item touched by a Divine Right Hand (Truth), until the battle ends
    !o.pulseOff && // shut down by a Pulse Grenade until Restarted (reg/soul-s.js)
    !(o.broken && !(o.od > 0)) &&
    BYKEY[o.key]
  ); // paStop: an Integrated Item that can't be used now (reg/tech.js, reg/integ.js)
}
REG_LIVE = true;
const regOrd = (R, key) => (R.orders && R.orders[key] != null ? R.orders[key] : +R.order || 0);
const REG_INNER = 20; // "slot@in" = the Blessing & Curse band (10 to 20), "slot@out" = 20 and up.
// A split slot's first phase starts below 10 ("slot@-20"): an entry with a low order runs too (v0.7.304.0)
const regBand = lv => {
  if (!lv) return [-Infinity, Infinity];
  if (lv === "in") return [10, REG_INNER];
  if (lv === "out") return [REG_INNER, Infinity];
  const [a, b] = lv.split("-");
  return [a === "" ? -Infinity : +a, b === undefined || b === "" ? Infinity : +b];
};
const regSafe = (R, slot, fn) => {
  try {
    return fn();
  } catch (err) {
    console.error("REG " + R.name + "." + slot + ": ", err);
    return undefined;
  }
};
// Automation settings that switch off a kind of entry effect (the "always" calls are shared rules and keep running)
const REG_ONHIT = new Set(["landed", "struck", "damaged", "defended", "missed"]);
const regOff = slot => (slot === "turnStart" ? !auto("regTurnStart") : REG_ONHIT.has(slot) ? !auto("regOnHit") : false);
// every call for a slot on character st, in order: [order, kind, record, call(...args)]
function regCalls(slot, st) {
  const L = [];
  if (!REG_N) return L;
  const at = slot.indexOf("@"),
    [lo, hi] = regBand(at < 0 ? "" : slot.slice(at + 1));
  if (at >= 0) slot = slot.slice(0, at);
  const off = regOff(slot);
  const add = (ord, kind, R, fn) => {
    if (ord >= lo && ord < hi) L.push([ord, kind, R, fn]);
  };
  for (const R of REG_ALWAYS[slot] || [])
    add(regOrd(R, "always." + slot), 0, R, (...a) => R.always[slot].call(R, st, ...a));
  if (!off)
    for (const [o, , R] of regOwned(st))
      if (typeof R[slot] === "function") add(regOrd(R, slot), 1, R, (...a) => R[slot].call(R, st, o, ...a));
  // Pacification Equipment placed on st: its record's applied slots, for the wearer (the placer, when known, as the third argument)
  if (!off && REG_APPLIED[slot])
    for (const [r, R, by] of wornList(st))
      if (R.applied && typeof R.applied[slot] === "function")
        add(regOrd(R, "applied." + slot), 3, R, (...a) => R.applied[slot].call(R, st, r, by, ...a));
  if (!off && REG_AURA[slot] && TABS.includes(st) && auto("regAuras"))
    for (const T of TABS) {
      if (T === st) continue;
      for (const [o, , R] of regOwned(T))
        if (R.aura && typeof R.aura[slot] === "function")
          add(regOrd(R, "aura." + slot), 2, R, (...a) => R.aura[slot].call(R, T, o, st, ...a));
    }
  const before = REG_BEFORE.has(slot);
  return L.map((c, i) => c.concat(i)).sort(
    (a, b) => (before ? b[0] - a[0] : a[0] - b[0]) || a[1] - b[1] || a[4] - b[4]
  );
}
function regRun(c, slot, args) {
  const run = () => regSafe(c[2], slot, () => c[3](...args));
  if (auto("regPrompts")) return run();
  const L = TABS.includes(ST) ? TABS : TABS.concat([ST]),
    was = L.map(t => new Set(t.prompts || []));
  const v = run();
  L.forEach((t, i) => {
    const P = t.prompts || [],
      nu = P.filter(p => !was[i].has(p));
    if (!nu.length) return;
    t.prompts = P.filter(p => was[i].has(p));
    nu.forEach(p =>
      (t.log = t.log || []).unshift({
        title: "Not asked: " + p.title,
        body: (p.text || "") + " (Trait pop-up questions are off in Automation)",
        turn: t.cur.turn,
        t: Date.now()
      })
    );
  });
  return v;
}
// every answer (empty ones dropped) · the first answer · a value passed through every call (undefined keeps it)
function regFire(slot, st, ...args) {
  const out = [];
  for (const c of regCalls(slot, st)) {
    const v = regRun(c, slot, args);
    if (v !== undefined && v !== null && v !== "") out.push(v);
  }
  return out;
}
function regFirst(slot, st, ...args) {
  for (const c of regCalls(slot, st)) {
    const v = regRun(c, slot, args);
    if (v) return v;
  }
  return null;
}
function regReduce(slot, st, value, ...args) {
  for (const c of regCalls(slot, st)) {
    const v = regRun(c, slot, [value, ...args]);
    if (v !== undefined) value = v;
  }
  return value;
}
const regText = L =>
  L.filter(x => typeof x === "string")
    .map(x => (x.startsWith(" · ") ? x : " · " + x))
    .join("");
// a roll sent from A at t: A's send and t's targeted calls, merged by order (lv "@in" / "@out")
function regSendFire(A, t, P, info, lv) {
  const calls = regCalls("send" + lv, A)
    .map(c => [c, [P, t, info], "send"])
    .concat(regCalls("targeted" + lv, t).map(c => [c, [P, A, info], "targeted"]))
    .map((x, j) => x.concat(j))
    .sort((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1] || a[3] - b[3]);
  calls.forEach(([c, args, slot]) => regRun(c, slot, args));
}
const regJoin = (r, L) => {
  const t = L.filter(x => typeof x === "string");
  return t.length ? [r].concat(t).filter(Boolean).join(" · ") : r;
};
// rules: switches an entry turns on in the shared formulas (rec.rules = {multiArmed: 1}): the value of the first entry the
// character has (Characteristics and Traits, the same entries hasName sees), else undefined
function regRule(st, k) {
  if (!REG_LIVE || !st || !st.chars) return undefined;
  if (k === "dwUpgrades" && rentKept(st, "Dedicated Warrior")) return undefined; // Soul Rend: "No upgraded Physical Traits"
  const T = regOffTest(st);
  return regRuleRaw(st, k, T && T.on ? T.why : null);
}
// skip(o, e, kind): a Disabled entry's rules don't count (C2)
function regRuleRaw(st, k, skip) {
  if (!REG_LIVE || !st || !st.chars) return undefined;
  const v = n => {
    const R = REGS[n];
    return R && R.rules ? R.rules[k] : undefined;
  };
  let x;
  for (const L of [st.chars, st.traits])
    for (const o of L || []) {
      if (o.on === false || o.manual || !BYKEY[o.key]) continue;
      if (skip && skip(o, BYKEY[o.key], L === st.chars ? "char" : "trait")) continue;
      x = v(BYKEY[o.key].n);
      if (x !== undefined) return x;
    }
  for (const o of st.bc || []) {
    if (o.dis || !BYKEY[o.key] || !bLive(st, o)) continue; // an active Blessing or Curse (Reverence)
    x = v(BYKEY[o.key].n);
    if (x !== undefined) return x;
  }
  for (const [k2] of grantedTraits(st)) {
    if (skip && skip({ key: k2 }, BYKEY[k2], "virt")) continue;
    x = v(BYKEY[k2].n);
    if (x !== undefined) return x;
  }
  for (const k2 of itemGrantedKeys(st)) {
    if (!BYKEY[k2]) continue;
    if (skip && skip({ key: k2 }, BYKEY[k2], "virt")) continue;
    x = v(BYKEY[k2].n);
    if (x !== undefined) return x;
  }
  for (const o of st.items || []) {
    if (!itemActive(o) || o.manual || o.holdWear) continue;
    x = v(BYKEY[o.key].n);
    if (x !== undefined) return x;
  }
  return undefined;
}
// boost rules: what a boost changes in the shared code (rec.boostRules = {hornDouble: 1}, or a function (st) → true when the
// boost also needs something else): the boost source (Holy, Demonic …) of the first entry the character has whose boost is
// on, else ""
function regBoost(st, k) {
  if (!REG_LIVE || !st || !st.chars) return "";
  const seen = new Set();
  const one = n => {
    if (seen.has(n)) return "";
    seen.add(n);
    const R = REGS[n];
    const v = R && R.boostRules && R.boostRules[k];
    if (!v || (typeof v === "function" && !v(st))) return "";
    return boosted(st, n) || "";
  };
  let x;
  for (const L of [st.chars, st.traits])
    for (const o of L || []) {
      if (o.on === false || o.manual || !BYKEY[o.key]) continue;
      x = one(BYKEY[o.key].n);
      if (x) return x;
    }
  for (const [k2] of grantedTraits(st)) {
    x = one(BYKEY[k2].n);
    if (x) return x;
  }
  for (const k2 of itemGrantedKeys(st)) {
    if (!BYKEY[k2]) continue;
    x = one(BYKEY[k2].n);
    if (x) return x;
  }
  for (const o of st.items || []) {
    if (!itemActive(o) || o.manual || o.holdWear) continue;
    x = one(BYKEY[o.key].n);
    if (x) return x;
  }
  return "";
}
// for the console: what one record defines
function regInfo(n) {
  const R = REGS[n];
  return R ? Object.keys(R).filter(k => !["name", "order"].includes(k)) : null;
}

// ======================= SERVICES THE REST OF THE CODE CALLS =======================
function tierGate(st, e, o) {
  const R = REG_N && REGS[e.n];
  return !!(R && typeof R.tierGate === "function" && regSafe(R, "tierGate", () => R.tierGate(st, o)));
}
function tempMods(st, t) {
  return REG_N ? regReduce("tempMods", st, t.mods, t) : t.mods;
}
function greedX(st, o) {
  return REG_N ? regReduce("itemWeightX", st, 1, o) : 1;
}
function noSacrifice(st) {
  return !!regFirst("noSacrifice", st);
}
function elemDmgX(st, imb) {
  let x = 1;
  const t = [];
  regFire("damageX", st, imb).forEach(v => {
    if (v && v.x != null) {
      x *= v.x;
      if (v.txt) t.push(v.txt);
    }
  });
  return { x, txt: t.join(" · ") };
}
function posChanged(st, voluntary) {
  regFire("moved", st, voluntary);
}
function peAddHook(r, by, init) {
  if (by) regFire("peApplied", by, r, init);
}
// Worn Pacification Equipment on st: [piece, record, placer] for each placed piece that still works (a piece in st's own inventory is
// held, not worn: putting one on yourself is a Grapple / Violate with it at yourself). "By hand" skips a piece.
function wornList(st) {
  const out = [];
  for (const r of st.peApplied || []) {
    if (r.dis || r.manual || (r.odMax && !(r.od > 0))) continue;
    const e = BYKEY[r.key],
      R = e && REGS[e.n];
    if (R) out.push([r, R, (r.by && tabOf(r.by)) || null]);
  }
  // a worn Item of their own with worn rules (not Pacification Equipment, which is worn only when placed): O.R.A.L.
  for (const o of st.items || []) {
    const e = BYKEY[o.key],
      R = e && REGS[e.n];
    if (R && R.worn && o.eq && !o.dropped && !o.holdWear && e.g !== "Pacification Equipment" && peMeta(e).wear)
      out.push([o, R, null]);
  }
  return out;
}
// a worn rule (record `worn: {noOral: 1}` or worn(piece) → {…}): the first worn piece that sets it
function wornRule(st, k) {
  for (const [r, R] of wornList(st)) {
    const w = typeof R.worn === "function" ? R.worn(r) : R.worn;
    if (w && w[k]) return R.name;
  }
  return "";
}
// a placed piece's own event (placed / removed / escapeFail), and its Roll Strength (doubled while locked with a Special Key)
function peEvent(st, r, ev) {
  if (!r) return "";
  if (ev === "removed") {
    for (const part of [r.part, r.part2].filter(Boolean)) {
      const b = (st.boundBy || {})[part];
      if (b && b.pe === r.id) {
        delete st.bound[part];
        delete st.boundBy[part];
      }
    }
  } // the limb (or both limbs) its Restraint bound are free again
  if (r.manual) return "";
  const e = BYKEY[r.key],
    R = e && REGS[e.n];
  const f = R && R.applied && R.applied[ev];
  return typeof f === "function" ? regSafe(R, ev, () => f.call(R, st, r, (r.by && tabOf(r.by)) || null)) || "" : "";
}
// a Violate made with a piece (or pushing one deeper) landed on st: the record's applied.used(wearer, piece, payload)
function peUsed(st, p) {
  const L = st.peApplied || [],
    r = p.peIn ? L.find(q => q.id === p.peIn) : L.filter(q => q.key === p.pe.key).pop(),
    R = r && !r.manual && REGS[BYKEY[r.key].n],
    f = R && R.applied && R.applied.used;
  return typeof f === "function" ? regSafe(R, "used", () => f.call(R, st, r, p)) || "" : "";
}
// what a placed piece adds to Barrier Burst's Mana Cost: its Roll Strength, or its record's burstCost (Titanium Carbon Fiber Net: 200)
function peBurstCost(r) {
  const e = BYKEY[r.key],
    R = e && REGS[e.n];
  return R && R.burstCost != null ? (typeof R.burstCost === "function" ? R.burstCost(r) : R.burstCost) : r.str | 0;
}
function peStr(r) {
  const e = BYKEY[r.key],
    R = e && REGS[e.n];
  const v = (R && typeof R.peStr === "function" ? R.peStr(r) : r.str | 0) * (r.locked ? 2 : 1),
    w = v > 0 ? v + solomonStr(r) : v,
    t = w > 0 && TABS.find(x => (x.peApplied || []).includes(r));
  return t && blobGel(t) ? fl(w / 2) : w; // Super Gelatinous: "The Roll Strength of Any Pacification Equipment is Halved"
}
// Semen entering t (hole) from A (actions.js, trackers.js): semenGuard on t, then t's semen and A's cum calls, the Blessing & Curse
// layer first; ejaculating (forced or willing): ejac
function bcSemen(t, hole, A) {
  if (!REG_N) return "";
  if (/Mouth|Oral|Throat/.test(hole || "")) dryQuench(t); // Dehydrate: Semen is a drink
  if (stillOn(t)) return "Stillness: no Effects From Semen";
  const guard = !!regFirst("semenGuard", t, hole, A),
    out = [];
  ["@-20", "@out"].forEach(lv => {
    out.push(...regFire("semen" + lv, t, hole, A, guard));
    if (A) out.push(...regFire("cum" + lv, A, hole, t));
  });
  return regJoin("", out);
}
function bcEjac(st, forced) {
  return REG_N ? regJoin("", regFire("ejac", st, forced)) : "";
}
// immunities: a record's immune list, then its immuneTest
// one "is this Magic, and are they immune to it?" check for every Spell path (a Combat Spell sent, a Magic Trait Spell sent,
// a Spell's effect placed on someone): immune to all Magic, friend or foe (an effect flag immuneMagic, or the rule magicNull),
// except a Spell whose record has magicPierce (Energy Blast, Anima; Unseen Hand's Attacks). spell: the Spell's name ("" for a
// Combat Spell), attack: it is an Attack. Returns why they are immune, or ""
// the immunity itself: Magic Null (improved by Refined Gold: they can allow Spells to affect them, its record's o.mnLet) or an effect
function magicOff(st) {
  const mnLet =
    typeof refinedHas === "function" && refinedHas(st, "Magic Null") && !!(recOf(st, "Magic Null") || {}).mnLet;
  return regRule(st, "magicNull") && !mnLet ? "Magic Null" : fxFlag(st, "immuneMagic") ? "immune to Magic" : "";
}
function magicImmune(st, spell, attack) {
  if (!st) return "";
  if (st !== ST && typeof smokeBlock === "function" && smokeBlock(st, spell)) return "Smoke Bomb"; // Shinobi No Jutsu: Neutral Action Spells
  if (st !== ST && typeof succNear === "function" && succNear(st)) return "S.U.C.C: drawn into the device";
  if (st !== ST && fxFlag(st, "omnilock") && !isAlly(st, ST)) return "Omnilock";
  const why = magicOff(st);
  if (!why) return "";
  const R = spell && REGS[spell];
  if (R && (R.magicPierce === true || (R.magicPierce === "attack" && attack))) return "";
  return why;
}
function immuneTo(st, n) {
  if (!st || !n || !REG_N) return "";
  // Custom Spells: Strip Protection on them, and a sound they can't hear (reg/custom.js)
  if (STATUS[n] && fxList(st).some(e => e.flags && e.flags.cxStrip && e.flags.cxStrip.includes(n))) return "";
  if (cxOf(n)) return cxImmune(st, cxOf(n));
  // a Sanctified item's Status Effect pick (reg/mods-blessed.js)
  if (STATUS[n]) {
    const s = blessedPrevents(st, n);
    if (s) return s;
  }
  const b = String(n)
    .replace(/\s*\(.*\)$/, "")
    .split(":")[0]
    .trim();
  {
    // Floating & Airborne (Subsurface: but Earthquake): the Elevation Levels' Immunities (reg/elevation.js)
    const l = typeof elevImmune === "function" ? elevImmune(st, n, b) : "";
    if (l) return l;
  }
  {
    const pc = typeof possessImmune === "function" ? possessImmune(st, n) : ""; // a claimed Ally (Possessive)
    if (pc) return pc;
  }
  for (const [, , R] of regOwned(st))
    if (Array.isArray(R.immune) && (R.immune.includes(n) || R.immune.includes(b))) return R.name;
  // worn Pacification Equipment (Blindfold): wornImmune lists
  for (const [, R] of wornList(st))
    if (Array.isArray(R.wornImmune) && (R.wornImmune.includes(n) || R.wornImmune.includes(b))) return R.name;
  // effects on them (a Spell cast on them: Levitation, Flight): their immune lists
  for (const e of fxList(st))
    if (Array.isArray(e.immune) && (e.immune.includes(n) || e.immune.includes(b))) return e.name;
  // Armor Pieces: "All Covered Body Parts are granted Protection from" these (encounter.js ARMOR_PROT)
  if (ARMOR_PROT.includes(b) || ARMOR_PROT.includes(n)) {
    if (
      STATUS_AT
        ? armorCovers(st, STATUS_AT)
        : armorPieces(st).length && computeFor(st).parts.every(p => armorCovers(st, p.n))
    )
      return "Armor Pieces";
  }
  const e = E.find(x => x.n === b && x.b !== "Item");
  // an Item whose immunity needs it only on their person (carried, not dropped or stored: the Cross): its carriedImmune test
  for (const o of st.items || []) {
    const R = !o.dropped && !o.stored && BYKEY[o.key] && REGS[BYKEY[o.key].n];
    if (R && typeof R.carriedImmune === "function" && regSafe(R, "carriedImmune", () => R.carriedImmune(st, o, n, b)))
      return R.name;
  }
  for (const [o, , R] of regOwned(st))
    if (typeof R.immuneTest === "function" && regSafe(R, "immuneTest", () => R.immuneTest(st, o, n, b, e)))
      return R.name;
  return "";
}
// immuneAt: the same, for a Status Effect landing on one body part (a hit there): clothing that protects only the parts it
// covers (imCov) reads STATUS_AT; with no part known, only a piece covering every body part protects
let STATUS_AT = null;
function immuneAt(st, n, part) {
  STATUS_AT = part || null;
  try {
    return immuneTo(st, n);
  } finally {
    STATUS_AT = null;
  }
}
const immuneTxt = (st, n, src) => tabName(st) + " is immune to " + n + " (" + src + ")";
function peBlock(e) {
  const src = immuneTo(ST, e.n);
  if (src) {
    log("Immune", immuneTxt(ST, e.n, src));
    return true;
  }
  return false;
}
// effects other characters put on them (their own Stealth / Invisibility etc. are never blocked)
const IMMUNE_FX = [
  "Dazzled",
  "Sneak Peek Distraction",
  "Flasher",
  "Gravity Well",
  "Lifted",
  "Knock Down",
  "Bleed",
  "Honeyed Words",
  "Hypnagogic Tone",
  "Hypnotic Suggestion",
  "Help Me",
  "Autosuggestion",
  "Debilitating Roar"
];
// Perverse Sacrifice: a roll sent with evaHalf has its Evasion contest halved (encounter.js incDefend)
function evaHalfOf(p, k, t) {
  if (k === "STR") return sizeStruggle(ST, p, t); // Super Giant / Super Mini (reg/body-s-w.js)
  // a Gyrokinesis Custom Spell ignores what Lead and Feather Weight give Evasion (reg/custom.js)
  if (p && p.cxGyro && k === "EVA") t += hasName(ST, "Feather Weight") ? -25 : hasName(ST, "Lead Weight") ? 25 : 0;
  return p && p.evaHalf && k === "EVA" ? fl(t / 2) : t;
}

// ======================= HOOK POINTS =======================
// Each wraps the current outermost version of the function.
{
  const em = encMods;
  encMods = function (st) {
    const L = em.apply(this, arguments);
    if (!REG_N) return L;
    const out = L.slice();
    regFire("mods", st).forEach(a => {
      if (Array.isArray(a))
        a.forEach(m => {
          if (Array.isArray(m)) out.push(m);
        });
    });
    return out;
  };
}
{
  const cp = compute;
  compute = function (st) {
    const C0 = cp.apply(this, arguments);
    if (REG_N) {
      regFire("dice", st, C0.dice, C0);
      regFire("caps", st, C0);
      if (regRule(st, "dwUpgrades")) dwLockStats(st, C0); // Dedicated Warrior (soul-a-d.js)
    }
    return C0;
  };
}
// commit: sync slots by order level (outer first), every character at a level, then that level's rec.commit()
{
  const cm = commit;
  commit = function () {
    if (typeof itemModSync === "function") TABS.concat(TABS.includes(ST) ? [] : [ST]).forEach(t => itemModSync(t));
    TABS.concat(TABS.includes(ST) ? [] : [ST]).forEach(t => sustainOffSync(t)); // a Sustained Spell's Trait Disabled (C2)
    if (typeof heldSync === "function") heldSync(); // rolls held by Stop / Singularity released (encounter.js)
    if (REG_N) {
      const lv = new Set();
      Object.values(REGS).forEach(R => {
        if (R.sync) lv.add(regOrd(R, "sync"));
        if (R.always && R.always.sync) lv.add(regOrd(R, "always.sync"));
        if (R.commit) lv.add(regOrd(R, "commit"));
      });
      [...lv]
        .sort((a, b) => b - a)
        .forEach(l => {
          TABS.slice().forEach(t =>
            regCalls("sync", t)
              .filter(c => c[0] === l)
              .forEach(c => regRun(c, "sync", []))
          );
          Object.values(REGS)
            .filter(R => R.commit && regOrd(R, "commit") === l)
            .forEach(R => regSafe(R, "commit", () => R.commit()));
        });
      TABS.forEach(downMark);
    }
    return cm.apply(this, arguments);
  };
}
{
  const dc = doCombatRoll;
  doCombatRoll = function () {
    if (!REG_N) return dc.apply(this, arguments);
    rollFormFix();
    if (rollStopped()) {
      commit();
      return;
    }
    const R = ST.roll,
      prev = R.lastC;
    const T = rollTargets(),
      before = new Map(T.map(t => [t, (t.incoming || []).length]));
    // the records that roll a die or spend something to stop it do that now (the others were looked up: rollgate.js)
    const b = regFirst("block", ST);
    if (b) {
      const [t, why] = Array.isArray(b) ? b : ["Blocked", b];
      if (!rollAnyway()) {
        log("✕ " + t, why);
        commit();
        return;
      }
      if (!RULES_IGNORED.includes(why)) log("Rule ignored", t + ": " + why);
    }
    regFire("preRoll", ST);
    const r = dc.apply(this, arguments);
    if (R.lastC !== prev && graRollNow()) GRA_N.set(TAB_ID(ST), { turn: ST.cur.turn, n: graCount(ST) + 1 }); // Grapple Rolls this turn (encounter.js GRA_N)
    if (R.lastC !== prev)
      fxList(ST)
        .filter(e => e.flags && e.flags.nextRoll === R.type)
        .forEach(e => removeEffect(ST, e.id)); // a banked bonus (holds.js) is used up
    if (R.lastC !== prev && (R.lastC.key === "ATT" || R.type === "ATT"))
      fxList(ST)
        .filter(e => e.flags && e.flags.nextAttack)
        .forEach(e => removeEffect(ST, e.id)); // a bonus for the next Attack is used up   // Grapple Rolls this turn (encounter.js graSlots)
    if (R.lastC !== prev) {
      const sent = [];
      T.forEach(t => {
        const L = t.incoming || [];
        for (let i = before.get(t) || 0; i < L.length; i++) if (L[i].fromId === TAB_ID(ST)) sent.push([t, L[i]]);
      });
      regFire("afterRoll", ST, R.lastC, sent);
    } else regFire("rollAborted", ST);
    delete ST.cur.xDmg;
    return r;
  };
} // xDmg: one-attack extra damage set before a roll (actions.js reads it)
{
  const fr = fxRaw;
  fxRaw = function (type, raw, dice) {
    let [r, n] = fr.apply(this, arguments);
    if (!REG_N) return [r, n];
    n = n.slice();
    for (const c of regCalls("raw", ST)) {
      const v = regRun(c, "raw", [r, dice, type]);
      if (Array.isArray(v)) {
        r = v[0];
        if (v[1]) n.push(v[1]);
      } else if (typeof v === "number") r = v;
    }
    return [r, n];
  };
}
{
  const ac = apCostOf;
  apCostOf = function (spell, ts) {
    const w = ac.apply(this, arguments);
    return REG_N ? regReduce("apCost", ST, w, spell, ts) : w;
  };
}
{
  const ma = manaAdj;
  manaAdj = function (c, spell) {
    const v = ma.apply(this, arguments);
    return REG_N ? regReduce("manaCost", ST, v, c, spell) : v;
  };
}
// each new incoming roll: the sender's send and the target's targeted calls, by order
{
  const si = sendIncoming;
  sendIncoming = function (info) {
    if (!REG_N) return si.apply(this, arguments);
    const T = rollTargets(),
      before = new Map(T.map(t => [t, (t.incoming || []).length]));
    const out = si.apply(this, arguments);
    const A = ST;
    T.forEach(t => {
      const L = t.incoming || [];
      for (let i = before.get(t) || 0; i < L.length; i++) {
        const P = L[i];
        if (P.fromId !== TAB_ID(A)) continue;
        regSendFire(A, t, P, info, "@out");
        SENT_LAST.push([tabName(t), P]);
      }
    });
    return out;
  };
}
{
  const dc = defenseChain;
  defenseChain = function (p, tC, tst) {
    const L = dc.apply(this, arguments);
    return REG_N ? regReduce("chain", tst, L, p) : L;
  };
}
{
  const vp = vsPenalty;
  vsPenalty = function () {
    const v = vp.apply(this, arguments);
    if (!REG_N || v === null) return v;
    const T = rollTargets();
    return T.length === 1 ? regReduce("targetPen", T[0], v, ST.roll) : v;
  };
}
{
  const fd = fxDiceVs;
  fxDiceVs = function (key, dice) {
    let a = fd.apply(this, arguments);
    if (!REG_N) return a;
    const T = rollTargets();
    const t = T.length === 1 ? T[0] : null;
    a = regReduce("diceVs", ST, a, key, t, dice);
    if (t) a = regReduce("diceAgainst", t, a, key, ST, dice);
    return a;
  };
}
{
  const ia = ENC_ACT.incAccept;
  ENC_ACT.incAccept = function (el) {
    const p = (ST.incoming || []).find(x => x.id === el.dataset.id);
    const self = this;
    const r = ia.apply(this, arguments);
    if (REG_N && p) regFire("accepted", ST, p, id => ia.call(self, { dataset: { id } }));
    return r;
  };
}
{
  const cl = curseLanded;
  curseLanded = function (p) {
    const r = cl.apply(this, arguments);
    const A = REG_N && tabOf(p.fromId);
    if (A) regFire("curseInflicted", A, p, r);
    return r;
  };
}
// effects: the records' effectIn, then immunities
{
  const ae = addEffect;
  addEffect = function (st, def) {
    if (REG_N) {
      def = regReduce("effectIn", st, def);
      if (!def) return null;
    }
    const n = (def && def.name) || "";
    const b = n.replace(/\s*\(.*\)$/, "");
    let src = IMMUNE_FX.includes(b) || (def && def.sus && def.sus.by !== TAB_ID(st)) ? immuneTo(st, b) : "";
    // an immunity the same Spell's own effect gave them doesn't stop its Sustained part (Magnificent Miniaturize: Super Mini)
    if (src && fxList(st).some(e => e.name === n && (e.grant || []).includes(src))) src = "";
    if (src && WC_PASS && WC_DEAF.includes(src)) src = ""; // heard through Wordless Connection (reg/telepathy.js wcHears)
    if (src) {
      (st.log = st.log || []).unshift({
        title: "Immune",
        body: immuneTxt(st, b, src),
        turn: st.cur.turn,
        t: Date.now()
      });
      return null;
    }
    return ae.call(this, st, def);
  };
}
{
  const as = addStatus;
  addStatus = function (n) {
    const src = immuneTo(ST, n);
    if (src) {
      log("Immune", immuneTxt(ST, n, src));
      return;
    }
    return as.apply(this, arguments);
  };
}
{
  const ca = curseAct;
  curseAct = function (st, n) {
    const src = immuneTo(st, n);
    if (src) return n + ": " + immuneTxt(st, n, src);
    return ca.apply(this, arguments);
  };
}
// a Status Effect landed on st
function statusHook(st, n) {
  if (REG_N) regFire("statusAdded", st, n);
}
// Positive Reinforcement (and any aura bonus named after an entry) doesn't reach someone immune to it
{
  const am = auraMods;
  auraMods = function (st) {
    const L = am(st);
    return REG_N ? L.filter(m => !(m[2] && E.some(e => e.n === m[2] && e.b !== "Item") && immuneTo(st, m[2]))) : L;
  };
}
{
  const ds = doSensRoll;
  doSensRoll = function (extra, label) {
    if (!REG_N) return ds.apply(this, arguments);
    const R = ST.roll,
      prev = R.lastS;
    regFire("sensPre", ST, extra, label);
    const r = ds.apply(this, arguments);
    if (R.lastS !== prev) regFire("sensPost", ST, R.lastS, label);
    return r;
  };
}
{
  const sp = bcSensPost;
  bcSensPost = function (total, chart, label) {
    const r = sp.apply(this, arguments);
    return REG_N ? regJoin(r, regFire("sensResult@out", ST, total, chart, label)) : r;
  };
}
// clothing hits: clothHitBefore can make SP not protect the piece; clothHit / clothHitBy afterwards
{
  const hc = hitCloth;
  hitCloth = function (c, part, amt) {
    if (!REG_N) return hc.apply(this, arguments);
    const A = typeof HIT_FROM !== "undefined" && HIT_FROM && tabOf(HIT_FROM.fromId);
    const b = c.parts[part] ? effCd(c, part) : 0;
    let r;
    if (regFirst("clothHitBefore", ST, c, part, amt)) {
      const k = ST.ui.hitDirect;
      ST.ui.hitDirect = true;
      try {
        r = hc.apply(this, arguments);
      } finally {
        ST.ui.hitDirect = k;
      }
    } else r = hc.apply(this, arguments);
    regFire("clothHit", ST, c, part, b);
    if (A) regFire("clothHitBy", A, c, part);
    return r;
  };
}
{
  const ie = itemEPD;
  itemEPD = function (o) {
    const v = ie.apply(this, arguments);
    return REG_N ? regReduce("itemEPD", ST, v, o) : v;
  };
}

// position changes: a costed move (voluntary) or any other change of group
{
  const mv = moveTo;
  moveTo = async function (st) {
    const g0 = (groupOf(st) || {}).id,
      r0 = TABS.map(t => rangeBetween(st, t)).join();
    const r = await mv.apply(this, arguments);
    if ((groupOf(st) || {}).id !== g0 || TABS.map(t => rangeBetween(st, t)).join() !== r0) {
      posChanged(st, true);
      commit();
    }
    return r;
  };
}
{
  const pi = placeIn;
  placeIn = function (st, gid) {
    const g0 = (groupOf(st) || {}).id;
    const r = pi.apply(this, arguments);
    if (!BC_VOLUNTARY && (groupOf(st) || {}).id !== g0) posChanged(st, false);
    return r;
  };
}
// abilities with skipOnce(inputs): that use neither checks nor sets the once-per-turn mark
{
  const ua = useAbility;
  useAbility = function (n, inputs) {
    const A = ABIL[n];
    if (!(A && typeof A.skipOnce === "function" && A.skipOnce(inputs || {}))) return ua.apply(this, arguments);
    const U = (ST.cur.abilUsed = ST.cur.abilUsed || {}),
      was = U[n];
    delete U[n];
    const r = ua.apply(this, arguments);
    if (was === undefined) delete U[n];
    else U[n] = was;
    commit();
    return r;
  };
}
