// Curse Traits (re-checked 2027-01-02)
{
  const G = (t, n, o) => t.give(t.me, n, o, "BCTrait");
  const C0 = (t, n, o) => t.give(t.me, n, o, "Curse");
  const LIMBS = ["Left Arm", "Right Arm", "Left Leg", "Right Leg"];
  const use = (n, i) => useAbility(n, i || {});
  const calc = s => +/^d(\d+)/.exec(s.roll.lastC.calc)[1];
  PLAY("A Little Beastly", "BCTrait", [
    ["All Lewd Actions against them Cost an Additional +1 AP.", t => { G(t, "A Little Beastly"); C0(t, "Animalistic"); const X = t.add("Foe"); t.battle(); X.cur.ap = 5; t.hit(X, t.me, "LEW"); return [3, X.cur.ap]; }],
    ["Not only do the Penalties from Animal Speak no longer apply,", t => { C0(t, "Animalistic"); t.pp(350); const a = babbleAP(t.me, "Command"); G(t, "A Little Beastly"); return [[2, 0], [a, babbleAP(t.me, "Command")]]; }],
    ["Amount of Bestial Characteristics x 10 = Resistance Roll Penalty", t => { G(t, "A Little Beastly"); C0(t, "Animalistic"); const X = t.add("Foe"); X.chars = E.filter(e => e.s === "Bestial").slice(0, 2).map(e => ({ id: uid(), key: e.key, k: {}, c: {}, tier: 0, on: true })); t.pp(60); const P = { sr: "Honeyed Words", total: 30, label: "" }; REGS["A Little Beastly"].send(t.me, null, P, X); return [50, P.total]; }],
    ["+10 BDP and +10 SP per Bestial Characteristic gained from Animalistic.", t => { G(t, "A Little Beastly"); C0(t, "Animalistic"); t.pp(120); const a = [C.stats.BPD, C.stats.SP]; const e = beastOptions().find(x => !/SP|BPD|STR/.test(JSON.stringify(x.m || {}))); t.me.chars.push({ id: uid(), key: e.key, k: {}, c: {}, tier: 0, on: true }); t.go(t.me); const L = C.contrib.filter(c => /Beast Empowerment/.test(c.src)); return [[["BPD", 10], ["SP", 10]], L.filter(c => c.v).map(c => [c.k, c.v])]; }],
    ["The Effects of Mating Season can be Toggled On and Off for 0 AP.", t => { G(t, "A Little Beastly"); C0(t, "Animalistic"); t.battle(); t.pp(320); const a = t.me.cur.ap; use("A Little Beastly", { m: "season" }); t.pp(100); return [[100, a], [t.me.cur.pp, t.me.cur.ap]]; }],
    ["PP can be spiked to their Max for 0 AP Once per Battle.", t => { G(t, "A Little Beastly"); C0(t, "Animalistic"); t.battle(); t.pp(320); use("A Little Beastly", { m: "spike" }); const a = t.me.cur.pp; t.pp(400); use("A Little Beastly", { m: "spike" }); return [[C.ppMax, 400], [a, t.me.cur.pp]]; }],
    ["Failed Escape, Struggle, and Resistance Rolls can be made Successful in exchange for making a Non-Erotic Sensitivity Roll.", t => { G(t, "A Little Beastly"); C0(t, "Animalistic"); t.pp(620); const r = REGS["A Little Beastly"].reaction; return [[true, true, 1], [r.has(), r.when({ done: ["STR"] }), r.run().negate]]; }],
    ["All Violate Actions against them Cost an Additional +1 AP.", t => { G(t, "A Little Beastly"); C0(t, "Animalistic"); const X = t.add("Foe"); t.pp(1000); t.go(X); X.cur.ap = 5; Object.assign(X.roll, { type: "VIO", vs: TAB_ID(t.me), part: "Cock" }); return [2, apCostOf(false, null)]; }]
  ], [["The Character can use their more beastly form … whenever they touch them.", "flavour"], ["Animal Whisper (≥50 PP) They can freely switch between the language of humans and animals.", "flavour"], ["but Opponents with Bestial Characteristics … the Opponent possess.", "the formula below, for the listed Traits"], ["Beast Empowerment (≥100 PP) Their Cursed Transformation has increased their power.", "flavour"], ["Heat Valve (≥300 PP) They can dictate when they go into heat.", "flavour"], ["Additionally,", "-"], ["Needy Mate (≥600 PP) Too horny to stop.", "flavour"], ["Wild Side (≥1000 PP) Those indulging in their Body often lose themselves in the act.", "flavour"]]);
  PLAY("Mutual Feelings", "BCTrait", [
    ["All Rolls for Far and Distant Opponents will suffer a -5 Modifier as long as they are not Near Any Opponents.", t => { G(t, "Mutual Feelings"); C0(t, "Attraction"); const X = t.add("Foe", "Enemy", "Cock", true), a = t.add_(X, "ATT"); t.curse("Attraction"); return [-5, t.add_(X, "ATT") - a]; }]
  ], [["Whenever their Attraction Curse Activates … edge of their subconscious.", "when it applies, as above"]]);
  PLAY("Egg Nuke", "BCTrait", [
    ["This adds the Explosive Categorization to the Curse Egg.", t => { G(t, "Egg Nuke"); const o = C0(t, "Breedgasm"); t.curse("Breedgasm"); bcS(o).delays = 2; breedBirth(t.me, o); t.go(t.me); return [true, itemExplosive(eggOf(t.me)[1])]; }],
    ["creating an AOE Magical Explosion that inflicts Direct Damage to All Body Parts and Items Near the Curse Egg. This Magical Explosion will not harm the Character who Birthed the Curse Egg nor Any Items they have.", t => { G(t, "Egg Nuke"); const X = t.add("Foe"), o = C0(t, "Breedgasm"); t.curse("Breedgasm"); bcS(o).delays = 1; breedBirth(t.me, o); t.go(t.me); const h = computeFor(X).hpOf("Main Body"), m = C.hpOf("Main Body"); t.panel("bc"); t.click('[data-a="bcNuke"]'); return [[Math.min(40, h), 0], [h - computeFor(X).hpOf("Main Body"), m - C.hpOf("Main Body")]]; }],
    ["If they manage to Delay the Birth of the Curse Egg beyond 4 Turns, its range will increase from AOE to Omni. 40 x Successful Struggle Rolls = Spell Damage", t => { G(t, "Egg Nuke"); const o = C0(t, "Breedgasm"); t.curse("Breedgasm"); bcS(o).delays = 5; breedBirth(t.me, o); t.go(t.me); const g = eggOf(t.me)[1]; return [[200, 1], [g.nuke, g.omni]]; }]
  ], [["The Curse Egg they Birth houses … upon anything impacting it.", "flavour"], ["If it is Destroyed or Impacts against anything, this will cause it to release all the compressed Mana inside,", "the button, and a throw (rules check)"], ["The Direct Damage it can inflict is Determined by how many Successful Struggle Rolls they made to Delay giving Birth.", "the formula"]]);
  const AS = (k, row, want) => [row, t => { G(t, "Autosuggestion"); C0(t, "Command"); const X = t.add("Foe"); t.battle(); use("Autosuggestion", { k }); t.turn(t.me); return [true, want ? want(t) : t.dis(t.me, k)]; }];
  PLAY("Autosuggestion", "BCTrait", [
    AS("ATT", "Attack | All Attacks are made Unavoidable for their Current Turn. | Attack is Disabled Next Turn."),
    AS("LEW", "Lewd | All Lewd Rolls force the Opponent to Gain Double Pleasure. | Lewd Rolls are Disabled Next Turn."),
    AS("GRA", "Grapple | All Grapple Rolls can ignore Escape Rolls. | Grapple Rolls are Disabled Next Turn."),
    AS("CUR", "Curse | All Curse Rolls can ignore Resistance Rolls. | Curse Rolls are Disabled Next Turn."),
    AS("VIO", "Violate | All Violate Rolls can ignore Struggle Rolls. | Violate Rolls are Disabled Next Turn."),
    AS("EVA", "Evasion | Allows them to Evade … Evasion is Disabled Next Turn."),
    AS("STR", "Struggle | Automatically prevents … Struggle is Disabled Next Turn."),
    AS("RES", "Resistance | Prevents anything … Resistance is Disabled Next Turn."),
    AS("BAR", "Mana Barrier | Mana Barrier blocks … Mana Barrier is Disabled Next Turn."),
    ["Escape | Allows them to Automatically free themselves from All Grapples for their Current Turn. | Escape is Disabled Next Turn.", t => { G(t, "Autosuggestion"); C0(t, "Command"); const X = t.add("Foe"); t.battle(); t.hit(X, t.me, "GRA", { vsPart: "Left Arm", override: true, ovr: 90 }); const a = !!t.me.bound["Left Arm"]; use("Autosuggestion", { k: "ESC" }); const b = !!t.me.bound["Left Arm"]; t.turn(t.me); return [[true, false, true], [a, b, t.dis(t.me, "ESC")]]; }],
    AS("SPELL", "Spell | All Combat Spells deal Triple Damage … Quarter Damage (Rounded Down) on their Next Turn.", t => (t.me.cur.autoSugQuarter || { k: [] }).k.includes("SPELL")),
    AS("PHYS", "Physical | All Physical Attacks deal Triple Damage … Quarter Damage (Rounded Down) on their Next Turn.", t => (t.me.cur.autoSugQuarter || { k: [] }).k.includes("PHYS")),
    ["Cannot be used if their Mouth is being Penetrated. Only One Autosuggestion per Turn.", t => { G(t, "Autosuggestion"); C0(t, "Command"); t.battle(); use("Autosuggestion", { k: "ATT" }); const a = ABIL.Autosuggestion.ok(); t.turn(t.me); t.me.pen.Oral = 2; t.go(t.me); return [[true, true], [!!a, !!ABIL.Autosuggestion.ok()]]; }]
  ], [["The Character issues … for a steep cost.", "flavour"], ["| Effects | Consequences", "a heading"]]);
  PLAY("Glutton", "BCTrait", [
    ["allowing them to instantly force Any Cock or Tentacle Penetrating them to Ejaculate an ungodly amount of Semen.", t => { G(t, "Glutton"); C0(t, "Cumdiction"); const X = t.add("Foe"); t.battle(); t.hit(X, t.me, "VIO", { part: "Cock", override: true, ovr: 90 }); use("Glutton", {}); return [true, t.asks(X, "forces you to Ejaculate")]; }],
    ["They can even force their own Cock or Tentacle as well.", t => { t.me.id.genitals = "Both"; G(t, "Glutton"); C0(t, "Cumdiction"); t.battle(); use("Glutton", { w: "self" }); return [true, t.asks(t.me, "forces you to Ejaculate")]; }],
    ["While this does Double All Cum Penalties, the ecstasy of being drained so thoroughly will prevent those wringed dry from making Any Actions for 1 Turn.", t => { G(t, "Glutton"); C0(t, "Cumdiction"); const X = t.add("Foe"); t.battle(); t.hit(X, t.me, "VIO", { part: "Cock", override: true, ovr: 90 }); use("Glutton", {}); return [[2, true], [X.cur.cumX.x, t.dis(X, "ATT")]]; }],
    ["Ejaculation will be Disabled for 3 Turns afterwards.", t => { G(t, "Glutton"); C0(t, "Cumdiction"); const X = t.add("Foe"); t.battle(); t.hit(X, t.me, "VIO", { part: "Cock", override: true, ovr: 90 }); use("Glutton", {}); t.answer(X, "Forced Ejaculation"); return [3, X.ejac.refractory]; }]
  ], [["The Character fully embraces their Curse,", "flavour"]]);
  PLAY("Mating Bond", "BCTrait", [
    ["Any Opponent who Successfully Impregnates them or is Impregnated by them will become supernaturally attached to them and aggressively protective.", t => { G(t, "Mating Bond"); C0(t, "Deep Focus"); const X = t.add("Foe"); impregnate(t.me, "test", X); return [true, t.fx(X, "Mating Bond")]; }],
    ["For the remainder of the Pregnancy, they will stay by their side and Attack Any Opponents who get Near them.", t => { G(t, "Mating Bond"); C0(t, "Deep Focus"); const X = t.add("Foe"); impregnate(t.me, "test", X); t.go(t.me); const a = t.fx(X, "Mating Bond"); delete t.me.preg.due; t.me.preg.stage = "B"; t.go(X); t.go(t.me); return [[true, false], [a, t.fx(X, "Mating Bond")]]; }],
    ["Only One Opponent can be Affected at a time.", t => { G(t, "Mating Bond"); C0(t, "Deep Focus"); const X = t.add("Foe"), Y = t.add("Other"); impregnate(t.me, "test", X); delete t.me.preg.due; impregnate(t.me, "test", Y); return [[false, true], [t.fx(X, "Mating Bond"), t.fx(Y, "Mating Bond")]]; }]
  ]);
  PLAY("Desperate Strength", "BCTrait", [
    ["All Escape Rolls are Doubled and Roll Results are capable of going beyond the Roll Cap while Forlorn is Active.", t => { const a = C.rolls.ESC.factor; G(t, "Desperate Strength"); const o = C0(t, "Forlorn"); LIMBS.forEach(p => (t.me.bound[p] = true)); t.go(t.me); const b = C.rolls.ESC.factor; t.curse("Forlorn"); return [[1, 1, 2, true], [a, b, C.rolls.ESC.factor, !!(C.dice.noCap && C.dice.noCap.has("ESC"))]]; }]
  ], [["By overcoming their fear … with untapped strength.", "flavour"]]);
  PLAY("Cocky Bitch", "BCTrait", [
    ["Not only can they choose what Main and Secondary Cock Characteristics they want when their Clit transforms into a Cock, but they gain access to Balls Secondary Characteristics as well without the need for Dual Set.", t => { G(t, "Cocky Bitch"); C0(t, "Futafication"); t.pp(100); const w = [lockReason(t.me, key("Girthy")), lockReason(t.me, key("Hyperspermia"))]; t.give(t.me, "Girthy"); t.pp(0); const a = t.rec(t.me, "Girthy").on; t.pp(100); return [["", "", false, true], [...w, a, t.rec(t.me, "Girthy").on]]; }]
  ]);
  PLAY("Overflowing Confidence", "BCTrait", [
    ["A Successful Resistance Roll against Gaze will temporarily boost MR for 5 Turns.", t => { G(t, "Overflowing Confidence"); C0(t, "Gaze", { str: 1 }); t.curse("Gaze"); return [5, (fxNamed(t.me, "Overflowing Confidence") || {}).turns]; }],
    ["One | x2 Two | x3 Three | x4 Four | x5 Five Or More | x6", t => { G(t, "Overflowing Confidence"); const o = C0(t, "Gaze"); return [[2, 3, 4, 5, 6], [1, 2, 3, 4, 7].map(n => (CURSE.Gaze.resisted(t.me, o, { n }), fxNamed(t.me, "Overflowing Confidence").mods["MR*"]))]; }]
  ], [["The Character feels exhilarated … lustful eyes of their Opponents.", "flavour"], ["The Amount is Determined by the Number of Characters who Triggered Gaze. | MR Bonus", "the table"]]);
  PLAY("Flasher", "BCTrait", [
    ["This will force the Affected Characters to Roll Two 4 Sided Dice to Determine which Offensive and Reactionary Rolls they will use.", t => { G(t, "Flasher"); C0(t, "Glow"); const X = t.add("Foe"); t.battle(); use("Flasher"); return [[1, 1], [["ATT", "LEW", "CUR", "VIO"].filter(k => !t.dis(X, k)).length, ["EVA", "ESC", "STR", "RES"].filter(k => !t.dis(X, k)).length]]; }],
    ["Can only be used Once per Battle,", t => { G(t, "Flasher"); C0(t, "Glow"); t.add("Foe"); t.battle(); use("Flasher"); return [true, !!ABIL.Flasher.ok()]; }],
    ["One Curse | 1 Two Curses | 2 Three Curses | 3 Four Curses | 4 Five Or More Curses | 5", t => { G(t, "Flasher"); C0(t, "Glow"); C0(t, "Libido"); C0(t, "Lesser"); const X = t.add("Foe"); t.battle(); use("Flasher"); return [3, fxNamed(X, "Flashed").turns]; }]
  ], [["The Character can temporarily … absurd levels of brightness.", "flavour"], ["If the Roll cannot be used in the current situation, the Character will waste their AP. Offensive Rolls 1. Attack … 4. Resistance", "the two dice above"], ["but the Amount of Turns the Effects last is Determined by the Number of Curses they have. | Number Of Turns", "the table"]]);
  PLAY("Pitiable", "BCTrait", [
    ["making them come to the conclusion that they are not worth going after and focus their attention on their Allies instead. This Effect lasts for 1 Turn, but can be renewed indefinitely.", t => { G(t, "Pitiable"); C0(t, "Inferiority"); const X = t.add("Foe"); t.add("Friend", "Heroine"); t.battle(); use("Pitiable", { t: TAB_ID(X) }); const r = t.stopped(X, t.me, "ATT"); t.turn(t.me, 2); return [[true, false], [/worth going after/.test(r), /worth going after/.test(t.stopped(X, t.me, "ATT"))]]; }],
    ["If the Opponent Rolls a 1, they will have their ability to make Offensive Rolls Disabled. A Roll of 2, however, will allow them to act normally.", t => { G(t, "Pitiable"); C0(t, "Inferiority"); const X = t.add("Foe"); t.battle(); t.dice(0); use("Pitiable", { t: TAB_ID(X) }); const a = t.dis(X, "ATT"); X.temps = []; t.turn(t.me); t.dice(0.99); use("Pitiable", { t: TAB_ID(X) }); return [[true, false], [a, t.dis(X, "ATT")]]; }],
    ["The Character can induce a sense of high superiority in an Opponent towards them,", t => { G(t, "Pitiable"); C0(t, "Inferiority"); const X = t.add("Foe"); t.battle(); use("Pitiable", { t: TAB_ID(X) }); return [[true, true], [t.dis(t.me, "ATT"), t.dis(t.me, "EVA")]]; }]
  ], [["When alone, using Pitiable … Determined by a 2 Sided Dice.", "the two results below"]]);
  PLAY("Milk Drink", "BCTrait", [
    ["supplying them with HP, Mana, and a +10 For All Offensive / Reactionary Rolls.", t => { G(t, "Milk Drink"); C0(t, "Lactation"); const Y = t.add("Friend", "Heroine"), a = t.add_(Y, "ATT"), m = Y.cur.mm; Y.cur.mm = 0; use("Milk Drink", { t: TAB_ID(Y) }); return [[10, true], [t.add_(Y, "ATT") - a, Y.cur.mm > 0]]; }],
    ["The Character must make a Nipple Sensitivity Roll with a -10 Modifier when Nursed from.", t => { G(t, "Milk Drink"); C0(t, "Lactation"); const Y = t.add("Friend", "Heroine"); use("Milk Drink", { t: TAB_ID(Y) }); return [true, t.log(t.me, "Nipple")]; }],
    ["The Roll Bonus cannot be Stacked, but will remain Active for 3 Turns.", t => { G(t, "Milk Drink"); C0(t, "Lactation"); const Y = t.add("Friend", "Heroine"), a = t.add_(Y, "ATT"); use("Milk Drink", { t: TAB_ID(Y) }); use("Milk Drink", { t: TAB_ID(Y) }); return [[10, 3], [t.add_(Y, "ATT") - a, fxNamed(Y, "Milk Drink").turns]]; }],
    ["Beware; Opponents can Nurse from them by Successfully Targeting their Nipples with an Oral Lewd Roll.", t => { G(t, "Milk Drink"); C0(t, "Lactation"); const X = t.add("Foe"); t.pp(200); t.battle(); t.hit(X, t.me, "LEW", { vsZone: "N", part: "Mouth", override: true, ovr: 90 }); return [true, t.fx(X, "Milk Drink")]; }]
  ], [["The Character can use … Nurse from them,", "its cost (the ability's AP) and flavour"], ["The Amount of HP and Mana Gained … MJ x Sexual Damage = HP and Mana Gained", "the formula (rules check)"]]);
  PLAY("Rebellious Brat", "BCTrait", [
    ["The effects of Lesser are reversed whenever they make a Successful Resistance Roll against the Curse, gaining a Permanent +1 to All Resistance Rolls.", t => { G(t, "Rebellious Brat"); C0(t, "Lesser", { str: 1 }); const a = t.add_(t.me, "RES"); t.curse("Lesser"); return [1, t.add_(t.me, "RES") - a]; }],
    ["They will receive a Permanent -2 to All Resistance Rolls.", t => { G(t, "Rebellious Brat"); C0(t, "Lesser"); const a = t.add_(t.me, "RES"); t.curse("Lesser"); return [-2, t.add_(t.me, "RES") - a]; }]
  ], [["Even when supernaturally compelled … they will push back.", "flavour"], ["Failed Rolls, however, will have an increased Penalty.", "the -2"]]);
  PLAY("Freedom", "BCTrait", [
    ["Every Equipped Clothing Item with the Slutty Style will gain them +2 Lewd / Violate / Evasion.", t => { G(t, "Freedom"); C0(t, "Liberated"); const c = t.wear(t.me, "Top", ["Chest"]), K = ["LEW", "VIO", "EVA"]; const f = () => C.contrib.filter(x => /^Freedom/.test(x.src)).map(x => [x.k, x.v]); const a = f().filter(x => x[1]).length; c.style = "Slutty"; t.go(t.me); return [[0, [["LEW", 2], ["VIO", 2], ["EVA", 2]]], [a, f()]]; }]
  ], [["The wind on your bare skin feels so good!", "flavour"]]);
  PLAY("Spank Material", "BCTrait", [
    ["The Character can compel All Near Opponents to start Masturbating to them, forcing them to waste 1 AP for 1 Turn.", t => { G(t, "Spank Material"); C0(t, "Libido", { str: 1 }); const X = t.add("Foe"), a = computeFor(X).stats.AP; t.battle(); use("Spank Material"); return [[-1, 1], [computeFor(X).stats.AP - a, fxNamed(X, "Spank Material").turns]]; }],
    ["they must make a Successful Resistance Roll against the Curse Strength of Libido or else they will start Masturbating as well.", t => { G(t, "Spank Material"); const o = C0(t, "Libido", { str: 1 }); t.add("Foe"); t.battle(); use("Spank Material"); const a = t.fx(t.me, "Spank Material"); t.turn(t.me); o.str = o.temp = 200; use("Spank Material"); return [[false, true], [a, t.fx(t.me, "Spank Material")]]; }],
    ["Can only be Activated Once per Turn.", t => { G(t, "Spank Material"); C0(t, "Libido"); t.battle(); use("Spank Material"); const e = key("Spank Material"); return [true, !!abilUsed(e, ABIL["Spank Material"])]; }]
  ], [["Although it Costs 0 AP to Activate,", "its cost"]]);
  PLAY("Positive Reinforcement", "BCTrait", [
    ["While Messaging is Active, Any Allies Near them are also encouraged, giving them All +1 AP.", t => { G(t, "Positive Reinforcement"); C0(t, "Messaging"); const Y = t.add("Friend", "Heroine"), a = computeFor(Y).stats.AP; t.battle(); t.turn(t.me); return [1, computeFor(Y).stats.AP - a]; }]
  ], [["The Lewd Writing … make their Opponents happy.", "flavour"]]);
  PLAY("Spaced Out", "BCTrait", [
    ["All Sensitivity Roll Results from an Orgasm (Any Roll 56 Or Higher) or Ejaculation (Any Roll 51 Or Higher) will be completely ignored whenever they make a Successful Resistance Roll against Mindmelt.", t => { G(t, "Spaced Out"); C0(t, "Mindmelt", { str: 1 }); const X = t.add("Foe"); t.battle(); const m = t.me.cur.mm; t.sens(t.me, "P", 60, X); return [[0, m], [t.me.cur.pp, t.me.cur.mm]]; }]
  ], [["The Character can guide Mindmelt … mind and body.", "flavour"]]);
  PLAY("Charm", "BCTrait", [
    ["The Character can direct the Effects of Pheromone at Far or Distant Opponents, forcing them to exclusively Target them. This Effect lasts for 1 Turn, but can be renewed Indefinitely.", t => { G(t, "Charm"); C0(t, "Pheromone"); const X = t.add("Foe", "Enemy", "Cock", true); t.battle(); use("Charm"); return [1, (fxNamed(X, "Charm") || {}).turns]; }]
  ]);
  PLAY("White Vampire", "BCTrait", [
    ["they can Recover HP and Mana from Absorbing Semen and Milk … will be taken from the Character.", t => { G(t, "White Vampire"); C0(t, "Receptacle"); const X = t.add("Foe"); t.me.cur.mm = 0; t.go(t.me); const m = X.cur.mm; bcSemen(t.me, "Pussy", X); const a = t.me.cur.mm; t.me.cur.mm = 0; milkContact(t.me, X, true, 50); return [[200, 200, 100], [a, m - X.cur.mm - t.me.cur.mm, t.me.cur.mm]]; }],
    ["(Semen Or MJ ÷ 5 If Receptacle Is Inactive) x Character Level Or Enemy Number = HP & Mana Restored", t => { G(t, "White Vampire"); const o = C0(t, "Receptacle"); const X = t.add("Foe"); t.me.cur.mm = 0; o.c = { Active: true }; bcSemen(t.me, "Pussy", X); return [1000, t.me.cur.mm]; }],
    ["Lowly | 2 Monstrous | 5 Devil | 10 Fiend | 15 Lord | 20", t => { G(t, "White Vampire"); const X = t.add("Foe"), o = C0(t, "Receptacle"); return [[2, 5, 10, 15, 20], ["Lowly", "Monstrous", "Devil", "Fiend", "Lord"].map(c => { X.enemy.cat = c; t.me.cur.mm = 0; o.c = { Active: true }; bcSemen(t.me, "Outside", X); return t.me.cur.mm / 10; })]; }],
    ["Outside | 10 Oral | 25 Ass | 50 Pussy | 100", t => { G(t, "White Vampire"); const X = t.add("Foe"), o = C0(t, "Receptacle"); return [[10, 25, 50, 100], ["Outside", "Oral", "Ass", "Pussy"].map(h => { t.me.cur.mm = 0; o.c = { Active: true }; bcSemen(t.me, h, X); return t.me.cur.mm / 10; })]; }]
  ], [["Thanks to Receptacle,", "flavour"], ["The Amount Recovered is Determined … General Formula", "the formula"]]);
  PLAY("Alt-Ego", "BCTrait", [
    ["Upon switching to their Persona, All Modifiers for Rolls will be flipped. Positive Modifiers become Negative and vice versa.", t => { const a = t.add_(t.me, "ATT"); G(t, "Alt-Ego"); C0(t, "Reprogram"); addEffect(t.me, { name: "x", src: "test", mods: { ATT: 7 } }); t.go(t.me); use("Alt-Ego"); const b = t.add_(t.me, "ATT") - a; use("Alt-Ego"); return [[-7, 7], [b, t.add_(t.me, "ATT") - a]]; }]
  ], [["Taking advantage … when needed.", "flavour"]]);
  PLAY("Mana Overflow", "BCTrait", [
    ["By making a Successful Resistance Roll against the Curse, they can calm their Body and take advantage of the Mana wildly surging inside them, Doubling their MR for the duration of the Battle.", t => { const a = C.stats.MR; G(t, "Mana Overflow"); C0(t, "Sensitivity", { str: 1 }); t.battle(); const b = C.stats.MR; t.end(); return [[2, 1], [b / a, C.stats.MR / a]]; }]
  ], [["The Character has come to understand … out of control.", "flavour"]]);
  PLAY("Reverse Flow", "BCTrait", [
    ["The Draining Effects of Siphoning are Reversed whenever they make a Successful Resistance Roll against the Curse.", t => { G(t, "Reverse Flow"); C0(t, "Siphoning", { str: 1 }); const X = t.add("Foe"); t.battle(); const a = t.add_(t.me, "RES"); bcSemen(t.me, "Ass", X); t.go(t.me); return [5, t.add_(t.me, "RES") - a]; }],
    ["Lasts to the End of Battle.", t => { G(t, "Reverse Flow"); C0(t, "Siphoning", { str: 1 }); const X = t.add("Foe"), a = t.add_(t.me, "RES"); t.battle(); bcSemen(t.me, "Ass", X); t.end(); return [0, t.add_(t.me, "RES") - a]; }],
    ["Outside | +5 Evasion | -5 Lewd Oral | +5 Escape | -5 Grapple Ass | +5 Resistance | -5 Curse Pussy | +5 Struggle | -5 Violate", t => { G(t, "Reverse Flow"); C0(t, "Siphoning", { str: 1 }); const X = t.add("Foe"), Y = t.add("Other"), K = [[t.me, "EVA"], [t.me, "ESC"], [t.me, "RES"], [t.me, "STR"], [X, "LEW"], [X, "GRA"], [X, "CUR"], [X, "VIO"], [Y, "VIO"]]; t.battle(); const a = K.map(([s, k]) => t.add_(s, k)); ["Outside", "Oral", "Ass", "Pussy"].forEach(h => bcSemen(t.me, h, X)); t.go(t.me); return [[5, 5, 5, 5, -5, -5, -5, -5, 0], K.map(([s, k], i) => t.add_(s, k) - a[i])]; }]
  ], [["The Character has discovered a way … instead of theirs.", "flavour"]]);
  PLAY("Obedience Reward", "BCTrait", [
    ["The Character will receive a +5 to Most Rolls (Attack / Lewd / Violate / Evasion / Escape / Struggle) for being Good and not making Any Resistance Rolls against the following:", t => { G(t, "Obedience Reward"); C0(t, "Slave"); C0(t, "Command", { str: 1 }); const X = t.add("Foe"), K = ["ATT", "LEW", "VIO", "EVA", "ESC", "STR"], a = K.map(k => t.add_(t.me, k)); t.panel("bc"); t.set('[data-bind="bc.1.obey"]', true); t.curse("Command", false, X, "Kneel"); return [K.map(() => 5), K.map((k, i) => t.add_(t.me, k) - a[i])]; }],
    ["they will also receive a -5 to All Resistance Rolls and be forced to make a Non-Erotic Sensitivity Roll with a -10 Modifier for their compliance. Both Bonuses and Penalties will last until the End of the Battle.", t => { G(t, "Obedience Reward"); C0(t, "Slave"); C0(t, "Task", { str: 1, obey: true }); const X = t.add("Foe"), a = t.add_(t.me, "RES"); t.battle(); t.curse("Task", false, X, "Fetch"); const b = t.add_(t.me, "RES") - a, s = t.log(t.me, "Non-Erotic"); t.end(); return [[-5, true, 0], [b, s, t.add_(t.me, "RES") - a]]; }]
  ], [["Trance Goggles … Beware;", "the sources (the rest through Accepting a roll: rules check)"]]);
  PLAY("Fatal Obsession", "BCTrait", [
    ["They will completely ignore All Allies and Other Opponents until the effects of Chained have been Canceled.", t => { G(t, "Fatal Obsession"); C0(t, "Chained"); const X = t.add("Foe"), Y = t.add("Other"); t.battle(); t.curse("Chained", false, X); return [[true, false], [/Fatal Obsession/.test(t.stopped(t.me, Y, "ATT")), /Fatal Obsession/.test(t.stopped(t.me, X, "ATT"))]]; }],
    ["All Lewd Rolls, Violate Rolls, or the Effects of Curses will be ignored and unable to force them to make Sensitivity Rolls unless done by the Opponent who Activated Chained.", t => { G(t, "Fatal Obsession"); C0(t, "Chained"); const X = t.add("Foe"), Y = t.add("Other"); t.battle(); t.curse("Chained", false, X); t.me.roll.lastS = null; t.hit(Y, t.me, "LEW"); const a = !!t.me.roll.lastS; t.hit(X, t.me, "LEW"); return [[false, true], [a, !!t.me.roll.lastS]]; }]
  ], [["The Character will devote … who Activated Chained.", "flavour"]]);
  PLAY("Info Seducer", "BCTrait", [
    ["By coming in contact with an Opponent's Semen or Milk, they will gain important information about them … giving them Double Damage.", t => { G(t, "Info Seducer"); C0(t, "Statistics"); const X = t.add("Foe"), Y = t.add("Friend", "Heroine"); t.battle(); const d = () => { X.hp = {}; t.go(X); const h = computeFor(X).hpOf("Main Body"); t.hit(Y, X, "ATT", { override: true, ovr: 50 }); return h - computeFor(X).hpOf("Main Body"); }; const a = d(); milkContact(t.me, X, true); return [2, d() / a]; }]
  ]);
  PLAY("Hardcore Masochism", "BCTrait", [
    ["Every Sensitivity Roll not Triggered by Suffer will be given a -50 Modifier.", t => { const s = () => C.sen.SEN.add, a = s(); G(t, "Hardcore Masochism"); C0(t, "Suffer"); return [-50, s() - a]; }],
    ["forcing them to make a Non Erotic Sensitivity Roll with a +30 Modifier.", t => { G(t, "Hardcore Masochism"); C0(t, "Suffer"); t.dice(0); t.curse("Suffer"); return [31, t.me.roll.lastS.total]; }]
  ], [["While under the effects of Suffer,", "with the Curse"], ["This does have the unfortunate side effect of strengthening Suffer,", "the +30"]]);
  PLAY("Premonition Of Perversion", "BCTrait", [
    ["All Actions that have the potential to force them to make a Sensitivity Roll can be Automatically Dodged during their Current Turn as long as their Evasion hasn't been Disabled.", t => { G(t, "Premonition Of Perversion"); C0(t, "Sway"); const r = REGS["Premonition Of Perversion"].reaction; const a = r.when({ type: "LEW" }); addEffect(t.me, { name: "x", src: "t", dis: ["EVA"] }); t.go(t.me); return [[true, false], [a, r.when({ type: "LEW" })]]; }],
    ["Trigger the Forced Activation Effect for Sway.", t => { G(t, "Premonition Of Perversion"); const o = C0(t, "Sway"); t.battle(); REGS["Premonition Of Perversion"].reaction.run(); return [1, o.v]; }]
  ], [["By focusing … predict their Next Action.", "flavour"], ["Using this dangerous technique will, however,", "the next rule"]]);
  PLAY("Compensation", "BCTrait", [
    ["Every Task given to the Character will Cost the Opponent a bit of their lifeforce, forcing them to take 5 True Damage to their Main Body.", t => { G(t, "Compensation"); C0(t, "Task"); const X = t.add("Foe"), h = computeFor(X).hpOf("Main Body"); t.curse("Task", false, X, "Fetch"); return [5, h - computeFor(X).hpOf("Main Body")]; }]
  ]);
  PLAY("Power Word", "BCTrait", [
    ["Horny Trigger Phrase | Permanent +10 to MR", t => { G(t, "Power Word"); const o = C0(t, "Triggered"), a = C.stats.MR; phraseHeard(t.me, o, 0); t.go(t.me); return [10, C.stats.MR - a]; }],
    ["Submissive Trigger Phrase | Permanent +100 to MM", t => { G(t, "Power Word"); const o = C0(t, "Triggered"), a = C.stats.MM; phraseHeard(t.me, o, 1); t.go(t.me); return [100, C.stats.MM - a]; }]
  ], [["The Phrases stimulate … Submissive they become. | Effect", "flavour"]]);
  PLAY("Slutty Upgrade", "BCTrait", [
    ["Roll Penalties, except those from Sensitivity, from Any Main Body Characteristic affected by Vibrancy are Removed.", t => { t.give(t.me, "Plump Rump"); G(t, "Slutty Upgrade"); t.give(t.me, "Dumptruck"); t.me.chars.shift(); const o = C0(t, "Vibrancy"); const f = () => C.contrib.filter(c => /^Dumptruck/.test(c.src) && c.k === "EVA").reduce((a, c) => a + c.v, 0); const a = f(); o.k = { 6: 1 }; t.go(t.me); return [[-2, 0], [a, f()]]; }],
    ["Roll Bonuses and Mana, likewise, from Any Main Body Characteristics are Doubled.", t => { G(t, "Slutty Upgrade"); t.give(t.me, "Dumptruck"); const o = C0(t, "Vibrancy"), f = () => C.contrib.filter(c => /^Dumptruck/.test(c.src) && c.k === "MM").reduce((a, c) => a + c.v, 0); o.k = { 6: 1 }; t.go(t.me); return [500, f()]; }]
  ], [["The Character can take advantage … Main Body Characteristics.", "flavour"]]);
  PLAY("Feel The Love", "BCTrait", [
    ["Every Successful Resistance Roll made against Violove will temporarily boost MR by +25 for the Remainder of the Battle.", t => { G(t, "Feel The Love"); C0(t, "Violove", { str: 1 }); const a = C.stats.MR; t.battle(); t.curse("Violove"); t.curse("Violove"); const b = C.stats.MR - a; t.end(); return [[50, 0], [b, C.stats.MR - a]]; }]
  ], [["The rough treatment really gets their Mana flowing.", "flavour"]]);
  PLAY("Blue Balled", "BCTrait", [
    ["Doubling all their Violate Rolls until they are able to Ejaculate.", t => { G(t, "Blue Balled"); C0(t, "Wombgasm"); const X = t.add("Foe"), a = computeFor(X).rolls.VIO.factor; use("Blue Balled", { t: TAB_ID(X) }); const b = computeFor(X).rolls.VIO.factor; bcEjac(X, false); return [[2, 1], [b / a, computeFor(X).rolls.VIO.factor / a]]; }],
    ["prevent a Near Opponent from Ejaculating anywhere but inside their Pussy.", t => { G(t, "Blue Balled"); C0(t, "Wombgasm"); const X = t.add("Foe"); use("Blue Balled", { t: TAB_ID(X) }); t.go(X); return [true, !!ejacRefused(X, "Willing Ejaculation")]; }]
  ], [["The Character can use the Miasma of their Curse to", "flavour"], ["This does have the unfortunate consequence of heightening their desire to breed,", "flavour"]]);
  // every Tainted Trait taken on the Build page brings its Curse at 50
  PLAY("Curse Sight", "BCTrait", [
    ["Allows the Character to identify Any Curses the Opponent has been afflicted with even when they are hidden by Clothing.", t => { const X = t.add("Foe"); t.give(X, "Libido", { loc: "Stomach" }, "Curse"); t.wear(X, "Top", ["Stomach"]); t.go(t.me); const a = cursesKnown(t.me, X).length; G(t, "Curse Sight"); return [[0, 1], [a, cursesKnown(t.me, X).length]]; }]
  ], [["Gives Immunity to Smoke Bomb … Doppelganger", "through hiding (the rules check covers each)"]]);
  PLAY("Twice Blight", "BCTrait", [
    ["Can afflict a Second Curse to an Opponent.", t => { const X = t.add("Foe"), c = () => asTab(X, () => curseLanded({ type: "CUR", total: 60, fromId: TAB_ID(t.me), part: "Main Body" })); c(); c(); const a = X.bc.length; G(t, "Twice Blight"); c(); return [[1, 2], [a, X.bc.length]]; }]
  ]);
  PLAY("Infection", "BCTrait", [
    ["An Opponent who has been Successfully Cursed will unintentionally spread that Same Curse to Any Unfortunate Allies … A Failed Roll will inflict the Opponent with the Same Curse.", t => { G(t, "Infection"); const X = t.add("Foe"), Y = t.add("Mate"); X.favored = Y.favored = "Libido"; t.dice(0); asTab(X, () => curseLanded({ type: "CUR", total: 60, fromId: TAB_ID(t.me), part: "Main Body" })); return [[1, 1], [X.bc.length, Y.bc.length]]; }]
  ], [["Will Only Activate Once per New Curse.", "only when a Curse is placed"]]);
  PLAY("Delayed Disaster", "BCTrait", [
    ["Whenever a Character Triggers the Forced Activation Effect of a Curse, they can choose to have it Active on Any Future Turn of their Opponent.", t => { G(t, "Delayed Disaster"); const X = t.add("Foe"); t.give(X, "Suffer", {}, "Curse"); t.go(t.me); t.battle(); const a = t.me.cur.ap; use("Delayed Disaster", { k: TAB_ID(X) + "|Suffer", n: 2 }); t.turn(X); const b = t.dis(X, "EVA"); t.turn(X); return [[1, false, true], [a - t.me.cur.ap, b, t.dis(X, "EVA")]]; }]
  ], []);
  PLAY("Pestilence", "BCTrait", [
    ["All Near Characters afflicted with a Curse will be forced to make One Resistance Roll at the Beginning of Every Turn. If the Character has Multiple Curses, only Curses with a Strength Higher than their Resistance Roll will have its Forced Activation Effect Triggered.", t => { G(t, "Pestilence"); const X = t.add("Foe"); t.give(X, "Suffer", { str: 200 }, "Curse"); t.give(X, "Forlorn", { str: 1 }, "Curse"); t.go(t.me); t.battle(); use("Pestilence"); t.turn(X); return [[true, false], [t.dis(X, "EVA"), t.dis(X, "ESC")]]; }]
  ], [["A concentrated fog … from their body.", "flavour"], ["Their Miasma is powerful enough … Near them.", "Items: rules check"]]);
  PLAY("Profane Article", "BCTrait", [
    ["Pour your essence into a Wearable Item to transform it into a Profane Item. This will lower their CM by -10.", t => { G(t, "Profane Article"); const c = t.wear(t.me, "Top", ["Chest"]), a = C.corr; articleUse({ k: c.id, t: key("Glutton").key }, "Profane"); t.go(t.me); return [[-10, true], [C.corr - a, (c.mods || []).some(m => m.n === "Profane")]]; }]
  ], [["Tainted If the Character … Wombgasm | Blue Balled", "the group's opening: reports.js, and the pairs (rules check bulk.curseTraits)"]]);
  PLAY("Clingy Miasma", "BCTrait", [
    ["Opponents will need to make Two Simultaneous Successful Resistances Rolls to prevent Curses enhanced with this Trait from Activating.", t => { G(t, "Clingy Miasma"); const P = { type: "CUR" }; REGS["Clingy Miasma"].send(t.me, null, P); return [1, P.clingy]; }]
  ], [["Curses manifested by the Character can deeply stain the Soul.", "flavour"]]);
  PLAY("Malicious Gift", "BCTrait", [
    ["Embed an Item within their Inventory with One Curse Trait of their choosing, transforming it into a Malice Infused Item.", t => { G(t, "Malicious Gift"); G(t, "Glutton"); const o = t.give(t.me, "Something of Note"); giftUse({ k: o.id, t: key("Glutton").key }, "Malice Infused"); return [["Malice Infused"], (o.mods || []).map(m => m.n)]; }]
  ], [["The Character can only choose … Malignus can allow them to Target Items without needing them to be in their possession", "what can be picked (rules check)"]]);
}
