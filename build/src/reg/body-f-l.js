REG("Femininity Symbol", {
  order: 30,
  sensResult(st, o, total, chart) {
    if (total >= 56 && chart !== "Cock") return symbolBacklash(st, 1);
  },
  sync(st, o) {
    o.v = fl((st.cur.symPP | 0) / 20);
    setCond(o, "Converted", (st.cur.symPP | 0) > 0);
  },
  always: {
    battleStart(st) {
      st.cur.symPP = 0;
    },
    battleEnd(st) {
      st.cur.symPP = 0;
      st.temps = fxList(st).filter(e => e.name !== "Symbol backlash");
    }
  },
  ability: { cost: { AP: 2 }, ui: () => symbolUI(), use: i => symbolUse("Femininity Symbol", i) }
});
REG("Firehose", {
  rules: { noEjacDelay: 1 }
});
REG("Flexible", {
  apOnly: { label: "Tentacle", re: /^Tentacle$/, lost: apPartLost }
});
REG("Frizzled", {
  special: {
    roll: "ATT",
    noAP: 1,
    once: "turn",
    ok: () => ((ST.cur.hair | 0) < 5 ? "Not enough Hair Mana" : ""),
    aoe: "near",
    def: [],
    dmg: () => fl((ST.cur.hair | 0) / 5),
    after: () => {
      ST.cur.hair = 0;
      addEffect(ST, {
        name: "Frizzled",
        src: "Frizzled",
        flags: { battleOnly: 1, secOff: "Hair" }, // the other Hair Secondary Characteristics are unusable until after the Battle
        note: "Hair can't store Mana and Hair Secondaries are unusable for the rest of the battle"
      });
    }
  }
});
REG("Fuckable Nipples", {
  rules: { nipplePen: 1 }
});
REG("G-Spot Expert", {
  order: 20,
  // their Stage 4+ Pussy Violate Challenged successfully (the defender's own Violate Roll): the ×4 hits them instead
  missed(A, o, p, k, T) {
    if (p.type !== "VIO" || k !== "VIO" || !T || (T.pen.Pussy | 0) < 4 || holeFor(p.zone) !== "Pussy") return;
    A.cur.sensMul = 4;
    return " · G-Spot Expert reversed: " + sensAs(A, "CK", 0, "G-Spot Expert (Challenged): ×4 Pleasure and damage");
  },
  rules: { gSpot: 1 }
});
REG("Gemstone Host", {
  order: 20,
  // a Devil's Blessing can be Attacked directly (−50) unless clothing covers its Body Part; the hit lowers the gem's OD (an Incendium imbue doubles it, as for Items)
  itemTargets(st, o) {
    const e = BYKEY[o.key];
    if (gemForm(o, e) !== "Devil’s Blessing") return;
    const A = advOf(o, e),
      S = gemStats(o, e);
    // Hidden by Any Clothing Covering the Body Part they are Bonded to: then it can't be aimed at
    const cp = (GEM_PARTS.find(p => p[0] === (A.part || "Chest")) || [])[1],
      cov = ((computeFor(st).cov || {}).parts || {})[cp];
    if (cov && cov.covered) return;
    return [
      {
        id: "gem:" + o.id,
        label: "Gemstone on the " + (A.part || "Chest") + " (" + (A.od ?? S.od) + "/" + S.od + " OD)",
        pen: -50,
        unique: true
      }
    ];
  },
  itemTargetHit(st, o, p) {
    if ((p.item || {}).id !== "gem:" + o.id) return;
    const e = BYKEY[o.key],
      A = advOf(o, e),
      S = gemStats(o, e);
    if (p.type === "GRA") return "Grapple on the Gemstone: no effect";
    const x = (p.imbue || []).reduce((m, n) => m * ((IMBUE[n] && IMBUE[n].itemX) || 1), 1),
      d = fl((p.dmg | 0) * x),
      was = A.od ?? S.od;
    A.od = Math.max(0, was - d);
    if (A.od <= 0) A.mm = 0; // its Mana drops to 0 with the OD (as the Power Core's does)
    return (
      "Gemstone −" +
      d +
      " OD" +
      (x !== 1 ? " (×" + x + ")" : "") +
      " (" +
      A.od +
      "/" +
      S.od +
      ")" +
      (A.od <= 0 ? ": its Mana, MR and damage bonus drop to 0" : "")
    );
  },
  advanced: {
    init(o, e) {
      o.adv.ep = 0;
      o.adv.ups = {};
      o.adv.mrTo = "gem";
      o.adv.part = "Chest";
    },
    contrib(o, e, X) {
      const A = advOf(o, e),
        G = GEM[gemForm(o, e)],
        t = pptier(X.st.cur.pp),
        S = gemStats(o, e);
      if (A.od == null) A.od = S.od;
      if (A.lastLvl == null) A.lastLvl = S.lvl;
      if (t && A.od > 0) X.add("EPD", G.dmg * t, e.n + " · " + gemForm(o, e) + " (Pleasure tier " + t + ")");
      else if (t) X.C.notes.push("Gemstone OD is 0: no damage bonus, Mana or MR");
      if (t) X.add("RES@CUR", -G.curse * t, e.n + " · Curse vulnerability (Pleasure tier " + t + ")");
    },
    chips(o, e) {
      const A = advOf(o, e),
        S = gemStats(o, e);
      return `<span class="chip">${esc(gemForm(o, e))}</span><span class="chip">Lv ${S.lvl}</span><span class="chip ${A.od > 0 ? "" : "neg"}">OD ${A.od ?? S.od}/${S.od}</span><span class="chip">Mana ${A.mm ?? S.mm}/${S.mm}</span>`;
    },
    raw(o, e) {
      const A = advOf(o, e),
        S = gemStats(o, e);
      return [
        "   " +
          gemForm(o, e) +
          " · Lv " +
          S.lvl +
          " · OD " +
          (A.od ?? S.od) +
          "/" +
          S.od +
          " · Mana " +
          (A.mm ?? S.mm) +
          "/" +
          S.mm +
          " · MR " +
          S.mr +
          (gemForm(o, e) === "Devil’s Blessing" ? " · bonded to " + (A.part || "Chest") : "")
      ];
    },
    ui(o, i, e) {
      const A = advOf(o, e),
        form = gemForm(o, e),
        G = GEM[form],
        S = gemStats(o, e);
      if (A.od == null) A.od = S.od;
      if (A.mm == null) A.mm = S.mm;
      const t = pptier(ST.cur.pp),
        womb = hasMain(ST, "Womb"),
        balls = hasMain(ST, "Balls");
      const host = gemHost(ST, A);
      const reqBad = form === "Power Core" ? !womb : !(womb || balls);
      let h = `<div class="row"><div><label>Form</label>${sel(
        `chars.${i}.tier`,
        [
          [0, "Devil’s Blessing"],
          [1, "Power Core"]
        ],
        o.tier | 0
      )}${reqBad ? `<div class="warnline tiny">⚠ Requires a Main Womb Characteristic${form === "Power Core" ? "" : " or Main Balls Characteristic"}</div>` : ""}</div>
      ${
        form === "Devil’s Blessing" && womb && balls
          ? `<div><label>Lust check uses</label>${sel(
              `chars.${i}.adv.host`,
              [
                ["Womb", "Womb"],
                ["Balls", "Balls"]
              ],
              host
            )}</div>`
          : ""
      }
      <div><label>Gemstone EP</label>${num(`chars.${i}.adv.ep`, A.ep | 0)}<div class="tiny muted">Level ${S.lvl} · next at ${S.lvl * 100} EP</div></div>
      <div><label>MR goes to</label>${sel(
        `chars.${i}.adv.mrTo`,
        [
          ["gem", "Gemstone Mana"],
          ["char", "Character Mana"]
        ],
        A.mrTo || "gem"
      )}</div></div>`;
      if (S.lvl > 1)
        h += `<div class="small" style="margin-top:6px"><b>Level-up upgrades</b> <span class="muted">(choose any time; levelling up restores OD and Mana)</span><div class="flex" style="margin-top:4px">${Array.from(
          { length: S.lvl - 1 },
          (_, j) => j + 2
        )
          .map(
            L =>
              `<label class="inline">Lv ${L} ${sel(
                `chars.${i}.adv.ups.${L}`,
                [
                  ["", "— choose —"],
                  ["OD", "+" + G.up.OD + " Max OD"],
                  ["MM", "+" + G.up.MM + " Max Mana"],
                  ["MR", "+" + G.up.MR + " MR"]
                ],
                (A.ups || {})[L] || "",
                'style="width:auto"'
              )}</label>`
          )
          .join("")}</div></div>`;
      h += `<div class="grid g4" style="margin-top:8px"><div><label>OD</label><div class="flex">${num(`chars.${i}.adv.od`, A.od, "s", `min="0" max="${S.od}"`)}<span>/ ${S.od}</span></div>${bar(A.od, S.od, "cd")}</div>
      <div><label>Stored Mana</label><div class="flex">${num(`chars.${i}.adv.mm`, A.mm, "s", `min="0" max="${S.mm}"`)}<span>/ ${S.mm}</span></div>${bar(A.mm, S.mm, "mm")}</div>
      <div><label>MR</label><input class="n" value="${A.od > 0 ? S.mr : 0} per turn" disabled></div>
      <div><label>Combined Mana</label><input class="n" value="${ST.cur.mm + (A.od > 0 ? A.mm | 0 : 0)}" disabled><div class="tiny muted">counts for Mana Powered dice</div></div></div>
     <div class="flex small" style="margin-top:6px"><input type="number" class="n s" id="gemAmt-${i}" placeholder="amount"><button class="sm" data-a="gemXfer" data-i="${i}" data-d="out" title="0 AP">Absorb into character</button><button class="sm" data-a="gemXfer" data-i="${i}" data-d="in" title="1 AP">Transfer to gemstone (1 AP)</button><button class="sm" data-a="gemOD" data-i="${i}">Damage OD</button><button class="sm" data-a="gemFull" data-i="${i}">Restore OD & Mana</button></div>
     <div class="tiny muted" style="margin-top:2px">All Mana loss from Sensitivity Rolls drains the gemstone first (applied automatically). Only Energy Blast or Dedicated Warrior can transfer Mana in and cast from it.${!hasName(ST, "Energy Blast") && !hasName(ST, "Dedicated Warrior") ? " This character has neither." : ""} At 0 OD its Mana, MR and damage bonus drop to 0.</div>`;
      h += `<div class="tw" style="margin-top:8px"><table><tr><th>Pleasure tier</th><th>PP</th><th class="num">Damage bonus (EPD)</th><th class="num">Resistance vs Curse</th>${form === "Devil’s Blessing" ? `<th class="num">Lust check (${host})</th>` : ""}</tr>
      ${PP_RANGES.map((r, k) => `<tr class="${k === t ? "hl" : ""}"><td>Tier ${k}</td><td>${r}</td><td class="num">${k ? "+" + G.dmg * k : "0"}</td><td class="num">${k ? "−" + G.curse * k : "0"}</td>${form === "Devil’s Blessing" ? `<td class="num">${gemLustStr(ST, A, k)}</td>` : ""}</tr>`).join("")}</table></div>`;
      if (form === "Devil’s Blessing") {
        const cp = (GEM_PARTS.find(p => p[0] === (A.part || "Chest")) || [])[1];
        const cov = C.cov.parts[cp];
        const hidden = cov && cov.covered;
        h += `<div class="row" style="margin-top:8px"><div><label>Bonded to</label>${sel(
          `chars.${i}.adv.part`,
          GEM_PARTS.map(p => p[0]),
          A.part || "Chest"
        )}</div><div style="flex:2"><label>&nbsp;</label><div class="small">${hidden ? `<span class="chip pos">Hidden</span> covered by ${esc(cov.top ? cov.top.name || cov.top.layer : "clothing")}` : '<span class="chip neg">Exposed</span>'} · Attacks targeting the gemstone get −50 Attack.</div></div>
       <div class="shrink"><label>&nbsp;</label><button class="sm alt" data-a="gemLustNow">Lust check (≥${gemLustStr(ST, A, t)})</button></div></div>
       <div class="tiny muted">A lust check is prompted automatically whenever a new Pleasure tier is reached and when a Battle starts.</div>`;
      } else
        h += `<div class="small muted" style="margin-top:8px">Bonded to the Womb. Only Sexual Damage from Pussy Penetration Stage 5–6 reduces its OD; it absorbs that damage instead of the Main Body until broken (applied automatically to Pussy Sensitivity Rolls).</div>`;
      return h;
    }
  }
});
REG("Gentle Lover", {
  order: 5,
  orders: { send: 5.04 },
  send(st, o, P) {
    if ((P.type === "LEW" || P.type === "VIO") && st.roll.gentle) P.gentle = 1;
  },
  rules: { gentle: 1 }
});
REG("Girthy", {
  order: 30,
  send(st, o, P, t, info) {
    cockOppSen(st, P, t, info, OPP_SEN_GIRTHY[o.tier | 0] || 4);
  }
});
// Girthy Tentacle: a successful Tentacle Violate at Stage 2+ gives the opponent +20 to their Sensitivity Roll (same Stage reading
// as Girthy: the hole is already penetrated when the roll is sent)
REG("Girthy Tentacle", {
  order: 30,
  send(st, o, P, t) {
    if (P.type !== "VIO" || !tentWith(st, "Girthy Tentacle", st.roll.part) || !t) return;
    const h = holeFor(P.zone);
    if (!h || (t.pen[h] | 0) < 1) return;
    P.sensBonus = (P.sensBonus | 0) + 20;
    P.label += " (+20 opponent Sensitivity: Girthy Tentacle)";
  },
  boostRules: { girthyInterrupt: 1 }
});
// Gritted Defiance: a Violate that breaks past the Lips (lands at Stage 1) goes straight to Stage 5
REG("Gritted Defiance", {
  order: 30,
  lewdHit(st, o, p) {
    if (p.type !== "VIO" || holeFor(p.zone) !== "Oral" || (st.pen.Oral | 0) !== 2) return;
    const lim = Math.min(st.penMax ?? 6, /^Item:/.test(p.using || "") ? 5 : 9),
      to = Math.min(5, lim);
    if (to <= 2) return;
    st.pen.Oral = to;
    return "Gritted Defiance: forced past the Lips to Stage " + to + " · ";
  }
});
REG("Grower, Not A Shower", {
  order: 20,
  orders: { turnStart: 20.3 },
  // grown: the new Main Cock's MR bonus and Violate penalty doubled (the opponent Sensitivity bonus in mainCockOppSen)
  mods(st, o) {
    if (!st.cur.grown) return;
    const c = st.chars.find(x => BYKEY[x.key] && BYKEY[x.key].g === "Cock" && BYKEY[x.key].s === "Main"),
      e = c && BYKEY[c.key];
    if (!e || !e.m) return;
    return [
      ["MR", e.m.MR | 0, "Grower, Not A Shower (×2)"],
      ["VIO@CK", e.m["VIO@CK"] | 0, "Grower, Not A Shower (×2)"]
    ].filter(x => x[1]);
  },
  // at 300 PP the Cock grows (back below 300)
  turnStart(st) {
    const big = st.cur.pp >= 300;
    const o = st.chars.find(x => BYKEY[x.key] && BYKEY[x.key].g === "Cock" && BYKEY[x.key].s === "Main");
    if (!o) return;
    if (big && !st.cur.grown) {
      st.cur.grown = o.key;
      const tgt = E.find(e => e.g === "Cock" && e.s === "Main" && e.n === (st.cur.growTo || "Packing Heat"));
      if (tgt) {
        o.key = tgt.key;
        bcLog(
          st,
          "Grower, Not A Shower",
          "300 PP: grows into " + tgt.n + " (MR bonus, Violate and Sensitivity penalties to opponents doubled)"
        );
      }
    } else if (!big && st.cur.grown) {
      o.key = st.cur.grown;
      delete st.cur.grown;
      bcLog(st, "Grower, Not A Shower", "Below 300 PP: back to normal");
    }
  },
  ability: {
    ui: () =>
      sel(
        "",
        ["Packing Heat", "Stallion", "Behemoth"].map(n => [n, n]),
        ST.cur.growTo || "Packing Heat",
        'class="abil-in" data-in="k" style="width:auto"'
      ),
    use: i => {
      ST.cur.growTo = i.k || "Packing Heat";
      return "At 300 PP the Cock grows into " + ST.cur.growTo;
    }
  }
});
REG("Gut Smasher", {
  reaction: {
    when: p => p.type === "VIO" && p.zone === "CK",
    roll: "VIO",
    label: "Gut Smasher (Violate challenge)",
    win: p => {
      // to their Main Body (Pussy / Ass), Tail, or Tentacle: whichever Body Part forced the Cock to Penetrate
      const A = tabOf(p.fromId),
        u = p.using || "";
      return A ? hitTab(A, /Tail|Tentacle/.test(u) ? u : "Main Body", C.stats.BPD) : "";
    },
    lose: "the two Sensitivity Rolls from failing give double PP; they Ejaculate",
    loseFx: p => {
      p.doubleSens = 1;
      p.ppX = (p.ppX || 1) * 2;
      ST.prompts.push({
        id: uid(),
        title: "Gut Smasher",
        text: "The failed challenge makes you Ejaculate against your will.",
        btns: [{ label: "Forced Ejaculation", fn: "ejacForced", arg: -1, cls: "primary" }]
      });
    }
  }
});
// Handicapped (tiers: Missing Arm, Missing Arms, Missing Leg, Missing Legs): no arms → no Offensive Rolls or Spells; a
// missing leg doubles the AP for moving while Grounded and halves rolls made with a Leg; both legs disable them
const grounded = st => elevOf(st) === "Grounded";
// the limbs a Handicapped character is missing (tier: 0 one Arm, 1 both Arms, 2 one Leg, 3 both Legs; the single one is the Left)
function handicapGone(st, owned) {
  const h = (owned || []).find(([o, e]) => e && e.n === "Handicapped" && o.on !== false);
  if (!h) return [];
  return [["Left Arm"], ["Left Arm", "Right Arm"], ["Left Leg"], ["Left Leg", "Right Leg"]][h[0].tier | 0] || [];
}
// "This Prosthetic is considered a Wearable Unique Item with 20 OD for their Main Body": an Item on the sheet (its prosOf = this
// record's id; o.prosGiven: it was made), one for both Legs. o.pros / o.prosLost: its OD and loss in saves from before v0.7.274.0
const prosItem = (st, o) => (st.items || []).find(x => x.prosOf === o.id);
const prosMax = x => itemProps(BYKEY[x.key], x).od || 20;
const prosOD = (st, o) => {
  if ((o.tier | 0) < 2) return 0;
  const x = prosItem(st, o);
  if (x) return Math.max(0, x.od ?? prosMax(x));
  return o.prosGiven ? 0 : o.pros == null || o.pros === "" ? 20 : Math.max(0, o.pros | 0);
};
function prosGive(st, o) {
  const od = prosOD(st, Object.assign({}, o, { prosGiven: 0 })),
    lost = !!o.prosLost;
  st.items = st.items.filter(x => x.prosOf !== o.id);
  giveItem(st, "Something of Note", "Prosthetic Leg" + ((o.tier | 0) === 3 ? "s" : ""), {
    prosOf: o.id,
    mode: "Wearable",
    wtype: "Body Adornment",
    wSet: "Feathery",
    odMax: 20,
    noCost: 1
  });
  const x = prosItem(st, o);
  if (x && od < 20) x.od = od;
  if (x && od <= 0) x.broken = 1;
  if (x && lost) x.eq = false;
  o.prosGiven = 1;
  delete o.pros;
  delete o.prosLost;
}
// "Unlike other Unique Items, it is compatible with the following Modifications"
const PROS_MODS = [
  "Material Means",
  "Gemstone Accessory",
  "Enhanced Armory",
  "Malice Infused",
  "Profane",
  "Sanctified",
  "Tsukumogami"
];
// "The Destruction or Loss of their Prosthetic will result in their inability to Physically Changing Position while Grounded and use
// Any Actions associated with Legs"
const prosGone = (st, o) => {
  if ((o.tier | 0) < 2) return false;
  const x = prosItem(st, o);
  return prosOD(st, o) <= 0 || (x ? !itemActive(x) : !!o.prosLost);
};
REG("Handicapped", {
  order: 30,
  entryUI(st, o, list, i) {
    if ((o.tier | 0) < 2) return "";
    const x = prosItem(st, o);
    return `<div class="small" style="margin-top:4px">Prosthetic: ${x ? prosOD(st, o) + " / " + prosMax(x) + " OD (in their Items)" : "none"}${prosGone(st, o) ? ' <span class="chip neg">can\'t move while Grounded or use Legs</span> <button class="sm" data-a="prosNew">New Prosthetic</button>' : ""}</div>`;
  },
  actions: {
    prosNew() {
      const o = recOf(ST, "Handicapped");
      if (!o) return;
      ST.items = ST.items.filter(x => x.prosOf !== o.id); // the broken one goes: the new one doesn't take its OD
      delete o.prosGiven;
      prosGive(ST, o);
      log("Prosthetic", tabName(ST) + " has a new Prosthetic (20 OD)");
      commit();
    }
  },
  sync(st, o) {
    if ((o.tier | 0) < 2) {
      if (prosItem(st, o)) st.items = st.items.filter(x => x.prosOf !== o.id);
      delete o.prosGiven;
    } else if (!o.prosGiven) prosGive(st, o);
  },
  // both Legs: Incompatible with Battle Dancer, Right To Bear Legs and All Movement Traits
  ownWarn(st, o) {
    if ((o.tier | 0) < 2)
      return hasName(st, "Divine Right Hand") ? ["Missing an Arm: Incompatible with Divine Right Hand"] : [];
    if (hasName(st, "Fresh Flora")) return ["Missing a Leg: Incompatible with Fresh Flora"];
    if ((o.tier | 0) !== 3) return [];
    const L = ["Battle Dancer", "Right To Bear Legs"]
      .filter(n => hasName(st, n))
      .concat(
        st.traits.filter(x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].g === "Movement").map(x => BYKEY[x.key].n)
      );
    return L.length ? ["Missing both Legs: Incompatible with " + [...new Set(L)].join(", ")] : [];
  },
  always: {
    // the Characteristic removed: its Prosthetic goes with it
    sync(st) {
      if (!(st.items || []).some(x => x.prosOf)) return;
      const ids = new Set(TABS.flatMap(t => (t.chars || []).map(c => c.id)));
      st.items = st.items.filter(x => !x.prosOf || ids.has(x.prosOf));
    }
  },
  moveStop(st, o) {
    if (prosGone(st, o) && grounded(st))
      return tabName(st) + "'s Prosthetic is Destroyed or Lost: can't Physically Change Position while Grounded.";
  },
  // missing both Arms: no holding or equipping Items
  equipDeny(st, o) {
    if ((o.tier | 0) === 1) return "Missing both Arms: they can't hold or equip Items";
  },
  block(st, o) {
    const t = st.roll.type || "",
      k = o.tier | 0;
    if (k === 1 && (OFFR.includes(t) || t.startsWith("SPELL:") || t.startsWith("TSPELL:")))
      return ["Missing both Arms", "No Offensive Rolls or Spells"];
    if (prosGone(st, o) && /Leg/.test(st.roll.part || ""))
      return ["Prosthetic", "Destroyed or Lost: no Actions associated with Legs"];
    if (k === 3 && /Leg/.test(st.roll.part || "")) return ["Missing both Legs", "Rolls with Legs are disabled"];
  },
  raw(st, o, r) {
    if ((o.tier | 0) === 2 && /Leg/.test(st.roll.part || "")) return [fl(r / 2), "Missing Leg: halved"];
  },
  moveCost(st, o, c) {
    return (o.tier | 0) >= 2 && grounded(st) ? c * 2 : c;
  }
});
// The Bestial coats (Fuzzy Fluff, Shiny Scales, Plushy Plumage, Slippery Slime): how much of an Elemental imbue reaches them.
// base = the coat's own effect, t = per chosen effect (tier, and the second effect a boost allows); 0 = immunity;
// d: damage only (not the Corrupted effects)
const COATS = {
  "Fuzzy Fluff": {
    base: { Glacialis: 0.5, Incendium: 2 },
    t: [{ Glacialis: 0 }, { Malignus: 0.5 }, { Nympha: 0.5 }, { Fulgur: 0.5 }, {}]
  },
  "Shiny Scales": {
    base: { Incendium: 0.5, Glacialis: 2 },
    t: [{ Incendium: 0 }, { Sacratus: 0.5, d: 1 }, { Nympha: 0.5 }, {}, {}]
  },
  "Plushy Plumage": {
    base: { Ventus: 0.5, Terra: 2 },
    t: [{ Ventus: 0 }, { Glacialis: 0.5 }, { Nympha: 0.5 }, {}, {}]
  },
  "Slippery Slime": {
    base: { Nympha: 0.5 },
    dmgOnly: { Sacratus: 2 },
    t: [{ Nympha: 0 }, { Terra: 0.5, d: 1 }, { Ventus: 0.5 }, {}, {}]
  }
};
const coatTiers = (st, o) => {
  const e = BYKEY[o.key],
    L = [o.tier | 0];
  const t2 = secondTier(st, e, o);
  if (t2) L.push(e.t.indexOf(t2));
  return L;
};
const coatHas = (st, o, i) => coatTiers(st, o).includes(i);
function coatTaken(name) {
  return function (st, o, el) {
    const C0 = COATS[name];
    let x = 1,
      d = false;
    const f = (m, dm) => {
      if (m && m[el] != null) {
        x *= m[el];
        if (dm || m.d) d = true;
      }
    };
    f(C0.base);
    f(C0.dmgOnly, true);
    coatTiers(st, o).forEach(i => f(C0.t[i]));
    if (x === 1) return;
    return { x, dmgOnly: d && x !== 0, txt: name + ": " + el + (x === 0 ? " immune" : " ×" + x) };
  };
}
// Fuzzy Fluff · Friend Shaped: "Halves (Rounded Down) the Strength of Curses Inflicted or Activated by Malignus": the factor on a
// Malignus-imbued Curse Roll's Strength (bc.js curseLanded)
function curseStrX(st, p) {
  const o = recOf(st, "Fuzzy Fluff");
  return o && coatHas(st, o, 1) && ((p && p.imbue) || []).includes("Malignus") ? 0.5 : 1;
}
REG("Fuzzy Fluff", {
  order: 30,
  elemTaken: coatTaken("Fuzzy Fluff"),
  // Spines: 5 Extra Physical Damage to whoever lands an Attack or Grapple on them
  struck(st, o, A, p) {
    if (!A || A === st || !coatHas(st, o, 4) || !["ATT", "GRA"].includes(p.type)) return;
    trueHit(A, "Main Body", 5, "Spines (" + tabName(st) + ")");
    return "Spines: " + tabName(A) + " takes 5 damage";
  }
});
// Hyper Sensitive Body: "The Character can choose what that Body Part is and how Sensitive it is" (o.hyp, its Modifier o.v). Lewd Rolls can
// Target it "whenever Non-Erotic is Exposed for the Appropriate Portion": {place: [Portion, the clothing sections that cover it]}
const HYPER_PLACES = {
  "Ears": ["Upper", ["Head"]],
  "Neck": ["Upper", ["Shoulders"]],
  "Armpits": ["Upper", ["R Upper Arm", "L Upper Arm"]],
  "Small of the Back": ["Upper", ["Stomach"]],
  "Stomach": ["Lower", ["Stomach"]],
  "Thighs": ["Lower", ["R Upper Leg", "L Upper Leg"]],
  "Feet": ["Lower", ["R Lower Leg", "L Lower Leg"]]
};
const hyperOf = o => (HYPER_PLACES[o.hyp] ? o.hyp : "Neck");
const hyperPlaces = st =>
  Object.fromEntries(
    (st.chars || [])
      .filter(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].n === "Hyper Sensitive Body")
      .map(o => [
        "hyp:" + hyperOf(o),
        [hyperOf(o) + " (Hyper Sensitive +" + vOf(o) + ")", PLEASURE.NE, HYPER_PLACES[hyperOf(o)][1], vOf(o)]
      ])
  );
REG("Hyper Sensitive Body", {
  entryUI: (st, o, list, i) =>
    `<label class="inline">Body Part ${sel(
      list + "." + i + ".hyp",
      Object.entries(HYPER_PLACES).map(([n, x]) => [n, n + " (" + x[0] + ")"]),
      hyperOf(o),
      'style="width:auto"'
    )}</label>`
});
// Legless: the AP Cost of Physically Changing Position Doubled, unless their Elevation is Subsurface, Floating or Airborne
REG("Legless", {
  order: 30,
  moveCost(st, o, c) {
    return grounded(st) ? c * 2 : c;
  }
});
// Rooted: once Entrenched (its toggle), nobody can move them, themselves included
const rootedIn = o => !!(o.c || {})["Entrenched (EVA dice d10)"];
// Multi-Tentacled: +4 Offensive per Tentacle for whoever targets one; damage to a Tentacle also hits the Main Body
// (its Tentacle AP, and the AP a Tentacle at 0 HP takes away: engine.js, Tentacle AP)
const TENT_HP = new WeakMap(); // each character's Tentacle HP at the last commit, by their hp record (not saved state)
REG("Multi-Tentacled", {
  order: 30,
  // "all HP Restored to Tentacles will Restore HP to the Main Body": what the Tentacles gained since the last commit
  sync(st) {
    const c = computeFor(st),
      now = {};
    c.parts.filter(p => /^Tentacle/.test(p.n)).forEach(p => (now[p.n] = [c.hpOf(p.n), c.maxOf(p.n)]));
    const was = TENT_HP.get(st.hp);
    TENT_HP.set(st.hp, now);
    if (!was) return;
    const n = Object.keys(now).reduce(
        (a, p) => a + (was[p] && was[p][1] === now[p][1] ? Math.max(0, now[p][0] - was[p][0]) : 0),
        0
      ),
      mb = c.hpOf("Main Body"),
      to = Math.min(c.maxOf("Main Body"), mb + n);
    if (n <= 0 || to <= mb) return;
    st.hp["Main Body"] = to;
    bcLog(st, "Multi-Tentacled", "HP Restored to the Tentacles: Main Body +" + (to - mb) + " HP as well");
  },
  targetPen(st, o, v, Rl) {
    const sr = curSR(),
      part = (sr && sr.part) || Rl.vsPart || "";
    return /Tentacle/.test(part) ? v + 4 * ((o.v | 0) + 1) : v;
  },
  damaged(st, o, r, p, part) {
    if (!(r.d > 0) || !/^Tentacle/.test(part || "")) return r;
    if (cyMod(st, "MTent", "Unnerved")) return r; // Unnerved (Cybernetics): the Main Body takes none of it
    const mb = computeFor(st).hpOf("Main Body");
    st.hp["Main Body"] = Math.max(0, mb - r.d);
    r.txt = (r.txt || "") + "Main Body −" + r.d + " as well (Multi-Tentacled) · ";
    return r;
  }
});
// Nosey Snout: smells the unseen (rule seesHidden: no d10 against Invisible / Stealth targets, except scentless ones) and
// isn't affected by the hiding / blinding effects below. Left as rule text: its weaknesses to scents (Oils, Pheromones …)
const noseyOn = st => !!st && hasName(st, "Nosey Snout") && !fxFlag(st, "noseyOff");
REG("Nosey Snout", {
  rules: { seesHidden: 1 },
  boostRules: { noseAll: 1 }, // Draconic Spirit boost: scentless characters aren't immune to the nose
  immuneTest(st, o, n, b) {
    return /^(Shinobi No Jutsu: Flashbang|Void|False Doll|Doppelganger|Invisib|Stealth|Stalker Tentacle|Flasher|Bael|Blindfold)/.test(
      n
    );
  }
});
// Padded Paws: hidden (Stealth / Invisibility) they can't be targeted and their attacks can't be dodged, like Extra Quiet
REG("Padded Paws", {
  rules: {
    extraQuiet: st =>
      grounded(st) && !["Footwear", "Socks", "Roller Skates", "Jet Boots"].some(n => itemsNamed(st, n).length)
  }
});
REG("Rooted", {
  order: 30,
  // Entrench for 2 AP (the Entrenched toggle, until the end of the battle)
  ability: {
    cost: { AP: 2 },
    ok: () => {
      const o = recOf(ST, "Rooted");
      return o && rootedIn(o) ? "Already Entrenched" : "";
    },
    use: () => {
      const o = recOf(ST, "Rooted");
      if (!o) return false;
      (o.c = o.c || {})["Entrenched (EVA dice d10)"] = true;
      return "Entrenched: nobody can move them, Evasion dice d10, until the end of the battle";
    }
  },
  moveBlock(st, o) {
    if (rootedIn(o)) return "Rooted: Entrenched until the end of the battle";
  },
  moveStop(st, o) {
    if (rootedIn(o)) return tabName(st) + " is Entrenched (Rooted): can't move until the end of the battle.";
  },
  battleEnd(st, o) {
    if (o.c) delete o.c["Entrenched (EVA dice d10)"];
  }
});
REG("Shiny Scales", {
  order: 30,
  elemTaken: coatTaken("Shiny Scales"),
  // Shed Skin: every Elemental Status Effect removed for 1 AP, once per 3 turns
  ability: {
    name: "Shed Skin",
    cost: { AP: 1 },
    ok: () => {
      const o = recOf(ST, "Shiny Scales");
      if (!o || !coatHas(ST, o, 3)) return "Needs the Shed Skin scales";
      const t = ST.cur.shedTurn;
      return t != null && ST.cur.turn < t + 3 ? "Again on turn " + (t + 3) : "";
    },
    use: () => {
      const L = ST.status.filter(s => /Elemental/.test((STATUS[s.name] || {}).t || ""));
      ST.status = ST.status.filter(s => !L.includes(s));
      ST.cur.shedTurn = ST.cur.turn;
      return L.length ? "Shed: " + L.map(s => s.name).join(", ") + " removed" : "Shed: no Elemental Status Effects";
    }
  }
});
REG("Plushy Plumage", {
  order: 30,
  elemTaken: coatTaken("Plushy Plumage"),
  // Sky Dancer: +1 AP while Airborne (the tick follows the Airborne status)
  sync(st, o) {
    if (!coatHas(st, o, 4)) return;
    (o.c = o.c || {})["Airborne (+1 AP)"] = st.status.some(s => s.name === "Airborne");
  },
  // Vibrant: Offensive Rolls against them +10, against their Near allies −10
  targetPen(st, o, v) {
    return coatHas(st, o, 3) ? v + 10 : v;
  },
  aura: {
    targetPen(owner, o, st, v) {
      if (!coatHas(owner, o, 3) || !isAlly(owner, st) || rangeBetween(owner, st) !== "Near") return;
      return v - 10;
    }
  }
});
REG("Slippery Slime", {
  order: 30,
  elemTaken: coatTaken("Slippery Slime"),
  // Thick Coating: Direct Damage depletes SP first
  damaged(st, o, r) {
    if (!coatHas(st, o, 4) || !(r.d > 0) || !(st.cur.sp > 0)) return r;
    const a = Math.min(st.cur.sp | 0, r.d);
    st.cur.sp -= a;
    r.d -= a;
    r.txt = (r.txt || "") + "Thick Coating: " + a + " absorbed by SP · ";
    return r;
  }
});
REG("Headless", {
  order: 30,
  immune: [
    "Spiral Pupils",
    "High-Pitched Shriek",
    "Debilitating Roar",
    "Hypnotic Suggestion",
    "Honeyed Words",
    "Hypnagogic Tone",
    "Help Me",
    "Autosuggestion",
    "Command",
    "Task",
    "Triggered"
  ]
});
// a Cock Virginity is lost with this landed roll: their Cock is Stage 5+ in a Pussy or Ass (user ruling)
function cockTaken(T, p) {
  if (!T || !p || p.type !== "VIO" || (p.using || "Cock") !== "Cock") return false;
  const h = holeFor(p.zone);
  return (h === "Pussy" || h === "Ass") && (T.pen[h] | 0) >= 5;
}
// Herbivore: once their Cock is taken completely (Stage 5+ in a Pussy or Ass; user ruling) it becomes Stud
REG("Herbivore", {
  order: 30,
  landed(A, o, T, p) {
    if (!cockTaken(T, p)) return;
    const stud = E.find(x => x.n === "Stud" && x.b === "Body");
    if (!stud) return;
    o.key = stud.key;
    o.tier = 0;
    return "Herbivore: taken completely, now Stud";
  }
});
REG("Hidden Compartment", {
  ability: {
    ok: () => (isExposed(ST, "Chest") ? "Breasts are exposed" : ""),
    // "One Unequipped Item": an equipped one is offered too and unequipped when hidden (user ruling 2026-11-12)
    ui: () => {
      const mx = hasName(ST, "Gargantuan Mana Jugs") ? 8 : hasName(ST, "Massive Mana Jugs") ? 4 : 2;
      const all = ST.items.filter(o => !o.dropped && !isInteg(o) && BYKEY[o.key]);
      const L = all.filter(o => itemProps(BYKEY[o.key], o).w <= mx);
      return L.length
        ? sel(
            "",
            L.map(o => [o.id, itemName(o) + (o.hidden ? " (hidden)" : o.eq ? " (equipped: unequips it)" : "")]),
            "",
            'class="abil-in" data-in="k" style="width:auto"'
          )
        : `<span class="tiny muted">${all.length ? "no item of Weight " + mx + " or less" : "no items"}</span>`;
    },
    use: i => {
      const o = ST.items.find(x => x.id === i.k);
      if (!o) return false;
      ST.items.forEach(x => {
        if (x.hidden === "cleavage") delete x.hidden;
      });
      if (o.hidden) {
        delete o.hidden;
        return itemName(o) + " taken out";
      }
      const was = !!o.eq;
      if (was) {
        o.eq = false;
        delete o.slot;
        delete o.load;
        itemEvent(ST, o, "unequip");
      }
      o.hidden = "cleavage";
      o.wasHidden = 1;
      return itemName(o) + (was ? " unequipped and" : "") + " hidden in her cleavage";
    }
  }
});
REG("High-Pitched Shriek", {
  special: {
    roll: "ATT",
    noAP: 1,
    once: "turn",
    ok: voiceBlockNS,
    aoe: "near",
    part: "Head",
    noPartPen: 1,
    def: ["STR"],
    noDmg: 1,
    replace: 1,
    info: () => (amdusiasOn(ST) ? { amd: 1 } : {}),
    land: p => {
      let t = "";
      if (p && p.amd) {
        // Amdusias: "Disable Evasion for 1 Turn if Successful"
        addEffect(ST, {
          name: "High-Pitched Shriek",
          src: "Amdusias",
          unique: 1,
          turns: 1,
          dis: ["EVA"],
          note: "Evasion Disabled for 1 Turn (Amdusias)"
        });
        t = " · Evasion Disabled for 1 Turn (Amdusias)";
      }
      if (C.parts.some(x => x.n === "Head")) {
        ST.hp.Head = 0;
        return "Head HP → 0" + t;
      }
      return "no Head" + t;
    }
  }
});
REG("Hold It In", {
  rules: { longEjacDelay: 1 }
});
// Multi-Headed: "Each Head can be given a Different Horn" (its row's horns {head: type})
const hornTier = (st, o, part) => {
  const m = /Extra Horns (\d+)/.exec(part || ""),
    h = m && (recOf(st, "Multi-Headed") || {}).horns;
  return h && h[m[1]] !== "" && h[m[1]] != null ? +h[m[1]] : o.tier | 0;
};
REG("Horny", {
  order: 30,
  physStatus(st, o, L, key) {
    if (key !== "ATT" || !/Horn/.test(usingPart(st))) return;
    const t = hornTier(st, o, usingPart(st));
    if (t === 0) return L.concat([{ n: "Bleed", src: "Horny: Straight" }]);
    if (t === 1)
      return L.concat([
        { n: "Knock Down", src: "Horny: Curved" },
        { n: "Concussed", src: "Horny: Curved" }
      ]);
  },
  boostRules: { hornDouble: 1 },
  // a Horn Attack: Spiral deals Double Damage against Cybernetic Body Parts, Metallic Frame, Armor, Shields and Hardened Body (the
  // Armor / Shield share: spiralX, read where they take the hit); Soft quarters it (Rounded Down)
  send(st, o, P, t) {
    if (P.type !== "ATT" || !/Horn/.test(P.using || "")) return;
    const k = hornTier(st, o, P.using);
    if (k === 2) {
      P.spiralX = 2;
      if (t && (hasName(t, "Metallic Frame") || hasName(t, "Hardened Body") || cyPart(t, P.part || "Main Body"))) {
        P.dmg = (P.dmg | 0) * 2;
        P.label += " (Spiral Horn ×2)";
      }
    } else if (k === 4) {
      P.dmg = fl((P.dmg | 0) / 4);
      P.label += " (Soft Horn ¼)";
    }
  },
  // "While Bound, all Violate Rolls against Oral are Doubled against them … and Evasion is Halved (Rounded Down)"
  mods(st) {
    if (st.bound && st.bound.Horns) return [["EVA/", 2, "Horny: Horns Bound"]];
  },
  targeted(st, o, P) {
    if (st.bound && st.bound.Horns && P.type === "VIO" && P.zone === "O") {
      P.total = (P.total | 0) * 2;
      P.label += " (Horns Bound: Violate against Oral ×2)";
    }
  },
  apOnly: {
    label: "Horns",
    re: /^Horns$/,
    extra: (o, st, h) =>
      mhBonusOn(st, "Horny") ? mhHeads(st, h).filter(n => h(n.replace("Head", "Horns")) > 0).length : 0,
    lost: (st, P, h) => (headBound(st) ? "Head Bound" : apPartLost(st, P, h))
  } // Bound table: Head Bound disables Horny
});
// Incantation: the Spell spoken this Turn (cur.incantCast) takes effect on their Next Turn (singQ / heldIn entries marked incant);
// Taking Damage or a Successful Lewd Roll that Targets Oral interrupts it: the Spell is lost
const incantNow = st => (st.cur.incantCast === st.cur.turn && !st.cur.singRun ? 1 : 0);
// Amdusias, Musical Discord: "Spells are no longer Delayed to their Next Turn"
const incantDelay = st => (amdusiasOn(st) ? 0 : incantNow(st));
function incantBreak(st, why) {
  let n = (st.cur.singQ || []).filter(q => q.incant).length;
  if (st.cur.singQ) st.cur.singQ = st.cur.singQ.filter(q => !q.incant);
  TABS.forEach(t => {
    const L = t.heldIn || [],
      k = L.filter(h => h.incant && h.by === TAB_ID(st));
    n += k.length;
    if (k.length) t.heldIn = L.filter(h => !k.includes(h));
  });
  return n ? " · Incantation interrupted (" + why + "): the Spell is lost" : "";
}
REG("Incantation", {
  order: 10,
  hurt(st, o, p, part, d) {
    if (d > 0) return incantBreak(st, "Damage");
  },
  lewdHit(st, o, p) {
    if (p && p.type === "LEW" && p.zone === "O") return incantBreak(st, "an Oral Lewd");
  },
  // on the turn of an Incantation, no other Spells
  castBlock(st) {
    if (st.cur.incantTurn === st.cur.turn && !st.cur.incant)
      return "An Incantation was spoken this turn: no other Spells";
  },
  ability: {
    once: "turn",
    more: () => mhMore(ST, "Incantation"), // Multi-Headed: +1 Extra Spell Cast per Extra Head above 0 HP
    ok: () => ((ST.pen.Oral | 0) > 0 && !mhMore(ST, "Incantation") ? "Mouth is penetrated" : ""),
    use: () => {
      ST.cur.incant = 1;
      ST.cur.incantTurn = ST.cur.turn;
      delete ST.cur.motionless;
      return "Next Spell: 0 AP, half Mana; it takes effect on their next turn (no other Spells this turn; taking damage or an Oral Lewd interrupts it)";
    }
  }
});
REG("Indomitable", {
  rules: { indomitable: 1 } // Resistance rolled wherever Evasion / Escape / Struggle would be (incDefend, escapeRoll)
  // its damage negation (a Resistance roll) is one of the Damage Negation dice on an incoming hit (dnPlan, indoOn in encounter.js)
});
REG("Intimidation", {
  order: 5,
  orders: { "aura.groupMods": 5.03, damaged: 25 },
  // opponents in their group: −2 Offensive / Evasion / Resistance per Height tier they're above them (×5 for a Super Giant)
  // once they take HP damage the penalties flip to bonuses, lost by each opponent they successfully target
  aura: {
    groupMods(m, o, st, d, mem) {
      if (!mem.includes(m) || isAlly(m, st)) return;
      const n = heightTier(m) - heightTier(st);
      if (n > 0) {
        const hs = fxFlag(m, "heightShift"),
          x = (hasName(m, "Super Giant") || (hs && (hs.flags.heightShift | 0) >= 4) ? 5 : 1) * (mechFull(m) ? 2 : 1),
          I = m.cur.intim; /* Full Mech Mode: ×2 */
        if (I && I.lost.includes(TAB_ID(st))) return;
        const s = I ? 1 : -1;
        return ["OFF", "EVA", "RES"].map(k => [
          k,
          s * 2 * n * x,
          (I ? "Emboldened against " : "Intimidated by ") + tabName(m)
        ]);
      }
    }
  },
  damaged(st, o, r) {
    if (r.d > 0 && st.cur.inBattle && !st.cur.intim) {
      st.cur.intim = { lost: [] };
      r.txt += "Intimidation broken: opponents' penalties become bonuses · ";
    }
    return r;
  },
  always: {
    landed(A, T) {
      if (T)
        TABS.forEach(m => {
          if (m.cur.intim && !isAlly(m, T) && !m.cur.intim.lost.includes(TAB_ID(T))) m.cur.intim.lost.push(TAB_ID(T));
        });
    },
    battleEnd(st) {
      delete st.cur.intim;
    }
  }
});
REG("Invigorating Cum", {
  order: 5,
  rules: { refractoryPlus: 1 }, // Refractory Period +1 turn (actions.js refractoryTurns)
  // whoever they're penetrating restores HP and Mana when they ejaculate
  ejacGift(st, o, forced, manaLost) {
    const out = [];
    const x = rankOf(st).id.type === "Enemy" ? INVIG_CAT[rankOf(st).enemy.cat] || 2 : charLv(st, "Invigorating Cum");
    TABS.forEach(t => {
      if (t === st) return;
      Object.entries(t.penBy || {}).forEach(([hole, b]) => {
        if (!b || b.by !== TAB_ID(st)) return;
        const tC = computeFor(t);
        FERT_T = t; // Zepar
        const [mm, hp] = (forced ? [manaLost, manaLost] : (INVIG_HOLE[hole] || [10, 2]).map(v => v * x)).map(ovfX); // Overflow ×2
        FERT_T = null;
        t.hp["Main Body"] = Math.min(
          tC.maxOf("Main Body"),
          tC.hpOf("Main Body") + fl(hp * blessedF(t, "Loved Existence"))
        );
        t.cur.mm = Math.min(tC.stats.MM, t.cur.mm + mm);
        out.push(tabName(t) + " +" + hp + " HP, +" + mm + " Mana");
      });
    });
    return out.join(" · ");
  }
});
REG("Kegel Expert", {
  reaction: {
    when: p => p.type === "VIO" && p.zone === "P",
    roll: "VIO",
    label: "Kegel (Violate challenge)",
    win: p => {
      const A = tabOf(p.fromId);
      return A ? hitTab(A, penetrator(p), C.stats.BPD) : "";
    },
    lose: "the two Sensitivity Rolls from failing give double PP; Any Cock or Tentacle Ejaculates",
    loseFx: p => {
      p.doubleSens = 1;
      p.ppX = (p.ppX || 1) * 2;
      const A = tabOf(p.fromId);
      if (A && /Cock|Tentacle/.test(p.using || "Cock"))
        A.prompts.push({
          id: uid(),
          title: "Kegel Expert",
          text: tabName(ST) + "'s Pussy squeezes too hard: you Ejaculate.",
          btns: [{ label: "Forced Ejaculation", fn: "ejacForced", arg: -1, cls: "primary" }]
        });
    }
  }
});
REG("Kiss Addiction", {
  order: 20,
  // the target challenges with a Lewd Roll; winning, the kisser makes the Oral Sensitivity Roll instead
  missed(A, o, p, k, T) {
    if (p.sr === "Kiss Addiction" && k === "LEW")
      return " · Kiss Addiction backfires: " + sensAs(A, "O", 0, "Kiss Addiction");
  },
  special: { roll: "LEW", zone: "O", using: "Mouth", def: ["LEW"], land: () => "Oral Sensitivity Roll" } // a kiss: made with the Mouth (user, 2026-11-21)
});
REG("Knotty Tentacle", {
  order: 5,
  // an Ejaculation frees the Knot for the rest of that turn; still inside, it is renewed on their next turn
  ejac(st) {
    st.cur.knotFree = st.cur.turn;
  },
  releaseBlockBy(A, o, t, hole) {
    const s = (t.pen || {})[hole] | 0;
    if (A.cur.knotFree != null && A.cur.knotFree === A.cur.turn) return;
    if (
      s >= (boosted(A, "Knotty Tentacle") ? 3 : 4) &&
      tentWith(A, "Knotty Tentacle", ((t.penBy || {})[hole] || {}).with)
    )
      return "Knotted: can't be released until Defeat or Ejaculation (Knotty Tentacle)";
  }
});
REG("Lead Weight", {
  rules: { chargeFixed: 1 },
  order: 30,
  immune: [
    "Push & Pull",
    "Fling",
    "Separate",
    "Gravity Well",
    "Lift",
    "Lifted",
    "Knock Down",
    "Carry!",
    "Drag!",
    "Exchange"
  ],
  // and every Movement Trait
  immuneTest(st, o, n, b, e) {
    return !!(e && e.g === "Movement");
  },
  // a Spell doubling its bonuses (Overwhelming Force: leadX2) doubles the Violate bonus during Penetration too
  mods(st, o) {
    if (holdsOf(st).pen.length && fxFlag(st, "leadX2")) return [["VIO", 25, fxFlag(st, "leadX2").name]];
  }
});
REG("Lean", {
  apOnly: { label: "Tentacle", re: /^Tentacle$/, lost: apPartLost }
});
// Lip Lock: the kissed one (flags.lipStr) and the kisser (flags.lipKiss) carry the effect; the kiss is a bind on the kissed one's Head
// (user ruling 2026-11-21: it functionally counts as a binding effect), its Bound Roll Strength the Lewd Roll that started it
const lipPair = st => {
  const e = fxNamed(st, "Lip Lock");
  if (!e) return null;
  const o = tabOf(e.flags.lipWith);
  return e.flags.lipKiss ? { kissed: o, kisser: st } : { kissed: st, kisser: o };
};
const lipEnd = st => {
  const pr = lipPair(st);
  if (!pr) return;
  const { kissed, kisser } = pr;
  [kissed, kisser].forEach(x => {
    const f = x && fxNamed(x, "Lip Lock");
    if (f) removeEffect(x, f.id);
  });
  const bb = kissed && (kissed.boundBy || {}).Head;
  if (kissed && kissed.bound.Head && bb && bb.lip) freeLimb(kissed, "Head");
};
// the bind is gone (an Escape at the Head, a Release, any freeing): the kiss ends with it
const lipCheck = st => {
  const pr = lipPair(st);
  if (!pr || !pr.kissed) return;
  const bb = (pr.kissed.boundBy || {}).Head;
  if (!pr.kissed.bound.Head || !bb || !bb.lip || !pr.kisser || bb.by !== TAB_ID(pr.kisser)) {
    lipEnd(st);
    return true;
  }
};
REG("Lip Lock", {
  order: 20,
  special: {
    roll: "LEW",
    zone: "O",
    using: "Mouth",
    land: p => {
      const A = tabOf(p.fromId);
      // one kiss at a time: a new one replaces the old
      lipEnd(ST);
      if (A) lipEnd(A);
      if (ST.bound.Head && !((ST.boundBy || {}).Head || {}).lip) return "their Head is already Bound: no Lip Lock";
      ST.bound.Head = true;
      (ST.boundBy = ST.boundBy || {}).Head = { by: p.fromId, name: p.from, with: "Lip Lock", lip: 1 };
      (ST.boundStr = ST.boundStr || {}).Head = p.total | 0;
      addEffect(ST, {
        name: "Lip Lock",
        src: p.from,
        dis: ["EVA"],
        flags: { lipWith: p.fromId, lipStr: p.total, battleOnly: 1 },
        note:
          "Kissed by " +
          p.from +
          ": the Head is Bound (Escape vs " +
          p.total +
          "); a successful Attack on " +
          p.from +
          " ends it"
      });
      if (A)
        addEffect(A, {
          name: "Lip Lock",
          src: tabName(ST),
          dis: ["EVA"],
          flags: { lipWith: TAB_ID(ST), lipKiss: 1, battleOnly: 1 },
          note: "Kissing " + tabName(ST) + ": Binding them (no Evasion, no change of Position)"
        });
      return "Lip Lock: the Head is Bound (Escape vs " + p.total + "); both lose Evasion";
    }
  },
  always: {
    // an Escape at the Head against the Lewd Roll frees it (actions.js): the kiss ends with the bind
    afterRoll(st) {
      if (fxNamed(st, "Lip Lock") && lipCheck(st)) log("Lip Lock", "the Head is free: the kiss is broken");
    },
    turnStart(st) {
      if (fxNamed(st, "Lip Lock")) lipCheck(st);
    },
    // a successful Attack on the kisser, by anyone, ends it (user ruling 2026-11-21)
    accepted(st, p) {
      const e = fxNamed(st, "Lip Lock");
      if (p.type === "ATT" && e && e.flags.lipKiss) {
        lipEnd(st);
        return " · Lip Lock: the kiss is broken";
      }
    }
  }
});
REG("Lipstick Marking", {
  special: {
    roll: "LEW",
    land: p => {
      const k = SENKEY[p.zone] || "SEN";
      const e = stackFx(
        ST,
        "Lipstick Marks (" + (ZONENAME[p.zone] || p.zone) + ")",
        p.from,
        k,
        2,
        o => o.count + " Mark(s): +" + 2 * o.count + " Sensitivity; remove all for 1 AP"
      );
      if (e) e.rmAP = 1;
      return "Lipstick Mark (+2 Sensitivity)";
    }
  }
});
REG("Long Reach", {
  order: 5,
  rules: { longReach: 1 }, // All Physical Offensive Rolls made with Arms are Doubled against Near Opponents (actions.js)
  // their long Arms are easy to hit: targeting an Arm gets +20 instead of its usual −5 (not Violate / clothing aim)
  targetPen(st, o, v, Rl) {
    const sr = curSR();
    const part = (sr && sr.part) || Rl.vsPart;
    if (Rl.type === "VIO" || Rl.vsAim === "cloth" || !/Arm/.test(part || "")) return;
    const p = computeFor(st).parts.find(x => x.n === part);
    return v - (p ? +(p.pen || 0) : 0) + 20;
  }
});
REG("Lost In The Crowd", {
  order: 5,
  rules: { freeMove: "surrounded" }, // changes Position freely while Surrounded
  groupMods(st, o, d) {
    if (d.dyn === "Outnumber") return [["OFF", -d.allies, "Lost In The Crowd: no Outnumber bonus"]];
  }
});
REG("Loving", {
  apOnly: { label: "Tentacle", re: /^Tentacle$/, lost: apPartLost }
});
// ======================= FRESH FLORA AND FUNNY FUNGA (the Doc of 2026-12-24) =======================
const PLANT_IMM = ["Bleed", "Concussed", "Sweet Suffocation", "Breath Play"];
const plantImmune = (n, b, e) => PLANT_IMM.includes(n) || PLANT_IMM.includes(b) || !!(e && e.g === "Hemokinesis");
const bestials = st =>
  st.chars.filter(
    o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].g === "Non-Human" && BYKEY[o.key].s === "Bestial"
  );
const plantWarn = (st, other) => {
  const L = bestials(st)
    .map(o => BYKEY[o.key].n)
    .concat(hasName(st, other) && !fgHost(st) ? [other] : []);
  return L.length ? ["Incompatible with " + L.join(", ")] : [];
};
const floraRec = st => (st && st.chars && hasName(st, "Fresh Flora") ? recOf(st, "Fresh Flora") : null);
const floraOf = st => {
  const o = floraRec(st);
  return o ? tierName(o) : "";
};
// ---- Root Network: 2 Turns without Changing Position (cur.still), Grounded or Subsurface, the Roots above Zero HP and free
const lowDown = t => ["Grounded", "Subsurface"].includes(elevOf(t));
const rootNet = st =>
  !!st &&
  floraOf(st) === "Root Network" &&
  (st.cur.still | 0) >= 2 &&
  lowDown(st) &&
  computeFor(st).hpOf("Roots") > 0 &&
  !(st.bound || {}).Roots;
// "Near-Ranged Physical Actions towards All Grounded and Subsurface Characters or Items"; "All Far and Distant Roots … are
// incapable of Equipping Items"
const netReach = (st, t) =>
  rootNet(st) && lowDown(t) && (rangeBetween(st, t) === "Near" || (!st.roll.weapon && !st.roll.peUse));
// the inverse: Attack or Lewd Rolls of any Grounded or Subsurface Character against those Roots (a Lewd Roll: Non-Erotic)
const netHit = (a, t) =>
  t !== a &&
  rootNet(t) &&
  lowDown(a) &&
  ((a.roll.type === "ATT" && a.roll.vsPart === "Roots" && a.roll.vsAim !== "item") ||
    (a.roll.type === "LEW" && a.roll.vsZone === "NE" && rangeBetween(a, t) !== "Near"));
// ---- Aromatherapy: the Ointment they secrete now (o.oil), applied with their Lewd Rolls, or dispersed (o.disp)
const floraOils = () => E.filter(e => e.b === "Item" && e.s === "Ointments");
const floraOil = st => {
  const o = floraRec(st);
  return o && tierName(o) === "Aromatherapy" && o.oil ? BYKEY[o.oil] : null;
};
const isLube = e => !!e && e.n === "Lube";
const floraDisp = st => !!(floraOil(st) && floraRec(st).disp && !isLube(floraOil(st)));
function floraApply(st, T, p) {
  const e = floraOil(st),
    part = PE_HOLE_OF[p.zone] || p.part || "Main Body",
    me = TAB_ID(st);
  if (!e) return "";
  T.peApplied = (T.peApplied || []).filter(r => !(r.flora === me && r.key !== e.key && !r.disp)); // Only One Ointment Effect at a time
  const was = T.peApplied.find(r => r.key === e.key && r.part === part && !r.disp);
  if (was) {
    if (Math.max(1, was.stk | 0) >= 3) return e.n + ": already applied Three Times";
    was.stk = Math.max(1, was.stk | 0) + 1;
    was.at = T.cur.turn | 0;
    return e.n + " ×" + was.stk + " (Aromatherapy)";
  }
  const x = pePlaceOn(st, T, { id: uid(), key: e.key, qty: 2 }, { type: "LEW", zone: p.zone, at: part }),
    r = T.peApplied[T.peApplied.length - 1];
  if (r && r.key === e.key) r.flora = me;
  return x + " (Aromatherapy)";
}
const partOut = (t, n) => {
  const S =
    n === "Head"
      ? ["Head"]
      : n === "Main Body"
        ? ["Shoulders", "Chest", "Stomach", "Hips", "Ass", "Genitalia"]
        : /^(Left|Right) (Arm|Leg)$/.test(n)
          ? ["Upper", "Lower"].map(u => n[0] + " " + u + " " + n.split(" ")[1])
          : [];
  return !S.length || S.some(s => isExposed(t, s));
};
const flPay = n => {
  if (auto("abilityCost") && (ST.cur.ap | 0) < n) {
    note("Needs " + n + " AP.");
    return false;
  }
  if (auto("abilityCost")) ST.cur.ap -= neutralAP(ST, n)[0];
  return true;
};
const flSel = (k, L, label) =>
  sel("", L, (L[0] || [""])[0], `class="abil-in" data-in="${k}" style="width:auto" aria-label="${label}"`);
REG("Fresh Flora", {
  order: 32,
  tipNote: "Roots hold one Item for every 10 of their Max HP; every Offensive Roll made with them has −10",
  immuneTest: (st, o, n, b, e) => plantImmune(n, b, e),
  ownWarn: st => plantWarn(st, "Funny Funga"),
  heldSlots(st) {
    const n = fl((computeFor(st).maxOf("Roots") | 0) / 10);
    return n > 0 && computeFor(st).hpOf("Roots") > 0 ? [{ slot: "Roots", multi: 1, max: n, dropOn: "Roots" }] : [];
  },
  mods(st) {
    const R = st.roll || {},
      w = R.weapon && (st.items || []).find(x => x.id === R.weapon);
    if (R.part === "Roots" || (R.type === "ATT" && w && w.slot === "Roots")) return [["OFF", -10, "Roots"]];
  },
  rangeOK(st, o, key) {
    const T = rollTargets();
    return st.roll.part === "Roots" && T.length > 0 && T.every(t => netReach(st, t));
  },
  elemTaken(st, o, el) {
    if (floraOf(st) === "Aromatherapy" && ["Incendium", "Fulgur"].includes(el))
      return { x: 2, txt: "Aromatherapy: Double Damage from " + el };
  },
  rollUI(st, o, type) {
    const e = type === "LEW" && floraOil(st);
    return e ? chk("chars." + st.chars.indexOf(o) + ".oilOff", o.oilOff, "Don't apply " + e.n + " (Aromatherapy)") : "";
  },
  landed(st, o, T, p) {
    return T && p.type === "LEW" && !p.pe && !o.oilOff && floraOil(st) ? floraApply(st, T, p) : "";
  },
  battleStart(st) {
    st.cur.still = 0;
  },
  moved(st) {
    st.cur.still = 0;
  },
  turnStart(st, o, notes) {
    st.cur.still = (st.cur.still | 0) + 1;
    delete o.dispT;
    if (floraOf(st) === "Root Network" && st.cur.still === 2 && lowDown(st)) notes.push("Root Network established");
    if (floraOf(st) !== "Photosynthesis" || o.shade || submerged(st)) return;
    const c = computeFor(st),
      n = fl(c.stats.SP * 0.2),
      L = c.parts.filter(p => c.hpOf(p.n) < c.maxOf(p.n) && partOut(st, p.n));
    if (n > 0 && L.length) notes.push("Photosynthesis: " + L.map(p => healPart(st, p.n, n)).join(", "));
  },
  always: {
    rangeOK(st) {
      const T = rollTargets();
      return T.length > 0 && T.every(t => netHit(st, t));
    },
    send(st, P, t) {
      if (P.type === "LEW" && t && netHit(st, t)) P.part = "Roots";
    },
    // Dispersion: every other character Near has the Ointment's Effect, once, for as long as they stay Near
    sync(st) {
      if (!st.peApplied) st.peApplied = [];
      const S = TABS.filter(t => t !== st && floraDisp(t) && rangeBetween(t, st) === "Near"),
        ok = r => S.some(t => TAB_ID(t) === r.disp && floraOil(t).key === r.key);
      if (st.peApplied.some(r => r.disp && !ok(r))) st.peApplied = st.peApplied.filter(r => !r.disp || ok(r));
      S.forEach(t => {
        const k = floraOil(t).key,
          id = TAB_ID(t);
        if (stillOn(st) || st.peApplied.some(r => r.disp && r.key === k)) return; // "Dispersed Ointments cannot be Stacked"
        st.peApplied.push({
          id: uid(),
          key: k,
          part: "Main Body",
          str: 0,
          od: 0,
          odMax: 0,
          stage: 0,
          dis: false,
          by: id,
          disp: id
        });
      });
    }
  },
  ability: {
    name: "Fresh Flora",
    shown: () => !!floraRec(ST) && floraOf(ST) !== "No Ability",
    ok: () =>
      floraOf(ST) === "Root Network" && !rootNet(ST)
        ? "The Network needs 2 Turns without Changing Position, Grounded or Subsurface (" +
          (ST.cur.still | 0) +
          " so far)"
        : "",
    ui: () => {
      const a = floraOf(ST),
        o = floraRec(ST);
      if (a === "Photosynthesis")
        return `<span class="tiny muted">${o.shade ? "Not in the Sun" : "Outside in the Sun: " + fl(C.stats.SP * 0.2) + " HP per Exposed Body Part each Turn"}</span>`;
      if (a === "Aromatherapy")
        return flSel(
          "act",
          (floraOil(ST) && !isLube(floraOil(ST))
            ? [["disp", "Dispersion " + (o.disp ? "off" : "on") + " (0 AP)"]]
            : []
          ).concat(
            floraOils()
              .filter(e => e.key !== o.oil)
              .map(e => ["oil|" + e.key, (o.oil ? "Switch to " : "Choose ") + e.n + " (2 AP)"])
          ),
          "Aromatherapy"
        );
      const P = vorePrey(ST).filter(t => (fxNamed(t, "Devoured (Vore)").stage | 0) >= 6);
      return (
        flSel(
          "act",
          ST.items
            .filter(x => BYKEY[x.key] && !x.dropped && !x.stored && !isInteg(x))
            .filter(x => hasName(ST, "Vore-ior") || itemProps(BYKEY[x.key], x).w <= 4)
            .map(x => ["I|" + x.id, itemName(x)])
            .concat(P.map(t => ["V|" + TAB_ID(t), tabName(t) + " (Swallowed)"])),
          "Transport"
        ) +
        pickTab(
          TABS.filter(t => t !== ST && rangeBetween(ST, t) !== "Near" && lowDown(t)),
          "Far or Distant character"
        )
      );
    },
    use: i => {
      const a = floraOf(ST),
        o = floraRec(ST),
        [k, ...rest] = String(i.act || "").split("|"),
        id = rest.join("|"); // an entry key has its own "|"
      if (a === "Photosynthesis") {
        o.shade = !o.shade;
        return o.shade ? "Out of the Sun: no Photosynthesis" : "Outside in the Sun";
      }
      if (a === "Aromatherapy") {
        if (k === "oil") {
          if (!flPay(2)) return false;
          o.oil = id;
          if (isLube(BYKEY[id])) o.disp = false;
          return "Secreting " + BYKEY[id].n;
        }
        const m =
          metaKind({ meta: "Metaphysical: Soul" }) &&
          (ST.status || []).some(s => (STATUS[s.name] || {}).t === "Special");
        if (m) return (note("Dispersion (Metaphysical: Soul) is disabled by a Special Status Effect"), false);
        if (o.dispT) return (note("Dispersion was already toggled this Turn"), false);
        o.dispT = ST.cur.inBattle ? 1 : 0;
        o.disp = !o.disp;
        return "Dispersion " + (o.disp ? "on: " + floraOil(ST).n + " to every Near character" : "off");
      }
      const T = tabOf(i.t);
      if (!T || !groupOf(T) || !id) return false;
      if (!flPay(1)) return false;
      if (k === "V") {
        const V = tabOf(id);
        voreRelease(ST, "Transported through the Roots");
        placeIn(V, groupOf(T).id);
        return tabName(V) + " transported Near " + tabName(T);
      }
      const x = ST.items.find(y => y.id === id);
      if (!x) return false;
      const was = pileDrop(ST, x, "Transported through the Roots"),
        A = was && pileOf(was.id),
        q = A && A.findIndex(y => y.o === x);
      if (q >= 0) {
        pileOf(groupOf(T).id).push(A.splice(q, 1)[0]);
      }
      return itemName(x) + " Dropped Near " + tabName(T);
    }
  }
});

// ---- Funny Funga: the Cap's Size is its type, the Ability its second type
const fgRec = st => (st && st.chars && hasName(st, "Funny Funga") ? recOf(st, "Funny Funga") : null);
const fgAbil = st => {
  const o = fgRec(st);
  return o ? (tierOf(BYKEY[o.key], o, 2) || [""])[0] : "";
};
const fgHost = st => fgAbil(st) === "Mushroom Host";
const FG_USES = [1, 2, 4, 8];
const capUp = st => computeFor(st).hpOf("Mushroom Cap") > 0;
function fgEat(t) {
  if (fgRec(t)) return "nothing happens (Funga)";
  const n = computeFor(t).stats.SP;
  t.cur.sp = Math.max(t.cur.sp | 0, n);
  return "SP Fully Restored (" + n + ")";
}
// Infected: the Mushroom Host Characteristic after 5 Turns (cur.fgInf: {by, at})
const INF_NAME = "Infected by Spores";
function fgInfect(T, A) {
  if (isAlly(T, A) || fgRec(T) || fxNamed(T, INF_NAME)) return "";
  const im = immuneTo(T, "Funny Funga: Mushroom Host Infection");
  if (im) return "not Infected (" + im + ")";
  if (bubbleOn(T)) return "not Infected (Purified Bubble)";
  if (fxFlag(T, "noFunga")) return "not Infected (" + fxFlag(T, "noFunga").name + ")";
  addEffect(T, {
    name: INF_NAME,
    src: "Funny Funga",
    flags: { fgAt: (T.cur.turn | 0) + 5, fgBy: TAB_ID(A) },
    note:
      "Becomes a Mushroom Host of " +
      tabName(A) +
      "'s after 5 Turns (Fluconazole, Incendium, Glacialis, Sanitize or Detox prevents it)"
  });
  return "Infected: a Mushroom Host after 5 Turns";
}
function fgTurn(T, by) {
  const e = E.find(x => x.b === "Body" && x.n === "Funny Funga");
  T.chars.push({ id: uid(), key: e.key, tier: 0, tier2: 2, v: 0, k: {}, c: {}, on: true, fgBy: by });
  return "transformed into a Mushroom Host" + (tabOf(by) ? " of " + tabName(tabOf(by)) + "'s" : "");
}
function fgCure(T) {
  const e = fxNamed(T, INF_NAME),
    o = fgRec(T),
    out = [];
  if (e) {
    removeEffect(T, e.id);
    out.push("the Infection is prevented");
  }
  if (o && fgHost(T)) {
    T.chars = T.chars.filter(x => x !== o);
    delete T.hp["Mushroom Cap"];
    out.push("Mushroom Host removed");
  }
  fxList(T)
    .filter(x => x.flags && x.flags.fgOrder)
    .forEach(x => removeEffect(T, x.id));
  if (T.conv && T.conv.src === "Funny Funga") {
    if (T.conv.was) T.side = T.conv.was;
    else delete T.side;
    delete T.conv;
    out.push("back to their own side");
  }
  return out.join(", ");
}
const fluconOf = st =>
  (st.items || []).find(
    o => BYKEY[o.key] && BYKEY[o.key].n === "Pills & Injectables" && /Fluconazole/.test(tierName(o)) && !o.dropped
  );
// [key, label] of the methods st has
const fgMeans = st =>
  [
    ["flu", "Fluconazole", !!fluconOf(st)],
    ["inc", "Incendium", tcElem(st, "Incendium")],
    ["gla", "Glacialis", tcElem(st, "Glacialis")],
    ["san", "Sanitize", tcOwnsTrait(st, "Sanitization")],
    ["det", "Detox", hasName(st, "Detox")]
  ].filter(x => x[2]);
function fgActs() {
  const out = [],
    me = TAB_ID(ST),
    o = fgRec(ST);
  if (fgAbil(ST) === "Edible Cap") out.push(["cap", "Create a Mushroom Piece (1 AP, 5 HP of the Cap)"]);
  if (fgAbil(ST) === "Infectious Spores")
    TABS.filter(t => t !== ST && (fgRec(t) || {}).fgBy === me).forEach(t => {
      out.push(["obey|" + TAB_ID(t), "Compel " + tabName(t) + " to obey"]);
      if (!isAlly(t, ST)) out.push(["join|" + TAB_ID(t), "Compel " + tabName(t) + " to join as an Ally"]);
    });
  const M = fgMeans(ST);
  if (M.length)
    [ST].concat(nearAllies()).forEach(t => {
      const inf = fxNamed(t, INF_NAME),
        host = fgHost(t),
        risk =
          !fgRec(t) &&
          !fxFlag(t, "noFunga") &&
          TABS.some(x => !isAlly(x, t) && x !== t && fgAbil(x) === "Infectious Spores");
      if (inf || host || risk)
        M.forEach(m =>
          out.push([
            "cure|" + TAB_ID(t) + "|" + m[0],
            (host ? "Remove Mushroom Host from " : inf ? "Stop the Infection of " : "Protect from Mushroom Host: ") +
              tabName(t) +
              " (" +
              m[1] +
              ", 1 AP)"
          ])
        );
    });
  return out;
}
REG("Funny Funga", {
  order: 28, // before Avatar and Immortal: a Host's Cap decides
  tipNote: "Distribute HP to the Mushroom Cap: at Zero HP its Spores are Disabled",
  immuneTest: (st, o, n, b, e) =>
    fgHost(st) ? (n === "Bleed" || b === "Bleed") && STATUS_AT === "Mushroom Cap" : plantImmune(n, b, e),
  ownWarn: (st, o) => (fgHost(st) ? [] : plantWarn(st, "Fresh Flora")),
  entryUI: (st, o, list, i) =>
    '<div class="flex small" style="margin-top:4px">Mushroom Cap on the ' +
    sel(
      `${list}.${i}.capAt`,
      [
        ["", "Head"],
        ["Main Body", "Main Body"]
      ],
      o.capAt || "",
      'style="width:auto"'
    ) +
    "</div>",
  // "cannot be Defeated unless the Mushroom Cap HP is Reduced to Zero along with the Main Body"
  defeatAt(st) {
    if (fgHost(st) && !hasName(st, "Avatar") && !fxFlag(st, "unconscious") && capUp(st)) return "no";
  },
  battleStart(st) {
    st.cur.still = 0;
    delete st.cur.myc;
  },
  moved(st) {
    st.cur.still = 0;
  },
  turnStart(st) {
    if (!floraRec(st)) st.cur.still = (st.cur.still | 0) + 1;
  },
  // Mycelial Network: HP or Mana Recovered since the last commit is split with the Grounded and Subsurface Allies
  sync(st) {
    if (fgAbil(st) !== "Mycelial Network" || !st.cur.inBattle) return;
    const c = computeFor(st),
      now = { mm: st.cur.mm | 0, hp: {} },
      was = st.cur.myc;
    c.parts.forEach(p => (now.hp[p.n] = c.hpOf(p.n)));
    if (was && (st.cur.still | 0) >= 1 && lowDown(st)) {
      const L = allies().length || st !== ST ? TABS.filter(t => t !== st && isAlly(t, st) && lowDown(t)) : [];
      const give = (n, get, add) => {
        const s = fl(n / (L.length + 1));
        if (s < 1) return;
        const got = L.map(t => [t, add(t, s)]).filter(x => x[1] > 0);
        const sum = got.reduce((a, x) => a + x[1], 0);
        if (sum) {
          get(sum);
          bcLog(
            st,
            "Mycelial Network",
            n + " Recovered, split with " + got.map(x => tabName(x[0]) + " +" + x[1]).join(", ")
          );
        }
      };
      if (L.length) {
        if (now.mm > was.mm)
          give(
            now.mm - was.mm,
            n => (st.cur.mm = now.mm = now.mm - n),
            (t, s) => {
              const m = Math.min(s, Math.max(0, computeFor(t).stats.MM - (t.cur.mm | 0)));
              t.cur.mm = (t.cur.mm | 0) + m;
              if (t.cur.myc) t.cur.myc.mm = t.cur.mm;
              return m;
            }
          );
        for (const n in now.hp)
          if (was.hp[n] != null && now.hp[n] > was.hp[n])
            give(
              now.hp[n] - was.hp[n],
              x => (st.hp[n] = now.hp[n] = now.hp[n] - x),
              (t, s) => {
                const tc = computeFor(t),
                  q = tc.parts.some(p => p.n === n) ? n : "Main Body",
                  m = Math.min(s, tc.maxOf(q) - tc.hpOf(q));
                if (m <= 0) return 0;
                t.hp[q] = tc.hpOf(q) + m;
                if (t.cur.myc) t.cur.myc.hp[q] = t.hp[q];
                return m;
              }
            );
      }
    }
    st.cur.myc = now;
  },
  special: {
    roll: "ATT",
    label: "Spores",
    cost: { AP: 0 },
    once: "turn",
    noDmg: 1,
    noImbue: 1,
    notSelf: 1,
    using: "Mushroom Cap",
    setup: () => {
      const k = (fgRec(ST) || {}).tier | 0,
        head = (fgRec(ST) || {}).spHead;
      return Object.assign(
        k ? { aoe: ["", "near", "nearFar", "all"][k] } : {},
        k > 1 ? { anyRange: 1 } : {},
        k && head ? { part: "Head" } : {}
      );
    },
    ok: () => {
      if (!capUp(ST)) return "The Mushroom Cap is at Zero HP: Spores Disabled";
      if (ST.bound["Mushroom Cap"]) return "The Mushroom Cap is Bound";
      const t = !((fgRec(ST) || {}).tier | 0) && tabOf(ST.roll.vs);
      return t && rangeBetween(ST, t) !== "Near" ? "A Small Mushroom Cap reaches One Near Character" : "";
    },
    ui: () => {
      const i = ST.chars.indexOf(fgRec(ST));
      return i >= 0 && ST.chars[i].tier | 0
        ? chk("chars." + i + ".spHead", ST.chars[i].spHead, "Aim at their Heads")
        : "";
    },
    info: () => ({ spInf: fgAbil(ST) === "Infectious Spores" ? 1 : 0 }),
    replace: 1,
    land: p => {
      const A = tabOf(p.fromId);
      return (
        "Spores: a bit irritating, no damage" +
        (p.spInf && A && p.part === "Head" ? " · " + (fgInfect(ST, A) || "no Infection") : "")
      );
    }
  },
  always: {
    turnStart(st, notes) {
      const e = fxNamed(st, INF_NAME);
      if (e && st.cur.turn >= e.flags.fgAt) {
        removeEffect(st, e.id);
        if (!fgRec(st)) notes.push(fgTurn(st, e.flags.fgBy));
      }
      // "a Successful Resistance Roll of 70 or Greater at the Beginning of Their Turn anytime they are compelled to obey"
      fxList(st)
        .filter(x => x.flags && x.flags.fgOrder)
        .forEach(x => {
          if (!resCheck(st, 70, "Compelled by the Mushroom")) return;
          removeEffect(st, x.id);
          notes.push("The Mushroom is suppressed: they don't have to obey");
        });
    },
    sync(st) {
      if (!fxFlag(st, "noFunga")) return;
      const o = fgRec(st);
      if (fxNamed(st, INF_NAME) || (o && o.fgBy)) bcLog(st, fxFlag(st, "noFunga").name, fgCure(st));
    }
  },
  ability: {
    name: "Funny Funga",
    shown: () => fgActs().length > 0,
    open: () => fgActs().length > 0,
    skipOnce: () => true,
    ui: () => flSel("act", fgActs(), "Funny Funga"),
    use: i => {
      const [k, id, m] = String(i.act || "").split("|"),
        T = tabOf(id);
      if (k === "cap") {
        if (computeFor(ST).hpOf("Mushroom Cap") < 5) return (note("Needs 5 HP in the Mushroom Cap"), false);
        if (!flPay(1)) return false;
        ST.hp["Mushroom Cap"] = computeFor(ST).hpOf("Mushroom Cap") - 5;
        const n = FG_USES[(fgRec(ST) || {}).tier | 0];
        giveItem(ST, "Consumable Connoisseur", "Mushroom Piece", { shroom: 1, left: n, eq: false });
        return "Mushroom Piece created (" + n + (n > 1 ? " uses)" : " use)");
      }
      if (!T) return false;
      if (k === "obey") {
        addEffect(T, {
          name: "Compelled to obey " + tabName(ST),
          src: "Funny Funga",
          unique: 1,
          flags: { fgOrder: 1 },
          note: "The Mushroom forces them to obey; Resistance 70+ at the start of their Turn suppresses it"
        });
        return tabName(T) + " is compelled to obey";
      }
      if (k === "join") return tabName(T) + " " + convertTo(T, ST, "Permanent", "Funny Funga");
      if (k !== "cure" || !fgMeans(ST).some(x => x[0] === m)) return false;
      if (!flPay(1)) return false;
      let x = "";
      if (m === "flu") {
        const o = fluconOf(ST);
        x = " · " + pillDose(ST, o, T);
        if ((o.qty || 1) > 1) o.qty--;
        else ST.items.splice(ST.items.indexOf(o), 1);
      }
      const was = fgCure(T);
      if (!was && m !== "flu")
        addEffect(T, {
          name: "Protected from Spores",
          src: "Funny Funga",
          unique: 1,
          flags: { noFunga: 1, battleOnly: 1 },
          note: "Can't be given Mushroom Host this battle"
        });
      return tabName(T) + ": " + (was || "protected from Mushroom Host this battle") + x;
    }
  }
});
