// Animal Babble (600+ PP): voice actions are disabled (specials.js)
function animalBabble() {
  const a = cOn(ST, "Animalistic");
  if (hasName(ST, "A Little Beastly") && ST.cur.pp >= 50) return ""; // Animal Whisper: the Animal Speak penalties no longer apply
  return a && (bcS(a).bands || {})[600] && ST.cur.pp >= 600 ? "Animal Babble: can't speak" : "";
}
// Animal Babble's AP Cost on the voice actions it lists: +1 at 100 ~ 299 PP, +2 at 300 ~ 599 PP (Disabled at 600: animalBabble)
const BABBLE_AP_LIST = [
  "Sticks & Stones",
  "Come Get Some",
  "Attack Order",
  "Hypnotic Suggestion",
  "Honeyed Words",
  "Help Me",
  "Autosuggestion",
  "Command",
  "Task",
  "Triggered",
  "Incantation",
  "Purson: Enochian",
  "Ronove: Dictate"
];
function babbleAP(st, n) {
  if (!st || !BABBLE_AP_LIST.includes(n)) return 0;
  const a = cOn(st, "Animalistic");
  if (!a || !(bcS(a).bands || {})[50] || (hasName(st, "A Little Beastly") && st.cur.pp >= 50)) return 0;
  const pp = st.cur.pp | 0;
  return pp >= 300 && pp < 600 ? 2 : pp >= 100 && pp < 600 ? 1 : 0;
}
// ======================= REGISTRY: Curses =======================
// One REG("Name", { … }) per entry, in alphabetical order. Slots and their arguments: see reg/core.js.
// Strange Sensitivity (>= 0 PP, so always while the Curse is on): "The following Non-Erotic Body Parts gain Alternate Pleasure
// Results if Successfully Targeted and forced to make a Sensitivity Roll": [label, PP by Result band, the clothing sections that
// cover it]; Under The Chin only by an Enclosed Helmet (an Open one doesn't count in the coverage)
const NE_PLACES = {
  Belly: ["Belly", [5, 10, 15, 20, 25], ["Stomach"]],
  Back: ["Along The Back", [10, 15, 20, 25, 30], ["Chest", "Stomach"]],
  Chin: ["Under The Chin", [15, 20, 25, 30, 35], ["Head"]]
};
const strangeOn = t => !!t && !!cOn(t, "Animalistic");
// Hyper Sensitive Body's chosen places (reg/body-f-l.js hyperPlaces) are places of the Non-Erotic zone too, with its usual PP
const nePlacesOf = t => Object.assign({}, strangeOn(t) ? NE_PLACES : null, t ? hyperPlaces(t) : null);
const strangeSens = t => Object.keys(nePlacesOf(t)).length > 0;
const nePlaceOf = (st, zone, pl) => (zone === "NE" && pl && nePlacesOf(st)[pl]) || null;
const pleasureOf = (st, zone, b, pl) => (nePlaceOf(st, zone, pl) || [0, PLEASURE[zone]])[1][b];
// its clothing penalty: the lightest of its sections (Along The Back is covered by Chest & Stomach together)
function nePlaceCloth(c, pl, st) {
  const L = nePlacesOf(st || ST)[pl][2].map(s => {
    const x = c.cov.parts[s];
    if (!x || !x.covered || !x.top) return { v: 0, txt: "Exposed" };
    if (x.top.armor) return { v: 0, txt: "Armor (" + x.top.name + "): immune to Lewd", armor: true };
    if (pl === "Chin") return { v: 0, txt: "Exposed (Enclosed Helmet only)" };
    return { v: LAYER_SEN[x.top.layer] || 0, txt: x.top.layer + " (" + x.top.name + ")" };
  });
  return L.find(x => x.txt.startsWith("Exposed")) || L.find(x => !x.armor) || L[0];
}
// the place picker beside the Non-Erotic zone (path: roll.vsNe for the attacker, roll.nePl for one's own Sensitivity Roll)
const nePlaceSel = (t, path, v) =>
  strangeSens(t)
    ? `<div><label>Non-Erotic place</label>${sel(path, [["", "Another place"]].concat(Object.entries(nePlacesOf(t)).map(([k, x]) => [k, x[0]])), v || "")}</div>`
    : "";
REG("Animalistic", {
  // Beast Transformation: choosing the Characteristic, gaining it, and Triggering again (beastOptions below)
  prompts: {
    beastPick() {
      const L = beastOptions();
      if (!L.length) return log("Beast Transformation", "no Bestial Characteristic left to gain");
      prompt_(
        "Beast Transformation",
        "Choose the Bestial Characteristic they gain (Permanent).",
        L.map(e => ({ label: e.n, fn: "beastGain", arg: e.key }))
      );
    },
    beastGain(key) {
      const e = BYKEY[key];
      if (!e || ST.chars.some(o => o.key === key)) return;
      ST.chars.push({ id: uid(), key, tier: 0, tier2: 0, v: e.v ? e.v[1] : 0, k: {}, c: {}, on: true });
      C = compute(ST);
      const R = ST.roll,
        keep = { sovr: R.sovr, sovrD: R.sovrD };
      R.sovr = true;
      R.sovrD = 100;
      const t = sensAs(ST, "NE", 0, "Beast Transformation");
      Object.assign(R, keep);
      log(
        "Beast Transformation",
        e.n + " gained (Permanent" + (e.t ? ": pick its type on the sheet" : "") + ") · " + t
      );
    },
    beastAgain(extra) {
      curseAct(ST, "Animalistic", { band: 100, extra: extra | 0 });
    }
  },
  order: 10,
  orders: { lewdHit: 10.04, ppChange: 10.02 },
  // Breeder (1000 PP): Stage 1 Penetration means Mindbreak
  lewdHit(st, o, p) {
    if (p.type !== "VIO" || !bcS(o).breeder) return;
    const h = holeFor(p.zone);
    if ((h === "Pussy" || h === "Cock") && (st.pen[h] | 0) >= 1) {
      statusOn(st, "Mindbreak");
      return " · Animalistic (Breeder): Mindbreak";
    }
  },
  // thresholds as PP rises; "Even after a Successful Resistance Roll, the Character will have to make an Additional Resistance Roll
  // to prevent the Effect from Triggering for Every +200 PP above the Minimum Pleasure Threshold of the Effect" (each +200 crossed);
  // Mating Season (300): PP can't fall below 300
  ppChange(st, o, was, p) {
    if (p > was)
      [0, 50, 100, 300, 600, 1000].forEach(b => {
        if (b <= 0) return;
        for (let m = b; m <= p; m += 200)
          if (was < m && !(bcS(o).bands || {})[b]) curseAct(st, "Animalistic", { band: b, extra: m > b ? m - b : 0 });
          // "After their first Bestial Characteristic, it can be Triggered again if transforming into a Beast is something the
          // Character deeply wants. Every Additional +200 PP above 100 PP can cause the Effect to Trigger"
          else if (was < m && b === 100 && m > b)
            st.prompts.push({
              id: uid(),
              title: "Animalistic: Beast Transformation",
              text: m + " PP reached: it can Trigger again if they deeply want to become a Beast.",
              btns: [
                { label: "Let it Trigger", fn: "beastAgain", arg: m - b },
                { label: "No", fn: "none" }
              ]
            });
      });
    if ((bcS(o).bands || {})[300] && !bcS(o).seasonOff && st.cur.pp < 300) {
      st.cur.pp = 300;
      st.cur._pp = 300;
    }
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if (S.bands) return "thresholds: " + Object.keys(S.bands).join(", ") + " PP";
  },
  curse: {
    can: (st, o, c) => c.band !== undefined,
    on: (st, o, c) => {
      const S = bcS(o);
      (S.bands = S.bands || {})[c.band] = 1;
      if (c.band === 100)
        st.prompts.push({
          id: uid(),
          title: "Animalistic: Beast Transformation",
          text: "Gain one Bestial Characteristic (permanent), then make a Non-Sexual Sensitivity Roll with a 100-sided die.",
          btns: [{ label: "Choose the Characteristic", fn: "beastPick", cls: "primary" }]
        });
      if (c.band === 1000) S.breeder = 1;
      return {
        0: "Strange Sensitivity",
        50: "Animal Babble: voice actions +1 AP (+2 at 300, disabled at 600)",
        100: "Beast Transformation",
        300: "Mating Season: PP can't fall below 300",
        600: "Instinctive Need (−50 Escape, Struggle vs Violate, Resistance)",
        1000: "Breeder: Stage 1 Penetration means Mindbreak"
      }[c.band];
    },
    forced: st => {
      const p = st.cur.pp;
      if (p < 50) {
        bcFx(st, "Animalistic: Non-Erotic ×2", {
          turns: 1,
          flags: { neX: 2 },
          note: "Pleasure doubled for Non-Erotic body parts"
        });
        return "Non-Erotic Pleasure ×2 for 1 turn";
      }
      if (p < 100) {
        st.cur.ap = Math.max(0, st.cur.ap - 1);
        return "wastes 1 AP making an animal noise";
      }
      if (p < 300) {
        bcFx(st, "Animalistic: Lewd auto-hit", {
          turns: 1,
          flags: { lewdOpen: 1 },
          note: "Lewd Rolls against them succeed automatically"
        });
        return "Lewd Rolls against them auto-succeed for 1 turn";
      }
      if (p < 600) {
        st.cur.ap = Math.max(0, st.cur.ap - 1);
        return "wastes 1 AP masturbating · " + sensAs(st, genZone(st), 0, "Animalistic");
      }
      if (p < 1000) {
        bcFx(st, "Animalistic: Exposed", { turns: 1, mods: { EVA: -50, BAR: -50, SHD: -50, CHA: -50 } });
        return "−50 Evasion / Barrier / Shield for 1 turn";
      }
      statusOn(st, "Mindbreak");
      return "Mindbreak";
    }
  }
});
// Beast Transformation: "They will gain One Bestial Characteristic … forced to make a Non-Sexual Sensitivity Roll with a 100 Sided
// Dice. Once the transformation has happened, it is Permanent." The ones they lack and qualify for (reqCheck), one button each
const beastOptions = () =>
  E.filter(e => e.b === "Body" && e.s === "Bestial" && !ST.chars.some(o => o.key === e.key) && !reqCheck(e).length);
REG("Attraction", {
  order: 10,
  orders: { turnStart: 10.11 },
  // alone (no one Near) builds it up; becoming Near triggers it
  turnStart(st, o, notes) {
    if (!nearOf(st).length) bcS(o).alone = (bcS(o).alone | 0) + 1;
    else if (bcS(o).alone) {
      const x = curseAct(st, "Attraction", { near: 1 });
      if (x) notes.push(x);
    }
  },
  curse: {
    can: (st, o, c) => c.near,
    on: (st, o) => {
      const n = Math.min(5, bcS(o).alone | 0);
      bcS(o).alone = 0;
      let t = n ? sensAs(st, "NE", -10, "Attraction", n) : "";
      if (hasName(st, "Mutual Feelings")) {
        const v = boosted(st, "Mutual Feelings") ? -10 : -5;
        TABS.filter(
          x =>
            x !== st &&
            !isAlly(x, st) &&
            rangeBetween(st, x) !== "Near" &&
            !TABS.some(y => y !== x && !isAlly(y, x) && rangeBetween(x, y) === "Near")
        ).forEach(x =>
          addEffect(x, { name: "Mutual Feelings", src: tabName(st), unique: 1, turns: 1, mods: { OFF: v, REACT: v } })
        );
        t += " · Mutual Feelings: " + v + " to Far / Distant opponents";
      }
      return t;
    },
    // Near someone now: resisted, it starts over the next time they are alone
    resisted: (st, o) => {
      bcS(o).alone = 0;
    },
    forced: st => {
      st.prompts.push({
        id: uid(),
        title: "Attraction (Forced)",
        text: "If you can change Position and are Near anyone, move Far or Distant from them.",
        btns: [{ label: "OK", fn: "none" }]
      });
      return "must move away from everyone";
    }
  },
  manual: ["Became Near after being alone", 0, 0]
});
// Egg Nuke: the Curse Egg explodes (at: the character it was thrown at, else where it lies, Near ST). AOE: everyone Near it;
// Delayed beyond 4 Turns, Omni; their body parts and equipped Items; never the Character who Birthed it nor their Items
function eggBoom(egg, at) {
  const mom = tabOf(egg.curseEgg);
  const L = (egg.omni ? TABS.slice() : at ? [at].concat(nearOf(at)) : [ST].concat(nearOf(ST))).filter(
    (t, i, a) => t !== mom && a.indexOf(t) === i
  );
  const dk = [];
  L.forEach(t => {
    const d = darkDisperse(t, "the Explosion");
    if (d) dk.push(d);
    if (!TABS.includes(t)) return; // a dispersed Shadow
    const tC = computeFor(t);
    tC.parts.forEach(p => (t.hp[p.n] = Math.max(0, tC.hpOf(p.n) - egg.nuke)));
    (t.items || [])
      .filter(x => x.eq && !x.dropped)
      .forEach(x => {
        const mx = itemProps(BYKEY[x.key], x).od;
        if (mx) x.od = Math.max(0, (x.od ?? mx) - egg.nuke);
      });
  });
  return (
    egg.nuke +
    " Spell Damage (" +
    (egg.omni ? "Omni" : "AOE") +
    ") to every body part and equipped Item of " +
    (L.map(tabName).join(", ") || "nobody") +
    (dk.length ? " · " + dk.join(" · ") : "")
  );
}
// "If their Curse Egg is crushed by anyone other than themselves, they will become docile and obedient to them for 5 Turns" (whoever
// carries the Egg now)
// [who carries it, the Egg, how to take it away]; dropped, it lies in the pile at a Position (ENC.piles, positions.js)
const eggOf = (st, ok) => {
  const id = TAB_ID(st),
    fits = x => x && x.curseEgg === id && (!ok || ok(x));
  const h = TABS.find(t => (t.items || []).some(fits));
  if (h) {
    const x = h.items.find(fits);
    return [h, x, () => (h.items = h.items.filter(y => y !== x))];
  }
  for (const g in ENC.piles || {}) {
    const w = ENC.piles[g].find(y => fits(y.o));
    if (w) return [st, w.o, () => (ENC.piles[g] = ENC.piles[g].filter(y => y !== w))];
  }
  return null;
};
function eggCrush(st, by) {
  const w = eggOf(st);
  if (!w) return "no Curse Egg";
  w[2]();
  if (by === st) return "crushed by " + tabName(st) + " themself: no Effect";
  addEffect(st, {
    name: "Docile",
    src: "Curse Egg crushed",
    unique: 1,
    turns: 5,
    flags: { docileTo: TAB_ID(by) },
    note: "Docile and obedient to " + tabName(by) + ": no Offensive Rolls against them"
  });
  return "crushed by " + tabName(by) + ": " + tabName(st) + " is docile and obedient to them for 5 turns";
}
// "Their Pussy or Ass must be Exposed for them to give Birth. Anything Covering their Pussy or Ass will be Unequipped and Dropped"
function uncoverFor(st, hole) {
  const part = hole === "Ass" ? "Ass" : "Genitalia",
    L = (st.clothes || []).filter(c => c.eq !== false && c.parts && c.parts[part]);
  L.forEach(c => (c.eq = false));
  return L.map(c => c.name).join(", ");
}
// Breedgasm: birth of the Curse Egg (Egg Nuke: it explodes; the Explosive Categorization)
function breedBirth(st, o) {
  const S = bcS(o);
  const nuke = hasName(st, "Egg Nuke");
  const dmg = 40 * (S.delays | 0) * (nuke && boosted(st, "Egg Nuke") ? 2 : 1);
  S.preg = 0;
  o.v = 0;
  const off = uncoverFor(st, S.hole);
  if (inBattleOf(st)) st.cur.ap = 0; // "The act of Birthing a Curse Egg will take up their Entire Turn if done during Battle"
  statusOn(st, "Ahegao");
  st.temps = st.temps.filter(t => t.name !== "Breedgasm: holding back");
  giveItem(
    st,
    "Something of Note",
    "Curse Egg" + (nuke ? " (Egg Nuke: " + dmg + " Spell Damage, " + ((S.delays | 0) > 4 ? "Omni" : "AOE") + ")" : ""),
    {
      eq: false,
      dropped: true,
      curseEgg: TAB_ID(st),
      nuke: nuke ? dmg : 0,
      omni: nuke && (S.delays | 0) > 4 ? 1 : 0,
      ...(nuke ? { explosive: 1 } : {}) // Egg Nuke: the Explosive Categorization
    }
  );
  return "gives birth to a Curse Egg (dropped Near them) · Ahegao" + (off ? " · dropped: " + off : "");
}
REG("Breedgasm", {
  order: 10,
  orders: { turnStart: 10.13, semen: 10.08, pregBlock: 10.01 },
  // "Upon having their Womb or Ass filled with Semen, they will make a Resistance Roll against the Curse instead of Impregnation"
  semen(st, o, hole, A, guard) {
    if (!guard && ((hole === "Ass" && (st.pen.Ass | 0) >= 5) || (hole === "Pussy" && (st.pen.Pussy | 0) > 0)))
      return curseAct(st, "Breedgasm", { hole });
  },
  // Presenting (its Forced Activation): Resistance Rolls against Breedgasm are Disabled
  resistCurse(st, o, row) {
    if (row === o && fxNamed(st, "Breedgasm: Presenting"))
      return { ok: false, total: 0, txt: "Resistance disabled (Presenting)" };
  },
  // "They cannot be Impregnated again until they have given Birth"; and its Resistance Roll replaces Impregnation
  pregBlock(st, o) {
    if (bcS(o).preg) return "Pseudo-Pregnant with a Curse Egg";
    if ((o.str | 0) > 0) return "Breedgasm: the Resistance Roll against the Curse replaces Impregnation";
  },
  // the Curse Egg grows for 10 turns, then the birth (or Struggle to delay it)
  turnStart(st, o, notes) {
    if (!bcS(o).preg) return;
    o.v = (o.v | 0) + 1;
    if (o.v >= 10) {
      st.prompts.push({
        id: uid(),
        title: "Breedgasm: giving birth",
        text:
          "Turn " +
          o.v +
          ": give birth now, or roll Struggle against " +
          o.str +
          " to delay (penalties grow by −5 per turn).",
        btns: [
          { label: "Give birth", fn: "breedBirth", cls: "primary" },
          { label: "Roll Struggle to delay", fn: "breedDelay" }
        ]
      });
    } else notes.push("Breedgasm: Curse Egg growing (turn " + o.v + "/10)");
  },
  prompts: {
    breedBirth() {
      const o = bcRec(ST, "Breedgasm");
      if (o) log("Breedgasm", breedBirth(ST, o));
    },
    breedDelay() {
      const o = bcRec(ST, "Breedgasm");
      if (!o) return;
      const ok = rollCheck(ST, "STR", o.str, "Breedgasm (delay)");
      if (ok) {
        bcS(o).delays = (bcS(o).delays | 0) + 1;
        const e = fxNamed(ST, "Breedgasm: holding back");
        if (e)
          ((e.mods.OFF = (e.mods.OFF | 0) - 5),
            (e.mods.EVA = (e.mods.EVA | 0) - 5),
            (e.mods.ESC = (e.mods.ESC | 0) - 5),
            (e.mods.STR = (e.mods.STR | 0) - 5));
        else
          addEffect(ST, {
            name: "Breedgasm: holding back",
            src: "Breedgasm",
            mods: { OFF: -5, EVA: -5, ESC: -5, STR: -5 }
          });
        log("Breedgasm", "Birth delayed (" + bcS(o).delays + ")");
      } else log("Breedgasm", breedBirth(ST, o));
    }
  },
  rowUI(st) {
    if (eggOf(st, x => x.nuke))
      return `<button class="sm danger" data-a="bcNuke" style="margin-top:4px">Curse Egg explodes</button>`;
    if (eggOf(st))
      return `<div class="flex small" style="margin-top:4px">${sel(
        "",
        TABS.map(t => [TAB_ID(t), tabName(t)]),
        TAB_ID(TABS.find(t => t !== st) || st),
        'data-in="crusher" aria-label="Who crushes it" style="width:auto"'
      )}<button class="sm" data-a="bcCrush">Crushes the Curse Egg</button></div>`;
  },
  // Docile and obedient: no Offensive Rolls against the one who crushed the Curse Egg
  always: {
    block(st) {
      const e = fxFlag(st, "docileTo"),
        R = st.roll;
      if (!e || !rollTargets().some(t => t !== st && TAB_ID(t) === e.flags.docileTo)) return;
      const k = R.type.startsWith("SR:") ? R.srRoll || (SR[R.type.slice(3)] || {}).roll : R.type;
      if (OFFR.includes(k) || /^SPELL/.test(k || ""))
        return ["Curse Egg crushed", "docile and obedient to " + tabName(tabOf(e.flags.docileTo))];
    }
  },
  rowStatus(st, o) {
    if ((o.s || {}).preg) return "Curse Egg: turn " + (o.v | 0) + "/10";
  },
  actions: {
    bcCrush(el) {
      const s = el.parentNode && el.parentNode.querySelector('[data-in="crusher"]');
      log("Curse Egg", eggCrush(ST, tabOf(s && s.value) || ST));
      commit();
    },
    bcNuke() {
      const w = eggOf(ST, x => x.nuke);
      if (!w) return;
      w[2]();
      log("Egg Nuke", eggBoom(w[1], null));
      commit();
    }
  },
  curse: {
    on: (st, o, c) => {
      const S = bcS(o);
      if (S.preg) return "already carrying a Curse Egg";
      S.preg = 1;
      S.hole = c && c.hole === "Ass" ? "Ass" : "Pussy";
      S.delays = 0;
      o.v = 0;
      return "Pseudo-Pregnant with a Curse Egg (10 turns, −2 per turn)";
    },
    forced: (st, o) => {
      const S = bcS(o);
      // "Will Immediately give Birth if their Pussy or Ass is Exposed"
      if (S.preg)
        return isExposed(st, S.hole === "Ass" ? "Ass" : "Genitalia")
          ? breedBirth(st, o)
          : "no birth yet: their " + (S.hole || "Pussy") + " is Covered";
      const off = uncoverFor(st, st.id.genitals === "Cock" ? "Ass" : "Pussy");
      st.cur.ap = 0;
      disFx(
        st,
        "Breedgasm: Presenting",
        ["STR"],
        "Wastes the turn spreading themselves; Struggle and Resistance against Breedgasm disabled"
      );
      return (
        "wastes their turn exposing themselves" +
        (off ? " (" + off + " unequipped)" : "") +
        "; Struggle and Resistance against Breedgasm disabled 1 turn"
      );
    }
  },
  manual: ["Impregnated", 1, 0]
});
REG("Chained", {
  order: 10,
  orders: { turnStart: 10.16, sensResult: 10.04, lewdHit: 10.02 },
  // a kiss from an opponent chains them; an Orgasm from that partner (or their Defeat) cancels it
  lewdHit(st, o, p, A) {
    if (p.type === "LEW" && p.zone === "O" && A) {
      const c = curseAct(st, "Chained", { by: p.fromId });
      if (c) return " · " + c;
    }
  },
  sensResult(st, o, total, chart, label) {
    const A = fromLabel(label);
    if (isOrgasm(total, chart) && A && bcS(o).by === TAB_ID(A)) {
      delete bcS(o).by;
      const e = fxNamed(st, "Chained");
      if (e) removeEffect(st, e.id);
      return "Chained cancelled";
    }
  },
  turnStart(st, o, notes) {
    if (!bcS(o).by) return;
    const by = tabOf(bcS(o).by);
    if (!by || defeatedNow(by)) {
      delete bcS(o).by;
      const e = fxNamed(st, "Chained");
      if (e) removeEffect(st, e.id);
      notes.push("Chained cancelled (Defeated)");
    }
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if (S.by) return "Chained to " + tabName(tabOf(S.by) || { id: { name: "?" } });
  },
  curse: {
    can: (st, o) => !bcS(o).by,
    on: (st, o, c) => {
      bcS(o).by = c.by;
      addEffect(st, {
        name: "Chained",
        src: tabName(tabOf(c.by) || st),
        unique: 1,
        flags: { chainedTo: c.by },
        note:
          "Must stay Near " +
          tabName(tabOf(c.by) || st) +
          " (cancelled when they make you Orgasm / Ejaculate or are Defeated)"
      });
      return "Chained to " + tabName(tabOf(c.by) || st);
    },
    forced: st => {
      bcFx(st, "Chained: Open Mouth", {
        turns: 1,
        flags: { oralOpen: 1 },
        note: "Can't defend against Lewd Rolls on the Mouth"
      });
      return "can't defend Lewd Rolls against their Mouth for 1 turn";
    }
  },
  manual: ["Kissed by…", 1, 0]
});
// [button label, needs a "who" picker, needs text]
REG("Command", {
  order: 10,
  orders: { turnStart: 10.15 },
  // every turn under an Order: a Resistance Roll; three successes in a row cancel it (5-turn cooldown)
  turnStart(st, o, notes) {
    const S = bcS(o);
    if (!S.cmd) return;
    if (possessImmune(st, "Command")) return notes.push("Command: no effect (" + possessImmune(st, "Command") + ")");
    const by = tabOf(S.cmd.by);
    if (!by || defeatedNow(by)) {
      delete S.cmd;
      S.cd = st.cur.turn + 5;
      notes.push("Command cancelled (the orderer is gone)");
      return;
    }
    // Codependency: −10 per success against future Commands, until one fails; Spiral Pupils on the orderer: the Resistance Roll halved
    const cd = hasName(st, "Codependency") ? S.codep | 0 : 0;
    let r = curseResist(st, o, -cd);
    if (spiralOn(by, st)) {
      const h = fl(r.total / 2);
      r = {
        ok: h >= o.str,
        total: h,
        txt:
          "Resistance " +
          r.total +
          " halved to " +
          h +
          " (Spiral Pupils) vs " +
          o.str +
          (h >= o.str ? ": resisted" : ": failed")
      };
    }
    if (hasName(st, "Codependency")) {
      if (r.ok) S.codep = cd + 10;
      else delete S.codep;
    }
    if (r.ok) {
      S.cmd.succ++;
      const sl = slavePunish(st, "Command");
      if (S.cmd.succ >= 3) {
        delete S.cmd;
        S.cd = st.cur.turn + 5;
        notes.push("Command: " + r.txt + " · third success, cancelled (5-turn cooldown)" + sl);
      } else notes.push("Command: " + r.txt + " (" + S.cmd.succ + "/3)" + sl);
    } else {
      S.cmd.succ = 0;
      notes.push("Command: " + r.txt + " · follows the Order" + (S.cmd.order ? ": " + S.cmd.order : ""));
    }
  },
  // "The Character who Ordered them … willingly Cancels it"
  rowUI(st, o) {
    if ((o.s || {}).cmd)
      return `<button class="sm" data-a="cmdCancel" style="margin-top:4px">The Order is cancelled by whoever gave it</button>`;
  },
  actions: {
    cmdCancel() {
      const o = ST.bc.find(x => BYKEY[x.key] && BYKEY[x.key].n === "Command" && (x.s || {}).cmd);
      if (!o) return;
      delete o.s.cmd;
      o.s.cd = ST.cur.turn + 5;
      log("Command", "The Order is cancelled (5-turn cooldown)");
      commit();
    }
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if (S.cmd) return "Order" + (S.cmd.order ? ": " + S.cmd.order : "") + " · " + S.cmd.succ + "/3 Resistances";
  },
  curse: {
    spoken: 1,
    can: (st, o) => !(bcS(o).cd > st.cur.turn),
    on: (st, o, c) => {
      bcS(o).cmd = { by: c.by, succ: (bcS(o).cmd || {}).succ | 0, order: c.order || "" };
      return "must follow the Order" + (c.order ? ": " + c.order : "");
    },
    forced: (st, o) => {
      const S = bcS(o);
      if (S.cmd) {
        S.cmd.succ = 0;
        return "successful Resistances needed reset to 3";
      }
      S.cd = 0;
      return "announces the Command Curse: can be given an Order now";
    }
  },
  manual: ["Given an Order", 1, 1]
});
REG("Cumdiction", {
  order: 10,
  orders: { semen: 10.05, ejac: 10.01 },
  semen(st, o, hole, A, guard) {
    if (!guard) return curseAct(st, "Cumdiction", {});
  },
  ejac(st) {
    return curseAct(st, "Cumdiction", { ejac: 1 });
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if (S.stack) return "next Resistance " + -10 * S.stack;
  },
  curse: {
    mod: (st, o) => -10 * (bcS(o).stack | 0),
    resisted: (st, o) => {
      bcS(o).stack = (bcS(o).stack | 0) + 1;
      return "next Resistance " + -10 * bcS(o).stack;
    },
    on: (st, o, c) => {
      bcS(o).stack = 0;
      const k = c.ejac ? "Ejaculation" : "Semen";
      addEffect(st, {
        name: "Cumdiction: " + k + " Addiction",
        src: "Cumdiction",
        unique: 1,
        flags: c.ejac ? { battleOnly: 1 } : { oralSens: 1, battleOnly: 1 },
        note:
          k === "Semen"
            ? "Only actions that taste Semen; Lewd / Violate against them force Oral Sensitivity Rolls"
            : "Only actions that lead to Ejaculation"
      });
      return k + " Addiction";
    },
    forced: st => {
      disFx(st, "Cumdiction (Forced)", ["STR"], "Struggle (orifices and Cock) disabled");
      return "Struggle disabled 1 turn";
    }
  },
  manual: ["Semen / Ejaculation", 0, 0]
});
// an Impregnation that went through: Mindbreak for whoever of the two Deep Focus had taken hold of
const focusBreak = (t, A) =>
  [t, A]
    .filter((x, i, L) => x && L.indexOf(x) === i)
    .map(x => {
      const o = cOn(x, "Deep Focus");
      if (!o || !bcS(o).focus) return "";
      delete bcS(o).focus;
      statusOn(x, "Mindbreak");
      return " · Deep Focus: " + tabName(x) + " is inflicted with Mindbreak";
    })
    .join("");
REG("Deep Focus", {
  order: 10,
  orders: { semen: 10.07 },
  semen(st, o, hole, A, guard) {
    if (!guard && hole === "Pussy") return curseAct(st, "Deep Focus", {});
  },
  cum(st, o, hole) {
    if (hole === "Pussy") return curseAct(st, "Deep Focus", { cock: 1 });
  },
  curse: {
    // focus: if this Impregnates them (or whoever they Ejaculated inside), Mindbreak (impregnate, actions-sens.js)
    on: (st, o, c) => {
      bcS(o).focus = 1;
      return (
        sensAs(st, c.cock ? "CK" : "P", -10, "Deep Focus") + (c.cock ? " (after a creampie)" : " (before Impregnation)")
      );
    },
    resisted: (st, o) => {
      delete bcS(o).focus;
    },
    forced: st => {
      bcFx(st, "Deep Focus (Forced)", {
        turns: 1,
        flags: { impNoRes: 1 },
        note: "Resistance against Impregnation disabled for them and anyone they ejaculate into"
      });
      return "Impregnation Resistance disabled 1 turn";
    }
  },
  manual: ["About to be Impregnated", 0, 0]
});
REG("Forlorn", {
  order: 10,
  orders: { turnStart: 10.17, bound: 10.02 },
  // fully Bound: penalties from Sensitivity Rolls are doubled
  bound(st) {
    const f = curseAct(st, "Forlorn");
    if (f) return " · " + f;
  },
  sensPenalty(st, o, mods) {
    if (mods && bcS(o).on && allLimbsBound(st))
      return Object.fromEntries(Object.entries(mods).map(([k, v]) => [k, v * 2]));
  },
  turnStart(st, o, notes) {
    if (allLimbsBound(st)) {
      const x = curseAct(st, "Forlorn");
      if (x) notes.push(x);
    } else bcS(o).on = 0;
  },
  curse: {
    can: (st, o) => allLimbsBound(st) && bcS(o).turn !== st.cur.turn,
    on: (st, o) => {
      bcS(o).turn = st.cur.turn;
      bcS(o).on = 1;
      return "Sensitivity penalties doubled while fully Bound";
    },
    resisted: (st, o) => {
      bcS(o).turn = st.cur.turn;
      bcS(o).on = 0;
    },
    forced: st => {
      disFx(st, "Forlorn (Forced)", ["ESC"], "Escape disabled");
      return "Escape disabled 1 turn";
    }
  },
  manual: ["All limbs Bound", 0, 0]
});
// Futafication: "All Clit and Balls Characteristics Temporarily Removed in exchange for gaining a Main Pussy and Cock Characteristic":
// the Clit and Balls ones are switched off (o.futaOff "in"), the Main they lack is given (o.futa: the plain one, or the one picked on
// the Curse's row, s.main). Reverted, the given Main goes and what was added for the other genitals waits switched off (futaOff "out")
const FUTA_MAIN = { Cock: "Just Right", Pussy: "Nicely Lubricated" };
const futaGives = (st, o) => {
  const g = bcS(o).prev || st.id.genitals;
  return ["Cock", "Pussy"].filter(
    G =>
      g !== G &&
      g !== "Both" &&
      !st.chars.some(
        x => !x.futa && x.on !== false && BYKEY[x.key] && BYKEY[x.key].g === G && BYKEY[x.key].s === "Main"
      )
  );
};
const futaMainOf = (o, G) =>
  E.find(e => e.b === "Body" && e.g === G && e.s === "Main" && e.n === ((bcS(o).main || {})[G] || FUTA_MAIN[G]));
function futaOn(st, o) {
  const S = bcS(o),
    off = [],
    got = [];
  S.prev = st.id.genitals;
  S.pos = st.cur.pp > 0 ? 1 : 0;
  st.id.genitals = "Both";
  st.chars.forEach(x => {
    const e = BYKEY[x.key];
    if (!e || e.b !== "Body") return;
    if (x.futaOff === "out") {
      x.on = true;
      delete x.futaOff;
    } else if ((e.g === "Clit" || e.g === "Balls") && x.on !== false) {
      x.on = false;
      x.futaOff = "in";
      off.push(e.n);
    }
  });
  futaGives(st, o).forEach(G => {
    const e = futaMainOf(o, G);
    st.chars.push({
      id: uid(),
      key: e.key,
      tier: 0,
      tier2: 0,
      v: 0,
      k: {},
      c: {},
      on: true,
      free: 1,
      by: "Futafication",
      futa: 1
    });
    got.push(e.n + " (Main " + G + ")");
  });
  return (
    (got.length ? " · gained: " + got.join(", ") : "") + (off.length ? " · removed until then: " + off.join(", ") : "")
  );
}
function futaOff(st, o) {
  const S = bcS(o);
  if (!S.prev) return false;
  st.id.genitals = S.prev;
  delete S.prev;
  delete S.pos;
  st.chars = st.chars.filter(x => !x.futa);
  st.chars.forEach(x => {
    const e = BYKEY[x.key];
    if (!e || e.b !== "Body") return;
    if (x.futaOff === "in") {
      x.on = true;
      delete x.futaOff;
    } else if (x.on !== false && GEN_GATE[e.g] && !GEN_GATE[e.g].includes(st.id.genitals)) {
      x.on = false;
      x.futaOff = "out";
    }
  });
  return true;
}
REG("Futafication", {
  order: 10,
  orders: { turnStart: 10.2, pp100: 10.01 },
  // every 100 PP earned
  pp100(st) {
    curseAct(st, "Futafication");
  },
  // "The Effects are Reverted upon reaching 0 PP": as soon as they are back at 0 after having had some
  sync(st, o) {
    const S = bcS(o);
    if (!S.prev) return;
    if (st.cur.pp > 0) S.pos = 1;
    else if (S.pos && futaOff(st, o))
      (st.log = st.log || []).unshift({
        title: "Curse: Futafication",
        body: "Reverted at 0 PP: Genitals " + st.id.genitals,
        turn: st.cur.turn,
        t: Date.now()
      });
  },
  turnStart(st, o, notes) {
    if (st.cur.pp <= 0 && futaOff(st, o)) notes.push("Futafication reverted at 0 PP");
  },
  // which Main Characteristic it gives (the plain one unless picked)
  rowUI(st, o, i) {
    const L = futaGives(st, o);
    return (
      L.map(
        G =>
          `<label class="inline small" style="margin-top:4px">Main ${G} it gives ${sel(
            `bc.${i}.s.main.${G}`,
            E.filter(e => e.b === "Body" && e.g === G && e.s === "Main").map(e => [e.n, e.n]),
            (bcS(o).main || {})[G] || FUTA_MAIN[G],
            'style="width:auto"'
          )}</label>`
      ).join("") + (bcS(o).prev ? `<div class="tiny muted">Active: Pussy and Cock until 0 PP.</div>` : "")
    );
  },
  curse: {
    can: st => !(hasName(st, "Preserved Form") && bOn(st, "Figuration")) && !figOn(st), // Figuration: no Cock can be given
    on: (st, o) => {
      if (st.id.genitals === "Both") return "already Futa";
      return (
        "Pussy and Cock until 0 PP" +
        futaOn(st, o) +
        (hasName(st, "Cocky Bitch") ? " (Cocky Bitch: choose Cock and Balls Characteristics on the Build page)" : "")
      );
    },
    forced: st => {
      st.cur.pp = Math.min(computeFor(st).ppMax, st.cur.pp + 100);
      return "+100 PP";
    }
  },
  manual: ["+100 PP", 0, 0]
});
REG("Gaze", {
  order: 10,
  orders: { turnStart: 10.14, targeted: 10.02 },
  // each new opponent who targets them with Lewd / Violate / Curse (or their clothing) in battle queues a trigger for their turn
  targeted(st, o, P, A) {
    if (!(["LEW", "VIO", "CUR"].includes(P.type) || P.cloth) || !inBattleOf(st)) return;
    const S = bcS(o);
    S.by = S.by || [];
    if (!S.by.includes(TAB_ID(A))) {
      S.by.push(TAB_ID(A));
      S.queue = (S.queue | 0) + 1;
    }
  },
  turnStart(st, o, notes) {
    const S = bcS(o);
    if (S.queue) {
      const x = curseAct(st, "Gaze", { n: S.queue });
      if (x) notes.push(x);
      S.queue = 0;
    }
    if (S.turns > 0) {
      notes.push("Gaze: " + sensAs(st, genZone(st), -10, "Gaze", S.n || 1));
      S.turns--;
    }
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if (S.turns) return "Gaze: " + S.turns + " turns left";
  },
  battleEnd(st, o) {
    const S = bcS(o);
    delete S.by;
    delete S.queue;
    delete S.turns;
  }, // once per character per battle
  curse: {
    on: (st, o, c) => {
      const S = bcS(o);
      S.turns = 5;
      S.n = Math.min(5, c.n || 1);
      return S.n + " " + ZONENAME[genZone(st)] + " Sensitivity Roll(s) at −10 every turn for 5 turns";
    },
    resisted: (st, o, c) => {
      if (!hasName(st, "Overflowing Confidence")) return;
      const m = [2, 3, 4, 5, 6][Math.min(5, c.n || 1) - 1] * (boosted(st, "Overflowing Confidence") ? 2 : 1);
      addEffect(st, { name: "Overflowing Confidence", src: "Gaze", unique: 1, turns: 5, mods: { "MR*": m } });
      return "Overflowing Confidence: MR ×" + m + " for 5 turns";
    },
    forced: st => sensAs(st, genZone(st), -10, "Gaze")
  },
  manual: ["Looked at lustfully (outside battle)", 0, 0]
});
REG("Glow", {
  order: 10,
  orders: { battleStart: 10.02 },
  battleStart(st) {
    return curseAct(st, "Glow");
  },
  curse: {
    on: st => {
      addEffect(st, {
        name: "Glow",
        src: "Glow",
        unique: 1,
        flags: { glow: 1 },
        note: "Curses show through clothing; Stealth, Invisibility, False Doll and Afterimage can't be used"
      });
      unhide(st);
      return "Curses glow through clothing; can't hide";
    }
  },
  manual: ["Battle start (roll)", 0, 0]
});
REG("Inferiority", {
  order: 10,
  orders: { turnStart: 10.21, sensResult: 10.03, diceVs: 10, targeted: 10.05 },
  // opponents it fears: their Offensive dice one size down
  diceVs(st, o, a, key, t, dice) {
    if (!t || !OFFR.includes(key) || a[1] || !(bcS(o).vs || {})[TAB_ID(t)]) return a;
    const d = [200, 100, 75, 50, 25, 10].find(x => x < dice) || 0;
    return [d, "Inferiority vs " + tabName(t) + ": " + (d ? "d" + d : "Disabled")];
  },
  // an Orgasm caused by an opponent; Defeated opponents are forgotten
  sensResult(st, o, total, chart, label) {
    const A = fromLabel(label);
    if (isOrgasm(total, chart) && A && A !== st && !isAlly(A, st)) {
      const i = curseAct(st, "Inferiority", { by: TAB_ID(A) });
      if (i) return i;
    }
  },
  turnStart(st, o) {
    const S = bcS(o);
    if (S.vs)
      Object.keys(S.vs).forEach(id => {
        const t = tabOf(id);
        if (!t || defeatedNow(t)) delete S.vs[id];
      });
  },
  // their Evasion / Escape / Struggle against that opponent are a tier smaller too
  targeted(st, o, P, A) {
    if (!A || !(bcS(o).vs || {})[TAB_ID(A)]) return;
    const D = computeFor(st).dice,
      dn = d => [200, 100, 75, 50, 25, 10].find(x => x < d) || 0;
    P.defDice = Object.assign({}, P.defDice);
    ["EVA", "ESC", "STR"].forEach(k => {
      if (D[k] && P.defDice[k] == null) P.defDice[k] = dn(D[k]);
    });
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if (S.vs)
      return (
        "vs " +
        Object.keys(S.vs)
          .map(id => tabName(tabOf(id) || { id: { name: "?" } }))
          .join(", ")
      );
  },
  curse: {
    can: (st, o, c) => c.by && !(bcS(o).vs || {})[c.by],
    on: (st, o, c) => {
      if (!c.by || !tabOf(c.by) || tabOf(c.by) === st) return "needs the Opponent who triggered it";
      (bcS(o).vs = bcS(o).vs || {})[c.by] = 1;
      return "dice one tier smaller against " + tabName(tabOf(c.by) || st) + " until they are Defeated";
    }
  },
  manual: ["Forced Orgasm by…", 1, 0]
});
REG("Lactation", {
  order: 10,
  // "Her Breasts will continuously Lactate for as long as this Curse is branded on them": from the moment it is, in or out of battle,
  // until it is gone (its cause is taken off the Status Effect)
  always: {
    sync(st) {
      const s = (st.status || []).find(x => x.name === "Lactating"),
        has = !!s && (s.causes || []).includes("Lactation"),
        on = !!cOn(st, "Lactation");
      if (on && !has) lactCause(st, "Lactation");
      else if (!on && has) {
        s.causes = s.causes.filter(x => x !== "Lactation");
        if (!s.causes.length) st.status = st.status.filter(x => x !== s);
      }
    }
  },
  curse: {
    noRoll: 1,
    on: st => {
      lactCause(st, "Lactation");
      return "Lactating";
    },
    forced: st => sensAs(st, "B", 0, "Lactation")
  }
});
REG("Lesser", {
  boostScale(st) {
    if (boosted(st, "Rebellious Brat")) return (k, v) => v * 2;
  },
  order: 10,
  always: {
    battleEnd(st) {
      st.bc.forEach(o => {
        if (BYKEY[o.key].n === "Lesser") delete (o.c || {})["Forced Activation (−2 RES this battle)"];
      });
    }
  },
  // Rebellious Brat: a successful Resistance Roll gives a permanent +1 Resistance (its counter), a failed one costs 2
  curse: {
    can: (st, o) => bcS(o).turn !== st.cur.turn,
    on: (st, o) => {
      bcS(o).turn = st.cur.turn;
      const n = hasName(st, "Rebellious Brat") ? 2 : 1;
      o.v = (o.v | 0) + n;
      return "agrees · permanent −" + n + " Resistance (total −" + o.v + ")" + (n > 1 ? " (Rebellious Brat)" : "");
    },
    resisted: (st, o) => {
      const b = st.traits.find(x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].n === "Rebellious Brat");
      if (!b) return;
      bcS(o).turn = st.cur.turn;
      b.v = (b.v | 0) + 1;
      return "Rebellious Brat: permanent +1 Resistance (total +" + b.v + ")";
    },
    forced: (st, o) => {
      (o.c = o.c || {})["Forced Activation (−2 RES this battle)"] = true;
      return "−2 Resistance until the battle ends";
    }
  },
  manual: ["Objected to someone", 0, 0]
});
// clothing Liberated made Slutty gets its own Style back (libWas)
function libBack(c) {
  if (!c || c.libWas == null) return false;
  c.style = c.libWas;
  delete c.libWas;
  return true;
}
REG("Liberated", {
  order: 10,
  // "This change can be reverted if they … have Liberated Removed"
  always: {
    sync(st) {
      if ((st.clothes || []).some(c => c.libWas != null) && !bcRec(st, "Liberated")) st.clothes.forEach(libBack);
    }
  },
  // a repair attempt on their clothing triggers it
  clothRepaired(st, o, c) {
    log("Curse: Liberated", curseAct(st, "Liberated", { cloth: c }));
  },
  curse: {
    on: (st, o, c) => {
      const k = c.cloth;
      if (k) {
        if (k.libWas == null && k.style !== "Slutty") k.libWas = k.style || "";
        k.style = "Slutty";
        return k.name + " repaired as Slutty";
      }
      return "repairs make the clothing Slutty";
    },
    resisted: (st, o, c) => {
      if (libBack(c.cloth)) return c.cloth.name + " is no longer Slutty";
    },
    forced: st => {
      const k = st.clothes.find(x => x.eq !== false && x.layer !== "Armor");
      if (!k) return "nothing to drop";
      k.eq = false;
      st.cur.ap = Math.max(0, st.cur.ap - 1);
      return "wastes AP to unequip and drop " + k.name;
    }
  },
  manual: ["Repair attempt", 0, 0]
});
// "As long as they are able to Masturbate, they will spend AP to do so": who chooses (they, or whoever forced it) picks the Body Part
// on a prompt, and the Masturbation is made (ACT.masturbate). Parts under Armor can't be
const mastZones = st =>
  ["P", "CT", "CK", "A", "B", "N"].filter(z => {
    const g = st.id.genitals;
    if (
      !zoneAvailable(st, z) ||
      ((z === "P" || z === "CT") && !["Pussy", "Both"].includes(g)) ||
      (z === "CK" && !["Cock", "Both"].includes(g))
    )
      return false;
    const cp = ZONE_PART[z];
    return !(st.clothes || []).some(
      c => c.eq !== false && c.layer === "Armor" && c.parts && c.parts[cp] && effCd(c, cp) > 0
    );
  });
function libMastAsk(st, who, title, text) {
  if (inBattleOf(st) && (st.cur.ap | 0) < 1) return "no AP left to masturbate";
  const L = mastZones(st);
  if (!L.length) return "Armor keeps them from masturbating";
  who.prompts = (who.prompts || []).filter(p => p.title !== title);
  who.prompts.push({
    id: uid(),
    title,
    text,
    btns: L.map(z => ({ label: ZONENAME[z], fn: "libMast", arg: { t: TAB_ID(st), z } }))
  });
  return who === st
    ? "must masturbate (choose the Body Part on the prompt)"
    : tabName(who) + " chooses how they masturbate";
}
REG("Libido", {
  prompts: {
    libMast(a) {
      const t = tabOf(a.t);
      if (!t) return;
      asTab(t, () => {
        ST.roll.zone = a.z;
        ACT.masturbate();
      });
    }
  },
  order: 10,
  orders: { sensResult: 10.01 },
  sensResult(st) {
    const l = curseAct(st, "Libido");
    if (l) return l;
  },
  curse: {
    can: (st, o) => bcS(o).turn !== st.cur.turn,
    on: (st, o) => {
      bcS(o).turn = st.cur.turn;
      return libMastAsk(
        st,
        st,
        "Libido",
        "They can't keep their hands off themselves: choose the Body Part to masturbate (1 AP in battle)."
      );
    },
    resisted: (st, o) => {
      bcS(o).turn = st.cur.turn;
    },
    forced: (st, o, c) =>
      libMastAsk(
        st,
        (c && tabOf(c.by)) || st,
        "Libido (Forced Activation)",
        "Choose how " + tabName(st) + " masturbates (1 AP in battle)."
      )
  },
  manual: ["After a Sensitivity Roll", 0, 0]
});
// Messaging is active (Positive Reinforcement reads it, hooks.js)
const msgActive = st => {
  const o = cOn(st, "Messaging");
  return !!(o && bcS(o).on);
};
// hidden in smoke, Invisible or in Stealth (Bael's True Invisibility sets invisible): the writing can't be read
const msgHidden = st => !!(fxFlag(st, "smoke") || fxFlag(st, "invisible") || fxFlag(st, "stealth"));
REG("Messaging", {
  order: 10,
  orders: { turnStart: 10.18, targeted: 10.03 },
  // while active, an opponent who is Near and targets them gains 1 AP (once per turn)
  targeted(st, o, P, A) {
    if (
      bcS(o).on &&
      !msgHidden(st) &&
      !isAlly(A, st) &&
      rangeBetween(A, st) === "Near" &&
      A.cur.msgTurn !== A.cur.turn
    ) {
      A.cur.msgTurn = A.cur.turn;
      A.cur.ap += 1;
      P.label += " (+1 AP from Messaging)";
    }
  },
  // triggers once a battle; covering up (no Glow) cancels it
  turnStart(st, o, notes) {
    if (!inBattleOf(st)) return;
    if (!bcS(o).used) {
      const x = curseAct(st, "Messaging");
      if (x) notes.push(x);
    } else if (bcS(o).on && ((!lewdExposed(st) && !fxFlag(st, "glow")) || msgHidden(st))) {
      bcS(o).on = 0;
      notes.push("Messaging " + (msgHidden(st) ? "hidden (smoke / invisible / stealth)" : "covered") + ": cancelled");
    }
  },
  curse: {
    can: (st, o) => !bcS(o).used && (lewdExposed(st) || fxFlag(st, "glow")),
    on: (st, o) => {
      bcS(o).used = 1;
      bcS(o).on = 1;
      return "lewd writing appears: Near opponents who target them get +1 AP";
    },
    resisted: (st, o) => {
      bcS(o).used = 1;
    },
    forced: (st, o) => {
      bcS(o).on = 1;
      return "lewd writing appears on an exposed body part";
    }
  },
  battleEnd(st, o) {
    const S = bcS(o);
    delete S.used;
    delete S.on;
  }, // once per battle
  manual: ["Exposed", 0, 0]
});
const mmBack = x => {
  x.on = true;
  delete x.mindmelt;
  delete x.mmCurse;
  delete x.mmBy;
};
REG("Mindmelt", {
  order: 10,
  orders: { sensMid: 10.01 },
  // an Orgasm: resisted (Spaced Out: the Orgasm is ignored), or damage / Mana / PP doubled and a random Trait disabled
  sensMid(st, o, total, zone, chart, label, orgasm) {
    if (!orgasm) return;
    const r = curseResist(st, o, 0);
    if (r.ok) {
      if (hasName(st, "Spaced Out")) {
        st.cur.sensMul = 0;
        st.cur.manaX = 0;
        st.cur.sensIgnore = 1;
        return "Mindmelt resisted · Spaced Out: this Orgasm is ignored";
      }
      return "Mindmelt: " + r.txt;
    }
    st.cur.sensMul = (st.cur.sensMul ?? 1) * 2;
    st.cur.manaX = (st.cur.manaX ?? 1) * 2;
    const L = st.traits.filter(x => x.on !== false && !x.copied);
    let dis = "";
    if (L.length) {
      const x = L[rnd(L.length) - 1];
      x.on = false;
      x.mindmelt = x.mmCurse = 1;
      x.mmBy = TAB_ID(fromLabel(label) || st);
      dis = " · " + BYKEY[x.key].n + " disabled (d" + L.length + ")";
    }
    return "Mindmelt: " + r.txt + " · damage, Mana and PP doubled" + dis;
  },
  // the disabled Traits come back when the battle ends; "The Effect will be Canceled if the Opponent is Defeated or Mindmelt is Removed"
  always: {
    battleEnd(st) {
      st.traits.forEach(x => {
        if (x.mindmelt) mmBack(x);
      });
    },
    sync(st) {
      const L = (st.traits || []).filter(x => x.mmCurse);
      if (!L.length) return;
      const gone = !bcRec(st, "Mindmelt");
      L.forEach(x => {
        const by = x.mmBy && tabOf(x.mmBy);
        if (gone || (by && by !== st && defeatedNow(by))) mmBack(x);
      });
    }
  },
  curse: {
    on: st => {
      const L = st.traits.filter(x => x.on !== false && !x.copied);
      if (!L.length) return "damage, Mana and PP of that Orgasm doubled";
      const x = L[rnd(L.length) - 1];
      x.on = false;
      x.mindmelt = x.mmCurse = 1;
      return "damage, Mana and PP of that Orgasm doubled · " + BYKEY[x.key].n + " disabled (d" + L.length + ")";
    },
    forced: st => sensAs(st, "NE", 0, "Mindmelt")
  },
  manual: ["Forced Orgasm (roll)", 0, 0]
});
const pherTaunt = (st, x) =>
  addEffect(x, {
    name: "Pheromone",
    src: tabName(st),
    unique: 1,
    flags: { taunt: TAB_ID(st) },
    note: "Must target " + tabName(st)
  });
REG("Pheromone", {
  order: 10,
  orders: { lewdHit: 10.05, battleStart: 10.03 },
  // while active, Lewd / Violate from a Near opponent doubles their Sensitivity
  lewdHit(st, o, p, A) {
    if (bcS(o).on && A && !isAlly(A, st) && rangeBetween(A, st) === "Near") {
      st.cur.sensMul = (st.cur.sensMul || 1) * 2;
      return " · Pheromone: Sensitivity doubled";
    }
  },
  battleStart(st) {
    return curseAct(st, "Pheromone");
  },
  // "All Near Opponents will exclusively Target them … for the Remainder of Battle": whoever comes Near later too, not who has left
  sync(st, o) {
    TABS.forEach(x => {
      if (x === st || isAlly(x, st)) return;
      const e = fxList(x).find(y => y.name === "Pheromone" && y.flags && y.flags.taunt === TAB_ID(st)),
        on = !!bcS(o).on && !o.dis && rangeBetween(st, x) === "Near";
      if (on && !e) pherTaunt(st, x);
      else if (!on && e) removeEffect(x, e.id);
    });
  },
  battleEnd(st, o) {
    delete bcS(o).on;
  }, // for the rest of that battle
  curse: {
    on: (st, o) => {
      bcS(o).on = 1;
      TABS.filter(x => x !== st && !isAlly(x, st) && rangeBetween(st, x) === "Near").forEach(x => pherTaunt(st, x));
      return "Near opponents must target them; their Lewd / Violate Sensitivity Rolls are doubled";
    },
    forced: st => {
      TABS.filter(x => x !== st && isAlly(x, st) && rangeBetween(st, x) === "Near").forEach(x =>
        addEffect(x, {
          name: "Pheromone (Forced)",
          src: tabName(st),
          turns: 1,
          flags: { taunt: TAB_ID(st) },
          note: "Must target " + tabName(st) + " with Lewd or Violate"
        })
      );
      return "Near allies must Lewd / Violate them for 1 turn";
    }
  },
  manual: ["Battle start (roll)", 0, 0]
});
const recepOn = o => !!(o.c || {}).Active;
// "Resets upon intaking Semen or Milk": inactive, and the full 10 Turns again
function recepReset(o) {
  (o.c = o.c || {}).Active = false;
  o.v = 0;
  bcS(o).t = 0;
  delete bcS(o).every;
}
// White Vampire: (amount, ÷ 5 while Receptacle is inactive) × the giver's Level or Enemy Number in HP and Mana, taken from them
function wvTake(st, A, amt, active) {
  const n = fl(((A.id.type === "Enemy" ? INVIG_CAT[A.enemy.cat] || 2 : A.lvl.level | 0 || 1) * amt) / (active ? 1 : 5));
  const sC = computeFor(st);
  st.hp["Main Body"] = Math.min(sC.maxOf("Main Body"), sC.hpOf("Main Body") + fl(n * blessedF(st, "Loved Existence")));
  st.cur.mm += n;
  const aC = computeFor(A);
  A.hp["Main Body"] = Math.max(0, aC.hpOf("Main Body") - n);
  A.cur.mm = Math.max(0, A.cur.mm - n);
  return "White Vampire: +" + n + " HP and Mana (taken from " + tabName(A) + ")";
}
REG("Receptacle", {
  boostScale(st) {
    if (boosted(st, "White Vampire")) return (k, v) => (/^(OFF|REACT)/.test(k) ? 0 : v);
  },
  order: 10,
  orders: { turnStart: 10.12, semen: 10.03 },
  // Semen resets it (White Vampire first drains the giver's HP and Mana)
  semen(st, o, hole, A) {
    const out = [];
    const was = recepOn(o);
    if (hasName(st, "White Vampire") && A) out.push(wvTake(st, A, { Oral: 25, Ass: 50, Pussy: 100 }[hole] || 10, was));
    recepReset(o);
    if (was) out.push("Receptacle reset");
    return out.join(" · ");
  },
  // intaking Milk resets it too
  // White Vampire absorbs Milk like Semen: MJ (÷ 5 while inactive) × the giver's Level or Enemy Number (mj: how much there is)
  milk(st, o, src, ingested, mj) {
    const was = recepOn(o),
      out = [];
    if (hasName(st, "White Vampire") && src)
      out.push(wvTake(st, src, mj != null ? mj : fl(computeFor(src).stats.MM / 25), was));
    if (!ingested) return out.join(" · ");
    recepReset(o);
    if (was) out.push("Receptacle reset (Milk)");
    return out.join(" · ");
  },
  // active: the penalty grows every turn; otherwise a turn counter towards its trigger
  turnStart(st, o, notes) {
    if (recepOn(o)) {
      o.v = (o.v | 0) + 1;
      const sC = computeFor(st);
      sC.parts.forEach(p => (st.hp[p.n] = Math.max(0, sC.hpOf(p.n) - o.v)));
      st.cur.mm = Math.max(0, st.cur.mm - 10 * o.v);
      notes.push("Receptacle: −" + o.v + " to rolls, −" + o.v + " HP per body part, −" + 10 * o.v + " Mana");
    } else {
      bcS(o).t = (bcS(o).t | 0) + 1;
      const x = curseAct(st, "Receptacle");
      if (x) notes.push(x);
    }
  },
  rowStatus(st, o) {
    const S = o.s || {};
    return recepOn(o) ? "active (" + (o.v | 0) + ")" : "turn " + (S.t | 0) + "/" + (S.every || 10);
  },
  curse: {
    can: (st, o) => !recepOn(o) && (bcS(o).t | 0) >= (bcS(o).every || 10),
    on: (st, o) => {
      (o.c = o.c || {}).Active = true;
      o.v = 1;
      bcS(o).t = 0;
      return "Receptacle active: penalties grow every turn until Semen or Milk";
    },
    resisted: (st, o) => {
      bcS(o).t = 0;
    },
    forced: (st, o) => {
      if (recepOn(o)) {
        o.v = (o.v | 0) * 2;
        return "penalties doubled";
      }
      // "Halve (Rounded Down) the Amount of Turns until Receptacle Activates": the turns still to go
      const t = bcS(o).t | 0;
      bcS(o).every = t + Math.max(0, fl(((bcS(o).every || 10) - t) / 2));
      return "turns until activation halved";
    }
  },
  manual: ["10 turns passed", 0, 0]
});
const mindChar = o => !!BYKEY[o.key] && BYKEY[o.key].b === "Body" && ["Mind", "Personality"].includes(BYKEY[o.key].g);
function mindKeep(st, o) {
  const S = bcS(o);
  if (!S.orig) S.orig = JSON.parse(JSON.stringify(st.chars.filter(mindChar)));
  S.rt = 0;
}
REG("Reprogram", {
  order: 10,
  orders: { rest: 10.08 },
  // "chance to revert back to their Original Mind and Personality by making a Resistance Roll against Reprogram. This can be done
  // Every 10 Turns": what they had is kept (s.orig) and the turns counted (s.rt)
  turnStart(st, o, notes) {
    const S = bcS(o);
    if (!S.orig) return;
    S.rt = (S.rt | 0) + 1;
    if (S.rt < 10) return;
    S.rt = 0;
    const r = curseResist(st, o, 0);
    if (r.ok) {
      st.chars = st.chars.filter(x => !mindChar(x)).concat(S.orig);
      delete S.orig;
      delete S.rt;
    }
    notes.push(
      "Reprogram: " +
        r.txt +
        (r.ok ? " · their original Mind and Personality are back" : " · the new Personality stays")
    );
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if (S.orig) return "reprogrammed: a Resistance Roll to revert in " + (10 - (S.rt | 0)) + " turns";
    if (S.pending) return "Mind and Personality change after the next Rest";
  },
  rest(st, o) {
    if (!bcS(o).pending) return;
    delete bcS(o).pending;
    mindKeep(st, o);
    st.prompts.push({
      id: uid(),
      title: "Reprogram",
      text: "The Rest is over: Mind and Personality Characteristics are replaced (chosen by whoever instructed it; change them on the Build page). Every 10 turns a Resistance Roll can bring the old ones back.",
      btns: [{ label: "OK", fn: "none" }]
    });
  },
  curse: {
    on: (st, o) => {
      bcS(o).pending = 1;
      return "Mind and Personality change after the next Rest";
    },
    forced: (st, o) => {
      mindKeep(st, cOn(st, "Reprogram") || o);
      st.prompts.push({
        id: uid(),
        title: "Reprogram",
        text: "Mind and Personality Characteristics are replaced now (chosen by whoever instructed it; change them on the Build page). Every 10 turns a Resistance Roll can bring the old ones back.",
        btns: [{ label: "OK", fn: "none" }]
      });
      return "Mind and Personality changed now";
    }
  },
  manual: ["Instructed to change", 1, 0]
});
// Sensitivity: Activated at the Start of Every Battle. Resisted, it does nothing that battle (its row is inert: no d100, no
// doubling), and Mana Overflow doubles their MR for the battle; outside battle its effects stand
const manaOverflowSet = (st, v) => {
  const m = recOf(st, "Mana Overflow");
  if (m) setCond(m, "Resisted", v);
};
REG("Sensitivity", {
  order: 10,
  orders: { battleStart: 10.04 },
  battleStart(st) {
    return curseAct(st, "Sensitivity");
  },
  battleEnd(st, o) {
    delete bcS(o).inert;
    manaOverflowSet(st, false);
  },
  curse: {
    on: (st, o) => {
      delete bcS(o).inert;
      return "every Sensitivity Roll on a d100; Sexual Damage, Mana Loss and PP doubled";
    },
    resisted: (st, o) => {
      bcS(o).inert = 1;
      if (!hasName(st, "Mana Overflow")) return "no effect this battle";
      manaOverflowSet(st, true);
      return "no effect this battle · Mana Overflow: MR ×2 for the battle";
    },
    forced: (st, o, c) => faSens(st, "Sensitivity", c && c.by)
  }
});
// Forced Activations the Character who Triggered them chooses (Siphoning, Vibrancy): a prompt on that character's sheet (its buttons
// call faPickRun through PROMPT_FN.faPick); without such a character (the sheet button, or themselves) the die picks as before
function faChoose(st, n, by, text, opts, extra) {
  const T = by && tabOf(by);
  if (!T || T === st || !T.prompts) return "";
  T.prompts.push({
    id: uid(),
    title: n + " (Forced Activation on " + tabName(st) + ")",
    text,
    btns: opts.map(([v, l]) => ({
      label: l,
      fn: "faPick",
      arg: Object.assign({ t: TAB_ID(st), n, by, pick: v }, extra || {})
    }))
  });
  return tabName(T) + " chooses (a prompt on their sheet)";
}
const FA_PICK = {};
// "The Character who Triggered the Forced Activation can pick One Sensitivity Roll of Any Type for them to Roll" (Sensitivity, Slave)
const sensZones = st =>
  ["O", "P", "CT", "CK", "A", "B", "N", "NE"].filter(
    z =>
      zoneAvailable(st, z) &&
      !((z === "P" || z === "CT") && !["Pussy", "Both"].includes(st.id.genitals)) &&
      !(z === "CK" && !["Cock", "Both"].includes(st.id.genitals))
  );
function faSens(st, n, by) {
  const opts = sensZones(st).map(z => [z, ZONENAME[z]]),
    t = faChoose(st, n, by, "Pick One Sensitivity Roll for " + tabName(st) + " to make", opts);
  if (t) return t;
  st.prompts.push({
    id: uid(),
    title: n + " (Forced Activation)",
    text: "Whoever triggered it picks one Sensitivity Roll of any type for them to make.",
    btns: opts.map(([v, l]) => ({ label: l, fn: "faPick", arg: { t: TAB_ID(st), n, by, pick: v } }))
  });
  return "whoever triggered it picks a Sensitivity Roll (on the prompt)";
}
FA_PICK.Sensitivity = FA_PICK.Slave = (t, o, a) => asTab(t, () => sensAs(ST, a.pick, 0, a.n + " (Forced Activation)"));
function faPickRun(a) {
  const t = a && tabOf(a.t),
    o = t && cOn(t, a.n);
  if (!o || !FA_PICK[a.n]) return;
  const r = FA_PICK[a.n](t, o, a);
  if (r)
    bcLog(
      t,
      "Curse: " + a.n,
      a.n + " (Forced Activation, chosen by " + (tabOf(a.by) ? tabName(tabOf(a.by)) : "?") + "): " + r
    );
}
// Siphoning: the Penalty given to the Character, then the Bonus to Themselves (each its own row of the table)
const SIPH_HOLES = ["Outside", "Oral", "Ass", "Pussy"],
  SIPH_PEN = ["−5 Evasion", "−5 Escape", "−5 Resistance", "−5 Struggle"],
  SIPH_BON = ["+5 Lewd", "+5 Grapple", "+5 Curse", "+5 Violate"];
FA_PICK.Siphoning = (t, o, a) =>
  a.step === 1
    ? (faChoose(
        t,
        "Siphoning",
        a.by,
        "Pick One Bonus to give Yourself",
        SIPH_BON.map((l, i) => [i, l]),
        { step: 2, pen: a.pick }
      ),
      "")
    : CURSE.Siphoning.on(t, o, { hole: SIPH_HOLES[a.pen], bonus: a.pick, by: a.by });
REG("Siphoning", {
  boostScale(st) {
    if (boosted(st, "Reverse Flow")) return (k, v) => v * 2;
  },
  order: 10,
  orders: { semen: 10.06, ejac: 10.02 },
  semen(st, o, hole, A, guard) {
    if (!guard) return curseAct(st, "Siphoning", { hole, by: TAB_ID(A) });
  },
  // a Forced Ejaculation: into the hole they're penetrating, if any
  ejac(st, o, forced) {
    if (!forced) return;
    let hole = "Outside",
      by = "";
    TABS.forEach(t =>
      Object.entries(t.penBy || {}).forEach(([h, b]) => {
        if (b && b.by === TAB_ID(st)) {
          hole = h;
          by = TAB_ID(t);
        }
      })
    );
    return curseAct(st, "Siphoning", { hole, by });
  },
  curse: {
    on: (st, o, c) => {
      const i = c.hole === "Oral" ? 1 : c.hole === "Ass" ? 2 : c.hole === "Pussy" ? 3 : 0;
      (o.k = o.k || {})[i] = ((o.k || {})[i] | 0) + 1;
      const A = tabOf(c.by);
      {
        const S = (bcS(o).sip = bcS(o).sip || {}),
          m = (S[c.by || ""] = S[c.by || ""] || {});
        m[i] = (m[i] | 0) + 1;
      }
      /* per opponent, for ending at their Defeat */ const b = ["LEW", "GRA", "CUR", "VIO"][
        c.bonus != null ? c.bonus : i
      ]; // c.bonus: a Forced Activation's own pick
      if (A) {
        const e = fxNamed(A, "Siphoning bonus (" + tabName(st) + ")");
        if (e) e.mods[b] = (e.mods[b] | 0) + 5;
        else
          addEffect(A, {
            name: "Siphoning bonus (" + tabName(st) + ")",
            src: "Siphoning",
            mods: { [b]: 5 },
            flags: { battleOnly: 1 },
            note: "Until " + tabName(st) + "'s battle ends"
          });
      }
      return SIPH_PEN[i] + (A ? " · " + tabName(A) + " +5 " + RNAME[b] : "");
    },
    // Reverse Flow: "The Draining Effects of Siphoning are Reversed whenever they make a Successful Resistance Roll against the Curse"
    resisted: (st, o, c) => {
      const r = recOf(st, "Reverse Flow");
      if (!r) return;
      const i = Math.max(0, SIPH_HOLES.indexOf(c.hole));
      (r.k = r.k || {})[i] = (r.k[i] | 0) + 1;
      if (c.by) {
        const m = ((r.rf = r.rf || {})[c.by] = r.rf[c.by] || {});
        m[i] = (m[i] | 0) + 1;
      }
      return (
        "Reverse Flow: " +
        SIPH_PEN[i].replace("−", "+") +
        (tabOf(c.by) ? " · " + tabName(tabOf(c.by)) + " " + SIPH_BON[i].replace("+", "−") : "")
      );
    },
    // "The Character who Triggered the Forced Activation can pick One Penalty to give the Character and One Bonus to Themselves"
    forced: (st, o, c) =>
      faChoose(
        st,
        "Siphoning",
        c.by,
        "Pick One Penalty to give " + tabName(st),
        SIPH_PEN.map((l, i) => [i, l]),
        { step: 1 }
      ) || CURSE.Siphoning.on(st, o, Object.assign({ hole: SIPH_HOLES[rnd(4) - 1] }, c))
  },
  battleEnd(st, o) {
    o.k = {};
    delete bcS(o).sip;
  }, // the penalties last until the battle ends
  // or until the opponent who gave them is Defeated: their share and their bonus go
  turnStart(st, o, notes) {
    const S = bcS(o).sip || {};
    for (const by of Object.keys(S)) {
      const A = by && tabOf(by);
      if (!A || !defeatedNow(A)) continue;
      for (const i in S[by]) o.k[i] = Math.max(0, (o.k[i] | 0) - S[by][i]);
      delete S[by];
      const e = fxNamed(A, "Siphoning bonus (" + tabName(st) + ")");
      if (e) removeEffect(A, e.id);
      notes.push("Siphoning: " + tabName(A) + " is Defeated, their penalties end");
    }
  },
  manual: ["Contact with Semen from…", 1, 0]
});
function slaveHurt(st, o) {
  const n = fl(o.str / 5) * (boosted(st, "Obedience Reward") ? 2 : 1);
  ["Head", "Main Body"].forEach(x => trueHit(st, x, n, "Slave"));
  return " · Slave: " + n + " True Damage to the Head and Main Body";
}
// the Curses it punishes resisting (curseAct, and Command's Resistance Roll every turn)
const SLAVE_CURSES = ["Reprogram", "Command", "Task"];
function slavePunish(st, n) {
  const o = SLAVE_CURSES.includes(n) && cOn(st, "Slave");
  return o ? slaveHurt(st, o) : "";
}
REG("Slave", {
  order: 10,
  orders: { defended: 10.03 },
  // resisting a mind-control effect hurts: Strength / 5 True Damage to the Head and Main Body (Obedience Reward: ×2)
  defended(st, o, p, k) {
    const en = (E.find(e => e.n === (p.sr || p.textSpell)) || {}).g === "Enthrallment";
    if (
      k === "RES" &&
      (en || /Command|Task|Reprogram|Trance Goggles|Brainwashing|Obedience Collar/i.test(p.label + " " + (p.sr || "")))
    ) {
      return slaveHurt(st, o);
    }
  },
  curse: { forced: (st, o, c) => faSens(st, "Slave", c && c.by) }
});
// Statistics: the number of Pregnancies written on her Main Body
function statPreg(t) {
  const o = bcRec(t, "Statistics");
  if (o) bcS(o).pregnancies = (bcS(o).pregnancies | 0) + 1;
}
REG("Statistics", {
  order: 10,
  orders: { sensResult: 10.02, lewdHit: 10.01, semen: 10.02 },
  // counts kisses, sex by hole, Orgasms and creampies (shown on the row)
  lewdHit(st, o, p) {
    const S = bcS(o);
    if (p.type === "LEW" && p.zone === "O") S.kisses = (S.kisses | 0) + 1;
    if (p.type === "VIO") {
      const h = holeFor(p.zone);
      if (h) S[h + " sex"] = (S[h + " sex"] | 0) + 1;
    }
  },
  sensResult(st, o, total, chart) {
    if (isOrgasm(total, chart)) bcS(o).orgasms = (bcS(o).orgasms | 0) + 1;
  },
  semen(st, o, hole) {
    if (hole === "Pussy") bcS(o).creampies = (bcS(o).creampies | 0) + 1;
  },
  rowStatus(st, o) {
    const S = o.s || {},
      own = n => st.chars.some(x => x.on !== false && (BYKEY[x.key] || {}).n === n);
    // the Virginities, from the Characteristics that keep or lose them
    const V = ["Oral", "Ass", "Pussy", "Cock"]
      .map((h, i) => (own(LOST[i]) ? h + " Virginity lost" : own(VIRGIN[i]) ? h + " Virginity intact" : ""))
      .filter(Boolean);
    return V.concat(
      ["kisses", "orgasms", "creampies", "Oral sex", "Ass sex", "Pussy sex", "pregnancies"].map(
        k => k + " " + (S[k] | 0)
      )
    ).join(" · ");
  },
  curse: {
    noRoll: 1,
    on: () => "stats written on the Main Body",
    forced: () => "other details of their life briefly appear on their Main Body"
  }
});
REG("Suffer", {
  order: 10,
  hurt(st, o, p, part, d) {
    if (d > 0 || p.trueDmg) return " · " + curseAct(st, "Suffer");
  },
  // Hardcore Masochism: Suffer's roll is +30 instead of +10, and the −50 it gives other Sensitivity Rolls doesn't apply to it
  curse: {
    on: st => {
      const hm = hasName(st, "Hardcore Masochism"),
        x = boosted(st, "Hardcore Masochism") ? 2 : 1,
        off = computeFor(st)
          .contrib.filter(c => c.k === "SEN" && /^Hardcore Masochism/.test(c.src))
          .reduce((a, c) => a - c.v, 0);
      return sensAs(
        st,
        "NE",
        (hm ? 30 : 10) * x + off,
        "Suffer" + (x > 1 ? " (doubled)" : "") + (hm ? " (Hardcore Masochism)" : "")
      );
    },
    forced: st => {
      disFx(st, "Suffer (Forced)", ["EVA"], "Evasion disabled");
      return "Evasion disabled 1 turn";
    }
  },
  manual: ["Took damage", 0, 0]
});
// Sway: Activated at the Start of Every Battle; a Failed Roll gives −10 until the End of Battle (the row's "Swayed")
REG("Sway", {
  orders: { battleStart: 10.05 },
  battleStart(st) {
    return curseAct(st, "Sway");
  },
  boostScale(st) {
    if (boosted(st, "Premonition Of Perversion")) return (k, v) => (v < 0 ? v / 2 : v);
  },
  order: 10,
  always: {
    battleEnd(st) {
      st.bc.forEach(o => {
        if (BYKEY[o.key].n !== "Sway") return;
        o.v = 0;
        setCond(o, "Swayed", false);
      });
    }
  },
  curse: {
    on: (st, o) => {
      setCond(o, "Swayed", true);
      return "−10 Offensive and Reactionary until the battle ends";
    },
    resisted: () => "no effect this battle",
    forced: (st, o) => {
      o.v = (o.v | 0) + 1;
      return "−10 Offensive and Reactionary until the battle ends (×" + o.v + ")";
    }
  }
});
// Spiral Pupils on the one who gave the Task: HP, Mana and SP can't be Recovered by Any Means until it is Completed or Canceled
// Compensation: "Every Task given to the Character will Cost the Opponent … 5 True Damage to their Main Body"
function compensate(st, by, pre) {
  const t = by && tabOf(by);
  if (!t || t === st || isAlly(t, st) || !hasName(st, "Compensation")) return "";
  const n = boosted(st, "Compensation") ? 10 : 5;
  const d = trueFrom(st, t, "Main Body", n, "Compensation (" + tabName(st) + ")");
  return (pre || "") + "Compensation: " + tabName(t) + " takes " + d + " True Damage to the Main Body";
}
REG("Task", {
  order: 10,
  orders: { "always.turnStart": 10.16 },
  always: {
    turnStart(st) {
      const o = (st.bc || []).find(x => BYKEY[x.key] && BYKEY[x.key].n === "Task" && !x.dis);
      if (!(o && (o.s || {}).task)) taskSpiralEnd(st);
    }
  },
  restBlock(st, o) {
    if (bcS(o).task && !possessImmune(st, "Task"))
      return "Task: an Assigned Objective is unfinished, so Resting gives no benefits";
  },
  mods(st, o) {
    if ((o.s || {}).task && hasName(st, "Codependency")) return [["RES", -10, "Task (Codependency)"]];
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if (S.task) return "Objective" + (S.task.what ? ": " + S.task.what : "");
  },
  // the Assigned Objective done (or the Task Canceled): Resting works again; a Spiral Pupils block ends
  rowUI(st, o) {
    if (((o || {}).s || {}).task)
      return `<button class="sm" data-a="taskDone" style="margin-top:4px">Objective completed / Task canceled</button>`;
  },
  actions: {
    taskDone() {
      const o = ST.bc.find(x => BYKEY[x.key] && BYKEY[x.key].n === "Task" && (x.s || {}).task);
      if (!o) return;
      delete o.s.task;
      taskSpiralEnd(ST);
      log("Task", "Objective completed: Resting and Recovery work again");
      commit();
    }
  },
  curse: {
    spoken: 1,
    resisted: (st, o, c) => compensate(st, c.by),
    on: (st, o, c) => {
      bcS(o).task = { by: c.by, what: c.order || "" };
      const by = c.by ? tabOf(c.by) : null;
      if (by && spiralOn(by, st) && !fxNamed(st, "Task (Spiral Pupils)"))
        addEffect(st, {
          name: "Task (Spiral Pupils)",
          src: tabName(by),
          flags: { noHeal: 1, noSPGain: 1, noMR: 1, noManaGain: 1 },
          note: "HP, Mana and SP can't be Recovered by Any Means until the Task is Completed or Canceled"
        });
      return "has an Assigned Objective: no benefits from Resting until it is done" + compensate(st, c.by, " · ");
    },
    forced: () => "asks anyone for an objective to complete"
  },
  manual: ["Assigned an Objective", 1, 1]
});
const TRIG_NONE = "Incomplete State (no Phrases chosen)";
// Phrase j (0 Horny, 1 Submissive) said within st's presence
function phraseHeard(st, o, j, by) {
  const s = o.s || (o.s = {}),
    u = s.phraseTurn || (s.phraseTurn = {});
  const N = s.phraseN || (s.phraseN = {});
  if (u[j] !== st.cur.turn) N[j] = 0;
  // Ipos: whoever says it can do so twice a Turn
  if (u[j] === st.cur.turn && Math.max(1, N[j] | 0) >= (by && iposX(by, "Triggered") ? 2 : 1))
    return "That Phrase was already effective this turn (Once per Turn)";
  u[j] = st.cur.turn;
  N[j] = (N[j] | 0) + 1;
  (o.k = o.k || {})[j] = ((o.k || {})[j] | 0) + 1;
  // Spiral Pupils (someone looking into their eyes with it on): each Successful Activation −1 Resistance, until Triggered is Removed
  const sp = TABS.find(t => t !== st && spiralOn(t, st));
  if (sp) s.spiralRes = (s.spiralRes | 0) + 1;
  const pw = recOf(st, "Power Word"); // Power Word: Permanent +10 MR (Horny) or +100 MM (Submissive) each time
  if (pw) (pw.k = pw.k || {})[j] = (pw.k[j] | 0) + 1;
  return (j ? "Submissive Phrase: Escape −" : "Horny Phrase: Sensitivity +") + o.k[j] + " in all";
}
REG("Triggered", {
  order: 10,
  // Brainwashing Headphones on a Triggered character: their steps are permanent (bwPerm); Codependency: the phrases and the Forced Activation doubled
  mods(st, o) {
    const L = [],
      n = (o.s || {}).bwPerm | 0;
    if ((o.s || {}).spiralRes) L.push(["RES", -o.s.spiralRes, "Triggered (Spiral Pupils, permanent)"]);
    if (n)
      L.push(
        ["SEN", n, "Brainwashing Headphones (Triggered, permanent ×" + n + ")"],
        ["ESC", -2 * n, "Brainwashing Headphones (Triggered, permanent ×" + n + ")"]
      );
    if (hasName(st, "Codependency")) {
      const k = o.k || {},
        f = (o.c || {})["Forced Activation (+2 SEN, −2 ESC this battle)"] ? 1 : 0;
      const sen = (k[0] | 0) + 2 * f,
        esc = (k[1] | 0) + 2 * f;
      if (sen) L.push(["SEN", sen, "Triggered ×2 (Codependency)"]);
      if (esc) L.push(["ESC", -esc, "Triggered ×2 (Codependency)"]);
    }
    return L.length ? L : undefined;
  },
  always: {
    battleEnd(st) {
      st.bc.forEach(o => {
        if (BYKEY[o.key].n === "Triggered") delete (o.c || {})["Forced Activation (+2 SEN, −2 ESC this battle)"];
      });
    }
  },
  // a Phrase said in their presence (0 AP): its counter +1, each Phrase effective Once per Turn; nothing while Incomplete
  ability: {
    name: "Triggered: a Phrase said",
    ui: () =>
      sel(
        "",
        [
          ["0", "the Horny Phrase (+1 Sensitivity)"],
          ["1", "the Submissive Phrase (−1 Escape)"]
        ],
        "0",
        'class="abil-in" data-in="w" style="width:auto" aria-label="Phrase"'
      ) +
      sel(
        "",
        [["", "said by anyone Near"]].concat(TABS.filter(t => t !== ST).map(t => [TAB_ID(t), "said by " + tabName(t)])),
        "",
        'class="abil-in" data-in="t" style="width:auto" aria-label="Who said it"'
      ),
    ok: () => {
      const o = ST.bc.find(x => BYKEY[x.key] && BYKEY[x.key].n === "Triggered");
      return o && (o.c || {})["Incomplete State (no Phrases chosen)"] ? "Incomplete State: no Phrases chosen yet" : "";
    },
    use: i => {
      const o = ST.bc.find(x => BYKEY[x.key] && BYKEY[x.key].n === "Triggered");
      if (!o) return false;
      const j = (i && i.w) === "1" ? 1 : 0,
        B = i && i.t ? tabOf(i.t) : null,
        far = B
          ? voiceShort(B, ST) || (gagged(B) ? tabName(B) + " is gagged" : "") || (B !== ST && sealMute(B, "Triggered"))
          : ""; // "All Gags prevent the following: Triggered"
      if (far) {
        note(far + ".");
        return false;
      }
      const r = phraseHeard(ST, o, j, B);
      // Megaphone: everyone else Triggered hears it too
      const also =
        B && megaphoneOn(B)
          ? TABS.filter(
              t => t !== ST && t !== B && bcRec(t, "Triggered") && !(bcRec(t, "Triggered").c || {})[TRIG_NONE]
            ).map(t => tabName(t) + ": " + phraseHeard(t, bcRec(t, "Triggered"), j, B))
          : [];
      return [r].concat(also).join(" · ");
    }
  },
  curse: {
    forced: (st, o) => {
      (o.c = o.c || {})["Forced Activation (+2 SEN, −2 ESC this battle)"] = true;
      return "+2 Sensitivity, −2 Escape until the battle ends";
    }
  }
});
// Vibrancy: the Body Parts it can change (not the other genitals' ones)
function taskSpiralEnd(st) {
  const e = fxNamed(st, "Task (Spiral Pupils)");
  if (e) removeEffect(st, e.id);
}
// ---- the tier charts (Vibrancy, Modification Tentacle): "Every Two Activations of the Same Body Part will change the Character to the
// Next Tier Down in the Chart. Any Secondary Characters that require a Specific Main Characteristic will be Lost"
const TIER_CHART = {
  Arms: ["Form", "Greek Statue", "Swole", "Athletic", "Healthy", "Dainty", "Delicate", "Porcelain Doll"],
  Lips: ["Lips", "Thin", "Downturned", "Bow", "Round", "Full", "Bee-Stung", "Bimbo"],
  Breast: [
    "Breast",
    "Ironing Board",
    "Super Itty Bitty Tits",
    "Itty Bitty Tits",
    "Perfect Pear",
    "Mana Jugs",
    "Massive Mana Jugs",
    "Gargantuan Mana Jugs"
  ],
  Nipples: [
    "Nipples",
    "Inverted",
    "Pancake",
    "Teensy Nub",
    "Lovely Teat",
    "Suckable Gumballs",
    "Protruding Gumballs",
    "Massive Gumballs"
  ],
  Pussy: [
    "Pussy",
    "Vice Grip",
    "Extra Tight Pussy",
    "Simply Tight",
    "Nicely Lubricated",
    "Slippery Entrance",
    "Dripping Wet Pussy",
    "Drooling Hole"
  ],
  Clit: [
    "Clit",
    "Hidden Button",
    "Delicate Button",
    "Cute Button",
    "Love Button",
    "Needy Bud",
    "Swollen",
    "Clitoromegaly"
  ],
  Ass: ["Ass", "Firm Glutes", "No Cake", "Tiny Tushie", "Cushioned Butt", "Plump Rump", "Dumptruck", "Cake Factory"],
  Hips: ["Womb", "Desert", "Nearly Barren", "Unfruitful", "Fertile", "Breedable", "Nursery", "Baby Factory"],
  Cock: ["Cock", "Baby Carrot", "Shy Snake", "Lil’ Guy", "Just Right", "Packing Heat", "Stallion", "Behemoth"],
  Balls: [
    "Balls",
    "Pebbles",
    "Dingleberries",
    "Peanuts",
    "Family Jewels",
    "Sizeable Package",
    "Massive Gonads",
    "Colossal Stones"
  ]
};
// move st's Main Characteristic of that Body Part one step along its chart (Permanent); the Secondary ones that needed it are lost
function tierDown(st, part) {
  const [g, ...L] = TIER_CHART[part] || [];
  const o =
    g &&
    st.chars.find(x => BYKEY[x.key] && BYKEY[x.key].g === g && BYKEY[x.key].s === "Main" && L.includes(BYKEY[x.key].n));
  if (!o) return "no " + (g || part) + " Main Characteristic to change";
  const was = BYKEY[o.key].n,
    i = L.indexOf(was);
  if (i >= L.length - 1) return was + " is already the last in the chart";
  const to = E.find(e => e.b === "Body" && e.g === g && e.s === "Main" && e.n === L[i + 1]);
  if (!to) return "";
  Object.assign(o, { key: to.key, tier: 0, tier2: 0, v: to.v ? to.v[1] : 0, k: {}, c: {} });
  // a clause naming Characteristics of this chart ("Plump Rump|Dumptruck|Cake Factory") that the new one isn't in
  const lost = st.chars.filter(x => {
    const e = BYKEY[x.key];
    return (
      e &&
      e.s === "Secondary" &&
      String(e.req || "")
        .split("&")
        .map(c => c.split("|"))
        .some(c => c.some(n => L.includes(n)) && !c.includes(to.n))
    );
  });
  if (lost.length) st.chars = st.chars.filter(x => !lost.includes(x));
  return (
    was +
    " → " +
    to.n +
    (lost.length
      ? " · lost: " +
        lost.map(x => BYKEY[x.key].n).join(", ") +
        " (they may pick a different Secondary Characteristic in its place)"
      : "")
  );
}
// "The Player of the Cursed Character must make a List of Acceptable Body Parts … A Max Limit for how much a Body Part can be Changed can
// be placed": o.s.no[i] (left off the list), o.s.max[i]
const vibName = k => k[0].split(":")[0].replace(/ \(.*/, "");
const vibOk = (st, o) =>
  BYKEY[o.key].k
    .map((k, i) => [k, i])
    .filter(
      ([, i]) => !((o.s || {}).no || {})[i] && !(+((o.s || {}).max || {})[i] > 0 && ((o.k || {})[i] | 0) >= +o.s.max[i])
    )
    .filter(
      ([k]) =>
        !(/Pussy|Clit|Hips/.test(k[0]) && st.id.genitals === "Cock") &&
        !(/Cock|Balls/.test(k[0]) && st.id.genitals === "Pussy")
    );
FA_PICK.Vibrancy = (t, o, a) => CURSE.Vibrancy.on(t, o, { pick: a.pick });
REG("Vibrancy", {
  order: 10,
  orders: { pp100: 10.02 },
  rowUI(st, o, i) {
    o.s = o.s || {};
    return `<details class="small" style="margin-top:4px"><summary>Acceptable Body Parts</summary>${BYKEY[o.key].k
      .map(
        (k, j) =>
          `<div class="flex small prow">${chk(`bc.${i}.s.no.${j}`, !!(o.s.no || {})[j], "never " + vibName(k))}<label class="inline">Max changes ${num(`bc.${i}.s.max.${j}`, (o.s.max || {})[j] || "", "xs", 'min="0"')}</label></div>`
      )
      .join("")}</details>`;
  },
  // every 100 PP earned (in battle)
  pp100(st) {
    curseAct(st, "Vibrancy");
  },
  curse: {
    can: st => !(hasName(st, "Preserved Form") && bOn(st, "Figuration")),
    on: (st, o, c) => {
      const e = BYKEY[o.key];
      const ok = vibOk(st, o);
      if (!ok.length) return "no Acceptable Body Part left to Change";
      const [k, i] = c.pick != null ? [e.k[c.pick], c.pick] : ok[rnd(ok.length) - 1];
      (o.k = o.k || {})[i] = ((o.k || {})[i] | 0) + 1;
      return k[0] + (o.k[i] % 2 === 0 ? " · second change: " + tierDown(st, vibName(k)) : "");
    },
    // "The Character who Triggered the Forced Activation can freely choose an Acceptable Body Parts to Change"
    forced: (st, o, c) =>
      faChoose(
        st,
        "Vibrancy",
        c.by,
        "Choose the Body Part to Change",
        vibOk(st, o).map(([k, i]) => [i, k[0]])
      ) || CURSE.Vibrancy.on(st, o, c)
  },
  manual: ["+100 PP", 0, 0]
});
REG("Violove", {
  order: 10,
  orders: { bound: 10.01 },
  // the first limb Bound
  bound(st, o, p) {
    const before = Object.entries(st.bound).filter(([l, b]) => b && l !== p.part).length;
    if (!before) return " · " + curseAct(st, "Violove");
  },
  curse: {
    resisted: (st, o) => {
      bcS(o).on = 0;
      if (hasName(st, "Feel The Love")) {
        const f = st.traits.find(x => BYKEY[x.key] && BYKEY[x.key].n === "Feel The Love");
        if (f) f.v = (f.v | 0) + 1;
        return "Feel The Love +" + (boosted(st, "Feel The Love") ? 50 : 25) + " MR";
      }
    },
    on: (st, o) =>
      ((bcS(o).on = 1), sensAs(st, "NE", 10, "Violove")) +
      " · Lewd / Violate against the Mouth force Oral Sensitivity while Bound",
    forced: st => {
      bcFx(st, "Violove (Forced)", { turns: 1, flags: { graOpen: 1 }, note: "Can't defend against Grapple" });
      return "no defence against Grapple for 1 turn";
    }
  },
  manual: ["Bound", 0, 0]
});
// Wombgasm: Pussy results 61–90 are held back (penalties and prompts) until her Womb is filled (actions.js)
const WOMB_HELD = { "Intense Orgasm": { C5: -5 }, "Full Body Orgasm": { C5: -15 } };
function bcWombHold(name, total) {
  const w = cOn(ST, "Wombgasm");
  if (!w || !bcS(w).on || total < 61 || total > 90) return false;
  (bcS(w).stock = bcS(w).stock || []).push({ name, total });
  bcLog(ST, "Wombgasm", name + " (" + total + ") stockpiled");
  return true;
}
REG("Wombgasm", {
  order: 10,
  orders: { turnStart: 10.19, lewdHit: 10.03, semen: 10.09, rest: 10.07 },
  lewdHit(st, o, p) {
    if (p.type === "VIO" && holeFor(p.zone) === "Pussy" && (st.pen.Pussy | 0) >= 1) {
      const w = curseAct(st, "Wombgasm");
      if (w) return " · " + w;
    }
  },
  // Semen in her Pussy: every stockpiled result happens now
  semen(st, o, hole) {
    if (hole !== "Pussy") return;
    const L = bcS(o).stock || [];
    if (!L.length) return;
    L.forEach(x => {
      const m = WOMB_HELD[x.name];
      if (m)
        st.temps.push({ id: uid(), name: x.name + " (Wombgasm)", src: "Wombgasm", mods: m, turns: 1, fromSens: 1 });
    });
    st.prompts.push({
      id: uid(),
      title: "Wombgasm release",
      text:
        "Her Womb is filled: every stockpiled result happens now: " +
        L.map(x => x.name + " (" + x.total + ")").join(", ") +
        ". Resolve the prompts of each (extra rolls, squirting, drops).",
      btns: [{ label: "OK", fn: "none" }]
    });
    bcS(o).stock = [];
    return "Wombgasm: " + L.length + " stockpiled results released";
  },
  turnStart(st, o) {
    if (!(st.pen.Pussy | 0)) delete bcS(o).pen;
  },
  rest(st, o) {
    if ((bcS(o).stock || []).length) {
      bcS(o).stock = [];
      return "Wombgasm: stockpiled penalties removed";
    }
  },
  rowStatus(st, o) {
    const S = o.s || {};
    if ((S.stock || []).length) return S.stock.length + " stockpiled penalties";
  },
  curse: {
    can: (st, o) => !bcS(o).pen,
    on: (st, o) => {
      bcS(o).pen = 1;
      bcS(o).on = 1;
      return "Sensitivity penalties from 61–90 are stockpiled until her Womb is filled";
    },
    resisted: (st, o) => {
      bcS(o).pen = 1;
      bcS(o).on = 0;
    },
    forced: st => {
      bcFx(st, "Wombgasm (Forced)", { turns: 1, flags: { vioOpen: 1 }, note: "Can't defend against Violate" });
      return "no defence against Violate for 1 turn";
    }
  },
  manual: ["Pussy penetrated", 0, 0]
});
