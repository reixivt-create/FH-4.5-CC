// Animal Whisper (A Little Beastly): the voice actions its Resistance penalty applies to
const BEASTLY_WHISPER = [
  "Sticks & Stones",
  "Come Get Some",
  "Hypnotic Suggestion",
  "Honeyed Words",
  "Help Me",
  "Command",
  "Task",
  "Triggered"
];
REG("A Little Beastly", {
  order: 50,
  // Beast Empowerment (≥100 PP): +10 BPD and +10 SP per Bestial Characteristic (gained from Animalistic: every Bestial one counts)
  mods(st, o) {
    if (!cOn(st, "Animalistic") || (st.cur.pp | 0) < 100) return;
    const n = st.chars.filter(x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].s === "Bestial").length;
    if (n)
      return [
        ["BPD", 10 * n, "A Little Beastly: Beast Empowerment"],
        ["SP", 10 * n, "A Little Beastly: Beast Empowerment"]
      ];
  },
  // Petting Addiction: Lewd against them +1 AP; Wild Side (1000+ PP): Violate against them +1 AP (with Animalistic)
  aura: {
    apCost(owner, o, st, w) {
      if (st === owner || isAlly(st, owner) || !cOn(owner, "Animalistic") || !rollTargets().includes(owner)) return;
      const k = st.roll.type || "";
      if (k === "LEW" || (k === "VIO" && (owner.cur.pp | 0) >= 1000)) return (w | 0) + 1;
    }
  },
  orders: { "always.turnStart": 50.01 },
  // Animal Whisper (50+ PP): the listed voice actions get −10 Resistance per Bestial Characteristic of the target (raises the roll to beat)
  send(st, o, P, t) {
    if (!t || !cOn(st, "Animalistic") || (st.cur.pp | 0) < 50 || !BEASTLY_WHISPER.includes(P.sr)) return;
    const n = t.chars.filter(x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].s === "Bestial").length;
    if (!n) return;
    P.total = (P.total | 0) + 10 * n;
    P.label = (P.label || "") + " (Animal Whisper: −" + 10 * n + " Resistance)";
  },
  // Heat Valve (300+ PP), 0 AP: Mating Season toggled On / Off, or PP spiked to Max (once per battle)
  ability: {
    label: "Heat Valve",
    ok: () =>
      !cOn(ST, "Animalistic") ? "Animalistic must be active" : (ST.cur.pp | 0) < 300 ? "Needs 300 PP (Heat Valve)" : "",
    ui: () =>
      sel(
        "",
        [
          ["season", "Toggle Mating Season"],
          ["spike", "Spike PP to Max (once per battle)"]
        ],
        "season",
        'class="abil-in" data-in="m" style="width:auto"'
      ),
    use: i => {
      const a = cOn(ST, "Animalistic"),
        S = bcS(a);
      if (i.m === "spike") {
        if (ST.cur.heatSpike) {
          note("PP can only be spiked once per battle.");
          return false;
        }
        ST.cur.heatSpike = 1;
        ST.cur.pp = computeFor(ST).ppMax;
        return "Heat Valve: PP spiked to " + ST.cur.pp;
      }
      S.seasonOff = S.seasonOff ? 0 : 1;
      return "Heat Valve: Mating Season " + (S.seasonOff ? "Off" : "On");
    }
  },
  battleEnd(st) {
    delete st.cur.heatSpike;
  },
  // Needy Mate (600+ PP): a failed Escape, Struggle or Resistance Roll made Successful by making a Non-Erotic Sensitivity Roll
  reaction: {
    has: () => hasName(ST, "A Little Beastly") && !!cOn(ST, "Animalistic") && (ST.cur.pp | 0) >= 600,
    when: p => ["ESC", "STR", "RES"].some(k => (p.done || []).includes(k)),
    label: "Needy Mate (succeed; Non-Erotic Sensitivity Roll)",
    run: () => ({ negate: 1, txt: "Needy Mate: made Successful · " + sensAs(ST, "NE", 0, "Needy Mate") })
  },
  // Demonic: +2 Lewd / Violate per count
  always: {
    turnStart(st) {
      const o = st.traits.find(x => BYKEY[x.key] && BYKEY[x.key].n === "A Little Beastly");
      st.temps = st.temps.filter(e => e.name !== "A Little Beastly (Demonic)");
      if (o && boosted(st, "A Little Beastly") && o.v | 0)
        addEffect(st, { name: "A Little Beastly (Demonic)", src: "Demonic", mods: { LEW: 2 * o.v, VIO: 2 * o.v } });
    }
  }
});
REG("Adaptive Immunity", {
  order: 5,
  orders: { trueImmune: 5.02 },
  rules: { adaptive: 1 },
  // Holy: the last part hurt is immune to True Damage too
  trueImmune(st, o, part) {
    if (boosted(st, "Adaptive Immunity") && st.cur.adaptPart === part)
      return " · Adaptive Immunity: " + part + " is immune to True Damage";
  },
  trueTaken(st, o, part) {
    if (boosted(st, "Adaptive Immunity")) st.cur.adaptPart = part;
  }
});
// ======================= REGISTRY: Blessing / Curse Traits =======================
// One REG("Name", { … }) per entry, in alphabetical order. Slots and their arguments: see reg/core.js.
REG("Adrenaline Rush", {
  order: 50,
  orders: { "always.turnStart": 50.08, "always.defeatAt": 6 },
  // when it ends: Defeated if opponents remain, then the aftermath penalties
  always: {
    defeatAt: st => (fxFlag(st, "rushOut") ? "yes" : undefined),
    turnStart(st, notes) {
      if (st.cur.rushEnd && st.cur.turn >= st.cur.rushEnd) {
        delete st.cur.rushEnd;
        addEffect(st, {
          name: "Adrenaline Rush aftermath",
          src: "Adrenaline Rush",
          mods: { OFF: -50, REACT: -50, SEN: 50, "PD/": 4, "SD/": 4 },
          flags: { battleOnly: 1 },
          note: "For the rest of the battle"
        });
        if (TABS.some(t => t !== st && !isAlly(t, st) && computeFor(t).hpOf("Main Body") > 0)) {
          st.hp["Main Body"] = 0;
          // Defeated, a Heroine below 1000 PP too; ✕ on the effect when their Defeat is undone
          addEffect(st, {
            name: "Unconscious (Adrenaline Rush)",
            src: "Adrenaline Rush",
            unique: 1,
            flags: { rushOut: 1, battleOnly: 1 },
            note: "Defeated: they fell unconscious. The penalties stay even if the Defeat is undone"
          });
          notes.push("Adrenaline Rush over: opponents remain, so they fall unconscious (Defeated)");
        }
      }
    }
  },
  ability: {
    ok: () => (faithActive() ? "" : "Faith must be active"),
    once: "battle",
    use: () => {
      const n = boosted(ST, "Adrenaline Rush") ? 3 : 2;
      addEffect(ST, {
        name: "Adrenaline Rush",
        src: "Faith",
        turns: n,
        mods: { OFF: 50, REACT: 50, SEN: -50, "PD*": 4, "SD*": 4 },
        note: "Rush for " + n + " turns"
      });
      ST.cur.rushEnd = ST.cur.turn + n;
      return "Adrenaline Rush for " + n + " turns";
    }
  }
});
// All-Mother: drinking her Milk (with Lajja) disables the drinker's Curses for a while (Milk Drink and Nurse call it too)
function allMotherDrink(by, t) {
  const o = bOn(by, "Lajja");
  if (!o || !hasName(by, "All-Mother") || t === by) return "";
  const n = Math.ceil(bEff(by, o) / 10);
  const x = bcDisableTraits(t, "", n, "All-Mother");
  if (boosted(by, "All-Mother")) {
    const L = t.bc.filter(c => BYKEY[c.key] && BYKEY[c.key].b === "Curse" && c.str <= bEff(by, o));
    if (L.length)
      t.prompts.push({
        id: uid(),
        title: "All-Mother",
        text: "Remove Curses with Strength up to " + bEff(by, o) + " (only if you are willing).",
        btns: L.map(c => ({ label: "Remove " + BYKEY[c.key].n, fn: "bcRemove", arg: c.id })).concat([
          { label: "Keep them", fn: "none" }
        ])
      });
  }
  return x ? " · All-Mother: " + x : "";
}
REG("All-Mother", {
  order: 5,
  orders: { feedMilk: 5.02 },
  feedMilk(by, o, t) {
    return allMotherDrink(by, t);
  }
});
REG("Alt-Ego", {
  rules: { persona: 1 },
  ability: {
    toggle: () => !!ST.cur.persona,
    use: () => {
      ST.cur.persona = !ST.cur.persona;
      return (
        (ST.cur.persona ? "Persona on: roll modifiers flipped" : "Persona off") +
        (boosted(ST, "Alt-Ego") ? " (as a Reaction)" : "")
      );
    }
  }
});
REG("Autosuggestion", {
  order: 5,
  orders: { "always.turnStart": 5.01 },
  // next turn: the backlash of last turn's self-Commands
  always: {
    turnStart(st, notes) {
      if (!(st.cur.autoSugNext && st.cur.autoSugNext.length)) return;
      const ks = st.cur.autoSugNext;
      delete st.cur.autoSugNext;
      const dis = ks.filter(k => RNAME[k]);
      if (dis.length)
        addEffect(st, {
          name: "Autosuggestion backlash",
          src: "Autosuggestion",
          turns: 1,
          dis,
          note: "Disabled this turn: " + dis.map(k => RNAME[k]).join(", ")
        });
      const q = ks.filter(k => k === "SPELL" || k === "PHYS");
      if (q.length) st.cur.autoSugQuarter = { turn: st.cur.turn, k: q };
      notes.push(
        "Autosuggestion backlash: " +
          ks.map(k => RNAME[k] || (k === "SPELL" ? "Combat Spell damage ¼" : "Physical damage ¼")).join(", ")
      );
    }
  },
  ability: {
    ok: () => {
      const v = voiceBlockNS();
      if (v) return v;
      const a = ST.cur.autoSug;
      const n = a && a.turn === ST.cur.turn ? a.k.length : 0;
      return n >= (boosted(ST, "Autosuggestion") ? 2 : 1) ? "Already used this turn" : "";
    },
    ui: () =>
      sel(
        "",
        Object.entries(AUTOSUG).map(([k, v]) => [
          k,
          (RNAME[k] || (k === "PHYS" ? "Physical" : "Combat Spell")) + ": " + v
        ]),
        "",
        'class="abil-in" data-in="k" style="width:auto"'
      ),
    use: i => {
      if (!i.k) return false;
      const a =
        ST.cur.autoSug && ST.cur.autoSug.turn === ST.cur.turn
          ? ST.cur.autoSug
          : (ST.cur.autoSug = { turn: ST.cur.turn, k: [] });
      a.k.push(i.k);
      (ST.cur.autoSugNext = ST.cur.autoSugNext || []).push(i.k);
      let freed = "";
      if (i.k === "ESC") {
        const L = Object.keys(ST.boundBy || {}).filter(p => ST.bound[p]);
        L.forEach(p => freeLimb(ST, p));
        if (L.length) freed = " · freed: " + L.join(", ");
      }
      return (
        AUTOSUG[i.k] +
        " · next turn: " +
        (i.k === "SPELL" || i.k === "PHYS" ? "Quarter damage" : (RNAME[i.k] || i.k) + " disabled") +
        freed
      );
    }
  }
});
REG("Blaze of Glory", {
  order: 10,
  // "for the Remainder of Battle"
  always: {
    battleEnd(st) {
      st.chars.forEach(o => {
        if (o.blaze) {
          o.on = true;
          delete o.blaze;
        }
      });
    }
  },
  ability: {
    ok: () => (defeatRaw(ST) ? "" : "Only upon Defeat"),
    ui: () => {
      const L = ST.chars.filter(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].b === "Soul");
      return L.length
        ? sel(
            "",
            L.map(o => [o.id, BYKEY[o.key].n]),
            "",
            'class="abil-in" data-in="k" style="width:auto"'
          )
        : '<span class="tiny muted">no Soul Characteristics</span>';
    },
    use: i => {
      const o = ST.chars.find(x => x.id === i.k);
      if (!o) return false;
      o.on = false;
      o.blaze = 1;
      addEffect(ST, {
        name: "Steadfast",
        src: "Blaze of Glory",
        unique: 1,
        turns: 1,
        note: "Defeat nullified this turn"
      });
      const sf = bcRec(ST, "Steadfast");
      if (sf && boosted(ST, "Blaze of Glory")) bcS(sf).need = 10;
      return BYKEY[o.key].n + " burned: Defeat nullified for 1 turn";
    }
  }
});
REG("Blissful Soul", {
  order: 10,
  orders: { rest: 10.02 },
  rest(st, o, kind) {
    if (kind !== "short") return;
    st.bc.forEach(b => {
      if (BYKEY[b.key].b === "Blessing" && b.temp != null && b.temp < b.str) {
        b.temp = boosted(st, "Blissful Soul") ? b.str : Math.min(b.str, b.temp + fl(b.str / 2));
      }
    });
    return "Blissful Soul: Blessing Strength restored" + (boosted(st, "Blissful Soul") ? " fully" : " by half");
  }
});
REG("Blue Balled", {
  order: 10,
  always: {
    ejac(st) {
      const e = fxNamed(st, "Blue Balled");
      if (e) removeEffect(st, e.id);
    }
  }, // it ends once they Ejaculate
  ability: {
    ui: () =>
      pickTab(
        reachOf(ST, "Blue Balled").filter(t => !isAlly(t, ST)),
        boosted(ST, "Blue Balled") ? "Near or Far opponent" : "Near opponent"
      ),
    use: i => {
      const t = tabOf(i.t);
      if (!t) return false;
      addEffect(t, {
        name: "Blue Balled",
        src: tabName(ST),
        mods: { "VIO*": 2 },
        flags: { blueBy: TAB_ID(ST) },
        note: "Can only Ejaculate inside " + tabName(ST) + "'s Pussy; Violate doubled until then"
      });
      return tabName(t) + " Blue Balled";
    }
  }
});
REG("Brilliant Light", {
  order: 5,
  orders: { "always.turnStart": 5.04 },
  // Near allies (Far too with Holy): lowered Blessing Strength recovers 4 per turn
  always: {
    turnStart(st) {
      TABS.filter(t => t !== st).forEach(t => {
        const r = rangeBetween(st, t);
        if (
          isAlly(t, st) &&
          hasName(t, "Brilliant Light") &&
          (r === "Near" || (r === "Far" && boosted(t, "Brilliant Light")))
        )
          st.bc.forEach(o => {
            const e = BYKEY[o.key];
            if (e && e.b === "Blessing" && o.temp != null && o.temp < o.str) {
              o.temp = Math.min(o.str, o.temp + 4);
            }
          });
      });
    }
  }
});
REG("Charm", {
  // Demonic: can switch Pheromone on or off instead
  ability: {
    ui: () =>
      boosted(ST, "Charm") && cOn(ST, "Pheromone")
        ? sel(
            "",
            [
              ["taunt", "Charm Far / Distant opponents"],
              ["toggle", "Switch Pheromone " + (bcS(cOn(ST, "Pheromone")).on ? "off" : "on") + " (1 action)"]
            ],
            "taunt",
            'class="abil-in" data-in="k" style="width:auto"'
          )
        : "",
    use: i => {
      if (i && i.k === "toggle") {
        const o = cOn(ST, "Pheromone");
        bcS(o).on = !bcS(o).on;
        return "Pheromone " + (bcS(o).on ? "on" : "off");
      }
      const L = TABS.filter(t => t !== ST && !isAlly(t, ST) && rangeBetween(ST, t) !== "Near");
      L.forEach(t =>
        addEffect(t, {
          name: "Charm",
          src: tabName(ST),
          unique: 1,
          turns: 1,
          flags: { taunt: TAB_ID(ST) },
          note: "Must target " + tabName(ST) + " this turn"
        })
      );
      return L.length ? "Charmed " + L.map(tabName).join(", ") : "no Far / Distant opponents";
    }
  }
});
REG("Chi Block", {
  special: {
    roll: "ATT",
    cost: { AP: 1 },
    noDmg: 1,
    replace: 1,
    ok: () => {
      const t = ST.roll.vs && tabOf(ST.roll.vs);
      if (!t) return "";
      const c = computeFor(t).cov.parts[ST.roll.srPoint || "Shoulders"];
      if (!c || !c.covered) return "";
      if (boosted(ST, "Chi Block")) return c.top && c.top.armor ? "That pressure point is covered by Armor" : "";
      return "That pressure point is covered";
    },
    ui: () =>
      `<div><label>Pressure point</label>${sel("roll.srPoint", Object.keys(CHI), ST.roll.srPoint || "Shoulders")}</div>`,
    info: () => ({
      point: ST.roll.srPoint || "Shoulders",
      chiTurns: Math.max(1, Math.ceil((bOn(ST, "Seal") ? bEff(ST, bOn(ST, "Seal")) : 20) / 20))
    }),
    // it lasts Seal's Blessing Strength ÷ 20 turns (rounded up)
    land: p => {
      const c = CHI[p.point] || {},
        n = p.chiTurns || 1;
      // a limb point: the aimed part if it is one, else their first such part
      const part = c.part
        ? p.part && c.part.test(p.part)
          ? p.part
          : (computeFor(ST).parts.find(x => c.part.test(x.n)) || {}).n
        : "";
      if (c.part && !part) return p.point + ": they have no such Body Part";
      addEffect(ST, {
        name: "Chi Block: " + (part || p.point),
        src: p.from,
        turns: n,
        dis: c.dis || [],
        flags: Object.assign({}, c.flags || {}, part ? { chiPart: part } : {}),
        note:
          "Disabled: " + (part ? "Any Actions with the " + part : c.txt) + " (" + n + " turn" + (n > 1 ? "s" : "") + ")"
      });
      return (
        (part || p.point) + ": " + (part ? "Any Actions" : c.txt) + " disabled for " + n + " turn" + (n > 1 ? "s" : "")
      );
    }
  },
  order: 5,
  // a Chi Blocked Arm / Tail / Long Tongue / Tentacle can't make Any Actions (a roll using it is refused)
  always: {
    block(st) {
      const p = st.roll && st.roll.part,
        e = p && fxList(st).find(x => x.flags && x.flags.chiPart === p);
      if (e) return ["Chi Block", p + " can't make Any Actions (" + e.name + ")"];
    }
  }
});
REG("Clairvoyance", {
  order: 10,
  orders: { "always.turnStart": 10.1, "always.battleStart": 10.05, rest: 10.05 },
  rest(st, o, kind) {
    if (kind !== "short") return;
    const d = rnd(6);
    st.cur.vision = d;
    if (boosted(st, "Clairvoyance"))
      st.prompts.push({
        id: uid(),
        title: "Clairvoyance",
        text: "The Vision shows turn " + d + ". Holy: reroll it once?",
        btns: [
          { label: "Reroll", fn: "clairReroll", cls: "primary" },
          { label: "Keep", fn: "none" }
        ]
      });
    return "Clairvoyance: a Vision of turn " + d + " of the next battle";
  },
  prompts: {
    clairReroll() {
      const d = rnd(6);
      ST.cur.vision = d;
      log("Clairvoyance", "Rerolled: the Vision shows turn " + d);
    }
  },
  // the Vision: told at the battle start, comes true on its turn, forgotten when the battle ends
  always: {
    battleStart(st) {
      const cl = st.cur.vision;
      if (cl) return "Clairvoyance: the Vision comes true on turn " + cl;
    },
    turnStart(st, notes) {
      if (st.cur.vision && st.cur.vision === st.cur.turn && st.cur.inBattle) {
        addEffect(st, {
          name: "Clairvoyance",
          src: "Clairvoyance",
          unique: 1,
          turns: 1,
          flags: { clairvoyant: 1 },
          note: "Predicted: every action against them is evaded; their actions are Unavoidable"
        });
        notes.push("Clairvoyance: the Vision comes true this turn");
        delete st.cur.vision;
      }
    },
    battleEnd(st) {
      delete st.cur.vision;
    }
  },
  reaction: {
    has: () => !!fxFlag(ST, "clairvoyant"),
    when: () => true,
    label: "Clairvoyance (predicted)",
    run: () => ({ negate: 1, txt: "predicted and avoided" })
  }
});
REG("Clingy Miasma", {
  order: 5,
  orders: { send: 5.07 },
  // a Curse Roll needs two successful Resistance Rolls (three with Demonic)
  send(st, o, P) {
    if (P.type === "CUR") P.clingy = boosted(st, "Clingy Miasma") ? 2 : 1;
  }
});
REG("Cocky Bitch", {
  order: 50,
  orders: { "always.turnStart": 50.03 },
  // Demonic: +1 AP while their Cock isn't inside anyone
  always: {
    turnStart(st) {
      st.temps = st.temps.filter(e => e.name !== "Cocky Bitch (Demonic)");
      if (
        boosted(st, "Cocky Bitch") &&
        st.id.genitals === "Both" &&
        !TABS.some(t =>
          Object.values(t.penBy || {}).some(b => b && b.by === TAB_ID(st) && /Cock/.test(b.with || "Cock"))
        )
      )
        addEffect(st, {
          name: "Cocky Bitch (Demonic)",
          src: "Demonic",
          mods: { AP: 1 },
          note: "+1 Physical Attack or Spell AP with the Cock"
        });
    }
  }
});
REG("Composure", {
  order: 10,
  orders: { "always.sync": 10.3 },
  boostRules: { negativePPDouble: 1 },
  rules: { negativePP: 1 },
  // If Composure is Disabled (or gone), their Negative PP is immediately converted into Positive PP
  always: {
    sync(st) {
      if ((st.cur.pp | 0) < 0 && !regRule(st, "negativePP")) st.cur.pp = -st.cur.pp;
    }
  }
});
REG("Curse Sight", {
  order: 37,
  // for everyone (this record hosts it): the Curse Roll's placement, and the Curses the roller knows their target has
  always: {
    rollUI(st, rtype, ts, R) {
      const t = rollTargets().find(x => x !== st);
      if (!t) return "";
      const L = rtype === "CUR" ? curseLocs(t, R.vsPart || "Main Body") : [],
        K = isAlly(st, t) ? [] : cursesKnown(st, t);
      return (
        (rtype === "CUR"
          ? `<div class="shrink"><label>Placed on</label>${
              L.length
                ? sel(
                    "roll.curLoc",
                    L.map(n => [n, n + " (Resistance " + sgn((BC_LOCS.find(x => x[0] === n) || [0, 0])[1]) + ")"]),
                    L.includes(R.curLoc) ? R.curLoc : L[0],
                    'style="width:auto"'
                  )
                : '<span class="small warnline">no Exposed place there</span>'
            }</div>`
          : "") +
        (K.length
          ? `<div class="small muted" style="flex-basis:100%">Curses you know ${esc(tabName(t))} has: ${esc(K.map(o => BYKEY[o.key].n + " (" + (o.loc || "Stomach") + ")").join(", "))}</div>`
          : "")
      );
    },
    send(st, P, t) {
      if (P.type !== "CUR" || !t || !st.roll.curLoc) return;
      if (curseLocs(t, P.part).includes(st.roll.curLoc)) P.curLoc = st.roll.curLoc;
    }
  },
  rules: { seesCursed: 1 },
  ability: {
    ok: () => (boosted(ST, "Curse Sight") ? "" : "Needs Demonic for the gaze"),
    once: "turn",
    ui: () => {
      const L = [];
      TABS.filter(t => t !== ST && !isAlly(t, ST)).forEach(t =>
        t.bc.forEach(o => {
          const e = BYKEY[o.key];
          if (e && e.b === "Curse" && !o.dis)
            L.push([TAB_ID(t) + "|" + e.n, tabName(t) + ": " + e.n + " (" + o.str + ")"]);
        })
      );
      return L.length
        ? sel("", L, "", 'class="abil-in" data-in="k" style="width:auto"')
        : '<span class="tiny muted">no Cursed opponents</span>';
    },
    use: i => {
      if (!i.k) return false;
      const [id, n] = i.k.split("|");
      const t = tabOf(id);
      if (!t) return false;
      return curseForced(t, n, { by: TAB_ID(ST) });
    }
  }
});
REG("Delayed Disaster", {
  order: 10,
  orders: { "always.turnStart": 10.23 },
  // stored Forced Activations go off on their turn; they're dropped when whoever stored them ends the battle
  always: {
    turnStart(st, notes) {
      if (ENC.delayed)
        ENC.delayed = ENC.delayed.filter(d => {
          if (d.t !== TAB_ID(st) || d.at > st.cur.turn) return true;
          notes.push("Delayed Disaster: " + curseForced(st, d.curse, { by: d.by }));
          return false;
        });
    },
    battleEnd(st) {
      if (ENC.delayed) ENC.delayed = ENC.delayed.filter(x => x.by !== TAB_ID(st));
    }
  },
  ability: {
    cost: () => (boosted(ST, "Delayed Disaster") ? {} : { AP: 1 }),
    ui: () => {
      const L = [];
      TABS.filter(t => t !== ST && !isAlly(t, ST)).forEach(t =>
        t.bc.forEach(o => {
          const e = BYKEY[o.key];
          if (e && e.b === "Curse" && !o.dis) L.push([TAB_ID(t) + "|" + e.n, tabName(t) + ": " + e.n]);
        })
      );
      return (
        (L.length
          ? sel("", L, "", 'class="abil-in" data-in="k" style="width:auto"')
          : '<span class="tiny muted">no Cursed opponents</span>') + numIn("turns from now", 2)
      );
    },
    use: i => {
      if (!i.k) return false;
      const [id, n] = i.k.split("|");
      const t = tabOf(id);
      if (!t) return false;
      const at = t.cur.turn + Math.max(1, +i.n || 1);
      (ENC.delayed = ENC.delayed || []).push({ t: id, curse: n, at, by: TAB_ID(ST) });
      return n + "'s Forced Activation will hit " + tabName(t) + " on their turn " + at;
    }
  }
});
// Empyreal Plane rewards: [label, EP, apply(target, its computed sheet)]
const EMPYREAL = [
  [
    "Sublime: full SP",
    10,
    (t, c) => {
      t.cur.sp = c.stats.SP;
    }
  ],
  [
    "Rich Soul: full Mana",
    20,
    (t, c) => {
      t.cur.mm = c.stats.MM;
    }
  ],
  [
    "Full Belly: full HP",
    30,
    (t, c) => {
      c.parts.forEach(p => (t.hp[p.n] = c.maxOf(p.n)));
    }
  ],
  [
    "Sin Purged: PP 0",
    40,
    t => {
      t.cur.pp = 0;
    }
  ],
  [
    "Everlasting: Spells cost 0 Mana",
    50,
    t =>
      addEffect(t, {
        name: "Everlasting",
        src: "Empyreal Plane",
        unique: 1,
        turns: boosted(ST, "Empyreal Plane") ? 2 : 1,
        flags: { freeMana: 1 },
        note: "All Spells cost 0 Mana while the Plane lasts"
      })
  ],
  [
    "Eternal: invulnerable",
    60,
    t =>
      addEffect(t, {
        name: "Eternal",
        src: "Empyreal Plane",
        unique: 1,
        turns: boosted(ST, "Empyreal Plane") ? 2 : 1,
        flags: { immunePhys: 1, immuneMagic: 1 },
        note: "Invulnerable to all damage"
      })
  ],
  [
    "Absolute: rolls succeed",
    70,
    t =>
      addEffect(t, {
        name: "Absolute",
        src: "Empyreal Plane",
        unique: 1,
        turns: boosted(ST, "Empyreal Plane") ? 2 : 1,
        flags: { autoWin: 1 },
        note: "All rolls automatically succeed while the Plane lasts"
      })
  ],
  [
    "Omniscience: all Traits",
    80,
    t =>
      addEffect(t, {
        name: "Omniscience",
        src: "Empyreal Plane",
        unique: 1,
        turns: boosted(ST, "Empyreal Plane") ? 2 : 1,
        flags: { omni: 1 },
        traits: [],
        note: "Access to all Traits while the Plane lasts: pick the ones to use"
      })
  ],
  [
    "Omnilock: immune to non-damage",
    90,
    t =>
      addEffect(t, {
        name: "Omnilock",
        src: "Empyreal Plane",
        unique: 1,
        turns: boosted(ST, "Empyreal Plane") ? 2 : 1,
        flags: { omnilock: 1 },
        note: "Immune to all non-damage actions"
      })
  ],
  [
    "All-Mighty: infinite damage",
    100,
    t =>
      addEffect(t, {
        name: "All-Mighty",
        src: "Empyreal Plane",
        unique: 1,
        turns: boosted(ST, "Empyreal Plane") ? 2 : 1,
        mods: { "PD*": 999, "SD*": 999 },
        note: "Infinite damage"
      })
  ]
];
const forlornOn = st => {
  const o = cOn(st, "Forlorn");
  return !!o && !!bcS(o).on && !!Object.keys(st.bound || {}).length;
};
REG("Desperate Strength", {
  order: 50,
  orders: { "always.turnStart": 50.02 },
  boostScale(st) {
    if (boosted(st, "Desperate Strength")) return (k, v) => v;
  },
  // Forlorn active (it took hold, every limb bound): Escape results can pass the cap (the ×2 is the entry's condition)
  dice(st, o, D, C0) {
    if (forlornOn(st)) (D.noCap = D.noCap || new Set()).add("ESC");
  },
  // Demonic: Struggle ×2 while every limb is bound
  always: {
    turnStart(st) {
      st.temps = st.temps.filter(e => e.name !== "Desperate Strength (Demonic)");
      if (boosted(st, "Desperate Strength") && forlornOn(st))
        addEffect(st, { name: "Desperate Strength (Demonic)", src: "Demonic", turns: 1, mods: { "STR*": 2 } });
    }
  }
});
// Omniscience: the Traits still to pick from (every Physical and Magic Trait, and Blessing / Curse Trait, they don't have)
const omniTraits = st =>
  E.filter(e => ["Physical", "Magic", "BCTrait"].includes(e.b) && !hasName(st, e.n)).sort((a, b) =>
    a.n < b.n ? -1 : 1
  );
const omniUI = (st, i) =>
  sel(
    "",
    [["", "Use a Trait…"]].concat(omniTraits(st).map(e => [e.key, e.n])),
    "",
    `data-a="omniTake" data-ev="change" data-i="${i}" title="Omniscience: Access To All Traits" style="width:auto"`
  ) + `<button class="sm danger" data-a="rmTemp" data-i="${i}">✕</button>`;
REG("Empyreal Plane", {
  order: 30,
  orders: { "always.send": 5 },
  always: {
    // Omnilock: "Immunity to All Non-Damage Actions": Grapples, Lewd, Violate and Curse Rolls, and any Spell or Trait that deals no Damage
    send(st, P, t) {
      if (t === st || !fxFlag(t, "omnilock")) return;
      if (["GRA", "LEW", "VIO", "CUR"].includes(P.type) || !((P.dmg | 0) > 0)) P.blockedBy = "Omnilock";
    }
  },
  actions: {
    omniTake(el) {
      const e = ST.temps[+el.dataset.i],
        t = BYKEY[el.value];
      if (!e || !t || !(e.flags || {}).omni) return;
      e.traits = (e.traits || []).concat([t.key]);
      log("Omniscience", t.n + " can be used while it lasts");
      commit();
    }
  },
  ability: {
    ok: () => (bOn(ST, "Soteriology") ? "" : "Needs Soteriology"),
    ui: () =>
      sel(
        "",
        EMPYREAL.map((x, j) => [j, x[0] + " (" + x[1] + " EP)"]),
        "",
        'class="abil-in" data-in="k" style="width:auto"'
      ) +
      sel(
        "",
        [
          ["1", "Near"],
          ["2", "Far (×2 EP)"],
          ["4", "Distant (×4 EP)"]
        ],
        "1",
        'class="abil-in" data-in="n" style="width:auto"'
      ),
    use: i => {
      const x = EMPYREAL[+i.k];
      if (!x) return false;
      const mult = +i.n || 1,
        cost = x[1] * mult;
      if ((ST.lvl.ep | 0) < cost) {
        note("Needs " + cost + " EP (have " + (ST.lvl.ep | 0) + ").");
        return false;
      }
      ST.lvl.ep -= cost;
      const rng = mult === 1 ? ["Near"] : mult === 2 ? ["Near", "Far"] : ["Near", "Far", "Distant"];
      const L = [ST].concat(TABS.filter(t => t !== ST && isAlly(t, ST) && rng.includes(rangeBetween(ST, t))));
      L.forEach(t => x[2](t, computeFor(t)));
      return x[0] + " for " + L.map(tabName).join(", ") + " (−" + cost + " EP)";
    }
  }
});
// the other of a Camaraderie pair where either has Entwined Lives
function entwinedWith(st) {
  const cm = TABS.map(t => [t, bOn(t, "Camaraderie")]).find(
    ([t, o]) => o && bcS(o).partner && (t === st || bcS(o).partner === TAB_ID(st))
  );
  if (!cm) return null;
  const x = cm[0] === st ? tabOf(bcS(cm[1]).partner) : cm[0];
  return x && (hasName(cm[0], "Entwined Lives") || hasName(x, "Entwined Lives") || hasName(st, "Entwined Lives"))
    ? x
    : null;
}
REG("Entwined Lives", {
  order: 10,
  orders: { "always.defeat": 10.2, "always.turnStart": 50.06, "always.defeatAt": 2 },
  // a Camaraderie pair where either has Entwined Lives: not Defeated while the other Partner still stands
  always: {
    defeatAt(st) {
      if (!defeatRaw(st)) return;
      const x = entwinedWith(st);
      if (x && !defeatRaw(x)) return "no";
    },
    defeat(st) {
      const cm = TABS.map(t => [t, bOn(t, "Camaraderie")]).find(
        ([t, o]) => o && bcS(o).partner && (t === st || bcS(o).partner === TAB_ID(st))
      );
      if (cm && hasName(cm[0], "Entwined Lives")) {
        const other = cm[0] === st ? tabOf(bcS(cm[1]).partner) : cm[0];
        if (other && computeFor(other).hpOf("Main Body") > 0)
          return " · Entwined Lives: not Defeated while " + tabName(other) + " still stands";
      }
    },
    // Holy: three turns down while the partner stands → full HP
    turnStart(st, notes) {
      const cm = TABS.map(t => [t, bOn(t, "Camaraderie")]).find(
        ([t, o]) => o && bcS(o).partner && (t === st || bcS(o).partner === TAB_ID(st))
      );
      if (cm && boosted(cm[0], "Entwined Lives")) {
        const c = computeFor(st);
        if (c.hpOf("Main Body") <= 0) {
          st.cur.entwined = (st.cur.entwined | 0) + 1;
          if (st.cur.entwined >= 3) {
            c.parts.forEach(p => (st.hp[p.n] = c.maxOf(p.n)));
            st.cur.entwined = 0;
            notes.push("Entwined Lives: all HP restored");
          }
        } else st.cur.entwined = 0;
      }
    }
  }
});
REG("Fatal Obsession", {
  order: 10,
  orders: { lewdHit: 10.06, "always.moveStop": 20, actGate: 10.07, curseIgnore: 10.08 },
  // Demonic: whoever Chained them can't move away from them
  always: {
    moveStop(st, tg, to) {
      if (
        to !== "Near" &&
        TABS.some(t => {
          const c = cOn(t, "Chained");
          return c && bcS(c).by === TAB_ID(st) && boosted(t, "Fatal Obsession");
        })
      )
        return tabName(st) + " is held by a Cursed Chain (Fatal Obsession) and can't move away.";
    }
  },
  // Chained: they ignore All Allies and Other Opponents (no action against anyone but whoever Chained them)
  actGate(st, o, key, spell, ts, T) {
    const ch = fxFlag(st, "chainedTo");
    if (ch && (T || []).some(t => t !== st && TAB_ID(t) !== ch.flags.chainedTo))
      return "Fatal Obsession: " + tabName(st) + " ignores everyone but " + tabName(tabOf(ch.flags.chainedTo) || st);
  },
  // Chained: the Effects of Curses set off by anyone else are ignored
  curseIgnore(st, o, n, by) {
    const ch = fxFlag(st, "chainedTo");
    if (ch && by && by !== st && TAB_ID(by) !== ch.flags.chainedTo) return n + ": ignored (Fatal Obsession)";
  },
  // Chained: Lewd / Violate from anyone else is ignored
  lewdHit(st, o, p) {
    const ch = fxFlag(st, "chainedTo");
    if (ch && p.fromId !== ch.flags.chainedTo) {
      p.noSens = 1;
      return " · Fatal Obsession: ignored";
    }
  }
});
// Feel The Love: the MR from resisting Violove (its counter, raised by Violove's record) lasts for the rest of the battle
REG("Feel The Love", {
  order: 30,
  battleEnd(st, o) {
    o.v = 0;
  }
});
// the two d4 of a Flashed character's turn: only that Offensive and that Reactionary Roll can be used
function flashRoll(e) {
  const a = rnd(4),
    b = rnd(4);
  e.dis = ["GRA"].concat(
    FLASH_OFF.filter((r, i) => i !== a - 1),
    FLASH_REACT.filter((r, i) => i !== b - 1)
  );
  e.note =
    "Blinded: this turn only " +
    RNAME[FLASH_OFF[a - 1]] +
    " (Offensive) and " +
    RNAME[FLASH_REACT[b - 1]] +
    " (Reactionary); unusable rolls waste the AP";
  return "d4 = " + a + " (" + RNAME[FLASH_OFF[a - 1]] + "), d4 = " + b + " (" + RNAME[FLASH_REACT[b - 1]] + ")";
}
const FLASH_OFF = ["ATT", "LEW", "CUR", "VIO"],
  FLASH_REACT = ["EVA", "ESC", "STR", "RES"];
REG("Flasher", {
  order: 10,
  // the Flashed roll two d4 at the start of each of their turns: only that Offensive and that Reactionary Roll can be used
  always: {
    turnStart(st, notes) {
      const e = fxNamed(st, "Flashed");
      if (!e) return;
      notes.push("Flashed: " + flashRoll(e));
    }
  },
  ability: {
    ok: () =>
      fxFlag(ST, "glow")
        ? (ST.cur.flasher | 0) >= (boosted(ST, "Flasher") ? 2 : 1)
          ? "Already used this battle"
          : ""
        : "Glow must be active",
    use: () => {
      ST.cur.flasher = (ST.cur.flasher | 0) + 1;
      const n = Math.min(5, ST.bc.filter(o => BYKEY[o.key] && BYKEY[o.key].b === "Curse").length);
      const L = nearOf(ST);
      const dk = L.map(t => darkDisperse(t, "Flasher")).filter(Boolean); // light disperses a Void or a Shadow
      // the dice for the turn they are in now too: with One Curse it lasts just that turn
      L.filter(t => TABS.includes(t)).forEach(t => {
        const e = addEffect(t, {
          name: "Flashed",
          src: tabName(ST),
          unique: 1,
          turns: n,
          note: "Blinded: roll two d4 each turn for which Offensive (Attack/Lewd/Curse/Violate) and Reactionary (Evasion/Escape/Struggle/Resistance) Roll to use; unusable rolls waste the AP"
        });
        if (e) bcLog(t, "Flashed", flashRoll(e));
      });
      return (
        (L.length ? L.map(tabName).join(", ") + " blinded for " + n + " turn(s)" : "nobody is Near") +
        (dk.length ? " · " + dk.join(" · ") : "")
      );
    }
  }
});
REG("Freedom", {
  order: 30,
  // +2 Lewd / Violate / Evasion per Equipped Clothing Item with the Slutty Style: counted from the worn clothing
  vAuto(st) {
    return (st.simpleCloth ? [] : st.clothes).filter(c => c.eq !== false && styleOf(c) === "Slutty").length;
  },
  vAutoWhy: () => "Equipped clothing with the Slutty Style",
  sync(st, o) {
    const v = REGS.Freedom.vAuto(st, o);
    if (o.v !== v) o.v = v;
  },
  boostScale(st) {
    if (boosted(st, "Freedom")) return (k, v) => v * 2;
  }
});
REG("Generous Split", {
  boostRules: { generousFull: 1 },
  rules: { generousSplit: 1 }
});
REG("Glitter Glue", {
  ability: {
    ok: () => (boosted(ST, "Glitter Glue") ? "" : "Needs Holy"),
    toggle: () => !ST.cur.glitterOff,
    use: () => {
      ST.cur.glitterOff = !ST.cur.glitterOff;
      return ST.cur.glitterOff ? "Glitter Glue off" : "Glitter Glue on";
    }
  }
});
REG("Glutton", {
  order: 40,
  // a forced Ejaculation not made by the end of that turn doesn't carry the doubled Cum penalties to a later one
  always: {
    turnStart(st) {
      delete st.cur.cumX;
    },
    battleEnd(st) {
      delete st.cur.cumX;
    }
  },
  ability: {
    // "They can even force their own Cock or Tentacle as well"
    ui: () =>
      ST.id.genitals === "Cock" || ST.id.genitals === "Both" || computeFor(ST).parts.some(p => /Tentacle/.test(p.n))
        ? sel(
            "",
            [
              ["", "whoever is penetrating them"],
              ["self", "their own"],
              ["all", "both"]
            ],
            "",
            'class="abil-in" data-in="w" style="width:auto" aria-label="Who Ejaculates"'
          )
        : "",
    use: i => {
      const w = (i && i.w) || "",
        L = (w === "self" ? [] : Object.values(ST.penBy || {}).map(b => b && tabOf(b.by)))
          .concat(w ? [ST] : [])
          .filter((t, j, a) => t && a.indexOf(t) === j);
      L.forEach(A => {
        addEffect(A, {
          name: "Glutton (drained)",
          src: tabName(ST),
          turns: 1,
          dis: ALL_ROLLS,
          note: "Drained dry: no actions for 1 turn"
        });
        // read by cumHook on this Ejaculation: the Cum penalties multiplier, and Ejaculation disabled for 3 turns afterwards
        A.cur.cumX = { t: TAB_ID(ST), x: boosted(ST, "Glutton") ? 0.5 : 2, refr: 3 };
        A.prompts.push({
          id: uid(),
          title: "Glutton",
          text:
            tabName(ST) +
            " forces you to Ejaculate (Cum penalties " +
            (boosted(ST, "Glutton") ? "halved, rounded down" : "doubled") +
            ").",
          btns: [{ label: "Forced Ejaculation", fn: "ejacForced", arg: -1, cls: "primary" }]
        });
      });
      return L.length ? "Forcing " + L.map(tabName).join(", ") + " to Ejaculate" : "nobody is penetrating you";
    }
  }
});
const forbStr = st => (boosted(st, "Forbearance") ? 100 : 50); // Holy: Increased to 100 Blessing Strength
REG("Forbearance", {
  order: 40,
  // EP awarded: every 1000 earned adds a free grant (o.v)
  epGain(st, o, n) {
    const was = o.epEarned | 0;
    o.epEarned = was + Math.max(0, n | 0);
    const k = Math.floor(o.epEarned / 1000) - Math.floor(was / 1000);
    if (k > 0) {
      o.v = (o.v | 0) + k;
      (st.log = st.log || []).unshift({
        title: "Forbearance",
        body: k + " free Chaste Blessing(s) to grant (Strength " + forbStr(st) + ", no EP increase)",
        turn: st.cur.turn,
        t: Date.now()
      });
    }
    return n;
  },
  ability: {
    name: "Grant a Chaste Blessing (Forbearance)",
    ok: () => {
      const o = recOf(ST, "Forbearance");
      return o && (o.v | 0) > 0 ? "" : "No free grant: one comes with every 1000 EP earned";
    },
    ui: () =>
      sel(
        "",
        E.filter(e => e.b === "Blessing" && e.g === "Chaste Blessing").map(e => [e.key, e.n]),
        "",
        'class="abil-in" data-in="k" style="width:auto"'
      ) +
      sel(
        "",
        [[TAB_ID(ST), tabName(ST) + " (themself)"]].concat(
          TABS.filter(t => t !== ST && isAlly(t, ST)).map(t => [TAB_ID(t), tabName(t)])
        ),
        "",
        'class="abil-in" data-in="t" style="width:auto"'
      ),
    use: i => {
      const o = recOf(ST, "Forbearance"),
        e = BYKEY[i.k],
        t = tabOf(i.t) || ST;
      if (!o || !e || (o.v | 0) < 1) return false;
      o.v--;
      t.bc.push({
        id: uid(),
        key: e.key,
        str: forbStr(ST),
        temp: forbStr(ST),
        s: {},
        loc: "Stomach",
        tier: 0,
        c: {},
        k: {},
        v: e.v ? e.v[1] : 0,
        by: t === ST ? "self" : TAB_ID(ST),
        epFree: 1
      });
      return (
        e.n + " granted to " + tabName(t) + " (Strength " + forbStr(ST) + ", no EP increase)" + corrBlessing(t, ST)
      );
    }
  }
});
REG("Godly", {
  order: 5,
  orders: { trueImmune: 5.01 },
  rules: { directImmuneZeroPP: 1 },
  trueImmune(st) {
    if (st.cur.pp <= 0 && boosted(st, "Godly")) return " · Godly: immune to True Damage"; // Negative PP (Composure) counts as 0
  }
});
// Handholding: each partner's effect names the Occupied Hand (flags.hand), the partner (flags.handWith) and, on the Ally, whose Roll
// Modifiers they may use (flags.handMods: the one with Handholding); cur.handOwn: the Ally chose to keep their own
const handFx = st => (st && (st.temps || []).find(e => e.flags && e.flags.handWith)) || null;
const armsOf = st => computeFor(st).parts.filter(p => /Arm/.test(p.n));
const handSel = (k, L, label) =>
  sel("", L, (L[0] || [""])[0], `class="abil-in" data-in="${k}" style="width:auto" aria-label="${label}"`);
function handLetGo(st) {
  const e = handFx(st);
  if (!e) return "";
  const o = tabOf(e.flags.handWith);
  removeEffect(st, e.id);
  const e2 = o && handFx(o);
  if (e2 && e2.flags.handWith === TAB_ID(st)) removeEffect(o, e2.id);
  [st, o].forEach(x => x && delete x.cur.handOwn);
  return "let go of " + (o ? tabName(o) : "their partner") + "'s hand";
}
let HAND_IN = false; // the partner's modifiers being read
REG("Handholding", {
  order: 32,
  always: {
    // the Occupied Hand can't make Actions: with that Arm, or with what it holds
    block(st) {
      const e = handFx(st),
        R = st.roll;
      if (!e) return;
      const it = R.weapon && (st.items || []).find(o => o.id === R.weapon);
      if (R.part === e.flags.hand || (it && it.slot === e.flags.hand))
        return ["Holding hands", e.flags.hand + " is occupied: it can't make Actions"];
    },
    caps(st, C0) {
      const e = !HAND_IN && handFx(st),
        o = e && e.flags.handMods && !st.cur.handOwn ? tabOf(e.flags.handWith) : null;
      if (!o) return;
      HAND_IN = true;
      const keep = ST;
      try {
        ST = o;
        const P = compute(o).rolls;
        for (const r of ROLLS) C0.rolls[r] = Object.assign({}, P[r]);
      } finally {
        ST = keep;
        HAND_IN = false;
      }
    },
    rollUI(st) {
      const e = handFx(st);
      if (e && e.flags.handMods)
        return `<div class="shrink"><label>Holding hands</label>${chk("cur.handOwn", st.cur.handOwn, "Use their own Roll Modifiers (not " + tabName(tabOf(e.flags.handWith) || { id: {} }) + "'s)")}</div>`;
    },
    // apart, or the partner gone or defeated: it ends
    sync(st) {
      const e = handFx(st);
      if (!e) return;
      const o = tabOf(e.flags.handWith);
      if (!o || !handFx(o) || rangeBetween(st, o) !== "Near") handLetGo(st);
    }
  },
  ability: {
    get cost() {
      return handFx(ST) ? {} : { AP: 1 };
    },
    toggle: () => !!handFx(ST),
    ok: () => (handFx(ST) || bOn(ST, "Love") ? "" : "Needs Love"),
    ui: () =>
      handFx(ST)
        ? ""
        : pickTab(
            nearOf(ST).filter(t => isAlly(t, ST)),
            "Near ally"
          ) +
          handSel(
            "h",
            armsOf(ST).map(p => [p.n, "with their " + p.n]),
            "Their hand"
          ) +
          handSel(
            "h2",
            [
              ["Right Arm", "the ally's Right Arm"],
              ["Left Arm", "the ally's Left Arm"]
            ],
            "The ally's hand"
          ),
    use: i => {
      if (handFx(ST)) return handLetGo(ST);
      const t = tabOf(i.t);
      if (!t) return false;
      if (handFx(t)) {
        note(tabName(t) + " is already holding hands.");
        return false;
      }
      const hand = (x, h) => (armsOf(x).some(p => p.n === h) ? h : (armsOf(x)[0] || { n: "" }).n),
        mine = hand(ST, i.h || "Left Arm"),
        theirs = hand(t, i.h2 || "Right Arm");
      if (!mine || !theirs) {
        note((mine ? tabName(t) : tabName(ST)) + " has no hand to hold.");
        return false;
      }
      const put = (x, y, h, m) =>
        addEffect(x, {
          name: "Holding hands",
          src: tabName(ST),
          unique: 1,
          flags: Object.assign({ hand: h, handWith: TAB_ID(y) }, m ? { handMods: 1 } : {}),
          note:
            h +
            " can't make Actions" +
            (m ? "; rolls with " + tabName(y) + "'s Roll Modifiers if they wish" : "") +
            (boosted(ST, "Handholding") ? "; may cast with their partner's Mana" : "")
        });
      put(ST, t, mine);
      put(t, ST, theirs, 1);
      return "Holding hands with " + tabName(t) + " (" + mine + " and their " + theirs + ")";
    }
  }
});
REG("Impeccable Timing", {
  rules: { imperiousBarrier: 1 },
  ability: {
    ok: () =>
      boosted(ST, "Impeccable Timing")
        ? ST.cur.sp < spCut(ST, 20)
          ? "Needs " + spCut(ST, 20) + " SP"
          : ""
        : "Needs Holy",
    use: () => {
      ST.cur.sp -= spCut(ST, 20);
      addEffect(ST, {
        name: "Imperious (Impeccable Timing)",
        src: "Holy",
        turns: 1,
        dice: { ATT: 200, GRA: 200, LEW: 200, CUR: 200, VIO: 200, EVA: 200, ESC: 200, STR: 200, RES: 200 },
        note: "Imperious for 1 turn (Barrier, Chastity and Shield also d200)"
      });
      return "Imperious for 1 turn (−20 SP)";
    }
  }
});
REG("Infection", {
  order: 10,
  // a new Curse also tries to infect allies of the target who have it on their Favored list (same group; not Distant with Holy)
  cursePlaced(A, o, T, e, str, loc, by) {
    const g = groupOf(T);
    let t = "";
    const L = TABS.filter(
      x =>
        x !== T &&
        isAlly(x, T) &&
        (boosted(A, "Infection") ? rangeBetween(T, x) !== "Distant" : g && groupOf(x) === g) &&
        (x.favored || "")
          .toLowerCase()
          .split(/\n/)
          .map(s => s.trim())
          .includes(e.n.toLowerCase()) &&
        !x.bc.some(b => b.key === e.key)
    );
    L.forEach(x => {
      const ok = rollCheck(x, "RES", str, "Infection (" + e.n + ")");
      if (!ok) {
        x.bc.push({ id: uid(), key: e.key, str, temp: str, loc, tier: 0, c: {}, k: {}, v: e.v ? e.v[1] : 0, by });
        t += " · Infection: " + tabName(x) + " also Cursed" + corrCursed(x, tabOf(by));
      } else t += " · Infection: " + tabName(x) + " resisted";
    });
    return t;
  }
});
const semConvFrom = (st, o, A) => {
  o.from = [...new Set((o.from || []).concat(TAB_ID(A)))];
  return "Semen Conversion: " + tabName(A) + "'s Traits can be assimilated (one per battle)";
};
REG("Semen Conversion", {
  order: 10,
  // Default Traits Zero, none from Level Ups or Sacrifice Exchange; Traits it assimilates use no Trait Points (engine.js)
  rules: { semConvTP: 1 },
  orders: { semen: 10.05, pregResisted: 10.01 },
  // "This requires her to make a Successful Resistance Roll against Impregnation or have Empty Cradle": the Semen of whoever she
  // resisted (pregResisted), or any Semen with Empty Cradle (the noPreg flag)
  semen(st, o, hole, A) {
    if (!A || hole !== "Pussy" || !computeFor(st).flags.noPreg) return;
    return semConvFrom(st, o, A);
  },
  pregResisted(st, o, A) {
    return semConvFrom(st, o, A);
  },
  ability: {
    name: "Assimilate a Trait (Semen Conversion)",
    ok: () => {
      const o = recOf(ST, "Semen Conversion");
      if (ST.preg && (ST.preg.stage || ST.preg.due)) return "Impregnated: not until she has given Birth";
      if (!o || !(o.from || []).length)
        return "Needs Semen in her Womb first (a Successful Resistance Roll against Impregnation, or Empty Cradle)";
      return o.usedBattle ? "One Trait per battle" : "";
    },
    ui: () => {
      const o = recOf(ST, "Semen Conversion") || {};
      const L = (o.from || [])
        .map(tabOf)
        .filter(Boolean)
        .flatMap(A =>
          (A.traits || [])
            .filter(x => BYKEY[x.key] && !ST.traits.some(y => y.key === x.key))
            .map(x => [x.key, BYKEY[x.key].n + " (" + tabName(A) + ")"])
        );
      return L.length
        ? sel("", L, "", 'class="abil-in" data-in="k" style="width:auto"')
        : '<span class="tiny muted">no Trait to take</span>';
    },
    use: i => {
      const o = recOf(ST, "Semen Conversion"),
        e = BYKEY[i.k];
      if (!o || !e) return false;
      ST.traits.push({
        id: uid(),
        key: e.key,
        tier: 0,
        tier2: 0,
        v: e.v ? e.v[1] : 0,
        k: {},
        c: {},
        on: true,
        by: "Semen Conversion"
      });
      o.usedBattle = 1;
      return (
        e.n + " assimilated (permanent; she needs a Successful Resistance Roll against Impregnation or Empty Cradle)"
      );
    }
  },
  battleEnd(st, o) {
    delete o.usedBattle;
    delete o.from;
  }
});
REG("Info Seducer", {
  order: 10,
  orders: { semen: 10.04 },
  // Semen from an opponent shows their weakness: allies deal double damage to them this battle
  semen(st, o, hole, A) {
    if (!A || isAlly(A, st)) return;
    (ENC.infoSeduced = ENC.infoSeduced || []).push({
      t: TAB_ID(A),
      side: sideOf(st),
      x: boosted(st, "Info Seducer") ? 2 : 2
    });
    return "Info Seducer: " + tabName(A) + "'s weakness is shown (allies deal double damage)";
  },
  // Milk from an opponent works the same way
  milk(st, o, A) {
    return REGS["Info Seducer"].semen(st, o, "Outside", A);
  },
  always: {
    battleEnd(st) {
      if (ENC.infoSeduced) ENC.infoSeduced = ENC.infoSeduced.filter(x => x.t !== TAB_ID(st));
    }
  }
});
REG("Justice Enforcer", {
  order: 5,
  // True Damage on a Damned target (Sinful with Holy) hits every body part
  trueParts(st, o, T, part) {
    if (STAGE_ORDER.indexOf(C.stage) < STAGE_ORDER.indexOf(boosted(st, "Justice Enforcer") ? "Sinful" : "Damned"))
      return;
    const L = C.parts.map(x => x.n);
    return [L, L.length > 1 ? "every body part (Justice Enforcer)" : part];
  }
});
const LESSER_KEY_D = [
  "Bael",
  "Agares",
  "Vassago",
  "Samigina",
  "Marbas",
  "Valefor",
  "Amon",
  "Barbatos",
  "Paimon",
  "Buer",
  "Gusion",
  "Sitri",
  "Beleth",
  "Leraje",
  "Eligos",
  "Zepar",
  "Botis",
  "Bathin",
  "Sallos",
  "Purson",
  "Marax",
  "Ipos",
  "Aim",
  "Naberius",
  "Glasya-Labolas",
  "Bune",
  "Ronove",
  "Berith",
  "Astaroth",
  "Forneus",
  "Foras",
  "Asmoday",
  "Gaap",
  "Furfur",
  "Marchosias",
  "Stolas",
  "Phenex",
  "Halphas",
  "Malphas",
  "Raum",
  "Focalor",
  "Vepar",
  "Sabnock",
  "Shan",
  "Vine",
  "Bifrons",
  "Vual",
  "Haagenti",
  "Crocell",
  "Furcas",
  "Balam",
  "Alloces",
  "Caim",
  "Murmur",
  "Orobas",
  "Gremory",
  "Ose",
  "Amy",
  "Orias",
  "Vapula",
  "Zagan",
  "Volac",
  "Andras",
  "Haures",
  "Andrealphus",
  "Cimeies",
  "Amdusias",
  "Belial",
  "Decarabia",
  "Seere",
  "Dantalion",
  "Andromalius"
];
REG("Lesser Key", {
  order: 10,
  // "for the Remainder of Battle": the Authority goes with it
  always: {
    battleEnd(st) {
      if ((st.items || []).some(o => o.lesserKey)) st.items = st.items.filter(o => !o.lesserKey);
    }
  },
  prompts: {
    lesserKeyReroll(a) {
      const D = LESSER_KEY_D;
      const i = ST.items.findIndex(o => o.label === "Authority of " + a.n);
      if (i >= 0) ST.items.splice(i, 1);
      const r = rnd(72),
        n = D[r - 1];
      const it = E.find(e => e.b === "Item" && e.n.includes(n));
      if (it)
        ST.items.push({
          id: uid(),
          key: it.key,
          tier: 0,
          tier2: 0,
          v: 0,
          k: {},
          c: {},
          on: true,
          eq: true,
          qty: 1,
          mods: [],
          label: "Authority of " + n,
          lesserKey: 1
        });
      log("Lesser Key", "Rerolled: d72 = " + r + ", the Authority of " + n);
    }
  },
  ability: {
    once: "battle",
    ok: () => (bOn(ST, "Solomon") ? "" : "Needs Solomon"),
    use: () => {
      const D = LESSER_KEY_D;
      const r = rnd(72),
        n = D[r - 1];
      ST.cur.ap = 0;
      const it = E.find(e => e.b === "Item" && e.n.includes(n));
      if (it)
        ST.items.push({
          id: uid(),
          key: it.key,
          tier: 0,
          tier2: 0,
          v: 0,
          k: {},
          c: {},
          on: true,
          eq: true,
          qty: 1,
          mods: [],
          label: "Authority of " + n,
          lesserKey: 1
        });
      if (boosted(ST, "Lesser Key"))
        ST.prompts.push({
          id: uid(),
          title: "Lesser Key",
          text: "The d72 gave " + n + ". Holy: reroll it once?",
          btns: [
            { label: "Reroll", fn: "lesserKeyReroll", arg: { n }, cls: "primary" },
            { label: "Keep", fn: "none" }
          ]
        });
      return (
        "d72 = " +
        r +
        ": the Authority of " +
        n +
        " for the rest of the battle" +
        (it ? " (its Seal is added to your items)" : "")
      );
    }
  }
});
REG("Life Advice", {
  order: 10,
  // one Level per ally per Long Rest: the list of allies helped clears on each Long Rest
  rest(st, o, kind) {
    if (kind === "long") st.cur.lifeAdvised = [];
  },
  ability: {
    ok: () => (inBattle() ? "Only during a Long Rest" : ST.lvl.level <= 1 ? "Already Level 1" : ""),
    ui: () => pickTab(allies(), "ally"),
    use: i => {
      const t = tabOf(i.t);
      if (!t) return false;
      const done = (ST.cur.lifeAdvised = ST.cur.lifeAdvised || []);
      if (done.includes(TAB_ID(t))) {
        note(tabName(t) + " already got a Level from Life Advice this Long Rest.");
        return false;
      }
      done.push(TAB_ID(t));
      const n = boosted(ST, "Life Advice") ? 2 : 1;
      t.lvl.level += n;
      ST.lvl.level = Math.max(1, ST.lvl.level - n);
      return (
        tabName(t) + " Level +" + n + ", " + tabName(ST) + " Level −" + n + " (the lost level-up bonuses are gone)"
      );
    }
  }
});
// Malicious / Miraculous Gift: infuse an item with a Curse / Blessing Trait (Holy / Demonic: anyone's item)
const bcTraitOf = (kind, st) =>
  E.filter(e => e.b === kind)
    .map(e => [e.n, E.find(x => x.b === "BCTrait" && x.n === e.trait)])
    .filter(([, t]) => t);
// Malicious Gift: "Malignus can allow them to Target Items without needing them to be in their possession"; "give a matching Curse
// Trait to a Tsukumogami Item that already has a Curse placed on it" (giftMatch: the Curse Traits of the Curses on such Items)
const giftWide = (st, kind) =>
  kind === "Blessing" ? boosted(st, "Miraculous Gift") : boosted(st, "Malicious Gift") || hasName(st, "Malignus");
const giftMatch = o =>
  hasModN(o, "Tsukumogami")
    ? (o.curses || [])
        .map(c => BYKEY[c.key] && E.find(x => x.b === "BCTrait" && x.n === BYKEY[c.key].trait))
        .filter(Boolean)
    : [];
function giftUI(kind) {
  const wide = giftWide(ST, kind);
  const L = (wide ? TABS.flatMap(t => t.items) : ST.items).filter(o => BYKEY[o.key]);
  const T = ST.traits.filter(
    o =>
      o.on !== false &&
      BYKEY[o.key] &&
      BYKEY[o.key].b === "BCTrait" &&
      E.some(e => e.b === kind && e.trait === BYKEY[o.key].n)
  );
  if (kind === "Curse")
    L.forEach(o =>
      giftMatch(o).forEach(x => {
        if (!T.some(y => y.key === x.key)) T.push({ key: x.key });
      })
    );
  return (
    (L.length
      ? sel(
          "",
          L.map(o => [o.id, itemName(o)]),
          "",
          'class="abil-in" data-in="k" style="width:auto"'
        )
      : '<span class="tiny muted">no items</span>') +
    (T.length
      ? sel(
          "",
          T.map(o => [o.key, BYKEY[o.key].n]),
          "",
          'class="abil-in" data-in="t" style="width:auto"'
        )
      : '<span class="tiny muted">no ' + kind + " Traits</span>")
  );
}
function giftUse(i, mod) {
  const o = TABS.flatMap(t => t.items).find(x => x.id === i.k);
  if (!o || !i.t) return false;
  const kind = mod === "Malice Infused" ? "Curse" : "Blessing";
  if (!giftWide(ST, kind) && !ST.items.includes(o)) {
    note("That item isn't in their possession.");
    return false;
  }
  // only a Curse Trait they possess, or one matching a Curse on a Tsukumogami Item
  if (
    !ST.traits.some(x => x.on !== false && x.key === i.t) &&
    !(kind === "Curse" && giftMatch(o).some(x => x.key === i.t))
  ) {
    note(
      "Only a " +
        kind +
        " Trait they possess" +
        (kind === "Curse" ? ", or one matching a Curse on a Tsukumogami Item" : "") +
        "."
    );
    return false;
  }
  if (
    (o.mods || []).some(
      x => x && ["Profane", "Malice Infused", "Sanctified", "Miracle Infused"].includes(x.n) && x.n !== mod
    )
  ) {
    note("That item is already infused the other way.");
    return false;
  }
  addMod(o, { n: mod, trait: i.t });
  return itemName(o) + " becomes " + mod + " (" + BYKEY[i.t].n + ")";
}
REG("Malicious Gift", {
  ability: { cost: { AP: 1 }, ui: () => giftUI("Curse"), use: i => giftUse(i, "Malice Infused") }
});
REG("Mana Overflow", {
  boostScale(st) {
    if (boosted(st, "Mana Overflow")) return (k, v) => (k === "MR*" ? 3 : v);
  }
});
// Mating Bond: the bonded Opponent "will stay by their side and Attack Any Opponents who get Near them": a move that brings one of
// the bond-holder's Opponents Near them (either of them moving) names the attack for the bonded one (mateBondNear)
function mateBondNear(st) {
  const out = [];
  TABS.forEach(B => {
    const e = fxNamed(B, "Mating Bond"),
      O = e && e.flags && tabOf(e.flags.bond);
    if (!O) return;
    const foes = (st === O ? TABS : [st]).filter(
      x => x !== O && x !== B && !isAlly(x, O) && rangeBetween(x, O) === "Near"
    );
    foes.forEach(x => out.push(tabName(B) + " attacks " + tabName(x) + ", who got Near " + tabName(O)));
  });
  return out;
}
// "Any Opponent who Successfully Impregnates them or is Impregnated by them": bonded at once (impregnate, actions-sens.js), for the
// remainder of the Pregnancy (flags.preg: whose)
function mateBond(h, t, preg) {
  TABS.forEach(x => {
    const e = fxNamed(x, "Mating Bond");
    if (e && e.src === tabName(h)) removeEffect(x, e.id);
  });
  addEffect(t, {
    name: "Mating Bond",
    src: tabName(h),
    flags: Object.assign({ bond: TAB_ID(h) }, preg ? { preg } : {}),
    mods: boosted(h, "Mating Bond") ? { "PD*": 2, "SD*": 2 } : {},
    note: "Stays by " + tabName(h) + "'s side for the pregnancy and attacks anyone who gets Near them"
  });
  return tabName(t) + " is bonded";
}
const mateBonds = (t, A) =>
  !A || A === t || isAlly(A, t)
    ? ""
    : [
        [t, A],
        [A, t]
      ]
        .filter(([h]) => hasName(h, "Mating Bond") && cOn(h, "Deep Focus"))
        .map(([h, x]) => " · Mating Bond: " + mateBond(h, x, TAB_ID(t)))
        .join("");
REG("Mating Bond", {
  order: 30,
  always: {
    sync(st) {
      const e = fxNamed(st, "Mating Bond"),
        p = e && e.flags && e.flags.preg && tabOf(e.flags.preg);
      if (p && !(p.preg && (p.preg.due > 0 || (p.preg.stage && p.preg.stage !== "B")))) removeEffect(st, e.id);
    },
    moved(st) {
      mateBondNear(st).forEach(t => log("Mating Bond", t));
    }
  },
  ability: {
    ui: () =>
      pickTab(
        TABS.filter(t => t !== ST && !isAlly(t, ST)),
        "opponent"
      ),
    use: i => {
      const t = tabOf(i.t);
      if (!t) return false;
      return mateBond(ST, t, "");
    }
  }
});
// Milk Drink: t Nurses from ST (Lactating): ST makes a Nipple Sensitivity Roll at −10; t gains MJ × its Sexual Damage in HP and Mana
// and +10 to Offensive / Reactionary Rolls for 3 turns (not stacked)
function milkNurse(t) {
  const s = sensAs(ST, "N", -10, "Milk Drink");
  const dmg = (ST.roll.lastS && ST.roll.lastS.dmg) | 0;
  const g = Math.max(1, trkGet(ST, "mj")) * Math.max(1, dmg);
  const tC = computeFor(t);
  t.hp["Main Body"] = Math.min(tC.maxOf("Main Body"), tC.hpOf("Main Body") + fl(g * blessedF(t, "Loved Existence")));
  t.cur.mm += g;
  addEffect(t, { name: "Milk Drink", src: tabName(ST), unique: 1, turns: 3, mods: { OFF: 10, REACT: 10 } });
  let x = "";
  if (boosted(ST, "Milk Drink")) {
    const k = fl(g / 80);
    const gone = t.status.slice(0, k).map(z => z.name);
    t.status = t.status.slice(k);
    if (gone.length) x = " · removed " + gone.join(", ");
  }
  return (
    s +
    " · " +
    tabName(t) +
    " +" +
    g +
    " HP and Mana, +10 rolls for 3 turns" +
    x +
    soter(ST, "Nursed " + tabName(t)) +
    tribute(t, ST) +
    allMotherDrink(ST, t)
  );
}
REG("Milk Drink", {
  order: 20,
  // Beware: an opponent who lands an Oral Lewd Roll on their Nipples Nurses from them as well
  struck(st, o, A, p) {
    if (!A || A === st || isAlly(A, st) || p.type !== "LEW" || p.zone !== "N" || !/Mouth|Oral/.test(p.using || ""))
      return;
    if (!st.status.some(s => s.name === "Lactating")) return;
    return " · Milk Drink: " + milkNurse(A);
  },
  ability: {
    cost: { AP: 1 },
    ok: () => (ST.status.some(s => s.name === "Lactating") ? "" : "Not Lactating"),
    ui: () =>
      pickTab(
        nearOf(ST).filter(t => isAlly(t, ST)),
        "Near ally"
      ),
    use: i => {
      const t = tabOf(i.t);
      if (!t) return false;
      return milkNurse(t);
    }
  }
});
REG("Miraculous Gift", {
  ability: { cost: { AP: 1 }, ui: () => giftUI("Blessing"), use: i => giftUse(i, "Miracle Infused") }
});
REG("Mother of Learning", {
  ability: {
    ok: () => {
      const H = ST.cur.rollHist;
      return H && H.turn === ST.cur.turn && H.L.length ? "" : "No rolls this turn";
    },
    ui: () => {
      const H = ST.cur.rollHist || { L: [] };
      return sel(
        "",
        H.L.map((x, j) => [j, RNAME[x.type] + " " + x.total]),
        "",
        'class="abil-in" data-in="k" style="width:auto"'
      );
    },
    use: i => {
      const x = (ST.cur.rollHist || { L: [] }).L[+i.k];
      if (!x) return false;
      ST.cur.reuse = {
        type: x.type,
        total: x.total,
        any: !!boosted(ST, "Mother of Learning"),
        j: +i.k,
        turn: ST.cur.turn
      };
      return "Next " + (ST.cur.reuse.any ? "roll" : RNAME[x.type] + " Roll") + " uses the result " + x.total;
    }
  }
});
REG("One-Man Army", {
  order: 5,
  orders: { groupMods: 5.05 },
  boostRules: { hordeDouble: st => blessingOn(st, "Self-Sufficiency") },
  // Self-Sufficiency active: +5 per size of the largest Horde opposing them
  groupMods(st) {
    if (!blessingOn(st, "Self-Sufficiency")) return;
    const H = TABS.filter(t => t !== st && !isAlly(t, st) && t.enemy && t.enemy.horde);
    if (H.length) {
      const i = Math.max(...H.map(t => UNITS.findIndex(u => u[0] === hordeUnit(t.enemy.members | 0).name)));
      const v = 5 * (i + 1);
      return ["OFF", "EVA", "ESC", "STR", "RES"].map(k => [k, v, "One-Man Army (vs a " + UNITS[i][0] + ")"]);
    }
  }
});
REG("Pestilence", {
  order: 10,
  orders: { "always.turnStart": 10.22 },
  // Near a character with Pestilence (not an ally's with Holy): Curses stronger than a Resistance Roll trigger their Forced Activation
  always: {
    turnStart(st, notes) {
      nearOf(st).forEach(t => {
        if (!fxNamed(t, "Pestilence") || (isAlly(t, st) && boosted(t, "Pestilence"))) return;
        const L = st.bc.filter(o => BYKEY[o.key] && BYKEY[o.key].b === "Curse" && !o.dis);
        if (!L.length) return;
        const tot = resTotal(st);
        bcLog(st, "Pestilence", "Resistance " + tot);
        L.filter(o => o.str > tot).forEach(o =>
          notes.push("Pestilence: " + curseForced(st, BYKEY[o.key].n, { by: TAB_ID(t), rolled: tot }))
        );
      });
    }
  },
  ability: {
    toggle: () => !!fxNamed(ST, "Pestilence"),
    use: () => {
      const o = fxNamed(ST, "Pestilence");
      if (o) {
        removeEffect(ST, o.id);
        return "Pestilence off";
      }
      addEffect(ST, {
        name: "Pestilence",
        src: "Pestilence",
        note: "Near cursed characters roll Resistance at the start of each turn"
      });
      return "Pestilence on";
    }
  }
});
// the Allies an Opponent can focus on instead: in play and not Defeated
const pityAllies = st => TABS.filter(x => x !== st && isAlly(x, st) && !defeatedNow(x));
REG("Pitiable", {
  order: 33,
  always: {
    // an Opponent it worked on goes after the Allies instead: no Offensive Rolls at them while an Ally is there to focus on
    block(st) {
      const t = st.roll.type || "";
      if (!OFFR.includes(t) && !/^(SPELL|TSPELL|SR):/.test(t)) return;
      const x = rollTargets().find(
        y =>
          y !== st &&
          ((fxFlag(y, "pity") || { flags: {} }).flags.pity || []).includes(TAB_ID(st)) &&
          pityAllies(y).length
      );
      if (x) return ["Pitiable", tabName(x) + " isn't worth going after: they focus on the Allies (1 turn)"];
    }
  },
  ability: {
    ui: () =>
      pickTab(
        TABS.filter(t => t !== ST && !isAlly(t, ST)),
        "opponent"
      ),
    ok: () => (ST.cur.atkTurn === ST.cur.turn && ST.cur.inBattle ? "They made an Attack Roll this turn" : ""),
    use: i => {
      const t0 = tabOf(i.t);
      if (!t0) return false;
      // Tainted Heart …: a Group of Opponents for 1 AP per Turn
      const g = boosted(ST, "Pitiable") ? groupOf(t0) : null;
      if (g && auto("abilityCost")) {
        if (ST.cur.ap < 1) {
          note("Needs 1 AP.");
          return false;
        }
        ST.cur.ap--;
      }
      const L = g ? g.members.map(tabOf).filter(x => x && !isAlly(x, ST)) : [t0],
        alone = !pityAllies(ST).length;
      addEffect(ST, {
        name: "Pitiable",
        src: "Pitiable",
        unique: 1,
        turns: 1,
        dis: ["ATT", "EVA"],
        flags: alone ? {} : { pity: L.map(TAB_ID) },
        note:
          (alone ? "" : L.map(tabName).join(", ") + " ignore them and go after their Allies; ") +
          "no Attack or Evasion Rolls this turn"
      });
      if (!alone) return L.map(tabName).join(", ") + " focus on the Allies for 1 turn";
      return L.map(x => {
        const r = rnd(2);
        if (r === 1)
          addEffect(x, {
            name: "Hesitant",
            src: tabName(ST),
            turns: 1,
            dis: ["ATT", "GRA", "LEW", "CUR", "VIO"],
            note: "Can't bring themselves to attack " + tabName(ST)
          });
        return tabName(x) + " d2 = " + r + (r === 1 ? ": can't make Offensive Rolls" : ": no effect");
      }).join(", ");
    }
  }
});
REG("Positive Reinforcement", {
  order: 5,
  orders: { "always.groupMods": 5.04 },
  // allies in the group with Messaging active: +1 AP (Holy: +2)
  always: {
    groupMods(st, d, mem) {
      const pr = mem.filter(m => isAlly(m, st) && hasName(m, "Positive Reinforcement") && msgActive(m));
      if (pr.length)
        return [
          [
            "AP",
            (pr.some(m => boosted(m, "Positive Reinforcement")) ? 2 : 1) * Math.max(...pr.map(m => grantX(m, st))),
            "Positive Reinforcement"
          ]
        ];
    }
  }
});
REG("Power Word", {
  boostScale(st) {
    if (boosted(st, "Power Word")) return (k, v) => v * 2;
  }
});
REG("Premonition Of Perversion", {
  // dodging this way triggers Sway's Forced Activation
  reaction: {
    when: p => (p.type === "LEW" || p.type === "VIO") && !computeFor(ST).dice.disabled.has("EVA"),
    label: "Premonition (dodge)",
    run: () => ({
      negate: 1,
      txt: "predicted and dodged · Sway: " + (curseForced(ST, "Sway", {}) || "Forced Activation (by hand)")
    })
  }
});
REG("Preserved Form", {
  ability: {
    ok: () => (boosted(ST, "Preserved Form") ? "" : "Needs Holy"),
    use: () => {
      const n = ST.chars.filter(o => o.shaped).length;
      ST.chars = ST.chars.filter(o => !o.shaped);
      const v = bcRec(ST, "Vibrancy");
      if (v) v.k = {};
      const f = bcRec(ST, "Futafication");
      if (f) futaOff(ST, f);
      return "Body Characteristic changes removed (" + n + " shapeshifts, Vibrancy, Futafication)";
    }
  }
});
// Profane / Sanctified Article: worn clothing carries a Curse / Blessing Trait and gives its Curse / Blessing
function articleUI(kind) {
  const L = ST.clothes.filter(c => c.eq !== false);
  const T = bcTraitOf(kind);
  return (
    (L.length
      ? sel(
          "",
          L.map(c => [c.id, c.name]),
          "",
          'class="abil-in" data-in="k" style="width:auto"'
        )
      : '<span class="tiny muted">no worn clothing</span>') +
    sel(
      "",
      T.map(([n, t]) => [t.key, n + " | " + t.n]),
      "",
      'class="abil-in" data-in="t" style="width:auto"'
    )
  );
}
function articleUse(i, mod) {
  const c = ST.clothes.find(x => x.id === i.k);
  const tk = i.t;
  if (!c || !tk) return false;
  const tr = BYKEY[tk];
  const bc = E.find(e => e.trait === tr.n && (e.b === "Blessing" || e.b === "Curse"));
  addMod(c, { n: mod, e1: "", e2: "", trait: tk });
  const dC = corrGain(
    ST,
    mod === "Sanctified" ? (boosted(ST, "Sanctified Article") ? 5 : 10) : -(boosted(ST, "Profane Article") ? 5 : 10)
  );
  let x = "";
  if (bc && !ST.bc.some(o => o.key === bc.key)) {
    if (mod === "Sanctified") x = " · " + blessFromTrait(ST, tr);
    else {
      ST.bc.push({
        id: uid(),
        key: bc.key,
        str: 50,
        temp: 50,
        loc: "Stomach",
        tier: 0,
        c: {},
        k: {},
        v: bc.v ? bc.v[1] : 0
      });
      x = " · " + bc.n + " given (Strength 50)" + corrCursed(ST);
    }
  }
  return c.name + " becomes a " + mod + " Item (" + tr.n + ")" + x;
}
REG("Profane Article", {
  ability: { cost: { AP: 1 }, ui: () => articleUI("Curse"), use: i => articleUse(i, "Profane") }
});
REG("Quick Prayer", {
  order: 10,
  orders: { rest: 10.04 },
  rest(st, o, kind) {
    if (kind === "short") {
      const cd = st.bc.find(b => BYKEY[b.key] && BYKEY[b.key].n === "Conduct" && bcS(b).broke);
      if (cd) {
        cd.dis = false;
        delete bcS(cd).broke;
        return "Quick Prayer: Conduct enabled again";
      }
    }
    if (kind === "long" && boosted(st, "Quick Prayer")) {
      st.cur.corrAdj = (st.cur.corrAdj | 0) - 10;
      return "Quick Prayer: CM −10";
    }
  }
});
// Radiance: Near allies (Far too with Holy) get this character's active Blessings unless they carry the Curse counterpart
function radiance(st) {
  const ok = t =>
    t !== st &&
    isAlly(t, st) &&
    (rangeBetween(st, t) === "Near" || (boosted(st, "Radiance") && rangeBetween(st, t) === "Far"));
  TABS.forEach(t => {
    const marked = e => !!e.counter && t.bc.some(x => BYKEY[x.key] && BYKEY[x.key].n === e.counter);
    if (t.bc.some(o => o.radiance === TAB_ID(st)))
      t.bc = t.bc.filter(o => !(o.radiance === TAB_ID(st) && (!ok(t) || marked(BYKEY[o.key]))));
    if (!ok(t)) return;
    st.bc.forEach(o => {
      const e = BYKEY[o.key];
      if (e.b !== "Blessing" || o.radiance || !bOn(st, e.n)) return;
      if (t.bc.some(x => x.key === o.key)) return;
      if (marked(e)) return;
      t.bc.push({
        id: uid(),
        key: o.key,
        str: bStr(o),
        temp: bStr(o),
        loc: o.loc,
        tier: 0,
        c: {},
        k: {},
        v: o.v | 0,
        radiance: TAB_ID(st)
      });
    });
  });
}
REG("Radiance", {
  order: 10,
  // as Allies come Near and leave
  sync(st) {
    radiance(st);
  },
  // lent Blessings end with the battle
  always: {
    sync(st) {
      if (!(st.bc || []).some(o => o.radiance)) return;
      st.bc = st.bc.filter(o => {
        const by = o.radiance && tabOf(o.radiance);
        return !o.radiance || (by && hasName(by, "Radiance") && !!bOn(by, BYKEY[o.key].n));
      });
    },
    battleEnd(st) {
      st.bc.forEach(o => {
        if (o.radiance) o.dead = 1;
      });
      st.bc = st.bc.filter(o => !o.dead);
    }
  }
});
REG("Reverse Flow", {
  order: 5,
  // the counts Last to the End of Battle
  battleEnd(st, o) {
    o.k = {};
    delete o.rf;
  },
  // the drained side: each count also gives opponents −5 Lewd (Outside), Grapple (Oral), Curse (Ass) or Violate (Pussy) for the battle
  aura: {
    mods(owner, o, st) {
      if (isAlly(owner, st)) return;
      const K = ["LEW", "GRA", "CUR", "VIO"],
        L = [];
      K.forEach((k, i) => {
        const n = (o.rf ? o.rf[TAB_ID(st)] || {} : o.k || {})[i] | 0; // whose Semen it was; counted by hand: every Opponent
        if (n) L.push([k, -5 * n, "Reverse Flow (" + tabName(owner) + ")"]);
      });
      return L;
    }
  }
});
REG("Ritual Channeling", {
  order: 5,
  special: {
    roll: "ATT",
    aoe: "allOpp",
    label: "Ritual Channeling (stored attack)",
    ok: () => (trkGet(ST, "rite") > 0 ? "" : "No stored Special Attack"),
    dmg: () => {
      const o = bOn(ST, "Rite");
      return 2 * (o ? bEff(ST, o) : 0);
    },
    after: () => {
      trkAdd(ST, "rite", -1);
      (ST.cur.riteQ || []).shift();
    }
  },
  // "Targets All Body Parts and Equipped Items of All Opponents"; "What is Sacrificed will Determine whether the Special Attack
  // inflicts Physical or Spell Direct Damage" (HP: Physical, Mana: Spell): cur.riteQ holds each stored attack's sacrifice, oldest first
  send(st, o, P, t, info) {
    if (!(info.sr && info.sr.name === "Ritual Channeling")) return;
    P.multiParts = computeFor(t).parts.map(x => x.n);
    P.dense = 1; // its Equipped Items take the same damage (denseItems)
    if ((st.cur.riteQ || [])[0] === "MM") {
      P.type = "SPELL";
      P.label += " (Spell Damage: Mana sacrificed)";
    }
  },
  orders: { trackerUI: 5.03 },
  trackerUI() {
    return `<button class="sm" data-a="riteStore" data-k="HP">Store attack (80 HP)</button><button class="sm" data-a="riteStore" data-k="MM">Store attack (400 Mana)</button>`;
  },
  actions: {
    riteStore(el) {
      {
        const mx = boosted(ST, "Ritual Channeling") ? 6 : 3;
        if (trkGet(ST, "rite") >= mx) {
          note("At most " + mx + " Special Attacks can be stored.");
          return;
        }
      }
      if (el.dataset.k === "HP") {
        ST.hp["Main Body"] = Math.max(0, C.hpOf("Main Body") - 80);
      } else {
        if (manaHave(ST) < 400) {
          note("Needs 400 Mana.");
          return;
        }
        manaSpend(ST, 400);
      }
      trkAdd(ST, "rite", 1);
      (ST.cur.riteQ = ST.cur.riteQ || []).push(el.dataset.k);
      log(
        "Ritual Channeling",
        "Stored a Special Attack (" +
          (el.dataset.k === "HP" ? "Physical" : "Spell") +
          " Damage; " +
          trkGet(ST, "rite") +
          " stored)"
      );
      commit();
    }
  }
});
REG("Sacred Ground", {
  order: 10,
  orders: { "always.send": 10.05, "always.turnStart": 10.24 },
  always: {
    // Curse Rolls from inside it (Perverse stage or worse; Damned or worse with Holy) are halved
    send(st, P) {
      if (P.type !== "CUR" || !ENC.sacred) return;
      const z = ENC.sacred.find(s => s.group === (groupOf(st) || {}).id && s.turns > 0);
      if (z && STAGE_ORDER.indexOf(C.stage) >= STAGE_ORDER.indexOf(z.holy ? "Perverse" : "Damned")) {
        P.total = fl(P.total / 2);
        P.label += " (½ Sacred Ground)";
      }
    },
    // Damned or worse inside it: 5 True Damage to every body part each turn; it lasts its maker's turns
    turnStart(st, notes) {
      if (!ENC.sacred) return;
      const sC = computeFor(st);
      ENC.sacred.forEach(z => {
        if (z.turns <= 0) return;
        if (z.group === (groupOf(st) || {}).id && STAGE_ORDER.indexOf(sC.stage) >= STAGE_ORDER.indexOf("Damned")) {
          sC.parts.forEach(p => (st.hp[p.n] = Math.max(0, sC.hpOf(p.n) - 5)));
          notes.push("Sacred Ground: 5 True Damage to every body part");
        }
        if (z.by === TAB_ID(st)) z.turns--;
      });
      ENC.sacred = ENC.sacred.filter(z => z.turns > 0);
    },
    battleEnd(st) {
      if (ENC.sacred) ENC.sacred = ENC.sacred.filter(x => x.by !== TAB_ID(st));
    }
  },
  ability: {
    cost: { AP: 2 },
    ok: () => (bOn(ST, "Tithe") ? "" : "Needs Tithe"),
    use: () => {
      const n = Math.ceil(bEff(ST, bOn(ST, "Tithe")) / 10);
      (ENC.sacred = ENC.sacred || []).push({
        group: (groupOf(ST) || {}).id,
        turns: n,
        by: TAB_ID(ST),
        holy: !!boosted(ST, "Sacred Ground")
      });
      return "Sacred Ground on " + groupLabel(groupOf(ST) || { id: "?" }) + " for " + n + " turns";
    }
  }
});
// Saintly Aura: the Strength of Chaste Blessings given and received can go above 100, to 200 (the cap on the sheet's field)
const blessCap = st => (hasName(st, "Saintly Aura") ? 200 : 100);
REG("Saintly Aura", {
  order: 10,
  orders: { turnStart: 10.07 },
  // Holy: lowered Blessing Strength recovers 2 per turn
  turnStart(st) {
    if (!boosted(st, "Saintly Aura")) return;
    st.bc.forEach(o => {
      if (BYKEY[o.key].b === "Blessing" && o.temp != null && o.temp < o.str) o.temp = Math.min(o.str, o.temp + 2);
    });
  }
});
REG("Sanctified Article", {
  ability: { cost: { AP: 1 }, ui: () => articleUI("Blessing"), use: i => articleUse(i, "Sanctified") }
});
// Slutty Upgrade (Demonic): move one Vibrancy change to another body part for 0 AP
REG("Slutty Upgrade", {
  rules: { vibrancyUpOnly: 1 },
  ability: {
    ok: () => (boosted(ST, "Slutty Upgrade") && bcRec(ST, "Vibrancy") ? "" : "Needs Demonic and Vibrancy"),
    ui: () => {
      const v = bcRec(ST, "Vibrancy");
      const e = v ? BYKEY[v.key] : null;
      if (!e) return "";
      const has = e.k.map((k, i) => [i, k[0] + " ×" + ((v.k || {})[i] | 0)]).filter(([i]) => (v.k || {})[i] > 0);
      return (
        sel("", has, "", 'class="abil-in" data-in="k" style="width:auto"') +
        sel(
          "",
          e.k.map((k, i) => [i, "→ " + k[0]]),
          "0",
          'class="abil-in" data-in="n" style="width:auto"'
        )
      );
    },
    use: i => {
      const v = bcRec(ST, "Vibrancy");
      if (!v || i.k === "" || i.k == null) return false;
      const a = +i.k,
        b = +i.n;
      if (!((v.k || {})[a] > 0) || a === b) return false;
      v.k[a]--;
      v.k[b] = (v.k[b] | 0) + 1;
      const e = BYKEY[v.key];
      return e.k[a][0] + " → " + e.k[b][0] + " (0 AP)";
    }
  }
});
REG("Social Faux Pas", {
  boostRules: { fauxPasDouble: 1 },
  rules: { fauxPas: 1 }
});
REG("Soul Searching", {
  ability: {
    ok: () => bcRestBlocked(ST) || (ST.cur.ap < C.stats.AP ? "No other actions this turn" : ""),
    use: () => {
      const q = boosted(ST, "Soul Searching") ? 2 : 4,
        h = fl(C.totalHPmax / q),
        m = fl(C.stats.MM / q);
      ST.hp["Main Body"] = Math.min(
        C.maxOf("Main Body"),
        C.hpOf("Main Body") + fl(h * blessedF(ST, "Loved Existence"))
      );
      ST.cur.mm = Math.min(C.stats.MM, ST.cur.mm + m);
      ST.cur.ap = 0;
      // "Counts as a Successful Short Rest": what Resting does for their entries
      const L = bcRest(ST, "short");
      ST.bc.forEach(o => {
        if (BYKEY[o.key] && BYKEY[o.key].b === "Blessing") o.temp = o.str;
      });
      if (L.length) log("Blessings & Curses", L.join(" · "));
      return (
        "+" + h + " HP (Main Body), +" + m + " Mana; counts as a Short Rest (fails if acting or damaged this turn)"
      );
    }
  }
});
REG("Spaced Out", {
  order: 20,
  // Demonic: an Orgasm's triggers can be shrugged off with Resistance against the hit
  sensSkipPost(st, o, total, chart) {
    if (
      isOrgasm(total, chart) &&
      boosted(st, "Spaced Out") &&
      st.cur.lastHit &&
      rollCheck(st, "RES", st.cur.lastHit, "Spaced Out")
    )
      return "Spaced Out: Resistance beat " + st.cur.lastHit + ", nothing triggers on this Orgasm";
  }
});
REG("Spank Material", {
  // once per turn, 0 AP: Near opponents waste 1 AP; they themselves resist Libido's Strength or join in
  ability: {
    once: "turn",
    use: () => {
      const s = ST.bc.find(o => BYKEY[o.key] && BYKEY[o.key].n === "Libido") || {};
      const str = s.str | 0 || 50;
      const L = reachOf(ST, "Spank Material").filter(t => !isAlly(t, ST));
      const fx = t =>
        addEffect(t, {
          name: "Spank Material",
          src: tabName(ST),
          mods: { AP: -1 },
          turns: 1,
          note: "Wasting 1 AP masturbating"
        });
      L.forEach(fx);
      const self = resCheck(ST, str, "Spank Material");
      if (!self) fx(ST);
      return (
        (L.length ? L.map(tabName).join(", ") + " lose 1 AP" : "no Near opponents") +
        (self ? "" : " · " + tabName(ST) + " fails the Resistance and joins in (−1 AP)")
      );
    }
  }
});
REG("The Power of Friendship", {
  order: 5,
  orders: { "always.groupMods": 5.02 },
  // with Galvanize active on them or an ally in the group: the Harmonized / Outnumber bonus doubles (Holy: Surrounded is nullified)
  always: {
    groupMods(st, d, mem) {
      const out = [];
      const al = [st].concat(mem.filter(m => isAlly(m, st)));
      if (
        (d.dyn === "Harmonized" || d.dyn === "Outnumber") &&
        d.allies &&
        !(hasName(st, "Lost In The Crowd") && d.dyn === "Outnumber") &&
        al.some(x => hasName(x, "The Power of Friendship") && blessingOn(x, "Galvanize"))
      )
        out.push(["OFF", d.allies, "The Power of Friendship (doubled)"]);
      if (
        d.dyn === "Surrounded" &&
        d.allies &&
        al.some(x => boosted(x, "The Power of Friendship") && blessingOn(x, "Galvanize"))
      )
        out.push(
          ["EVA", d.opps, "The Power of Friendship: Surrounded nullified"],
          ["BAR", d.opps, "The Power of Friendship: Surrounded nullified"]
        );
      return out;
    }
  }
});
REG("Truly Heavenly", {
  order: 5,
  // their True Damage: +2 per active Blessing (Holy: +4)
  trueOut(st, o, n) {
    const b = st.bc.filter(x => BYKEY[x.key] && BYKEY[x.key].b === "Blessing" && !x.dis).length;
    return b ? n + b * (boosted(st, "Truly Heavenly") ? 4 : 2) : n;
  }
});
REG("Twice Blight", {
  order: 10,
  curseLimit(st) {
    return boosted(st, "Twice Blight") ? 3 : 2;
  }
});
REG("Unsullied Body", {
  order: 10,
  // with Continence active, Semen on the outside (anywhere with Holy) doesn't trigger their Curses
  semenGuard(st, o, hole) {
    return !!bOn(st, "Continence") && (hole === "Outside" || boosted(st, "Unsullied Body"));
  },
  // Milk on the outside the same (drunk too with Holy), for −5 Continence Strength
  milkGuard(st, o, src, ingested) {
    const c = bOn(st, "Continence");
    if (!c || (ingested && !boosted(st, "Unsullied Body"))) return false;
    c.temp = Math.max(0, bStr(c) - 5);
    return true;
  }
});
// Virgin Hope with Herbivore: only Violate Rolls can force an Ejaculation (actions-sens.js)
const violateEjacOnly = st => hasName(st, "Virgin Hope") && hasName(st, "Herbivore");
REG("Virgin Hope", {
  order: 10,
  orders: { rest: 10.05, corrWatch: 20, battleEnd: 20.5, "always.turnStart": 50.05 },
  // with Vestal: CM can't rise while every Virginity is intact
  corrWatch(st, o, was) {
    if (!bOn(st, "Vestal")) return;
    const intact = !st.chars.some(x => BYKEY[x.key] && LOST.includes(BYKEY[x.key].n));
    if (intact && was !== undefined && (st.cur.corrAdj | 0) > was) {
      st.cur.corrAdj = was;
      bcLog(st, "Virgin Hope", "Corruption can't rise while every Virginity is intact");
    }
  },
  // Holy: every battle finished with each Virginity intact gives +4 Offensive / Reactionary
  battleEnd(st) {
    if (!st.chars.some(x => BYKEY[x.key] && LOST.includes(BYKEY[x.key].n))) st.cur.vhope = (st.cur.vhope | 0) + 1;
  },
  always: {
    turnStart(st) {
      if (st.cur.vhope && st.chars.some(x => BYKEY[x.key] && LOST.includes(BYKEY[x.key].n))) st.cur.vhope = 0; // a Virginity lost
      const vh = st.cur.vhope | 0;
      st.temps = st.temps.filter(e => e.name !== "Virgin Hope (Holy)");
      if (vh && boosted(st, "Virgin Hope"))
        addEffect(st, { name: "Virgin Hope (Holy)", src: "Holy", mods: { OFF: 4 * vh, REACT: 4 * vh } });
    }
  },
  // any Rest removes the Holy bonuses
  rest(st) {
    if (st.cur.vhope) st.cur.vhope = 0;
  },
  ability: {
    cost: { AP: 2 },
    ok: () => (hasName(ST, "Untouched Flower") ? "" : "Creation born from a Miracle needs Untouched Flower"),
    use: () => {
      ST.preg.stage = Math.max(1, ST.preg.stage | 0);
      statusOn(ST, "Pregnant");
      return "Creation born from a Miracle: Pregnant without insemination";
    }
  }
});
REG("Yoni Worship", {
  ability: {
    cost: { AP: 2 },
    ok: () => (ST.cur.mrDebt ? "" : "Only on a turn Womanhood lowered your MR"),
    use: () => {
      const d = ST.cur.mrDebt;
      delete ST.cur.mrDebt;
      ST.cur.mm += d;
      let x = "";
      if (boosted(ST, "Yoni Worship")) {
        const n = ST.status.length;
        ST.status = ST.status.filter(s => s.name !== "Stunted");
        if (n !== ST.status.length) x = " · Stunted removed";
      }
      return "MR fully restored (−" + d + " undone)" + x;
    }
  }
});
// Obedience Reward: Accepting a mind-control effect without a Resistance Roll turns on the Obedient bonuses for the battle and forces
// a Non-Erotic Sensitivity Roll (−10) (the sources Slave punishes resisting)
const OBEY_SRC = /Command|Task|Reprogram|Trance Goggles|Brainwashing|Obedience Collar/i;
const OBEY_CURSES = ["Reprogram", "Command", "Task"];
const obeys = (st, o) =>
  !!o.obey && !!BYKEY[o.key] && OBEY_CURSES.includes(BYKEY[o.key].n) && hasName(st, "Obedience Reward");
function obedient(st) {
  const o = recOf(st, "Obedience Reward");
  if (!o) return;
  const l = condLabel(o, "Obedient"),
    was = l && (o.c || {})[l];
  setCond(o, "Obedient", true);
  bcLog(
    st,
    "Obedience Reward",
    "obedient" +
      (was ? "" : " (+5 to most rolls, −5 Resistance this battle)") +
      " · " +
      sensAs(st, "NE", -10, "Obedience Reward")
  );
}
REG("Obedience Reward", {
  order: 20,
  battleEnd(st, o) {
    setCond(o, "Obedient", false); // "Both Bonuses and Penalties will last until the End of the Battle"
  },
  bcRowUI(st, o, i, row, e) {
    if (OBEY_CURSES.includes(e.n))
      return `<div class="tiny">${chk(`bc.${i}.obey`, !!row.obey, "Obey it without a Resistance Roll (Obedience Reward)")}</div>`;
  },
  accepted(st, o, p) {
    const en = (E.find(e => e.n === (p.sr || p.textSpell)) || {}).g === "Enthrallment";
    if (!(en || OBEY_SRC.test((p.label || "") + " " + (p.sr || ""))) || (p.done || []).includes("RES")) return;
    obedient(st);
  }
});
