// ======================= CLOTHING GRID (Combat Dashboard) =======================
function renderClothing() {
  const cov = C.cov.parts,
    simple = !!ST.simpleCloth;
  const toggle = `<label class="inline" title="GM option: track only Covered / Destroyed / Removed per body part and layer"><input type="checkbox" data-bind="simpleCloth" ${simple ? "checked" : ""}>Simplified Clothing rules</label>`;
  let body = "";
  if (!simple) {
    const opts = clothTargetParts(ST).map(p => [p, clothPartLabel(ST, p)]);
    body =
      clothCompactList() +
      `
     <div class="row" style="margin-top:10px"><div style="flex:3"><label>Hit the clothing on</label>${opts.length ? sel("", opts, ST.ui.dashHit || opts[0][0], 'id="dashHitSel"') : '<input disabled value="No worn clothing">'}</div><div><label>Damage</label><input type="number" class="n" id="dashHitAmt" placeholder="dmg"></div><div class="shrink"><label>&nbsp;</label><button class="alt" data-a="dashHit" ${opts.length ? "" : "disabled"}>Apply hit</button></div><div class="shrink"><label>&nbsp;</label>${chk("ui.hitWhole", ST.ui.hitWhole, "Total CD (whole piece)")}</div><div class="shrink"><label>&nbsp;</label><label class="inline" title="Send the hit straight to CD instead of SP (e.g. Style Is Substance penalty or a GM ruling)"><input type="checkbox" data-bind="ui.hitDirect" ${ST.ui.hitDirect ? "checked" : ""}>Bypass SP</label></div><div class="shrink"><label>&nbsp;</label><button data-a="repairAllCloth">Repair all</button></div></div>
     ${ST.ui.lastHit ? `<div class="note" style="margin-top:6px">Last hit: ${esc(ST.ui.lastHit)}</div>` : ""}<div class="small muted" style="margin-top:6px">Covered: ${CLOTH_PARTS.filter(p => cov[p].covered).join(", ") || "nothing (Nude)"} · Only clothing not covered by other clothing can be hit (destroy or displace the outer layer first). While SP is above 0, hits drain SP and leave CD untouched, even when the damage exceeds SP (Base Mechanics). Classy pieces and “Bypass SP” hit CD directly. Sensitivity Rolls never damage clothing.</div>`;
  } else {
    const T = ST.simple || {};
    let rows = "";
    for (const secName in CLOTH_SECTIONS) {
      rows += `<tr><th colspan="5">${secName}</th></tr>`;
      for (const p of CLOTH_SECTIONS[secName]) {
        const top = simpleTop(ST, p);
        rows += `<tr><td>${p}</td>${LAYERS.map(
          L =>
            `<td>${sel(
              `simple.${L}.${p}`,
              [
                ["", "—"],
                ["Covered", "Covered"],
                ["Destroyed", "Destroyed"],
                ["Removed", "Removed"]
              ],
              (T[L] || {})[p] || "",
              'style="width:auto"'
            )}</td>`
        ).join(
          ""
        )}<td class="small">${top ? `<b>${top}</b> (${LAYER_SEN[top]} SEN)` : '<span class="muted">Exposed</span>'}</td></tr>`;
      }
    }
    const parts = CLOTH_PARTS.filter(p => simpleTop(ST, p));
    body = `<div class="tw"><table><tr><th>Part</th>${LAYERS.map(L => `<th>${L}</th>`).join("")}<th>Outermost</th></tr>${rows}</table></div>
     <div class="row" style="margin-top:10px"><div style="flex:2"><label>Hit a covered part</label>${parts.length ? sel("", parts, ST.ui.dashHitS || parts[0], 'id="dashHitPart"') : '<input disabled value="Nothing is covered">'}</div><div><label>Damage</label><input type="number" class="n" id="dashHitAmt" placeholder="dmg"></div><div class="shrink"><label>&nbsp;</label><button class="alt" data-a="dashHitSimple" ${parts.length ? "" : "disabled"}>Apply hit</button></div><div class="shrink"><label>&nbsp;</label><label class="inline" title="Send the hit straight to CD instead of SP (e.g. Style Is Substance penalty or a GM ruling)"><input type="checkbox" data-bind="ui.hitDirect" ${ST.ui.hitDirect ? "checked" : ""}>Bypass SP</label></div></div>${ST.ui.lastHit ? `<div class="note" style="margin-top:6px">Last hit: ${esc(ST.ui.lastHit)}</div>` : ""}
     <div class="flex" style="margin-top:8px"><button class="sm" data-a="simpleFill">Fill from worn clothing</button><button class="sm" data-a="simpleRestore">Destroyed → Covered</button><button class="sm danger" data-a="simpleClear">Clear table</button></div>
     <div class="note">Simplified Clothing: while SP is above 0, a hit only reduces SP. At 0 SP, any Attack on a covered part Destroys its outermost layer. These rules don't use CD: no Lewd/Violate clothing penalty, no bonuses from individual clothing, no clothing modifications, and no Clothing Powered, Transmutation or Item Mastery interactions.</div>`;
  }
  return `<div class="card" style="margin-top:12px" data-j="cloth"><h4>Clothing${simple ? " (Simplified)" : ""} <span class="r small">${toggle}${simple ? "" : ` · Total CD <b>${C.cd.cur} / ${C.cd.max}</b> · Lewd/Violate penalty <b>${C.cd.pen ? "−" + C.cd.pen : "0"}</b>`} · SP <b>${ST.cur.sp}</b> <button class="sm" data-a="gotoCloth">Edit clothing ▸</button></span></h4>${body}</div>`;
}

// compact clothing cards for the Combat Dashboard (full editor with modifications stays in Items & Clothing)
const LAYER_ORDER = { Armor: 0, Overwear: 1, Outerwear: 2, Underwear: 3 };
function clothCompactList() {
  if (!ST.clothes.length)
    return '<div class="muted small">No clothing: the character is Nude. Add clothing under Items &amp; Clothing.</div>';
  const clash = [];
  ST.clothes.forEach((c, j) => {
    const k = clothConflict(c, ST.clothes.slice(j + 1));
    const no = c.eq !== false && clothDeny(ST, c);
    if (no) clash.push(c.name + ": " + no);
    if (k) clash.push(c.name + " and " + k.other.name + " both occupy " + clothSlotName(c, k.parts));
  });
  const order = ST.clothes
    .map((c, i) => [c, i])
    .sort((a, b) => (a[0].eq === false) - (b[0].eq === false) || LAYER_ORDER[a[0].layer] - LAYER_ORDER[b[0].layer]);
  return (
    clash.map(t => `<div class="warnline small">⚠ ${esc(t)}</div>`).join("") +
    `<div class="ccloth">${order
      .map(([c, i]) => {
        let mx = 0,
          cu = 0;
        for (const p in c.parts) {
          mx += effMax(c, p);
          cu += effCd(c, p);
        }
        const sty = styleOf(c);
        const reach = accessibleParts(ST, c);
        const anyDisp = Object.values(c.parts).some(x => x.disp) || c.displaced;
        const card = `<div class="ccard ${c.eq === false ? "off" : ""}"><div class="chead"><b>${esc(c.name)}</b><span class="chip">${esc(c.layer)}</span>${sty ? `<span class="chip">${esc(sty)}</span>` : ""}${(
          c.mods || []
        )
          .filter(m => !modRec(m.n).style)
          .map(m => `<span class="chip cond">${esc(m.n)}</span>`)
          .join(
            ""
          )}<span class="cdtot">${cu}/${mx}</span>${chk(`clothes.${i}.eq`, c.eq !== false, "worn")}${c.layer !== "Armor" ? `<label class="inline" title="Dress Malfunction: pulled aside; keeps its CD but stops covering"><input type="checkbox" data-a="dispAll" data-ev="change" data-i="${i}" ${Object.values(c.parts).length && Object.values(c.parts).every(x => x.disp) ? "checked" : ""}>displaced</label>` : ""}${anyDisp ? `<button class="sm" data-a="fixDisplaced" data-i="${i}">Fix (1 AP)</button>` : ""}</div>${bar(cu, mx, "cd")}
     <div class="cparts">${Object.keys(c.parts)
       .map(p => {
         const s = partStatus(ST, c, p);
         return `<span class="cpart ${s === "outermost" ? "top" : s === "displaced" ? "disp" : s === "destroyed" ? "dead" : "under"}" title="${esc(p + ": " + s)}">${esc(p)} ${num(`clothes.${i}.parts.${p}.cd`, effCd(c, p), "", `min="0" max="${effMax(c, p)}"`)}/${effMax(c, p)}${c.layer !== "Armor" ? `<input type="checkbox" title="Displaced" data-bind="clothes.${i}.parts.${p}.disp" ${c.parts[p].disp ? "checked" : ""}>` : ""}</span>`;
       })
       .join("")}</div>
     ${c.eq !== false ? `<div class="flex small chit">${reach.length ? `Hit ${sel("", reach, reach[0], `id="dcdPart-${i}" style="width:auto"`)}<input type="number" class="n s" id="dcdAmt-${i}" placeholder="dmg"><button class="sm" data-a="clothDmg" data-p="d" data-i="${i}">Apply</button>` : '<span class="muted">covered: nothing reachable</span>'}<button class="sm" data-a="clothRepair" data-i="${i}">Repair</button>${classyBtn(c, i)}</div>` : ""}</div>`;
        return clLine(c, card, cu, mx);
      })
      .join("")}</div>
   <div class="tiny muted" style="margin-top:4px">Green parts are outermost (can be hit), grey are under other clothing, amber are displaced. Edit pieces, styles and modifications in Items &amp; Clothing.</div>`
  );
}

// a style with spRepair (Classy: "SP x 10 = CD Restored", outside battle): the SP → CD button
const classyBtn = (c, i) =>
  styleRec(styleOf(c)).spRepair && !inBattle() && !ST.simpleCloth
    ? `<button class="sm" data-a="classySP" data-i="${i}" title="Spend SP outside battle: each SP restores ${classyX(ST, c)} CD">SP → CD</button>`
    : "";
// ======================= S7 ITEMS & CLOTHING =======================
function itemCat(e) {
  return e.g === "Apparel" ? "Apparel" : e.g;
}
function entryGroupSelect(bind, filter, val, placeholder) {
  const groups = {};
  E.filter(filter).forEach(e => {
    const g =
      ({ Physical: "Physical", Magic: "Magic", BCTrait: "", Soul: "Soul" }[e.b] ?? e.b) +
      (e.b === "BCTrait" ? "" : " · ") +
      e.g +
      (e.s ? " · " + e.s : "");
    (groups[g] = groups[g] || []).push(e);
  });
  let h = `<select data-bind="${bind}"><option value="">${esc(placeholder || "— choose —")}</option>`;
  for (const g in groups)
    h += `<optgroup label="${esc(g)}">${groups[g].map(e => `<option value="${esc(e.key)}" ${e.key === val ? "selected" : ""}>${esc(e.n)}</option>`).join("")}</optgroup>`;
  return h + "</select>";
}
function listGroupSelect(bind, list, val, placeholder) {
  const groups = {};
  list.forEach(x => {
    (groups[x.g] = groups[x.g] || []).push(x);
  });
  let h = `<select data-bind="${bind}"><option value="">${esc(placeholder || "— choose —")}</option>`;
  for (const g in groups)
    h += `<optgroup label="${esc(g)}">${groups[g].map(x => `<option value="${esc(x.n)}" ${x.n === val ? "selected" : ""}>${esc(x.n)}</option>`).join("")}</optgroup>`;
  return h + "</select>";
}
function grantedEntryHTML(key, tier, bindTier) {
  const e = BYKEY[key];
  if (!e) return "";
  const o = { tier: tier | 0, tier2: 0, k: {}, c: {}, v: e.v ? e.v[1] : 0 };
  return `<div class="small" style="margin-top:4px">${
    e.t && e.t.length
      ? sel(
          bindTier,
          e.t.map((t, j) => [j, t[0]]),
          tier | 0
        ) + "<div style='height:4px'></div>"
      : ""
  }${entryModChips(e, o)}${e.meta ? `<div class="tiny muted">${esc(e.meta)}</div>` : ""}<div class="tiny">${esc(entrySummary(e))}</div><details class="more"><summary>Rule text ▾</summary><div class="entry-text">${esc(((e.d ? e.d + "\n\n" : "") + (e.x || "")).trim())}</div></details></div>`;
}
const ELEMENTS = ["Incendium", "Fulgur", "Glacialis", "Terra", "Ventus", "Nympha", "Sacratus", "Malignus"];
function modOptionsHTML(list, i, j, m, isCloth, o) {
  const b = `${list}.${i}.mods.${j}`;
  let h = "";
  const desc = t => `<div class="tiny muted" style="margin-top:2px">${esc(t)}</div>`;
  {
    const R = MODS[m.n];
    if (R && R.ui) h = R.ui({ b, m, o, isCloth, desc, list, i, j }) || "";
  }
  return h;
}
function modPanel(list, i, o, isCloth) {
  normMods(o);
  const it = itemKind(o, isCloth);
  const avail = ITEMMODS.filter(
    m =>
      modEligible(m.n, it) &&
      !o.adPart && // Armed & Dangerous: chosen on the Characteristic
      (!o.prosOf || PROS_MODS.includes(m.n)) &&
      !o.mods.some(x => x.n === m.n || modExcl(m.n, x.n)) &&
      !modCreationBlock(ST, o, m.n)
  );
  return `<div class="card" style="margin-top:8px;background:var(--panel)"><h4>Modifications <span class="r small muted">${o.adPart ? "paid by Sacrifice" : modCost(o) + " pts"}</span></h4>
   ${
     o.mods
       .map((m, j) => {
         const def = ITEMMODS.find(x => x.n === m.n);
         return `<div style="border-top:1px solid var(--line);padding:8px 0"><div class="flex"><b>${esc(m.n)}</b>${implChip({ n: m.n })}${o.adPart ? "" : `<span class="tiny muted">${def ? def.cost + " pts" : ""}</span><button class="sm danger" style="margin-left:auto" data-a="rmMod" data-list="${list}" data-i="${i}" data-j="${j}">Remove</button>`}</div>${modOptionsHTML(list, i, j, m, isCloth, o)}${def ? `<details class="more"><summary>Rules ▾</summary><div class="entry-text">${esc(def.t)}</div></details>` : ""}</div>`;
       })
       .join("") || `<div class="small muted">No modifications.</div>`
   }${o.formWas || o.mods.some(m => m && m.form) ? `<div class="small" style="margin-top:4px">${chk(`${list}.${i}.keepForm`, !!o.keepForm, "Keep the Changed Form after the Battle (the Owner's choice)")}</div>` : ""}
   ${o.adPart ? "" : `<div class="row" style="margin-top:6px"><div>${sel("", [["", "+ Add modification…"]].concat(avail.map(m => [m.n, m.n + " (" + m.cost + " pts)"])), "", `id="addMod-${list}-${i}"`)}</div><div class="shrink"><button class="sm" data-a="addMod" data-list="${list}" data-i="${i}">Add</button></div></div>`}</div>`;
}
function clothPresetSelect() {
  const groups = {};
  CLOTHES.forEach((c, i) => {
    const g = c.layer + " · " + c.group;
    (groups[g] = groups[g] || []).push([c, i]);
  });
  let h = `<select data-bind="ui.clothPick"><option value="">— choose clothing —</option>`;
  for (const g in groups)
    h += `<optgroup label="${esc(g)}">${groups[g].map(([c, i]) => `<option value="${i}" ${String(ST.ui.clothPick) === String(i) ? "selected" : ""}>${esc(c.n)} (CD ${Object.values(c.parts).reduce((a, b) => a + b, 0)})</option>`).join("")}</optgroup>`;
  return h + "</select>";
}
// the Gear budget: 100 Points, less any Leftover Points already converted into EP (lvl.gearEP)
const gearBudget = () => 100 - ((ST.lvl && ST.lvl.gearEP) | 0);
// "Leftover Points can be converted directly into EP": a button beside the budget
const gearEPBtn = left =>
  left > 0 && !inBattle()
    ? ` <button class="sm" data-a="gearToEP" title="Player Character Creation Item Limit: Leftover Points can be converted directly into EP">Convert ${left} to EP</button>`
    : "";
const gearWarnHTML = () =>
  creationWarn(ST)
    .map(t => `<div class="warnline small">⚠ ${esc(t)}</div>`)
    .join("");
// creation points spent on items and clothing (the Gear budget)
function gearSpent() {
  let spent = 0;
  ST.items.forEach(o => {
    const e = BYKEY[o.key];
    if (!e || o.noCost) return;
    spent += (ITEM_COST[itemCat(e)] || 0) * (o.qty || 1) + modCost(o);
  });
  ST.clothes.forEach(c => {
    if (c.noCost) return;
    spent += ITEM_COST.Apparel + modCost(c);
  });
  return spent;
}
// the Add panel: the item picker, or the clothing presets, an Armor Piece and a custom piece
function gearAddBody(tab) {
  let h = "";
  if (tab === "item") h += renderPicker("items", ["Item"]);
  else {
    const pi = ST.ui.clothPick;
    const pc = pi !== undefined && pi !== "" ? CLOTHES[+pi] : null;
    h += `<div class="row"><div style="flex:3"><label>Clothing (${CLOTHES.length} pieces from the rules)</label>${clothPresetSelect()}</div><div class="shrink"><label>&nbsp;</label><button class="primary" data-a="addClothPreset" ${pc ? "" : "disabled"}>Add clothing</button></div></div>
     ${
       pc
         ? `<div class="card" style="margin-top:8px"><b>${esc(pc.n)}</b> <span class="muted small">${esc(pc.layer)} · ${esc(pc.group)} · Weight ${esc(pc.w)}</span><div style="margin-top:4px">${Object.entries(
             pc.parts
           )
             .map(([p, v]) => `<span class="chip">${p} ${v} CD</span>`)
             .join(
               ""
             )}</div>${pc.d ? `<div class="small" style="margin-top:4px;white-space:pre-line">${esc(pc.d)}</div>` : ""}${pc.gt ? `<div class="small muted" style="margin-top:4px;white-space:pre-line"><b>${esc(pc.group)}:</b> ${esc(pc.gt)}</div>` : ""}</div>`
         : ""
     }
     <div class="row" style="margin-top:10px"><div><label>Armor Piece weight</label>${sel(
       "",
       Object.keys(ARMOR_CD).map(k => [k, k + " (" + ARMOR_CD[k] + " CD, W" + WEIGHTS[k] + ")"]),
       "Medium",
       'id="armorW"'
     )}</div><div><label>Covers one part</label>${sel("", CLOTH_PARTS, "Chest", 'id="armorPart"')}</div><div class="shrink"><label>&nbsp;</label><button data-a="addArmor">Add Armor Piece</button></div></div>
     <details class="more" style="margin-top:8px" ${ST.ui.cuOpen ? "open" : ""}><summary>Custom clothing piece ▾</summary>${customClothForm()}</details>`;
  }
  return h;
}
// one clothing piece's card: name, layer, worn, CD per part, displacing, a hit or repair, modifications
function clothCardHTML(c, i) {
  normMods(c);
  let mx = 0,
    cu = 0;
  for (const p in c.parts) {
    mx += effMax(c, p);
    cu += effCd(c, p);
  }
  const w = modWeight(c, c.w || 0, true);
  return `<div class="card"><div class="row"><div style="flex:2"><label>Name</label>${txt(`clothes.${i}.name`, c.name)}</div><div><label>Layer</label>${sel(`clothes.${i}.layer`, ["Underwear", "Outerwear", "Overwear", "Armor"], c.layer)}</div><div class="shrink"><label>Worn</label>${chk(`clothes.${i}.eq`, c.eq !== false, "")}</div>${hasHenshin(ST) ? `<div class="shrink"><label>State</label>${chk(`clothes.${i}.formOnly`, c.formOnly, "only this one")}</div>` : ""}${regRule(ST, "mechSuit") ? (c.layer === "Armor" && !ST.simpleCloth ? `<div class="shrink"><label>Integrated</label>${chk(`clothes.${i}.integ`, !!c.integ, "Full Mech only")}</div>` : "") + (c.integ ? "" : `<div class="shrink"><label>Mech Mode</label>${chk(`clothes.${i}.mechOnly`, c.mechOnly, "only this one")}</div>`) : ""}</div>
     <div class="flex small" style="margin-top:6px"><span>CD <b>${cu}/${mx}</b></span><span>Base weight ${clothWSel(c, i)}${w !== (c.w || 0) ? " → <b>" + w + "</b> with mods" : ""}</span>${chk(`clothes.${i}.noCost`, c.noCost, "no point cost")}${c.layer !== "Armor" ? `<label class="inline" title="Dress Malfunction: pulled aside. Keeps its CD but stops covering, exposing what is under it."><input type="checkbox" data-a="dispAll" data-ev="change" data-i="${i}" ${Object.values(c.parts).length && Object.values(c.parts).every(x => x.disp) ? "checked" : ""}>Displaced</label>${Object.values(c.parts).some(x => x.disp) || c.displaced ? `<button class="sm" data-a="fixDisplaced" data-i="${i}">Fix (1 AP)</button>` : ""}` : ""}</div>${bar(cu, mx, "cd")}
     ${clothFitUI(ST, c, i)}<div class="tw" style="margin-top:6px"><table><tr><th>Part</th><th class="num">CD</th><th>Reach</th>${c.layer !== "Armor" ? "<th>Displaced</th>" : ""}</tr>${Object.keys(
       c.parts
     )
       .map(p => {
         const s = partStatus(ST, c, p);
         return `<tr><td>${p}</td><td class="num">${num(`clothes.${i}.parts.${p}.cd`, effCd(c, p), "s", `min="0" max="${effMax(c, p)}"`)} / ${effMax(c, p)}</td><td class="small ${s === "outermost" ? "pos" : s === "displaced" ? "warnline" : "muted"}">${esc(s)}</td>${c.layer !== "Armor" ? `<td>${chk(`clothes.${i}.parts.${p}.disp`, !!c.parts[p].disp, "")}</td>` : ""}</tr>`;
       })
       .join("")}</table></div>
     <div class="flex small" style="margin-top:6px">Hit: ${accessibleParts(ST, c).length ? sel("", accessibleParts(ST, c), accessibleParts(ST, c)[0], `id="cdPart-${i}" style="width:auto"`) : `<span class="muted">nothing reachable</span>`}<input type="number" class="n s" id="cdAmt-${i}" placeholder="dmg"><button class="sm" data-a="clothDmg" data-i="${i}">Apply</button><button class="sm" data-a="clothRepair" data-i="${i}">Repair</button>${classyBtn(c, i)}<button class="sm danger" data-a="rmCloth" data-i="${i}" style="margin-left:auto">Remove</button></div>
     ${clothStoreUI(ST, c, i)}
     ${c.desc ? `<div class="tiny muted" style="margin-top:4px">${esc(c.desc)}</div>` : ""}
     ${modPanel("clothes", i, c, true)}</div>`;
}
// one item's card: label, quantity, weight, OD, equipped and where, its controls, modifiers, rule text, modifications
function itemCardHTML(o, i) {
  const heldPartsFor = x => heldPicker(ST, x, C);
  const e = BYKEY[o.key];
  if (!e) return "";
  normMods(o);
  if (o.adPart) return `<div class="card"><b>${esc(itemName(o))}</b>${adCard(o, i)}</div>`;
  const ip = itemProps(e, o);
  return `<div class="card ${o.dropped ? "muted" : ""}"><div class="flex"><b>${esc(e.n)}</b>${implChip(e)}<span class="tiny muted">${esc(e.g)}${e.s ? " · " + esc(e.s) : ""}</span>${o.dropped || (o.eq && e.g === "Apparel") ? "" : `<button class="sm" data-a="dropOwn" data-i="${i}" style="margin-left:auto" data-tip="Put it on the ground at your Position (0 AP). Anyone there can pick it up.">Drop</button>`}<button class="sm danger" data-a="rmEntry" data-k="items" data-i="${i}" style="${o.dropped || (o.eq && e.g === "Apparel") ? "margin-left:auto" : ""}">Remove</button></div>
     ${e.meta ? `<div class="tiny muted">${esc(e.meta)}</div>` : ""}
     <div class="row" style="margin-top:6px"><div style="flex:2"><label>Label / notes</label>${txt(`items.${i}.label`, o.label, 'placeholder="e.g. Longsword"')}</div><div><label>Qty</label>${num(`items.${i}.qty`, o.qty || 1, "s", "min=1")}</div><div><label>Weight</label><input class="n s" value="${ip.w * (o.qty || 1)}" disabled></div>${ip.od ? `<div><label>OD</label>${num(`items.${i}.od`, o.od ?? ip.od, "s")} / ${ip.od}</div>` : ""}</div>
     <div class="flex small" style="margin-top:6px">${o.dropped ? `<span class="warnline">Dropped</span><button class="sm" data-a="pickUp" data-i="${i}">Pick up</button>` : o.stored ? storedHTML(o, i) : chk(`items.${i}.eq`, o.eq, "Equipped") + (hasHenshin(ST) ? chk(`items.${i}.formOnly`, o.formOnly, "only in this state") : "") + (regRule(ST, "mechSuit") ? chk(`items.${i}.mechOnly`, o.mechOnly, "only in this Mech Mode") : "") + (o.eq && ip.held ? (heldPartsFor(o).length ? sel(`items.${i}.slot`, heldPartsFor(o), o.slot || heldPartsFor(o)[0][0], 'style="width:auto"') : '<span class="warnline tiny">no free limb</span>') + (regRule(ST, "unseenCarry") ? chk(`items.${i}.uh`, o.uh, "carried with Unseen Hand (no Weight; its Attacks: any range, the Weapon's own damage)") : "") : o.eq && ip.ins ? sel(`items.${i}.slot`, ["Pussy", "Ass", "Oral"], o.slot || "Pussy", 'style="width:auto"') : "")}${itemRec(e).mode ? sonControls(i, o) : ""}<span class="tiny muted">${ip.held ? "Held" : ip.ins ? "Insertable" : "Wearable"}${ip.dn ? " · DN d" + ip.dn : ""}</span>${chk(`items.${i}.noCost`, o.noCost, "no point cost")}${itemUseBtn(o, i)}${handChk("items", i, o, e)}</div>${itemUIHTML(o, i)}
     ${gemCtl(o) ? `<div style="margin-top:6px">${gemCtl(o)}</div>` : ""}${itemCursesHTML(o)}
     ${entryControls("items", i, o, e)}
     <div style="margin-top:6px">${entryModChips(e, o)}</div><div class="small" style="margin-top:4px">${esc(entrySummary(e))}</div>
     <details class="more"><summary>Full rule text ▾</summary><div class="entry-text">${esc(((e.d ? e.d + "\n\n" : "") + (e.x || "")).trim())}</div>${e.note ? `<div class="note">${esc(e.note)}</div>` : ""}</details>
     ${modPanel("items", i, o, false)}</div>`;
}
function renderS7() {
  const spent = gearSpent(),
    bud = gearBudget();
  const tab = ST.ui.addTab || "item";
  let h = `<div class="grid g4"><div class="card"><h4>Creation budget</h4><div class="stat"><span class="v">${spent}</span><span class="muted">/ ${bud} pts</span></div>${spent < bud ? `<div class="small muted">${bud - spent} left (convertible to EP)${gearEPBtn(bud - spent)}</div>` : spent > bud ? '<div class="badline">Over budget</div>' : ""}${gearWarnHTML()}</div>
   <div class="card"><h4>Weight</h4><div class="stat"><span class="v">${C.weight}</span><span class="muted">/ ${C.stats.WC} WC</span></div>${C.over ? `<div class="badline">Encumbered (−${2 * C.over})</div>` : ""}</div>
   <div class="card"><h4>Item Mana</h4><div class="stat"><span class="v">${gemItems(ST).reduce((a, o) => a + (o.gemMM | 0), 0)}</span><span class="muted">/ ${C.stats.ACCMM}</span></div><div class="tiny muted">Stored in Gemstones, jewelry, piercings, Power Armor batteries (each on its item)${ST.cur.draw ? " · Drawing from " + esc(ST.cur.draw === "bond" ? "the Providers" : ST.cur.draw === "host" ? (gemState(ST) || {}).form || "gem" : itemName(ST.items.find(o => o.id === ST.cur.draw) || {})) : ""}</div></div>
   <div class="card"><h4>Equipped</h4><div class="stat"><span class="v">${ST.items.filter(o => o.eq && !o.dropped).length + ST.clothes.filter(c => c.eq !== false).length}</span><span class="muted">of ${ST.items.length + ST.clothes.length}</span></div></div></div>
  <div class="card" style="margin-top:12px"><div class="tabs"><button class="${tab === "item" ? "on" : ""}" data-a="addTab" data-k="item">Add Item</button><button class="${tab === "cloth" ? "on" : ""}" data-a="addTab" data-k="cloth">Add Clothing</button><span class="small muted" style="margin-left:auto">Costs: Warfare 10 · Expendable 2 · Apparel/Clothing 2 · Utility 20 · Pacification 10 · Narrative 1 · plus modifications</span></div>`;
  h += gearAddBody(tab);
  h += `</div>`;
  // clothing list
  const clash = [];
  ST.clothes.forEach((c, j) => {
    const k = clothConflict(c, ST.clothes.slice(j + 1));
    const no = c.eq !== false && clothDeny(ST, c);
    if (no) clash.push(c.name + ": " + no);
    if (k) clash.push(c.name + " and " + k.other.name + " both occupy " + clothSlotName(c, k.parts));
  });
  h += `<div class="card" id="clothList" style="margin-top:12px"><h4>Clothing <span class="r small muted">${ST.clothes.length} piece(s)</span></h4>${clash.map(t => `<div class="warnline">⚠ ${esc(t)}${/ both occupy /.test(t) ? ". Only one piece can be worn per slot." : ""}</div>`).join("")}<div class="tiny muted" style="margin-bottom:6px">One piece per slot: two worn pieces of the same layer can't cover the same body part.</div>${ST.simpleCloth ? `<div class="note" style="margin-bottom:8px">Simplified Clothing rules are on: these pieces stay in the inventory, but CD, styles, modifications, weight and the Lewd/Violate penalty are ignored. Track coverage in the Combat Dashboard table.</div>` : ""}`;
  h += ST.clothes.length
    ? `<div class="grid g2">${ST.clothes.map((c, i) => clothCardHTML(c, i)).join("")}</div>`
    : `<div class="muted small">No clothing. Characters are Nude by default. Use “Add Clothing” above.</div>`;
  h += `</div>`;
  // items list
  h += `<div class="card" style="margin-top:12px"><h4>Items <span class="r small muted">${ST.items.length} item(s)</span></h4>`;
  h += hostGemRow() ? `<div class="card" style="margin-bottom:8px">${hostGemRow()}</div>` : "";
  h += ST.items.length
    ? `<div class="grid g2">${ST.items.map((o, i) => itemCardHTML(o, i)).join("")}</div>`
    : `<div class="muted small">No items.</div>`;
  h += `</div>`;
  h += pileReachHTML();
  return sec(
    "s7",
    "4 · Items & Clothing",
    `${ST.items.length} items · ${ST.clothes.length} clothing · budget ${spent}/100 · weight ${C.weight}/${C.stats.WC}`,
    h
  );
}
// a clothing piece's Weight: a dropdown of the Weight tiers (an Armor Piece: Light to Leaden, and changing it changes its CD, see
// ACT.clothW); a Custom template's Weight is fixed; an odd weight from an older save stays on the list
const CLOTH_W_TIERS = ["Feathery", "Light", "Medium", "Heavy", "Cumbersome", "Leaden"];
function clothWSel(c, i) {
  const w = c.w || 0;
  if (c.custom) return `<b>${w}</b> <span class="tiny muted">(fixed by its template)</span>`;
  const K = c.layer === "Armor" ? Object.keys(ARMOR_CD) : CLOTH_W_TIERS;
  const opts = K.map(k => [
    WEIGHTS[k],
    k + " (W" + WEIGHTS[k] + (c.layer === "Armor" ? ", " + ARMOR_CD[k] + " CD" : "") + ")"
  ]);
  if (!opts.some(o => o[0] === w)) opts.push([w, "W" + w]);
  return sel("", opts, w, `data-a="clothW" data-ev="change" data-i="${i}" class="xs" style="width:auto"`);
}
// Custom Clothing (user, 2026-10-28): pick one of the rulebook's Custom templates; its layer and weight are fixed, its required parts
// must have CD, only its optional parts may be added, and the total CD can't pass its Total Max ("Other": free-form, for the GM)
const CU_PART = {
  "Upper Arm": ["R Upper Arm", "L Upper Arm"],
  "Lower Arm": ["R Lower Arm", "L Lower Arm"],
  "Upper Leg": ["R Upper Leg", "L Upper Leg"],
  "Lower Leg": ["R Lower Leg", "L Lower Leg"]
};
const cuParts = L => [].concat(...(L || []).map(p => CU_PART[p] || [p]));
const cuTpl = () => (DB.customCloth || []).find(t => t.n === ST.ui.cuType) || null;
function customClothForm() {
  const T = DB.customCloth || [];
  if (ST.ui.cuType == null && T.length) ST.ui.cuType = T[0].n; // before cuTpl(): the first opening shows that type's form
  const t = cuTpl();
  const typeSel = `<div><label>Custom type</label>${sel("ui.cuType", T.map(x => [x.n, x.n + " (" + x.layer + ", max " + x.max + " CD)"]).concat([["", "Other (free-form, GM)"]]), ST.ui.cuType || "")}</div>`;
  if (!t)
    return `<div class="row" style="margin-top:6px">${typeSel}<div><label>Name</label><input id="cuName" placeholder="Custom piece"></div><div><label>Layer</label>${sel("", ["Underwear", "Outerwear", "Overwear", "Armor"], "Outerwear", 'id="cuLayer"')}</div><div><label>Weight</label><input type="number" class="n" id="cuW" value="0"></div></div>
     <div class="kgrid" style="margin-top:6px">${CLOTH_PARTS.map(p => `<label>${p}<input type="number" class="n s" data-cupart="${p}" placeholder="CD"></label>`).join("")}</div><div class="flex" style="margin-top:6px"><button data-a="addClothCustom">Add custom piece</button><span class="small muted">Free-form: no limits. Leave CD blank for parts it doesn't cover.</span></div>`;
  const req = cuParts(t.req),
    opt = cuParts(t.opt);
  return `<div class="row" style="margin-top:6px">${typeSel}<div><label>Name</label><input id="cuName" value="${esc(t.n)}"></div><div><label>Layer · weight</label><div class="small" style="padding-top:6px">${esc(t.layer)} · ${esc(t.w)}</div></div></div>
     <div class="kgrid" style="margin-top:6px">${req.map(p => `<label><b>${p}</b> <span class="tiny muted">required</span><input type="number" class="n s" data-cupart="${p}" min="1" placeholder="CD"></label>`).join("")}${opt.map(p => `<label>${p} <span class="tiny muted">optional</span><input type="number" class="n s" data-cupart="${p}" min="0" placeholder="CD"></label>`).join("")}</div>
     <div class="flex" style="margin-top:6px"><button data-a="addClothCustom">Add custom piece</button><span class="small muted">Total CD up to ${t.max} (the rulebook's Total Max; pick any amount up to it). Required parts need CD; leave optional ones blank to leave them uncovered.</span></div>`;
}
// Combat Dashboard: compact Items widget, one line per item (equip / pick up and OD use the same bindings and costs as section 4)
// items on the ground where the active character is (Pick up / Take, as in Encounter & Positions)
const pileHere = () => {
  const g = TABS.includes(ST) && groupOf(ST);
  return g ? pileCardHTML(g) : "";
};
function pileReachHTML() {
  const h = pileHere();
  return h ? `<div class="card" style="margin-top:8px"><h4>Within reach</h4>${h}</div>` : "";
}
function itemsDashHTML() {
  if (!ST.items.length && !hostGemRow()) return pileReachHTML();
  const rank = o => (o.dropped ? 2 : o.eq ? 0 : 1);
  const rows = ST.items
    .map((o, i) => [o, i])
    .filter(([o]) => BYKEY[o.key])
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1])
    .map(([o, i]) => {
      const e = BYKEY[o.key],
        ip = itemProps(e, o),
        od = o.od ?? ip.od;
      const where = o.dropped
        ? ""
        : o.eq
          ? ip.held
            ? "held" + (o.slot ? " · " + o.slot : "")
            : ip.ins
              ? "inserted" + (o.slot ? " · " + o.slot : "")
              : "worn"
          : "carried";
      const t = tip(
        `<h5>${esc(itemName(o))}</h5><div class="tiny muted">${esc(e.n)} · ${esc(e.g)} · weight ${ip.w * (o.qty || 1)}${ip.dn ? " · DN d" + ip.dn : ""}</div><div style="max-width:340px;margin-top:4px">${esc(entrySummary(e))}</div>${implOf(e) ? `<div class="tiny warnline" style="max-width:340px;margin-top:4px">⚠ ${esc(implText(e))}</div>` : ""}`
      );
      return `<div class="itrow flex small ${o.dropped ? "muted" : ""}"><b class="abil-n" data-tip="${t}">${esc(itemName(o))}</b>${implChip(e, 1)}${(o.qty || 1) > 1 ? `<span class="chip">×${o.qty}</span>` : ""}${
        o.bpIn
          ? `<span class="tiny muted">Integrated · ${esc(o.bpIn)}${o.paStop ? " · " + esc(integWhy(ST, o)) : ""}</span>`
          : o.paIn
            ? `<span class="tiny muted">integrated · ${esc((paHost(ST, o) || {}).name || "Power Armor")}${o.paStop ? " · unusable now" : ""}</span>`
            : o.eq && !o.dropped && isAmmo(o)
              ? (() => {
                  const W = rangedWeapons(ST);
                  return W.length
                    ? `<span class="tiny muted">loaded in</span>${sel(
                        `items.${i}.load`,
                        W.map(w => [w.id, itemName(w)]),
                        o.load || W[0].id,
                        'class="xs" style="width:auto"'
                      )}`
                    : '<span class="warnline tiny">no Ranged Weapon</span>';
                })()
              : o.eq && !o.dropped && ip.held
                ? (() => {
                    const L = heldPicker(ST, o, C);
                    return L.length
                      ? `<span class="tiny muted">held in</span>${sel(`items.${i}.slot`, L, o.slot || L[0][0], 'class="xs" style="width:auto"')}`
                      : '<span class="warnline tiny">no free limb</span>';
                  })()
                : where
                  ? `<span class="tiny muted">${esc(where)}</span>`
                  : ""
      }<span class="itctl">${itemUseBtn(o, i)}${manaFixBtn(o, i)}${gemCtl(o)}${ip.od ? `<label class="inline tiny" title="Object Durability">OD ${num(`items.${i}.od`, od, "xs")}<span class="muted">/${ip.od}</span></label>` : ""}${o.bpIn ? `<button class="sm ${o.eq ? "primary" : ""}" data-a="bgEq" data-i="${i}" title="Toggle it On or Off (1 AP in battle; one On per Body Part)">${o.eq ? "On" : "Off"}</button>` : o.paIn ? `<button class="sm ${o.eq ? "primary" : ""}" data-a="paItemTog" data-id="${o.id}" title="Toggle it On or Off (1 AP in battle; one On per Power Armor piece)">${o.eq ? "On" : "Off"}</button>` : o.dropped ? `<span class="warnline tiny">dropped</span><button class="sm" data-a="pickUp" data-i="${i}">Pick up</button>` : o.stored ? storedHTML(o, i) : chk(`items.${i}.eq`, o.eq, "Equip") + (o.eq && e.g === "Apparel" ? "" : `<button class="sm" data-a="dropOwn" data-i="${i}" data-tip="Put it on the ground at your Position (0 AP). Anyone there can pick it up.">Drop</button>`)}</span>${itemUIHTML(o, i)}</div>`;
    });
  const over = C.weight > C.stats.WC;
  return `<div class="card itemsdash" data-j="items"><h4>Items <span class="r tiny ${over ? "warnline" : "muted"}">weight ${C.weight} / ${C.stats.WC}${over ? " · over capacity" : ""}</span></h4>${hostGemRow()}${rows.join("")}${pileHere()}</div>`;
}
// Item records (Item registry plan): an Active Item's Use button and its own controls, from its record
const itemUseCost = (U, o) => {
  const c = (typeof U.cost === "function" ? U.cost(o) : U.cost) || {};
  return c.AP && (novFree(ST, o) || twiceFree(ST, o)) ? Object.assign({}, c, { AP: 0 }) : c;
};
// Combo Craft, Method of Use: the Use of its Base Item, or its Craft Item's when only that one is Active
const craftRec = o => {
  const c = o && o.combo && o.combo.craft,
    R = c && REGS[(BYKEY[c.key] || {}).n];
  return R && R.use && (!R.use.avail || R.use.avail(c)) ? R : null;
};
function itemUseRec(o) {
  const R = REGS[(BYKEY[o.key] || {}).n];
  return R && R.use && (!R.use.avail || R.use.avail(o)) ? R : craftRec(o) ? { use: craftRec(o).use, _craft: 1 } : R;
}
// the Craft Item's Use (in the list while it runs, so what it does to itself works): the Combo Item isn't used up by it
function craftRun(o) {
  const c = o.combo.craft,
    R = craftRec(o);
  if (!R || !R.use.run) return "";
  ST.items.push(c);
  let t;
  try {
    t = regSafe(R, "use", () => R.use.run(ST, c, ST.items.indexOf(c)));
  } finally {
    ST.items = ST.items.filter(x => x !== c);
  }
  return t;
}
function itemUseBtn(o, i) {
  const R = itemUseRec(o);
  if (!R || !R.use || (R.use.avail && !R.use.avail(o)) || o.dropped || (o.eq && !heldReady(o))) return "";
  const c = Object.entries(itemUseCost(R.use, o))
    .map(([k, v]) => v + " " + k)
    .join(" + ");
  return `<button class="sm alt" data-a="useItem" data-i="${i}" ${(o.eq || R.use.carried) && !o.stored ? "" : "disabled"} title="${esc(o.stored ? "Take it out first" : o.eq || R.use.carried ? (c ? "Costs " + c : "") : "Equip it first")}">${esc(R.use.label || "Use")}${c ? " (" + esc(c) + ")" : ""}</button>`;
}
function itemUIHTML(o, i) {
  const R = REGS[(BYKEY[o.key] || {}).n];
  if (o.dropped) return "";
  let h = R && typeof R.itemUI === "function" ? regSafe(R, "itemUI", () => R.itemUI(ST, o, i)) || "" : "";
  const c = o.combo && o.combo.craft,
    Rc = c && REGS[(BYKEY[c.key] || {}).n];
  if (Rc && typeof Rc.itemUI === "function")
    h += regSafe(Rc, "itemUI", () => Rc.itemUI(ST, c, i + ".combo.craft")) || "";
  h += itemImbUI(o, i) + metalTick(o, i);
  if (o.combo && o.combo.max) h += `<span class="muted">${o.combo.uses} of ${o.combo.max} Combo use(s) left</span>`;
  return h ? `<span class="flex tiny itui">${h}</span>` : "";
}
// an item inside a Storage Item (Extra Storage) or a pocket (Pants, Shorts): it can't be used or equipped until taken out
const storeOf = o =>
  (ST.items || []).find(x => x.id === o.stored) || (ST.clothes || []).find(x => x.id === o.stored) || null;
const storeName = c => (!c ? "storage" : c.key ? itemName(c) : c.name || "clothing");
function storedHTML(o, i) {
  return `<span class="warnline">Inside ${esc(storeName(storeOf(o)))}</span><button class="sm" data-a="itemOut" data-i="${i}" title="Take it out (1 AP in battle)">Take out${inBattleOf(ST) ? " (1 AP)" : ""}</button>`;
}
// Use: cost (with "Abilities spend their cost"), the record's effect ("by hand": only logged), then consumption (quantity or OD)
// Item Proficiency on use: Something (proficient: again this turn for 0 AP; skill issue: double AP), Ordinary (proficient: +2 SP;
// skill issue: a d2, on a 2 it fails and its ID drops to 0)
// Item Durability & Repair: If Destroyed or Damaged, Items can be repaired by spending Mana Equivalent to the Amount of ID Lost, during a
// Successful Short Rest or Long Rest (cur.repaired: set by a rest, cleared by the next battle)
function manaFixCost(o) {
  const e = o && BYKEY[o.key],
    mx = e ? itemProps(e, o).od : null;
  if (!mx || o.od == null || o.od >= mx) return 0;
  return mx - o.od;
}
function manaFixBtn(o, i) {
  const c = manaFixCost(o);
  return c && ST.cur.repaired && !ST.cur.inBattle
    ? `<button class="sm" data-a="itemManaFix" data-i="${i}" title="Repair with Mana (during a rest)">Repair (${c} Mana)</button>`
    : "";
}
function itemManaFix(st, o) {
  const c = manaFixCost(o);
  if (!c) return "nothing to repair";
  if (!st.cur.repaired || st.cur.inBattle) return "only during a Successful Short Rest or Long Rest";
  if (manaHave(st) < c) return "needs " + c + " Mana";
  manaSpend(st, c);
  o.od = itemProps(BYKEY[o.key], o).od;
  delete o.broken;
  return itemName(o) + " repaired for " + c + " Mana";
}
function useItem(i) {
  return soterWatch(ST, () => useItemNow(i)); // Soteriology (reg/blessing.js)
}
function useItemNow(i) {
  const o = ST.items[i],
    e = o && BYKEY[o.key],
    R = e && itemUseRec(o);
  if (
    !R ||
    !R.use ||
    (!R._craft && R.use.avail && !R.use.avail(o)) ||
    !(o.eq || R.use.carried) ||
    o.dropped ||
    o.stored
  )
    return; // use.carried: works from the Inventory (S.P.L.U.R.T)
  if (defeatGate(ST) && !ruleFree()) {
    note(defeatGate(ST) + ".");
    return;
  }
  if (noEvil(ST, "Understanding")) {
    note(tabName(ST) + " has no Understanding (Shan: No Evil): they can't use Items.");
    return;
  }
  {
    const sb = silenceBlock(ST, e.n); // Silence (reg/shared.js)
    if (sb) {
      note(sb);
      return;
    }
  }
  {
    const nu = nullUse(ST, o, o.to && tabOf(o.to)); // Magic Null: Supernatural Items and conjured ones
    if (nu) {
      note(nu);
      return;
    }
  }
  const U = R.use,
    c = Object.assign({}, itemUseCost(U, R._craft ? o.combo.craft : o)),
    ip = ipState(ST, o);
  if (e.s === "Something" && c.AP) {
    if (ip.bad.has("Something")) c.AP *= 2;
    else if (ip.pro.has("Something") && o.usedTurn === ST.cur.turn && ST.cur.inBattle) c.AP = 0;
  }
  const tw = twiceFree(ST, o); // Alloces, Vapula, Seere: the second use in a row
  const qd = !!c.AP && qdFree(ST, o); // Quick Draw with Dedicated Warrior: 0 AP, Twice
  if (qd) c.AP = 0;
  if (auto("abilityCost")) {
    if ((c.AP | 0) > ST.cur.ap) {
      note(e.n + " needs " + c.AP + " AP.");
      return;
    }
    if ((c.MM | 0) > manaHave(ST)) {
      note(e.n + " needs " + c.MM + " Mana.");
      return;
    }
  }
  if (e.s === "Ordinary" && ip.bad.has("Ordinary") && !o.manual) {
    const r = rnd(2);
    if (r === 2) {
      if (auto("abilityCost") && c.AP) ST.cur.ap -= c.AP;
      const mx = itemProps(e, o).od;
      if (mx != null) {
        o.od = 0;
        o.broken = 1;
      }
      o.eq = false;
      log(itemName(o), "Skill issue: d2 = 2, a spectacular failure" + (mx != null ? " (ID 0)" : ""));
      commit();
      return;
    }
  }
  const dny = denyNow(ST, "Neutral"); // Denied (reg/physical.js): the use is stopped, its cost spent, the Item kept
  if (dny) {
    if (auto("abilityCost")) {
      if (c.AP) ST.cur.ap -= c.AP;
      if (c.MM) manaSpend(ST, c.MM);
    }
    log(itemName(o), dny);
    commit();
    return;
  }
  let res = o.manual
    ? "used (by hand: apply its effect from the rule text)"
    : R._craft
      ? craftRun(o)
      : regSafe(R, "use", () => (U.run ? U.run(ST, o, i) : "used"));
  if (res === false) return;
  if (o.novHat) o.novTurn = ST.cur.turn;
  {
    // Fetish Fuel: an Item used by them, or on them
    const t = o.to && tabOf(o.to),
      f = [fetishOn(ST, [e.n]), t && t !== ST ? fetishOn(t, [e.n]) : ""].filter(Boolean).join(" · ");
    if (f) log("Triggered", f);
  }
  // Active / Active: the Base Item's AP and Rolls, "This will trigger Both Effects from the Base and Craft Item at Once"
  if (o.combo && !R._craft && craftRec(o)) {
    const t = craftRun(o);
    if (t) res = (res || "used") + " · " + itemName(o.combo.craft) + ": " + t;
  }
  if (o.combo) res = (res || "used") + comboSpend(ST, o);
  if (e.s === "Something") o.usedTurn = ST.cur.turn;
  if (e.s === "Consumable") ST.cur.ate = 1; // eaten since the last Rest (Tool Conversion's Sanitize)
  twiceUsed(ST, o);
  let ipx = tw ? " · " + tw + ": Twice in a Row, No Extra AP Cost" : "";
  if (qd) {
    o.qdN = (o.qdN | 0) + 1;
    ipx += " · Quick Draw: 0 AP (" + o.qdN + " of 2)";
  }
  if (e.s === "Ordinary" && ip.pro.has("Ordinary")) {
    ST.cur.sp = Math.min(C.stats.SP, (ST.cur.sp | 0) + 2);
    ipx += " · Ordinary proficiency: +2 SP";
  }
  if (auto("abilityCost")) {
    if (c.AP) ST.cur.ap -= c.AP + (fxFlag(ST, "apPlus") ? 1 : 0); // Caffeine: +1 AP
    if (c.MM) manaSpend(ST, c.MM);
    if (c.SP) ST.cur.sp = Math.max(0, ST.cur.sp - spCut(ST, c.SP));
  }
  let gone = "";
  if (!R._craft && (typeof U.consume === "function" ? U.consume(o) : U.consume)) {
    if ((o.qty || 1) > 1) o.qty = (o.qty || 1) - 1;
    else {
      ST.items.splice(i, 1);
      gone = " · used up";
    }
  }
  log(
    itemName(o),
    (res || "used") +
      ipx +
      (auto("abilityCost") && Object.keys(c).filter(k => c[k]).length
        ? " · −" +
          Object.entries(c)
            .filter(([, v]) => v)
            .map(([k, v]) => v + " " + k)
            .join(", ")
        : "") +
      gone
  );
  commit();
}
const ITEM_ACT = {
  itemManaFix(el) {
    const o = ST.items[+el.dataset.i];
    if (!o) return;
    log("Repair (Mana)", itemManaFix(ST, o));
    commit();
  },
  itemImbue(el) {
    const o = ST.items[+el.dataset.i];
    if (o) itemImbue(o);
    commit();
  },
  useItem(el) {
    useItem(+el.dataset.i);
  }
};
// Something of Note: choose how it is equipped; worn clothing types appear in the clothing layers as a linked piece
function sonControls(i, o) {
  const m = o.mode || "Held";
  let h = sel(
    `items.${i}.mode`,
    ["Held", "Wearable", "Insertable"],
    m,
    'style="width:auto" title="How this Something is equipped"'
  );
  if (m === "Wearable") {
    h +=
      sel(
        `items.${i}.wtype`,
        SON_TYPES.map(t => t[0]),
        o.wtype || "Underclothes",
        'style="width:auto" title="Wearable Type"'
      ) + sel(`items.${i}.wpart`, CLOTH_PARTS, o.wpart || "Chest", 'style="width:auto" title="Body part"');
    const c = ST.clothes.find(x => x.link === o.id);
    if (o.eq && c)
      h += `<span class="tiny muted">${c.eq === false ? "⚠ slot taken: not worn" : "in the " + esc(c.layer) + " layer"}</span>`;
  }
  return h;
}
