// ======================= FOLLOW-UPS (after the Item plan: open Items and partial effects) =======================
const clawFeet = st => {
  const o = recOf(st, "Dangerous Claws");
  return !!(o && /Feet/.test((tierOf(BYKEY[o.key], o, 1) || [""])[0])) || hasName(st, "Padded Paws");
};
const airborne = st => st.status.some(s => s.name === "Airborne");
REG("Animal Gear", {
  order: 5,
  // on a leg it doesn't stop them moving, but changing position costs +1 AP
  applied: {
    moveCost(w, r, by, c) {
      return /Leg/.test(r.part || r.slot || "") ? c + 1 : c;
    }
  }
});
REG("Jetpack", {
  order: 5,
  // +2 AP for changing position while Airborne (read as the move costing 2 AP less); not for Winged characters
  equipBlock(st, o) {
    return hasName(st, "Wondrous Wings") ? "A Jetpack can't be worn by Winged characters" : liftEquipBlock(st, o);
  },
  use: LIFT_USE,
  moveCost(st, o, c) {
    return airborne(st) ? Math.max(0, c - 2) : c;
  }
});
REG("Lube", {
  order: 5,
  // stacks up to three times: +10 Violate per application while it is used (the first is its toggle)
  itemUI: (st, o, i) =>
    `<label class="inline">Applications ${sel(
      `items.${i}.stk`,
      [
        [1, "1"],
        [2, "2"],
        [3, "3"]
      ],
      Math.max(1, o.stk | 0),
      'style="width:auto"'
    )}</label>`,
  mods(st, o) {
    const k = Math.max(1, o.stk | 0);
    if (k > 1 && usingIt(o)) return [["VIO", 10 * (k - 1), "Lube ×" + k]];
  }
});
const PLUG_SIZE = { Feathery: 1, Light: 2, Medium: 4, Heavy: 8, Cumbersome: 16, Leaden: 32 };
// its size's Violate Penalty (on the Violate Roll that inserts it) and OD
const PLUG_VIO = { Feathery: 0, Light: 4, Medium: 8, Heavy: 12, Cumbersome: 16, Leaden: 20 },
  PLUG_OD = { Feathery: 5, Light: 10, Medium: 15, Heavy: 20, Cumbersome: 25, Leaden: 30 };
REG("Silicone Butt Plug", {
  order: 5,
  // inserting or pulling it out: an Ass Sensitivity Roll with its size's modifier; the Violate Roll inserting it takes the size's
  // Violate Penalty; its OD is the size's (the size is picked on the held item and kept once placed)
  itemUI: (st, o, i) =>
    `<label class="inline">Size ${sel(`items.${i}.size`, Object.keys(PLUG_SIZE), o.size || "Feathery", 'style="width:auto"')}</label>`,
  mods(st, o) {
    const v = PLUG_VIO[o.size || "Feathery"];
    if (v && st.roll && st.roll.peUse === o.id && st.roll.type === "VIO")
      return [["VIO", -v, "Silicone Butt Plug (" + (o.size || "Feathery") + "): Violate Penalty"]];
  },
  peUI: (st, r, j) =>
    `<label class="inline">Size ${sel(`peApplied.${j}.size`, Object.keys(PLUG_SIZE), r.size || "Feathery", 'style="width:auto"')}</label>`,
  applied: {
    placed(w, r) {
      if (!r.size && r.src && r.src.size) r.size = r.src.size;
      r.od = r.odMax = PLUG_OD[r.size || "Feathery"];
      return "inserted: " + sensAs(w, "A", PLUG_SIZE[r.size || "Feathery"], "Silicone Butt Plug");
    },
    removed(w, r) {
      return "pulled out: " + sensAs(w, "A", PLUG_SIZE[r.size || "Feathery"], "Silicone Butt Plug");
    }
  }
});
REG("Cufflink", {
  order: 5,
  // can't be aimed at with Attacks (it can still be taken)
  item: { noAim: 1 },
  // attached to a coat or jacket (an Outerwear / Overwear piece with Lower Arms, one Cufflink per piece): that piece's Max Lower Arm CD is doubled (effMax)
  itemUI: (st, o, i) => {
    const L = (st.clothes || []).filter(
      c =>
        /Outerwear|Overwear/.test(c.layer || "") &&
        Object.keys(c.parts || {}).some(p => /Lower Arm/.test(p)) &&
        (!c.cuffed || c.cuffed === o.id)
    );
    return L.length
      ? `<label class="inline">On ${sel(`items.${i}.cuffFor`, [["", "—"]].concat(L.map(c => [c.id, c.name])), o.cuffFor || "", 'style="width:auto"')}</label>`
      : '<span class="muted">no clothing with Lower Arms</span>';
  },
  sync(st, o) {
    (st.clothes || []).forEach(c => {
      if (c.cuffed === o.id && c.id !== o.cuffFor) delete c.cuffed;
      if (c.id === o.cuffFor) c.cuffed = o.id;
    });
  },
  unequip(st, o) {
    (st.clothes || []).forEach(c => {
      if (c.cuffed === o.id) delete c.cuffed;
    });
  },
  dropped(st, o) {
    REGS.Cufflink.unequip(st, o);
  }
});
// Belt: "Equip it to Clothing to prevent it from being Taken" (o.beltFor: the piece; clothTakeWhy in take.js)
REG("Belt", {
  order: 5,
  itemUI: (st, o, i) => {
    const L = st.clothes || [];
    return L.length
      ? `<label class="inline">On ${sel(`items.${i}.beltFor`, [["", "—"]].concat(L.map(c => [c.id, c.name])), o.beltFor || "", 'style="width:auto"')}</label>`
      : '<span class="muted">no clothing</span>';
  }
});
// the limbs the beam of st holds: [tab, part]
const beamHeld = st =>
  TABS.flatMap(t =>
    Object.entries(t.boundBy || {})
      .filter(([p, b]) => b && b.beam && b.by === TAB_ID(st) && (t.bound || {})[p])
      .map(([p]) => [t, p])
  );
REG("T.I.E.D.U.P (Tethering Ionized Energy Diffusion Unified Particle)", {
  order: 5,
  // the beam: a Grapple of 70 at any range, Bound Roll Strength 70 (pulling closer is rule text)
  // the beam binds One Limb; "If the Character wishes to Target a Different Limb, they must first Disengage the Beam and Fire
  // again" (its Use, Disengage); "capable of even Binding Apparitions and Characters under the effects of Incorporeal" (ghost)
  special: {
    roll: "GRA",
    anyRange: 1,
    noMods: 1,
    ghost: 1,
    label: "T.I.E.D.U.P beam",
    ok: () => (beamHeld(ST).length ? "Disengage the Beam first (its Use) to Target a Different Limb" : ""),
    info: () => ({ bstr: 70, beam: 1 })
  },
  itemUI: (st, o, i) =>
    beamHeld(st).length
      ? `<label class="inline">Use ${sel(
          `items.${i}.act`,
          [
            ["pull", "Pull them closer"],
            ["off", "Disengage the Beam"]
          ],
          o.act || "pull",
          'style="width:auto"'
        )}</label>`
      : "",
  use: {
    cost: { AP: 1 },
    run(st, o) {
      if (o.act === "off") {
        const L = beamHeld(st);
        if (!L.length) return "the Beam isn't holding anyone";
        L.forEach(([t, part]) => {
          delete t.bound[part];
          if (t.boundStr) delete t.boundStr[part];
          delete t.boundBy[part];
        });
        o.act = "";
        return "Beam disengaged: " + L.map(([t, part]) => tabName(t) + "'s " + part).join(", ") + " freed";
      }
      const L = TABS.filter(
        t =>
          t !== st &&
          Object.values(t.boundBy || {}).some(b => b && b.by === TAB_ID(st)) &&
          rangeBetween(st, t) !== "Near"
      );
      const t = L[0];
      if (!t) return "no one held by the beam at range";
      return clawAnchor(t, "T.I.E.D.U.P", st) || tabName(t) + " pulled to " + pullStep(st, t);
    }
  },
  raw(st, o, r, dice, type) {
    if (st.roll.type === "SR:" + BYKEY[o.key].n) return [70, "T.I.E.D.U.P beam: Grapple 70"];
  }
});
REG("D.R.A.I.N (Detain Remove Analyze Isolate Negate)", {
  order: 5,
  // the ray (2 AP, Roll Strength 70): unless they resist with Resistance 70+, the Opponent starts Lactating and is drained
  // for the rest of the battle: a Breast Sensitivity Roll (−10) after each physical Attack, a Nipple one (−10) after each
  // Spell. The random Special Status Effects on low rolls are rule text.
  itemUI: (st, o, i) => {
    const L = TABS.filter(t => t !== st && !isAlly(t, st));
    return L.length
      ? `<label class="inline">At ${sel(
          `items.${i}.to`,
          L.map(t => [TAB_ID(t), tabName(t)]),
          o.to || TAB_ID(L[0]),
          'style="width:auto"'
        )}</label>`
      : "";
  },
  use: {
    cost: { AP: 2 },
    run(st, o) {
      const t = tabOf(o.to) || TABS.find(x => x !== st && !isAlly(x, st));
      if (!t) return false;
      if (hasName(t, "Mundane")) return tabName(t) + " is immune (Mundane)";
      if (t.id.noBreasts) return tabName(t) + " is immune (no Breasts)";
      const r = rollTotal(t, "RES");
      if (r.total >= 70) return tabName(t) + " resists (Resistance " + r.total + ")";
      // Additional Hits From DRAIN: a Breast Sensitivity Roll with a −10 Modifier
      if (fxNamed(t, "D.R.A.I.N"))
        return tabName(t) + " is hit again (Resistance " + r.total + "): " + sensAs(t, "B", -10, "D.R.A.I.N");
      lactCause(t, "D.R.A.I.N");
      addEffect(t, {
        name: "D.R.A.I.N",
        src: tabName(st),
        unique: 1,
        turns: null,
        flags: { drain: 1 },
        note: "Milk sprays after every Attack and Spell until the battle ends"
      });
      return tabName(t) + " is drained (Resistance " + r.total + ")";
    }
  },
  always: {
    afterRoll(st, res) {
      if (!fxNamed(st, "D.R.A.I.N")) return;
      const t = st.roll.type || "";
      // Every Offensive, Evasion, Struggle, Barrier and Shield Roll within the Bottom Sixty Percent of their Dice: a Random Special
      // Status Effect on themselves (d4: Heartache, Stunted, Vulnerable, Weakness; one they have goes back to 3 Turns)
      if (OFFR.concat(["EVA", "STR", "BAR", "SHD"]).includes(t) && res && res.raw != null) {
        const d = computeFor(st).dice[t] || 100;
        if (res.raw <= fl(d * 0.6)) {
          const k = rnd(4);
          log("D.R.A.I.N", "d4 = " + k + ": " + specialSet(st, SPECIAL_FOUR[k - 1]));
        }
      }
      if (t.startsWith("SPELL") || t.startsWith("TSPELL")) log("D.R.A.I.N", sensAs(st, "N", -10, "D.R.A.I.N"));
      else if (["ATT", "GRA", "LEW", "VIO"].includes(t)) log("D.R.A.I.N", sensAs(st, "B", -10, "D.R.A.I.N"));
    },
    // Orgasm: Any Sensitivity Roll, both Natural and Modified, 51 or Higher sprays Milk (a Breast / Nipple one already sprays)
    sensPost(st, res) {
      if (!fxNamed(st, "D.R.A.I.N") || !res || /^(B|N)$/.test(st.roll.zone || "")) return;
      if ((res.total | 0) >= 51 || (res.raw | 0) >= 51) {
        const x = lactSpray(st, computeFor(st));
        if (x) log("D.R.A.I.N", "Orgasm (51+): " + x);
      }
    },
    battleEnd(st) {
      const e = fxNamed(st, "D.R.A.I.N");
      if (e) removeEffect(st, e.id);
    }
  }
});

REG("Pom Pom", {
  order: 5,
  ...CHEER,
  // with a Pom Pom on every Arm and Tentacle, the same Sustained Spell can be cast twice (effects.js fxCastBlock)
  rules: { sustainTwice: 1 }
});
function sustainTwiceReady(st) {
  const limbs = computeFor(st).parts.filter(p => /Arm|Tentacle/.test(p.n)).length;
  return limbs > 0 && itemCount(st, "Pom Pom") >= limbs;
}
REG("Cursed Dildo", {
  order: 5,
  // on penetration: a random Curse from the wearer's wish-list (Favored Curses) at a d100 Strength, or that Curse's Forced
  // Activation if they already have it; their other Curses +5. The new Curse goes with the dildo unless they Orgasm or Ejaculate.
  applied: {
    placed(w, r) {
      const all = E.filter(e => e.b === "Curse");
      const fav = (w.favored || "")
        .split(/\n/)
        .map(s => s.trim().toLowerCase())
        .filter(Boolean)
        .map(n => all.find(e => e.n.toLowerCase() === n))
        .filter(Boolean);
      w.bc
        .filter(o => BYKEY[o.key] && BYKEY[o.key].b === "Curse")
        .forEach(o => {
          o.str = Math.min(100, (o.str | 0) + 5);
        });
      if (!fav.length) return "no Favored Curses listed: pick the Curse by hand (other Curses +5)";
      const e = fav[rnd(fav.length) - 1];
      if (w.bc.some(o => o.key === e.key))
        return e.n + ": Forced Activation · " + (curseForced(w, e.n, {}) || "apply it by hand");
      const s = rnd(100);
      w.bc.push({
        id: uid(),
        key: e.key,
        tier: 0,
        tier2: 0,
        v: 0,
        k: {},
        c: {},
        on: true,
        str: s,
        s: {},
        loc: "Main Body",
        cursedDildo: r.id
      });
      r.keep = 0;
      return e.n + " at Strength " + s + " (other Curses +5)" + corrCursed(w);
    },
    orgasm(w, r) {
      r.keep = 1;
    },
    ejac(w, r) {
      r.keep = 1;
    },
    removed(w, r) {
      if (r.keep) {
        w.bc.forEach(o => {
          if (o.cursedDildo === r.id) delete o.cursedDildo;
        });
        return "the Curse stays (they climaxed)";
      }
      const n = w.bc.length;
      w.bc = w.bc.filter(o => o.cursedDildo !== r.id);
      return n > w.bc.length ? "its Curse leaves with it" : "";
    }
  }
});
// several body parts bound by one piece: placing binds them (Bound Roll Strength = its Roll Strength), removing frees them
function peBindParts(w, r, re) {
  const L = computeFor(w)
    .parts.map(p => p.n)
    .filter(n => re.test(n));
  w.boundStr = w.boundStr || {};
  L.forEach(p => {
    w.bound[p] = true;
    w.boundStr[p] = peStr(r);
  });
  r.boundParts = L;
  return L.length ? L.join(", ") + " Bound" : "nothing to bind";
}
function peFreeParts(w, r) {
  (r.boundParts || []).forEach(p => {
    // Layering: All Escape Rolls for each layered Restraint must be Successful to free the Limb
    if ((w.peApplied || []).some(y => y !== r && !y.dis && (y.boundParts || []).includes(p))) return;
    delete w.bound[p];
    if (w.boundStr) delete w.boundStr[p];
  });
  return (r.boundParts || []).length ? "freed: " + r.boundParts.join(", ") : "";
}
// N.U.L.L: placed on a body part (a Grapple), it sends the part to Interdimensional Space: it can't be used or aimed at. A Head sent
// there can't change Position, Target anyone, or Evade. Paired (2 AP) with a NULL they hold and switched on (1 AP), the part comes out
// of that NULL: its holder and whoever is Near them can reach it at any range. A NULL in the inventory is Held; one placed on someone is worn:
// "A Paired NULL in use cannot be Equipped as a Wearable nor can it be Activated if Both Paired NULLs are currently being Worn"
const nullFx = (st, part) => fxList(st).find(e => e.flags && e.flags.nullPart === part);
// the transported part a Lewd / Violate Zone lands on (Oral: the Head or Mouth; Pussy / Clit / Cock: the Genitalia; …)
const NULL_ZONE = {
  O: /Head|Mouth|Lips/,
  P: /Pussy|Genital|Clit/,
  CT: /Clit|Pussy|Genital/,
  CK: /Cock|Genital/,
  A: /Ass/,
  B: /Breast|Chest/,
  N: /Nipple|Breast|Chest/
};
const nullZone = (st, z) =>
  fxList(st).find(e => e.flags && e.flags.nullPart && NULL_ZONE[z] && NULL_ZONE[z].test(e.flags.nullPart));
const isNull = o => !!BYKEY[o.key] && BYKEY[o.key].n === "N.U.L.L (Non-Euclidean Universal Limb Link)";
const nullOut = H => (H.items || []).filter(o => isNull(o) && itemActive(o) && o.nullOn && o.nullPair);
const nullHeld = (A, T, part) =>
  TABS.some(
    H =>
      (H === A || rangeBetween(A, H) === "Near") &&
      nullOut(H).some(o => (T.peApplied || []).some(r => r.id === o.nullPair && r.part === part))
  );
REG("N.U.L.L (Non-Euclidean Universal Limb Link)", {
  order: 5,
  applied: {
    placed(w, r) {
      const head = /Head/.test(r.part || "");
      addEffect(w, {
        name: "N.U.L.L: " + (r.part || "body part"),
        src: "N.U.L.L",
        flags: Object.assign({ nullPart: r.part || "", nullRec: r.id }, head ? { noMove: 1, noTarget: 1 } : {}),
        dis: head ? ["EVA"] : [],
        note:
          (r.part || "The part") +
          " is in Interdimensional Space" +
          (head ? ": no changing Position, Targeting or Evasion" : "")
      });
      return (r.part || "the part") + " sent to Interdimensional Space";
    },
    removed(w, r) {
      w.temps = fxList(w).filter(e => !(e.flags && e.flags.nullRec === r.id));
      return (r.part || "the part") + " is back";
    }
  },
  always: {
    // the part that comes out of a NULL Held by them or by someone Near them: at any range
    rangeOK(st, key) {
      const R = st.roll;
      return rollTargets().some(t => {
        const e = ["LEW", "VIO"].includes(key) ? nullZone(t, R.vsZone) : R.vsPart && nullFx(t, R.vsPart);
        return !!e && nullHeld(st, t, e.flags.nullPart);
      });
    },
    // aiming at a part in Interdimensional Space (not through a paired NULL), or using one of their own
    block(st) {
      const R = st.roll;
      if (R.peUse && nullOut(st).some(o => o.id === R.peUse))
        return ["N.U.L.L", "This Paired NULL is in use: it can't be placed on anyone"];
      if (R.part && nullFx(st, R.part)) return ["N.U.L.L", R.part + " is in Interdimensional Space"];
      const T = rollTargets().filter(t => t !== st);
      const t = T.find(x => R.vsPart && nullFx(x, R.vsPart) && !nullHeld(st, x, R.vsPart));
      if (t) return ["N.U.L.L", tabName(t) + "'s " + R.vsPart + " is in Interdimensional Space"];
      if (["LEW", "VIO"].includes(R.type) && R.vsZone) {
        const z = T.find(x => {
          const e = nullZone(x, R.vsZone);
          return e && !nullHeld(st, x, e.flags.nullPart);
        });
        if (z)
          return [
            "N.U.L.L",
            tabName(z) + "'s " + nullZone(z, R.vsZone).flags.nullPart + " is in Interdimensional Space"
          ];
      }
    }
  },
  itemUI: (st, o, i) => {
    const L = [];
    TABS.forEach(t =>
      (t.peApplied || []).forEach(
        r =>
          BYKEY[r.key] &&
          BYKEY[r.key].n === "N.U.L.L (Non-Euclidean Universal Limb Link)" &&
          r.by === TAB_ID(st) &&
          L.push([r.id, tabName(t) + ": " + (r.part || "?")])
      )
    );
    return L.length
      ? `<label class="inline">Paired with ${sel(`items.${i}.nullPick`, L, o.nullPick || L[0][0], 'style="width:auto"')}</label>` +
          (o.nullPair ? `<span class="muted">${o.nullOn ? "On" : "Off"}</span>` : "")
      : '<span class="muted">no NULL of yours placed</span>';
  },
  use: {
    cost: o => ({ AP: o.nullPair && o.nullPair === o.nullPick ? 1 : 2 }),
    run(st, o) {
      const pick =
        o.nullPick ||
        (() => {
          let id = "";
          TABS.forEach(t =>
            (t.peApplied || []).forEach(r => {
              if (
                !id &&
                BYKEY[r.key] &&
                BYKEY[r.key].n === "N.U.L.L (Non-Euclidean Universal Limb Link)" &&
                r.by === TAB_ID(st)
              )
                id = r.id;
            })
          );
          return id;
        })();
      if (!pick) {
        note("Place a NULL on someone first.");
        return false;
      }
      if (o.nullPair !== pick) {
        o.nullPair = pick;
        o.nullPick = pick;
        o.nullOn = 0;
        return "paired (the previous pairing is desynced)";
      }
      o.nullOn = o.nullOn ? 0 : 1;
      return "Paired NULL " + (o.nullOn ? "On: the part comes out of it" : "Off");
    }
  }
});
REG("Titanium Carbon Fiber Net", {
  order: 5,
  burstCost: 200, // The Mana Cost with Barrier Burst would be 200

  // every limb at once, Non-Human ones too (four simultaneous Escape Rolls are rule text)
  applied: {
    placed(w, r) {
      return peBindParts(w, r, /Arm|Leg|Tail|Tentacle|Wing|Snake/);
    },
    removed(w, r) {
      return peFreeParts(w, r);
    },
    escNeed() {
      return 4;
    }
  }
});
REG("Bodysack", {
  order: 5,
  burstCost: r => (r.full ? 200 : 100), // The Mana Cost with Barrier Burst would be 100 at Half and 200 when Equipped
  // over the top half (Head, Arms, Wings, Horns) or the bottom half (Legs, Snake Body, Tails); stuffing them in fully is rule text
  peUI: (st, r, j) =>
    `<label class="inline">Half ${sel(
      `peApplied.${j}.half`,
      [
        ["Top", "Top half"],
        ["Bottom", "Bottom half"]
      ],
      r.half || "Top",
      'style="width:auto"'
    )}</label>`,
  applied: {
    placed(w, r) {
      return peBindParts(w, r, (r.half || "Top") === "Top" ? /Head|Arm|Wing|Horn/ : /Leg|Snake|Tail/);
    },
    removed(w, r) {
      return peFreeParts(w, r);
    },
    escNeed(w, r) {
      return r.full ? 4 : 2;
    }
  },
  // the one who placed it spends 2 AP to stuff them in fully: every body part Bound
  peActions: {
    "Stuff in fully (2 AP)": (w, r) => {
      if (r.full) return "already stuffed in fully";
      const A = r.by && tabOf(r.by);
      if (A && auto("abilityCost")) {
        if ((A.cur.ap | 0) < 2) {
          note(tabName(A) + " needs 2 AP.");
          return "";
        }
        A.cur.ap -= 2;
      }
      r.full = 1;
      peFreeParts(w, r);
      return "stuffed in fully: " + peBindParts(w, r, /./) + " (four Escapes in one turn to get out)";
    }
  }
});
// Rope and Steel Chains: with any Arm or Leg already Bound, or with Evasion disabled, they restrain every Arm and Leg (Evasion
// disabled); otherwise the limb they are placed on. The lasso (a Grapple Roll with the
// piece): bind one limb of a Near character, or pull a Far one Near with Knock Down (not Lead Weight). Rope and Steel Chains (pullBack): a Target whose BPD is Equal or Greater chooses to be
// pulled or to pull them instead for 1 AP (t.pullBack, pullChoice). tether: the piece attached to the Bound character can be
// Targeted (clothaccess.js itemAimList, tetherHit)
const ROPE_LIMB = /Arm|Leg/;
const ropeApplied = nm => ({
  // Steel Chains on a character whose Evasion is Disabled: All Limbs (Tails, Tentacles, Wings, a Snake Body too), not only Arms and Legs
  placed(w, r) {
    const eva = computeFor(w).dice.disabled.has("EVA"),
      all = Object.keys(w.bound || {}).some(p => w.bound[p] && ROPE_LIMB.test(p)) || eva;
    const re = eva && nm === "Steel Chains" ? /Arm|Leg|Tail|Tentacle|Wing|Snake/ : ROPE_LIMB;
    return all
      ? peBindParts(w, r, re) + (eva ? " (Evasion disabled)" : "")
      : peBindParts(w, r, { test: p => p === r.part });
  },
  removed(w, r) {
    return peFreeParts(w, r);
  },
  dice(w, r, by, D) {
    if ((r.boundParts || []).length > 1 && D.EVA) {
      D.disabled.add("EVA");
      D.why.rope = nm + ": every limb restrained, Evasion disabled";
    }
  }
});
// the lasso landed on a Far character (lassoRec: reg/item-pacification.js)
function lassoFar(st, t, o) {
  if (hasName(t, "Lead Weight")) return tabName(t) + " (Lead Weight) can't be pulled";
  {
    const an = clawAnchor(t, itemName(o), st);
    if (an) return an;
  }
  const R = REGS[BYKEY[o.key].n];
  if (
    R &&
    R.pullBack &&
    !hasName(st, "Lead Weight") &&
    (computeFor(t).stats.BPD | 0) >= (computeFor(st).stats.BPD | 0)
  ) {
    t.pullBack = { by: TAB_ID(st), n: BYKEY[o.key].n };
    return (
      tabName(t) +
      "'s BPD is Equal or Greater: they choose to be pulled Near or to pull " +
      tabName(st) +
      " instead (1 AP)"
    );
  }
  return lassoPull(st, t);
}
// the pull: t is moved to by's Position, Knock Down unless Immune
function lassoPull(by, t) {
  const g = groupOf(by);
  if (g) placeIn(t, g.id);
  let kd = "";
  if (!immuneTo(t, "Knock Down") && !t.status.some(s => s.name === "Knock Down")) {
    t.status.push({ name: "Knock Down", turns: (STATUS["Knock Down"] || {}).turns ?? null });
    statusHook(t, "Knock Down");
    kd = ", Knock Down";
  }
  return tabName(t) + " pulled Near" + kd;
}
// the Target of a Far lasso with BPD Equal or Greater: be pulled (back false) or pull the lasso's user instead (1 AP)
function pullChoice(st, back) {
  const pb = st.pullBack,
    A = pb && tabOf(pb.by);
  if (!pb) return "";
  if (!A || rangeBetween(st, A) !== (pb.from || "Far")) {
    delete st.pullBack;
    commit();
    return "";
  }
  if (back) {
    if ((st.cur.ap | 0) < 1) {
      note(tabName(st) + " needs 1 AP.");
      return "";
    }
    st.cur.ap -= 1;
  }
  delete st.pullBack;
  const pull = pb.from === "Distant" ? goopPullFar : lassoPull, // Sticky Rope from Distant: to Far
    t = back ? (pb.n !== "Sticky Rope" && clawAnchor(A, pb.n, st)) || pull(st, A) : pull(A, st);
  (st.log = st.log || []).unshift({
    title: pb.n + (back ? ": pulled back" : ": pulled"),
    body: t + (back ? " (instead, −1 AP)" : ""),
    turn: st.cur.turn,
    t: Date.now()
  });
  commit();
  return t;
}
function pullBackHTML() {
  const pb = ST.pullBack,
    A = pb && tabOf(pb.by);
  if (!A || rangeBetween(ST, A) !== (pb.from || "Far")) return "";
  const to = pb.from === "Distant" ? "Far" : "Near";
  return `<div class="prompt"><b>${esc(tabName(A))}</b>'s <b>${esc(pb.n)}</b> caught you from ${pb.from === "Distant" ? "Distant" : "Far"} away. Your BPD is Equal or Greater than theirs: be pulled ${to}, or pull them instead (1 AP).<div class="flex" style="margin-top:6px"><button class="sm primary" data-a="pullLet">Be pulled ${to}</button><button class="sm" data-a="pullBack">Pull ${esc(tabName(A))} instead (1 AP)</button></div></div>`;
}
REG("Rope", {
  order: 5,
  ...lassoRec,
  pullBack: true,
  applied: ropeApplied("Rope")
});
REG("Steel Chains", {
  order: 5,
  ...lassoRec,
  pullBack: true,
  mods(st, o) {
    return [["GRA", -20, "Steel Chains (unwieldy)"]];
  },
  applied: ropeApplied("Steel Chains")
});
// ---- Thoth Tarot (v0.7.302.0): 1 AP: a random Card for themselves or Any Ally. d2 the Arcana; Major: d22, a Trait of Choice from its
// Magic Category until the End of Battle (One per Character; with All of them already, that Category's Spells cost no Mana, or for the
// Elementals Damage and Damage Potential Doubled: cur.tarot); Minor: d4 the Suit, d14 × 5% of that Stat's Max
const ARCANA = {
  1: ["The Fool", "Motokinesis"],
  2: ["The Magus", "Manakinesis"],
  3: ["The Priestess", "Umbrakinesis"],
  4: ["The Empress", "Lactokinesis"],
  18: ["The Emperor", "Transmutation"],
  6: ["The Hierophant", "Animakinesis"],
  7: ["The Lovers", "Telepathy"],
  8: ["The Chariot", "Hemokinesis"],
  12: ["Adjustment", "Gyrokinesis"],
  10: ["The Hermit", "Chronokinesis"],
  11: ["Fortune", "Tychokinesis"],
  9: ["Lust", "Enthrallment"],
  13: ["The Hanged Man", "Vitakinesis"],
  14: ["Death", "Polymorphism"],
  15: ["Art", "Magnokinesis"],
  16: ["The Devil", "Erokinesis"],
  17: ["The Tower", "Acoustikinesis"],
  5: ["The Star", "Sanitization"],
  19: ["Moon", "Hallucikinesis"],
  20: ["The Sun", "Elemental"],
  21: ["The Aeon", "Spatiokinesis"],
  22: ["The Universe", "Telekinesis"]
};
const SUITS = ["Wands", "Cups", "Swords", "Disks"];
const COURT = { 11: "Knight", 12: "Queen", 13: "Prince", 14: "Princess" };
const arcanaTraits = cat => E.filter(e => e.b === "Magic" && e.g === cat);
const tarotOff = t => {
  t.traits = t.traits.filter(x => !x.tarot);
  delete t.cur.tarot;
};
const tarotAsk = (t, title, text, btns) =>
  (t.prompts = t.prompts || []).push({ id: uid(), title: "Thoth Tarot: " + title, text, btns });
function tarotDraw(t) {
  if (rnd(2) === 1) {
    const [card, cat] = ARCANA[rnd(22)],
      L = arcanaTraits(cat),
      own = t.traits.filter(x => !x.tarot).map(x => x.key);
    if (L.every(e => own.includes(e.key))) {
      tarotOff(t);
      t.cur.tarot = cat;
      return (
        card +
        " (" +
        cat +
        "): All its Traits already theirs: " +
        (cat === "Elemental" ? "Elemental Damage and Damage Potential Doubled" : cat + " Spells cost 0 Mana") +
        " for the rest of the Battle"
      );
    }
    const P = L.filter(e => !t.traits.some(x => x.key === e.key) && !reqUnmet(t, e));
    if (!P.length) return card + " (" + cat + "): no Trait whose prerequisites " + tabName(t) + " meets";
    tarotAsk(
      t,
      card,
      "One Trait of Choice from " + cat + ", for the rest of the Battle.",
      P.map(e => ({ label: e.n, fn: "tarotTrait", arg: e.key }))
    );
    return card + ": " + tabName(t) + " picks one Trait from " + cat;
  }
  const s = SUITS[rnd(4) - 1],
    n = rnd(14),
    c = computeFor(t),
    card = (COURT[n] || n) + " of " + s,
    of = m => fl(((m | 0) * n * 5) / 100);
  if (s === "Cups") {
    const g = manaGain(t, of(c.stats.MM), c.stats.MM);
    return card + ": +" + g.n + " Mana" + g.to;
  }
  if (s === "Swords") {
    const v = of(spMaxOf(t));
    addSP(t, v, "Thoth Tarot");
    return card + ": +" + v + " SP";
  }
  if (s === "Disks") {
    const v = of(c.ppMax);
    tarotAsk(t, card, v + " PP, up or down as they prefer.", [
      { label: "Decrease", fn: "tarotPP", arg: String(-v), cls: "primary" },
      { label: "Increase", fn: "tarotPP", arg: String(v) }
    ]);
    return card + ": " + tabName(t) + " picks PP ±" + v;
  }
  const v = fl(of(c.totalHPmax) * blessedF(t, "Loved Existence")),
    P = gleeParts(t);
  if (!P.length) return card + ": nothing to Recover";
  if (P.length === 1) return card + ": " + healPart(t, P[0], v);
  tarotAsk(
    t,
    card,
    "Recover " + v + " HP. Which Body Part?",
    P.map(p => ({ label: p, fn: "tarotHP", arg: v + "|" + p }))
  );
  return card + ": " + v + " HP for " + tabName(t);
}
REG("Thoth Tarot", {
  order: 5,
  orders: { "always.manaCost": 95, "always.send": 62 },
  itemUI: (st, o, i) =>
    `<label class="inline">For ${sel(
      `items.${i}.to`,
      [["", tabName(st)]].concat(TABS.filter(t => t !== st && isAlly(t, st)).map(t => [TAB_ID(t), tabName(t)])),
      o.to || "",
      'style="width:auto"'
    )}</label>`,
  use: {
    cost: { AP: 1 },
    run(st, o) {
      const t = (o.to && tabOf(o.to)) || st;
      return "Drawn for " + tabName(t) + ": " + tarotDraw(t);
    }
  },
  prompts: {
    tarotTrait(k) {
      const e = BYKEY[k];
      if (!e) return;
      tarotOff(ST);
      ST.traits.push({
        id: uid(),
        key: k,
        tier: 0,
        tier2: 0,
        v: 0,
        k: {},
        c: {},
        on: true,
        free: true,
        by: "Thoth Tarot",
        tarot: 1
      });
      log("Thoth Tarot", e.n + " for the rest of the Battle");
    },
    tarotPP(v) {
      const b = ST.cur.pp | 0;
      ST.cur.pp = clamp(b + +v, 0, computeFor(ST).ppMax);
      log("Thoth Tarot", "PP " + b + " → " + ST.cur.pp);
    },
    tarotHP(a) {
      const [v, p] = String(a).split("|");
      log("Thoth Tarot", healPart(ST, p, +v));
    }
  },
  always: {
    manaCost(st, v) {
      const ts = st.cur.tarot && curTraitSpell(),
        e = ts && (ts.e || BYKEY[TB_KEY(ts.name)]);
      if (e && e.g === st.cur.tarot) return 0;
    },
    send(st, P) {
      if (st.cur.tarot !== "Elemental" || !(P.imbue || []).length) return;
      const cor = P.imbue.some(n => IMBUE[n] && IMBUE[n].corrupt);
      if (P.dmg && !cor) P.dmg *= 2;
      if (P.dmgPot) P.dmgPot *= 2;
      P.label += " (The Sun: " + (cor ? "Damage Potential" : "Damage") + " ×2)";
    },
    battleEnd: tarotOff
  }
});
// ---- M.A.T.E.D (v0.7.302.0): Paired with another (o.mate: its id, both ways), it teleports an Item, its User, or up to Three
// Characters or any number of Items (o.hot: not for 2 Turns), at once or after a Delay (o.mtAt: the Turn, o.mtJob), and stays or goes along
const MATED = "M.A.T.E.D. (Mass Atomization Temporal Euclid Device)";
const matedAll = () =>
  TABS.flatMap(t =>
    (t.items || [])
      .filter(o => BYKEY[o.key] && BYKEY[o.key].n === MATED)
      .map(o => ({ o, st: t, g: (groupOf(t) || {}).id }))
  ).concat(
    Object.keys(ENC.piles || {}).flatMap(g =>
      ENC.piles[g].filter(x => BYKEY[x.o.key] && BYKEY[x.o.key].n === MATED).map(x => ({ o: x.o, st: null, g, x }))
    )
  );
const matedAt = id => id && matedAll().find(m => m.o.id === id);
const matedWhere = m => (m.st ? tabName(m.st) : "Dropped at " + groupLabel({ id: m.g }));
const matedNear = st => TABS.filter(t => (groupOf(t) || {}).id === (groupOf(st) || {}).id);
const matedItems = (st, o) =>
  (st.items || []).filter(x => x !== o && !x.hidden && !x.stored && !x.dropped && !isInteg(x));
// out of the holds of (and off) everyone who isn't Near any more
function leaveHolds(st) {
  let n = 0;
  const far = id => tabOf(id) && rangeBetween(st, tabOf(id)) !== "Near";
  Object.entries(st.boundBy || {}).forEach(([l, b]) => {
    if (b && st.bound[l] && far(b.by)) {
      freeLimb(st, l);
      n++;
    }
  });
  Object.entries(st.penBy || {}).forEach(([h, b]) => {
    if (b && (st.pen[h] | 0) > 0 && far(b.by)) {
      endPen(st, h, "gone elsewhere");
      n++;
    }
  });
  TABS.forEach(t => {
    if (t !== st && rangeBetween(st, t) !== "Near") releaseAll(st, t);
  });
  return n;
}
// an Item of st's to where the other M.A.T.E.D is: its holder's Inventory, or on the ground Near it
function matedSend(st, x, D) {
  if (D.st === st) return itemName(x);
  if (D.st) {
    takeItem(st, D.st, x, "M.A.T.E.D");
    return itemName(x);
  }
  if (x.eq) itemEvent(st, x, "unequip");
  const at = pileDrop(st, x, "Teleported");
  if (!at) return "";
  const P = pileOf(at.id);
  pileOf(D.g).push(
    P.splice(
      P.findIndex(y => y.o === x),
      1
    )[0]
  );
  return itemName(x);
}
function matedGo(st, o, job) {
  const D = matedAt(o.mate),
    here = (groupOf(st) || {}).id;
  if (!D) return "the Paired M.A.T.E.D is gone: nothing teleported";
  const many = job.k === "chars" || job.k === "items";
  if (many) o.hot = (st.cur.turn | 0) + 2;
  const hot = many ? " · overheated for 2 Turns" : "";
  if (!(st.items || []).includes(o)) return "Failed: " + tabName(st) + " no longer has it";
  let txt;
  const who = job.k === "user" ? [st] : job.k === "chars" ? job.ids.map(tabOf) : [];
  if (job.k === "user" || job.k === "chars") {
    if (who.length > 3) return "Failed: more than Three Characters" + hot;
    if (!who.length || who.some(t => !t || (groupOf(t) || {}).id !== here))
      return "Failed: the Target isn't Near" + hot;
    if (job.f !== "move" && who.includes(st) && o.eq) pileDrop(st, o, "M.A.T.E.D (Stationary)");
    if (job.f === "move" && !who.includes(st)) matedSend(st, o, D);
    if (job.f !== "move" && who.includes(st) && (st.items || []).includes(o)) pileDrop(st, o, "M.A.T.E.D (Stationary)");
    const to = D.st ? (groupOf(D.st) || {}).id : D.g;
    if (!ENC.groups.some(g => g.id === to)) ENC.groups.push({ id: to, members: [] });
    who.forEach(t => {
      if ((groupOf(t) || {}).id !== to) placeIn(t, to);
    });
    encNormalize();
    who.forEach(leaveHolds);
    txt = who.map(tabName).join(", ");
  } else {
    const L = job.ids.map(id => (st.items || []).find(x => x.id === id));
    if (!L.length || L.some(x => !x)) return "Failed: the Item isn't on them" + hot;
    txt = L.map(x => matedSend(st, x, D)).join(", ");
    if (job.f === "move") matedSend(st, o, D);
  }
  return (
    txt +
    " teleported to " +
    (D.st ? tabName(D.st) : "the other M.A.T.E.D") +
    (job.f === "move" ? ", the M.A.T.E.D along" : "") +
    hot
  );
}
const matedJob = (st, o) => {
  const k = o.mtK || "user";
  return {
    k,
    f: o.mtF || "stay",
    ids:
      k === "item"
        ? [o.mtItem || (matedItems(st, o)[0] || {}).id].filter(Boolean)
        : k === "user"
          ? [TAB_ID(st)]
          : (k === "chars" ? o.mtC : o.mtI) || []
  };
};
const matedTick = (i, k, id, label, on) =>
  `<label class="inline"><input type="checkbox" data-a="matedTick" data-i="${i}" data-k="${k}" data-id="${esc(id)}" ${on ? "checked" : ""}>${esc(label)}</label>`;
REG(MATED, {
  order: 5,
  itemUI(st, o, i) {
    const m = matedAt(o.mate),
      w = 'style="width:auto"',
      L = matedAll().filter(
        x => x.o !== o && x.o.id !== o.mate && x.st && x.o.eq && (x.st === st || matedNear(st).includes(x.st))
      ),
      pair =
        L.length || o.mtPair
          ? `<label class="inline">Pair with ${sel(`items.${i}.mtPair`, [["", "—"]].concat(L.map(x => [x.o.id, matedWhere(x) + ": " + itemName(x.o)])), o.mtPair || "", w)}</label>`
          : "";
    if (!m) return pair || '<span class="tiny muted">Not Paired: Equip it and another one Near</span>';
    if (o.mtAt)
      return `<span class="chip">Teleports on Turn ${o.mtAt}</span> <span class="tiny muted">Use: cancel (1 AP)</span>`;
    const k = o.mtK || "user",
      IT = matedItems(st, o);
    return (
      `<span class="chip">Paired: ${esc(matedWhere(m))}</span> ` +
      ((o.hot | 0) > 0 && st.cur.turn <= o.hot
        ? `<span class="chip neg">overheated until Turn ${o.hot + 1}</span> `
        : "") +
      `<label class="inline">Teleports ${sel(
        `items.${i}.mtK`,
        [
          ["user", "the User"],
          ["item", "an Item"],
          ["chars", "Characters (up to 3)"],
          ["items", "several Items"]
        ],
        k,
        w
      )}</label> ` +
      (k === "item"
        ? sel(
            `items.${i}.mtItem`,
            IT.map(x => [x.id, itemName(x)]),
            o.mtItem || "",
            w
          ) + " "
        : "") +
      (k === "chars"
        ? matedNear(st)
            .map(t => matedTick(i, "mtC", TAB_ID(t), tabName(t), (o.mtC || []).includes(TAB_ID(t))))
            .join(" ") + " "
        : "") +
      (k === "items"
        ? IT.map(x => matedTick(i, "mtI", x.id, itemName(x), (o.mtI || []).includes(x.id))).join(" ") + " "
        : "") +
      `<label class="inline">after ${num(`items.${i}.mtD`, o.mtD || 0, "s")} Turns</label> ` +
      `<label class="inline">then it ${sel(
        `items.${i}.mtF`,
        [
          ["stay", "stays there"],
          ["move", "goes along"]
        ],
        o.mtF || "stay",
        w
      )}</label> ` +
      pair
    );
  },
  actions: {
    matedTick(el) {
      const o = ST.items[+el.dataset.i],
        k = el.dataset.k,
        id = el.dataset.id;
      if (!o || !["mtC", "mtI"].includes(k)) return;
      const L = o[k] || [];
      o[k] = L.includes(id) ? L.filter(x => x !== id) : L.concat(id);
      commit();
    }
  },
  use: {
    avail: o => itemActive(o) && (!!o.mtPair || !!matedAt(o.mate)),
    cost: o => ({ AP: o.mtPair ? 2 : 1 }),
    run(st, o) {
      if (o.mtPair) {
        const m = matedAt(o.mtPair);
        o.mtPair = "";
        if (!m || !m.o.eq || !m.st || !matedNear(st).includes(m.st)) {
          note("Both M.A.T.E.D must be Equipped, and Near each other.");
          return false;
        }
        [o, m.o].forEach(x => {
          const old = matedAt(x.mate);
          if (old) delete old.o.mate;
          delete x.mtAt;
        });
        o.mate = m.o.id;
        m.o.mate = o.id;
        return "Paired with " + matedWhere(m) + "'s";
      }
      if (o.mtAt) {
        delete o.mtAt;
        delete o.mtJob;
        return "the Delay is cancelled";
      }
      if ((o.hot | 0) > 0 && st.cur.turn <= o.hot) {
        note("Overheated: usable again on Turn " + (o.hot + 1) + ".");
        return false;
      }
      const job = matedJob(st, o),
        n = Math.max(0, o.mtD | 0);
      if (!job.ids.length) {
        note("Pick what is teleported first.");
        return false;
      }
      if (n) {
        o.mtAt = (st.cur.turn | 0) + n;
        o.mtJob = job;
        return "teleports in " + n + " Turn" + (n > 1 ? "s" : "");
      }
      return matedGo(st, o, job);
    }
  },
  always: {
    turnStart(st, notes) {
      (st.items || [])
        .filter(o => o.mtAt && BYKEY[o.key] && BYKEY[o.key].n === MATED && st.cur.turn >= o.mtAt)
        .forEach(o => {
          const job = o.mtJob;
          delete o.mtAt;
          delete o.mtJob;
          notes.push("M.A.T.E.D: " + matedGo(st, o, job));
        });
    },
    battleEnd(st) {
      (st.items || []).forEach(o => delete o.hot);
    }
  }
});
// ---- C.A.P.T.U.R.E (v0.7.302.0): the Atomization Beam (2 AP, Near or Far, Undodgeable: Struggle against 20 + the Chance Number) or
// pressed against them with a Grapple Roll or Think Fast (Escape against 40 + it). Trapped (effect flag captured: the device's id):
// Defeated, All Characteristics and Traits Disabled, until released for 1 AP or the device is Destroyed
const CAPT = "C.A.P.T.U.R.E (Capsulize Atomic Portable Titanium Utilitarian Restrain Ellipsoid)";
const capHeld = id => TABS.find(t => fxList(t).some(e => e.flags && e.flags.captured === id));
const capFree = id => !capHeld(id);
const capFx = st => fxList(st).find(e => e.flags && e.flags.captured);
const capItem = id => {
  for (const t of TABS) {
    const o = (t.items || []).find(x => x.id === id);
    if (o) return o;
  }
  for (const g in ENC.piles || {}) {
    const x = ENC.piles[g].find(y => y.o.id === id);
    if (x) return x.o;
  }
  return null;
};
const capGone = id => {
  const o = capItem(id);
  return !o || o.broken || o.od === 0;
};
const capChance = t => {
  const c = computeFor(t),
    p = (100 * c.totalHP) / Math.max(1, c.totalHPmax);
  return p >= 80 ? 10 : p >= 60 ? 20 : p >= 40 ? 30 : p >= 20 ? 40 : 50;
};
function capAsk(t, id, k, base) {
  const need = base + capChance(t),
    off = computeFor(t).dice.disabled.has(k);
  (t.prompts = t.prompts || []).push({
    id: uid(),
    title: "C.A.P.T.U.R.E",
    text:
      "Atomization Roll Strength " +
      need +
      ": " +
      (off
        ? RNAME[k] + " is Disabled."
        : "a " + RNAME[k] + " Roll of " + need + " or more breaks free and Destroys it."),
    btns: (off
      ? []
      : [{ label: RNAME[k] + " Roll", fn: "capRoll", arg: [id, k, need].join("|"), cls: "primary" }]
    ).concat([{ label: off ? "Trapped" : "Don't resist", fn: "capRoll", arg: id + "|no" }])
  });
  return "Atomization, Roll Strength " + need + ": " + tabName(t) + " answers it";
}
const capTrap = (t, id) => {
  addEffect(t, {
    name: "C.A.P.T.U.R.E",
    src: "C.A.P.T.U.R.E",
    unique: 1,
    dis: OFFR.concat(["EVA", "ESC", "STR", "RES", "BAR"]),
    flags: {
      captured: id,
      noMove: 1,
      noTarget: 1,
      offNames: t.chars
        .concat(t.traits)
        .map(x => (BYKEY[x.key] || {}).n)
        .filter(Boolean)
    },
    note: "Trapped inside: Defeated, All Characteristics and Traits Disabled, until released (1 AP) or the device is Destroyed"
  });
  Object.keys(t.bound || {}).forEach(l => t.bound[l] && freeLimb(t, l));
  releaseAll(t);
};
REG(CAPT, {
  order: 5,
  itemUI(st, o, i) {
    const t = capHeld(o.id);
    if (t)
      return `<span class="chip">Inside: ${esc(tabName(t))}</span> <span class="tiny muted">Use: release (1 AP)</span>`;
    const L = TABS.filter(x => x !== st && !capFx(x) && ["Near", "Far"].includes(rangeBetween(st, x)));
    return (
      (L.length
        ? `<label class="inline">Beam at ${sel(
            `items.${i}.to`,
            L.map(x => [TAB_ID(x), tabName(x)]),
            o.to || TAB_ID(L.find(x => foeOf(x, st)) || L[0]),
            'style="width:auto"'
          )}</label> `
        : "") + chk(`items.${i}.capOn`, o.capOn, "Press it on them with the next Grapple Roll")
    );
  },
  use: {
    cost: o => ({ AP: capHeld(o.id) ? 1 : 2 }),
    run(st, o) {
      const c = capHeld(o.id);
      if (c) {
        removeEffect(c, capFx(c).id);
        if (groupOf(st)) placeIn(c, groupOf(st).id);
        return tabName(c) + " is released";
      }
      const L = TABS.filter(x => x !== st && !capFx(x) && ["Near", "Far"].includes(rangeBetween(st, x))),
        t = L.find(x => TAB_ID(x) === o.to) || L.find(x => foeOf(x, st));
      if (!t) {
        note("Atomization Beam: a Near or Far Target.");
        return false;
      }
      return "Atomization Beam at " + tabName(t) + ": " + capAsk(t, o.id, "STR", 20);
    }
  },
  send(st, o, P) {
    if (!capFree(o.id)) return;
    const thrown = P.sr === "Think Fast" && st.roll.tfItem === o.id;
    if (!(thrown || (o.capOn && P.type === "GRA" && !P.pe && !P.place && !P.sr))) return;
    P.capture = o.id;
    if (thrown) P.dmg = 0;
    o.capOn = false;
    P.label += " (C.A.P.T.U.R.E)";
  },
  prompts: {
    capRoll(a) {
      const [id, k, need] = String(a).split("|"),
        o = capItem(id);
      if (!o || capGone(id)) return log("C.A.P.T.U.R.E", "it is gone");
      if (k !== "no" && rollCheck(ST, k, +need, "C.A.P.T.U.R.E")) {
        o.od = 0;
        o.broken = 1;
        o.eq = false;
        return log("C.A.P.T.U.R.E", "Broke free: the device is Destroyed");
      }
      capTrap(ST, id);
      log("C.A.P.T.U.R.E", "Trapped inside: Defeated until released or the device is Destroyed");
    }
  },
  always: {
    bindBlock(st, p) {
      if (p.capture && capFree(p.capture) && !capGone(p.capture)) return capAsk(st, p.capture, "ESC", 40);
    },
    struck(T, A, p) {
      if (p.capture && p.type !== "GRA" && capFree(p.capture) && !capGone(p.capture))
        return capAsk(T, p.capture, "ESC", 40);
    },
    targets(st, L) {
      return L.some(t => t !== st && capFx(t)) ? L.filter(t => t === st || !capFx(t)) : L;
    },
    defeatAt: st => (capFx(st) ? "yes" : undefined),
    sync(st) {
      const e = capFx(st);
      if (e && capGone(e.flags.captured)) {
        removeEffect(st, e.id);
        bcLog(st, "C.A.P.T.U.R.E", "Destroyed: " + tabName(st) + " is free");
      }
    }
  }
});
// ---- Tria Prima (v0.7.303.0): one of the Three Primes (o.prime), for 1 AP on themselves or Any Near Character. Its Weight (o.prW) sets
// its uses; each one shrinks it (o.prU: uses left); reborn by a Successful Rest, never Repaired.
// Soul: Improved Transmutation for 2 Turns per use (cur.sulf: the last of them), read by triaOn in those Traits' own code
const TRIA_USES = { Light: 2, Medium: 4, Heavy: 8, Cumbersome: 16, Leaden: 32 };
const TRIA_TIER = ["Fashionista", "Item Shift", "Weapon Alteration", "Disenchant"]; // "Reduce Spell Tier to Moderate"
const triaOn = st => !!(st && st.cur && st.cur.sulf) && (st.cur.turn | 0) <= st.cur.sulf;
const triaMore = m => triaOn(ST) && !m.trait2 && !m.tria;
const triaLeft = o => o.prU ?? TRIA_USES[o.prW || "Light"];
const triaW = n =>
  n > 16 ? "Leaden" : n > 8 ? "Cumbersome" : n > 4 ? "Heavy" : n > 2 ? "Medium" : n > 0 ? "Light" : "Feathery";
const triaFx = (t, n, x) => addEffect(t, Object.assign({ name: "Tria Prima: " + n, src: "Tria Prima", unique: 1 }, x));
// Status Effects, Toxins and Roll Penalties, but not those of Curses or Characteristics
const TRIA_ROLL = /^(ATT|GRA|LEW|VIO|CUR|OFF|REACT|EVA|ESC|STR|RES|BAR|ALL)\/?$/;
const rollPenalty = e =>
  Object.entries(e.mods || {}).some(([k, v]) => TRIA_ROLL.test(k) && (/\/$/.test(k) ? +v > 1 : +v < 0)) &&
  !/Curse/i.test(e.src || "") &&
  !E.some(x => x.n === e.src && ["Body", "Soul", "BCTrait", "Curse"].includes(x.b));
function triaCure(t) {
  const n = t.status.length;
  t.status = t.status.filter(s => ["Pregnant", "Lactating"].includes(s.name));
  const L = fxList(t).filter(e => (e.flags && e.flags.toxin) || rollPenalty(e));
  L.forEach(e => removeEffect(t, e.id));
  return n - t.status.length + L.length;
}
const triaHP = t => {
  const c = computeFor(t);
  c.parts.forEach(p => (t.hp[p.n] = c.maxOf(p.n)));
};
const triaDeath = st => {
  const e = fxFlag(st, "triaDeath");
  if (!e || !defeatedNow(st)) return "";
  removeEffect(st, e.id);
  triaHP(st);
  bcLog(st, "Tria Prima", "Defeated: All HP Restored to Full");
  return "Tria Prima: All HP Restored to Full";
};
const triaSoul = (n, ok, run) => [
  n,
  (t, st) => !st.cur.triaSoul && !!recOf(t, n) && ok(t),
  (t, st) => {
    st.cur.triaSoul = 1;
    return n + ": " + run(t);
  }
];
// [effect, when it can be used on t, what it does, 1 = all of its uses]
const TRIA = {
  soul: [
    [
      "Improve Transmutation Traits (2 Turns)",
      () => true,
      t => {
        t.cur.sulf = Math.max((t.cur.turn | 0) - 1, t.cur.sulf | 0) + 2;
        return "Transmutation Improved until the end of Turn " + t.cur.sulf;
      }
    ],
    triaSoul(
      "Henshin A Go Go Baby!",
      () => true,
      t => {
        const F = formsOf(t);
        if (F.active === "base" && F.list.length) formSwitch(t, F.list[0].id, "Second Wind");
        triaCure(t);
        triaHP(t);
        (t.clothes || []).forEach(c => Object.keys(c.parts || {}).forEach(p => (c.parts[p].cd = effMax(c, p))));
        return "All HP and CD Restored, Roll Penalties and Status Effects Removed";
      }
    ),
    triaSoul(
      "Magical Girl Transformation",
      t => (t.cur.mm | 0) < 100,
      t => {
        t.cur.mm = Math.max(t.cur.mm | 0, fl(computeFor(t).stats.MM / 2));
        return "Mana " + t.cur.mm;
      }
    ),
    triaSoul(
      "Super Mode Transformation",
      t => (t.cur.superUsed | 0) > 0,
      t => {
        t.cur.superUsed = 0;
        return "uses back to full (" + superMax(t) + ")";
      }
    ),
    triaSoul(
      "Carnal Mode Transformation",
      t => !!t.cur.carnalUsed,
      t => {
        const o = recOf(t, "Carnal Mode Transformation");
        t.cur.pp = computeFor(t).ppMax;
        (o.c = o.c || {})[CARNAL] = true;
        return "PP " + t.cur.pp + ", Carnal Mode once more";
      }
    )
  ],
  spirit: [
    [
      "Anima without Reducing Max HP (1 Turn)",
      () => true,
      t => {
        triaFx(t, "Anima", {
          turns: 1,
          flags: { triaAnima: 1 },
          note: "Anima Imbued Actions don't Reduce their Max HP"
        });
        return "Anima costs no Max HP for 1 Turn";
      }
    ],
    [
      "HP Restored Doubled (1 Turn)",
      () => true,
      t => {
        triaFx(t, "Life", {
          turns: 1,
          flags: { healX2: 1, healOutX2: 1 },
          note: "HP they Restore or have Restored is Doubled"
        });
        return "HP they Restore or have Restored is Doubled for 1 Turn";
      }
    ],
    [
      "Remove Undead (End of Battle)",
      t => hasName(t, "Undead"),
      t => {
        triaFx(t, "No Undead", {
          flags: { battleOnly: 1, offNames: ["Undead"] },
          note: "Undead Removed until the End of Battle"
        });
        fxList(t)
          .filter(e => (e.grant || []).includes("Undead"))
          .forEach(e => removeEffect(t, e.id));
        return "no longer Undead until the End of Battle";
      }
    ],
    [
      "Restore All HP upon Defeat (all uses)",
      t => !fxFlag(t, "triaDeath"),
      t => {
        triaFx(t, "Death Border", { flags: { triaDeath: 1 }, note: "Upon Defeat: All HP Restored to Full, Once" });
        return "All HP Restored to Full upon their next Defeat";
      },
      1
    ],
    [
      "Immortal: All Body Parts to 1 HP (all uses)",
      t => hasName(t, "Immortal") && !fxFlag(t, "triaMortal"),
      t => {
        triaFx(t, "Mortal", {
          flags: { battleOnly: 1, triaMortal: 1 },
          note: "Their HP is no longer Immutable until the End of Battle"
        });
        computeFor(t).parts.forEach(p => (t.hp[p.n] = 1));
        return "every Body Part at 1 HP";
      },
      1
    ],
    [
      "Transform into an Undead (End of Battle)",
      t => !hasName(t, "Undead"),
      t => {
        const off = fxNamed(t, "Tria Prima: No Undead");
        if (off) removeEffect(t, off.id);
        else
          triaFx(t, "Undead", { grant: ["Undead"], flags: { battleOnly: 1 }, note: "Undead until the End of Battle" });
        return "an Undead until the End of Battle";
      }
    ]
  ],
  body: [
    [
      "Combat Spells do Physical Damage (1 Turn)",
      () => true,
      t => {
        triaFx(t, "Solid", {
          turns: 1,
          flags: { triaSolid: 1 },
          note: "Combat Spells by or against them do Physical Damage"
        });
        return "Combat Spells by or against them do Physical Damage for 1 Turn";
      }
    ],
    ["Apparition: tangible", t => appGhost(t), t => appMakePhys(t, recOf(t, "Apparition"), "Tria Prima")],
    [
      "Magical circle",
      t =>
        ["Grounded", "Floating"].includes(elevOf(t)) &&
        STAGE_ORDER.indexOf(computeFor(t).stage) >= STAGE_ORDER.indexOf("Sinful") &&
        !fxFlag(t, "triaCircle"),
      t => {
        triaFx(t, "Circle", {
          flags: { battleOnly: 1, triaCircle: 1, noMove: 1, noTarget: 1 },
          note: "Can't Change Position or Target anyone; Any Action made at them frees them"
        });
        return "trapped in a magical circle";
      }
    ],
    ["Cure Status Effects, Toxins and Roll Penalties", () => true, t => triaCure(t) + " cured"]
  ]
};
const TRIA_NAMES = [
  ["soul", "🜍 Soul"],
  ["spirit", "☿ Spirit"],
  ["body", "🜔 Body"]
];
const triaTarget = (st, o) => (o.to && matedNear(st).find(t => TAB_ID(t) === o.to)) || st;
const triaList = (st, o) => {
  const t = triaTarget(st, o);
  return TRIA[o.prime || "soul"].map((x, i) => [i, x]).filter(([, x]) => x[1](t, st));
};
REG("Tria Prima", {
  order: 5,
  rules: { noRepair: 1 },
  itemUI(st, o, i) {
    const left = triaLeft(o),
      full = left === TRIA_USES[o.prW || "Light"],
      w = 'style="width:auto"',
      L = triaList(st, o);
    return (
      (full
        ? sel(`items.${i}.prime`, TRIA_NAMES, o.prime || "soul", w) +
          " " +
          sel(
            `items.${i}.prW`,
            Object.keys(TRIA_USES).map(k => [k, k + " (" + TRIA_USES[k] + " uses)"]),
            o.prW || "Light",
            w
          )
        : `<span class="chip">${TRIA_NAMES.find(x => x[0] === (o.prime || "soul"))[1]}</span>`) +
      ` <span class="chip ${left ? "" : "neg"}">${left ? left + (left > 1 ? " uses left" : " use left") : "only fragments: reborn by a Rest"}</span> ` +
      (left
        ? `<label class="inline">On ${sel(
            `items.${i}.to`,
            matedNear(st).map(t => [t === st ? "" : TAB_ID(t), tabName(t)]),
            triaTarget(st, o) === st ? "" : o.to,
            w
          )}</label> ` +
          sel(
            `items.${i}.fx`,
            L.map(([k, x]) => [String(k), x[0]]),
            L.some(([k]) => String(k) === String(o.fx)) ? o.fx : String((L[0] || [""])[0]),
            w
          )
        : "")
    );
  },
  use: {
    cost: { AP: 1 },
    avail: o => triaLeft(o) > 0,
    run(st, o) {
      const L = triaList(st, o),
        [, x] = L.find(([k]) => String(k) === String(o.fx)) || L[0] || [],
        t = triaTarget(st, o);
      if (!x) return false;
      const r = x[2](t, st);
      if (primeTrue(st, o)) return tabName(t) + ": " + r; // True … Maniplation: used infinitely
      o.prU = x[3] ? 0 : triaLeft(o) - 1;
      o.wSet = triaW(o.prU);
      if (!o.prU) {
        o.od = 0;
        o.broken = 1;
      }
      return tabName(t) + ": " + r + (o.prU ? "" : " · only tiny fragments are left");
    }
  },
  always: {
    // "it has to be reborn by the Character during a Successful Short Rest or Long Rest"
    rest(st) {
      const L = (st.items || []).filter(
        o => BYKEY[o.key] && BYKEY[o.key].n === "Tria Prima" && (o.prU != null || o.broken)
      );
      L.forEach(o => {
        delete o.prU;
        delete o.broken;
        delete o.od;
      });
      delete st.cur.sulf;
      return L.length ? "Tria Prima reborn" : undefined;
    },
    animaPay: st => (fxFlag(st, "triaAnima") ? true : undefined),
    send(st, P, t) {
      if (P.type === "SPELL" && (fxFlag(st, "triaSolid") || (t && fxFlag(t, "triaSolid")))) {
        P.solid = 1;
        P.label += " (firm: Physical Damage)";
      }
    },
    targeted(st) {
      const e = fxFlag(st, "triaCircle");
      if (!e) return;
      removeEffect(st, e.id);
      bcLog(st, "Tria Prima", "An Action from outside the circle frees them");
    },
    // a Spell's effect from someone else is an Action made at them too
    effectIn(st) {
      const e = ST !== st && fxFlag(st, "triaCircle");
      if (e) removeEffect(st, e.id);
    },
    defeatGuard: st => triaDeath(st) || undefined,
    sync(st) {
      (st.items || []).forEach(o => {
        if (BYKEY[o.key] && BYKEY[o.key].n === "Tria Prima") o.wSet = triaW(triaLeft(o));
      });
      triaDeath(st);
    },
    battleEnd(st) {
      delete st.cur.sulf;
      delete st.cur.triaSoul;
    }
  }
});
// ---- Curse Tablet (Doc of 2026-12-24): 1 AP writes a Victim's name and a Curse on it (o.wrote {t, key, loc}), 1 AP erases it. The Curse has
// a Strength of 100, can't be Rolled against and stays while the Tablet does: the row (tablet: the Item's id) is put back when
// anything else removes it. A Curse they had already is raised to 100 meanwhile, and a Blessing Counterpart is replaced (tabWas: what it was)
const tabletRow = (t, id) => (t.bc || []).find(r => r.tablet === id);
const tabletGood = o => !!o.wrote && !o.broken && (o.od ?? 1) > 0;
const tabletAll = () =>
  TABS.flatMap(t => t.items || []).concat(
    Object.values(ENC.piles || {})
      .flat()
      .map(x => x && x.o)
      .filter(Boolean)
  );
function tabletPut(t, o) {
  const w = o.wrote,
    e = BYKEY[w.key],
    had = t.bc.find(r => r.key === w.key && !r.tablet);
  if (had) {
    had.tabWas = { str: had.str, temp: had.temp };
    had.str = had.temp = 100;
    had.tablet = o.id;
    return;
  }
  const cp = t.bc.find(r => BYKEY[r.key] && BYKEY[r.key].b === "Blessing" && BYKEY[r.key].n === e.counter);
  if (cp) t.bc = t.bc.filter(r => r !== cp);
  t.bc.push(
    Object.assign(
      { id: uid(), key: w.key, str: 100, temp: 100, loc: w.loc, tier: 0, c: {}, k: {}, v: e.v ? e.v[1] : 0, by: w.by },
      { tablet: o.id },
      cp ? { tabWas: { bless: cp } } : {}
    )
  );
}
function tabletLift(t, r) {
  const w = r.tabWas || {};
  if (w.str != null) {
    r.str = w.str;
    r.temp = w.temp;
    delete r.tablet;
    delete r.tabWas;
    return;
  }
  t.bc = t.bc.filter(x => x !== r);
  if (w.bless) t.bc.push(w.bless);
}
REG("Curse Tablet", {
  order: 5,
  itemUI(st, o, i) {
    if (o.wrote) {
      const t = tabOf(o.wrote.t);
      return `<span class="chip">${esc((t ? tabName(t) : "?") + ": " + BYKEY[o.wrote.key].n)}</span> <span class="tiny muted">Use erases the name</span>`;
    }
    const L = TABS.filter(t => t !== st).concat(st);
    return (
      sealPickSel(
        i,
        "to",
        "Victim",
        L.map(t => [TAB_ID(t), tabName(t)]),
        o.to
      ) +
      sealPickSel(
        i,
        "crs",
        "Curse",
        E.filter(e => e.b === "Curse").map(e => [e.key, e.n]),
        o.crs
      ) +
      sealPickSel(
        i,
        "loc",
        "on the",
        BC_LOCS.map(x => [x[0], x[0]]),
        o.loc
      )
    );
  },
  use: {
    cost: { AP: 1 },
    run(st, o) {
      if (o.wrote) {
        const t = tabOf(o.wrote.t),
          n = BYKEY[o.wrote.key].n,
          r = t && tabletRow(t, o.id);
        if (r) tabletLift(t, r);
        delete o.wrote;
        return (t ? tabName(t) + "'s name" : "The name") + " erased: " + n + " Removed";
      }
      const t = tabOf(o.to) || TABS.find(x => x !== st) || st,
        e = BYKEY[o.crs] || E.find(x => x.b === "Curse");
      if (tabletAll().some(x => x !== o && tabletGood(x) && x.wrote.t === TAB_ID(t) && x.wrote.key === e.key)) {
        note("Another Curse Tablet already gives them this Curse.");
        return false;
      }
      o.wrote = { t: TAB_ID(t), key: e.key, loc: o.loc || BC_LOCS[0][0], by: TAB_ID(st) };
      tabletPut(t, o);
      return tabName(t) + ": Cursed with " + e.n + " (Strength 100, " + o.wrote.loc + ")" + corrCursed(t, st);
    }
  },
  always: {
    resistCurse: (st, r) =>
      r && r.tablet ? { ok: false, total: 0, txt: "can't be Rolled against (Curse Tablet)" } : null,
    sync(st) {
      const L = tabletAll().filter(o => tabletGood(o) && o.wrote.t === TAB_ID(st));
      (st.bc || [])
        .filter(r => r.tablet && !L.some(o => o.id === r.tablet))
        .forEach(r => {
          tabletLift(st, r);
          bcLog(st, "Curse Tablet", BYKEY[r.key].n + " Removed: the Tablet is Destroyed or gone");
        });
      L.forEach(o => {
        const r = tabletRow(st, o.id);
        if (!r) tabletPut(st, o);
        else r.str = r.temp = 100;
      });
    }
  }
});
// ---- S.C.R.E.W (Doc of 2026-12-24): Toggled On or Off for 1 AP (o.on). On: Subsurface for 1 AP (elevWays), any Position for 0 AP while
// Submerged, and an Attack with it Disables the Damage Negation it meets (P.drill: dsMeet in mods-items.js) until Fully Healed or
// Repaired; it can't be Unequipped or stored while it runs
const drillOn = o => !!o && !!o.drill;
REG("S.C.R.E.W (Special Cordless Rotary Excavation Wecker)", {
  order: 5,
  orders: { moveCost: 90 },
  item: { weapon: 1 },
  itemUI: (st, o) => `<span class="chip">${o.drill ? "On" : "Off"}</span>`,
  use: {
    cost: { AP: 1 },
    run(st, o) {
      o.drill = o.drill ? 0 : 1;
      return "Toggled " + (o.drill ? "On" : "Off");
    }
  },
  moveCost: (st, o, c) => (itemActive(o) && o.drill && submerged(st) ? 0 : c),
  send(st, o, P) {
    if (P.type === "ATT" && !P.textSpell && itemActive(o) && o.drill && st.roll.weapon === o.id) P.drill = 1;
  },
  destroyed(st, o) {
    delete o.drill;
  }
});
// ---- F.L.A.S.H (Doc of 2026-12-24): 1 AP to Fire (its special Lewd Roll: a set Roll Strength) or to change the Beam Intensity (its Use)
const FLASH = [
  ["Very Low", 100, 10],
  ["Low", 80, 25],
  ["Medium", 60, 50],
  ["High", 40, 75],
  ["Very High", 20, 100]
];
const FLASH_N = "F.L.A.S.H (Focused Lust Activator and Sensitivity Heightener)";
const flashOf = st => (st.items || []).find(o => itemActive(o) && BYKEY[o.key].n === FLASH_N);
const flashBeam = o => FLASH[Math.max(0, Math.min(4, (o && o.beam) | 0))];
REG("F.L.A.S.H (Focused Lust Activator and Sensitivity Heightener)", {
  order: 5,
  itemUI: (st, o, i) =>
    `<span class="chip">${flashBeam(o)[0]}: Lewd ${flashBeam(o)[1]}, Sensitivity ${flashBeam(o)[2]}</span>` +
    sealPickSel(
      i,
      "beamTo",
      "Change to",
      FLASH.map((x, k) => [String(k), x[0]]),
      o.beamTo ?? String(o.beam | 0)
    ),
  use: {
    cost: { AP: 1 },
    run(st, o) {
      const k = (o.beamTo ?? 0) | 0;
      if (k === (o.beam | 0)) {
        note("The Beam Intensity is already " + flashBeam(o)[0] + ".");
        return false;
      }
      o.beam = k;
      return "Beam Intensity: " + flashBeam(o)[0];
    }
  },
  special: {
    roll: "LEW",
    anyRange: 1,
    noMods: 1,
    replace: 1,
    label: "F.L.A.S.H",
    info: () => ({ flash: flashBeam(flashOf(ST))[2] }),
    land: p => {
      const z = p.zone || "P";
      if (z !== "NE" && zoneCovered(ST, z)) return "the Body Part isn't Exposed: no effect";
      ST.cur.sensFixed = p.flash;
      const t = sensAs(ST, z, 0, "F.L.A.S.H from " + p.from);
      delete ST.cur.sensFixed;
      return t;
    }
  },
  raw(st, o, r, dice, type) {
    if (st.roll.type === "SR:" + FLASH_N && itemActive(o))
      return [flashBeam(o)[1], "F.L.A.S.H (" + flashBeam(o)[0] + ")"];
  }
});
