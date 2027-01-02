// ======================= NEW LAYOUT: PLAY COLUMNS (beta) =======================
// One character column on the Play page, drawn from the mockup instead of the classic cards:
//   header   name, who controls them, Main Body / Mana / PP bars and AP pips (tap one to adjust it by hand), dice
//   React    one card per roll made against them: the total, the reaction order, big buttons for each answer
//   Act      action chips (Attack, Grapple, Lewd, Violate, Curse, Spell…, Special…, Defend…, Sensitivity, Abilities);
//            a chip opens a short composer: the target, then the target's body parts as status chips to aim at
//   Body     the character's own parts with HP and Bound, statuses and effects; End Turn, Full sheet
// Every button runs the classic action (rollCombat, incDefend, incAccept, promptBtn, useAbil…), and the composer sets the same
// ST.roll fields the classic Rolls card set. renderS2() still runs first, unshown, so its checks keep those fields valid
// (a target part the roll can't reach, a Zone a held item can't reach…). What the classic layout had and this doesn't yet is
// listed in BETA-UI-GAPS.md.
var BP_ADJ = null; // the open adjust popover: { uid, k } (k: "mm", "pp", "ap", "sp" or "hp:<part>")

const BP_ACTS = [
  ["ATT", "Attack"],
  ["GRA", "Grapple"],
  ["LEW", "Lewd"],
  ["VIO", "Violate"],
  ["CUR", "Curse"]
];
// which Act chip a roll type belongs to
function bpActOf(type) {
  if (OFFR.includes(type)) return type;
  if (type.startsWith("SPELL:") || type.startsWith("TSPELL:")) return rollKind(type) === "reac" ? "defend" : "spell";
  if (type.startsWith("SR:")) return rollKind(type) === "reac" ? "defend" : "special";
  return "defend";
}
const bpOpen = s => (s.ui.bAct || "") + "";

function bpColumn(s, i, isAct) {
  renderS2(); // unshown: keeps ST.roll valid for this character, as the classic Rolls card did
  const T = tableOf(),
    picked = () => s.roll.type + "|" + s.roll.vs,
    was = picked(),
    react = bpReact(s, T);
  let act = T.mode === "players" && !s.ctl ? "" : bpAct(s);
  // opening a panel picks its roll and a target: the checks run again, so its aim is ready in the same drawing
  if (act && picked() !== was) {
    renderS2();
    act = bpAct(s);
  }
  return `<div class="pane bcol bp ${isAct ? "active" : ""} ${(s.incoming || []).length ? "waiting" : ""}" data-pane="${TAB_ID(s)}" style="--side:${sideColor(sideOf(s))}">${bpHead(s, i, isAct)}<div class="bcolbody"><div class="bpg"><div class="bpga">${react}${act}</div>${bpBody(s)}</div></div></div>`;
}

// ---- header: name and who controls them, then Main Body / Mana / PP / AP (tap one to adjust it). Tap the name for SP, MR,
// Corruption, the turn, the dice and the form switch (the mockup's "Column header, opened")
function bpHead(s, i, isAct) {
  const T = tableOf(),
    d = C.dice,
    badge = betaBadge(s),
    open = !!s.ui.bHead,
    dz = k => (d[k] ? "d" + d[k] : "✕");
  const mb = C.parts.find(p => p.n === "Main Body") || C.parts[0];
  const sub =
    (s.id.type === "Enemy" ? "Enemy · " + s.enemy.cat : s.id.type + " · Level " + s.lvl.level) +
    (TABS.length > 1 && groupOf(s) ? " · " + groupLabel(groupOf(s)) : "") +
    (hasHenshin(s) && isTransformed(s) ? " · ✦ " + formName(s) : "");
  const bar = (k, lab, cu, mx, cls) =>
    `<button class="bpbar ${cls}" data-a="bpAdj" data-k="${k}" title="Adjust ${esc(lab)} by hand"><span class="bpbl"><span>${esc(lab)}</span><b>${cu}<span class="sub">/${mx}</span></b></span><span class="track"><i style="width:${mx > 0 ? Math.max(0, Math.min(100, (cu / mx) * 100)) : 0}%"></i></span></button>`;
  const apMax = C.stats.AP | 0,
    pips = Array.from({ length: Math.min(apMax, 12) }, (_, k) => `<i class="${k < s.cur.ap ? "on" : ""}"></i>`).join(
      ""
    );
  const more = open
    ? `<div class="bhmore"><div class="bpills"><button class="bpill" data-a="bpAdj" data-k="sp" title="Adjust SP by hand">SP${blurTag(s, "SP")} <b>${s.cur.sp}/${C.stats.SP}</b></button><span class="bpill" title="Mana Recovery">MR${blurTag(s, "MR")} <b>${sgn(C.stats.MR)}</b></span><button class="bpill" data-a="addMR" title="Add Mana Recovery to Mana">+MR</button>${C.stats.HAIRMM ? `<span class="bpill">Hair MM ${num("cur.hair", s.cur.hair, "xs")}<span class="muted">/${C.stats.HAIRMM}</span></span>` : ""}${C.stats.ACCMM ? `<span class="bpill">Item MM <b>${gemItems(s).reduce((a, o) => a + (o.gemMM | 0), 0)}</b><span class="muted">/${C.stats.ACCMM}</span></span>` : ""}<span class="bpill ${C.over ? "bad" : ""}" title="Weight Capacity">WC <b>${C.weight}/${C.stats.WC}</b>${C.over ? ` · −${2 * C.over} to rolls` : ""}</span><span class="bpill">Turn <b>${s.cur.turn}</b></span></div>
       <div class="small muted">Combat ${dz("ATT")} · Evasion ${dz("EVA")} · Lewd ${dz("LEW")} · Curse ${dz("CUR")} · Violate ${dz("VIO")} · Sensitivity d${d.SEN}</div>${bpForm(s)}</div>`
    : "";
  return `<div class="bhead"><button class="bh1" data-a="bpHead" ${TABS.length > 1 && !betaPhone() ? `data-drag="${TAB_ID(s)}" data-kind="col"` : ""} aria-expanded="${open}" title="${open ? "Hide" : "Show"} SP, MR, dice${hasHenshin(s) ? " and the form switch" : ""}">${s.id.img ? `<img class="bav" src="${esc(s.id.img)}" alt="">` : ""}<span class="bname"><b class="bdisp">${esc(tabName(s))}</b><span class="muted small">${esc(sub)}</span></span>${badge ? `<span class="bbadge ${s.ctl || T.mode !== "players" ? "here" : "copy"}">${esc(badge)}</span>` : ""}<span class="bhcar" aria-hidden="true">${open ? "▴" : "▾"}</span></button>
   ${terrMeHTML(s)}<div class="bpbars">${mb ? bar("hp:" + mb.n, mb.n + blurTag(s, "HP"), C.hpOf(mb.n), C.maxOf(mb.n), "hp" + (C.maxOf(mb.n) && C.hpOf(mb.n) / C.maxOf(mb.n) <= 0.25 ? " low" : "")) : ""}${bar("mm", "Mana" + blurTag(s, "MM"), s.cur.mm, C.stats.MM, "mm")}${bar("pp", "PP" + blurTag(s, "PP"), s.cur.pp, C.ppMax, "pp")}<button class="bpbar ap" data-a="bpAdj" data-k="ap" title="Adjust AP by hand"><span class="bpbl"><span>AP</span><b>${s.cur.ap}<span class="sub">/${apMax}</span></b></span><span class="pips">${pips}</span></button>${s.id.type !== "Enemy" ? `<button class="bpbar corr" data-a="bpAdj" data-k="corr" title="Adjust Corruption by hand, and choose what changes it in play"><span class="bpbl"><span>Corruption</span><b>${sgn(C.corr).replace("-", "−")} <span class="sub">${esc(C.stage)}${s.cur.corrSpent ? " · " + s.cur.corrSpent + " spent" : ""}</span></b></span></button>` : ""}</div>
   ${bpDownHTML(s)}${bpAdjBox(s, "head")}${more}
   ${T.mode === "players" && !s.ctl ? `<div class="bcopy small">${esc(tabName(s))} is played on ${esc(tblOwner(s) === "GM" ? "the GM's" : tblOwner(s) + "'s")} sheet. This is their last pasted state; pasting their next one replaces it.</div>` : ""}</div>`;
}
// Defeated, or a Heroine's Main Body at 0 HP
function bpDownHTML(s) {
  const d = downState(s, C);
  if (d === "def")
    return `<div class="bpdown"><b>Defeated</b>${s.cur.inBattle ? ": no Actions" + (ruleFree() ? " (the Automation setting lets you roll anyway)" : "") : ""}</div>`;
  return d === "zero"
    ? `<div class="bpdown zero"><b>Main Body at 0</b>: PP gained is doubled, Defeated at 1000 PP${/Cock|Both/.test(s.id.genitals || "") ? " or on Ejaculation" : ""}</div>`
    : "";
}
// tapping one of your own body parts opens its card: HP with a compact change field (it doesn't grab the keyboard), Escape when
// it is Bound, a Holding drop-down (equip a carried item here, or nothing), and the clothing and Armor over it: a Worn switch and
// each section's CD, editable
function bpPartBox(s, part) {
  const now = C.hpOf(part),
    max = C.maxOf(part),
    nm = bpName(s, part),
    pc = C.parts.find(p => p.n === part),
    pen = pc ? pc.pen | 0 : 0,
    pct = max ? Math.max(0, Math.min(100, (now / max) * 100)) : 0;
  let h = `<div class="bpadj bpx2" role="dialog" aria-label="${esc(nm)}">
   <div class="bpx2h"><span class="bpx2t"><b>${esc(nm)}</b><span class="muted small">aim ${pen ? sgn(pen).replace("-", "−") : "±0"}${(s.bound || {})[part] ? ' · <span class="bpx2w">Bound</span>' : ""}</span></span><button class="bpx2c" data-a="bpAdjClose" aria-label="Close">✕</button></div>
   <div class="bpx2hp"><span class="num"><b>${now}</b><span class="muted">/${max} HP</span></span><span class="bphp ${now <= 0 ? "low" : ""}"><i style="width:${pct}%"></i></span></div>
   <div class="bpx2adj"><input class="bpadjv" type="number" inputmode="numeric" placeholder="±HP" aria-label="Change to ${esc(nm)} HP (negative for damage)" title="Negative for damage, positive to heal"><input class="bpadjwhy" placeholder="Reason (for the log)" aria-label="Reason"><button class="bpx2go" data-a="bpAdjGo" title="Apply the change">Apply</button></div>`;
  // binding
  if ((s.bound || {})[part]) {
    const by = (s.boundBy || {})[part],
      str = (s.boundStr || {})[part] | 0;
    const R = (s.peApplied || [])
      .map((r, j) => [r, j])
      .filter(([r]) => r.part === part && BYKEY[r.key] && (r.str | 0) > 0);
    h += `<div class="bpx2tile warn"><div class="bpx2l">Bound${by ? " by " + esc(by.name) : ""}${str ? ` <span class="num">· Strength ${str}</span>` : ""}</div><div class="bpx2row"><button class="bpx2btn" data-a="escBound" data-p="${esc(part)}"${escBtnAttr(s, part)}>Escape</button>${R.map(([r, j]) => `<button class="bpx2btn ghost" data-a="peEscape" data-j="${j}" title="Escape Roll against its Roll Strength ${r.str | 0}">Escape the ${esc(BYKEY[r.key].n)}</button>`).join("")}</div></div>`;
  }
  // holding: one drop-down
  const held = heldOn(s, part).map(o => [o, s.items.indexOf(o)]);
  const could = s.items
    .map((o, i) => [o, i])
    .filter(([o]) => {
      if (!BYKEY[o.key] || o.eq || o.dropped || o.stored) return false;
      if (!isHeldItem(o) && canHoldWear(s, o)) return wearHoldSlots(s, C).includes(part); // a Wearable Held
      if (!isHeldItem(o)) return false;
      try {
        return heldPicker(s, o, C).some(([v]) => v === part || slotParts(v).includes(part));
      } catch (er) {
        return false;
      }
    });
  const canHere = new Set(could.map(x => x[1]));
  const cant = s.items
    .map((o, i) => [o, i])
    .filter(([o, i]) => BYKEY[o.key] && !o.eq && !o.dropped && !o.stored && !canHere.has(i));
  if (held.length || could.length || cant.length) {
    const cur = held.length ? String(held[0][1]) : "";
    h += `<div class="bpx2tile"><div class="bpx2l">Holding</div><select class="bpx2sel" data-a="bpHold" data-ev="change" data-p="${esc(part)}" aria-label="What the ${esc(nm)} holds"><option value="" ${cur ? "" : "selected"}>Nothing</option>${held.map(([o, i]) => `<option value="${i}" ${String(i) === cur ? "selected" : ""}>${esc(itemName(o))}</option>`).join("")}${could.length ? `<optgroup label="Carried: equip here">${could.map(([o, i]) => `<option value="${i}">${esc(itemName(o))}</option>`).join("")}</optgroup>` : ""}${cant.length ? `<optgroup label="Carried: can't be held here">${cant.map(([o]) => `<option disabled>${esc(itemName(o))} · ${isHeldItem(o) ? "not in this limb" : "not a held item"}</option>`).join("")}</optgroup>` : ""}</select>${
      held.length > 1
        ? `<div class="tiny muted">Also held: ${held
            .slice(1)
            .map(([o]) => esc(itemName(o)))
            .join(", ")}</div>`
        : ""
    }</div>`;
  }
  // clothing and Armor over this part: Worn switch, CD per section
  const secs = BP_CLOTH[part] || [];
  const pieces = (s.clothes || [])
    .map((c, i) => [c, i])
    .filter(([c]) => secs.some(cp => c.parts[cp]))
    .sort(([a], [b]) => (LAYER_RANK[b.layer] | 0) - (LAYER_RANK[a.layer] | 0));
  if (pieces.length)
    h += `<div class="bpx2tile"><div class="bpx2l">Clothing &amp; Armor</div>${pieces
      .map(([c, i]) => {
        const worn = c.eq !== false;
        const cds = secs
          .filter(cp => c.parts[cp])
          .map(
            cp =>
              `<label class="bpx2cd"><span>${esc(cp)}</span><input type="number" class="n xs" data-bind="clothes.${i}.parts.${cp}.cd" value="${effCd(c, cp)}" min="0" max="${effMax(c, cp)}" inputmode="numeric" aria-label="${esc(c.name)} ${esc(cp)} CD"><span class="muted">/${effMax(c, cp)}</span></label>`
          )
          .join("");
        return `<div class="bpx2pc ${worn ? "" : "off"}"><div class="bpx2pch"><label class="bpsw" title="${worn ? "Worn: tap to take it off" : "Not worn: tap to put it on"}"><input type="checkbox" data-bind="clothes.${i}.eq" ${worn ? "checked" : ""} aria-label="${esc(c.name)} worn"><span></span></label><span class="bpx2pn"><b>${esc(c.name)}</b><span class="muted small">${esc(c.layer)}${
          c.layer === "Armor"
            ? " · DN d" +
              armorDie(
                s,
                secs.find(cp => c.parts[cp])
              )
            : ""
        }${clothDisp(c, secs.find(cp => c.parts[cp]) || "") ? " · displaced" : ""}</span></span></div><div class="bpx2cds">${cds}</div></div>`;
      })
      .join("")}</div>`;
  return h + `</div>`;
}
// tap a bar (or a body part): adjust it by hand, with a reason for the log
// under the Corruption field: whether events in play change it, and which
function bpCorrAuto(s) {
  const on = auto("corrTrack");
  return `<div class="bpcorra"><label class="inline small"><input type="checkbox" data-a="autoSet" data-ev="change" data-k="corrTrack" ${on ? "checked" : ""}> Change it on its own during play (Curses, Blessings, Orgasms, battles won …)</label>${
    on
      ? `<div class="small muted">What counts, for every character in this browser:</div><div class="bpcorrl">${CORR_EV.map(([k, l, n]) => `<label class="inline small"><input type="checkbox" data-a="autoSet" data-ev="change" data-k="${k}" ${auto(k) ? "checked" : ""}> <span>${esc(l)} <b>${n}</b></span></label>`).join("")}</div>`
      : ""
  }</div>`;
}
function bpAdjBox(s, where) {
  if (!BP_ADJ || BP_ADJ.uid !== TAB_ID(s) || (BP_ADJ.w === "body") !== (where === "body")) return "";
  const k = BP_ADJ.k,
    part = k.startsWith("hp:") ? k.slice(3) : "";
  if (part && where === "body") return bpPartBox(s, part);
  const lab = part || { mm: "Mana", pp: "PP", ap: "AP", sp: "SP", corr: "Corruption" }[k] || k;
  const now = part ? C.hpOf(part) : k === "corr" ? C.corr : s.cur[k] | 0,
    max = part ? C.maxOf(part) : { mm: C.stats.MM, pp: C.ppMax, ap: C.stats.AP, sp: C.stats.SP, corr: 200 }[k];
  const step = k === "mm" || k === "pp" ? [50, 10] : part || k === "corr" ? [10, 1] : [1];
  const btn = v => `<button class="sm" data-a="bpAdjStep" data-v="${v}">${v > 0 ? "+" + v : v}</button>`;
  return `<div class="bpadj" role="dialog" aria-label="Adjust ${esc(lab)}"><b>Adjust ${esc(lab)}</b> <span class="muted small">now ${k === "corr" ? now + " · " + esc(C.stage) + " · from −200 to 200" : now + "/" + max}</span>
   <div class="bpadjrow">${step.map(v => btn(-v)).join("")}<input class="bpadjv" type="number" value="0" aria-label="Change">${step
     .slice()
     .reverse()
     .map(v => btn(v))
     .join("")}</div>
   <input class="bpadjwhy" placeholder="Why? (shows in the log)">
   <div class="bpadjrow"><button class="primary" data-a="bpAdjGo">Apply</button><button data-a="bpAdjClose">Cancel</button></div>${k === "corr" ? bpCorrAuto(s) : ""}</div>`;
}

// ---- forms (Henshin / Magical Girl): the state switch only; adding, renaming and deleting states stays on the Full sheet
function bpForm(s) {
  if (!hasHenshin(s)) return "";
  const F = formsOf(s),
    mg = isMG(s);
  const b = (id, lab) =>
    `<button class="${F.active === id ? "on" : ""}" data-a="formGo" data-id="${id}">${esc(lab)}</button>`;
  return `<div class="bpform"><span class="bplbl">Form</span><span class="bseg">${b("base", mg ? "Civilian" : "Unpowered")}${F.list.map(f => b(f.id, f.name)).join("")}</span></div>`;
}

// ---- React
function bpWhere(p) {
  return p.cloth
    ? p.cloth.part + " clothing (" + p.cloth.name + (p.cloth.whole ? ", whole piece" : "") + ")"
    : p.item
      ? terrItem(p)
        ? "the Terrain " + p.item.name
        : "your item: " + p.item.name + (p.item.dropped ? " (dropped)" : "")
      : p.type === "VIO"
        ? holeFor(p.zone) || ZONENAME[p.zone] || p.zone
        : p.type === "LEW"
          ? (p.part || "—") + " (" + (ZONENAME[p.zone] || p.zone) + ")"
          : (p.part || "—") + partsMore(p);
}
// the other Body Parts one roll reaches (Dense, Breath, Whirlwind Dance with Music)
const partsMore = p => {
  const L = (p.multiParts || []).filter(x => x !== p.part);
  return L.length ? ", and also " + L.join(", ") : "";
};
// a Sensitivity Roll waiting as a reaction (encounter.js sensQueue), and the steps a Sensitivity Roll brings (Orgasm, follow-up
// rolls, ejaculation: prompts tagged rx "sens"): React cards like the ones for incoming rolls
function bpSensCard(s, q, n, many) {
  const p = q.p;
  return `<div class="bpcard prompt" style="--rkc:var(--rk-sen)">${many ? `<span class="bpn rxnum">${n}</span>` : ""}<div class="bplbl warn">Sensitivity Roll · ${esc(p.from)} → ${esc(tabName(s))}</div>
     <div class="bptot"><span class="num">${p.total}</span><span><b>${esc(p.label)}</b> landed<br><span class="muted small">at ${esc(bpWhere(p))}</span></span></div>
     <div class="rxorder small"><span class="muted">Reaction order:</span> <span class="rxstep on"><b>1</b> Sensitivity Roll</span><span class="muted"> → </span><span class="rxstep">Orgasm at 56+</span></div>
     <div class="small">The roll landed: make its Sensitivity Roll${p.sensBonus ? " (+" + (p.sensBonus | 0) + ")" : ""}${p.doubleSens ? " (twice)" : ""}.</div>
     <div class="bpbtns"><button class="bpbig primary" data-a="sensReact" data-id="${q.id}" title="Roll Sensitivity with this character's modifiers for the ${esc(ZONENAME[p.zone] || p.zone)}">Sensitivity <span class="num">d${C.dice.SEN}</span></button></div></div>`;
}
function bpSensStep(p) {
  const btns = p.btns.map((b, k) => {
    const big = b.cls === "primary" || b.cls === "alt";
    return `<button class="${big ? "bpbig primary" : "sm"}" data-a="promptBtn" data-id="${p.id}" data-i="${k}">${esc(b.label)}</button>`;
  });
  return `<div class="bpcard prompt" style="--rkc:var(--rk-sen)"><div class="bplbl warn">${esc(p.title)}</div>
     <div class="rxorder small"><span class="muted">Reaction order:</span> <span class="rxstep over"><b>1</b> Sensitivity Roll ✕</span><span class="muted"> → </span><span class="rxstep on"><b>2</b> ${esc(p.title.replace(/ (.*)$/, ""))}</span></div>
     <div class="small">${esc(p.text)}${p.sent ? ` <span class="muted">Sent in state ${p.sent | 0}.</span>` : ""}</div><div class="bpbtns">${btns.join("")}${p.btns.some(b => /^(Not now|No|Skip|Keep)/.test(b.label) || b.fn === "none") ? "" : `<button class="sm" data-a="promptDismiss" data-id="${p.id}">Not now</button>`}</div></div>`;
}
function bpReact(s, T) {
  const L = s.incoming || [],
    Q = s.sensQ || [],
    P = s.prompts || [];
  const ans = bpAnswers(s);
  if (!L.length && !P.length && !Q.length) return ans ? `<section class="bsec bpreact">${ans}</section>` : "";
  let tell = "";
  if (T.mode === "gm" && tblPlayer(s) && T.ask && L.length)
    tell = `<div class="bask">Ask ${esc(tblPlayer(s))} how ${esc(tabName(s))} reacts, then click their choice. <button class="sm" data-a="bAskCopy">Copy the question</button></div>`;
  if (T.mode === "players" && !s.ctl && L.length)
    tell = `<div class="bask">${esc(tabName(s))} answers on ${esc(tblOwner(s) === "GM" ? "the GM's" : tblOwner(s) + "'s")} sheet: Send, and they react there.</div>`;
  const autoBtn =
    (L.length || Q.length) && s.id.type === "Enemy" && (T.mode !== "players" || s.ctl)
      ? `<button class="sm" data-a="bAutoReact" title="Roll this character's reactions in order (the first contest each time) until every roll is answered">Auto-react</button>`
      : "";
  const cards = L.map((p, n) => {
    const chain = defenseChain(p, C, ST),
      first = chain[0] || [],
      next = contestKeys(p, first).length ? first : chain[1] || first,
      contests = contestKeys(p, next);
    const land = p.cloth
      ? clothOutText(p)
      : terrItem(p)
        ? (p.dmg | 0) + " damage to " + p.item.name
        : p.textSpell && p.type === "ATT"
          ? p.textSpell + " takes effect (see its rule text)"
          : OUT_TEXT[p.type]
            ? OUT_TEXT[p.type](p)
            : p.label;
    const need = ST.id.type === "Enemy" ? "more than " + p.total : p.total + " or more";
    // Damage Negation is the last reaction: offered as the main answer once nothing is left to contest with
    const dnL = auto("dnAuto") || p.dnRolled ? [] : dnPlan(p),
      dnTxt = dnL
        .map(
          x =>
            (x.k === "nat" ? "" : x.label.replace(/^armor$/, "Armor") + " ") +
            "d" +
            x.n +
            (x.roll ? " + modifiers" : "")
        )
        .join(" + "),
      dnNow = !contests.length && dnL.length;
    const big =
      contests
        .map(
          ([k, r]) =>
            `<button class="bpbig primary" data-a="incDefend" data-id="${p.id}" data-k="${k}" title="${esc(RNAME[r])} must reach ${need}">${esc(RNAME[r])}${r !== k ? " (Indomitable)" : ""} <span class="num">d${C.dice[r]} ${sgn(C.rolls[r] ? C.rolls[r].add : 0)}</span></button>`
        )
        .join("") +
      (dnNow
        ? `<button class="bpbig primary" data-a="bpDN" data-id="${p.id}" title="Roll Damage Negation and take what is left of the hit">Damage Negation <span class="num">${esc(dnTxt)}</span></button>`
        : "");
    const others = splitBtn(p) + reactButtons(p, first) + rxButtons(p) + (p.dnRolled ? dnButton(p) : ""),
      holds = holdOptions(p) ? holdOptions(p) + boundOptions(p) : "";
    return `<div class="bpcard prompt" style="--rkc:${bpRkVar(p.type)}">${L.length > 1 ? `<span class="bpn rxnum">${n + 1}</span>` : ""}<div class="bplbl warn">${esc(p.from)} → ${esc(tabName(s))}</div>
     <div class="bptot"><span class="num">${p.total}</span><span><b>${esc(p.label)}</b>${p.top ? " · top 20%" : ""}<br><span class="muted small">at ${esc(bpWhere(p))}</span></span></div>
     ${bpRxOrder(p, dnL.length, dnNow)}
     <div class="small">${contests.length ? "To avoid it: " + need + "." + (dnL.length ? ` <span class="muted">If every reaction fails: Damage Negation (${esc(dnTxt)}).</span>` : "") : dnNow ? "Every reaction failed: Damage Negation reduces the damage." : "No reaction left to contest with."} <span class="muted">If it lands: ${esc(land)}.</span>${p.tried && p.tried.length ? ` <span class="muted">Already failed: ${p.tried.map(esc).join(", ")}.</span>` : ""}${p.sent ? ` <span class="muted">Sent in state ${p.sent | 0}.</span>` : ""}</div>
     ${contests.length ? bpRxOpts(s, contests) : ""}<div class="bpbtns">${big}${contests.length ? `<button class="sm" data-a="incSkip" data-id="${p.id}" data-k="${next.join(" ")}" title="Don&#39;t roll this one: go straight to the next reaction">Skip ${esc([...new Set(contests.map(([, r]) => RNAME[r]))].join(" or "))}</button>` : ""}<button class="sm ${contests.length || dnNow ? "" : "primary"}" data-a="incAccept" data-id="${p.id}"${dnNow ? ` title="Take the hit without rolling Damage Negation"` : ""}>${dnNow ? "Accept without it" : "Accept"}</button><button class="sm" data-a="incNegate" data-id="${p.id}" title="The table agrees it doesn't happen">Negate</button></div>
     ${others || holds ? `<div class="bpother"><span class="muted tiny">Other answers</span>${others}${holds}</div>` : ""}</div>`;
  }).join("");
  const sens =
    Q.map((q, i) => bpSensCard(s, q, L.length + i + 1, L.length + Q.length > 1)).join("") +
    P.filter(p => p.rx === "sens")
      .map(bpSensStep)
      .join("");
  const prompts = P.filter(p => p.rx !== "sens")
    .map(
      p =>
        `<div class="bpcard bpprompt prompt"><div class="bplbl warn">${esc(p.title)}</div><div class="small">${esc(p.text)}${p.sent ? ` <span class="muted">Sent in state ${p.sent | 0}.</span>` : ""}</div><div class="bpbtns">${p.btns.map((b, k) => `<button class="sm ${b.cls || ""}" data-a="promptBtn" data-id="${p.id}" data-i="${k}">${esc(b.label)}</button>`).join("")}<button class="sm" data-a="promptDismiss" data-id="${p.id}">Dismiss</button></div></div>`
    )
    .join("");
  return `<section class="bsec bpreact incoming" data-j="inc"><div class="bsh">React <span class="bcount">${L.length + Q.length + P.length}</span>${autoBtn}</div>${tell}${ans}${cards}${sens}${prompts}</section>`;
}

// the reaction order, with Damage Negation as the last reaction before the roll lands
function bpRxOrder(p, dn, dnNow) {
  let h = rxOrderHTML(p);
  const sep = '<span class="muted"> → </span>',
    i = h.lastIndexOf(sep + '<span class="rxstep');
  if (!dn || i < 0) return h;
  const n = (h.match(/class="rxstep[^"]*"><b>/g) || []).length + 1;
  const tail = h.slice(i).replace('<span class="rxstep on">Accept: it lands', '<span class="rxstep">then it lands');
  return h.slice(0, i) + sep + `<span class="rxstep ${dnNow ? "on" : ""}"><b>${n}</b> Damage Negation</span>` + tail;
}
// what this character's answers to rolls against them did: the newest answers not yet dismissed (from their own log)
const BP_ANS_RE =
  /^(Accepted|Negated|Failed to contest|Dodged|Contested|Defended against|Parried|Evaded|Interrupted)\b/;
function bpAnswers(s) {
  const seen = s.ui.bpAnsSeen || 0;
  const L = (s.log || [])
    .slice(0, 25)
    .filter(l => (l.t || 0) > seen && BP_ANS_RE.test(l.title || ""))
    .slice(0, 3);
  if (!L.length) return "";
  return `<div class="bpans">${L.map(l => {
    const landed = /^(Accepted|Failed to contest)/.test(l.title);
    const plain = blPlain(l) || l.body || "";
    return `<div class="bpres ${landed ? "miss" : "hit"}"><span class="bpdot"></span><span><b>${landed ? "It landed" : "You avoided it"}</b> · ${esc(l.title)}${plain ? `<br><span class="small">${esc(plain)}</span>` : ""}</span></div>`;
  }).join(
    ""
  )}<button class="sm bpansx" data-a="bpAnsSeen" data-t="${L[0].t || 0}" title="Hide these results">Dismiss</button></div>`;
}
// ---- Act. Act / React splits the chips: Act holds the offensive and neutral actions (each coloured by the roll it makes, with
// its die), React the reaction rolls a character can make on their own (Evasion, Barrier, Escape, Struggle…; answering a roll
// made against them happens in the React cards above)
// the roll a chip makes → its colour (style.css --rk-*) and the die it rolls
const BP_RK = { ATT: "att", GRA: "gra", LEW: "lew", VIO: "vio", CUR: "cur", spell: "spl", special: "sr", sens: "sen" };
const BP_RK_NAME = {
  ATT: "Attack Roll (Combat die)",
  GRA: "Grapple Roll (Combat die)",
  LEW: "Lewd Roll (Lewd die)",
  VIO: "Violate Roll (Lewd die)",
  CUR: "Curse Roll (Lewd die)",
  spell: "Spells",
  special: "Specials",
  sens: "Sensitivity Roll (a neutral action)"
};
const bpSide = s => (s.ui.bSide === "react" || (!s.ui.bSide && bpOpen(s) === "defend") ? "react" : "act");
function bpAct(s) {
  BP_SIDE = "";
  const R = s.roll,
    open = bpOpen(s),
    dis = C.dice.disabled,
    gone = defeatGate(s) && !ruleFree() ? defeatGate(s) : "",
    side = bpSide(s);
  const offs = rollTypeOptions("off"),
    reac = rollTypeOptions("reac");
  const spells = offs.filter(([v]) => v.startsWith("SPELL:") || v.startsWith("TSPELL:")),
    specials = offs.filter(([v]) => v.startsWith("SR:"));
  const chip = (k, lab, why, die) => {
    const rk = BP_RK[k];
    return `<button class="bpchip ${rk ? "rk rk-" + rk : ""} ${open === k ? "on" : ""}" data-a="bpAct" data-k="${k}" ${why ? `disabled title="${esc(why)}"` : `title="${esc(BP_RK_NAME[k] || lab)}"`}>${rk ? '<i class="rkdot" aria-hidden="true"></i>' : ""}${esc(lab)}${die ? ` <span class="bpw">${esc(die)}</span>` : ""}</button>`;
  };
  const dz = k => (C.dice[k] ? "d" + C.dice[k] : "");
  const seg = `<span class="bseg bpside"><button class="${side === "act" ? "on" : ""}" data-a="bpSide" data-v="act" title="Offensive and neutral actions">Act</button><button class="${side === "react" ? "on" : ""}" data-a="bpSide" data-v="react" title="Reaction rolls you make yourself">React</button></span>`;
  let h;
  if (side === "react") {
    h = `<div class="bpchips">${reac
      .map(
        ([v, l]) =>
          `<button class="bpchip ${open === "defend" && R.type === v ? "on" : ""}" data-a="bpReac" data-v="${esc(v)}" ${dis.has(v) && !ruleFree() ? `disabled title="${esc(l)} is disabled by a status effect"` : ""}>${esc(l)}${dz(v) ? ` <span class="bpw">${dz(v)}</span>` : ""}</button>`
      )
      .join(
        ""
      )}</div><div class="tiny muted" style="margin-top:4px">Rolls made against you are answered in the React cards above.</div>`;
    if (open === "defend") h += bpCompose(s, open, spells, specials, reac);
  } else {
    const ab = bpAbilList();
    h = `<div class="bpchips">${BP_ACTS.filter(([k]) => offs.some(([v]) => v === k))
      .map(([k, l]) =>
        chip(k, l, gone || (dis.has(k) && !ruleFree() ? l + " is disabled by a status effect" : ""), dz(k))
      )
      .join(
        ""
      )}${spells.length ? chip("spell", "Spell…", gone) : ""}${specials.length ? chip("special", "Special…", gone) : ""}${chip("sens", "Sensitivity", "", C.dice.SEN ? "d" + C.dice.SEN : "")}${ab.length || bpStates(s).some(t => !t.status) ? chip("abil", ab.length ? "Abilities · " + ab.length : "States", gone) : ""}</div>`;
    if (open === "sens") h += bpSens(s);
    else if (open === "abil") h += bpAbil(s);
    else if (open && open !== "defend") h += bpCompose(s, open, spells, specials, reac);
  }
  return `<section class="bsec bpact"><div class="bsh bpbsh"><span>Actions</span>${seg}</div>${h}</section>`;
}
// the composer, in four steps: What (the roll), Who and where (target, aim, the figure), With (weapon, the part used) and
// Options (one fold naming what is switched on), then Roll: the roll summary (die, modifiers, range, their defence, readable
// without hovering), the cost, warnings, the Roll button and the result card
function bpCompose(s, open, spells, specials, reac) {
  const R = s.roll;
  // an open panel always holds a roll of its own kind (a roll type left over from another panel is replaced)
  const own = open === "spell" ? spells : open === "special" ? specials : open === "defend" ? reac : null;
  if (own && own.length && !own.some(([v]) => v === R.type)) R.type = own[0][0];
  if (OFFR.includes(open) && R.type !== open) R.type = open;
  const opt = (k, v, lab, on, why) =>
    `<button class="bpopt ${on ? "on" : ""}" data-a="bpSet" data-k="${k}" data-v="${esc(v)}" ${why ? `disabled title="${esc(why)}"` : ""}>${lab}</button>`;
  const step = (lab, body) =>
    body ? `<div class="bpstep">${lab ? `<div class="bpsth">${esc(lab)}</div>` : ""}${body}</div>` : "";
  let h = "";
  // 1 · What: the Spell or Special, Cast as
  let what = "";
  // on a phone a long list is a drop-down
  const pick = L => betaPhone() && L.length > 3;
  if (open === "spell" && pick(spells)) what += bpSelRow("Spell", "type", spells, R.type, "The Spell to cast");
  else if (open === "spell")
    what += bpRow("Spell", spells.map(([v, l]) => opt("type", v, esc(l), R.type === v)).join(""));
  if (open === "special" && pick(specials)) what += bpSelRow("Special", "type", specials, R.type, "The special to use");
  else if (open === "special")
    what += bpRow("Special", specials.map(([v, l]) => opt("type", v, esc(l), R.type === v)).join(""));
  if (R.type.startsWith("SPELL:"))
    what += bpRow(
      "Cast as",
      [
        ["Single", "Single-Target"],
        ["AOE", "AOE"],
        ["Omni", "Omni"]
      ]
        .map(([v, l]) => opt("spType", v, l, (R.spType || "Single") === v))
        .join("")
    );
  // Combat Spells of their own and a War Trophy's (reg/toolconv.js): whose are cast, where both can
  if (R.type.startsWith("SPELL:")) {
    const wt = tcWTPoles(s);
    if (wt.length && (R.wtPole || C.spell.some(x => !x.wtBy)))
      what += bpRow(
        "Cast by",
        opt("wtPole", "", esc(tabName(s)), !R.wtPole) +
          opt("wtPole", "1", esc(tabName(tabOf(wt[0].wtBy))) + " (War Trophy: its Mana and Damage)", !!R.wtPole)
      );
  }
  if (what) h += step("What", what);
  // 2 · Who and where
  const offensive =
    OFFR.includes(R.type) ||
    R.type.startsWith("SPELL:") ||
    R.type.startsWith("TSPELL:") ||
    (R.type.startsWith("SR:") && rollKind(R.type) !== "reac");
  if (offensive) h += step("", bpTargets(s));
  // 3 · With: the weapon and the part used (defaults: an unbound limb holding a weapon, unless chosen here)
  bpDefaults(s);
  let wth = "";
  if (cxpRollAs() === "ATT") {
    const W = s.items.filter(i => i.eq && !i.dropped && itemIs(i, "weapon") && heldReady(i) && !adUnwilling(s));
    if (W.length)
      wth += bpSelRow(
        "Weapon",
        "weapon",
        [["", "Unarmed / all EPD"]].concat(W.map(i => [i.id, i.label || itemName(i)])),
        R.weapon || "",
        "The weapon you attack with"
      );
  }
  if (R.type === "CUR") {
    const W = s.items.filter(i => i.eq && !i.dropped && BYKEY[i.key]);
    if (W.length)
      wth += bpSelRow(
        "Curse with",
        "curseItem",
        [["", "No item"]].concat(W.map(i => [i.id, i.label || itemName(i)])),
        R.curseItem || "",
        "An item the Curse Roll is made with (Fundamental Force Imbalance on it changes the roll)"
      );
  }
  if (OFFR.includes(cxpRollAs()) || R.type.startsWith("SPELL:")) {
    const U = cxpUsing((S2_PARTS.using || []).map(([v, l]) => [v, l]));
    if (U.length) wth += bpSelRow("Using", "part", U, R.part, "The part you act with");
  }
  if (wth) h += step("With", wth);
  // 4 · Options: the roll's own controls and the rarely used ones, in one fold that names what is switched on
  const extra = S2_PARTS.extra && S2_PARTS.extra.replace(/\s/g, "") ? S2_PARTS.extra : "";
  h += `<div class="bpstep bpo"><div class="bpsth ohd"><span>Options</span>${bpDiceLink(s)}</div>${bpOptions(s, extra)}</div>`;
  // Roll
  const key = ROLLS.includes(R.type) ? R.type : R.type.startsWith("SPELL:") ? "ATT" : null;
  const srD = (curSR() || {}).dice, // a special roll with dice of its own
    srN = typeof srD === "function" ? srD() : srD;
  const dice = srN ? "d" + srN : key && C.dice[key] ? "d" + C.dice[key] : "";
  const T = offensive ? rollTargets() : [];
  const tName =
    T.length === 1
      ? tabName(T[0]) +
        (R.vsAim === "cloth" && !["LEW", "VIO"].includes(R.type)
          ? R.vsClothPart
            ? "'s " + R.vsClothPart + " clothing"
            : ""
          : R.vsAim === "item" && aimItemName(T[0]) && !["LEW", "VIO"].includes(R.type)
            ? "'s " + aimItemName(T[0])
            : R.vsPart && !["LEW", "VIO"].includes(R.type)
              ? "'s " + R.vsPart
              : R.type === "LEW" || R.type === "VIO"
                ? " · " + (ZONENAME[R.vsZone || "P"] || "")
                : "")
      : T.length > 1
        ? T.length + " targets"
        : "";
  const look = rollLook(s); // what stops it (rollgate.js)
  const lab = (rollTypeOptions().find(([v]) => v === R.type) || [, RNAME[R.type] || "Roll"])[1];
  const ovr = R.override && R.ovr ? "d" + R.ovr : dice;
  const fireAttr = tip =>
    look.off
      ? ` disabled title="${esc(stopTxt((ruleFree() && look.L.find(x => x.hard)) || look.L[0]))}"`
      : look.free
        ? ' title="A rule prevents this: it is rolled anyway (Automation: Allow rolls a rule would prevent)"'
        : tip
          ? ` title="${esc(tip)}"`
          : "";
  const roll = `${S2_PARTS.notes ? `<div class="bpnotes">${S2_PARTS.notes}</div>` : ""}
   ${look.L.map(x => `<div class="badline small">✕ ${esc(stopTxt(x))}</div>`).join("")}${bpNearHTML(s, look, T)}${look.may.map(x => `<div class="warnline small">${esc(x)}</div>`).join("")}${S2_PARTS.warn ? `<div class="bpwarn small">${S2_PARTS.warn}</div>` : ""}
   <div class="bpbar2"><div class="obar">${S2_PARTS.noRoll ? '<span class="small muted">No roll needed</span>' : optPeek(s, () => bpSummary(s, offensive, T))}<span class="r">${optPeek(s, rollCostPreview)}${offRollChip()}</span></div>${
     S2_PARTS.noRoll
       ? `<button class="bpfire${look.free ? " anyway" : ""}" data-a="rollCombat"${fireAttr("No roll needed: spends the cost and applies the effect")}>${look.free ? "Cast anyway: " : "Cast "}${esc(lab.replace(/ \(.*\)$/, ""))}${tName ? " → " + esc(tName) : ""}</button>`
       : `<button class="bpfire${look.free ? " anyway" : ""}" data-a="rollCombat"${fireAttr("")}>${look.free ? "Roll anyway: " : "Roll "}${esc(lab.replace(/ \(.*\)$/, ""))}${ovr ? " " + ovr : ""}${tName ? " → " + esc(tName) : ""}</button>`
   }</div>${R.type === "CUR" ? `<div class="bpbtns" style="margin-top:6px"><button class="sm" data-a="bpAddCurse" title="Open Blessings & Curses on ${esc(T.length === 1 ? tabName(T[0]) : tabName(s))}'s Build page to place the Curse">Add a curse${T.length === 1 ? " to " + esc(tabName(T[0])) : ""} ▸</button></div>` : ""}${S2_PARTS.vigil ? `<div class="bpbtns" style="margin-top:6px">${S2_PARTS.vigil}</div>` : ""}${bpResult(s, "c")}`;
  h += step("", roll);
  return `<div class="bpcomp" style="--rkc:${bpRkVar(R.type)}">${h}</div>`;
}
// out of range: Move Near the first target that is, from here (its AP and rules are the Positions panel's)
const bpFarOf = (s, T) => T.find(t => t !== s && groupOf(t) && rangeBetween(s, t) !== "Near");
function bpNearHTML(s, look, T) {
  const t = look.L.some(x => /can't reach|only reach Near/.test(x.t)) && bpFarOf(s, T);
  if (!t) return "";
  const from = rangeBetween(s, t),
    c0 = MOVE_COST[from + ">Near"] || 1,
    c = Math.max(0, regReduce("moveCost", s, c0, from, "Near") - (s.cur.inBattle ? windAP(s) : 0));
  return `<div class="bpnear"><button class="sm" data-a="bpNear">Move Near ${esc(tabName(t))} (${c} AP)</button></div>`;
}
// a roll type's colour variable (style.css --rk-*), for the composer's and React cards' edge
function bpRkVar(t) {
  t = String(t || "");
  const k =
    BP_RK[t] ||
    (t.startsWith("SPELL") || t.startsWith("TSPELL") ? "spl" : t.startsWith("SR:") ? "sr" : t === "SEN" ? "sen" : "");
  return k ? "var(--rk-" + k + ")" : "var(--line)";
}
// Options: the roll's own choices and its other controls, laid out the same way whatever they come from (bpOptLayout): switches as
// tiles, several switches of one thing as small buttons, lists and numbers as labelled rows, then Actions / Situational / Corruption
const BP_DICE = [4, 6, 8, 10, 12, 20, 25, 30, 50, 100];
function bpOptions(s, extra) {
  return (
    bpOptLayout(optOwn(s) + (extra || ""), s) +
    bpNums(s) +
    bpDiceBox(s) +
    (S2_PARTS.manual ? `<div class="bpx">${S2_PARTS.manual}</div>` : "")
  );
}
// a control's own label, "" for a blank one
const opHead = el => {
  const l = [...el.children].find(x => x.tagName === "LABEL" && !x.querySelector("input,select"));
  return l ? l.textContent.replace(/\u00a0/g, " ").trim() : "";
};
// "Quick Strike (Undodgeable, damage ½)" → its name and what it does
const opSplit = t => {
  const m = /^(.+?)\s*\((.+)\)$/.exec(t) || /^([^:]{3,28}):\s+(.+)$/.exec(t);
  return m ? [m[1], m[2]] : [t, ""];
};
function opTileHTML(lab, head) {
  const inp = lab.querySelector("input");
  inp.classList.add("kitno");
  const t = lab.textContent.replace(/\s+/g, " ").trim(),
    [n, sub] = head ? [head, t] : opSplit(t);
  return `<label class="otile"${lab.title ? ` title="${esc(lab.title)}"` : ""}>${inp.outerHTML}<b>${esc(n)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</label>`;
}
// several switches under one heading: small buttons; more than six fold behind the heading, which names the ones that are on
function opChips(head, labs, s, why) {
  const limb = l => /^[LR] (Upper|Lower) (Arm|Leg)/.test(l.textContent.trim()),
    chip = l => {
      l.querySelector("input").classList.add("kitno");
      return `<label class="ochip"${l.title ? ` title="${esc(l.title)}"` : ""}>${l.querySelector("input").outerHTML}<span>${esc(l.textContent.replace(/\s+/g, " ").trim())}</span></label>`;
    },
    on = labs.filter(l => l.querySelector("input").hasAttribute("checked")).map(l => l.textContent.trim()),
    A = labs.filter(l => !limb(l)),
    B = labs.filter(limb),
    body = `<div class="och">${A.map(chip).join("")}</div>${B.length ? `<div class="och limbs">${B.map(chip).join("")}</div>` : ""}`,
    name = head.replace(/\s*\(\d+(\/\d+)?\).*$/, ""),
    n = /\((\d+)\/(\d+)\)(.*)$/.exec(head);
  if (labs.length <= 6)
    return `<div class="og">${name ? `<div class="ogl"><b>${esc(name)}</b><span>${esc(n ? n[1] + " of " + n[2] + n[3] : why || "")}</span></div>` : ""}${body}</div>`;
  const open = !!(s.ui.bpFold || {})[name];
  return `<div class="og"><button class="ofold" data-a="bpFold" data-k="${esc(name)}" aria-expanded="${open}"><b>${esc(name || "Choose")} (${on.length})</b><span>${esc(open ? "Close" : on.length ? on.join(", ") : "none")} ${open ? "▴" : "▾"}</span></button>${open ? body : ""}</div>`;
}
const opRow = (lab, html) => `<div class="orow"><span>${esc(lab)}</span><span class="orc">${html}</span></div>`;
function bpOptLayout(html, s) {
  const t = document.createElement("template");
  t.innerHTML = html;
  const fixed = [],
    spell = [],
    tiles = [],
    groups = [],
    rows = [],
    boxes = [],
    warn = [],
    rule = [];
  const val = c =>
    c.tagName === "SELECT"
      ? ((c.querySelector("option[selected]") || c.options[0] || {}).textContent || "").trim()
      : c.value;
  [...t.content.childNodes].forEach(el => {
    if (el.nodeType !== 1) {
      if (el.textContent.trim()) boxes.push(`<div class="oraw">${esc(el.textContent.trim())}</div>`);
      return;
    }
    if (el.matches(".obox,.og")) return void boxes.push(el.outerHTML);
    if (el.matches(".orow"))
      return void rows.push(opRow(el.firstElementChild.textContent, el.lastElementChild.outerHTML));
    const ctl = [...el.querySelectorAll("input,select,textarea,button")],
      head = el.tagName === "LABEL" ? "" : opHead(el),
      labs = [...el.querySelectorAll("label")]
        .concat(el.tagName === "LABEL" ? [el] : [])
        .filter(l => l.querySelector(":scope>input[type=checkbox]")),
      rest = ctl.filter(c => !(c.type === "checkbox" && c.closest("label")));
    if (!ctl.length) {
      if (/badline|warnline/.test(el.className)) warn.push(el.outerHTML);
      else if (head)
        rows.push(
          opRow(
            head,
            [...el.children]
              .filter(x => x.tagName !== "LABEL")
              .map(x => x.outerHTML)
              .join("")
          )
        );
      else rule.push(el.innerHTML);
      return;
    }
    // what can't be changed: words, not a greyed-out box (the Mana is in the cost beside Roll)
    if (ctl.length === 1 && ctl[0].disabled && ctl[0].type !== "checkbox") {
      if (head && head !== "Mana") {
        if (/^Spell (Tier|type)$/.test(head)) fixed.push(val(ctl[0]));
        else rows.push(opRow(head, `<span class="muted">${esc(val(ctl[0]))}</span>`));
      }
      return;
    }
    if (labs.length === 1 && !rest.length) return void tiles.push(opTileHTML(labs[0], head));
    if (labs.length > 1 && !rest.length) return void groups.push(opChips(head, labs, s));
    if (labs.length && rest.length && rest.every(c => c.tagName === "SELECT" || c.type === "number")) {
      groups.push(labs.length > 1 ? opChips(head, labs, s) : `<div class="osw">${opTileHTML(labs[0], "")}</div>`);
      rest.forEach(c =>
        rows.push(opRow(c.getAttribute("aria-label") || c.closest("label")?.textContent.trim() || "", c.outerHTML))
      );
      return;
    }
    if (rest.length === 1 && rest[0].tagName !== "BUTTON") {
      const c = rest[0],
        l =
          head ||
          (c.closest("label")
            ? [...c.closest("label").childNodes]
                .filter(n => n !== c && n.nodeType === 3)
                .map(n => n.textContent)
                .join(" ")
                .trim()
            : "") ||
          c.getAttribute("aria-label") ||
          "";
      const more = [...el.children].filter(
        x => x.tagName !== "LABEL" && x !== c && !x.contains(c) && x.textContent.trim()
      );
      // a Spell's Tier and type: the whole width, first
      if (/^Spell (Tier|type)$/.test(l)) {
        c.setAttribute("aria-label", l);
        return void spell.push(`<div class="ospell">${c.outerHTML}</div>`);
      }
      return void rows.push(opRow(l, c.outerHTML + more.map(x => x.outerHTML).join("")));
    }
    boxes.push(`<div class="oraw${head ? " obox" : ""}">${el.innerHTML}</div>`);
  });
  return (
    (fixed.length ? `<div class="ofix">${esc(fixed.join(" · "))} <span class="muted">(fixed)</span></div>` : "") +
    spell.join("") +
    (tiles.length ? `<div class="osw">${tiles.join("")}</div>` : "") +
    groups.join("") +
    rows.join("") +
    boxes.join("") +
    warn.join("") +
    (rule.length
      ? `<details class="orule"><summary>How it works</summary><div class="small muted">${rule.join("<br>")}</div></details>`
      : "")
  );
}
// Actions, Situational and Corruption side by side
function bpNums(s) {
  const R = s.roll,
    L = [],
    box = (lab, a, bind, v, lo, hi, tipTxt, foot) =>
      `<div${tipTxt ? ` title="${esc(tipTxt)}"` : ""}><span class="k">${lab}</span><span class="bpstepper"><button class="sm" data-a="${a}" data-v="-1" aria-label="Less" ${v > lo ? "" : "disabled"}>−</button>${num(bind, v, "xs", `aria-label="${esc(lab)}"${lo > -Infinity ? ` min="${lo}"` : ""}`)}<button class="sm" data-a="${a}" data-v="1" aria-label="More" ${v < hi ? "" : "disabled"}>+</button></span>${foot ? `<span class="tiny muted">${foot}</span>` : ""}</div>`;
  if (cmbOK(s)) {
    const c = cmbN(s);
    L.push(
      box(
        "Actions",
        "bpActs",
        "roll.acts",
        c,
        1,
        20,
        "Condense several of the same Action (same target, body part and zone) into one roll: AP × Actions; Mana, SP, uses and extras once; one roll towards the limit",
        c > 1 ? esc(cmbText(cmbKey(s), c)) : ""
      )
    );
  }
  if (!S2_PARTS.noRoll) L.push(box("Situational ±", "bpSit", "roll.sit", +R.sit || 0, -Infinity, Infinity, "", ""));
  const cmax = Math.abs(C.corr | 0),
    left = Math.max(0, cmax - (s.cur.corrSpent | 0));
  if (s.id.type !== "Enemy" && cmax && !S2_PARTS.noRoll)
    L.push(
      box(
        `Corruption (${left})`,
        "bpCorr",
        "roll.corr",
        +R.corr | 0,
        0,
        left,
        "Spend Corruption: " + left + " of " + cmax + " left" + (C.corr < 0 ? " (negative: lowers the roll)" : ""),
        +R.corr ? (C.corr < 0 ? "−" : "+") + Math.abs(+R.corr) + " to the roll" : ""
      )
    );
  return L.length ? `<div class="onum" style="--n:${L.length}">${L.join("")}</div>` : "";
}
// the dice override and zone mods: a link in the heading (what is set shows as a removable tag), the box under the options
function bpDiceLink(s) {
  const R = s.roll,
    zl = ZONES.find(([v]) => v === R.zone2),
    op = !!s.ui.bpDice;
  if (S2_PARTS.noRoll) return "";
  return `<span class="olinks">${
    R.override && R.ovr
      ? `<span class="bptagx">Dice d${esc(R.ovr)}<button class="x" data-a="bpDie" data-v="0" title="Back to the automatic dice" aria-label="Clear the dice override">✕</button></span>`
      : ""
  }${
    R.zone2 && zl
      ? `<span class="bptagx">Zone mods: ${esc(zl[1])}<button class="x" data-a="bpSet" data-k="zone2" data-v="" title="No zone mods" aria-label="Clear zone mods">✕</button></span>`
      : ""
  }<button class="bplink" data-a="bpDiceOpen" aria-expanded="${op}">Dice and zone mods ${op ? "▴" : "▾"}</button></span>`;
}
function bpDiceBox(s) {
  const R = s.roll;
  if (!s.ui.bpDice || S2_PARTS.noRoll) return "";
  return `<div class="bpdice"><div class="bprow2"><span class="bplbl">Dice</span><span class="bpdies"><button class="bpopt ${R.override && R.ovr ? "" : "on"}" data-a="bpDie" data-v="0">Auto</button>${BP_DICE.map(n => `<button class="bpopt ${R.override && +R.ovr === n ? "on" : ""}" data-a="bpDie" data-v="${n}">d${n}</button>`).join("")}<label class="tiny muted">other d<input type="number" class="n xs" min="2" data-a="bpDieOther" data-ev="change" aria-label="Other die size" value="${R.override && R.ovr && !BP_DICE.includes(+R.ovr) ? esc(R.ovr) : ""}"></label></span></div>
     <div class="bprow2"><span class="bplbl">Zone mods</span>${sel(
       "roll.zone2",
       ZONES.map(([v, l]) => [v, v ? l : "None"]),
       R.zone2 || ""
     )}<span class="tiny muted">the modifiers you set for one zone (Details › Dice &amp; modifiers)</span></div></div>`;
}
// the choices for the rolls that answer an incoming roll
function bpRxOpts(s, contests) {
  const h = optReact(
    s,
    contests.map(([, r]) => r)
  );
  return h ? `<div class="bpo">${bpOptLayout(h, s)}</div>` : "";
}
// the options switched on for this roll, in a few words (the Options fold's heading)
function bpOptsOn(extra, s) {
  const R = s.roll,
    L = [];
  if (extra) {
    const t = document.createElement("template");
    t.innerHTML = extra;
    t.content.querySelectorAll("input[type=checkbox]").forEach(c => {
      if (!c.hasAttribute("checked") || c.disabled) return;
      const l = c.closest("label");
      const txt = l ? l.textContent.trim().replace(/\s*\(.*\)$/, "") : "";
      if (txt) L.push(txt);
    });
  }
  if (R.override && R.ovr) L.push("dice d" + R.ovr);
  if (cmbN(s) > 1) L.push("×" + cmbN(s) + " Actions");
  if (R.zone2) L.push("zone mods");
  return L;
}
// the roll summary: die, flat modifiers and multiplier, the result range, the range penalty, what each target defends with.
// Opens to every modifier and its source
function bpSummary(s, offensive, T) {
  let c;
  try {
    c = combatCalc();
  } catch (e) {
    return "";
  }
  if (!c.dice) return "";
  const R = s.roll;
  const parts = [
    `<b class="num">d${c.dice}</b>`,
    `<span>modifiers <b class="num">${sgn(c.add)}</b></span>`,
    c.f !== 1 ? `<span>multiplier <b class="num">${esc(factorTxt(c.f))}</b></span>` : "",
    `<span>result <b class="num">${c.lo}–${c.hi}</b></span>`
  ].filter(Boolean);
  let def = "";
  if (offensive && T.length) {
    const spell = R.type.startsWith("SPELL:"),
      srO = R.type.startsWith("SR:") ? curSR() : null,
      srK = srO && !srO.spell && OFFR.includes(srKey(srO)) ? srKey(srO) : null,
      key0 = OFFR.includes(R.type) ? R.type : srK;
    def = T.slice(0, 4)
      .map(x => {
        const xC = computeFor(x);
        const ch = defenseChain({ type: spell ? "SPELL" : key0 || R.type, zone: R.vsZone || "P", done: [] }, xC, x);
        return `<div class="bpdef"><b>${esc(x === s ? "You" : tabName(x))}</b> defend${x === s ? "" : "s"} with ${ch.length ? ch.map(a => a.map(k => `${esc(RNAME[k])} <span class="num">d${xC.dice[k]} ${sgn(xC.rolls[k] ? xC.rolls[k].add : 0)}</span>`).join(" or ")).join(" → ") : "nothing: it lands"}${x.id.type === "Enemy" ? ' <span class="muted">(must beat your total)</span>' : ' <span class="muted">(must reach your total)</span>'}</div>`;
      })
      .join("");
    if (T.length > 4) def += `<div class="tiny muted">and ${T.length - 4} more</div>`;
  }
  const L = c.L.map(
    m =>
      `<div class="bpsl"><span>${esc(m.src || "")}</span><b class="num">${m.op === "+" ? sgn(m.v) : m.op === "*" ? (m.v === 0 ? "=0" : "×" + m.v) : "÷" + m.v}</b></div>`
  ).join("");
  return `<details class="bpsum" ${s.ui.bpSumOpen ? "open" : ""} data-a="bpSumOpen"><summary class="bpsums">${parts.join('<span class="muted">·</span>')}</summary><div class="bpsumb">${L || '<div class="tiny muted">No modifiers.</div>'}<div class="tiny muted">${esc(Object.values(c.d.why || {}).join("; "))}</div></div></details>${c.rp ? `<div class="warnline small">${c.rp === -10 ? "Distant target: −10 to the Spell." : "Range: " + sgn(c.rp) + " to the roll."}</div>` : ""}${def}`;
}
// the Sensitivity summary: die, modifiers, range, PP multipliers; opens to every modifier
function bpSensSummary(s) {
  let c;
  try {
    c = sensCalc();
  } catch (e) {
    return "";
  }
  const L = c.L.map(
    m =>
      `<div class="bpsl"><span>${esc(m.src || "")}</span><b class="num">${m.op === "+" || !m.op ? sgn(m.v) : m.op === "*" ? "×" + m.v : "÷" + m.v}</b></div>`
  ).join("");
  const ppf = (C.pp[c.zone] || { f: 1 }).f;
  return `<details class="bpsum" ${s.ui.bpSumOpen ? "open" : ""} data-a="bpSumOpen"><summary class="bpsums"><b class="num">d${c.dice}</b><span class="muted">·</span><span>modifiers <b class="num">${sgn(c.add)}</b></span>${c.sa.factor !== 1 ? `<span class="muted">·</span><span>multiplier <b class="num">${esc(factorTxt(c.sa.factor))}</b></span>` : ""}<span class="muted">·</span><span>result <b class="num">${c.lo}–${c.hi}</b></span><span class="muted">·</span><span>PP ×${ppf}${c.pm !== 1 ? " ×" + c.pm : ""}</span></summary><div class="bpsumb">${L || '<div class="tiny muted">No modifiers.</div>'}</div></details>`;
}
// the result card: the last roll's total, and per target whether it is waiting for their reaction, landed (and what it did) or
// was avoided, read from what the target answered (their answer is written to the roller's log); opens to the math
function bpResult(s, k) {
  const r = s.ui.bpRes;
  if (!r || r.k !== k) return "";
  const last = k === "c" ? s.roll.lastC : s.roll.lastS;
  if (!last || last.total !== r.total) return "";
  const rows = (r.sent || [])
    .map(x => {
      const t = tabOf(x.u);
      if (!t) return "";
      const pend = (t.incoming || []).find(p => (x.ids || []).includes(p.id));
      if (pend)
        return `<div class="bpres wait"><span class="bpdot"></span><span><b>${esc(x.name)}</b> hasn't answered yet${pend.tried && pend.tried.length ? ` (failed ${esc(pend.tried.join(", "))})` : ""}${tableOf().mode === "players" && !t.ctl ? ": Send, and they answer on their sheet" : ""}.</span></div>`;
      const ans = (s.log || []).filter(l => (l.t || 0) >= r.t && (l.title || "").startsWith("vs " + x.name + ":"));
      const msg = ans.length ? ans[0].body || "" : "";
      if (!msg)
        return x.ids && x.ids.length
          ? `<div class="bpres"><span class="bpdot"></span><span><b>${esc(x.name)}</b> answered (see the Combat Log).</span></div>`
          : `<div class="bpres"><span class="bpdot"></span><span>Not sent to <b>${esc(x.name)}</b> (immune or blocked: see the Combat Log).</span></div>`;
      const landed = /^Accepted/.test(msg),
        avoided = !landed && /negated|Negated|Dodged|Evaded|Parried|Redirected/.test(msg);
      return `<div class="bpres ${landed ? "hit" : avoided ? "miss" : ""}"><span class="bpdot"></span><span><b>${esc(x.name)}</b>: ${landed ? "<b>landed</b>" : avoided ? "<b>avoided</b>" : ""} ${esc(msg.replace(/^Accepted:\s*/, ""))}</span></div>`;
    })
    .join("");
  const own =
    k === "s"
      ? (s.log || []).find(l => (l.t || 0) >= r.t && /Sensitivity|Orgasm|Moan|Climax/.test(l.title || ""))
      : null;
  const hit = /bpres hit/.test(rows),
    miss = !hit && /bpres miss/.test(rows);
  return `<div class="bprcard ${hit ? "hit" : miss ? "miss" : ""}"><div class="bprtop"><span class="num bprt">${last.total}</span><span><b>${esc(r.label || (k === "s" ? "Sensitivity" : "Roll"))}</b>${last.top ? ` <span class="bptag warn">top 20%</span>` : ""}${last.bot ? ` <span class="bptag">bottom 20%</span>` : ""}${k === "c" && last.dmg ? `<br><span class="small">${last.dmg} damage if it lands</span>` : ""}${own ? `<br><span class="small">${esc(own.title)}${own.body ? ": " + esc(own.body) : ""}</span>` : ""}</span>${k === "c" ? rerollBtn(s, "bprr") : ""}</div>${rows}<details class="bplast"><summary class="muted small">show the math</summary><div class="calc small">${esc(last.calc || "")}</div></details></div>`;
}
const bpRow = (lab, inner) => `<div class="bplbl">${esc(lab)}</div><div class="bpopts">${inner}</div>`;
// a labelled drop-down that sets one roll field (bpSel). L: [[value, label, disabled]]; an unset value shows "Choose…"
// the composer's defaults (v0.7.38.0), until the player picks: the weapon is one held in an unbound limb with HP, and the part used
// is that limb (else the first such arm, else any usable part); a part that becomes Bound or drops to 0 HP is replaced
function bpDefaults(s) {
  const R = s.roll;
  const okPart = p => !!p && !s.bound[p] && (!C.parts.some(x => x.n === p) || C.hpOf(p) > 0);
  const W = s.items.filter(i => i.eq && !i.dropped && itemIs(i, "weapon") && heldReady(i) && !adUnwilling(s));
  const Wok = W.filter(i => okPart(i.slot));
  if (cxpRollAs() === "ATT" && !R.weaponPick && Wok.length && !Wok.some(i => i.id === R.weapon)) R.weapon = Wok[0].id;
  const U = cxpUsing((S2_PARTS.using || []).map(([v, l]) => [v, l])).map(([v]) => v);
  if (!U.length) return;
  const bad = !U.includes(R.part) || !okPart(R.part);
  if (R.partPick && !bad) return;
  const held = (W.find(i => i.id === R.weapon && okPart(i.slot)) || Wok[0] || {}).slot;
  const pick = (held && U.includes(held) && held) || U.find(p => /Arm/.test(p) && okPart(p)) || U.find(okPart);
  if (pick && pick !== R.part) R.part = pick;
  if (bad) R.partPick = 0;
}
// the target's default (v0.7.38.0): the last one picked, else someone on an opposing team (at random, then kept), unless the player
// chose "Nobody". A Spell that helps its Target (spellHelps) starts on the last Ally helped, else on the caster; the two are kept apart,
// so going back to an Attack goes back to the last Opponent
const AID_SPELLS = new Set(
  (
    "Incorporeal|Armory Creation|Phantom Armor|Teleportation|Lucky|Fixed|Hope|Fate Defiance|Levitation|Flight|Accelerate|Haste|" +
    "Shadow Puppetry|Darkness Dive|False Doll|Invisibility|Unseen Danger|Doppelganger|Don’t Feel A Thing|Detox|Clot|Empower|Heal|Revive|" +
    "Auto-Revive|Slow Heal|Soothing Aura|Cleanse|Purify|Stillness|Purge|Exonerate|Contraceptive Magic|Innocence|Living Item|Animate Object|" +
    "Ideal Self|Fashionista|Item Shift|Material Alteration|Weapon Alteration|Perfect Fit|Forge|Replicate|Enhancement|Embiggen|Invigorate|" +
    "True Doll|False Shapeshifter|Pasteurization|Inter-Dimensional Storage"
  ).split("|")
);
const AID_OTHERS = new Set(["Heart Knight", "Wordless Connection"]); // for somebody else: never the caster
const spellHelps = ts => !!ts && (AID_SPELLS.has(ts.name) || AID_OTHERS.has(ts.name));
const vsKind = s => (spellHelps(curTraitSpell()) ? "help" : "foe");
function vsNote(s) {
  const t = tabOf(s.roll.vs);
  if (!t) return;
  s.ui.vsWas = s.roll.vs;
  if (vsKind(s) === "foe") s.ui.lastVs = s.roll.vs;
  else if (t === s || isAlly(t, s)) s.ui.lastAlly = s.roll.vs;
}
function bpTargetDefault(s) {
  const R = s.roll,
    kind = vsKind(s),
    was = s.ui.vsKind || "foe";
  const ok = t => t && t !== s && !t.status.some(x => x.name === "Hidden");
  if (kind !== was) {
    // a target something else set since (a counter, a question's button) stays
    if (R.vs === (s.ui.vsWas ?? R.vs) && !(R.counter && R.vs === R.counter.vs)) R.vs = "";
    (s.ui.vsNo = s.ui.vsNo || {})[was] = R.vsNone ? 1 : 0;
    R.vsNone = s.ui.vsNo[kind] ? 1 : 0;
    s.ui.vsKind = kind;
  }
  if (!(R.vs && tabOf(R.vs)) && !R.vsNone && kind === "help") {
    const others = AID_OTHERS.has(curTraitSpell().name),
      last = tabOf(s.ui.lastAlly),
      t =
        last && !(others && last === s) && (last === s || isAlly(last, s))
          ? last
          : others
            ? TABS.find(x => x !== s && isAlly(x, s))
            : s;
    R.vs = t ? TAB_ID(t) : "";
  }
  s.ui.vsWas = R.vs;
  if (R.vs && tabOf(R.vs)) return vsNote(s);
  if (kind === "help") return;
  if (R.vsNone) return;
  const last = tabOf(s.ui.lastVs);
  if (ok(last)) R.vs = TAB_ID(last);
  else {
    const O = TABS.filter(t => ok(t) && !isAlly(t, s));
    if (!O.length) return;
    R.vs = TAB_ID(O[Math.floor(Math.random() * O.length)]);
  }
  s.ui.vsWas = R.vs;
  s.ui.lastVs = R.vs;
}
function bpSelRow(lab, k, L, cur, title, pre, cls, sty) {
  const has = L.some(([v]) => v === cur);
  return `<label class="bpsel nokit ${cls || ""}" ${sty ? `style="${sty}"` : ""}><span class="bplbl">${esc(lab)}</span><span class="bpselw">${pre || ""}<select data-a="bpSel" data-ev="change" data-k="${k}" title="${esc(title || lab)}">${has ? "" : '<option value="" selected>Choose…</option>'}${L.map(([v, l, off]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""} ${off ? "disabled" : ""}>${esc(l)}</option>`).join("")}</select></span></label>`;
}
// the target, then their body parts as status chips (Lewd and Violate: their Zones)
// who the roll is aimed at: a drop-down like the others, whose rows show each character's HP bar (a browser's own list can't)
function bpTargetPick(s, selfOK) {
  const cur = s.roll.vs || "",
    L = (selfOK ? [s] : []).concat(TABS.filter(t => t !== s)),
    on = L.find(t => TAB_ID(t) === cur);
  const face = t => {
    const tC = computeFor(t),
      mb = tC.parts.find(p => p.n === "Main Body") || tC.parts[0],
      hp = mb ? tC.hpOf(mb.n) : 0,
      mx = mb ? tC.maxOf(mb.n) : 0,
      hid = t.status.some(x => x.name === "Hidden"),
      rg = [t === s ? "" : rangeBetween(s, t), hid ? "Hidden" : "", downState(t, tC) === "def" ? "Defeated" : ""]
        .filter(Boolean)
        .join(" · ");
    return {
      hid,
      h: `<span class="bptn"><b>${esc(t === s ? "Yourself" : tabName(t))}</b><span>${esc(rg)}</span><span class="num">${hp}/${mx} HP</span></span><span class="bphp"><i style="width:${mx ? Math.max(0, Math.min(100, (hp / mx) * 100)) : 0}%"></i></span>`
    };
  };
  const none = '<span class="bptn"><b>Nobody</b><span>aim by hand</span></span>';
  const row = (v, h, col, dis) =>
    `<button class="${v === cur ? "on" : ""}" role="option" aria-selected="${v === cur}" ${col ? `style="--tc:${col}"` : ""} data-a="bpVs" data-v="${esc(v)}" ${dis ? "disabled" : ""}>${h}</button>`;
  return `<div class="bptp"><span class="bplbl">Target</span><details class="bptd${on ? "" : " none"}" ${on ? `style="--tc:${sideColor(sideOf(on))}"` : ""}><summary aria-label="Target">${on ? face(on).h : none}</summary><div class="bptl" role="listbox" aria-label="Target">${L.map(
    t => {
      const f = face(t);
      return row(TAB_ID(t), f.h, sideColor(sideOf(t)), f.hid);
    }
  ).join("")}${row("", none, "var(--line)")}</div></details></div>`;
}
// the open target list: a click elsewhere or Escape closes it, the arrow keys move through it
document.addEventListener("click", e => {
  document.querySelectorAll(".bptd[open]").forEach(d => d.contains(e.target) || (d.open = false));
});
document.addEventListener("keydown", e => {
  const d = document.querySelector(".bptd[open]");
  if (!d) return;
  if (e.key === "Escape") {
    d.open = false;
    d.querySelector("summary").focus();
  } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && d.contains(e.target)) {
    e.preventDefault();
    const B = [...d.querySelectorAll(".bptl button:not(:disabled)")],
      n = B.indexOf(document.activeElement);
    (B[n < 0 ? 0 : (n + (e.key === "ArrowDown" ? 1 : B.length - 1)) % B.length] || d).focus();
  }
});
function bpTargets(s) {
  const R = s.roll,
    mode = rollMode();
  const opt = (k, v, lab, on, why) =>
    `<button class="bpopt ${on ? "on" : ""}" data-a="bpSet" data-k="${k}" data-v="${esc(v)}" ${why ? `disabled title="${esc(why)}"` : ""}>${lab}</button>`;
  const tg = (b, v, l) => `<div class="bpx">${chk(b, v, l)}</div>`;
  let h = "";
  // Whirlwind Dance: an Attack into a whole group (2 AP)
  if ((R.type === "ATT" || srWhirl()) && regRule(ST, "whirlwind"))
    h += tg("roll.whirl", R.whirl, "Whirlwind Dance (AOE, 2 AP)");
  if ((mode !== "single" && rollTargets().length > 1) || partsRoll()) h += bpRow("Rolls", nRollsSel(R));
  if (mode === "omni")
    return (
      h +
      bpRow(
        "Targets",
        `<span class="small">Omni: everyone${R.omniSelf ? "" : " except " + esc(tabName(s))} (Main Body)</span>`
      ) +
      tg("roll.omniSelf", R.omniSelf, "Include yourself") +
      (aoeItemsCan() ? tg("roll.aoeItems", R.aoeItems, "Target Items (on the Main Body)") : "")
    );
  if (mode === "near")
    return (
      h + bpRow("Targets", `<span class="small">${esc(rollTargets().map(tabName).join(", ") || "nobody Near")}</span>`)
    );
  if (mode === "group" || mode === "whirl")
    return (
      h +
      bpRow(
        mode === "whirl" ? "Whirlwind Dance into" : "Group",
        ENC.groups
          .map(g =>
            opt(
              "vsGroup",
              g.id,
              esc(groupLabel(g)) +
                ` <span class="bpw">${esc(relOf(groupOf(s), g))} · ${esc(g.members.map(m => tabName(tabOf(m))).join(", "))}</span>`,
              R.vsGroup === g.id
            )
          )
          .join("")
      ) +
      (aoeItemsCan() ? tg("roll.aoeItems", R.aoeItems, "Target Items (on the Main Body)") : "")
    );
  bpTargetDefault(s);
  const selfOK = isSpellRoll() || (peUsing() && R.type !== "LEW");
  h += bpTargetPick(s, selfOK);
  const t = rollTargets()[0];
  if (!t) return h;
  const tC = computeFor(t);
  const k0 = h.length,
    framed = x => x.slice(0, k0) + bpTgtFrame(s, t, x.slice(k0));
  // a Trait Spell with no roll lands on its own
  const tsN = curTraitSpell();
  if (tsN && !tsN.key)
    return (
      h +
      `<div class="small" style="margin-top:4px">${esc(tsN.name)} lands on <b>${esc(t === s ? "yourself" : tabName(t))}</b> (no roll needed).</div>`
    );
  // Lewd and Violate: the Zone, with what covers it
  if (R.type === "LEW" || R.type === "VIO") {
    const hz = peHeldZone();
    const Z = [
      ["O", "Oral"],
      ["P", "Pussy"],
      ["A", "Ass"],
      ["CK", "Cock"],
      ["B", "Breasts"],
      ["N", "Nipples"],
      ["CT", "Clit"],
      ["NE", "Non-Erotic"]
    ]
      .concat(R.type === "LEW" ? lewdZonesOf(t) : [])
      .filter(([z]) => !zoneBlock(t, R.type, z) && (!hz || z === hz.zone))
      .filter(([z]) => bpHasZone(t, z));
    if (!Z.some(([z]) => z === R.vsZone))
      R.vsZone = Z.some(([z]) => z === "P") ? "P" : Z.some(([z]) => z === "O") ? "O" : (Z[0] || [""])[0];
    // the figure greys out and the Zones sit where they are on the body; Non-Erotic beside the heading
    const zon = R.vsZone || "P",
      za = z => `data-a="bpSet" data-k="vsZone" data-v="${z}"`,
      ne = Z.find(([z]) => z === "NE");
    h +=
      `<div class="bprow2"><span class="bplbl">Their zone</span>${ne ? `<button class="bpopt ${zon === "NE" ? "on" : ""}" ${za("NE")}>Non-Erotic</button>` : ""}</div>` +
      bpFigure(
        t,
        tC,
        tC.parts.map(p => p.n),
        { zones: Z.filter(([z]) => z !== "NE"), zon, zattr: za }
      );
    if (R.type === "LEW" && zon === "NE" && strangeSens(t))
      h += `<div class="bpx">${nePlaceSel(t, "roll.vsNe", R.vsNe)}</div>`;
    // Lewd: slip inside the clothing (more AP, no layer penalty)
    if (R.type === "LEW") {
      const sl = slipLayers(t, ZONE_PART[zon] || "");
      if (sl)
        h +=
          sl < 0
            ? `<div class="tiny muted">Armor: can't slip inside.</div>`
            : tg("roll.slip", R.slip, "Slip inside (+" + sl + " AP, no layer penalty)");
    }
    h = framed(h);
    // Violate: push a piece already inserted there deeper
    if (R.type === "VIO" && t !== s) {
      const P = peInserted(t, zon);
      if (!P.some(r => r.id === R.vsPeIn)) R.vsPeIn = "";
      if (P.length)
        h += `<div class="bpx"><div><label>Penetrate with</label>${sel("roll.vsPeIn", [["", "Own body / own item"]].concat(P.map(r => [r.id, "Their " + BYKEY[r.key].n + " (Stage " + (r.stage | 0) + ", push deeper)"])), R.vsPeIn || "")}</div></div>`;
    }
    return h;
  }
  // aim: their body (the figure) or an item they carry. Clothing and Armor are aimed through the figure: tapping a part opens
  // a pane with what covers it (each section with its outermost piece and CD); picking one aims there
  const ci = canAimCloth(),
    ii = canAimItem(t),
    dress = isDressRoll();
  const aims = dress
    ? [["cloth", "Clothing"]]
    : [["body", "Body"]].concat(ci ? [["cloth", "Clothing"]] : [], ii ? [["item", "An item they carry"]] : []);
  if (R.vsAim === "item" && !ii) R.vsAim = "body";
  if (dress) R.vsAim = "cloth";
  else if (R.vsAim === "cloth" && !ci) R.vsAim = "body";
  if (!R.vsAim) R.vsAim = "body";
  if (aims.length > 1)
    // a phone has no room for the buttons side by side: a drop-down there
    h += betaPhone()
      ? `<label class="bpsel nokit"><span class="bplbl">Aim at</span><span class="bpselw"><select data-a="bpAimMode" data-ev="change" aria-label="Aim at">${aims.map(([v, l]) => `<option value="${v}" ${R.vsAim === v ? "selected" : ""}>${l}</option>`).join("")}</select></span></label>`
      : `<div class="bprow2"><span class="bplbl">Aim at</span><span class="bseg bpaimseg">${aims
          .map(
            ([v, l]) => `<button class="${R.vsAim === v ? "on" : ""}" data-a="bpAimMode" data-v="${v}">${l}</button>`
          )
          .join("")}</span></div>`;
  if (R.vsAim === "item") return framed(h + `<div class="bpx">${itemAimControls(t)}</div>`);
  // their body parts: HP, Bound, Armored, the aim penalty
  const P = tC.parts.map(p => p.n);
  if (R.type === "GRA" && hasHair(t)) P.push("Hair");
  // a Grapple can't take the Main Body (when there is anything else): greyed with the reason
  const noMain = graRollNow() && P.length > 1;
  // the part being aimed at (with clothing, the part its section is on)
  const clothOn = R.vsAim === "cloth" ? Object.keys(BP_CLOTH).find(n => BP_CLOTH[n].includes(R.vsClothPart)) : "";
  const onPart = clothOn || R.vsPart;
  // keep the Armor piece valid for a fully armored part
  const ap = armorRollNow() && armorTarget(t, R.vsPart, R.vsArmor);
  if (ap) R.vsArmor = ap;
  const short = cp => cp.replace(/^([LR]) (Upper|Lower) (Arm|Leg)$/, "$2 $3");
  // a Restraint that takes two limbs at once: the second limb picked
  const two = R.vsAim === "body" ? peTwoLimb() : "",
    both = peTwoOk(two, R.vsPart, R.vsPart2);
  let secs = null,
    lab = two
      ? `Their body: tap a limb, then ${two === "pair" ? "the other Arm or Leg" : "a second limb"} to restrain both at once`
      : "";
  if (R.vsAim === "cloth") {
    const T = clothTargetParts(t);
    secs = T.map(cp => {
      const n = Object.keys(BP_CLOTH).find(k => BP_CLOTH[k].includes(cp)) || "Main Body";
      const c = t.simpleCloth ? null : outerPieceAt(t, cp);
      const tag = t.simpleCloth
        ? esc(simpleTop(t, cp) || "")
        : c
          ? `${esc(c.name)} · ${effCd(c, cp)}/${effMax(c, cp)}${clothDisp(c, cp) ? " · displaced" : ""}`
          : "";
      return [
        cp,
        short(cp),
        tag,
        R.vsClothPart === cp,
        `data-a="bpAimSec" data-k="cloth" data-p="${esc(n)}" data-cp="${esc(cp)}"`
      ];
    });
    lab = secs.length ? "Their clothing: tap a section" : "Nothing they wear can be hit";
  } else if (s.ui.bpCov && armorRollNow() && armorCovers(t, s.ui.bpCov)) {
    const n = s.ui.bpCov;
    secs = (ARMOR_COVER[n] || [])
      .filter(cp => armorAt(t, cp))
      .map(cp => {
        const a = armorAt(t, cp);
        return [
          cp,
          short(cp),
          `${esc(a.name)} · ${effCd(a, cp)}/${effMax(a, cp)} · DN d${armorDie(t, cp)}`,
          R.vsPart === n && R.vsArmor === cp,
          `data-a="bpAimSec" data-k="armor" data-p="${esc(n)}" data-cp="${esc(cp)}"`
        ];
      });
    lab = `The ${esc(bpName(t, n))} is fully armored: tap the Armor section the Attack lands on <button class="sm" data-a="bpCovClose">Back</button>`;
  }
  if (R.vsAim === "cloth") h += wornOverTxt(t, clothTargetParts(t));
  h +=
    (lab ? `<div class="bplbl">${lab}</div>` : "") +
    bpFigure(t, tC, P, {
      box: n => ({
        on: onPart === n || (both && R.vsPart2 === n),
        attrs: `data-a="bpAimPart" data-p="${esc(n)}"`,
        why: noMain && n === "Main Body" ? "A Grapple can't take the Main Body" : ""
      }),
      secs
    });
  // what is aimed at now
  const tgtTxt =
    R.vsAim === "cloth"
      ? (() => {
          const c = !t.simpleCloth && R.vsClothPart ? outerPieceAt(t, R.vsClothPart) : null;
          return R.vsClothPart
            ? "the clothing on the " +
                R.vsClothPart +
                (c ? " (" + c.name + ", CD " + effCd(c, R.vsClothPart) + "/" + effMax(c, R.vsClothPart) + ")" : "")
            : "nothing yet";
        })()
      : both
        ? "the " + bpName(t, R.vsPart) + " and the " + bpName(t, R.vsPart2) + " (restrained together)"
        : R.vsPart
          ? "the " +
            bpName(t, R.vsPart) +
            (ap ? " · lands on the Armor at the " + ap + " (" + armorAt(t, ap).name + ")" : "")
          : "nothing yet";
  // the Roll button names the part: said here only when there is more to it
  if (ap || both || R.vsAim === "cloth" || !R.vsPart)
    h += `<div class="bpaimnow small">Aiming at <b>${esc(tgtTxt)}</b></div>`;
  if (R.vsAim === "cloth" && dress && R.vsClothPart && !t.simpleCloth)
    h += tg("roll.vsWhole", R.vsWhole, "Whole piece");
  if (R.vsAim === "cloth") h += clothAimNote(t);
  return framed(h);
}
// the frame around whoever the roll is aimed at, so it never reads as your own Body
let BP_SIDE = ""; // the open composer's target frame, for the column beside it (bpBody)
function bpTgtFrame(s, t, inner) {
  const frame = bpTgtFrame0(s, t, inner);
  BP_SIDE = frame.replace('class="bptgt', 'class="bptgt side');
  return frame.replace('class="bptgt', 'class="bptgt in');
}
function bpTgtFrame0(s, t, inner) {
  const self = t === s;
  return `<div class="bptgt${self ? " self" : ""}" style="--tside:${sideColor(sideOf(t))}"><div class="bptgth">${t.id.img ? `<img class="bav" src="${esc(t.id.img)}" alt="">` : `<i class="dot" style="background:var(--tside)"></i>`}<span class="bptgtn"><b>${esc(self ? "Yourself" : tabName(t))}</b></span>${downState(t) === "def" ? '<span class="bdef">Defeated</span>' : ""}${self ? "" : `<span class="bpw">${esc(rangeBetween(s, t))}</span>`}</div>${inner}</div>`;
}
// Sensitivity: the Zone hit and its source, then Roll; Climax, Masturbate and Expose beside it
// the Zones a Sensitivity Roll can hit on this character
function bpSensZones(s) {
  const Z = [
    ["NE", "Non-Erotic"],
    ["O", "Oral"],
    ["B", "Breasts"],
    ["N", "Nipples"],
    ["A", "Ass"],
    ["P", "Pussy"],
    ["CT", "Clit"],
    ["CK", "Cock"]
  ];
  if (C.parts.some(p => /Tail/.test(p.n))) Z.push(["TAIL", "Tail"]);
  if (C.flags.earZone) Z.push(["EARS", "Ears"]);
  if (C.parts.some(p => p.n === "Snake Body")) Z.push(["SNAKE", "Snake Body"]);
  if (C.parts.some(p => /Tentacle/.test(p.n))) Z.push(["TENT", "Tentacle"]);
  // Keep unavailable Breast and Nipple zones out of the body figure. GK
  return Z.filter(([z]) => zoneAvailable(s, z));
}
function bpSens(s) {
  const R = s.roll,
    zone = R.zone || "P",
    Z = bpSensZones(s);
  const opt = (k, v, lab, on) =>
    `<button class="bpopt ${on ? "on" : ""}" data-a="bpSet" data-k="${k}" data-v="${esc(v)}">${lab}</button>`;
  let h =
    bpRow(
      "Zone hit",
      `<div class="bpparts">${Z.map(([z, l]) => {
        const cp = ZONE_PART[z] ? clothPenaltyFor(C, z) : null;
        return `<button class="bppart ${zone === z ? "on" : ""}" data-a="bpSet" data-k="zone" data-v="${z}"><b>${esc(l)}</b>${cp ? (cp.txt === "Exposed" ? `<span class="bptag bad">Exposed</span>` : `<span class="bptag">Covered${cp.v ? " " + cp.v : ""}</span>`) : ""}</button>`;
      }).join("")}</div>`
    ) +
    (zone === "NE" && strangeSens(s) ? `<div class="bpx">${nePlaceSel(s, "roll.nePl", R.nePl)}</div>` : "") +
    bpRow("Source", ["Lewd", "Violate", "Other / forced"].map(v => opt("src", v, v, (R.src || "Lewd") === v)).join(""));
  // clothing on the zone (Auto or by hand), the Penetration multiplier, the PP multiplier; warnings; More: dice override
  const S = S2_PARTS.sens || {};
  h += `<div class="bpx">${S.cloth || ""}${S.pen || ""}${S.mult || ""}</div>${S.warn ? `<div class="bpwarn small">${S.warn}</div>` : ""}
   <details class="bpmore" data-a="rollMore" ${s.ui.rollMore ? "open" : ""}><summary>More <span class="muted">situational · dice override</span></summary><div class="bpx">${S.more || ""}</div></details>`;
  const sens = s.cur.sensThisTurn | 0;
  h += bpSensSummary(s);
  h += `<button class="bpfire" data-a="rollSens">Roll Sensitivity ${R.sovr && R.sovrD ? "d" + R.sovrD : "d" + C.dice.SEN}</button>
   <div class="bpbtns"><button class="sm primary" data-a="climax">Climax (PP −800)</button><button class="sm" data-a="masturbate" title="1 AP in battle: a Lewd Roll on this zone (not under Armor)">Masturbate</button>${exposeButtons()}</div>
   <div class="tiny muted">Sensitivity rolls this turn: ${sens}${sens >= 2 ? " · Neutral Actions disabled if a result ≥26" : ""}${sens >= 4 ? " · Offensive Actions disabled if a result ≥51" : ""}</div>`;
  h += bpResult(s, "s");
  return `<div class="bpcomp">${h}</div>`;
}
// Abilities: one row each, with the entry's own inputs; situational toggles under them
// what Abilities lists: the entries that aren't a choice for one roll (those are in its Options)
const bpAbilList = () => abilEntries().filter(([e]) => !OPT_ONLY.includes(e.n));
// tiles for the ones that are only pressed, boxes for the ones with choices of their own, each with its lasting switches; then the
// other lasting states, what the sheet switches by itself, and the between-battles actions (folded away during a Battle)
function bpAbil(s) {
  const L = bpAbilList(),
    togs = bpStates(s),
    G = { tile: "", box: [], restTile: "", restBox: [] };
  let nRest = 0;
  L.forEach(([e, A, o]) => {
    const c = abilCost(e, A),
      once = abilOnce(e, A),
      used = abilUsed(e, A),
      why = A && A.ok ? A.ok() : "",
      on = A && A.toggle && A.toggle(),
      ui = A && A.ui ? A.ui() : "",
      rest = abilRest(e.n),
      mine = togs.filter(t => t.o === o && !t.status);
    mine.forEach(t => (t.shown = 1));
    const cost = Object.entries(c)
        .filter(([, v]) => v)
        .map(([k, v]) => v + " " + (k === "MM" ? "Mana" : k))
        .join(" + "),
      info = [cost, once ? "once per " + once : "", !A ? "apply by hand" : "", on && !mine.length ? "on" : ""]
        .filter(Boolean)
        .join(" · "),
      sub = why || (used ? "Used this " + (once || "turn") : info),
      name = esc((A && A.name) || e.n),
      btn = `data-a="useAbil" data-n="${esc(e.n)}" ${used || why ? "disabled" : ""} title="${esc(why || (used ? "Already used" : entrySummary(e)))}"`;
    const box = ui || mine.length,
      // an ability that is switched on and off by its own button (cost, uses): its states are told, not switched
      lines = A && A.toggle ? mine : [],
      tilesOf = A && A.toggle ? [] : mine,
      act = `<button class="sm primary ${on ? "on" : ""}" ${btn}>${A && A.toggle ? (on ? "Switch off" : "Switch on") : "Use"}</button>`,
      stOn = mine.filter(t => t.on),
      told = !mine.length
        ? ""
        : mine.length > 1 && !stOn.length
          ? "Off"
          : (stOn.length ? stOn : mine).map(t => opSplit(t.label)[0] + ": " + (t.on ? "On" : "Off")).join(" · "),
      // folded: one line with the cost, the states and the choices Use will take (abilPicks fills those in); the choices stay in the page
      h = !box
        ? ""
        : open =>
            `<div class="abil bpabil obox${open ? "" : " shut"}" data-n="${esc(e.n)}"><div class="abhd"><button class="abfold" data-a="bpFold" data-k="ab:${esc(e.n)}" data-was="${open ? 1 : 0}" aria-expanded="${open}"><i aria-hidden="true">${open ? "▾" : "▸"}</i><b>${name}</b><span>${esc(sub)}${open ? "" : `<em class="abpick" data-told="${esc(told)}"></em>`}</span></button>${open ? "" : act}</div>${ui ? `<div class="bpabilui">${ui}</div>` : ""}${open ? `<div class="abuse">${tilesOf.length ? `<div class="osw">${tilesOf.map(t => bpStateTile(t, 1)).join("")}</div>` : ""}${bpStateLines(lines, 1)}${act}</div>` : ""}</div>`,
      tile = `<div class="abil" data-n="${esc(e.n)}"><button class="otile ${on ? "on" : ""}" ${btn}><b>${name}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</button></div>`;
    if (rest) nRest++;
    if (box) G[rest ? "restBox" : "box"].push([e.n, h]);
    else G[rest ? "restTile" : "tile"] += tile;
  });
  // what they opened or closed is kept (ui.bpFold); else three or fewer are open
  const F = s.ui.bpFold || {},
    isOpen = (k, n) => (F[k] !== undefined ? F[k] : n <= 3),
    boxes = L => L.map(([n, h]) => h(isOpen("ab:" + n, L.length))).join(""),
    bar = (k, open, t, sum) =>
      `<button class="ofold" data-a="bpFold" data-k="${k}" data-was="${open ? 1 : 0}" aria-expanded="${open}"><b>${t}</b><span>${open ? "Close ▴" : esc(sum) + " ▾"}</span></button>`,
    onNames = L => [...new Set(L.filter(t => t.on).map(t => t.e.n))].join(", "),
    fold = (k, open, t, L, h) =>
      L.length
        ? bar(k, open, `${t} (${L.length})`, onNames(L) ? onNames(L) + " on" : "None on") + (open ? h() : "")
        : "";
  const grid = h => (h ? `<div class="osw">${h}</div>` : ""),
    states = togs.filter(t => !t.status && !t.shown),
    auto_ = togs.filter(t => t.status),
    open = F.rest !== undefined ? F.rest : !s.cur.inBattle;
  const main = grid(G.tile) + boxes(G.box),
    rest = nRest
      ? bar("rest", open, `Between battles (${nRest})`, "Open") + (open ? grid(G.restTile) + boxes(G.restBox) : "")
      : "";
  return `<div class="bpcomp bpo bpab">${main || (states.length || auto_.length || rest ? "" : '<div class="small muted">No abilities.</div>')}${fold("states", isOpen("states", states.length), "States", states, () => grid(states.map(t => bpStateTile(t)).join("")))}${fold("auto", !!F.auto, "Automatic", auto_, () => bpStateLines(auto_))}${rest}</div>`;
}
// the lasting switches of everything they have: {e, o, list, i, label, on, status, mods}
function bpStates(s) {
  const L = [];
  ["chars", "traits", "items", "bc"].forEach(list =>
    (s[list] || []).forEach((o, i) => {
      const e = BYKEY[o.key];
      if (!e || o.on === false || (list === "items" && (!o.eq || o.dropped))) return;
      entryConds(e, o, dwFor(s, e.n)).forEach(c => {
        if (togAt(e, c[0])) return;
        const u = (o.c || {})[c[0]];
        L.push({
          e,
          o,
          list,
          i,
          label: c[0],
          on: c[3] ? evalCond(c[3], C.S) && u !== false : u === undefined ? !!c[2] : !!u,
          status: TOG_STATUS.includes(e.n),
          mods: Object.keys(c[1] || {})
            .map(x => modTxt(x, c[1][x]))
            .join(", ")
        });
      });
    })
  );
  return L;
}
const bpStateLines = (L, own) =>
  L.length
    ? `<div class="astat">${L.map(t => `<div class="${t.on ? "on" : ""}" title="${esc(t.mods)}"><i aria-hidden="true"></i><span>${own ? "" : `<b>${esc(t.e.n)}</b> `}${esc(t.label)}</span><em>${t.on ? "On" : "Off"}</em></div>`).join("")}</div>`
    : "";
function bpStateTile(t, own) {
  const [n, sub] = opSplit(t.label);
  return `<label class="otile" title="${esc(t.mods)}"><input type="checkbox" class="kitno" data-a="ctog" data-ev="change" data-list="${t.list}" data-i="${t.i}" data-label="${esc(t.label)}" ${t.on ? "checked" : ""}><b>${esc(own ? n : t.e.n)}</b><span${/^d\d/.test(own ? sub : t.label) ? ' class="dl"' : ""}>${esc(own ? sub || t.mods : t.label)}</span></label>`;
}

// ---- Body figure: the body parts laid out like a mech's damage sheet: Head on top, Arms beside the Main Body, Legs below, any
// other part (Tails, Tentacles, Wings, Horns, extra Heads / Arms / Legs, the Snake Body, Hair for a Grapple) in a row under it.
// Each box: HP, the aim penalty, Armor (lowest CD), clothing layers (and how many are displaced), Bound (Roll Strength), held
// items and Pacification Equipment; every chip has a hover (data-tip; press and hold on a touch screen). Used for the target in
// the Act composer (tap a part to aim), for Lewd / Violate (the figure greys out and the zones sit where they are on the body),
// and for the character's own Body (tap a part to adjust its HP; Zones shows exposure, equipment and stages).
const BP_SLOT = {
  "Head": "g-head",
  "Left Arm": "g-la",
  "Main Body": "g-mb",
  "Right Arm": "g-ra",
  "Left Leg": "g-ll",
  "Right Leg": "g-rl"
};
// the clothing sections over each standard body part
const BP_CLOTH = {
  "Head": ["Head"],
  "Main Body": ["Shoulders", "Chest", "Stomach", "Hips", "Ass", "Genitalia"],
  "Left Arm": ["L Upper Arm", "L Lower Arm"],
  "Right Arm": ["R Upper Arm", "R Lower Arm"],
  "Left Leg": ["L Upper Leg", "L Lower Leg"],
  "Right Leg": ["R Upper Leg", "R Lower Leg"]
};
// where Pacification Equipment or an inserted item sits → its Zone; a Zone → the body part it is on
const BP_PLACE_ZONE = {
  Oral: "O",
  Mouth: "O",
  Pussy: "P",
  Ass: "A",
  Cock: "CK",
  Nipples: "N",
  Breasts: "B",
  Clit: "CT"
};
const bpZonePart = z => (z === "O" || z === "EARS" ? "Head" : ["TAIL", "TENT", "SNAKE"].includes(z) ? "" : "Main Body");
// the Zones on the figure, row by row (Non-Erotic sits beside the heading; Tail, Tentacle, Snake Body on their boxes below)
const BP_ZROWS = [
  ["g-z1", ["EARS", "O"]],
  ["g-z2", ["B", "N"]],
  ["g-z3", ["CT", "P", "CK"]],
  ["g-z4", ["A"]]
];
// the figure draws only the genitals the character has (id.genitals: Pussy, Cock or Both)
function bpHasZone(t, z) {
  const g = (t.id && t.id.genitals) || "Pussy";
  // Do not draw a selectable Breast or Nipple zone for this target. GK
  return (
    zoneAvailable(t, z) && (z === "CK" ? g === "Cock" || g === "Both" : z === "P" || z === "CT" ? g !== "Cock" : true)
  );
}
const BP_ZEXTRA = { TAIL: /Tail/, TENT: /Tentacle/, SNAKE: /^Snake Body$/ };
const bpIc = d => `<svg class="bpic" viewBox="0 0 12 12" aria-hidden="true">${d}</svg>`;
const BP_IC = {
  arm: bpIc('<path d="M6 1l4.5 1.7v3.1c0 2.8-1.9 4.7-4.5 5.7C3.4 10.5 1.5 8.6 1.5 5.8V2.7z"/>'),
  cl: bpIc('<path d="M6 1.5L11 4 6 6.5 1 4z"/><path d="M1 7l5 2.5L11 7"/>'),
  bd: bpIc(
    '<rect x="0.8" y="3.5" width="6" height="5" rx="2.5"/><rect x="5.2" y="3.5" width="6" height="5" rx="2.5"/>'
  ),
  held: bpIc('<path d="M2 10L9.5 2.5"/><path d="M7.5 2.5h2v2"/><path d="M3.5 7l1.5 1.5"/>'),
  pe: bpIc('<rect x="2" y="5.5" width="8" height="5" rx="1"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5"/>')
};
const bpName = (t, n) => (/^Tentacle/.test(n) ? tentLabel(t, n) : n);
const bpWhoName = id => {
  const w = id && tabOf(id);
  return w ? tabName(w) : "";
};
// a piece's sections among L, with their CD and whether they are displaced
// (a piece displaced as a whole says so once, before its sections)
const bpPieceSecs = (c, L) =>
  (c.displaced && c.layer !== "Armor" ? '<span class="tipwarn">displaced</span> · ' : "") +
  L.filter(cp => c.parts[cp])
    .map(
      cp =>
        `${esc(cp)} ${effCd(c, cp)}/${effMax(c, cp)}${!c.displaced && clothDisp(c, cp) ? ' <span class="tipwarn">displaced</span>' : ""}`
    )
    .join(" · ");
// clothing over sections L: {n layers, off displaced, tip} or null
function bpClothOn(t, L, title) {
  if (t.simpleCloth) {
    const S = L.map(cp => [cp, simpleTop(t, cp)]).filter(x => x[1]);
    if (!S.length) return null;
    return {
      n: new Set(S.map(x => x[1])).size,
      off: 0,
      tip: tip(
        `<h5>Clothing · ${esc(title)}</h5>${S.map(([cp, l]) => `<div>${esc(cp)}: ${esc(l)}</div>`).join("")}<div class="tiny muted">Simplified Clothing rules: no CD.</div>`
      )
    };
  }
  const P = (t.clothes || [])
    .filter(c => c.eq !== false && L.some(cp => c.parts[cp]))
    .sort((a, b) => (LAYER_RANK[b.layer] | 0) - (LAYER_RANK[a.layer] | 0));
  const live = P.filter(c => L.some(cp => c.parts[cp] && effCd(c, cp) > 0));
  if (!live.length) return null;
  const off = live.filter(c => L.some(cp => c.parts[cp] && clothDisp(c, cp))).length;
  return {
    n: live.length,
    off,
    tip: tip(
      `<h5>Clothing · ${esc(title)}</h5><div class="tiny muted">Outermost first, CD per section</div>${P.map(c => `<div><b>${esc(c.name)}</b> <span class="muted">${esc(c.layer)}</span> · ${bpPieceSecs(c, L)}</div>`).join("")}`
    )
  };
}
// what is on body part n of t: armor, clothing, binding, held items, Pacification Equipment, inserted items, statuses on it
function bpPartInfo(t, tC, n) {
  const I = { arm: null, cl: null, bd: null, items: [], fx: [] };
  const secs = ARMOR_COVER[n] || [];
  const ap = secs.map(cp => [cp, armorAt(t, cp)]).filter(x => x[1]);
  if (ap.length) {
    let die = 0;
    try {
      die = armorDie(t, ap[0][0]);
    } catch (e) {
      die = fl(armorTotal(t) / 4);
    }
    const pcs = [...new Set(ap.map(x => x[1]))];
    I.arm = {
      cd: Math.min(...ap.map(([cp, c]) => effCd(c, cp))),
      tip: tip(
        `<h5>Armor · ${esc(n)}</h5>${pcs.map(c => `<div><b>${esc(c.name)}</b> · ${bpPieceSecs(c, secs)}</div>`).join("")}<div>Damage Negation d${die}</div><div class="tiny muted">${armorCovers(t, n) ? "Covers the whole part: an Attack aimed here lands on the Armor." : "Covers only part of it."}</div>`
      )
    };
  }
  if (BP_CLOTH[n]) I.cl = bpClothOn(t, BP_CLOTH[n], n);
  if ((t.bound || {})[n]) {
    const by = (t.boundBy || {})[n],
      pe = (t.peApplied || []).find(r => r.part === n && (r.str | 0) > 0 && BYKEY[r.key]),
      str = (t.boundStr || {})[n] | 0 || (pe ? pe.str | 0 : 0);
    const who = by ? by.name || bpWhoName(by.by) : pe && pe.by ? bpWhoName(pe.by) : "";
    I.bd = {
      str,
      tip: tip(
        `<h5>Bound · ${esc(bpName(t, n))}</h5><div>${who ? `Bound by <b>${esc(who)}</b>` : "Bound"}${pe ? ` with <b>${esc(BYKEY[pe.key].n)}</b> (Pacification Equipment)` : by ? " (a hold)" : ""}.</div><div>${str ? `Roll Strength <b>${str}</b>: what an Escape is rolled against.` : "No Roll Strength set."}</div>`
      )
    };
  }
  for (const o of heldOn(t, n)) {
    const e = BYKEY[o.key] || {};
    I.items.push({
      k: "held",
      n: itemName(o),
      tip: tip(
        `<h5>${esc(itemName(o))}</h5><div>Held in the ${esc(o.slot || n)}</div>${bpOdLine(o)}<div class="tiny muted">${esc([e.n, e.g, e.s].filter(Boolean).join(" · "))}</div>`
      )
    });
  }
  for (const [z, x] of bpZoneThings(t)) if (bpZonePart(z) === n) I.items.push(x);
  for (const r of t.peApplied || []) if (r.part === n && BYKEY[r.key]) I.items.push(bpPeItem(t, r));
  I.fx = (t.status || []).filter(x => x.part === n);
  return I;
}
function bpPeItem(t, r) {
  const e = BYKEY[r.key],
    by = bpWhoName(r.by);
  return {
    k: "pe",
    n: e.n,
    off: !!r.dis,
    tip: tip(
      `<h5>${esc(e.n)}</h5><div>Pacification Equipment on the ${esc(r.part)}${by ? ", applied by " + esc(by) : ""}</div>${r.str ? `<div>Roll Strength ${r.str}</div>` : ""}${r.odMax ? `<div>Overdrive ${r.od}/${r.odMax}</div>` : ""}${r.stage ? `<div>Stage ${r.stage}</div>` : ""}${r.dis ? "<div>Switched off</div>" : ""}${r.locked ? "<div>Locked with a Special Key</div>" : ""}<div class="tiny muted" style="max-width:320px">${esc(entrySummary(e))}</div>`
    )
  };
}
// Pacification Equipment and inserted items on a Zone: [[zone, item], …]
function bpZoneThings(t) {
  const out = [];
  for (const r of t.peApplied || []) {
    const z = BP_PLACE_ZONE[r.part];
    if (z && BYKEY[r.key]) out.push([z, bpPeItem(t, r)]);
  }
  for (const o of t.items || []) {
    const e = BYKEY[o.key];
    if (!e || !o.eq || o.dropped || !itemActive(o) || !itemProps(e, o).ins) continue;
    const z = BP_PLACE_ZONE[o.slot || "Pussy"];
    if (z)
      out.push([
        z,
        {
          k: "pe",
          n: itemName(o),
          tip: tip(
            `<h5>${esc(itemName(o))}</h5><div>Inserted · ${esc(o.slot || "Pussy")}</div>${bpOdLine(o)}<div class="tiny muted">${esc(e.n)}</div>`
          )
        }
      ]);
  }
  return out;
}
// an item's Overdrive for its hover tip (the same numbers as its OD tag in Gear)
function bpOdLine(o) {
  const e = BYKEY[o.key];
  const ip = e ? itemProps(e, o) : {};
  return ip.od ? `<div>Overdrive <b>${o.od ?? ip.od}/${ip.od}</b></div>` : "";
}
const bpItemsHTML = L =>
  L.length
    ? `<span class="bpits">${L.map(x => `<span class="bpit ${x.k}${x.off ? " off" : ""}" data-tip="${x.tip}">${x.k === "pe" ? BP_IC.pe : BP_IC.held}<span>${esc(x.n)}</span></span>`).join("")}</span>`
    : "";
// a part being Violated: a hole on it is Penetrated (the Mouth on the Head; Pussy, Ass, Cock and Nipples on the Main Body)
const BP_HOLES = { Head: ["Oral"], "Main Body": ["Pussy", "Ass", "Cock", "Nipples"] };
const bpViolated = (t, n) => (BP_HOLES[n] || []).some(h => ((t.pen || {})[h] | 0) > 0);
// one part box. o: {cls, on, why (can't pick: the reason), attrs (the click), title}
function bpBox(t, tC, n, o) {
  const p = tC.parts.find(x => x.n === n),
    I = bpPartInfo(t, tC, n),
    cu = p ? tC.hpOf(n) : null,
    mx = p ? tC.maxOf(n) : null;
  const pen = p ? p.pen | 0 : 0;
  const nm = bpName(t, n);
  const chips = [
    I.arm
      ? `<span class="bpst sa" data-tip="${I.arm.tip}">${BP_IC.arm}<span class="num">${I.arm.cd}</span></span>`
      : `<span class="bpst s0" data-tip="${tip(`<h5>Armor · ${esc(nm)}</h5><div>No Armor over the ${esc(nm)}.</div>`)}">${BP_IC.arm}<span>—</span></span>`,
    BP_CLOTH[n]
      ? I.cl
        ? `<span class="bpst sc" data-tip="${I.cl.tip}">${BP_IC.cl}<span class="num">${I.cl.n}${I.cl.off ? `<span class="bpoff">·${I.cl.off}↓</span>` : ""}</span></span>`
        : `<span class="bpst sx" data-tip="${tip(`<h5>Clothing · ${esc(nm)}</h5><div>Nothing covers the ${esc(nm)}.</div>`)}">${BP_IC.cl}<span>Bare</span></span>`
      : "",
    I.bd
      ? `<span class="bpst sb" data-tip="${I.bd.tip}">${BP_IC.bd}<span class="num">${I.bd.str || "Bound"}</span></span>`
      : "",
    ...I.fx.map(
      x =>
        `<span class="bpst sf" data-tip="${tip(`<h5>${esc(x.name)}</h5><div>On the ${esc(nm)}${x.turns != null ? " · " + x.turns + " turn(s) left" : ""}</div>`)}">${esc(x.name)}</span>`
    )
  ].join("");
  // the name on its own line (narrow columns keep it whole); the aim penalty sits at the end of the HP line
  const penTxt = pen ? sgn(pen).replace("-", "−") : "±0",
    penHTML = `<span class="num bppen" data-tip="${tip(`<h5>Aim penalty · ${esc(nm)}</h5><div>${pen ? sgn(pen) : "±0"} to a roll aimed at the ${esc(nm)}.</div><div class="tiny muted">The targeting penalty for this part.</div>`)}">${penTxt}</span>`;
  const hp =
    cu === null
      ? `<span class="bphrow"><span class="bppd">no HP</span>${penHTML}</span>`
      : `<span class="bphp" data-tip="${tip(`<h5>HP · ${esc(nm)}</h5><div>${cu} of ${mx} HP${cu <= 0 ? " · at 0 HP" : ""}</div>`)}"><i style="width:${mx ? Math.max(0, Math.min(100, (cu / mx) * 100)) : 0}%"></i></span><span class="bphrow"><span class="num bphpn" data-tip="${tip(`<h5>HP · ${esc(nm)}</h5><div>${cu} of ${mx} HP${cu <= 0 ? " · at 0 HP" : ""}</div>`)}">${cu}/${mx}</span>${penHTML}</span>`;
  return `<button class="bpfp ${o.cls || ""}${o.on ? " on" : ""}${I.bd ? " bound" : ""}${cu !== null && cu <= 0 ? " down" : ""}${bpViolated(t, n) ? " violated" : ""}" ${o.why ? "disabled" : o.attrs || ""}${o.title ? ` title="${esc(o.title)}"` : ""}><b class="bpfn">${esc(nm)}</b>${hp}${o.why ? `<span class="bppd why">${esc(o.why)}</span>` : ""}<span class="bpsts">${chips}</span>${bpItemsHTML(I.items)}</button>`;
}
// a Zone button: cover, Penetration Stage, equipment on it. zi: {z, l, on, attrs}
function bpZoneBtn(t, tC, z, l, on, attrs, things) {
  const cp = ZONE_PART[z] ? clothPenaltyFor(tC, z) : null,
    hole = holeFor(z),
    stg = hole ? (t.pen || {})[hole] | 0 : 0,
    pb = hole && (t.penBy || {})[hole];
  const sec = ZONE_PART[z];
  let cover = "";
  if (cp) {
    const ct = sec ? bpClothOn(t, [sec], l) : null;
    cover =
      cp.txt === "Exposed"
        ? `<span class="bpzt bad" data-tip="${tip(`<h5>${esc(l)}</h5><div>Exposed: nothing covers it.</div>`)}">Exposed</span>`
        : `<span class="bpzt" data-tip="${ct ? ct.tip : tip(`<h5>${esc(l)}</h5><div>${esc(cp.txt)}</div>`)}">${cp.armor ? "Armor" : "Covered"}${cp.v ? " " + sgn(cp.v).replace("-", "−") : ""}</span>`;
  }
  const st = stg
    ? `<span class="bpzt warn" data-tip="${tip(`<h5>Penetration · ${esc(l)}</h5><div>Stage ${stg}${pb ? " · by " + esc(pb.name || bpWhoName(pb.by)) + (pb.with ? " (" + esc(pb.with) + ")" : "") : ""}</div>`)}">Stage ${stg}</span>`
    : "";
  const eq = things.filter(x => x[0] === z).map(x => x[1]);
  return `<button class="bpz${on ? " on" : ""}" ${attrs}><b>${esc(l)}</b>${cover || st ? `<span class="bpzts">${cover}${st}</span>` : ""}${bpItemsHTML(eq)}</button>`;
}
// clothing sections placed where they are on the figure (the cells of the six standard parts)
const BP_SEC_CELL = [
  ["g-sh", ["Head"]],
  ["g-sm", ["Shoulders", "Chest", "Stomach", "Hips", "Genitalia", "Ass"]],
  ["g-sla", ["L Upper Arm", "L Lower Arm"]],
  ["g-sra", ["R Upper Arm", "R Lower Arm"]],
  ["g-sll", ["L Upper Leg", "L Lower Leg"]],
  ["g-srl", ["R Upper Leg", "R Lower Leg"]]
];
// secs: [[section, label, tag, on, attrs]]
function bpSecOverlay(secs) {
  return BP_SEC_CELL.map(([cls, L]) => {
    const B = L.map(cp => secs.find(x => x[0] === cp)).filter(Boolean);
    return B.length
      ? `<div class="bpscell ${cls}">${B.map(([cp, lab, tag, on, attrs]) => `<button class="bpz bpzs${on ? " on" : ""}" ${attrs}><b>${esc(lab)}</b><span class="bpzt">${tag}</span></button>`).join("")}</div>`
      : "";
  }).join("");
}
// the figure. names: parts to draw; o: {box(n) → bpBox options, dim, zones: [[z, l]…], zon (selected Zone), zattr(z) → click,
// extraLabel}
function bpFigure(t, tC, names, o) {
  const std = names.filter(n => BP_SLOT[n]),
    ext = names.filter(n => !BP_SLOT[n]);
  const Z = o.zones || null,
    things = Z ? bpZoneThings(t) : [];
  const zb = ([z, l]) => bpZoneBtn(t, tC, z, l, o.zon === z, o.zattr(z), things);
  let over = "";
  const placed = new Set();
  if (Z) {
    for (const [cls, row] of BP_ZROWS) {
      const L = row.map(z => Z.find(x => x[0] === z)).filter(Boolean);
      L.forEach(x => placed.add(x[0]));
      if (L.length) over += `<div class="bpzrow ${cls}">${L.map(zb).join("")}</div>`;
    }
  }
  const box = n =>
    bpBox(
      t,
      tC,
      n,
      Object.assign({}, o.box ? o.box(n) : {}, { cls: (BP_SLOT[n] || "x") + (Z || o.secs ? " dim" : "") })
    );
  if (o.secs) over += bpSecOverlay(o.secs);
  let xrow = ext.map(n => {
    if (Z) {
      const zz = Z.find(([z]) => BP_ZEXTRA[z] && !placed.has(z) && BP_ZEXTRA[z].test(n));
      if (zz) {
        placed.add(zz[0]);
        return zb(zz);
      }
    }
    return box(n);
  });
  // a Zone left over (Ears without a Head, a Tail zone with no Tail box): after the extra parts
  if (Z) Z.filter(([z]) => z !== "NE" && !placed.has(z)).forEach(x => xrow.push(zb(x)));
  return `<div class="bpfig${Z ? " zones" : ""}${o.secs ? " secs" : ""}">${std.map(box).join("")}${over}</div>${o.after || ""}${xrow.length ? `<div class="bplbl">${esc(o.extraLabel || "Also targetable")}</div><div class="bpxrow">${xrow.join("")}</div>` : ""}`;
}
// press and hold a part's chip on a touch screen: its hover tip (the click after it is swallowed)
let BP_HOLD = 0,
  BP_HELD = false;
document.addEventListener(
  "touchstart",
  ev => {
    clearTimeout(BP_HOLD);
    const el = ev.target.closest && ev.target.closest(".bp [data-tip]");
    if (!el || !TIPS[el.dataset.tip]) return;
    const T = ev.touches[0],
      x = T.clientX,
      y = T.clientY;
    BP_HOLD = setTimeout(() => {
      BP_HELD = true;
      tipEl.innerHTML = TIPS[el.dataset.tip];
      tipEl.style.display = "block";
      const w = tipEl.offsetWidth,
        h = tipEl.offsetHeight;
      tipEl.style.left = Math.max(4, Math.min(innerWidth - w - 4, x - w / 2)) + "px";
      tipEl.style.top = Math.max(4, y - h - 16) + "px";
    }, 450);
  },
  { passive: true }
);
document.addEventListener("touchend", () => clearTimeout(BP_HOLD), { passive: true });
document.addEventListener("touchmove", () => clearTimeout(BP_HOLD), { passive: true });
document.addEventListener(
  "click",
  ev => {
    if (!BP_HELD) return;
    BP_HELD = false;
    tipEl.style.display = "none";
    ev.stopPropagation();
    ev.preventDefault();
  },
  true
);

// ---- the column's Details tabs, under the Body figure: what the classic Combat Dashboard held. Each tab uses the same fields
// and actions as the dashboard (bound.<part>, boundStr.<part>, escBound, damagePart, rollDN, the Effects panel, pen.<hole>,
// the clothing rows, trackers, the reference tables, the forms and Mech cards)
const BP_DET = [
  ["status", "Effects"],
  ["bc", "Curses & Blessings"],
  ["bind", "HP & binding"],
  ["pen", "Penetration"],
  ["cloth", "Clothing"],
  ["track", "Trackers"],
  ["items", "Items"],
  ["ref", "Dice & modifiers"],
  ["forms", "Forms & Mech"]
];
// their Curses and Blessings in play: where each is, what sets it off, its state, and its own buttons (the same as on the Build page)
function bpBcBody(s) {
  return (
    blessUI(s) +
    s.bc
      .map((o, i) => {
        const e = BYKEY[o.key];
        if (!e) return "";
        const curse = e.b === "Curse";
        return `<div class="bxsect bpbc${o.dis ? " off" : ""}"><div class="bpbch"><b>${esc(e.n)}</b> <span class="tiny muted">${curse ? "Lewd Curse" : "Chaste Blessing"} · ${esc(o.loc || "Stomach")} · Strength ${curse ? o.str | 0 : bStr(o) + "/" + (o.str | 0)}${o.dis ? " · Disabled" : ""}</span></div>${bwBcWhen(e)}${bcRowHTML(i, o, e)}</div>`;
      })
      .join("")
  );
}
function bpDetails(s) {
  const k = s.ui.bDet || "";
  const forms = bfForms(),
    mech = bfMech();
  const L = BP_DET.filter(([v]) => (v !== "forms" || forms || mech) && (v !== "bc" || s.bc.length || blessUI(s)));
  // what each tab holds right now, as a count on it
  const cnt = {
    status: s.status.length + s.temps.length,
    bc: s.bc.length,
    bind: C.parts.filter(p => s.bound[p.n]).length + (s.bound.Hair ? 1 : 0),
    pen: Object.values(s.pen || {}).filter(Boolean).length,
    items: s.items.length,
    cloth: s.clothes.filter(c => c.displaced || Object.values(c.parts).some(x => x.disp)).length
  };
  const tabs = L.map(
    ([v, l]) =>
      `<button class="${k === v ? "on" : ""}" data-a="bpDet" data-v="${v}" aria-expanded="${k === v}">${l}${cnt[v] ? `<span class="bpdn">${cnt[v]}</span>` : ""}</button>`
  ).join("");
  let body = "";
  // the same pieces as the Sheet's Body & Pleasure and Gear pages, so a column and the sheet look and work alike
  if (k === "status") body = bxEffectsBody() + zeroHpNotes();
  else if (k === "bc") body = bpBcBody(s);
  else if (k === "bind") {
    const helper = boundCalcHTML();
    body = `<div class="bxlist">${bxAlloc()}${bxPartRows()}${zeroHpNotes()}${bxHit()}${helper ? `<details class="bxmore"><summary>Roll Strength helper</summary>${helper}</details>` : ""}</div>`;
  } else if (k === "pen") body = bxPenBody();
  else if (k === "cloth")
    body = `<div class="bpdhead"><span class="tiny muted">${s.clothes.length} piece${s.clothes.length === 1 ? "" : "s"} · tap one for its CD by part and displacing</span><button class="sm" data-a="repairAllCloth">Repair all</button><button class="bplink" data-a="bpGoSheet" data-v="gear">Coverage and adding ▸</button></div>${s.clothes.map((c, i) => bgClothRow(c, i)).join("") || `<div class="small muted">No clothing: Nude.</div>`}`;
  else if (k === "track") {
    const tp = telepathyHTML(true);
    const t = [
      bxTrackersBody(),
      tp ? `<div class="bxsect"><div class="bplbl">Telepathy</div>${tp}</div>` : "",
      bxCountersBody()
    ]
      .filter(Boolean)
      .join("");
    body = t || `<div class="small muted">No trackers.</div>`;
  } else if (k === "items") body = bpItemsTab(s);
  else if (k === "ref") body = bpRefSummary();
  else if (k === "forms") body = forms + mech;
  return `<div class="bpdet"><div class="bpdtabs" role="tablist" aria-label="Details">${tabs}</div>${body ? `<div class="bpdbody">${body}</div>` : ""}</div>`;
}
// the Items tab: every item by where it is (the Gear rows, so Equip / Use / Drop work here too), then items in reach on the ground
function bpItemsTab(s) {
  const G = [
    ["Equipped", o => o.eq && !o.dropped && !o.stored],
    ["Carried", o => !o.eq && !o.dropped && !o.stored],
    ["Stored", o => o.stored && !o.dropped],
    ["Dropped", o => o.dropped]
  ];
  const over = C.weight > C.stats.WC;
  const gem = hostGemRow(),
    pile = pileReachHTML();
  const groups = G.map(([lab, f]) => {
    const L = s.items.map((o, i) => [o, i]).filter(([o]) => BYKEY[o.key] && f(o));
    return L.length
      ? `<div class="bplbl">${lab} · ${L.length}</div>${L.map(([o, i]) => bgItemRow(o, i)).join("")}`
      : "";
  }).join("");
  return `<div class="bpdhead"><span class="tiny ${over ? "warnline" : "muted"}">weight ${C.weight} / ${C.stats.WC}${over ? " · over capacity" : ""}</span><button class="bplink" data-a="bpGoSheet" data-v="gear">Add and manage in Gear ▸</button></div>${gem ? `<div class="bgrow bgplain">${gem}</div>` : ""}${groups || `<div class="small muted">No items.</div>`}${pile ? `<div class="bxclassic">${pile}</div>` : ""}`;
}
// Dice & modifiers at a glance: each roll's die and modifier total (hover a total for its sources), damage, Damage Negation;
// the full tables (with the manual modifier fields) open below or on the Sheet
function bpRefSummary() {
  const d = C.dice,
    s = C.stats;
  const K = ["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"].concat(d.BAR ? ["BAR"] : []);
  const tiles = K.map(r => {
    const R = C.rolls[r],
      off = d.disabled.has(r) || !d[r];
    return `<div class="bprt${off ? " off" : ""}"><span class="bprtk">${esc(RNAME[r])}</span><b class="num">${off ? "✕" : "d" + d[r]}</b><span class="num bprtm">${
      R
        ? modSpan(
            R.add,
            R.list.filter(c => c.op === "+"),
            RNAME[r]
          )
        : ""
    }</span></div>`;
  }).join("");
  const pdF = C.pdFactor;
  const dmg = [
    ["Physical Attack", fl((s.BPD + s.EPD) * pdF), "BPD " + s.BPD + " + EPD " + s.EPD + (pdF !== 1 ? " × " + pdF : "")],
    ["Spell Damage", sgn(s.SD), "added to Combat Spells"]
  ]
    .concat(s.DNEG ? [["Damage Negation", "d" + s.DNEG, ""]] : [])
    .map(
      ([k, v, t]) =>
        `<div class="bprt"><span class="bprtk">${k}</span><b class="num">${v}</b><span class="tiny muted">${esc(t)}</span></div>`
    )
    .join("");
  const notes = Object.values(d.why || {});
  return `<div class="bprts">${tiles}<div class="bprt"><span class="bprtk">Sensitivity</span><b class="num">d${d.SEN}</b><span class="num bprtm">${modSpan(
    C.sen.SEN.add,
    C.sen.SEN.list.filter(c => c.op === "+"),
    "Sensitivity",
    { invert: true }
  )}</span></div></div>
   <div class="bplbl">Damage</div><div class="bprts">${dmg}</div>
   ${notes.length ? `<div class="tiny muted">${notes.map(esc).join(" · ")}</div>` : ""}
   <details class="bxmore"><summary>All tables and manual modifiers</summary><div class="bxclassic">${refTabs(s3RefHTML())}</div></details>`;
}
// Binding & damage: each part's Bound tick, Bound Roll Strength and Escape; Hair; the Bound Roll Strength helper; a hit or heal
// by hand; Damage Negation
function bpBindHTML(s) {
  const rows = C.parts
    .filter(p => p.n !== "Main Body")
    .map(p => {
      const b = !!s.bound[p.n],
        by = (s.boundBy || {})[p.n],
        R = peActive().filter(r => r.part === p.n && BYKEY[r.key].s === "Restraints");
      return `<div class="bpbrow ${b ? "on" : ""}"><span class="bpbn">${chk("bound." + p.n, b, bpName(s, p.n))}</span>${R.map(r => `<span class="bptag">${esc(BYKEY[r.key].n)} ${r.str | 0}</span>`).join("")}${b ? `${by ? `<span class="tiny muted">by ${esc(by.name)}</span>` : ""}<span class="bpbs">${num("boundStr." + p.n, (s.boundStr || {})[p.n] ?? "", "s", 'placeholder="str" title="Bound Roll Strength: Escape Rolls for this limb must reach this"')}<button class="sm" data-a="escBound" data-p="${esc(p.n)}"${escBtnAttr(s, p.n)}>Escape</button></span>` : ""}</div>`;
    })
    .join("");
  const hair = hasHair(s)
    ? `<div class="bpbrow ${s.bound.Hair ? "on" : ""}"><span class="bpbn">${chk("bound.Hair", s.bound.Hair, "Hair")}</span>${s.bound.Hair && s.boundStr && s.boundStr.Hair ? `<span class="tiny muted">Roll Strength ${s.boundStr.Hair}${s.boundBy && s.boundBy.Hair ? " · by " + esc(s.boundBy.Hair.name) : ""}</span>` : ""}</div>`
    : "";
  return `<div class="bplbl">Bound</div>${rows}${hair}${boundCalcHTML()}
   <div class="bplbl">A hit or heal by hand</div><div class="bpbtns">${sel(
     "",
     C.parts.map(p => p.n),
     "Main Body",
     'id="dmgPart" style="width:auto" aria-label="Body part"'
   )}<input type="number" class="n s" id="dmgAmt" placeholder="amount" aria-label="Amount"><button class="sm" data-a="damagePart">Damage</button><button class="sm" data-a="healPart">Heal</button></div>
   ${C.stats.DNEG ? `<div class="bpbtns" style="margin-top:6px"><span class="small muted">Damage Negation d${C.stats.DNEG}</span><button class="sm" data-a="rollDN">Roll Damage Negation</button></div>` : ""}`;
}
// ---- Body: the character's own figure (tap a part to adjust its HP) or their Zones; statuses, effects, turn buttons
function bpBody(s) {
  const zv = s.ui.bFig === "zones";
  const seg = `<span class="bseg bpfseg"><button class="${zv ? "" : "on"}" data-a="bpFig" data-v="body">Body</button><button class="${zv ? "on" : ""}" data-a="bpFig" data-v="zones">Zones</button></span>`;
  const st = (s.status || [])
    .filter(x => !x.part)
    .map(
      x =>
        `<span class="bptag ${/Defeated|Broken|Stun/.test(x.name) ? "bad" : ""}">${esc(x.name)}${x.turns != null ? " · " + x.turns : ""}</span>`
    )
    .join("");
  const fx = (s.temps || [])
    .map(
      x =>
        `<span class="bptag" title="${esc(x.src || "")}">${esc(x.name || "Effect")}${x.turns != null ? " · " + x.turns : ""}</span>`
    )
    .join("");
  let fig;
  if (zv) {
    // only the genitals they have (the Sensitivity list keeps them all)
    const Z = bpSensZones(s).filter(([z]) => bpHasZone(s, z));
    const pp = C.ppMax ? Math.max(0, Math.min(100, (s.cur.pp / C.ppMax) * 100)) : 0;
    fig =
      `<div class="bpppl"><span class="bplbl">PP</span><span class="bphp"><i style="width:${pp}%;background:var(--accent)"></i></span><span class="num small">${s.cur.pp}/${C.ppMax}</span></div>` +
      bpFigure(
        s,
        C,
        C.parts.map(p => p.n),
        {
          zones: Z.filter(([z]) => z !== "NE"),
          zon: s.ui.bAct === "sens" ? s.roll.zone || "P" : "",
          zattr: z => `data-a="bpZone" data-v="${z}" title="Roll Sensitivity on this Zone"`,
          extraLabel: "Other parts"
        }
      ) +
      `<div class="tiny muted">Tap a Zone to roll Sensitivity there. Expose and Cover are in Sensitivity.</div>`;
  } else
    fig =
      bpFigure(
        s,
        C,
        C.parts.map(p => p.n),
        {
          box: n => ({
            attrs: `data-a="bpAdj" data-k="hp:${esc(n)}" data-w="body"`,
            on: BP_ADJ && BP_ADJ.uid === TAB_ID(s) && BP_ADJ.k === "hp:" + n
          }),
          extraLabel: "Other parts",
          after: bpAdjBox(s, "body")
        }
      ) + bpDetails(s);
  const k = bpOpen(s),
    acting = !!k && k !== "sens" && bpSide(s) === "act",
    peek = acting && s.ui.bBodyPeek,
    side = acting ? BP_SIDE : "";
  const strip = acting
    ? `<div class="bpstrip">${C.parts
        .map(p => {
          const cu = C.hpOf(p.n),
            mx = C.maxOf(p.n);
          return `<span class="bpsp${cu <= 0 && mx ? " down" : ""}${(s.bound || {})[p.n] ? " bound" : ""}" title="${esc(bpName(s, p.n))} ${cu}/${mx}"><span>${esc(bpName(s, p.n).replace(/^(Left|Right) /, (m, a) => a[0] + " "))}</span><i style="--w:${mx ? Math.max(0, Math.min(100, (cu / mx) * 100)) : 0}%"></i><b class="num">${cu}</b></span>`;
        })
        .join(
          ""
        )}<button class="sm bppeek" data-a="bpBodyPeek" title="${peek ? "Shrink your body while you act" : "Show your whole body"}">${peek ? "Shrink ▴" : "Show ▾"}</button></div>`
    : "";
  return `<section class="bsec bpbody${acting ? (peek ? " peek" : " acting") : ""}${side ? " facing" : ""}">${side}<div class="bsh bpbsh"><span>Your body</span>${seg}</div>${strip}
   ${st || fx ? `<div class="bptags" style="margin:0 0 6px">${st}${fx}</div>` : ""}${fig}
   <div class="bpbtns" style="margin-top:8px"><button class="sm primary" data-a="endTurn">End Turn ▸</button>${TABS.length > 1 ? `<button class="sm" data-a="endRound" title="End Turn for every character still on this round, then everyone on the highest turn">End Round ▸▸</button>` : ""}${s.cur.inBattle ? `<button class="sm" data-a="endBattle">End Battle</button>` : `<button class="sm" data-a="startBattleAsk">Start Battle</button>${TABS.filter(t => !t.cur.inBattle).length > 1 ? '<button class="sm" data-a="startBattleAll" title="Start Battle for every character who isn\'t in one yet">Start for everyone</button>' : ""}`}<button class="sm" data-a="shortRest">Short Rest…</button><button class="sm" data-a="longRest">Long Rest</button><button class="sm" data-a="bpSheet" title="This character's whole sheet">Full sheet ▸</button></div></section>`;
}

const BP_ACT = {
  bpCorr(el) {
    const R = ST.roll,
      left = Math.max(0, Math.abs(C.corr | 0) - (ST.cur.corrSpent | 0));
    R.corr = Math.max(0, Math.min(left, (+R.corr | 0) + (+el.dataset.v | 0)));
    commit();
  },
  bpDie(el) {
    const n = +el.dataset.v | 0,
      R = ST.roll;
    R.override = n > 0;
    if (n > 0) R.ovr = n;
    commit();
  },
  bpDieOther(el) {
    const n = +el.value | 0;
    if (n < 2) return;
    ST.roll.override = true;
    ST.roll.ovr = n;
    commit();
  },
  bpSit(el) {
    ST.roll.sit = (+ST.roll.sit || 0) + (+el.dataset.v | 0);
    commit();
  },
  bpFold(el) {
    const F = (ST.ui.bpFold = ST.ui.bpFold || {});
    F[el.dataset.k] = el.dataset.was != null ? el.dataset.was !== "1" : !F[el.dataset.k];
    commit();
  },
  // a next-roll action picked in Options (reg/toggles.js OPT_NEXT): used when Roll is pressed
  optPick(el) {
    const n = el.dataset.n,
      P = (ST.roll.pr = ST.roll.pr || {});
    if (P[n]) delete P[n];
    else {
      P[n] = true;
      if (OPT_NEXT[n] && OPT_NEXT[n].off) delete P[OPT_NEXT[n].off];
    }
    commit();
  },
  optAud(el) {
    if (el.value) ST.cur.audacious = el.value;
    else delete ST.cur.audacious;
    commit();
  },
  optReuse(el) {
    delete ST.cur.reuse;
    if (el.value !== "") REGS["Mother of Learning"].ability.use({ k: el.value });
    commit();
  },
  bpDiceOpen() {
    ST.ui.bpDice = !ST.ui.bpDice;
    commit();
  },
  bpBodyPeek() {
    ST.ui.bBodyPeek = !ST.ui.bBodyPeek;
    commit();
  },
  // Damage Negation as a reaction: roll it, then take what is left (the classic Damage Negation button, then Accept)
  bpDN(el) {
    const p = (ST.incoming || []).find(x => x.id === el.dataset.id);
    if (!p) return;
    if (!p.dnRolled) ACT.incDN(el);
    ACT.incAccept(el);
  },
  bpAct(el) {
    const k = el.dataset.k,
      R = ST.roll;
    if (ST.ui.bAct === k) {
      ST.ui.bAct = "";
      return commit();
    }
    ST.ui.bAct = k;
    ST.ui.rollTab = k === "sens" ? "sens" : "";
    if (OFFR.includes(k)) R.type = k;
    else if (k === "spell" || k === "special" || k === "defend") {
      if (bpActOf(R.type) !== k) {
        const L = (k === "defend" ? rollTypeOptions("reac") : rollTypeOptions("off")).filter(([v]) =>
          k === "spell"
            ? v.startsWith("SPELL:") || v.startsWith("TSPELL:")
            : k === "special"
              ? v.startsWith("SR:")
              : true
        );
        if (L.length) R.type = L[0][0];
      }
    }
    commit();
  },
  // Act / React: switching closes a composer that belongs to the other side
  bpSide(el) {
    const v = el.dataset.v === "react" ? "react" : "act";
    ST.ui.bSide = v;
    const o = bpOpen(ST);
    if ((v === "react") !== (o === "defend")) ST.ui.bAct = "";
    commit();
  },
  // a React chip: open the composer on that reaction roll (again: close it)
  bpReac(el) {
    const v = el.dataset.v;
    if (ST.ui.bAct === "defend" && ST.roll.type === v) ST.ui.bAct = "";
    else {
      ST.ui.bAct = "defend";
      ST.ui.rollTab = "";
      ST.roll.type = v;
    }
    commit();
  },
  async bpNear() {
    const t = bpFarOf(ST, rollTargets());
    if (t) await moveTo(ST, groupOf(t), "Near");
  },
  // a row of the target list tapped (no value: by hand)
  bpVs(el) {
    const v = el.dataset.v;
    ST.roll.vs = v;
    ST.roll.vsNone = v ? 0 : 1;
    vsNote(ST);
    commit();
  },
  bpSel(el) {
    const k = el.dataset.k;
    if (!/^(part|vs|weapon|type)$/.test(k) || (!el.value && k !== "vs" && k !== "weapon")) return;
    ST.roll[k] = el.value;
    // a choice made here stands: the defaults (bpDefaults) don't replace it
    if (k === "part") ST.roll.partPick = 1;
    if (k === "weapon") ST.roll.weaponPick = 1;
    if (k === "vs") {
      ST.roll.vsNone = el.value ? 0 : 1;
      vsNote(ST);
    }
    commit();
  },
  bpSet(el) {
    const k = el.dataset.k,
      v = el.dataset.v;
    if (!/^(type|spType|wtPole|weapon|part|vs|vsGroup|vsPart|vsZone|vsAim|vsClothPart|zone|zone2|src)$/.test(k)) return;
    ST.roll[k] = v;
    commit();
  },
  bpAdj(el) {
    const p = el.closest(".pane[data-pane]"),
      id = p ? p.dataset.pane : TAB_ID(ST);
    BP_ADJ =
      BP_ADJ && BP_ADJ.uid === id && BP_ADJ.k === el.dataset.k
        ? null
        : { uid: id, k: el.dataset.k, w: el.dataset.w || "head" };
    render();
    const box = document.querySelector('.pane[data-pane="' + id + '"] .bpadjv');
    if (box && !(BP_ADJ && BP_ADJ.w === "body")) box.select();
  },
  bpAdjStep(el) {
    const box = el.closest(".bpadj").querySelector(".bpadjv");
    box.value = (+box.value || 0) + +el.dataset.v;
  },
  bpAdjClose() {
    BP_ADJ = null;
    render();
  },
  bpAdjGo(el) {
    const box = el.closest(".bpadj"),
      v = +box.querySelector(".bpadjv").value || 0,
      why = box.querySelector(".bpadjwhy").value.trim(),
      k = BP_ADJ && BP_ADJ.k;
    BP_ADJ = null;
    if (!k || !v) return render();
    let txt;
    if (k.startsWith("hp:")) {
      const part = k.slice(3);
      if (v > 0 && C.cyber.parts.has(part)) {
        note(
          "Cybernetic body parts can only be repaired after Battle by spending Mana equal to the HP lost (or with Tinker)."
        );
        return render();
      }
      let a = v;
      const half = v < 0 && C.cyber.parts.has(part) && CY_HALVE.test(part);
      if (half) a = -fl(-a / 2);
      ST.hp[part] = clamp(C.hpOf(part) + a, 0, C.maxOf(part));
      txt = part + " " + (a > 0 ? "+" : "") + a + " HP" + (half ? " (cybernetic: halved)" : "");
    } else if (k === "corr") {
      const was = C.corr;
      ST.cur.corrAdj = (ST.cur.corrAdj | 0) + clamp(was + v, -200, 200) - was;
      C = compute(ST);
      txt = "Corruption " + (v > 0 ? "+" : "") + v + " (now " + C.corr + ", " + C.stage + ")";
    } else {
      const max = { mm: C.stats.MM, sp: C.stats.SP, pp: C.ppMax, ap: C.stats.AP }[k];
      const lo = k === "pp" && regRule(ST, "negativePP") ? (regBoost(ST, "negativePPDouble") ? -2000 : -1000) : 0;
      ST.cur[k] = clamp((ST.cur[k] | 0) + v, lo, k === "mm" ? Math.max(max, ST.cur.mm) : max);
      txt = { mm: "Mana", sp: "SP", pp: "PP", ap: "AP" }[k] + " " + (v > 0 ? "+" : "") + v;
    }
    log("Sheet", txt + (why ? " · " + why : ""));
    commit();
  },
  // the column header: show or hide SP, MR, Corruption, the dice and the form switch
  bpHead() {
    ST.ui.bHead = !ST.ui.bHead;
    commit();
  },
  // the part popover: equip a carried item in this part (the item's own limb rules decide; a busy limb swaps as usual)
  bpEquipAt(el) {
    const i = +el.dataset.i,
      o = ST.items[i],
      p = el.dataset.p;
    if (!o) return;
    const L = heldPicker(ST, o, C).map(([v]) => v);
    o.slot = L.includes(p) ? p : L.find(v => slotParts(v).includes(p)) || o.slot;
    setPath("items." + i + ".eq", true);
    afterBind("items." + i + ".eq", true);
    commit();
  },
  // a part tapped on the target's figure: aim there, and open the pane of what covers it (when anything can be aimed at)
  bpAimPart(el) {
    const p = el.dataset.p,
      R = ST.roll;
    if (ST.ui.bpCov === p) {
      ST.ui.bpCov = "";
      return commit();
    }
    const t = rollTargets()[0];
    if (isDressRoll() || R.vsAim === "cloth") return;
    // a Restraint that takes two limbs at once: a second limb tapped is the other one; tapping a picked limb lets it go
    const two = peTwoLimb();
    if (two && peLimbKind(p) && peLimbKind(R.vsPart)) {
      if (p === R.vsPart2) {
        R.vsPart2 = "";
        return commit();
      }
      if (p === R.vsPart) {
        if (R.vsPart2) {
          R.vsPart = R.vsPart2;
          R.vsPart2 = "";
        }
        return commit();
      }
      if (peTwoOk(two, R.vsPart, p)) {
        R.vsPart2 = p;
        return commit();
      }
    }
    R.vsPart = p;
    R.vsPart2 = "";
    const pane = !!t && armorRollNow() && armorCovers(t, p);
    ST.ui.bpCov = pane ? p : "";
    commit();
  },
  // a section picked in that pane: the part itself, an Armor section (the Attack lands there) or the clothing on a section
  bpAimSec(el) {
    const R = ST.roll,
      k = el.dataset.k,
      p = el.dataset.p,
      cp = el.dataset.cp;
    if (k === "cloth") {
      R.vsAim = "cloth";
      R.vsClothPart = cp;
      R.vsPart = p;
    } else {
      R.vsAim = "body";
      R.vsPart = p;
      if (k === "armor") R.vsArmor = cp;
    }
    ST.ui.bpCov = "";
    commit();
  },
  // Aim at: Body, Clothing or an item they carry
  bpAimMode(el) {
    const v = el.value || el.dataset.v;
    if (!/^(body|cloth|item)$/.test(v)) return;
    ST.roll.vsAim = v;
    ST.ui.bpCov = "";
    commit();
  },
  bpCovClose() {
    ST.ui.bpCov = "";
    commit();
  },
  // Curse roll: open Blessings & Curses on the target's Build page (or this character's with no target), Curse chosen
  bpAddCurse() {
    const T = rollTargets();
    const t = T.length === 1 ? T[0] : ST;
    ST = t;
    C = compute(ST);
    const P = (ST.ui.pick_bc = ST.ui.pick_bc || { kind: "Curse", sel: "", str: 50, loc: "Stomach" });
    P.kind = "Curse";
    Object.assign(bwUi("bc"), { cat: "Curse", q: "" });
    (ST.ui.bbOpen = ST.ui.bbOpen || {}).bc = true;
    LAYOUT.page = "sheet";
    LAYOUT.sheetTab = "build";
    commit();
    const el = document.getElementById("bb-bc");
    if (el) el.scrollIntoView({ block: "start" });
  },
  bpAnsSeen(el) {
    ST.ui.bpAnsSeen = +el.dataset.t || Date.now();
    commit();
  },
  // the part card's Holding drop-down: Nothing unequips what the part holds; a carried item is equipped there
  bpHold(el) {
    const p = el.dataset.p,
      v = el.value;
    if (v === "") {
      heldOn(ST, p).forEach(o => {
        const i = ST.items.indexOf(o);
        setPath("items." + i + ".eq", false);
        afterBind("items." + i + ".eq", false);
        delete o.holdWear; // a Held Wearable let go: worn again the next time it is Equipped
      });
      return commit();
    }
    const i = +v,
      o = ST.items[i];
    if (!o || o.eq) return commit();
    if (!isHeldItem(o) && canHoldWear(ST, o)) o.holdWear = 1; // a Wearable Held, not worn: no Wearable effects
    const L = heldPicker(ST, o, C).map(([x]) => x);
    o.slot = L.includes(p) ? p : L.find(x => slotParts(x).includes(p)) || o.slot;
    setPath("items." + i + ".eq", true);
    afterBind("items." + i + ".eq", true);
    commit();
  },
  // the part popover: take a piece of clothing or Armor off, or put it on (the same field as its Worn tick)
  bpWear(el) {
    const i = +el.dataset.i;
    if (!ST.clothes[i]) return;
    const v = el.dataset.v === "1";
    setPath("clothes." + i + ".eq", v);
    afterBind("clothes." + i + ".eq", v);
    commit();
  },
  // a Details tab under the Body figure (again: close it)
  bpDet(el) {
    ST.ui.bDet = ST.ui.bDet === el.dataset.v ? "" : el.dataset.v;
    commit();
  },
  // this character's Sheet page, at a tab (Gear, Body & Pleasure)
  bpGoSheet(el) {
    LAYOUT.page = "sheet";
    LAYOUT.sheetTab = /^(build|gear|body)$/.test(el.dataset.v) ? el.dataset.v : "build";
    commit();
    window.scrollTo(0, 0);
  },
  // own Body section: the figure or the Zones
  bpFig(el) {
    ST.ui.bFig = el.dataset.v === "zones" ? "zones" : "";
    commit();
  },
  // own Zones: tap one to roll Sensitivity on it (opens Sensitivity with that Zone)
  bpZone(el) {
    ST.roll.zone = el.dataset.v;
    ST.ui.bAct = "sens";
    ST.ui.rollTab = "sens";
    commit();
  },
  bpSheet(el) {
    const p = el.closest(".pane[data-pane]");
    if (p) ST = tabOf(p.dataset.pane) || ST;
    LAYOUT.page = "sheet";
    commit();
    window.scrollTo(0, 0);
  }
};
Object.assign(ACT, BP_ACT);
// the result card follows a roll: Roll and Roll Sensitivity note what they rolled, at whom and which incoming entries they made
// (the new layout only: the classic layout and the tests see the same actions as before)
{
  const rc = ACT.rollCombat,
    rs = ACT.rollSens;
  ACT.rollCombat = async function (el, ev) {
    if (!BETA_LIVE || !betaOn()) return rc.call(this, el, ev);
    const s = ST,
      t0 = Date.now(),
      prev = s.roll.lastC,
      lab = ((rollTypeOptions().find(([v]) => v === s.roll.type) || [, RNAME[s.roll.type] || "Roll"])[1] || "").replace(
        / \(.*\)$/,
        ""
      );
    let T = [];
    try {
      T = rollTargets().filter(t => t && t !== s);
    } catch (e) {
      T = [];
    }
    const before = new Set();
    T.forEach(t => (t.incoming || []).forEach(p => before.add(p.id)));
    const r = await rc.call(this, el, ev);
    if (s.roll.lastC && s.roll.lastC !== prev) {
      s.ui.bpRes = {
        k: "c",
        t: t0,
        total: s.roll.lastC.total,
        label: lab,
        sent: T.map(t => ({
          u: TAB_ID(t),
          name: tabName(t),
          ids: (t.incoming || []).filter(p => !before.has(p.id)).map(p => p.id)
        }))
      };
      persist();
      render();
    }
    return r;
  };
  ACT.rollSens = function (el, ev) {
    if (!BETA_LIVE || !betaOn()) return rs.call(this, el, ev);
    const s = ST,
      t0 = Date.now(),
      prev = s.roll.lastS;
    const r = rs.call(this, el, ev);
    if (s.roll.lastS && s.roll.lastS !== prev) {
      s.ui.bpRes = {
        k: "s",
        t: t0,
        total: s.roll.lastS.total,
        label: "Sensitivity · " + (ZONENAME[s.roll.zone || "P"] || ""),
        sent: []
      };
      persist();
      render();
    }
    return r;
  };
}
// the roll summary remembers whether it is open
document.addEventListener(
  "toggle",
  ev => {
    const d = ev.target;
    if (!(d instanceof HTMLDetailsElement) || d.dataset.a !== "bpSumOpen") return;
    const p = d.closest(".pane[data-pane]"),
      s = (p && tabOf(p.dataset.pane)) || ST;
    s.ui.bpSumOpen = d.open;
    persist();
  },
  true
);

// boot drew the classic layout before the beta files ran (this is the last of them): draw the beta one now
// Create text-sheet drafts before this first render can read them. GK
const TX_DRAFT = {};
BETA_READY = true;
if (betaOn() && TABS.length) render();
