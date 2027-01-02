// ======================= S3 COMBAT DASHBOARD =======================
function renderS3() {
  const s = C.stats,
    d = C.dice;
  let h = resStrip();
  // body parts
  const cap = C.hpCap; // Ethereal Beauty / Extra Extraordinary: Permanent HP, shared out by the sheet (engine.js)
  let pool = C.totalHPmax,
    allocated = cap ? cap.total : C.parts.reduce((a, p) => a + (ST.hpMax[p.n] ?? p.def), 0);
  const hpTotal = cap ? cap.total : C.stats.HP; // added parts count against the pool (user ruling 2026-11-20)
  h += `<div class="grid g2"><div class="card" data-j="hp"><h4>Body Parts: HP & Binding <span class="r small ${allocated === hpTotal ? "muted" : "warnline"}">${cap ? `Total ${statSpan("HP", hpTotal)} HP <span title="Permanent HP: each part's Max is set by the sheet">(${esc(cap.why)})</span>` : `Allocated ${allocated} / ${statSpan("HP", hpTotal)} HP${allocated !== hpTotal ? " (edit the max column)" : ""}`}</span></h4><div class="tw"><table>
   <tr><th>Part</th><th class="num">HP</th><th class="num">Max</th><th style="width:18%"></th><th>Bound <span class="tiny muted">· Roll Str.</span></th><th>Opp. pen.</th></tr>
   ${C.parts
     .map(p => {
       const mx = C.maxOf(p.n),
         cu = C.hpOf(p.n);
       const tc = /^Tentacle( \d+)?$/.test(p.n) ? tentChip(ST, p.n) : "";
       return `<tr><td>${esc(p.n)}${tc || p.src ? ` <span class="chip">${esc(tc || p.src)}</span>` : ""}${C.cyber.parts.has(p.n) ? ` <span class="chip" title="Cybernetic: damage halved (not Sensitivity), not restored by rests or healing">⚙ cyber</span>` : ""}</td><td class="num">${num("hp." + p.n, cu, "s")}</td><td class="num">${cap ? `<span title="Set by ${esc(cap.why)}">${mx}</span>` : num("hpMax." + p.n, ST.hpMax[p.n] ?? p.def, "s")}</td><td>${bar(cu, mx, "hp")}</td><td>${p.n === "Main Body" ? "—" : chk("bound." + p.n, ST.bound[p.n], "")}${ST.bound[p.n] ? '<span class="bound">bound</span>' : ""}${peActive()
         .filter(r => r.part === p.n && BYKEY[r.key].s === "Restraints")
         .map(
           r =>
             `<span class="chip" title="Restraint, Roll Strength ${r.str | 0}">${esc(BYKEY[r.key].n)} ${r.str | 0}</span>`
         )
         .join(
           ""
         )}${ST.bound[p.n] ? `<div class="flex" style="gap:4px;margin-top:2px">${num("boundStr." + p.n, (ST.boundStr || {})[p.n] ?? "", "s", 'placeholder="str" style="width:52px" title="Bound Roll Strength: Escape Rolls for this limb must reach this"')}<button class="sm" data-a="escBound" data-p="${esc(p.n)}"${escBtnAttr(ST, p.n)}>Escape</button></div>` : ""}</td><td>${p.pen || "—"}</td></tr>`;
     })
     .join("")}
   </table></div><div class="flex small" style="margin-top:6px">Damage: ${sel(
     "",
     C.parts.map(p => p.n),
     "Main Body",
     'id="dmgPart" style="width:auto"'
   )}<input type="number" class="n s" id="dmgAmt" placeholder="dmg"><button class="sm" data-a="damagePart">Apply</button><button class="sm" data-a="healPart">Heal</button>${C.stats.DNEG ? `<span class="muted">Damage Negation d${C.stats.DNEG}</span><button class="sm" data-a="rollDN">Roll DN</button>` : ""}</div>
   ${hasHair(ST) ? `<div class="small" style="margin-top:6px">${chk("bound.Hair", ST.bound.Hair, "Hair Bound")}${ST.bound.Hair && ST.boundStr && ST.boundStr.Hair ? ` <span class="muted">· Bound Roll Strength ${ST.boundStr.Hair}${ST.boundBy && ST.boundBy.Hair ? " (by " + esc(ST.boundBy.Hair.name) + ")" : ""}</span>` : ""}</div>` : ""}${boundCalcHTML()}${zeroHpNotes()}</div>`;
  // penetration + status/temps
  h += penCardHTML() + `</div>`;
  // Trackers and Items side by side (each takes half the width even when the other is missing; one column when narrow)
  {
    const pair = [trackersHTML(), itemsDashHTML()].filter(Boolean);
    if (pair.length) h += `<div class="grid g2f dashpair">${pair.join("")}</div>`;
  }
  h += telepathyHTML();
  h += renderStatusPanel();
  h += renderClothing();
  h += refTabs(s3RefHTML());
  return sec("s3", "3 · Combat Dashboard", "stats, HP, binding, status & temporary effects, clothing, modifiers", h);
}
// the Penetration card: maximum stage, each hole's stage, holds, Pacification Equipment applied (the classic dashboard and the beta column)
function penCardHTML() {
  return `<div class="card"><h4>Penetration <span class="r small"><label class="inline" title="The character's limit: penetration never goes past this stage">Max stage ${sel(
    "penMax",
    [6, 5, 4, 3, 2, 1].map(n => [n, "Stage " + n]),
    ST.penMax ?? 6,
    'style="width:auto"'
  )}</label></span></h4><div class="tw"><table><tr><th>Hole</th><th>Stage</th><th>Description</th><th>×</th></tr>
   ${Object.keys(ST.pen)
     .filter(k => k !== "Nipples" || regRule(ST, "nipplePen"))
     .filter(k => !(k === "Cock" && ST.id.genitals === "Pussy") && !(k === "Pussy" && ST.id.genitals === "Cock"))
     .map(
       k =>
         `<tr class="${ST.pen[k] ? "hl" : ""}"><td>${k}</td><td>${sel(
           "pen." + k,
           [0, 1, 2, 3, 4, 5, 6].filter(n => n <= (ST.penMax ?? 6)).map(n => [n, n ? "Stage " + n : "—"]),
           ST.pen[k],
           'style="width:auto"'
         )}</td><td class="small">${esc((PEN_DESC[k] || [])[ST.pen[k]] || "")}</td><td><b>×${(k === "Nipples" ? NIP_PEN_MULT : PEN_MULT)[ST.pen[k]]}</b></td></tr>`
     )
     .join("")}</table></div>
   ${holdsHTML()}<div class="small muted" style="margin-top:4px">Stage 5+: Struggle no longer possible. Each extra Cock/Tentacle in the same hole: −20 Violate per Cock/Tentacle.</div>${peAppliedHTML()}</div>`;
}
// the reference cards (Dice Sizes, Damage with its manual modifiers, Roll Modifiers, Sensitivity Modifiers), shown as tabs by refTabs
function s3RefHTML() {
  const s = C.stats,
    d = C.dice,
    dw = C.dice.why;
  let h = "";
  h += `<div class="grid g2" style="margin-top:12px"><div class="card"><h4>Dice Sizes (automatic)</h4><div class="tw"><table><tr><th>Roll</th><th>Dice</th></tr>
   ${["ATT", "GRA", "LEW", "CUR", "VIO", "EVA", "ESC", "STR", "RES"].map(r => `<tr class="${d.disabled.has(r) ? "hl" : ""}"><td>${RNAME[r]}</td><td><b>${d.disabled.has(r) || !d[r] ? "Disabled" : "d" + d[r]}</b>${r === "EVA" && d.EVAraw ? ` <span class="muted small">(from d${d.EVAraw})</span>` : ""}</td></tr>`).join("")}
   <tr><td>Sensitivity</td><td><b>d${d.SEN}</b></td></tr>${d.BAR ? `<tr><td>Mana Barrier</td><td><b>d${d.BAR}</b></td></tr>` : ""}${regRule(ST, "chastityBarrier") ? `<tr><td>Chastity Barrier</td><td><b>${chaDice() ? "d" + chaDice() : "Destroyed"}</b></td></tr>` : ""}</table></div>
   <div class="small muted" style="margin-top:6px">${Object.values(dw).map(esc).join("<br>")}</div></div>`;
  const pdF = C.pdFactor;
  h += `<div class="card"><h4>Damage</h4><div class="tw"><table><tr><th>Type</th><th class="num">Value</th><th class="num">× / ÷</th><th class="num">Total</th></tr>
   <tr><td>Base Physical (BPD)</td><td class="num">${statSpan("BPD", s.BPD)}</td><td class="num">${modFactorSpan(pdF, C.pdList, "Physical damage multipliers")}</td><td class="num"><b>${fl(s.BPD * pdF)}</b></td></tr>
   <tr><td>Extra Physical (EPD)</td><td class="num">${statSpan("EPD", s.EPD)}</td><td class="num">${factorTxt(pdF)}</td><td class="num"><b>${fl(s.EPD * pdF)}</b></td></tr>
   <tr><td>Physical Attack (BPD+EPD)</td><td></td><td></td><td class="num"><b>${fl((s.BPD + s.EPD) * pdF)}</b></td></tr>
   <tr><td>Spell Damage bonus (SD)</td><td class="num">${statSpan("SD", s.SD)}</td><td></td><td></td></tr>
   ${C.spell.map(x => `<tr><td>Combat Spell · ${x.tier}${x.pens >= 2 ? " (×2)" : ""}${x.cheap ? " · ½ Mana" : ""}</td><td class="num">${x.base}</td><td></td><td class="num"><b>${x.dmg}</b></td></tr>`).join("") || `<tr><td colspan="4" class="muted small">No Combat Spells (requires Polemokinesis).</td></tr>`}
   </table></div>${dmgManualHTML()}${C.stats.DNEG ? `<div class="small">Damage Negation dice: d${C.stats.DNEG}</div>` : ""}${[
     ["PDN", "Physical Damage Negation"],
     ["SDN", "Spell Damage Negation"],
     ["PDR", "Extra Physical Damage received"],
     ["SDR", "Extra Spell Damage received"]
   ]
     .filter(([k]) => C.stats[k])
     .map(([k, l]) => `<div class="small">${l}: ${statSpan(k, (C.stats[k] > 0 ? "+" : "") + C.stats[k])}</div>`)
     .join("")}</div></div>`;
  // roll modifiers
  h += `<div class="grid g2" style="margin-top:12px"><div class="card"><h4>Roll Modifiers <span class="r small muted">hover a total for its sources</span></h4><div class="tw"><table><tr><th>Roll</th><th class="num">Auto</th><th class="num">Manual</th><th class="num">× / ÷</th><th class="num">Total</th></tr>
   ${ROLLS.filter(r => r !== "BAR" || C.dice.BAR)
     .map(r => {
       const R = C.rolls[r];
       const man = +(ST.manual[r] || 0);
       return `<tr><td>${RNAME[r]} [${r}]</td><td class="num">${sgn(R.add - man)}</td><td class="num">${num("manual." + r, ST.manual[r] || 0, "s")}</td><td class="num">${modFactorSpan(
         R.factor,
         R.list.filter(c => c.op !== "+"),
         RNAME[r] + " multipliers"
       )}</td><td class="num">${modSpan(
         R.add,
         R.list.filter(c => c.op === "+"),
         RNAME[r]
       )}</td></tr>`;
     })
     .join("")}
   </table></div>${zoneModsHTML(false)}</div>`;
  h += `<div class="card"><h4>Sensitivity Modifiers <span class="r small muted">higher = more sensitive</span></h4><div class="tw"><table><tr><th>Zone</th><th>Clothing</th><th class="num">Auto</th><th class="num">Manual</th><th class="num">× / ÷</th><th class="num">Total</th><th class="num">PP ×</th></tr>
   ${SENZ.filter(([k]) => {
     if (k === "SEN_TAIL") return C.parts.some(p => /Tail/.test(p.n));
     if (k === "SEN_EARS") return !!C.flags.earZone;
     if (k === "SEN_SNAKE") return C.parts.some(p => p.n === "Snake Body");
     if (k === "SEN_TENT") return C.parts.some(p => /Tentacle/.test(p.n));
     if (k === "SEN_CK") return ST.id.genitals !== "Pussy" && ST.id.genitals !== "None";
     if (k === "SEN_P" || k === "SEN_CT") return ST.id.genitals !== "Cock" && ST.id.genitals !== "None";
     return true;
   })
     .map(([k, z, nm]) => {
       const R = C.sen[k];
       const man = +(ST.manual[k] || 0);
       const tot = k === "SEN" ? R.add : R.add + C.sen.SEN.add;
       const ppz = C.pp[z];
       return `<tr><td>${nm} [${k.replace("_", "-")}]</td><td>${zoneCoverChip(z)}</td><td class="num">${sgn(R.add - man)}</td><td class="num">${num("manual." + k, ST.manual[k] || 0, "s")}</td><td class="num">${modFactorSpan(
         k === "SEN" ? R.factor : C.sen.SEN.factor,
         (k === "SEN" ? R.list : C.sen.SEN.list).filter(c => c.op !== "+"),
         "Sensitivity multipliers"
       )}</td><td class="num">${modSpan(tot, (k === "SEN" ? [] : C.sen.SEN.list.filter(c => c.op === "+")).concat(R.list.filter(c => c.op === "+")), nm + " Sensitivity", { invert: true })}</td><td class="num">${ppz ? modFactorSpan(ppz.f, ppz.list, "Pleasure multipliers") : "—"}</td></tr>`;
     })
     .join("")}
   </table></div><div class="small muted" style="margin-top:6px">Zone totals include the All [SEN] modifier. Clothing penalties are added at roll time from the zone's outermost intact layer.</div></div></div>`;
  return h;
}
function modFactorSpan(f, list, title) {
  const id = tip(srcTable(list, title));
  return `<span class="mod ${f > 1 ? "pos" : f < 1 ? "neg" : "zero"}" data-tip="${id}">${factorTxt(f)}</span>`;
}
function zoneModsHTML() {
  const z = C.zoneMods.filter(m => !m.id.startsWith("PP_"));
  if (!z.length) return "";
  return `<div class="small" style="margin-top:8px"><b class="muted">Situational (zone-specific) modifiers</b> · applied when the roll's zone matches:<br>${z
    .map(m => {
      const [k, zz] = m.id.split("@");
      const f = factorOf(m.mul, m.div);
      return `<span class="chip cond" data-tip="${tip(srcTable(m.list, keyLabel(k, zz)))}">${esc(keyLabel(k, zz))} ${m.add ? sgn(m.add) : ""}${f !== 1 ? " " + factorTxt(f) : ""}</span>`;
    })
    .join("")}</div>`;
}
function zeroHpNotes() {
  const n = [];
  if (C.parts.some(p => p.n === "Head") && C.hpOf("Head") <= 0)
    n.push("Head 0 HP: −20 to Offensive, Evasion, Escape, Struggle and Resistance.");
  const mb = C.parts.find(p => p.n === "Main Body");
  if (mb && C.hpOf("Main Body") <= 0)
    n.push(
      ST.id.type === "Heroine"
        ? "Main Body 0 HP: all PP gained is doubled; Defeated at 1000 PP or on Ejaculation."
        : "Main Body 0 HP: Defeated."
    );
  C.parts
    .filter(p => /Arm/.test(p.n) && C.hpOf(p.n) <= 0)
    .forEach(p => n.push(p.n + " 0 HP: its Offensive rolls are halved."));
  if (C.parts.some(p => /Leg/.test(p.n) && C.hpOf(p.n) <= 0)) n.push("A Leg is at 0 HP: Evasion halved.");
  // a part with no HP of its own (Hair Tendrils: their Mana) is never "at 0"
  C.parts
    .filter(p => p.src && C.maxOf(p.n) > 0 && C.hpOf(p.n) <= 0)
    .forEach(p => n.push(p.n + " 0 HP: its actions are disabled."));
  return n.length ? `<div class="note">${n.map(esc).join("<br>")}</div>` : "";
}

function renderStatusPanel() {
  const opts = [["", "+ Add status effect…"]];
  const groups = {};
  Object.keys(STATUS).forEach(n => {
    (groups[STATUS[n].t] = groups[STATUS[n].t] || []).push(n);
  });
  let o = `<option value="">+ Add status effect…</option>`;
  for (const g in groups)
    o += `<optgroup label="${esc(g)}">${groups[g].map(n => `<option value="${esc(n)}">${esc(n)}${STATUS[n].turns ? " · " + STATUS[n].turns + "t" : ""}</option>`).join("")}</optgroup>`;
  const rows = [];
  ST.status.forEach((s, i) => {
    const d = STATUS[s.name] || {};
    rows.push(
      `<tr><td><b>${esc(s.name)}</b><div class="tiny muted">${esc(d.t || "Status")}</div></td><td class="small">${esc(d.d || "")}${d.m ? "<br>" + chipsFor(d.m) : ""}${statusPickHTML(ST, s, i)}</td><td>${s.turns == null ? "until removed" : num(`status.${i}.turns`, s.turns, "s") + " turns"}</td><td>${regRule(ST, "shakeOff") ? `<button class="sm alt" data-a="shakeOff" data-i="${i}" title="Shake It Off: remove for 2 AP">Shake off</button>` : ""}${s.profane ? profChallengeBtn(ST, s, i) : ""}<button class="sm danger" data-a="rmStatus" data-i="${i}">✕</button></td></tr>`
    );
  });
  ST.temps.forEach((t, i) => {
    rows.push(
      `<tr class="${t.sus ? "fxsus" : ""}"><td><b>${esc(t.name)}</b><div class="tiny muted">${esc(t.src || "Temporary")}</div></td><td>${fxDetail(t)}</td><td>${fxDuration(t, i)}</td><td>${fxButtons(t, i)}</td></tr>`
    );
  });
  const keys = [
    ["ATT", "Attack"],
    ["GRA", "Grapple"],
    ["LEW", "Lewd"],
    ["CUR", "Curse"],
    ["VIO", "Violate"],
    ["EVA", "Evasion"],
    ["ESC", "Escape"],
    ["STR", "Struggle"],
    ["RES", "Resistance"],
    ["OFF", "All Offensive"],
    ["REACT", "All Reactionary"],
    ["C5", "ATT/EVA/RES/ESC/STR"]
  ].concat(
    SENZ.map(z => [z[0], z[2]]),
    [
      ["BPD", "Base Physical Dmg"],
      ["EPD", "Extra Physical Dmg"],
      ["SD", "Spell Damage"],
      ["MR", "Mana Recovery"],
      ["AP", "AP"],
      ["SP", "Max SP"],
      ["WC", "WC"]
    ]
  );
  return `<div class="card" style="margin-top:12px" data-j="status"><h4>Effects <span class="tiny muted" style="text-transform:none;letter-spacing:0">statuses, buffs, debuffs &amp; Spells</span><span class="r">${sel("", [], "", 'id="addStatusSel" style="width:auto" data-a="addStatus" data-ev="change"').replace("</select>", o + "</select>")}</span></h4>
   <div class="tw"><table><tr><th>Effect</th><th>Details / modifiers</th><th>Duration</th><th></th></tr>${rows.join("") || `<tr><td colspan="4" class="muted small">No active effects. Statuses, Sensitivity results, Spells cast on this character and manual effects appear here.</td></tr>`}</table></div>${sustainingHTML()}
   <div class="row" style="margin-top:8px"><div><label>Manual effect name</label><input id="tName" placeholder="e.g. Conserve bonus"></div><div><label>Applies to</label>${sel("", keys, "EVA", 'id="tKey"')}</div><div><label>Value</label><input type="number" class="n" id="tVal" value="0"></div><div><label>Turns (blank = until removed)</label><input type="number" class="n" id="tTurns" value="1"></div><div class="shrink"><label>&nbsp;</label><label class="inline"><input type="checkbox" id="tNext">next roll only</label></div><div class="shrink"><button data-a="addTemp">Add</button></div></div></div>`;
}

// ======================= S4 PLEASURE =======================
function renderS4() {
  const last = ST.roll.lastS;
  const lb = last ? band(last.total) : -1;
  const lz = last ? last.zone : "";
  const zones = [
    ["NE", "Non-Erotic"],
    ["O", "Oral"],
    ["A", "Ass"],
    ["B", "Breast"],
    ["N", "Nipples"],
    ["P", "Pussy"],
    ["CT", "Clit"],
    ["CK", "Cock"]
  ];
  if (C.parts.some(p => /Tail/.test(p.n))) zones.push(["TAIL", "Tail"]);
  if (C.flags.earZone) zones.push(["EARS", "Ears"]);
  if (C.parts.some(p => p.n === "Snake Body")) zones.push(["SNAKE", "Snake Body"]);
  if (C.parts.some(p => /Tentacle/.test(p.n))) zones.push(["TENT", "Tentacle"]);
  let h = `<div class="grid g2"><div class="card"><h4>Body Part Pleasure Table</h4><div class="tw"><table><tr><th>Zone</th><th class="num">1–10</th><th class="num">11–25</th><th class="num">26–50</th><th class="num">51–75</th><th class="num">76+</th><th class="num">PP ×</th></tr>
   ${zones.map(([z, n]) => `<tr><td>${n}</td>${PLEASURE[z].map((v, i) => `<td class="num ${z === lz && i === lb ? "hl" : ""}">${v}</td>`).join("")}<td class="num">${modFactorSpan(C.pp[z].f, C.pp[z].list, "Pleasure multipliers")}</td></tr>`).join("")}</table></div>
   <div class="small muted" style="margin-top:6px">Clit and Cock become targetable at 150 PP (characteristics may change this). The last roll's cell is highlighted. PP gain = table × PP multipliers × penetration multiplier × roll PP multiplier.</div></div>`;
  // sensitivity-derived effects
  const sensT = ST.temps.filter(t => t.fromSens);
  h += `<div class="card"><h4>Sensitivity Roll Buffs & Debuffs</h4><div class="tw"><table><tr><th>Effect</th><th>Modifier</th><th>Expires</th></tr>${sensT.map(t => `<tr><td>${esc(t.name)}</td><td>${chipsFor(t.mods)}</td><td>${t.next ? "next Sensitivity roll" : t.turns + " turn(s)"}</td></tr>`).join("") || `<tr><td colspan="3" class="muted small">None active.</td></tr>`}</table></div>
   <div class="small" style="margin-top:6px">Orgasms this battle: <b>${ST.orgasms}</b> · Sensitivity rolls this turn: <b>${ST.cur.sensThisTurn}</b></div>
   <div class="small muted">These also appear in the Status & Temporary Effects panel in the Combat Dashboard.</div></div>`;
  h += s4CountersHTML();
  // chart reference
  h += `<div class="card" style="grid-column:1/-1"><h4>Sensitivity Chart Reference</h4><div class="grid g3">
   <div><b class="small">General (1–50)</b><table>${GEN_CHART.map((r, i) => `<tr class="${last && last.total <= r[0] && (i === 0 || last.total > GEN_CHART[i - 1][0]) ? "hl" : ""}"><td class="num">${i ? GEN_CHART[i - 1][0] + 1 : 1}–${r[0]}</td><td>${r[1]}</td><td class="num">−${r[2]}</td><td class="small">${r[3]}</td></tr>`).join("")}</table></div>
   <div><b class="small">Pussy chart (51–100)</b><table>${PUSSY_CHART.map((r, i) => `<tr class="${last && last.total > 50 && last.total <= r[0] && (i === 0 || last.total > PUSSY_CHART[i - 1][0]) ? "hl" : ""}"><td class="num">${i ? PUSSY_CHART[i - 1][0] + 1 : 51}${r[0] < 1e8 ? "–" + r[0] : "+"}</td><td>${r[1]}</td><td class="num">−${r[2]}</td><td class="small">${r[3]}</td></tr>`).join("")}</table></div>
   <div><b class="small">Cock / Tentacle chart (51–100, PP ≥ 400)</b><table>${COCK_CHART.map((r, i) => `<tr><td class="num">${i ? COCK_CHART[i - 1][0] + 1 : 51}${r[0] < 1e8 ? "–" + r[0] : "+"}</td><td>${r[1]}</td><td class="small">${r[3]} · Mana −${r[2]} · ${r[4]}</td></tr>`).join("")}</table>
   <div class="small muted">Forced Indirect: any 51+ result not on the Cock ejaculates if the triggering roll was top 20% (−100 Mana, −15 to rolls next turn). Natural 100: Surrender (−9999 Mana). Orgasm at 1000 PP with a 61+ result: PP −800.</div></div></div></div>`;
  h += `</div>`;
  return sec("s4", "5 · Pleasure & Penetration", "pleasure table, sensitivity effects, ejaculation & pregnancy", h);
}
function pregText() {
  const P = PREG[ST.preg.stage];
  if (!P) return "";
  const a = [];
  if (P.tired) a.push("Tiredness −" + P.tired + " ATT/GRA/EVA/ESC/STR/RES");
  if (P.horm) a.push("Hormone Flood +" + P.horm + " Sensitivity");
  if (P.mr) a.push("MR −" + P.mr + "%");
  if (P.w) a.push("+" + P.w + " Weight");
  if (P.flow) a.push("Pussy Struggle −" + P.flow);
  if (P.breast) a.push("Breast/Nipple PP ×" + P.breast);
  if (ST.preg.stage >= 4 || ST.preg.stage === "B") a.push("Breasts lactate");
  if (ST.preg.stage >= 4 && ST.preg.stage !== "B")
    a.push("Baby Bump: roll d2 at turn start (1 = OK, 2 = −" + (ST.preg.stage == 5 ? 2 : 1) + " action)");
  if (ST.preg.stage == 5) a.push("Pregnancy Glow: +1 AP to opponents targeting her");
  return a.map(esc).join(" · ");
}

// ======================= ENTRY CONTROLS =======================
function entryControls(list, i, o, e) {
  let h = "";
  if (e.t && e.t.length && !(REGS[e.n] && REGS[e.n].noTierPick))
    h += `<div style="margin-top:4px">${sel(
      `${list}.${i}.tier`,
      e.t.map((t, j) => [j, t[0]]),
      o.tier | 0
    )}</div>`;
  if (e.t2 && e.t2.length)
    h += `<div style="margin-top:4px">${sel(
      `${list}.${i}.tier2`,
      e.t2.map((t, j) => [j, t[0]]),
      o.tier2 | 0
    )}</div>`;
  if (e.v) {
    const R = REGS[e.n],
      va = R && typeof R.vAuto === "function" ? R.vAuto(ST, o) : null;
    h += `<div class="small" style="margin-top:4px">${esc(e.v[0])}: ${va != null ? `<input class="n s" value="${va}" disabled> <span class="tiny muted">${esc(R.vAutoWhy ? R.vAutoWhy(ST, o) : "set by its option")}</span>` : num(`${list}.${i}.v`, o.v ?? e.v[1], "s", `min="${e.v[1]}" max="${e.v[2]}"`)}</div>`;
  }
  {
    const R = REGS[e.n];
    if (R && R.entryUI) h += R.entryUI(ST, o, list, i) || "";
  }
  // the Tentacles card (one row per Tentacle) isn't keyed by an entry: every Tentacle entry links to it
  const tentLink =
    !ADV[e.n] &&
    list === "chars" &&
    e.b === "Body" &&
    (e.g === "Tentacle" || e.n === "Multi-Tentacled" || e.n === "Tentacle Abomination");
  if (tentLink)
    h += `<div style="margin-top:4px"><button class="sm alt" data-a="gotoAdv" data-tent="1">Configure in Characteristics - Advanced ▸</button></div>`;
  if (ADV[e.n])
    h += `<div style="margin-top:4px"><button class="sm alt" data-a="gotoAdv" data-i="${i}">Configure in Characteristics - Advanced ▸</button></div>`;
  else if (e.k) {
    const tot = Object.values(o.k || {}).reduce((a, b) => a + (b | 0), 0);
    h += `<details class="more" style="margin-top:4px"><summary>${e.k.length} options · ${tot} chosen ▾</summary><div class="kgrid">${e.k
      .map(
        (k, j) =>
          `<label title="${esc(
            Object.keys(k[1])
              .map(x => modTxt(x, k[1][x]))
              .join(", ")
          )}"><span>${esc(k[0])}</span><input type="number" class="n s" min="0" max="${k[2]}" data-a="kset" data-ev="change" data-list="${list}" data-i="${i}" data-j="${j}" value="${(o.k || {})[j] | 0}"></label>`
      )
      .join("")}</div></details>`;
  }
  h += boostControls(list, i, o, e);
  {
    const t = condToggles(list, i, o, e);
    if (t) h += `<div style="margin-top:4px">${t}</div>`;
  }
  return h;
}
function condToggles(list, i, o, e) {
  const conds = entryConds(e, o, dwFor(ST, e.n));
  return conds
    .filter(c => !togAt(e, c[0])) // a roll's own toggles are in its Options (reg/toggles.js)
    .map(c => {
      const auto = !!c[3];
      const user = (o.c || {})[c[0]];
      const on = auto ? evalCond(c[3], C.S) && user !== false : user === undefined ? !!c[2] : !!user;
      return `<label class="ctog" title="${esc(
        Object.keys(c[1] || {})
          .map(x => modTxt(x, c[1][x]))
          .join(", ")
      )}"><input type="checkbox" data-a="ctog" data-ev="change" data-list="${list}" data-i="${i}" data-label="${esc(c[0])}" ${on ? "checked" : ""}>${esc(c[0])}${auto ? ` <span class="chip cond">${evalCond(c[3], C.S) ? "auto: on" : "auto: off"}</span>` : ""}</label>`;
    })
    .join("");
}
// a formula of the data in plain words ("-10*LEGSBOUND": −10 × Legs Bound); "" when it only uses the entry's own value
const EXPR_WORDS = {
  BPD: "Base Physical",
  WAD: "Weapon Of Ass Destruction",
  HPMAX: "Max Total HP",
  HPMAIN: "Main Body Max HP",
  MMMAX: "Max Mana",
  APMAX: "Max AP",
  WCMAX: "Weight Capacity",
  WEIGHT: "Weight",
  CDLOST: "CD lost",
  EXPOSED: "Exposed parts",
  COVERED: "Covered parts",
  LEGSBOUND: "Legs Bound",
  LEGS: "Legs",
  PPT: "PP tier"
};
function exprWords(ex) {
  ex = String(ex);
  if (/HAIRCUR/.test(ex)) return "1 for each 250 Hair Mana, less the Bound Tendrils";
  if (!/[A-Z]{2,}/.test(ex)) return "";
  const down = /floor\(/.test(ex) && /\//.test(ex);
  let t = ex
    .replace(/BSTR\('([^']+)'\)/g, "$1’s Strength")
    .replace(/max\(0,/g, "(")
    .replace(/floor\(/g, "(");
  t = t.replace(/\b[A-Z]+\b/g, w => EXPR_WORDS[w] || w);
  t = t
    .replace(/^-(?=[A-Z])/, "−1*")
    .replace(/-/g, " − ")
    .replace(/^ − /, "−")
    .replace(/\+/g, " + ")
    .replace(/\*/g, " × ")
    .replace(/\//g, " ÷ ");
  while (/\(\(([^()]*)\)\)/.test(t)) t = t.replace(/\(\(([^()]*)\)\)/, "($1)");
  t = t
    .replace(/^\(([^()]*)\)$/, "$1")
    .replace(/\(([^()×÷+−]*)\)/g, "$1")
    .replace(/^\(([^()]*(?:\([^()]*\))?[^()]*)\)$/, "$1");
  return t.trim() + (down ? ", rounded down" : "");
}
const rollWord = l => l.replace(/^OFF\b/, "Offensive Rolls").replace(/^REA\b/, "Reactionary Rolls");
function entryModChips(e, o) {
  const hasDW = dwFor(ST, e.n);
  let m = Object.assign({}, hasDW && e.dw && e.dw.m ? e.dw.m : e.m || {});
  const t1 = tierOf(e, o, 1),
    t2 = tierOf(e, o, 2);
  let h = chipsFor(m) + (t1 ? chipsFor(t1[1]) : "") + (t2 ? chipsFor(t2[1]) : "");
  const fchip = (k, ex) => {
    const v = evalExpr(ex, uiEnv(o));
    const p = parseKey(k);
    return `<span class="chip ${v > 0 ? "pos" : v < 0 ? "neg" : ""}" title="${esc(exprWords(ex) || "set by its value")}">${esc(rollWord(keyLabel(p.k, p.z)))} ${p.op === "+" ? sgn(v) : (p.op === "*" ? "×" : "÷") + v} ${exprWords(ex) ? `<span class="muted">(${esc(exprWords(ex))})</span>` : ""}</span>`;
  };
  const F = hasDW && e.dw && e.dw.f ? e.dw.f : e.f;
  if (F)
    h += Object.keys(F)
      .map(k => fchip(k, F[k]))
      .join("");
  if (t1 && t1[2])
    h += Object.keys(t1[2])
      .map(k => fchip(k, t1[2][k]))
      .join("");
  if (e.cp) h += `<span class="chip ${e.cp > 0 ? "neg" : "pos"}">Corruption ${sgn(e.cp)}</span>`;
  if (ADV[e.n] && o.key) h += ADV[e.n].chips(o, e);
  else if (e.k) {
    e.k.forEach((k, j) => {
      const n = (o.k || {})[j] | 0;
      if (n) h += chipsFor(Object.fromEntries(Object.entries(k[1]).map(([a, b]) => [a, b * n])));
    });
    if (e.kAll) {
      const tot = Object.values(o.k || {}).reduce((a, b) => a + (b | 0), 0);
      if (tot) h += chipsFor(Object.fromEntries(Object.entries(e.kAll).map(([a, b]) => [a, b * tot])));
    }
  }
  const conds = entryConds(e, o, hasDW);
  conds.forEach(c => {
    if (Object.keys(c[1] || {}).length || c[4]) h += `<span class="chip cond" title="conditional">${esc(c[0])}</span>`;
  });
  if (e.parts)
    h += e.parts.map(p => `<span class="chip">+${esc(p[0])}${p[1] ? " (" + p[1] + " HP)" : ""}</span>`).join("");
  return h || '<span class="muted small">No fixed modifiers (effect text only).</span>';
}
function uiEnv(o) {
  const s = C.stats;
  return {
    V: +((o && o.v) || 0),
    BPD: s.BPD,
    HPMAX: C.totalHPmax,
    HPMAIN: C.maxOf("Main Body"),
    MMMAX: s.MM,
    APMAX: s.AP,
    WCMAX: s.WC,
    WEIGHT: C.weight,
    PP: ST.cur.pp,
    PPT: pptier(ST.cur.pp),
    HAIRCUR: ST.cur.hair | 0,
    TENDB: tendrilsBound(ST) + claspOn(ST),
    CDLOST: Math.max(0, C.cd.max - C.cd.cur),
    EXPOSED: C.cov.idolExposed,
    COVERED: C.cov.idolCovered,
    SOULS: ST.chars.filter(x => x.on !== false && BYKEY[x.key] && BYKEY[x.key].b === "Soul").length,
    LEGS: C.parts.filter(p => /Leg/.test(p.n)).length,
    LEGSBOUND: C.legsBound,
    BSTR: n => {
      const b = ST.bc.find(x => BYKEY[x.key] && BYKEY[x.key].n === n);
      return b ? bEff(ST, b) : 0;
    },
    floor: Math.floor,
    ceil: Math.ceil,
    max: Math.max,
    min: Math.min,
    abs: Math.abs
  };
}
function entrySummary(e) {
  const x = (e.d ? e.d + "\n" : "") + (e.x || "");
  const first = x
    .split(/\n\s*\n/)[0]
    .replace(/\s+/g, " ")
    .trim();
  const out = first.length > 320 ? first.slice(0, 320) + "…" : first;
  // a ruling that reads the rule text a particular way (REG tipNote), stated in every tooltip and summary
  const tn = typeof REGS !== "undefined" && REGS[e.n] && REGS[e.n].tipNote;
  return tn ? out + " · " + tn : out;
}
// o: the owned copy, for warnings that depend on its chosen option (REG ownWarn: Tentacle Abomination's Types)
// Silver Heart lifts what Demonic can't use, Tarnished Heart what Holy can't (boosts.js banUnless lifts the same in banReasons)
const INC_LIFT = {
  Demonic: ["Silver Heart", /^(Sacratus|group:Sanitization|group:Blessing Traits)$/],
  Holy: ["Tarnished Heart", /^(Malignus|group:Curse Traits)$/]
};
// the entries and groups e is incompatible with, for this character
function incList(st, e) {
  const L = (e.inc || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean),
    K = INC_LIFT[e.n];
  return K && hasName(st, K[0]) ? L.filter(n => !K[1].test(n)) : L;
}
function reqCheck(e, o) {
  const w = [];
  {
    const R = o && typeof REGS !== "undefined" && REGS[e.n];
    if (R && typeof R.ownWarn === "function") w.push(...(regSafe(R, "ownWarn", () => R.ownWarn(ST, o)) || []));
  }
  if (reqUnmet(ST, e)) w.push(reqText(e));
  {
    const g = genLock(ST, e);
    if (g) w.push(g);
  }
  if (e.inc) {
    const bad = incList(ST, e).filter(n => incHas(ST, n));
    if (bad.length) w.push("Incompatible with " + bad.map(n => n.replace(/^group:/, "")).join(", "));
  }
  // and the other way: something they have lists this entry (or its group) as incompatible
  {
    const mine = ST.chars
      .concat(ST.traits)
      .filter(o => o.on !== false && BYKEY[o.key] && BYKEY[o.key].inc && BYKEY[o.key] !== e)
      .map(o => BYKEY[o.key])
      .filter(
        x =>
          incList(ST, x).some(n => n === e.n || n === e.g || n === "group:" + e.g) &&
          !(e.inc || "").split(",").some(n => n.trim().startsWith(x.n + ": "))
      );
    /* a list naming one option of theirs ("Handicapped: Missing Arm") is the more exact one */ if (
      mine.length &&
      !w.some(s => /^Incompatible/.test(s))
    )
      w.push("Incompatible with " + mine.map(x => x.n).join(", "));
  }
  if (e.enemy && ST.id.type !== "Enemy") w.push("Enemy only");
  if (e.g === "Tech Savvy" && typeof techSavvyTech === "function" && !techSavvyTech(ST).length) w.push(TECH_SAVVY_MSG);
  w.push(...banReasons(ST, e));
  // a header's own Corruption Stage; else its group's: Righteous Blessed Traits need Blessed, Tainted Curse Traits Blemished or Higher
  const m =
    (e.meta || "").match(/Corruption Stage: (\w+)(?: Or (Higher|Lower))?/i) ||
    (e.g === "Blessing Traits" && e.s === "Righteous"
      ? [, "Blessed"]
      : e.g === "Curse Traits" && e.s === "Tainted"
        ? [, "Blemished", "Higher"]
        : null);
  const sf = regRule(ST, "stageFree"); // Yin Yang Mastery: Sacratus and Sanitization Traits at any Corruption Stage
  if (m && ST.id.type !== "Enemy" && !ST.cur.compOf && !(typeof sf === "function" && sf(e))) {
    const need = STAGE_ORDER.indexOf(m[1]);
    const have = STAGE_ORDER.indexOf(C.stage);
    if (need >= 0) {
      if (m[2] === "Higher" && have < need)
        w.push("Needs Corruption Stage " + m[1] + " or higher (now " + C.stage + ")");
      else if (m[2] === "Lower" && have > need) w.push("Needs Corruption Stage " + m[1] + " or lower");
      else if (!m[2] && m[1] !== "Any" && have !== need) w.push("Needs Corruption Stage " + m[1]);
    }
  }
  const rm = (e.meta || "").match(/Requires ([^|]+)/);
  if (rm && !e.req && /Characteristic|Trait/.test(e.b)) {
  }
  return w;
}

// ======================= S5 CHARACTERISTICS =======================
function groupsOf(book) {
  const g = [];
  E.forEach(e => {
    if (e.b !== book) return;
    const id = e.g + (e.s ? " · " + e.s : "");
    if (!g.includes(id)) g.push(id);
  });
  return g;
}
function renderPicker(kind, books) {
  const P = ST.ui["pick_" + kind] || (ST.ui["pick_" + kind] = { book: books[0], group: "", q: "", sel: "" });
  if (!books.includes(P.book)) P.book = books[0];
  const un = anySecOf(ST),
    locked = e => !P.showLocked && !!lockReason(ST, e, un);
  const groups = groupsOf(P.book).filter(
    id => P.showLocked || E.some(e => e.b === P.book && e.g + (e.s ? " · " + e.s : "") === id && !genLock(ST, e))
  );
  if (!groups.includes(P.group)) P.group = groups[0] || "";
  const q = (P.q || "").toLowerCase();
  const all = E.filter(
    e =>
      e.b === P.book &&
      (q ? (e.n + " " + (e.x || "")).toLowerCase().includes(q) : e.g + (e.s ? " · " + e.s : "") === P.group)
  );
  const list = all.filter(e => !locked(e)).slice(0, 400),
    hidden = all.length - all.filter(e => !locked(e)).length;
  if (!list.some(e => e.key === P.sel)) P.sel = list[0] ? list[0].key : "";
  const e = BYKEY[P.sel];
  const BL = {
    Body: "Body Characteristics",
    Soul: "Soul Characteristics",
    Physical: "Physical Traits",
    Magic: "Magic Traits",
    BCTrait: "Blessing & Curse Traits",
    Item: "Items"
  };
  let h = `<div class="row"><div><label>Book</label>${sel(
    `ui.pick_${kind}.book`,
    books.map(b => [b, BL[b] || b]),
    P.book
  )}</div><div><label>Group</label>${sel(`ui.pick_${kind}.group`, groups, P.group, q ? "disabled" : "")}</div><div><label>Search all text</label>${txt(`ui.pick_${kind}.q`, P.q, 'placeholder="type and press Enter"')}</div></div>
   <div class="row" style="margin-top:8px"><div style="flex:3"><label>${list.length} entries${hidden ? ` · ${hidden} locked (requirements not met)` : ""}</label>${sel(
     `ui.pick_${kind}.sel`,
     list.map(x => [x.key, x.n + (q ? "  (" + x.g + (x.s ? " · " + x.s : "") + ")" : "")]),
     P.sel
   )}</div><div class="shrink"><label>&nbsp;</label><button class="primary" data-a="addEntry" data-k="${kind}">Add</button></div></div>${books.some(b => b === "Body" || b === "Soul") ? `<div class="tiny" style="margin-top:4px">${chk(`ui.pick_${kind}.showLocked`, P.showLocked, "Show locked entries (Genitals or Main requirement not met)")}</div>` : ""}`;
  if (e) {
    const fake = { tier: 0, tier2: 0, v: e.v ? e.v[1] : 0, k: {}, c: {} };
    const w = reqCheck(e);
    const lim =
      e.max && kind === "chars"
        ? ST.chars.filter(
            o => BYKEY[o.key] && BYKEY[o.key].g === e.g && BYKEY[o.key].s === e.s && BYKEY[o.key].b === e.b
          ).length
        : 0;
    h += `<div class="card" style="margin-top:8px"><b>${esc(e.n)}</b> ${implChip(e)}<span class="muted small">${esc(e.b)} · ${esc(e.g)}${e.s ? " · " + esc(e.s) : ""}${e.max ? ` · max ${e.max} (${lim} taken)` : ""}</span>${e.meta ? `<div class="small muted">${esc(e.meta)}</div>` : ""}
     <div style="margin-top:4px">${entryModChips(e, fake)}</div>${boostsFor(ST, e)
       .map(([s, t]) => `<div class="small boostnote">★ <b>${esc(boostLabel(s))}:</b> ${esc(t)}</div>`)
       .join(
         ""
       )}${w.map(x => `<div class="warnline">⚠ ${esc(x)}</div>`).join("")}${e.max && lim >= e.max ? `<div class="warnline">⚠ Group limit reached (${e.max})</div>` : ""}
     <div class="entry-text">${esc(((e.d ? e.d + "\n\n" : "") + (e.x || "")).trim() || "(no rule text)")}</div>${e.note ? `<div class="note">${esc(e.note)}</div>` : ""}</div>`;
  }
  return h;
}
// "by hand": the sheet stops automating this entry (its records and rules); fixed modifiers from its table still apply
const HAND_TIP = `<h5>Handle by hand</h5><div style="max-width:320px">The sheet stops doing this entry's automatic effects: start-of-turn and on-hit effects, roll changes, worked-out modifiers and rule changes. Fixed modifiers from its table still apply, and its Use button or roll option still works. Apply the rest from its rule text.</div>`;
function handChk(kind, i, o, e) {
  return regActs(REGS[e.n])
    ? `<div class="tiny handchk" data-tip="${tip(HAND_TIP)}">${chk(`${kind}.${i}.manual`, !!o.manual, "by hand")}</div>`
    : "";
}
// implementation advisories (window.IMPL, written by the build from the unimplemented-entries report): an entry that isn't
// fully automated gets a ⚠ chip whose hover text says what the sheet applies and what is left to apply by hand, and a toast
// when it is added
const implOf = e => e && (window.IMPL || {})[e.n];
function implText(e) {
  const x = implOf(e);
  if (!x) return "";
  return x.s === "partial"
    ? "Partly manual." + (x.w && x.w !== "." ? " Applied by the sheet: " + x.w : "") + " Apply by hand: " + x.m
    : x.s === "narrative"
      ? "Manual (GM): the sheet doesn't automate it on purpose; apply it from the rule text." + (x.m ? " " + x.m : "")
      : "Manual: the sheet doesn't apply its effects; apply them by hand." + (x.m ? " " + x.m : "");
}
const implLabel = x => (x.s === "partial" ? "partly manual" : x.s === "narrative" ? "manual (GM)" : "manual");
// the log line when a marked entry's ability, special roll or Trait Spell is used: what the player still applies by hand
function implLog(n) {
  const x = n && (window.IMPL || {})[n];
  return x
    ? " · ⚠ by hand (" + n + "): " + (x.s === "narrative" ? "apply it from the rule text" : x.m.replace(/.$/, ""))
    : "";
}
function implChip(e, short) {
  const x = implOf(e);
  if (!x) return "";
  return `<span class="chip impl impl-${x.s}" data-tip="${tip(`<h5>${esc(e.n)}: ${implLabel(x)}</h5><div style="max-width:340px">${esc(implText(e))}</div>`)}">⚠${short ? "" : " " + implLabel(x)}</span>`;
}
function implAdvise(e) {
  const x = implOf(e);
  if (x && typeof showToast === "function") showToast("⚠ " + e.n + ": " + implLabel(x) + " (hover its ⚠ for details)");
}
// chosen-entry list in a card whose title folds it (like every other card)
function ownedCard(title, kind, arr) {
  return `<div class="card" style="margin-top:12px"><h4>${title} <span class="r small muted">${arr.length} · click the title to collapse or expand</span></h4>${renderOwned(kind, arr)}</div>`;
}
function renderOwned(kind, arr) {
  if (!arr.length) return `<div class="muted small" style="margin-top:10px">None yet.</div>`;
  return `<div class="tw" style="margin-top:12px"><table class="ownedtbl"><tr><th>#</th><th>${kind === "traits" ? "Trait" : "Characteristic"}</th><th>Options</th><th>Applied modifiers</th><th>On</th><th></th></tr>
  ${arr
    .map((o, i) => {
      const e = BYKEY[o.key];
      if (!e)
        return `<tr><td>${i + 1}</td><td colspan="5" class="badline">Unknown entry ${esc(o.key)} <button class="sm danger" data-a="rmEntry" data-k="${kind}" data-i="${i}">✕</button></td></tr>`;
      // Keep the saved pick visible, but lock its On switch. GK
      const noBreasts = kind === "chars" && ST.id.noBreasts && breastCharacteristic(e),
        w = reqCheck(e, o).filter(x => !/Incompatible/.test(x) || true);
      return `<tr><td class="oc-c">${i + 1}</td><td class="oc-n"><b>${esc(e.n)}</b>${implChip(e)}<div class="tiny muted">${esc(e.b)} · ${esc(e.g)}${e.s ? " · " + esc(e.s) : ""}</div>${e.meta ? `<div class="tiny muted">${esc(e.meta)}</div>` : ""}${w.map(x => `<div class="warnline tiny">⚠ ${esc(x)}</div>`).join("")}${(() => {
        const wg = kind === "chars" && WEIGHT_OPP[e.n] ? weightGrant(ST) : null;
        return wg && wg.n !== e.n
          ? `<div class="tiny"><span class="chip" title="Set aside while ${esc(wg.via)} grants ${esc(wg.n)}">inactive: ${esc(wg.via)} (${esc(wg.n)})</span></div>`
          : "";
      })()}${o.by ? `<div class="tiny"><span class="chip">given by ${esc(o.by)}</span></div>` : ""}${o.noBreastsRestore != null ? `<div class="tiny"><span class="chip" title="Restored when No Breasts is turned off">inactive: No Breasts</span></div>` : ""}${o.metaOff && o.on === false ? (o.metaOff === "Clit" ? `<div class="tiny"><span class="chip" title="Cock Metamorphose: back on when the Clit returns">inactive: Clit is a Cock</span></div>` : `<div class="tiny"><span class="chip" title="Cock Metamorphose: back on when the Cock returns">inactive: no Cock</span></div>`) : ""}${kind === "traits" && ST.id.type === "Enemy" ? chk(`${kind}.${i}.free`, o.free, "free (prerequisite)") : ""}</td>
    <td class="oc-f" style="min-width:200px">${entryControls(kind, i, o, e)}</td><td class="oc-f" style="min-width:200px">${entryModChips(e, o)}<details class="more"><summary>Rule text ▾</summary><div class="entry-text">${esc(((e.d ? e.d + "\n\n" : "") + (e.x || "")).trim())}</div>${e.note ? `<div class="note">${esc(e.note)}</div>` : ""}</details>${kind === "traits" ? `<div class="small" style="margin-top:4px">${esc(entrySummary(e))}</div>` : ""}</td>
    <td class="oc-c">${chk(`${kind}.${i}.on`, o.on !== false, "", noBreasts ? 'disabled title="Disabled while No Breasts is on"' : "")}${handChk(kind, i, o, e)}</td><td class="oc-c"><button class="sm" data-a="mvEntry" data-k="${kind}" data-i="${i}" data-d="-1">↑</button><button class="sm danger" data-a="rmEntry" data-k="${kind}" data-i="${i}">✕</button></td></tr>`;
    })
    .join("")}</table></div>`;
}
function renderS5() {
  let h = `<div class="card"><h4>Add Characteristic</h4>${renderPicker("chars", ["Body", "Soul"])}</div>${ownedCard("Chosen Characteristics", "chars", ST.chars)}`;
  h += `<div class="card" style="margin-top:12px"><h4>Base Stats (manual entry)</h4><div class="grid g4">
   ${[
     ["HP", "Default HP pool"],
     ["MM", "Default MM"],
     ["MR", "Default MR"],
     ["SP", "Default SP"],
     ["AP", "Default AP"],
     ["TP", "Default TP"],
     ["BPD", "Base Physical (info)"],
     ["EPD", "Extra Physical"],
     ["SD", "Spell Damage"]
   ]
     .map(([k, l]) => `<div><label>${l}</label>${num("base." + k, ST.base[k])}</div>`)
     .join("")}</div>
   <div class="small muted" style="margin-top:6px">Level-1 defaults: HP 200 · MM 1000 · MR 20 · SP 20 · AP 2 · TP 2 · BPD 2 · EPD 0 · SD 0. Body-part HP distribution is edited in the Combat Dashboard (Max column). Use the Manual columns of the modifier tables for one-off adjustments.</div>
   <div class="row" style="margin-top:8px"><div><label>Kinks & Limits</label><textarea data-bind="id.kinks" rows="2">${esc(ST.id.kinks)}</textarea></div><div><label>Other notes</label><textarea data-bind="id.other" rows="2">${esc(ST.id.other)}</textarea></div></div></div>`;
  return sec("s5", "6 · Characteristics", `${ST.chars.length} chosen · Body & Soul · modifiers apply automatically`, h);
}
// ======================= S6 TRAITS =======================
function renderS6() {
  const TB = { Physical: ["Physical"], Magic: ["Magic"], "Blessing & Curse Traits": ["BCTrait"] };
  const tab = Object.hasOwn(TB, ST.ui.traitTab) ? ST.ui.traitTab : "Physical"; // only the three tab names (it is shown as markup)
  const books = TB[tab];
  const filtered = ST.traits;
  const isE = ST.id.type === "Enemy";
  let h = `<div class="tabs">${["Physical", "Magic", "Blessing & Curse Traits"].map(t => `<button class="${t === tab ? "on" : ""}" data-a="traitTab" data-k="${t}">${t}</button>`).join("")}<span class="small muted" style="margin-left:auto">${isE ? `Traits ${C.tpUsed} / ${C.traitLimit}` : `TP used ${C.tpUsed} / ${C.stats.TP}${C.stats.TPM ? " (+" + C.stats.TPM + " Magic-only)" : ""}${C.stats.TPP ? " (+" + C.stats.TPP + " Physical-only)" : ""}`}${regRule(ST, "dwUpgrades") ? " · Dedicated Warrior upgrades active" : ""}</span></div>
   <div class="card"><h4>Add ${tab} Trait</h4>${renderPicker("traits_" + tab.replace(/\W/g, ""), books)}</div>${grantedHTML()}${itemGrantedHTML()}${ownedCard("Chosen Traits", "traits", filtered)}`;
  return sec("s6", "8 · Traits", `${ST.traits.length} traits · effect summaries & conditional modifiers`, h);
}
// ======================= S8 BLESSINGS & CURSES =======================
const BC_LOCS = [
  ["Head", 20],
  ["Shoulders", 5],
  ["Upper Arm", 10],
  ["Lower Arm", 10],
  ["Chest", -5],
  ["Breast", -10],
  ["Stomach", -5],
  ["Pussy", -20],
  ["Cock", -20],
  ["Balls", -20],
  ["Ass", -10],
  ["Hips", -5],
  ["Upper Leg", -5],
  ["Lower Leg", 5]
];
const BLESS_TIERS = [
  [20, "Sympathetic (20)"],
  [40, "Giving (40)"],
  [60, "Generous (60)"],
  [80, "Cherishable (80)"],
  [100, "Altruistic (100)"]
];
function renderS8() {
  const P = ST.ui.pick_bc || (ST.ui.pick_bc = { kind: "Curse", sel: "", str: 50, loc: "Stomach" });
  const list = E.filter(e => e.b === P.kind);
  if (!list.some(e => e.key === P.sel)) P.sel = list[0].key;
  const e = BYKEY[P.sel];
  let h = `<div class="card"><h4>Add Blessing or Curse</h4><div class="row"><div><label>Kind</label>${sel(
    "ui.pick_bc.kind",
    [
      ["Blessing", "Chaste Blessing"],
      ["Curse", "Lewd Curse"]
    ],
    P.kind
  )}</div><div><label>Name</label>${sel(
    "ui.pick_bc.sel",
    list.map(x => [x.key, x.n]),
    P.sel
  )}</div>
   <div><label>Strength</label>${P.kind === "Blessing" ? sel("ui.pick_bc.str", BLESS_TIERS, P.str) : num("ui.pick_bc.str", P.str, "", "min=0 max=200")}</div>${P.kind === "Blessing" && TABS.some(t => regRule(t, "generousSplit")) ? `<div><label>Generous Split</label>${sel("ui.pick_bc.sel2", [["", "— no second Blessing —"]].concat(list.filter(x => x.key !== P.sel).map(x => [x.key, x.n])), P.sel2 || "")}</div>` : ""}<div><label>Location</label>${sel(
     "ui.pick_bc.loc",
     BC_LOCS.map(([l, m]) => [l, l + (P.kind === "Curse" ? " (RES " + sgn(m) + ")" : "")]),
     P.loc
   )}</div>
   <div class="shrink"><label>&nbsp;</label><button class="primary" data-a="addBC">Place</button></div><div class="shrink"><label>&nbsp;</label><button data-a="addFavored">Add to Favored Curses</button></div></div>
   ${e ? `<div class="small muted" style="margin-top:6px">${e.act ? "Activation: " + esc(e.act) + " · " : ""}${e.trait ? "Trait: <b>" + esc(e.trait) + "</b> · " : ""}${e.counter ? "Counterpart: " + esc(e.counter) : ""}</div><details class="more"><summary>Rule text ▾</summary><div class="entry-text">${esc(e.x || "")}</div></details>` : ""}
   <div class="small muted" style="margin-top:6px">${P.kind === "Blessing" ? "Blessings raise the EP needed for future levels by their Strength (add to the Blessing EP surcharge in section 1 if you were blessed by sacrifice). Each failed Resistance vs a Curse temporarily lowers Strength by 10 (20 at 600+ PP with Ascension)." : "Resist a Curse: Resistance ≥ Curse Strength (location modifier applies). Remove during a Short/Long Rest with Resistance ≥ Strength."}</div></div>`;
  // tattoo grid
  h += `<div class="tattoo" style="margin-top:12px">${BC_LOCS.map(([l, m]) => {
    const here = ST.bc.map((o, i) => [o, i]).filter(([o]) => o.loc === l);
    const cls = here.some(([o]) => BYKEY[o.key] && BYKEY[o.key].b === "Curse") ? "c" : here.length ? "b" : "";
    return `<div class="${cls}"><b>${l}</b> <span class="tiny muted">RES ${sgn(m)}</span>${here
      .map(([o]) => {
        const ee = BYKEY[o.key];
        return `<div>${ee.b === "Curse" ? "Curse" : "Blessing"}: ${esc(ee.n)} · ${o.temp ?? o.str}</div>`;
      })
      .join("")}${here.length && isCovered(l) ? '<div class="tiny muted">hidden by clothing</div>' : ""}</div>`;
  }).join("")}</div>`;
  h += ST.bc.length
    ? `<div class="tw" style="margin-top:12px"><table class="ownedtbl"><tr><th>Name</th><th>Kind & location</th><th>Strength</th><th>Activation & effects</th><th>Modifiers / options</th><th>Active</th><th></th></tr>
   ${ST.bc
     .map((o, i) => {
       const e = BYKEY[o.key];
       if (!e) return "";
       const locMod = (BC_LOCS.find(x => x[0] === o.loc) || [0, 0])[1];
       return `<tr><td class="oc-n"><b>${esc(e.n)}</b>${implChip(e)}${e.trait ? `<div class="tiny muted">Trait: ${esc(e.trait)}</div>` : ""}${e.counter ? `<div class="tiny muted">Counterpart: ${esc(e.counter)}</div>` : ""}</td>
     <td class="oc-h">${e.b}<br>${sel(
       `bc.${i}.loc`,
       BC_LOCS.map(x => x[0]),
       o.loc
     )}${e.b === "Curse" ? `<div class="tiny">Resist modifier ${sgn(locMod)}</div>` : ""}${isCovered(o.loc) ? '<div class="tiny muted">Hidden (covered)</div>' : ""}</td>
     <td class="oc-h">${num(`bc.${i}.str`, o.str, "s")}${e.b === "Blessing" ? `<div class="tiny">Current ${num(`bc.${i}.temp`, o.temp ?? o.str, "s")}</div>${blessAffOn(ST) && e.n !== "Ascension" ? `<div class="tiny">Blessed Affinity ${sgn(blessAff(ST))} → ${bEff(ST, o)}</div>` : ""}` : ""}<div style="margin-top:4px"><button class="sm" data-a="resistCurse" data-i="${i}">${e.b === "Curse" ? "Resist" : "Resist curse here"}</button></div></td>
     <td class="small oc-f" style="min-width:240px">${e.act ? "<b>Activation:</b> " + esc(e.act) + "<br>" : ""}<details class="more"><summary>Effects ▾</summary><div class="entry-text">${esc(e.x || "")}</div></details>${bcRowHTML(i, o, e)}</td>
     <td class="oc-f" style="min-width:180px">${entryModChips(e, o)}${entryControls("bc", i, o, e)}</td>
     <td class="oc-c">${chk(`bc.${i}.dis`, !o.dis ? false : true, "disabled")}${handChk("bc", i, o, e)}</td><td class="oc-c"><button class="sm danger" data-a="rmEntry" data-k="bc" data-i="${i}">✕</button></td></tr>`;
     })
     .join("")}</table></div>`
    : `<div class="muted small" style="margin-top:10px">No Blessings or Curses.</div>`;
  h += `<div class="card" style="margin-top:12px"><h4>Favored Curses (wish-list)</h4><textarea data-bind="favored" rows="3" placeholder="One per line: curses you'd like your character to be afflicted with">${esc(ST.favored)}</textarea></div>`;
  return sec("s8", "9 · Blessings & Curses", `${ST.bc.length} placed · effects, locations, resistance`, h);
}
function isCovered(loc) {
  const map = {
    Head: "Head",
    Shoulders: "Shoulders",
    "Upper Arm": "R Upper Arm",
    "Lower Arm": "R Lower Arm",
    Chest: "Chest",
    Breast: "Chest",
    Stomach: "Stomach",
    Pussy: "Genitalia",
    Cock: "Genitalia",
    Balls: "Genitalia",
    Ass: "Ass",
    Hips: "Hips",
    "Upper Leg": "R Upper Leg",
    "Lower Leg": "R Lower Leg"
  };
  const p = map[loc];
  return p && C.cov.parts[p] && C.cov.parts[p].covered;
}

// the Ejaculation Tracker and Pregnancy cards (the Pleasure section and the beta column)
function s4CountersHTML() {
  let h = "";
  // ejaculation tracker
  if (ST.id.genitals === "Cock" || ST.id.genitals === "Both" || C.parts.some(p => /Tentacle/.test(p.n))) {
    const maxDelay = regRule(ST, "noEjacDelay") ? 0 : ejacDelayMax(ST);
    h += `<div class="card"><h4>Ejaculation Tracker</h4><div class="row"><div><label>Delays used (max ${maxDelay})</label>${num("ejac.delays", ST.ejac.delays, "s")}</div><div><label>Forced Direct chance bonus %</label>${num("ejac.bonus", ST.ejac.bonus, "s")}</div><div><label>Consecutive Willing rolls</label>${num("ejac.consec", ST.ejac.consec, "s")}</div><div><label>Refractory turns left</label>${num("ejac.refractory", ST.ejac.refractory, "s")}</div></div>
     <div class="flex" style="margin-top:8px"><button class="sm" data-a="ejaculate" data-k="Forced">Forced Ejaculation</button><button class="sm" data-a="ejaculate" data-k="Willing">Willing Ejaculation</button><button class="sm" data-a="delayEjac">Delay (0 AP)</button></div>
     <div class="small muted" style="margin-top:6px">Willing chance by consecutive rolls: 1–2 top 20% · 3–4 top 40% · 5–6 top 60% · 7–8 top 80% · 9 = 100%. Ejaculation: PP −800, Refractory 1 turn per Cock/Tentacle. Willing ejaculation Mana loss to opponent: Outside −25 · Oral −50 · Ass −100 · Pussy −200.</div></div>`;
  }
  // pregnancy
  if (ST.id.genitals !== "Cock") {
    if (C.flags.noPreg && !ST.preg.stage)
      h += `<div class="card"><h4>Pregnancy</h4><div class="small muted">Can't be impregnated (infertile Womb).</div></div>`;
    else
      h += `<div class="card"><h4>Pregnancy</h4><div class="row"><div><label>Stage</label>${sel(
        "preg.stage",
        [
          [0, "Not pregnant"],
          [1, "Stage 1"],
          [2, "Stage 2"],
          [3, "Stage 3"],
          [4, "Stage 4"],
          [5, "Stage 5"],
          ["B", "After birth (5 turns)"]
        ],
        ST.preg.stage
      )}</div><div><label>Speed</label>${sel("preg.mode", ["Fast", "Slow"], ST.preg.mode)}</div><div><label>Turns pregnant</label>${num("preg.turn", ST.preg.turn, "s")}</div></div>
     ${ST.preg.stage ? `<div class="small" style="margin-top:6px">${pregText()}</div>` : `<div class="small muted" style="margin-top:6px">Impregnation resist: Resistance ≥ opponent's Lewd/Violate dice + 10 × consecutive creampies. Stages advance automatically with turns (Fast: 2 turns/stage, Slow: 20) starting 5 turns after impregnation.</div>`}</div>`;
  }
  return h;
}
