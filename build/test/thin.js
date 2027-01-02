// Thin checks: a rules check (rules.js) that quotes more rules than it compares results. One of its rules can then be missing and the
// ledger still calls it "checked" (Corruption's "Curses Inflicted … +2" was never built, v0.8.7.0). Counted from the last full run
// (last-rules.json: what each check expects) and the claims each check quotes. build.js stops when the number of thin checks rises
// above the baseline (thin-baseline.json): a new check compares one result for each rule it quotes, or the entry gets a play (plays.js).
// The table readers (data.*) compare each row themselves and aren't counted.
//   node build/test/thin.js          → the count, and the thinnest checks
//   node build/test/thin.js --set    → lower the baseline to today's count
const fs = require("fs"), path = require("path"), T = __dirname, BASE = path.join(T, "thin-baseline.json");
const leaves = v => (Array.isArray(v) ? v.reduce((a, x) => a + leaves(x), 0) : v && typeof v === "object" ? Object.values(v).reduce((a, x) => a + leaves(x), 0) : 1);
function check(claims) {
  const all = (claims || require("./claims.js").check()).all, by = {};
  all.forEach(c => (c.checks || []).forEach(k => (by[k] = (by[k] | 0) + 1)));
  let R = [];
  try { R = JSON.parse(fs.readFileSync(path.join(T, "last-rules.json"), "utf8")); } catch (e) {}
  const thin = [];
  R.forEach(r => {
    if (/^data\./.test(r.id) || !by[r.id]) return;
    let n = 1;
    try { n = leaves(JSON.parse(r.expect)); } catch (e) {}
    if (n < by[r.id]) thin.push({ id: r.id, rules: by[r.id], results: n });
  });
  thin.sort((a, b) => b.rules - b.results - (a.rules - a.results));
  let base = null;
  try { base = JSON.parse(fs.readFileSync(BASE, "utf8")).thin; } catch (e) {}
  return { thin, base, rose: base != null && thin.length > base };
}
// the plays (plays.js, plays/*.js), read without a browser: {entry, rules}
function plays() {
  const L = [], W = {}, P = (e, b, rules) => L.push({ e, rules: rules.length }), B = (e, rules) => L.push({ e, base: 1, rules: rules.length });
  const D = path.join(T, "plays");
  (fs.existsSync(D) ? fs.readdirSync(D) : []).filter(f => f.endsWith(".js")).forEach(f => new Function("PLAY", "PLAY_BASE", "window", fs.readFileSync(path.join(D, f), "utf8"))(P, B, W));
  return L;
}
module.exports = { check, plays };
if (require.main === module) {
  const r = check(), p = plays();
  if (process.argv.includes("--set")) { fs.writeFileSync(BASE, JSON.stringify({ thin: r.thin.length }) + "\n"); console.log("baseline " + r.thin.length); }
  else {
    console.log(r.thin.length + " thin checks (baseline " + r.base + "), " + r.thin.reduce((a, x) => a + x.rules, 0) + " rules rest on them; plays: " + p.filter(x => !x.base).length + " entries, " + p.reduce((a, x) => a + x.rules, 0) + " rules");
    r.thin.slice(0, 30).forEach(x => console.log("  " + x.id + ": " + x.rules + " rules, " + x.results + " results"));
  }
}
