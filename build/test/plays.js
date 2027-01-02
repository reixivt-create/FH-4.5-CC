// Plays (the checklist of 2027-01-02): each rule of a re-checked entry played the way a player would, on the real sheet with its default
// settings. One rule, one result: a play is {e: entry, b: book, rules: [[quote, test]], rest: [[quote, why]]}. Every test starts from a
// new plain character (nothing but what it adds) and returns [what the rule says, what the sheet did].
//   quote   the rulebook's words, whole, or "start … end" for the span between them. Together with rest (words that aren't a rule the
//           sheet can apply, and why) they must cover the entry's whole text: words nobody quoted fail the check ("not covered").
//   test    t: the tools below (clicks go through the page's own buttons and fail when a button isn't on screen)
// Runs in the page (tools/plays-run.js; part of check-all.js). Run alone: node build/test/tools/plays-run.js [regex of entries]
(() => {
  const W = window;
  const key = (n, b) => {
    const e = E.find(x => x.n === n && (b ? x.b === b : x.b !== "Item")) || E.find(x => x.n === n);
    if (!e) throw new Error("no entry " + n);
    return e;
  };
  const seen = el => !!el && el.offsetParent !== null;
  // the active character's own column (several are shown side by side), then the rest of the page
  const all = sel => {
    const p = document.querySelector('.pane[data-pane="' + TAB_ID(ST) + '"]');
    return [...(p ? p.querySelectorAll(sel) : []), ...document.querySelectorAll(sel)].filter(seen);
  };
  const t = {
    // a new table with one plain character (Heroine, Pussy), default settings, nothing saved over
    fresh(type, gen) {
      delete W.__testRand;
      Object.keys(AUTO).forEach(k => delete AUTO[k]);
      Object.assign(AUTO, AUTO_DEF);
      TABS.length = 0;
      ENC = { groups: [], rel: {} };
      const s = newState();
      s.id.name = "Hero";
      s.id.type = type || "Heroine";
      s.id.genitals = gen || "Pussy";
      openTab(s, true);
      encNormalize();
      ACT.bPage({ dataset: { v: "play" } });
      t.me = s;
      commit();
      return s;
    },
    // another character: an Opponent (Enemy) or an Ally (Heroine), Near unless told otherwise
    add(name, type, gen, far) {
      const s = newState();
      s.id.name = name;
      s.id.type = type || "Enemy";
      s.id.genitals = gen || "Cock";
      if (s.enemy) s.enemy.cat = "Devil";
      openTab(s, true);
      encNormalize();
      if (!far) {
        const g = groupOf(t.me);
        if (g) placeIn0(s, g.id);
        encNormalize();
      }
      t.go(t.me);
      return s;
    },
    go(s) {
      ST = s;
      commit();
    },
    give(s, n, o, b) {
      const e = key(n, b),
        r = Object.assign({ id: uid(), key: e.key, tier: 0, tier2: 0, v: 0, k: {}, c: {}, on: true }, o || {});
      if (e.b === "Blessing" || e.b === "Curse") s.bc.push(Object.assign(r, { str: 200, loc: "Stomach" }, { temp: (o || {}).str ?? 200 }, o || {}));
      else if (e.b === "Item") s.items.push(Object.assign(r, { eq: true, qty: 1 }, o || {}));
      else (e.b === "Body" || e.b === "Soul" ? s.chars : s.traits).push(r);
      t.go(s);
      return r;
    },
    wear(s, name, parts, layer) {
      const c = { id: uid(), name, layer: layer || "Outerwear", w: 0, parts: {}, eq: true, mods: [] };
      parts.forEach(p => (c.parts[p] = { cd: 5, max: 10 }));
      s.clothes.push(c);
      t.go(s);
      return c;
    },
    battle(...L) {
      (L.length ? L : TABS.slice()).forEach(s => {
        t.go(s);
        ACT.startBattle();
      });
      t.go(t.me);
    },
    end(...L) {
      (L.length ? L : TABS.slice()).forEach(s => {
        t.go(s);
        ACT.endBattle();
      });
      t.go(t.me);
    },
    // why the roll panel would stop a's roll at b (the reasons, "" when nothing does)
    stopped(a, b, type) {
      t.go(a);
      Object.assign(a.roll, { type, vs: TAB_ID(b), vsPart: "Main Body", vsZone: "P", part: "" });
      const r = rollLook(a);
      t.go(t.me);
      return r.L.map(s => (s.b ? s.t + ": " + s.b : s.t || String(s))).join(" | ");
    },
    turn(s, n) {
      for (let i = 0; i < (n || 1); i++) {
        t.go(s || t.me);
        ACT.endTurn();
        commit();
      }
      t.go(t.me);
    },
    dice(v) {
      if (v == null) delete W.__testRand;
      else W.__testRand = () => v;
    },
    // a roll from a at b through the roll panel's own function, accepted
    hit(a, b, type, o) {
      t.go(a);
      a.cur.ap = Math.max(a.cur.ap, 5);
      Object.assign(a.roll, { type, vs: TAB_ID(b), vsPart: "Main Body", vsZone: "P", part: "", override: false, sovr: false }, o || {});
      const n = (b.incoming || []).length;
      doCombatRoll();
      const L = (b.incoming || []).slice(n);
      L.forEach(p => {
        t.go(b);
        ACT.incAccept({ dataset: { id: p.id } });
        commit();
        (b.sensQ || []).slice().forEach(q => ACT.sensReact({ dataset: { id: q.id } }));
      });
      t.go(t.me);
      return L;
    },
    sens(s, z, total, from) {
      t.go(s);
      if (total) s.cur.sensFixed = total;
      if (from) s.cur.sensFrom = TAB_ID(from);
      Object.assign(s.roll, { zone: z, src: "Lewd", cloth: "0", sovr: false });
      doSensRoll(0, from ? "Lewd from " + tabName(from) : "test");
      delete s.cur.sensFixed;
      delete s.cur.sensFrom;
      commit();
    },
    pp(v) {
      t.adj("pp", v - (t.me.cur.pp | 0));
    },
    // ---- the page's own buttons
    click(sel, text) {
      const el = all(sel).find(x => !text || x.textContent.includes(text));
      if (!el) throw new Error("not on screen: " + sel + (text ? " “" + text + "”" : ""));
      el.click();
      return el;
    },
    set(sel, v) {
      const el = all(sel)[0];
      if (!el) throw new Error("not on screen: " + sel);
      if (el.type === "checkbox") {
        if (el.checked !== !!v) el.click();
      } else {
        el.value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    },
    adj(k, v) {
      if (!v) return;
      t.click('[data-a="bpAdj"][data-k="' + k + '"]');
      t.set(".bpadjv", v);
      t.click('[data-a="bpAdjGo"]');
    },
    panel(v) {
      if (t.me.ui.bDet !== v) t.click('[data-a="bpDet"][data-v="' + v + '"]');
    },
    // the Curse's own button on Play (its trigger, or "Forced"), by: who sets it off
    curse(n, forced, by, text) {
      t.panel("bc");
      const i = t.me.bc.findIndex(o => BYKEY[o.key].n === n);
      if (by) t.set("#bcWho-" + i, TAB_ID(by));
      if (text && !forced) t.set("#bcTxt-" + i, text);
      t.click('[data-a="' + (forced ? "bcForced" : "bcTrigger") + '"][data-i="' + i + '"]');
    },
    answer(s, label) {
      t.go(s);
      const p = s.prompts.find(x => (x.btns || []).some(b => b && b.label === label));
      if (!p) throw new Error("no prompt with “" + label + "” (" + s.prompts.map(x => x.title).join(", ") + ")");
      const k = p.btns.findIndex(b => b && b.label === label);
      t.click('[data-a="promptBtn"][data-id="' + p.id + '"][data-i="' + k + '"]');
      commit();
      t.go(t.me);
    },
    asks: (s, x) => s.prompts.some(p => (p.title + " " + p.text).includes(x)),
    fx: (s, n) => !!fxNamed(s, n),
    dis: (s, k) => computeFor(s).dice.disabled.has(k),
    add_: (s, k) => computeFor(s).rolls[k].add,
    st: (s, n) => s.status.some(x => x.name === n),
    log: (s, x) => (s.log || []).some(l => (l.title + " " + l.body).includes(x)),
    text: x => document.body.innerText.includes(x),
    rec: (s, n) => s.chars.concat(s.traits, s.bc, s.items).find(o => BYKEY[o.key] && BYKEY[o.key].n === n),
    warn: n => (t.go(t.me), reqCheck(key(n)).join(" | "))
  };
  const PLAYS = (W.PLAYS = []);
  W.PLAY = (e, b, rules, rest) => PLAYS.push({ e, b, rules, rest: rest || [] });
  // rules that aren't one entry's text (Base Mechanics, a group's opening): no cover check
  W.PLAY_BASE = (e, rules) => PLAYS.push({ e, base: 1, rules, rest: [] });
  W.PLAY_T = t;
  W.key = key;
  // the entry's own rule text, in one line
  const norm = s => String(s || "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
  const textOf = e => norm((e.d ? e.d + " " : "") + (e.x || ""));
  // [from, to] of a quote ("start … end") in txt, or null
  function span(txt, q) {
    const P = norm(q).split(" … ");
    const a = txt.indexOf(P[0]);
    if (a < 0) return null;
    if (P.length === 1) return [a, a + P[0].length];
    const z = txt.indexOf(P[1], a + P[0].length);
    return z < 0 ? null : [a, z + P[1].length];
  }
  // what of the text no quote covers (pieces of more than three words; headings of the layout left out)
  function uncovered(p) {
    const e = key(p.e, p.b),
      txt = textOf(e),
      out = [],
      S = [],
      // the names of its Curse / Blessing Trait and Counterpart, printed at its end
      names = new Set([e.trait, e.counter].filter(Boolean).join(" ").split(" "));
    p.rules.concat(p.rest).forEach(([q]) => {
      const s = span(txt, q);
      if (s) S.push(s);
      else out.push("not in the rulebook: " + q.slice(0, 80));
    });
    S.sort((x, y) => x[0] - y[0]);
    let at = 0;
    const gap = (a, b) => {
      const g = txt.slice(a, b).replace(/\(?[≥≤]?[\d~ +]+ PP\)?/g, " ").replace(/\b(Description|Activation|Effects?|Forced Activation Effect|Curse Trait|Blessing Counterpart|Blessing Trait|Curse Counterpart|Passive|Active|Neutral Action)\b/g, " ").replace(/[|:.\s]+/g, " ").trim();
      if (g.split(" ").filter(w => /[a-z0-9]/i.test(w) && !names.has(w)).length > 2) out.push("not covered: " + g.slice(0, 140));
    };
    S.forEach(([a, b]) => {
      if (a > at) gap(at, a);
      at = Math.max(at, b);
    });
    gap(at, txt.length);
    return out;
  }
  W.PLAYS_RUN = async (rx, part, parts) => {
    const re = new RegExp(rx || "."),
      res = [];
    const nt = window.note;
    for (const p of PLAYS.filter((x, i) => re.test(x.e) && (!parts || i % parts === part))) {
      try {
        if (!p.base) uncovered(p).forEach(u => res.push({ e: p.e, pass: false, rule: u }));
      } catch (x) {
        res.push({ e: p.e, pass: false, rule: String(x.message) });
      }
      for (const [q, f] of p.rules) {
        let r;
        try {
          t.fresh();
          const [want, got] = await f(t);
          r = { pass: JSON.stringify(want) === JSON.stringify(got), want: JSON.stringify(want), got: JSON.stringify(got) };
        } catch (x) {
          r = { pass: false, want: "", got: "ERROR " + String((x && x.message) || x).slice(0, 200) };
        }
        res.push(Object.assign({ e: p.e, rule: q.slice(0, 160) }, r));
      }
    }
    delete W.__testRand;
    return res;
  };
})();
