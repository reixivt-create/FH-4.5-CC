// Gap check plan, Phase 1 (2026-11-15): the 150 built claims of sample-built.json (tools/sample-built.js 150 20261115), each
// tested on the sheet. These are the claims that passed, kept as checks so they go on passing; "n" is the claim's number in
// sample-built.json. Failures became gaps in claims.json; claims only read in the code stay built. rules.js runs SAMPLE_P1 as sample.p1.
window.SAMPLE_P1 = async h => {
  const out = [], S = JSON.stringify;
  const fresh = () => { TABS.length = 0; ENC = { groups: [], rel: {} }; };
  const t = (n, f) => { try { const [exp, got] = f(); out.push({ id: "p" + n, rule: "", expect: S(exp), got: S(got), pass: S(exp) === S(got) }); } catch (e) { out.push({ id: "p" + n, rule: "", expect: "no error", got: String((e && e.message) || e).slice(0, 200), pass: false }); } };
  const ent = (n, b) => E.find(x => x.n === n && (!b || x.b === b));
  const one = (n, ty, g) => { fresh(); const A = h.mk(n || "A", ty || "Heroine", g || "Pussy"); h.go(A); return A; };
  const ROLLS = ["ATT", "GRA", "EVA", "ESC", "STR", "RES"];
  // ---- Base
  t(1, () => [[3, 2], [pctMult(11 / 25, [5, 4, 3, 2, 1]), pctMult(10 / 25, [5, 4, 3, 2, 1])]]);
  t(14, () => [[2, 1], [pctMult(11 / 50, [5, 4, 3, 2, 1]), pctMult(10 / 50, [5, 4, 3, 2, 1])]]);
  t(2, () => { fresh(); const X = h.mk("X", "Heroine", "Cock"), A = h.mk("A"); h.near(X, A); A.pen.Pussy = 2; A.penBy = { Pussy: { by: TAB_ID(X), name: "X", with: "Cock" } }; X.manual = { VIO: 500 }; h.go(X); X.cur.ap = 9; const p = h.roll(X, A, "VIO", { vsZone: "P" })[0]; h.go(A); return [["STR"], defenseChain(p, compute(A), A).map(g => [].concat(g).join("|"))]; });
  t(4, () => { const A = one(); const ap0 = compute(A).stats.AP, d0 = compute(A).dice.EVA; A.bound["Left Arm"] = true; A.bound["Right Arm"] = true; h.go(A); return [[-1, true], [compute(A).stats.AP - ap0, compute(A).dice.EVA < d0]]; });
  t(6, () => [[true, true], [!!REGS["Augmented Reality Visor"].use, !!REGS["Scavenger"].ability]]);
  t(7, () => { const A = one(); const c0 = compute(A); const a0 = ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"].map(k => c0.rolls[k].add); A.hp.Head = 0; h.go(A); const c1 = compute(A); return [[[-20, -20, -20, -20, -20, -20, -20, -20, -20], -40], [["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"].map((k, i) => c1.rolls[k].add - a0[i]), c1.parts.find(p => p.n === "Head").pen]]; });
  t(9, () => { const A = one(); const w = h.give(A, h.entry("Weapon User", "Item"), { tier: 2 }); w.od = 0; w.broken = 1; h.go(A); return [false, itemActive(w)]; });
  t(11, () => { const A = one(); A.preg.stage = 4; h.go(A); const z = (compute(A).zoneMods || []).find(m => m.id === "STR@P"); return [-6, z ? z.add : null]; });
  t(12, () => { const A = one(); const r0 = compute(A).rolls.RES.add; A.preg.stage = 4; h.go(A); return [-16, compute(A).rolls.RES.add - r0]; });
  t(16, () => { const A = one(); const r0 = compute(A).rolls.RES.add; A.preg.stage = 1; h.go(A); return [-4, compute(A).rolls.RES.add - r0]; });
  t(15, () => [true, typeof PROMPT_FN.restRoll === "function"]);
  t(17, () => { const A = one(); const w = h.give(A, h.entry("Weapon User", "Item"), { tier: 2 }); h.go(A); return [true, itemActive(w)]; });
  // ---- Items
  t(24, () => [1, itemRec(ent("Milk Rifle", "Item")).weapon]);
  t(26, () => { const c = CLOTHES.find(x => x.n === "Off-Shoulder Crop Top"); return [20, Object.values(c.parts).reduce((a, x) => a + x, 0)]; });
  t(30, () => [["Bestow", "Resonate", "Ideal"], TSUKU_IDIOS.map(x => x[0])]);
  t(31, () => [true, ["Smoke Bomb", "Flashbang", "Fake Threat"].every(n => REGS.Blindfold.wornImmune.includes(n))]);
  t(34, () => [[2, 16, 4], [8 * MATERIALS.Wood.w, 8 * MATERIALS.Metal.w, 8 * MATERIALS.Plastic.w]]);
  t(35, () => [[["Scanner", "Aim Assist", "Thermal", "X-Ray"], 1], [VISOR.slice(1), REGS["Augmented Reality Visor"].use.cost.AP]]);
  t(39, () => [{ zone: "CT", mod: 20 }, VIBE["Clitoral Vibrator"]]);
  // ---- Body
  t(52, () => { const A = one(); h.give(A, ent("Reckless Desire", "Body")); A.cur.mm = 900; h.go(A); sensAs(A, "P", 50, "t"); const b = (A.log[0] || {}).body || ""; return [true, b.includes("MM (×2)")]; });
  t(53, () => { const A = one(); h.give(A, ent("Brown", "Body")); h.go(A); const a = compute(A).rolls.LEW.add; h.give(A, ent("Blank Slate: Eyes", "Body")); h.go(A); return [[2, 0], [a, compute(A).rolls.LEW.add]]; });
  t(55, () => [{ AP: 1, "GRA@TENT": 10, "ATT@TENT": -10, "VIO@TENT": -10 }, ent("Flexible", "Body").m]);
  t(56, () => { const A = one(); h.give(A, ent("Undead", "Body")); h.go(A); const a = !!immuneTo(A, "Malignus"); h.give(A, ent("Holy")); h.go(A); return [[true, false], [a, !!immuneTo(A, "Malignus")]]; });
  t(60, () => { const A = one(); h.give(A, ent("Ethereal Beauty", "Body")); h.give(A, ent("Healthy", "Body")); h.go(A); return [true, compute(A).maxOf("Main Body") > 40]; });
  t(65, () => [{ anySec: "Cock" }, { anySec: ent("Cock Mastery", "Body").fl.anySec }]);
  t(66, () => ["Slippery Entrance|Dripping Wet Pussy|Drooling Hole", ent("On Your Knees For Your Queen", "Body").req]);
  t(69, () => { const A = one(); h.give(A, ent("Whole Body Length", "Body")); h.go(A); return [1000, compute(A).stats.HAIRMM]; });
  t(70, () => [{ HAIRMM: 1600, "EVA@H": -16 }, ent("Afro", "Body").t[4][1]]);
  t(71, () => ["Pussy", ent("Pussy Perfection", "Body").fl.anySec]);
  t(74, () => { fresh(); const X = h.mk("X"), A = h.mk("A"); h.near(X, A); h.go(A); REGS["Lip Lock"].special.land({ fromId: TAB_ID(X), from: "X", total: 50 }); const e = fxNamed(A, "Lip Lock"); return [true, !!e && (e.dis || []).includes("EVA")]; });
  t(75, () => [{ TPM: 3, RES: 15, ESC: -15, STR: -15, GRA: -15 }, ent("Magically Trained", "Body").t[2][1]]);
  // ---- Soul
  t(90, () => { const A = one(); h.give(A, ent("Reckless Drive", "Soul")); h.go(A); A.roll.type = "SPELL:Incendium: Pure"; const s = regReduce("manaCost", A, 10, 10, true); A.roll.type = "ATT"; return [[20, 5], [s, regReduce("manaCost", A, 10, 10, false)]]; });
  t(95, () => [["Magnificent", 64, 10, 50, 5, 250, 200], PK_TIERS.find(r => r[0] === "Magnificent")]);
  t(97, () => { const A = one(); const a0 = compute(A).rolls.ATT.add; const o = h.give(A, ent("Inked", "Soul")); o.adv = { tat: { [INK_LOCS[0]]: "ATT" } }; h.go(A); return [2, compute(A).rolls.ATT.add - a0]; });
  t(107, () => ["Perfect Miasma Control", ent("Righteous", "Soul").inc]);
  t(108, () => { const A = one(); const ip = h.give(A, ent("Item Proficiency", "Soul")); ip.adv = { pairs: [{ pro: "Supernatural", bad: "Ordinary" }] }; h.go(A); const m0 = compute(A).stats.MR; const L = E.filter(e => e.b === "Item" && e.s === "Supernatural"); h.give(A, L[0]); h.go(A); const m1 = compute(A).stats.MR; h.give(A, L[1]); h.go(A); return [[m0 * 2, m0 * 4], [m1, compute(A).stats.MR]]; });
  t(112, () => { const A = one(); h.give(A, ent("Toxicology", "Soul"), { tier: 5 }); h.go(A); return [3, toxMax(A)]; });
  // ---- Magic
  t(125, () => [60, (tierIx("Major") + 1) * 20]);
  t(127, () => { const f = REGS.Immoveable.spellFx(); return [[true, 1], [f.dis.includes("EVA"), f.flags.noMove]]; });
  t(138, () => { const A = one(); const w = h.give(A, h.entry("Weapon User", "Item"), { tier: 4 }); h.go(A); const w0 = compute(A).weight; w.stored = "ids"; w.eq = false; h.go(A); return [true, w0 > 0 && compute(A).weight === 0]; });
  t(143, () => { fresh(); const A = h.mk("A"), B = h.mk("B", "Enemy"); h.give(B, ent("Undead", "Body")); h.go(A); sanitizeHit(B, "exonerate"); return [0, computeFor(B).hpOf("Main Body")]; });
  t(153, () => { const g = REGS["Fabricated Threat"].special.gate; return [["", true], [g(61, 100, "Moderate"), !!g(60, 100, "Moderate")]]; });
  // ---- Physical
  t(167, () => ["Coward", ent("Protector").inc]);
  t(177, () => ["First (Slow, 5%)", ent("Regeneration").t[0][0]]);
  // ---- Curses
  t(184, () => { fresh(); const A = h.mk("A"), X = h.mk("X", "Enemy"); h.near(A, X); h.give(A, ent("Compensation")); const o = h.give(A, h.entry("Task", "Curse")); h.go(A); const h0 = computeFor(X).hpOf("Main Body"); CURSE.Task.on(A, o, { by: TAB_ID(X) }); return [5, h0 - computeFor(X).hpOf("Main Body")]; });
  t(187, () => [["Oral (−5 ESC)", { ESC: -5 }, 20], ent("Siphoning").k[1]]);
  t(192, () => [true, (ent("Vibrancy").k || []).some(x => /Lips: Fuller/.test(x[0]) && x[1].SEN_O === 2)]);
  return out;
};
