// What players reported (each bug report becomes a play), and the Challenge Badges (re-checked 2027-01-02)
{
  const badge = (t, k) => { t.give(t.me, "Challenge Badge", { eq: false, tier: k }); t.panel("items"); t.click('[data-a="bgEq"]'); };
  const pen = (t, h, n) => { t.panel("pen"); t.click('[data-a="bxPen"][data-k="' + h + '"][data-v="' + n + '"]'); };
  PLAY("Challenge Badge", "Item", [
    ["Losing a Virginity will result in a Permanent Loss of their Max MM.", t => { badge(t, 0); const a = C.stats.MM; pen(t, "Pussy", 5); const b = C.stats.MM; pen(t, "Pussy", 0); return [[1000, 400, 400], [a, b, C.stats.MM]]; }],
    ["Oral | 20% Ass | 40% Pussy / Cock | 60%", t => { const L = ["Oral", "Ass", "Pussy"].map(h => { t.fresh(); badge(t, 0); pen(t, h, 5); return C.stats.MM; }); t.fresh("Heroine", "Cock"); const X = t.add("Foe", "Enemy", "Pussy"); badge(t, 0); X.pen.Pussy = 5; t.battle(); t.hit(t.me, X, "VIO", { part: "Cock", override: true, ovr: 90 }); return [[800, 600, 400, 400], [...L, C.stats.MM]]; }],
    ["Pleasure does not decrease in between Battles until Rest.", t => { badge(t, 1); t.pp(100); t.turn(t.me); return [100, t.me.cur.pp]; }],
    ["Impregnation is a Permanent Defeat.", t => { badge(t, 2); const X = t.add("Foe"); impregnate(t.me, "test", X); t.me.preg.stage = 1; t.go(t.me); return [true, defeatedNow(t.me)]; }],
    ["Lewd Curses cannot be Removed.", t => { badge(t, 3); const o = t.give(t.me, "Libido", {}, "Curse"); EXTRA_PROMPT.bcRemove(o.id); return [1, t.me.bc.length]; }],
    ["Once their Chastity Barrier has been Broken, it can never be Restored.", t => { badge(t, 4); const o = t.give(t.me, "Chastity Barrier"); o.fails = 1; t.go(t.me); return [true, /Broken Forevermore/.test(REGS["Chastity Barrier"].ability.ok())]; }],
    ["Give Any Body Part an Extra Sensitivity Roll Penalty. The Penalty can be of Any Amount.", t => { badge(t, 5); const s = () => (C.sen.SEN_P || { add: 0 }).add, a = s(); t.set('[data-bind="items.0.sqZone"]', "P"); t.set('[data-bind="items.0.sqPen"]', 7); return [-7, s() - a]; }],
    ["Once Equipped, they cannot be Removed.", t => { badge(t, 0); t.me.items[0].eq = true; t.click('[data-a="bgEq"]'); return [true, t.me.items[0].eq]; }]
  ], [["For those daredevils … interacted with in any way during the Roleplay.", "flavour; how many: no limit"], ["Their Effect is Permanent. Think carefully before Equipping. Stay Pure", "with the next rules"]]);
  const warned = (t, main, heart, L) => { t.give(t.me, main); t.give(t.me, heart); L.forEach(n => t.give(t.me, n)); return [main, heart].concat(L).map(n => /Incompatible|can't use/.test(t.warn(n))); };
  PLAY("Silver Heart", "Soul", [
    ["The Character is capable of utilizing Sacratus, Sanitization, and Blessing Traits,", t => [[false, false, false, false, false], warned(t, "Demonic", "Silver Heart", ["Sacratus", "Cleanse", "Soul Searching"])]]
  ], [["Although their Body is Damned … has remained untainted.", "its requirement and Corruption"], ["but at a Heavy Cost. … Any Number of Body Parts.", "its costs: rules checks v33.silver, v52.silverHeart, v273"]]);
  PLAY("Tarnished Heart", "Soul", [
    ["The Character is capable of utilizing Malignus, Enthrallment, and Curse Traits,", t => [[false, false, false, false, false], warned(t, "Holy", "Tarnished Heart", ["Malignus", "Hypnotic Suggestion", "Glutton"])]],
    ["Malignus and Yin Yang Mastery is automatically given upon taking Tarnished Heart.", t => { t.give(t.me, "Holy"); t.give(t.me, "Tarnished Heart"); return [[true, true], [grantedTraits(t.me).some(([k]) => BYKEY[k].n === "Malignus"), hasName(t.me, "Yin Yang Mastery")]]; }]
  ], [["Although their Body is Blessed … is quite tainted.", "its requirement and Corruption"], ["but at a Heavy Cost.", "the next"], ["Every use of Malignus, Enthrallment, or Curse Trait will Cost +1 Additional AP and force them to make a Non-Erotic Sensitivity Roll.", "rules check s48.tarnished"]]);
  // Corruption in play (Base Mechanics): a page of the rules, not an entry; each option with its switch on, then off
  PLAY_BASE("Corruption in play", [
    ["Curses Inflicted Upon Them Or Others | +2", t => OPT(t, "corrCurse", () => { const X = t.add("Rival", "Villain"); const a = [C.corr, computeFor(X).corr]; asTab(t.me, () => curseLanded({ type: "CUR", total: 60, fromId: TAB_ID(X), part: "Main Body" })); t.go(t.me); return [C.corr - a[0], computeFor(X).corr - a[1]]; }, [2, 2])],
    ["Forced PP Gain From Opponent | +1 Per 200 PP", t => OPT(t, "corrPP", () => { const X = t.add("Foe"); t.battle(); t.me.cur.forcedPP = 199; const a = C.corr; t.sens(t.me, "B", 30, X); return C.corr - a; }, 1)],
    ["Forced To Orgasm Or Ejaculate | +1", t => OPT(t, "corrForced", () => { const X = t.add("Foe"); t.battle(); const a = C.corr; t.sens(t.me, "P", 60, X); return C.corr - a; }, 1)],
    ["Force Opponent To Orgasm Or Ejaculate | +1", t => OPT(t, "corrForcing", () => { const X = t.add("Rival", "Villain", "Pussy"); t.battle(); const a = C.corr; t.sens(X, "P", 60, t.me); t.go(t.me); return C.corr - a; }, 1)],
    ["Defeat Opponent Via Rape | +4", t => OPT(t, "corrDefeat", () => { const X = t.add("Foe", "Enemy", "Pussy"); t.battle(); X.hp["Main Body"] = 1; X.cur.sensFixed = 100; const a = C.corr; t.hit(t.me, X, "LEW", { override: true, ovr: 90 }); return [defeatedNow(X), C.corr - a]; }, [true, 4], [true, 0])],
    ["Bless A Character | -4", t => OPT(t, "corrBless", () => { const Y = t.add("Friend", "Heroine"), o = t.give(t.me, "Forbearance"); o.v = 1; const a = C.corr; useAbility("Forbearance", { k: key("Faith").key, t: TAB_ID(Y) }); t.go(t.me); return C.corr - a; }, -4)],
    ["Be Blessed | -2", t => OPT(t, "corrBlessed", () => { const Y = t.add("Friend", "Heroine"), o = t.give(Y, "Forbearance"); o.v = 1; const a = computeFor(t.me).corr; t.go(Y); useAbility("Forbearance", { k: key("Faith").key, t: TAB_ID(t.me) }); t.go(t.me); return C.corr - a; }, -2)],
    ["Win Battle Without Taking Sexual Damage | -2", t => OPT(t, "corrNoSex", () => { const a = C.corr; t.battle(); t.end(); return C.corr - a; }, -2)],
    ["Win Battle Without Reaching 1000 PP | -1", t => OPT(t, "corrNoPP", () => { const a = C.corr; t.battle(); t.end(); return C.corr - a; }, -1)],
    ["Don’t Orgasm or Ejaculate In Battle | -1", t => OPT(t, "corrNoOrg", () => { const a = C.corr; t.battle(); t.end(); return C.corr - a; }, -1)],
    ["Only Player Characters can Increase or Decrease their CM and it is Optional.", t => { const a = C.corr; t.adj("corr", 15); const b = C.corr - a; t.adj("corr", -5); return [[15, 10], [b, C.corr - a]]; }]
  ]);
  // only this option on → want; only this option off → off (0)
  function OPT(t, k, f, want, off) {
    const run = on => {
      t.fresh();
      t.click('[data-a="bpAdj"][data-k="corr"]');
      t.set('[data-k="corrTrack"]', true);
      CORR_EV.forEach(([q]) => (AUTO[q] = on ? q === k : q !== k && !/^corrNo/.test(q)));
      t.click('[data-a="bpAdjClose"]');
      return f();
    };
    const a = run(true),
      z = JSON.stringify(want).replace(/-?\d+/g, "0");
    AUTO[k] = false;
    t.fresh();
    AUTO.corrTrack = true;
    CORR_EV.forEach(([q]) => (AUTO[q] = false));
    return [[want, off || JSON.parse(z)], [a, f()]];
  }
  // a Tainted Curse Trait taken on the Build page gives its Curse at 50; Play shows a character's Curses with their buttons
  PLAY_BASE("Curses on the page", [
    ["If the Character does not possess the Corresponding Curse connected to the Trait, they will be automatically given the Curse at 50 Strength.", async t => { t.me.ui.pick_traits = { sel: key("Glutton").key }; if (typeof ACT.addEntry !== "function") throw new Error("no ACT.addEntry"); addTraitFromPicker(t, "Glutton"); await new Promise(r => setTimeout(r, 50)); const d = document.querySelector("#dlgOk"); if (d && d.offsetParent) d.click(); await new Promise(r => setTimeout(r, 50)); return [["Cumdiction", 50], t.me.bc.length ? [BYKEY[t.me.bc[0].key].n, t.me.bc[0].str] : []]; }]
  ]);
  function addTraitFromPicker(t, n) {
    const e = key(n);
    t.click('[data-a="bPage"][data-v="sheet"]');
    t.me.ui.pick_traits = { sel: e.key, book: e.b, group: "", q: "" };
    ACT.bwAdd({ dataset: { k: "traits", v: e.key }, closest: () => null });
  }
}
