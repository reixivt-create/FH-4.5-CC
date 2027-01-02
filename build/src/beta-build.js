// ======================= NEW LAYOUT: BUILD PAGE (beta) =======================
// The Sheet page's Build tab, from the mockup: a section list on the left (Identity, Level & EP, Characteristics, Traits,
// Blessings & Curses, Base stats & notes), the sections in the middle, and Live stats on the right. Live stats shows every
// stat with its sources on hover; a pending choice (a level-up pick, or a Characteristic or Trait being previewed in its
// picker) shows there first as old → new, before it is confirmed; with nothing pending it shows what changed since the Build
// page was opened. Every field binds the same character data as the classic sections (id.*, lvl.*, enemy.*, base.*, the
// entry lists) and every button runs the classic action (levelUp, awardEP, addEntry, rmEntry, mvEntry, traitTab…).
const BB_SECS = [
  ["id", "Identity"],
  ["lvl", "Level & EP"],
  ["chars", "Characteristics"],
  ["traits", "Traits"],
  ["bc", "Blessings & Curses"],
  ["notes", "Base stats & notes"]
];
const BB_BASE = {}; // per character: stat values when the Build page was opened (Live stats compares with them)
// a classic section's body without its fold (renderS8, renderS5a)
function bbSecBody(html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  const b = t.content.querySelector(".body");
  return b ? b.innerHTML : html;
}
const bbChip = (k, v, lab, on, sub, why) =>
  `<button class="bbch ${on ? "on" : ""}" data-a="bbSet" data-k="${k}" data-v="${esc(v)}" ${why ? `disabled title="${esc(why)}"` : ""}><b>${lab}</b>${sub ? `<span>${sub}</span>` : ""}</button>`;

function bbPage() {
  const id = TAB_ID(ST);
  if (!BB_BASE[id]) BB_BASE[id] = bbVals(C, ST);
  const isE = ST.id.type === "Enemy";
  const nav = BB_SECS.filter(([k]) => !(isE && k === "lvl"))
    .map(
      ([k, l]) =>
        `<button class="bbs-${k}" data-a="bbJump" data-v="${k}"><span class="bbic" aria-hidden="true">${BB_IC[k] || ""}</span>${esc(l)}</button>`
    )
    .join("");
  return `<div class="bbuild"><nav class="bbnav" aria-label="Build sections">${nav}<div class="tiny muted bbsaved">Saved in this browser · changes apply at once</div></nav>
   <div class="bbmain">${bbIdentity()}${isE ? "" : bbLevel()}${bbChars()}${bbTraits()}${bbCard("bc", "Blessings & Curses", `${ST.bc.length} placed · effects, locations, resistance`, bwBrowser("bc"))}${bbNotes()}</div>
   ${bbAside()}</div>`;
}

// Live stats: beside the sections; on a phone one line above them that opens (HP still to hand out always shows)
function bbAside(gear) {
  if (!betaPhone()) return `<aside class="bbstats" aria-label="Live stats">${bbStats(gear)}</aside>`;
  const s = C.stats;
  return `<aside class="bbstats" aria-label="Live stats"><details data-a="bbStOpen" ${ST.ui.bbStOpen ? "open" : ""}><summary><b>Live stats</b> <span class="small muted">HP ${s.HP} · Mana ${s.MM} · AP ${s.AP} · SP ${s.SP}${gear ? ` · Weight ${C.weight} / ${s.WC}` : ""}</span></summary>${bbStats(gear)}</details>${ST.ui.bbStOpen ? "" : hpGiveHTML(ST, C)}</aside>`;
}
// Mana and SP that were full follow their maximum while a character is built or geared (outside battle). Kept here, not saved: what the
// maxima were when this character was last drawn
const MAX_WAS = new WeakMap();
function maxFollow(st) {
  const was = MAX_WAS.get(st),
    s = C.stats,
    rite = riteOn(st); // Rite: "Raising it does not Recover Any HP or Mana"
  let ch = 0;
  if (was && !st.cur.inBattle && was.uid === st.uid && was.rite === rite)
    [
      ["mm", s.MM],
      ["sp", s.SP]
    ].forEach(([k, mx]) => {
      if (mx !== was[k] && (st.cur[k] | 0) === was[k] && mx >= 0) {
        st.cur[k] = mx;
        ch = 1;
      }
    });
  MAX_WAS.set(st, { uid: st.uid, mm: s.MM, sp: s.SP, rite });
  if (!ch) return;
  C = compute(st);
  persist();
}
// an added entry that still has a choice to make: its options were left as they came (ui.bbAsk, set when it is added), or nothing of
// its list is chosen yet
function bbAsks(kind, o, e) {
  const A = ST.ui.bbAsk || {};
  if (A[o.id] && !(o.tier | 0) && !(o.tier2 | 0)) return "Needs a choice";
  if (/>(No [A-Z][\w ]+ (chosen|unlocked)|None chosen)/.test(entryModChips(e, o))) return "Nothing chosen yet";
  return "";
}
const bbAskN = (kind, L) => {
  const n = L.filter(o => BYKEY[o.key] && bbAsks(kind, o, BYKEY[o.key])).length;
  return n ? ` · <span class="bbask">${n} need${n > 1 ? "" : "s"} a choice</span>` : "";
};
// ---- Identity: type, name, player, picture, genitals; an Enemy's Category and Horde; forms and Mech
function bbIdentity() {
  const t = ST.id.type,
    isE = t === "Enemy";
  const types = [
    ["Heroine", "Corruption −20 at the start"],
    ["Villain", "Corruption 40"],
    ["Distinguished", "Corruption 0"],
    ["Enemy", "Category sets the stats"]
  ];
  const gen = [
    ["Pussy", "Pussy chart"],
    ["Cock", "Cock chart"],
    ["Both", "both charts"],
    ["None", "no genitals"]
  ];
  // No Breasts turns off Breast and Nipple picks until switched back on. GK
  let h = `<div class="bbgrid2"><div>${picHTML()}</div><div class="bbfields">
    <label>Name ${txt("id.name", ST.id.name)}</label><label>Player ${txt("id.player", ST.id.player)}</label></div></div>
   <div class="bblbl">Character type</div><div class="bbchips">${types.map(([v, s]) => bbChip("id.type", v, v, t === v, s)).join("")}</div>
   <div class="bblbl">Genitals <span class="muted">· chooses the Sensitivity chart${hasHenshin(ST) ? " · " + esc(formName(ST)) + " only" : ""}</span></div><div class="bbchips">${gen.map(([v, s]) => bbChip("id.genitals", v, v, ST.id.genitals === v, s)).join("")}</div>${tcBuildRow(ST)}
   <div class="bbtoggles">${t === "Villain" || t === "Distinguished" ? chk("id.heroineDice", ST.id.heroineDice, "Use the Heroine dice rules") : ""}${chk("id.curseApp", !!ST.id.curseApp, "Curse Application: offer a Curse Roll after a top-20% Attack, Lewd or Violate lands")}${chk("id.noBreasts", !!ST.id.noBreasts, "No Breasts (disables Breast/Nipple Characteristics and restores them when turned off)" + (hasHenshin(ST) ? " · " + formName(ST) + " only" : ""))}</div>`;
  if (isE) {
    const ec = ENEMY[ST.enemy.cat] || ENEMY.Devil,
      u = hordeUnit(ST.enemy.members || 1);
    h += `<div class="bblbl">Category <span class="muted">· sets every roll's die, Mana, MR, SP, AP and the EP for defeating it</span></div>
     <div class="bbchips">${CAT.map(c => {
       const x = ENEMY[c];
       return bbChip("enemy.cat", c, c, ST.enemy.cat === c, `d${x.dice} · ${x.MM} MM · ${x.AP} AP · EP ${x.ep}`);
     }).join("")}</div>
     <div class="bbfields bbf3"><label>Main Body HP (GM set) ${num("enemy.hp", ST.enemy.hp)}</label><label>Trait limit <input class="n" value="${C.traitLimit}" disabled></label><label>EP reward <input class="n" value="${ST.cur.dupOf ? 0 : ec.ep * (regRule(ST, "doubleEP") ? 2 : 1)}" disabled></label></div>
     <div class="small muted">SP ${ec.SP} · MM ${ec.MM} · MR ${ec.MR} · AP ${ec.AP} · dice d${ec.dice} · Spells up to ${ec.tier}</div>
     <div class="bbtoggles">${chk("enemy.infMana", ST.enemy.infMana, "Infinite Mana (no Mana spent; Spells up to the Category's tier)")}${chk("enemy.horde", ST.enemy.horde, "This is a Horde of identical members")}</div>
     ${ST.enemy.horde ? `<div class="bbfields bbf3"><label>Members ${num("enemy.members", ST.enemy.members, "", "min=1")}</label><label>Unit size <input value="${esc(u.name)} (${esc(u.size)})" disabled></label><label>Offensive dice <input value="d${ec.horde}" disabled></label></div><div class="small muted">One roll for the whole horde. Direct damage ×${u.idx}, part HP × ${ST.enemy.members}, AOE / Omni taken ×${u.idx} / ×${u.idx * 2}.</div>` : ""}
     <div class="small muted">Enemies have no Corruption, EP or Trait Points; prerequisite traits are granted free (tick “free” on a trait).</div>`;
  } else
    h += `<div class="small muted">Type sets the default stats, dice rules and starting Corruption. Enemies use their Category instead.</div>`;
  const fm = bfForms() + bfMech();
  if (fm) h += `<div class="bbsub">${fm}</div>`;
  return bbCard("id", "Identity", isE ? "Enemy · " + esc(ST.enemy.cat) : esc(t), h);
}

// ---- Level & EP: the level, EP and what the next level needs; with enough EP, pick the upgrade (and an optional Sacrifice
// Exchange) and confirm, previewed in Live stats first; earlier levels' choices stay editable
// a Faithful Companion picks Two Upgrades of its own each level (P.up, P.up2)
const BB_FC = () => Object.keys(FC_UP).map(k => [k, (k === "TP" ? "Trait" : k) + " +" + FC_UP[k]]);
const BB_UPS = () => (ST.cur.compOf ? BB_FC() : bbUps());
const bbUps = () =>
  [
    ["HP", "HP +20"],
    ["MM", "MM +50"],
    ["MR", "MR +5"],
    ["SP", "SP +2"]
  ]
    .concat(regRule(ST, "mechSuit") ? [["MECHBAT", "Mech Battery +50"]] : [])
    .concat((C.stats.HAIRMR | 0) > 0 ? [["HAIRMR", "Hair MR +5"]] : [])
    .concat((C.stats.HAIRMM | 0) > 0 ? [["HAIRMM", "Hair MM +50"]] : []);
const BB_SAC = [
  ["HP", "40 HP"],
  ["MM", "100 MM"],
  ["MR", "10 MR"],
  ["SP", "4 SP"]
];
function bbLevel() {
  const need = C.epNeed,
    L = ST.lvl.level,
    P = ST.ui.lvPick || {},
    ready = ST.lvl.ep >= need,
    comp = !!ST.cur.compOf,
    noSac = comp || regRule(ST, "doubleEPNeed");
  const pick = (k, v, lab, on) =>
    `<button class="bbch ${on ? "on" : ""}" data-a="bbLv" data-k="${k}" data-v="${esc(v)}"><b>${esc(lab)}</b></button>`;
  let h = `<div class="bblv"><div class="bblvn"><span class="muted small">Level</span><b class="num">${L}</b></div><div class="bblvep"><div class="small">EP <b>${ST.lvl.ep}</b> / ${need} · next level at ${need} <span class="muted" style="cursor:help" data-tip="${esc("Requirement = 100 + 20 × (Level − 1) + self-given Blessings + EP from blessing others (Blessings received from others add nothing)" + (noSac ? " · ×2 (Immortal)" : ""))}">how ?</span></div>${bar(ST.lvl.ep, need)}</div></div>`;
  if (ready) {
    h += `<div class="bbcall"><b>Enough EP for Level ${L + 1}.</b> Pick ${comp ? "two upgrades" : "one upgrade"}${noSac ? "" : "; you can also make one Sacrifice Exchange"}. Both show in Live stats before you confirm.
     <div class="bblbl">Level ${L + 1} ${comp ? "first upgrade" : "upgrade · pick one"}</div><div class="bbchips">${BB_UPS()
       .map(([v, l]) => pick("up", v, l, P.up === v))
       .join("")}</div>
     ${
       comp
         ? `<div class="bblbl">Level ${L + 1} second upgrade · it can be the same one</div><div class="bbchips">${BB_UPS()
             .map(([v, l]) => pick("up2", v, l, P.up2 === v))
             .join("")}</div>`
         : noSac
           ? `<div class="small muted">Immortal: no Sacrifice Exchange.</div>`
           : `<div class="bblbl">Sacrifice Exchange · optional, 1 Trait Point each way</div><div class="bbchips">${pick("dir", "toTrait", "Stat → Trait", (P.dir || "toTrait") === "toTrait")}${pick("dir", "toStat", "Trait → Stat", P.dir === "toStat")}</div><div class="bbchips">${pick("stat", "", "No exchange", !P.stat)}${BB_SAC.map(([v, l]) => pick("stat", v, l, P.stat === v)).join("")}</div>`
     }
     <button class="primary bbgo" data-a="bbLvGo" ${P.up && (!comp || P.up2) ? "" : 'disabled title="Pick the upgrade first"'}>Confirm Level ${L + 1}</button></div>`;
  }
  h += `<div class="bbfields bbf3"><label>Level ${num("lvl.level", L, "", "min=1")}</label><label>EP ${num("lvl.ep", ST.lvl.ep)}</label><label>EP from blessing others ${num("lvl.surcharge", ST.lvl.surcharge, "", 'title="Tally by hand: each Blessing this character gives another character adds its Strength (Reverence: half). Blessings received from others add nothing."')}</label></div>
   <div class="small muted">Self-given Blessings add ${blessEP(ST)} to the requirement. Traits earned from levels: <b>${C.levelTraits || 0}</b> (every ${2 / (C.flags.tpRate || 1)} levels; the interval doubles after every 5 traits).</div>${gemLvlHTML()}
   ${ST.id.type !== "Enemy" && regRule(ST, "doubleEP") ? `<div class="small"><span class="chip">Reward Double EP when Defeated</span> whoever defeats them gets twice the EP</div>` : ""}<div class="bbaward"><span class="small">Award EP for defeating</span>${sel(
     "",
     [
       ["10", "Lowly (10)"],
       ["25", "Monstrous (25)"],
       ["50", "Devil (50)"],
       ["75", "Fiend (75)"],
       ["100", "Lord (100)"],
       ["200", "PC +5 levels (200)"],
       ["180", "PC +4 (180)"],
       ["160", "PC +3 (160)"],
       ["140", "PC +2 (140)"],
       ["120", "PC +1 (120)"],
       ["100", "PC same level (100)"],
       ["80", "PC −1 (80)"],
       ["60", "PC −2 (60)"],
       ["40", "PC −3 (40)"],
       ["20", "PC −4 (20)"]
     ],
     "",
     'id="epPick" style="width:auto"'
   )}${sel("", [["", "for Defeating…"]].concat(TABS.filter(t => t !== ST).map(t => [TAB_ID(t), tabName(t) + (t.cur.epX2 ? " (Double EP)" : "")])), "", 'id="epWho" style="width:auto" title="Who was Defeated: a Duplicate or a Doll gives no EP"')}<label class="inline small" title="The defeated character had Special (or another Reward Double EP when Defeated)"><input type="checkbox" id="epX2"> ×2 EP (Special)</label><button class="sm" data-a="awardEP">Award</button></div>`;
  // earlier levels: each level's upgrade and exchange, still editable
  const early = regRule(ST, "earlySacrifice");
  let rows = "";
  for (let k = early ? 1 : 2; k <= L; k++) {
    const s = ST.lvl.sac[k] || {};
    rows += `<div class="bbearly"><b>Lv ${k === 1 ? "1 (Early)" : k}</b>${
      k === 1
        ? `<span class="muted small">Early Sacrifice Exchange</span>`
        : sel(
            `lvl.ups.${k}`,
            [["", "No upgrade"]].concat(
              BB_UPS(),
              ST.lvl.ups[k] && !BB_UPS().some(([v]) => v === ST.lvl.ups[k]) ? [[ST.lvl.ups[k], ST.lvl.ups[k]]] : []
            ),
            ST.lvl.ups[k] || "",
            'aria-label="Upgrade"'
          ) +
          (comp
            ? sel(
                `lvl.ups2.${k}`,
                [["", "No upgrade"]].concat(BB_UPS()),
                (ST.lvl.ups2 || {})[k] || "",
                'aria-label="Second upgrade"'
              )
            : "")
    }${
      noSac
        ? ""
        : sel(
            `lvl.sac.${k}.dir`,
            [
              ["toTrait", "Stat → Trait"],
              ["toStat", "Trait → Stat"]
            ],
            s.dir || "toTrait",
            'aria-label="Exchange direction"'
          ) + sel(`lvl.sac.${k}.stat`, [["", "No exchange"]].concat(BB_SAC), s.stat || "", 'aria-label="Exchange"')
    }</div>`;
  }
  h += `<details class="bbmore" ${ST.ui.bbEarly ? "open" : ""} data-a="bbEarly"><summary>Earlier levels <span class="muted">${rows ? "each level's upgrade and Sacrifice Exchange" : "none yet"}</span></summary>${rows || `<div class="small muted">Level 1, no level-ups yet.</div>`}</details>`;
  return bbCard("lvl", "Level & EP", `Level ${L} · EP ${ST.lvl.ep} / ${need}`, h);
}

// ---- an owned Characteristic or Trait: name, where it's from, its modifiers, its options, on / by hand, order, rule text
// ---- v0.7.27: an owned entry's options in the new style. Every control writes the same field as the classic one (tier, tier2,
// v, k, c, boost, tierB, manual) through the same paths; the registry's own controls (entryUI) and the detailed editors (ADV,
// the Tentacles card) open inside the entry's row instead of the separate "Detailed editors" fold.
// one choice of a tier list as a card: its name, what is in brackets as a subtitle, its modifiers
const bbTierChips = t =>
  chipsFor(t[1] || {}) +
  Object.entries(t[2] || {})
    .map(([k, ex]) => {
      const p = parseKey(k);
      return `<span class="chip">${esc(keyLabel(p.k, p.z))} ${esc(String(ex).replace(/\bV\b/g, "X"))}</span>`;
    })
    .join("");
function bbTierPick(kind, i, o, e, f) {
  const L = f === "tier2" ? e.t2 : e.t,
    cur = Math.min(L.length - 1, (f === "tier2" ? o.tier2 : o.tier) | 0);
  const R = REGS[e.n] || {};
  const lab = (f === "tier2" ? R.tier2Label : R.tierLabel) || (f === "tier2" ? "Second choice" : "Choose one");
  const cards = L.map((t, j) => {
    const m = /^(.*?)\s*\((.+)\)\s*$/.exec(t[0]),
      nm = m ? m[1] : t[0],
      sub = m ? m[2] : "",
      ch = bbTierChips(t);
    return `<button class="bbtc${j === cur ? " on" : ""}" data-a="bbTier" data-k="${kind}" data-i="${i}" data-f="${f}" data-v="${j}" aria-pressed="${j === cur}"><b>${esc(nm)}</b>${sub ? `<span class="tiny muted">${esc(sub)}</span>` : ""}${ch ? `<span class="bbtcm">${ch}</span>` : ""}</button>`;
  }).join("");
  return `<div class="bbopt"><span class="bbol">${esc(lab)}</span><div class="bbtcs${L.length > 6 ? " long" : ""}" role="group" aria-label="${esc(e.n)}: ${esc(lab)}">${cards}</div></div>`;
}
// k options (pick any number of each): one row per option with what it gives, its count and its maximum; the total chosen on top
function bbKList(kind, i, o, e) {
  const tot = Object.values(o.k || {}).reduce((a, b) => a + (b | 0), 0);
  const rows = e.k
    .map((k, j) => {
      const n = (o.k || {})[j] | 0,
        mx = k[2],
        m = /^(.*?)\s*\((.+)\)\s*$/.exec(k[0]);
      return `<div class="bbkr${n ? " on" : ""}"><span class="bbkn"><b>${esc(m ? m[1] : k[0])}</b><span class="tiny muted">${esc(
        m
          ? m[2]
          : Object.keys(k[1])
              .map(x => modTxt(x, k[1][x]))
              .join(", ")
      )}</span></span><span class="bbkc"><input type="number" class="n xs" min="0" ${mx && mx < 999 ? `max="${mx}"` : ""} data-a="kset" data-ev="change" data-list="${kind}" data-i="${i}" data-j="${j}" value="${n}" aria-label="${esc(k[0])}">${mx && mx < 999 ? `<span class="tiny muted">/ ${mx}</span>` : ""}</span></div>`;
    })
    .join("");
  return `<div class="bbopt"><span class="bbol">Options <span class="bptag ${tot ? "on" : ""}">${tot} chosen</span></span><div class="bbks">${rows}</div></div>`;
}
// conditions and boosts as labelled switches with what they change written out
function bbConds(kind, i, o, e) {
  const conds = entryConds(e, o, dwFor(ST, e.n)).filter(c => !togAt(e, c[0]));
  if (!conds.length) return "";
  return `<div class="bbopt"><span class="bbol">When it applies</span><div class="bbsws">${conds
    .map(c => {
      const auto = !!c[3],
        user = (o.c || {})[c[0]],
        on = auto ? evalCond(c[3], C.S) && user !== false : user === undefined ? !!c[2] : !!user;
      const m = Object.keys(c[1] || {})
        .map(x => modTxt(x, c[1][x]))
        .join(", ");
      return `<label class="bbswr"><span class="bpsw"><input type="checkbox" data-a="ctog" data-ev="change" data-list="${kind}" data-i="${i}" data-label="${esc(c[0])}" ${on ? "checked" : ""}><span></span></span><span><b>${esc(c[0])}</b>${m ? `<span class="tiny muted"> · ${esc(m)}</span>` : ""}${auto ? ` <span class="bptag">${evalCond(c[3], C.S) ? "auto: on now" : "auto: off now"}</span>` : ""}</span></label>`;
    })
    .join("")}</div></div>`;
}
function bbBoosts(kind, i, o, e) {
  const L = boostsFor(ST, e);
  if (!L.length) return "";
  const two =
    e.t && secondOK(ST, e, o)
      ? `<label class="bxtile bbsecond"><span class="bprtk">Second effect</span>${sel(`${kind}.${i}.tierB`, [["", "— none —"]].concat(e.t.map((t, j) => [j, t[0]]).filter(x => x[0] !== (o.tier | 0))), o.tierB ?? "")}</label>`
      : "";
  return `<div class="bbopt"><span class="bbol">Boosts</span><div class="bbsws">${L.map(([s, t]) => `<label class="bbswr"><span class="bpsw"><input type="checkbox" data-bind="${kind}.${i}.boost.${s}" ${(o.boost || {})[s] !== false ? "checked" : ""}><span></span></span><span><b>${esc(boostLabel(s))}</b><span class="tiny muted"> · ${esc(t)}</span></span></label>`).join("")}</div>${two}</div>`;
}
// the value (Extra arms, Stance amount…): a labelled stepper, or the value its option sets
function bbValue(kind, i, o, e) {
  const R = REGS[e.n],
    va = R && typeof R.vAuto === "function" ? R.vAuto(ST, o) : null;
  return `<div class="bbopt bbopti"><span class="bbol">${esc(e.v[0])}</span>${
    va != null
      ? `<b class="num">${va}</b><span class="tiny muted">${esc(R.vAutoWhy ? R.vAutoWhy(ST, o) : "set by its option")}</span>`
      : num(`${kind}.${i}.v`, o.v ?? e.v[1], "xs", `min="${e.v[1]}" max="${e.v[2]}" aria-label="${esc(e.v[0])}"`)
  }</div>`;
}
// the Tentacles card goes in the first Tentacle entry's row
const bbTentRow = kind => {
  if (kind !== "chars") return -1;
  return ST.chars.findIndex(o => {
    const e = BYKEY[o.key];
    return e && e.b === "Body" && (e.g === "Tentacle" || /Tentacle/.test(e.n));
  });
};
function bbEntryControls(kind, i, o, e) {
  let h = "";
  const R = REGS[e.n];
  // a detailed editor that sets the choice itself (Gemstone Host's form…) replaces the choice cards
  const A = ADV[e.n],
    adv = A && kind === "chars" ? (A.bui ? A.bui(o, i, e) : A.ui(o, i, e, true)) : "",
    advTier = adv.includes('"' + kind + "." + i + ".tier") || adv.includes('data-a="advTier');
  if (e.t && e.t.length && !(R && R.noTierPick) && !advTier) h += bbTierPick(kind, i, o, e, "tier");
  if (e.t2 && e.t2.length) h += bbTierPick(kind, i, o, e, "tier2");
  if (e.v) h += bbValue(kind, i, o, e);
  if (R && R.entryUI) {
    const x = R.entryUI(ST, o, kind, i) || "";
    if (x) h += `<div class="bbopt bbreg">${x}</div>`;
  }
  if (adv) h += `<div class="bbopt bbadv">${adv}</div>`;
  else if (e.k) h += bbKList(kind, i, o, e);
  if (i === bbTentRow(kind)) {
    const t = tentAdvHTML();
    if (t) h += `<div class="bbopt bbadv bbtent">${t}</div>`;
  }
  h += bbBoosts(kind, i, o, e) + bbConds(kind, i, o, e);
  return h;
}
// what an incompatibility warning names, so it can link to that entry's row
function bbWarnHTML(kind, w) {
  return w
    .map(x => {
      const m = /^Incompatible with (.+)$/.exec(x);
      const j = m ? ST[kind].findIndex(o => BYKEY[o.key] && BYKEY[o.key].n === m[1]) : -1;
      return `<div class="bbwarn">⚠ ${esc(x)}${j >= 0 ? ` <button class="bplink" data-a="bbJumpRow" data-k="${esc(kind + ":" + ST[kind][j].key)}">Go to ${esc(m[1])} ▸</button>` : ""}</div>`;
    })
    .join("");
}
// what the sheet does with it, in a line: the advisory (partly manual / GM) or a short summary of the rule text
function bbAboutHTML(e, o) {
  const x = implOf(e);
  if (x) return `<div class="bbabout impl-${x.s}">${esc(implText(e))}</div>`;
  const m = entryModChips(e, o);
  if (/No fixed modifiers/.test(m)) {
    const s = entrySummary(e);
    return s ? `<div class="bbabout">${esc(s)}</div>` : "";
  }
  return "";
}
// the row's ⋯ menu: by hand (when the entry has automation), Move up, Add another; and its ✕
function bbMenu(kind, i, o, e) {
  // Don't offer more Breast picks while No Breasts is on. GK
  const noBreasts = kind === "chars" && ST.id.noBreasts && breastCharacteristic(e);
  const hand = regActs(REGS[e.n])
    ? `<label class="bbswr" data-tip="${tip(HAND_TIP)}"><span class="bpsw"><input type="checkbox" data-bind="${kind}.${i}.manual" ${o.manual ? "checked" : ""}><span></span></span><span>Handle by hand</span></label>`
    : "";
  return `<details class="bbmenu"><summary class="sm" aria-label="More for ${esc(e.n)}" title="More">⋯</summary><div class="bbmenup">${hand}<button class="sm" data-a="mvEntry" data-k="${kind}" data-i="${i}" data-d="-1" ${i ? "" : "disabled"}>↑ Move up</button>${e.s === "Main" || kind === "bc" || noBreasts ? "" : `<button class="sm" data-a="bwAdd" data-k="${kind}" data-v="${esc(e.key)}" title="For an entry that can be taken more than once">+ Add another</button>`}</div></details>${bbX(kind, i, e.n)}`;
}
// the row's ✕: removes the entry at once (Automation "Confirm before removing an entry" asks first)
const bbX = (kind, i, n) =>
  `<button class="sm danger bbx" data-a="rmEntry" data-k="${kind}" data-i="${i}" aria-label="Remove ${esc(n)}" title="Remove ${esc(n)}">✕</button>`;
function bbOwnRow(kind, o, i) {
  const RO = ST.ui.bbRow || {};
  const e = BYKEY[o.key];
  if (!e)
    return `<div class="bbrow"><span class="badline">Unknown entry ${esc(o.key)}</span><button class="sm danger" data-a="rmEntry" data-k="${kind}" data-i="${i}">✕</button></div>`;
  // Keep the saved pick visible, but lock its On switch. GK
  const noBreasts = kind === "chars" && ST.id.noBreasts && breastCharacteristic(e),
    w = reqCheck(e),
    off = o.on === false,
    rk = kind + ":" + o.key,
    open = !!RO[rk],
    ctl = open ? bbEntryControls(kind, i, o, e) : "";
  const mods = entryModChips(e, o),
    noMods = /No fixed modifiers/.test(mods);
  return `<div class="bbrow bk-${esc(String(e.b || "").toLowerCase())}${off ? " off" : ""}${open ? " open" : ""}" id="bbr-${esc(rk.replace(/[^\w-]/g, "_"))}" data-rt="${esc(rk)}"><div class="bbrh"><button class="bbrt" data-a="bbRowTog" data-k="${esc(rk)}" aria-expanded="${open}" title="${open ? "Fold" : "Unfold: options and rule text"}"><span class="bbrcar" aria-hidden="true"></span><span class="bbrn"><b>${esc(e.n)}</b><span class="tiny muted">${esc(e.b)} · ${esc(e.g)}${e.s ? " · " + esc(e.s) : ""}${o.by ? " · given by " + esc(o.by) : ""}${o.free ? " · free" : ""}${o.manual ? " · by hand" : ""}${o.noBreastsRestore != null ? " · inactive: No Breasts" : ""}</span></span></button>${implChip(e, 1)}${bbAsks(kind, o, e) ? `<span class="bptag warn">${bbAsks(kind, o, e)}</span>` : ""}${w.length && !open ? `<span class="bptag warn" title="${esc(w.join(" · "))}">⚠ ${w.length}</span>` : ""}<span class="bbract"><label class="bbswl"><span class="bpsw"><input type="checkbox" data-bind="${kind}.${i}.on" ${off ? "" : "checked"} ${noBreasts ? 'disabled title="Disabled while No Breasts is on"' : ""} aria-label="${esc(e.n)} on"><span></span></span>On</label>${bbMenu(kind, i, o, e)}</span></div>
       ${
         open
           ? `${bbWarnHTML(kind, w)}${bbAsks(kind, o, e) === "Needs a choice" ? `<div class="bbwarn">Pick one of the options below, or <button class="bplink" data-a="bbAskOk" data-v="${esc(o.id)}">keep it as it is</button></div>` : ""}${bbAboutHTML(e, o)}${noMods ? "" : `<div class="bbmods">${mods}</div>`}${ctl ? `<div class="bbctl">${ctl}</div>` : ""}${e.meta ? `<div class="tiny muted">${esc(e.meta)}</div>` : ""}
       <details class="bbtext"><summary>Rule text</summary><div class="entry-text">${esc(((e.d ? e.d + "\n\n" : "") + (e.x || "")).trim() || "(no rule text)")}</div></details>`
           : (m => (/No fixed modifiers/.test(m) ? "" : `<div class="bbmods bbmods1">${m}</div>`))(entryModChips(e, o))
       }</div>`;
}
function bbOwned(kind, arr) {
  if (!arr.length) return `<div class="small muted">None yet.</div>`;
  const RO = ST.ui.bbRow || {};
  const rows = arr
    .map((o, i) => {
      return bbOwnRow(kind, o, i);
    })
    .join("");
  const on = ST.ui["bbOwn_" + kind] !== false,
    nOpen = arr.filter(o => RO[kind + ":" + o.key]).length;
  return `<details class="bbown" data-a="bbOwnOpen" data-k="${kind}" ${on ? "open" : ""}><summary><span class="bbownh">Added</span><span class="bcount">${arr.length}</span></summary><div class="bbownt">${nOpen < arr.length ? `<button class="bplink" data-a="bbRowAll" data-k="${kind}" data-v="1">Unfold all</button>` : ""}${nOpen ? `<button class="bplink" data-a="bbRowAll" data-k="${kind}" data-v="0">Fold all</button>` : ""}<span class="tiny muted">Tap a name for its options and rule text</span></div>${rows}</details>`;
}
function bbChars() {
  // found and chosen in the entry browser (beta-browse.js); the detailed editors (ADV, the Tentacles card) open inside their entries' rows
  return bbCard(
    "chars",
    "Characteristics",
    `${ST.chars.length} chosen · Body & Soul · modifiers apply automatically${bbAskN("chars", ST.chars)}`,
    bwBrowser("chars")
  );
}
// Traits a Characteristic gives for free (v0.7.34.0), as rows like the owned ones: "Granted by …", free or "also taken" (the
// taken-again bonus), what the grant adds, and the rule text when unfolded. They apply automatically; there is nothing to switch.
function bbGranted() {
  const G = grantedTraits(ST);
  if (!G.length) return "";
  const RO = ST.ui.bbRow || {};
  const rows = G.map(([k, src]) => {
    const e = BYKEY[k];
    if (!e) return "";
    const own = ST.traits.some(o => o.key === k),
      extra = (TRAIT_BOOSTS[src].traits || {})[e.n] || "",
      rk = "granted:" + k,
      open = !!RO[rk];
    const fake = { tier: 0, tier2: 0, v: e.v ? e.v[1] : 0, k: {}, c: {} };
    const mods = entryModChips(e, fake);
    return `<div class="bbrow bbgrant bk-${esc(String(e.b || "").toLowerCase())}${open ? " open" : ""}"><div class="bbrh"><button class="bbrt" data-a="bbRowTog" data-k="${esc(rk)}" aria-expanded="${open}"><span class="bbrcar" aria-hidden="true"></span><span class="bbrn"><b>${esc(e.n)}</b><span class="tiny muted">${esc(e.b)} · ${esc(e.g)} · granted by ${esc(boostLabel(src))}</span></span></button><span class="bbract">${own ? '<span class="bptag on" title="Taken as a normal Trait too: its taken-again bonus applies">also taken</span>' : '<span class="bptag" title="Given by the Characteristic: no Trait Points">free · no TP</span>'}</span></div>
      ${extra ? `<div class="bbabout">${esc(extra)}</div>` : ""}${open ? `${/No fixed modifiers/.test(mods) ? "" : `<div class="bbmods">${mods}</div>`}<details class="bbtext"><summary>Rule text</summary><div class="entry-text">${esc(((e.d ? e.d + "\n\n" : "") + (e.x || "")).trim() || "(no rule text)")}</div></details>` : ""}</div>`;
  }).join("");
  return `<div class="bbgranth"><span class="bplbl">Granted by Characteristics</span><span class="bcount">${G.length}</span><span class="tiny muted">apply automatically; taking one again as a normal Trait unlocks its “taken again” bonus</span></div>${rows}`;
}
// Traits the character's items give (Enhanced Armory, Malice / Miracle Infused, Tsukumogami Souls …; boosts.js itemTraitList), as
// rows like the granted ones: "from <item>", free or also taken, the rule text when unfolded. They are changed on the item's card.
function bbItemGranted() {
  const G = itemTraitList(ST);
  if (!G.length) return "";
  const RO = ST.ui.bbRow || {};
  const rows = G.map(([n, l]) => {
    const e = E.find(x => x.n === n && /^(Physical|Magic|BCTrait)$/.test(x.b));
    if (!e) return "";
    const own = ST.traits.some(o => o.key === e.key),
      rk = "itemgr:" + e.key + ":" + l,
      open = !!RO[rk];
    const mods = entryModChips(e, { tier: 0, tier2: 0, v: e.v ? e.v[1] : 0, k: {}, c: {} });
    return `<div class="bbrow bbgrant bk-${esc(String(e.b || "").toLowerCase())}${open ? " open" : ""}"><div class="bbrh"><button class="bbrt" data-a="bbRowTog" data-k="${esc(rk)}" aria-expanded="${open}"><span class="bbrcar" aria-hidden="true"></span><span class="bbrn"><b>${esc(e.n)}</b><span class="tiny muted">${esc(e.b)} · ${esc(e.g)} · from ${esc(l)}</span></span></button><span class="bbract">${own ? '<span class="bptag on" title="Taken as a normal Trait too">also taken</span>' : '<span class="bptag" title="Given by the item: no Trait Points">free · no TP</span>'}</span></div>
      ${open ? `${/No fixed modifiers/.test(mods) ? "" : `<div class="bbmods">${mods}</div>`}<details class="bbtext"><summary>Rule text</summary><div class="entry-text">${esc(((e.d ? e.d + "\n\n" : "") + (e.x || "")).trim() || "(no rule text)")}</div></details>` : ""}</div>`;
  }).join("");
  return `<div class="bbgranth"><span class="bplbl">Granted by Items</span><span class="bcount">${G.length}</span><span class="tiny muted">apply while the item is Equipped; change them on the item's card under Gear; they can't fulfil your own Traits' prerequisites</span></div>${rows}`;
}
function bbTraits() {
  const isE = ST.id.type === "Enemy";
  const tp = isE
    ? `Traits ${C.tpUsed} / ${C.traitLimit}`
    : `TP used ${C.tpUsed} / ${C.stats.TP}${C.stats.TPM ? " (+" + C.stats.TPM + " Magic-only)" : ""}${C.stats.TPP ? " (+" + C.stats.TPP + " Physical-only)" : ""}`;
  const over = isE ? C.tpUsed > C.traitLimit : C.tpUsed > C.stats.TP + (C.stats.TPM | 0) + (C.stats.TPP | 0);
  return bbCard(
    "traits",
    "Traits",
    `<span class="${over ? "badline" : ""}">${tp}</span>${bbAskN("traits", ST.traits)}`,
    bwBrowser("traits")
  );
}
function bbNotes() {
  const B = [
    ["HP", "HP pool"],
    ["MM", "MM"],
    ["MR", "MR"],
    ["SP", "SP"],
    ["AP", "AP"],
    ["TP", "TP"],
    ["BPD", "Base Physical (info)"],
    ["EPD", "Extra Physical"],
    ["SD", "Spell Damage"]
  ];
  const h = `<div class="bbfields bbf3">${B.map(([k, l]) => `<label>${l} ${num("base." + k, ST.base[k])}</label>`).join("")}</div>
   <div class="small muted">Level-1 defaults: HP 200 · MM 1000 · MR 20 · SP 20 · AP 2 · TP 2 · BPD 2 · EPD 0 · SD 0. Body-part HP is set on Body & Pleasure.</div>
   <div class="bbfields"><label>Kinks & Limits <textarea data-bind="id.kinks" rows="2">${esc(ST.id.kinks)}</textarea></label><label>Other notes <textarea data-bind="id.other" rows="2">${esc(ST.id.other)}</textarea></label></div>`;
  return bbCard("notes", "Base stats & notes", "manual base values, kinks and notes", h);
}

// ---- Live stats
const BB_STATS = [
  ["HP", "HP", c => c.stats.HP],
  ["MM", "Mana", c => c.stats.MM],
  ["MR", "MR", c => c.stats.MR],
  ["SP", "SP", c => c.stats.SP],
  ["AP", "AP", c => c.stats.AP],
  ["TP", "Trait Points", c => c.stats.TP],
  ["BPD", "Base Physical", c => c.stats.BPD],
  ["EPD", "Extra Physical", c => c.stats.EPD],
  ["SD", "Spell Damage", c => c.stats.SD],
  ["WC", "Weight Capacity", c => c.stats.WC],
  ["CORR", "Corruption", c => c.corr],
  ["PPMAX", "PP max", c => c.ppMax],
  ["dATT", "Combat die", c => (c.dice.ATT ? "d" + c.dice.ATT : "—")],
  ["dEVA", "Evasion die", c => (c.dice.EVA ? "d" + c.dice.EVA : "—")],
  ["dLEW", "Lewd die", c => (c.dice.LEW ? "d" + c.dice.LEW : "—")],
  ["dSEN", "Sensitivity die", c => (c.dice.SEN ? "d" + c.dice.SEN : "—")]
];
function bbVals(c) {
  const o = {};
  BB_STATS.forEach(([k, , f]) => {
    try {
      o[k] = f(c);
    } catch (e) {
      o[k] = "—";
    }
  });
  return o;
}
// what a pending choice would make the stats: compute on a copy of the character with the choice applied
function bbPreview() {
  const lv = ST.ui.lvPick || {};
  let what = "",
    apply = null;
  if (ST.id.type !== "Enemy" && lv.up && ST.lvl.ep >= C.epNeed) {
    const L = ST.lvl.level + 1;
    what =
      "Level " +
      L +
      ": " +
      (BB_UPS().find(([v]) => v === lv.up) || ["", lv.up])[1] +
      (ST.cur.compOf && lv.up2 ? ", " + (BB_UPS().find(([v]) => v === lv.up2) || ["", lv.up2])[1] : "") +
      (lv.stat
        ? " · exchange " +
          (BB_SAC.find(([v]) => v === lv.stat) || ["", lv.stat])[1] +
          (lv.dir === "toStat" ? " (Trait → Stat)" : " (Stat → Trait)")
        : "");
    apply = x => {
      x.lvl.ep -= C.epNeed;
      x.lvl.level = L;
      x.lvl.ups[L] = lv.up;
      if (x.cur.compOf && lv.up2) (x.lvl.ups2 = x.lvl.ups2 || {})[L] = lv.up2;
      if (lv.stat) x.lvl.sac[L] = { dir: lv.dir || "toTrait", stat: lv.stat };
    };
  } else if (ST.ui.bbPrev) {
    const kind = ST.ui.bbPrev,
      P = ST.ui["pick_" + kind] || {},
      e = BYKEY[P.sel];
    if (e) {
      what = "Adding " + e.n;
      apply = x => {
        const o = {
          id: "preview",
          key: e.key,
          tier: 0,
          tier2: 0,
          v: e.v ? Math.max(0, e.v[1]) : 0,
          k: {},
          c: {},
          on: true
        };
        const old = kind === "chars" ? mainOwned(x, e) : null;
        if (old) x.chars.splice(x.chars.indexOf(old), 1, o);
        else (kind === "chars" ? x.chars : x.traits).push(o);
      };
    }
  }
  if (!apply) return null;
  const x = JSON.parse(JSON.stringify(ST)),
    keep = ST,
    keepC = C;
  try {
    apply(x);
    ST = x;
    return { what, vals: bbVals(compute(x)) };
  } catch (e) {
    return { what, err: e.message };
  } finally {
    ST = keep;
    C = keepC;
  }
}
// gear: on the Gear page (what is pending on Build isn't previewed there)
function bbStats(gear) {
  const now = bbVals(C),
    pv = gear ? null : bbPreview(),
    base = BB_BASE[TAB_ID(ST)] || now;
  const from = pv ? now : base,
    to = pv && pv.vals ? pv.vals : now;
  let changed = 0;
  const rows = BB_STATS.map(([k, l]) => {
    const a = from[k],
      b = to[k],
      ch = String(a) !== String(b);
    if (ch) changed++;
    const val = /^d/.test(k) || k === "PPMAX" ? esc(String(b)) : statSpan(k === "CORR" ? "CORR" : k, esc(String(b)));
    return `<div class="bbst ${ch ? "ch" : ""}"><span class="k">${esc(l)}</span><span class="v">${ch ? `<s class="muted">${esc(String(a))}</s> → ` : ""}<b>${val}</b></span></div>${k === "MM" ? hpGiveHTML(ST, C) : ""}`;
  }).join("");
  const head = pv
    ? `<div class="bbpv">Pending: <b>${esc(pv.what)}</b>${pv.err ? `<div class="badline small">Couldn't preview: ${esc(pv.err)}</div>` : ""}</div>`
    : `<div class="tiny muted">${changed ? "Changed since you opened the sheet: old → new." : gear ? "What you equip changes these: old → new." : "Every pending choice shows here first: old → new."}</div>`;
  return `<div class="bbsth"><b>Live stats</b>${!pv && changed ? `<button class="sm" data-a="bbBase" title="Compare with the stats as they are now">Reset</button>` : ""}</div>${head}<div class="bbstl">${rows}</div><div class="tiny muted">Hover a stat to see every source.</div>`;
}

const BB_ACT = {
  bbJump(el) {
    (ST.ui.bbOpen = ST.ui.bbOpen || {})[el.dataset.v] = true;
    commit();
    const t = document.getElementById("bb-" + el.dataset.v);
    if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
  },
  // a choice made with buttons (type, genitals, Enemy Category): the same fields and follow-ups as their classic drop-downs
  bbSet(el) {
    const k = el.dataset.k,
      v = el.dataset.v;
    if (!/^(id\.type|id\.genitals|enemy\.cat)$/.test(k)) return;
    setPath(k, v);
    afterBind(k, v);
    commit();
  },
  // the pending level-up pick
  bbLv(el) {
    const P = (ST.ui.lvPick = ST.ui.lvPick || {});
    P[el.dataset.k] = el.dataset.v;
    commit();
  },
  bbLvGo() {
    const P = ST.ui.lvPick || {};
    if (!P.up || (ST.cur.compOf && !P.up2) || ST.lvl.ep < C.epNeed) return;
    ACT.levelUp();
    const L = ST.lvl.level;
    ST.lvl.ups[L] = P.up;
    if (ST.cur.compOf) {
      (ST.lvl.ups2 = ST.lvl.ups2 || {})[L] = P.up2;
      compFull(ST);
    }
    lvlSPMark(ST, L);
    if (P.stat && !regRule(ST, "doubleEPNeed")) ST.lvl.sac[L] = { dir: P.dir || "toTrait", stat: P.stat };
    ST.ui.lvPick = {};
    commit();
  },
  bbPrev(el) {
    ST.ui.bbPrev = ST.ui.bbPrev === el.dataset.k ? "" : el.dataset.k;
    commit();
  },
  bbBase() {
    BB_BASE[TAB_ID(ST)] = bbVals(C);
    commit();
  }
};
Object.assign(ACT, BB_ACT);
Object.assign(ACT, {
  // fold or unfold an added Characteristic or Trait (its options, warnings and rule text)
  bbRowTog(el) {
    const R = (ST.ui.bbRow = ST.ui.bbRow || {}),
      k = el.dataset.k;
    if (R[k]) delete R[k];
    else R[k] = 1;
    commit();
  },
  bbRowAll(el) {
    const kind = el.dataset.k,
      R = (ST.ui.bbRow = ST.ui.bbRow || {});
    bwOwnedList(kind).forEach((o, i) => {
      const k = kind === "bc" ? bbBcId(o, i) : kind + ":" + o.key;
      if (el.dataset.v === "1") R[k] = 1;
      else delete R[k];
    });
    commit();
  }
});
// each Build section's icon (the cards and the section list)
const BB_IC = { id: "◉", lvl: "▲", chars: "❖", traits: "✦", bc: "✧", notes: "✎" };
// the Build page's folds remember whether they are open (a picker, Earlier levels, Detailed editors)
document.addEventListener(
  "toggle",
  ev => {
    const d = ev.target;
    if (!(d instanceof HTMLDetailsElement) || !d.closest(".bbuild")) return;
    const a = d.dataset.a;
    if (a === "bbOwnOpen") ST.ui["bbOwn_" + d.dataset.k] = d.open;
    else if (a === "bbEarly") ST.ui.bbEarly = d.open;
    else if (a === "bbAdv") ST.ui.bbAdv = d.open;
    else if (a === "bbStOpen") ST.ui.bbStOpen = d.open;
    else return;
    persist();
  },
  true
);

// ---- v0.7.12: collapsible sections, the entry picker, Blessings & Curses on the body figure

// every Build section folds; the section list opens the one it jumps to. Identity starts open, the rest folded
const bbOpenOf = id => {
  const O = ST.ui.bbOpen || {};
  return id in O ? !!O[id] : id === "id";
};
const bbCard = (id, title, sub, body) =>
  `<details class="bbsec bbs-${id}" id="bb-${id}" data-a="bbSec" data-k="${id}" ${bbOpenOf(id) ? "open" : ""}><summary class="bbsh">${BB_IC[id] ? `<span class="bbic" aria-hidden="true">${BB_IC[id]}</span>` : ""}<h3 class="bdisp">${esc(title)}</h3>${sub ? `<span class="muted small">${sub}</span>` : ""}<span class="bbcar" aria-hidden="true"></span></summary><div class="bbsb">${body}</div></details>`;

// ---- Blessings & Curses: what to place and how strong, where on the body (the figure: tap a part, pick the location), then
// each placed one as a row
const BC_ON = {
  "Head": ["Head"],
  "Left Arm": ["Upper Arm", "Lower Arm"],
  "Right Arm": ["Upper Arm", "Lower Arm"],
  "Main Body": ["Shoulders", "Chest", "Breast", "Stomach", "Hips", "Ass", "Pussy", "Cock", "Balls"],
  "Left Leg": ["Upper Leg", "Lower Leg"],
  "Right Leg": ["Upper Leg", "Lower Leg"]
};
// Blessings & Curses are found in the entry browser (beta-browse.js) and placed with this form under their row: the Strength, then the
// body part and its location (user 2026-12-26). ui.bwPlace: the entry whose form is open; ui.pick_bc: what is being placed
const bbBcMod = l => (BC_LOCS.find(x => x[0] === l) || [0, 0])[1];
const bbBcHere = l => ST.bc.filter(o => o.loc === l && BYKEY[o.key]);
function bbBcFig(P, curse) {
  const partOf = l => Object.keys(BC_ON).find(n => BC_ON[n].includes(l)),
    open = ST.ui.bbBcPart || "";
  const pane =
    open && BC_ON[open]
      ? `<div class="bpcov" role="dialog" aria-label="Locations on the ${esc(open)}"><div class="bpcovh"><b>${esc(open)}</b><span class="muted small">pick the location</span><button class="bpx2c" data-a="bbBcPart" data-p="" aria-label="Close">✕</button></div>${BC_ON[
          open
        ]
          .filter(l => BC_LOCS.some(x => x[0] === l))
          .map(l => {
            const H = bbBcHere(l);
            return `<button class="bpcovo ${P.loc === l ? "on" : ""}" data-a="bbBcLoc" data-v="${esc(l)}"><b>${esc(l)}</b><span>${curse ? "Resistance " + sgn(bbBcMod(l)) : ""}${H.length ? (curse ? " · " : "") + H.map(o => BYKEY[o.key].b + ": " + BYKEY[o.key].n).join(", ") : ""}${isCovered(l) ? " · covered" : ""}</span></button>`;
          })
          .join("")}</div>`
      : "";
  return bpFigure(
    ST,
    C,
    C.parts.map(p => p.n).filter(n => BC_ON[n]),
    {
      box: n => ({ on: partOf(P.loc) === n, attrs: `data-a="bbBcPart" data-p="${esc(n)}"` }),
      after: pane
    }
  );
}
function bbBcForm(e) {
  const P = ST.ui.pick_bc,
    curse = e.b === "Curse",
    H = bbBcHere(P.loc),
    clash = H.some(o => BYKEY[o.key].b !== e.b);
  const split =
    !curse && TABS.some(t => regRule(t, "generousSplit"))
      ? `<label>Generous Split ${sel("ui.pick_bc.sel2", [["", "— no second Blessing —"]].concat(E.filter(x => x.b === "Blessing" && x.key !== e.key).map(x => [x.key, x.n])), P.sel2 || "")}</label>`
      : "";
  return `<div class="bwplace"><div class="bbfields"><label>Strength ${curse ? num("ui.pick_bc.str", P.str, "", "min=0 max=200") : sel("ui.pick_bc.str", BLESS_TIERS, P.str)}</label>${split}</div>
   <div class="bblbl">Where <span class="muted">· tap a body part, then the location</span></div>${bbBcFig(P, curse)}
   <div class="bpaimnow small">Placing on <b>${esc(P.loc)}</b>${curse ? " · Resistance " + sgn(bbBcMod(P.loc)) : ""}${H.length ? " · already there: " + esc(H.map(o => BYKEY[o.key].n).join(", ")) : ""}</div>
   ${clash ? `<div class="bbwarn">⚠ ${curse ? "A Curse cannot be placed on a Blessing: it must corrupt it." : "A Chaste Blessing cannot be placed on a Body Part that has a Lewd Curse."}</div>` : ""}
   <div class="bbbtns"><button class="primary" data-a="bbBcPlace" ${clash && !curse ? "disabled" : ""}>Place ${esc(e.n)} on ${esc(P.loc)}</button>${curse ? `<button class="sm" data-a="bbBcFav" data-v="${esc(e.key)}">${bwFavs().includes(e.n) ? "Remove from" : "Add to"} Favored Curses</button>` : ""}</div>
   <div class="tiny muted">${curse ? "Resist a Curse: Resistance ≥ Curse Strength, with the location's modifier." : "Blessings raise the EP needed for future levels by their Strength."}</div></div>`;
}
// a placed Blessing or Curse: folded to its place and Strength, like the character's other entries
const bbBcId = (o, i) => "bc:" + (o.id || i);
function bbBcRow(o, i) {
  const x = BYKEY[o.key];
  if (!x) return "";
  const curse = x.b === "Curse",
    rk = bbBcId(o, i),
    open = !!(ST.ui.bbRow || {})[rk],
    mods = entryModChips(x, o),
    chips = /No fixed modifiers/.test(mods) ? "" : mods,
    ctl = open ? bcRowHTML(i, o, x) + (entryControls("bc", i, o, x) || "") : "";
  const body = () =>
    `<div class="bbfields bbf3"><label>Location ${sel(
      `bc.${i}.loc`,
      BC_LOCS.map(y => y[0]),
      o.loc
    )}</label><label>Strength ${num(`bc.${i}.str`, o.str, "s")}</label>${curse ? `<label>Resistance <input value="${sgn(bbBcMod(o.loc))}" disabled></label>` : `<label>Current ${num(`bc.${i}.temp`, o.temp ?? o.str, "s")}</label>`}</div>${bwBcWhen(x)}${chips ? `<div class="bbmods">${chips}</div>` : ""}${ctl ? `<div class="bbctl">${ctl}</div>` : ""}<div class="tiny muted">${[x.trait ? "Trait: " + esc(x.trait) : "", x.counter ? "Counterpart: " + esc(x.counter) : ""].filter(Boolean).join(" · ")}</div><details class="bbtext"><summary>Rule text</summary><div class="entry-text">${bwBcText(x)}</div></details>`;
  return `<div class="bbrow bk-${x.b.toLowerCase()}${o.dis ? " off" : ""}${open ? " open" : ""}" id="bbr-${esc(rk.replace(/[^\w-]/g, "_"))}" data-rt="${esc("bc:" + o.key)}"><div class="bbrh"><button class="bbrt" data-a="bbRowTog" data-k="${esc(rk)}" aria-expanded="${open}" title="${open ? "Fold" : "Unfold: place, Strength and rule text"}"><span class="bbrcar" aria-hidden="true"></span><span class="bbrn"><b>${esc(x.n)}</b><span class="tiny muted">${curse ? "Lewd Curse" : "Chaste Blessing"} · ${esc(o.loc)} · Strength ${esc(String(curse ? o.str : (o.temp ?? o.str) + "/" + o.str))}${isCovered(o.loc) ? " · hidden by clothing" : ""}</span></span></button>${implChip(x)}<span class="bbract"><button class="sm" data-a="resistCurse" data-i="${i}">${curse ? "Resist" : "Resist a curse here"}</button><label class="bbswl"><span class="bpsw"><input type="checkbox" data-a="bbBcDis" data-ev="change" data-i="${i}" ${o.dis ? "" : "checked"} aria-label="${esc(x.n)} active"><span></span></span>Active</label>${bbMenu("bc", i, o, x)}</span></div>${open ? body() : chips ? `<div class="bbmods bbmods1">${chips}</div>` : ""}</div>`;
}
function bbBcHave() {
  const n = ST.bc.length,
    k = ST.bc.filter((o, i) => (ST.ui.bbRow || {})[bbBcId(o, i)]).length;
  if (!n) return '<div class="small muted">Nothing placed yet. Pick a Curse or a Blessing, then where it goes.</div>';
  return `<div class="bbownt">${k < n ? '<button class="bplink" data-a="bbRowAll" data-k="bc" data-v="1">Unfold all</button>' : ""}${k ? '<button class="bplink" data-a="bbRowAll" data-k="bc" data-v="0">Fold all</button>' : ""}<span class="tiny muted">Tap a name for its place, Strength and rule text</span></div>${ST.bc.map(bbBcRow).join("")}`;
}
const bbBcFavs = () =>
  `<div class="bwsh"><b>Favored Curses</b><span class="tiny muted">a wish-list</span></div><textarea data-bind="favored" rows="6" placeholder="One per line: curses you'd like your character to be afflicted with">${esc(ST.favored)}</textarea><div class="tiny muted">A Curse's own form can add it here too.</div>`;

Object.assign(ACT, {
  // a choice card on an owned entry: the same field as its classic drop-down
  bbTier(el) {
    const L = ST[el.dataset.k],
      o = L && L[+el.dataset.i],
      f = el.dataset.f;
    if (!o || !/^tier2?$/.test(f)) return;
    if (ST.ui.bbAsk) delete ST.ui.bbAsk[o.id];
    const p = el.dataset.k + "." + el.dataset.i + "." + f,
      v = +el.dataset.v | 0;
    setPath(p, v);
    afterBind(p, v);
    commit();
  },
  // a warning's "Go to": unfold that entry's row and bring it into view
  bbJumpRow(el) {
    const k = el.dataset.k;
    (ST.ui.bbRow = ST.ui.bbRow || {})[k] = true;
    // the entry's own category is brought up
    const kind = k.split(":")[0],
      e = BYKEY[k.slice(kind.length + 1)];
    if (e && BW_NAME[kind]) Object.assign(bwUi(kind), { cat: bwCatOf(e), q: "", f: "" });
    if (e && e.s === "Main") ST.ui.bwMain = e.key;
    commit();
    const r = document.getElementById("bbr-" + k.replace(/[^\w-]/g, "_"));
    if (r) r.scrollIntoView({ block: "center" });
  },
  bbAskOk(el) {
    if (ST.ui.bbAsk) delete ST.ui.bbAsk[el.dataset.v];
    commit();
  },
  async bbBcPlace() {
    const n = ST.bc.length,
      P = ST.ui.pick_bc,
      e = BYKEY[P.sel];
    await ACT.addBC();
    if (ST.bc.length === n) return;
    ST.ui.bwPlace = "";
    commit();
    showToast(e.n + " placed on " + P.loc);
  },
  bbBcFav(el) {
    const n = BYKEY[el.dataset.v].n,
      L = (ST.favored || "").split("\n").filter(Boolean);
    ST.favored = (bwFavs().includes(n) ? L.filter(x => x.trim() !== n) : L.concat(n)).join("\n");
    commit();
  },
  // the figure on Blessings & Curses: a part opens its locations (again, or ✕: close)
  bbBcPart(el) {
    const p = el.dataset.p || "";
    // a part with one location is that location
    if ((BC_ON[p] || []).length === 1) return ACT.bbBcLoc({ dataset: { v: BC_ON[p][0] } });
    ST.ui.bbBcPart = ST.ui.bbBcPart === p ? "" : p;
    commit();
  },
  bbBcDis(el) {
    const o = ST.bc[+el.dataset.i];
    if (!o) return;
    o.dis = !el.checked;
    commit();
  },
  bbBcLoc(el) {
    (ST.ui.pick_bc = ST.ui.pick_bc || {}).loc = el.dataset.v;
    ST.ui.bbBcPart = "";
    commit();
  }
});
// a Build section remembers whether it is open
document.addEventListener(
  "toggle",
  ev => {
    const d = ev.target;
    if (!(d instanceof HTMLDetailsElement) || d.dataset.a !== "bbSec") return;
    (ST.ui.bbOpen = ST.ui.bbOpen || {})[d.dataset.k] = d.open;
    persist();
  },
  true
);
// adding an entry on Build: one with a choice to make opens and is marked until it is made
{
  const add = ACT.addEntry;
  ACT.addEntry = async function (el, ev) {
    if (!BETA_LIVE || !betaOn()) return add.call(this, el, ev);
    const st = ST,
      kind = el.dataset.k,
      list = kind === "chars" ? "chars" : kind === "items" ? "items" : "traits",
      had = new Set(st[list].map(o => o.id));
    const r = await add.call(this, el, ev);
    const o = st[list].find(x => !had.has(x.id)),
      e = o && BYKEY[o.key];
    if (!e) return r;
    if (list !== "items") {
      const t = (e.t && e.t.length > 1 && !(REGS[e.n] && REGS[e.n].noTierPick)) || (e.t2 && e.t2.length > 1);
      if (t) (st.ui.bbAsk = st.ui.bbAsk || {})[o.id] = 1;
      if (t || bbAsks(list, o, e)) {
        (st.ui.bbRow = st.ui.bbRow || {})[list + ":" + o.key] = 1;
        if (e.s === "Main") st.ui.bwMain = e.key;
      }
    }
    commit();
    return r;
  };
}
