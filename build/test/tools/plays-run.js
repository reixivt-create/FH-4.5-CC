// Plays (build/test/plays.js + plays/*.js) on the real sheet with its default settings, one rule one result.
// node build/test/tools/plays-run.js [regex of entry names] [port]   → the rules that fail; exit 1 when any does
// runPlays(browser, port, rx) is the same for check-all.js: split over PARTS pages running at once. Saves last-plays.json
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const TEST = path.join(__dirname, ".."), PARTS = 4;
async function runPlays(browser, port, rx) {
  const name = JSON.parse(fs.readFileSync(path.join(TEST, "..", "version.json"), "utf8")).name, errs = [];
  const files = ["plays.js"].concat(fs.readdirSync(path.join(TEST, "plays")).filter(f => f.endsWith(".js")).sort().map(f => "plays/" + f));
  const one = async k => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage();
    page.on("pageerror", e => errs.push(String(e).slice(0, 300)));
    await page.goto(`http://localhost:${port}/${encodeURIComponent(name)}.html`);
    await page.waitForFunction(() => window.ACT || typeof ACT !== "undefined", null, { timeout: 20000 });
    await page.waitForTimeout(800);
    for (const f of files) await page.evaluate(fs.readFileSync(path.join(TEST, f), "utf8"));
    const r = await page.evaluate(([rx, k, n]) => window.PLAYS_RUN(rx, k, n), [rx || "", k, PARTS]);
    await ctx.close();
    return r;
  };
  const res = [];
  for (let k = 0; k < PARTS; k += 2) res.push(...(await Promise.all([one(k), one(k + 1)])).flat()); // two pages at a time
  if (!rx) fs.writeFileSync(path.join(TEST, "last-plays.json"), JSON.stringify(res, null, 1));
  return { res, errs };
}
module.exports = { runPlays };
if (require.main === module) (async () => {
  const port = +process.argv[3] || 8955, srv = spawn("node", [path.join(TEST, "serve.js"), String(port)], { stdio: "ignore" });
  await new Promise(r => setTimeout(r, 600));
  const b = await require("playwright").chromium.launch();
  let bad = 1;
  try {
    const { res, errs } = await runPlays(b, port, process.argv[2]);
    const B = res.filter(x => !x.pass);
    B.forEach(x => console.log("✕ " + x.e + " | " + x.rule.slice(0, 110) + (x.want !== undefined ? "\n    want " + x.want + "\n    got  " + x.got : "")));
    errs.forEach(e => console.log("PAGE ERROR " + e));
    console.log(res.length - B.length + " / " + res.length + " pass, " + new Set(res.map(x => x.e)).size + " entries");
    bad = B.length || errs.length ? 1 : 0;
  } finally { await b.close(); srv.kill(); }
  process.exit(bad);
})();
