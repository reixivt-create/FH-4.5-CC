// ======================= TAKING ITEMS (Base Mechanics; ITEM-MODS-PROPOSAL.md phase 2, user ruling 2026-10-30) =======================
// A character takes an item from another: "Items can be freely taken from Defeated Characters for 1 AP per Item" (a Take button for
// each item of a Defeated character at their Position, in the Positions card), and "If a Wearable Item has 0 ID, it can be taken from
// them by Opponents with a Grapple Roll" (a Grapple aimed at the item, clothaccess.js itemAccept). Sanctified: Indelible: it can't be
// taken from the character it's equipped to unless they allow it (a tick on the item). The item keeps its original owner (o.owner,
// reg/mods-items.js); an Artifact of Power counts as away from them.
const indelible = o => blessedHas(o, "Indelible"); // a Sanctified pick (reg/mods-blessed.js)
// why o can't be taken from st now ("" = it can)
function takeBlock(st, o) {
  if (itemIs(o, "fixed")) return itemName(o) + " can't be Dropped, Taken or Given"; // item.fixed: Fake Nails
  if (splLinked(st, o)) return itemName(o) + " is Connected to the Pressure Tank: it can't be taken"; // S.P.L.U.R.T
  if (o.eq && isBadge(o)) return "A Challenge Badge can't be interacted with once Equipped";
  if (o.pod) return "Piece of Divine is Impossible to Take";
  if (o.paIn) return itemName(o) + " is integrated into Power Armor: it can't be taken";
  if (typeof tapeGuards === "function" && tapeGuards(st, o))
    return itemName(o) + " is held by Adhesive Surgical Tape: it can't be Removed";
  if (o.rpOf) return itemName(o) + " is a part of the R.A.P.E they hold";
  if (o.bpIn) return itemName(o) + " is Integrated into the " + o.bpIn + ": it can't be taken";
  if (o.eq && indelible(o) && !o.allowTake)
    return itemName(o) + " is Indelible: it can't be taken without " + tabName(st) + "'s permission";
  return "";
}
function takeItem(from, to, o, why) {
  const i = (from.items || []).indexOf(o);
  if (i < 0) return "";
  const along = splWith(from, o); // S.P.L.U.R.T: the Tank takes the Suction Cups and the Milk Rifle along
  if (o.eq) {
    o.eq = false;
    itemEvent(from, o, "unequip");
  }
  delete o.slot;
  delete o.dropped;
  delete o.allowTake;
  artifactLeaves(from, o);
  from.items.splice(i, 1);
  if (!o.owner) o.owner = TAB_ID(from);
  if (isAlly(from, to))
    o.gift = TAB_ID(from); // Vual
  else delete o.gift;
  to.items.push(o);
  along.forEach(x => takeItem(from, to, x, why));
  const n = itemName(o);
  from.log.unshift({
    title: "Taken: " + n,
    body: tabName(to) + " took it (" + why + ")",
    turn: from.cur.turn,
    t: Date.now()
  });
  return tabName(to) + " took " + n + " from " + tabName(from) + " (" + why + ")";
}
// Item actions at the active character's Position (General Item Mechanics, 1 AP each in Battle): Take from a Defeated character or an
// Opponent whose Evasion is Disabled (Hidden Items cost Double AP), Place an Item on an Opponent whose Evasion is Disabled (Equipped if
// it is Wearable), Give an Item to an Ally (into their Inventory)
const evaOff = t => computeFor(t).dice.disabled.has("EVA");
const nearHere = () => {
  const g = groupOf(ST);
  return g ? g.members.map(tabOf).filter(t => t && t !== ST) : [];
};
function takeFromDefeated() {
  return nearHere().filter(
    t => (defeatedNow(t) || (!isAlly(t, ST) && evaOff(t))) && ((t.items || []).length || clothTakeList(t).length)
  );
}
// ---- Taking Clothing (Take: "Characters who have either had their Evasion Disabled or been Defeated can be relieved of Any Item
// they have on their person"), with each group's limit in battle (the build reads it into the piece's rules: take): "Cannot be Taken
// during Battle even when Evasion is Disabled unless the Shoulders and All Arm CD have been reduced to Zero" (zero), "… unless CD has
// been reduced by Half (Rounded Down)" (half), and Underpants / Bras: "Reducing Hips CD to Zero will allow it to be Taken during Battle
// even if their Evasion hasn't been Disabled" (free). Parts it doesn't have count as Zero. A Belt Equipped to it: "Equip it to
// Clothing to prevent it from being Taken". Fashion Coordinator (Practical): "All Body Part CD has to be Zero for it to be Taken in
// Battle". The limits hold for a Defeated wearer too while the battle lasts. The piece goes to the taker's clothing, not worn
// clothTakeWhy, clothZero: reg/item-apparel.js
// the clothing of t the active character may try to Take: all of it when t is Defeated or has Evasion Disabled (an Opponent), or the
// pieces whose free condition is met (an Opponent whose Evasion works)
function clothTakeList(t) {
  if (t === ST || t.simpleCloth || !(t.clothes || []).length) return [];
  if (defeatedNow(t) || (!isAlly(t, ST) && evaOff(t))) return t.clothes;
  if (isAlly(t, ST) || !(t.cur.inBattle || ST.cur.inBattle)) return [];
  return t.clothes.filter(c => {
    const r = (clothR(c) || {}).take;
    return r && r.free && clothZero(c, r.zero);
  });
}
function takeClothAct(tid, id) {
  const t = tabOf(tid),
    c = t && clothTakeList(t).find(x => x.id === id);
  if (!t || !c) return;
  if (ST.cur.inBattle && neutralOff(ST)) return note(neutralOff(ST) + ".");
  const b = clothTakeWhy(t, c);
  if (b) return note(c.name + " can't be Taken: " + b + ".");
  const k = ST.cur.inBattle ? 1 : 0;
  if (k && ST.cur.ap < k) return note("Taking clothing costs " + k + " AP.");
  if (k) ST.cur.ap = Math.max(0, ST.cur.ap - neutralAP(ST, k)[0]);
  t.clothes.splice(t.clothes.indexOf(c), 1);
  delete c.cuffed;
  c.eq = false;
  ST.clothes.push(c);
  t.log.unshift({ title: "Taken: " + c.name, body: tabName(ST) + " took it", turn: t.cur.turn, t: Date.now() });
  log("Took " + c.name, "from " + tabName(t) + (k ? " · " + k + " AP" : ""));
  return c;
}
const clothTakeRows = t =>
  clothTakeList(t)
    .map(c => {
      const b = clothTakeWhy(t, c);
      return `<div class="flex small prow"><span>${esc(tabName(t))}: ${esc(c.name)}</span>${b ? `<span class="tiny muted">${esc(b)}</span>` : `<button class="sm" data-a="takeCloth" data-t="${esc(TAB_ID(t))}" data-id="${esc(c.id)}" title="Take it (${ST.cur.inBattle ? 1 : 0} AP)">Take</button>`}</div>`;
    })
    .join("");
const placeTargets = () => nearHere().filter(t => !isAlly(t, ST) && !defeatedNow(t) && evaOff(t));
const giveTargets = () => nearHere().filter(t => isAlly(t, ST));
const takeCost = o => (ST.cur.inBattle ? 1 : 0) * (o && o.hidden ? 2 : 1);
function takeCardHTML() {
  const L = takeFromDefeated(),
    P = placeTargets(),
    G = giveTargets();
  const mine = (ST.items || []).filter(o => BYKEY[o.key] && !isInteg(o));
  const c = ST.cur.inBattle ? 1 : 0;
  let h = "";
  if (L.length)
    h += `<div class="tiny muted">Defeated or Evasion Disabled: their items can be taken (${c} AP each, Hidden Items double)</div>${L.map(
      t =>
        t.items
          .map(o => {
            const b = takeBlock(t, o);
            return `<div class="flex small prow"><span>${esc(tabName(t))}: ${esc(itemName(o))}</span>${b ? `<span class="tiny muted">${esc(b)}</span>` : `<button class="sm" data-a="takeItem" data-t="${esc(TAB_ID(t))}" data-id="${esc(o.id)}" title="Take it (${takeCost(o)} AP)">Take</button>`}</div>`;
          })
          .join("") + clothTakeRows(t)
    ).join("")}`;
  {
    // Underpants / Bras: an Opponent whose Evasion works, once the named CD is Zero
    const F = nearHere().filter(t => !L.includes(t) && clothTakeList(t).length);
    if (F.length)
      h += `<div class="tiny muted">Clothing that can be Taken even with their Evasion working (${c} AP each)</div>${F.map(clothTakeRows).join("")}`;
  }
  const row = (L2, act, lab, why, two) =>
    L2.length && mine.length
      ? `<div class="tiny muted">${why}</div>${L2.map(
          t =>
            `<div class="flex small prow"><span>${esc(tabName(t))}</span>${sel(
              "",
              mine.map(o => [o.id, itemName(o)]),
              "",
              'class="abil-in" data-in="' + act + '" style="width:auto"'
            )}<button class="sm" data-a="${act}" data-t="${esc(TAB_ID(t))}" title="${lab} (${c} AP)">${lab}</button>${two ? `<button class="sm" data-a="${act}" data-eq="1" data-t="${esc(TAB_ID(t))}" title="${lab} it Equipped onto them (${c} AP)">${lab} Equipped</button>` : ""}</div>`
        ).join("")}`
      : "";
  h += row(
    P,
    "placeItem",
    "Place",
    "Evasion Disabled: an Item can be Placed on them with a Grapple Roll (Equipped if it is Wearable)"
  );
  h += row(G, "giveItem", "Give", "Allies here: Give an Item into their Inventory, or Equipped onto them", 1);
  {
    const worn = t => (t.items || []).filter(o => o.eq && BYKEY[o.key] && !isInteg(o)),
      M = worn(ST),
      W = M.length ? G.filter(t => worn(t).length) : [];
    const pick = (L3, k) =>
      sel(
        "",
        L3.map(o => [o.id, itemName(o)]),
        "",
        'class="abil-in" data-in="' + k + '" style="width:auto"'
      );
    if (W.length)
      h += `<div class="tiny muted">Allies here: Swap One Equipped Item each (${c} AP from both)</div>${W.map(
        t =>
          `<div class="flex small prow"><span>${esc(tabName(t))}</span>${pick(M, "swapMine")} for ${pick(worn(t), "swapTheirs")}<button class="sm" data-a="swapItem" data-t="${esc(TAB_ID(t))}" title="Swap (${c} AP each)">Swap</button></div>`
      ).join("")}`;
  }
  return h ? `<div class="ppile">${h}</div>` : "";
}
// the Take button: 1 AP in battle (a Neutral Action); Double for a Hidden Item
function takeAct(tid, id) {
  const t = tabOf(tid),
    o = t && (t.items || []).find(x => x.id === id);
  if (!t || !o || !(defeatedNow(t) || (!isAlly(t, ST) && evaOff(t)))) return;
  if (ST.cur.inBattle && neutralOff(ST)) return note(neutralOff(ST) + ".");
  const b = takeBlock(t, o);
  if (b) return note(b);
  const c = takeCost(o);
  if (c && ST.cur.ap < c) return note("Taking " + (o.hidden ? "a Hidden item" : "an item") + " costs " + c + " AP.");
  if (c) ST.cur.ap = Math.max(0, ST.cur.ap - neutralAP(ST, c)[0]);
  delete o.hidden;
  log(
    "Took " + itemName(o),
    takeItem(t, ST, o, (defeatedNow(t) ? "Defeated" : "Evasion Disabled") + (c ? ", " + c + " AP" : ""))
  );
}
// Place (an Opponent with Evasion Disabled: Equipped if Wearable) or Give (an Ally: into their Inventory): 1 AP in battle
// why t can't put o on now ("" = they can): what keeps an Item from being Equipped (equipDeny, the item's own equipBlock)
function handEquipWhy(t, o) {
  const was = ST,
    R = BYKEY[o.key] && REGS[BYKEY[o.key].n];
  ST = t;
  compute_();
  try {
    return (
      (R && typeof R.equipBlock === "function" ? R.equipBlock(t, o) : "") ||
      (REG_N ? regFirst("equipDeny", t, o) : "") ||
      ""
    );
  } finally {
    ST = was;
    compute_();
  }
}
// put o on t: the arms are found as for any Held Item; with none free it stays in their Inventory
function handPutOn(t, o) {
  const was = ST;
  ST = t;
  compute_();
  try {
    o.eq = true;
    const h = heldAssign(t, o);
    if (h) {
      o.eq = false;
      return " (into the Inventory: " + h + ")";
    }
    itemEvent(t, o, "equip");
    return " (Equipped)";
  } finally {
    ST = was;
    compute_();
  }
}
// Swap: "Two Allies switch One Equipped Item to each other. Requires Both Characters to spend AP and for them to be able to Unequip the Items"
function swapAct(tid, id, id2) {
  const t = tabOf(tid),
    a = (ST.items || []).find(x => x.id === id && x.eq),
    b = t && (t.items || []).find(x => x.id === id2 && x.eq);
  if (!a || !b || !isAlly(t, ST) || !nearHere().includes(t)) return;
  const off = (x, o) => takeBlock(x, o) || goopStuckWhy(x, o) || insEquipBlock(x, o, false);
  const w = off(ST, a) || off(t, b);
  if (w) return note(w);
  const n = handEquipWhy(t, a) || handEquipWhy(ST, b);
  if (n) return note(n);
  const c = ST.cur.inBattle ? 1 : 0;
  for (const x of [ST, t]) {
    if (c && neutralOff(x)) return note(tabName(x) + ": " + neutralOff(x) + ".");
    if (c && x.cur.ap < c) return note("Swapping an item costs " + tabName(x) + " " + c + " AP too.");
  }
  if (c) [ST, t].forEach(x => (x.cur.ap = Math.max(0, x.cur.ap - neutralAP(x, c)[0])));
  takeItem(ST, t, a, "Swapped");
  takeItem(t, ST, b, "Swapped");
  const g = handPutOn(t, a),
    r = handPutOn(ST, b);
  log(
    "Swapped " + itemName(a) + " for " + itemName(b),
    "with " + tabName(t) + g + " · yours" + r + (c ? " · " + c + " AP each" : "")
  );
}
function handAct(kind, tid, id, on) {
  const t = tabOf(tid),
    o = (ST.items || []).find(x => x.id === id);
  if (!t || !o) return;
  if (kind === "place" ? isAlly(t, ST) || !evaOff(t) : !isAlly(t, ST)) return;
  const b = takeBlock(ST, o) || (on ? handEquipWhy(t, o) : "");
  if (b) return note(b);
  if (kind === "place") return placeRoll(t, o);
  if (ST.cur.inBattle && neutralOff(ST)) return note(neutralOff(ST) + ".");
  const c = ST.cur.inBattle ? 1 : 0;
  if (c && ST.cur.ap < c) return note("Giving an item costs " + c + " AP.");
  if (c) ST.cur.ap = Math.max(0, ST.cur.ap - neutralAP(ST, c)[0]);
  takeItem(ST, t, o, "Given");
  const put = on ? handPutOn(t, o) : "";
  log("Gave " + itemName(o), tabName(t) + put + (c ? " · " + c + " AP" : "") + tribute(t, ST)); // Tribute: "Gift an Item"
}
// Place: "either Equipped if the Item is Wearable or put into the Inventory of an Opponent with a Grapple Roll. The Opponent must have
// their Evasion Disabled before this can be done": a Grapple Roll at them carrying the Item (roll.placeId → p.place); landing places it
function placeRoll(t, o) {
  const R = ST.roll,
    was = { type: R.type, vs: R.vs, vsPart: R.vsPart, part: R.part, peUse: R.peUse, vsMode: R.vsMode };
  Object.assign(R, { type: "GRA", vs: TAB_ID(t), vsPart: "Main Body", part: "", peUse: "", vsMode: "", placeId: o.id });
  C = compute(ST);
  try {
    doCombatRoll();
  } finally {
    delete R.placeId;
    Object.assign(R, was);
  }
}
// the Grapple landed (ST = who it is placed on)
function placeLand(p) {
  const A = tabOf(p.fromId),
    o = A && (A.items || []).find(x => x.id === p.place.id);
  if (!o) return p.place.name + " is no longer with " + p.from;
  takeItem(A, ST, o, "Placed");
  const ip = BYKEY[o.key] && itemProps(BYKEY[o.key], o);
  if (ip && ip.wear) {
    o.eq = true;
    itemEvent(ST, o, "equip");
  }
  return itemName(o) + " placed on " + tabName(ST) + (o.eq ? " (Equipped: Wearable)" : " (into the Inventory)");
}
// a Grapple aimed at a 0 ID Wearable item takes it (clothaccess.js itemAccept; ST is the item's holder, A the Grappler)
function takeByGrapple(st, A, o) {
  if (!A || A === st || isAlly(A, st)) return "";
  const e = BYKEY[o.key],
    ip = e && itemProps(e, o);
  if (!ip || !ip.wear || ip.od == null || !ip.od || (o.od ?? ip.od) > 0) return "";
  const b = takeBlock(st, o);
  if (b) return b;
  return takeItem(st, A, o, "a Grapple on a Wearable item at 0 ID");
}
