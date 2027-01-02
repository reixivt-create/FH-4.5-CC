// node build/test/tools/check-all.js [commit]   → the full check in one command (headless Playwright)
// Builds <commit> (default HEAD, the last committed version) in a temporary git worktree and uses it as build/test/baseline.html,
// and runs goldens (runAll, split over GOLDEN_PARTS pages), interactions, tables, the rules check and the file checks side by side,
// each on its own page in its own browser context (own storage). Prints one summary,
// and puts baseline.html back. Results are saved by the runner as usual (last-run / last-interactions / last-tables / last-rules.json).
// Exit code 0 only when every golden matches, every interaction script matches, the tables are identical and every rule passes.
// env: KEEP_BASELINE=1 leaves the built baseline in place (for inspect: node pw.js runner inspect), PORT (default 8769),
// PAR (default 8): how many parts run at once; 2 when memory is short (a page that runs out of it stops with "Target crashed")
const { spawn, execFileSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..", "..", ".."), TEST = path.join(ROOT, "build", "test"), BASE = path.join(TEST, "baseline.html");
const PORT = +process.env.PORT || 8769, commit = process.argv[2] || "HEAD";
const { runFiles } = require("./files-run.js"), { runPlays } = require("./plays-run.js");
const GOLDEN_PARTS = 4, PAR = Math.max(1, +process.env.PAR || 8);
let slots = PAR; const queue = [];
const slot = async f => { if (slots > 0) slots--; else await new Promise(r => queue.push(r)); try { return await f(); } finally { const n = queue.shift(); if (n) n(); else slots++; } };
const run_ = require("util").promisify(require("child_process").execFile);
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();

(async () => {
  const t0 = Date.now(), lines = [];
  const say = s => { lines.push(s); console.log(s); };
  // the previous version, built in a worktree
  const sha = git("rev-parse", "--short", commit), wt = path.join(os.tmpdir(), "fh-baseline-" + sha);
  if (fs.existsSync(wt)) { try { git("worktree", "remove", "--force", wt); } catch (e) { fs.rmSync(wt, { recursive: true, force: true }); git("worktree", "prune"); } }
  git("worktree", "add", "-f", "--detach", wt, sha);
  let bad = 0;
  const srv = spawn("node", [path.join(TEST, "serve.js"), String(PORT)], { stdio: "ignore" });
  let browser;
  try {
    const buildBaseline = async () => {
    await run_("node", [path.join(wt, "build", "build.js")], { cwd: wt, maxBuffer: 1e8 });
    const name = JSON.parse(fs.readFileSync(path.join(wt, "build", "version.json"), "utf8")).name;
    // the baseline's code in the current Prettier layout, so the tables (which compare function source) see only real changes:
    // its own build runs on its code as committed (its build-time tools read that layout), then the formatted code replaces it
    const appOf = () => { const b = fs.readFileSync(path.join(wt, "build", "build.js"), "utf8"), m = b.match(/const app=\[([^\]]+)\]/);
      return JSON.parse("[" + m[1] + "]").map(f => fs.readFileSync(path.join(wt, "build", "src", f), "utf8")).join("\n"); };
    let html = fs.readFileSync(path.join(wt, name + ".html"), "utf8"); const app0 = appOf();
    for (const f of [".prettierrc.json", ".prettierignore"]) if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(wt, f));
    await run_(process.execPath, [path.join(ROOT, "node_modules", "prettier", "bin", "prettier.cjs"), "--write", "--log-level", "warn", "build/src/**/*.js"], { cwd: wt });
    const app1 = appOf();
    if (app1 !== app0) { if (!html.includes(app0)) throw new Error("the baseline's code wasn't found in its HTML"); html = html.replace(app0, () => app1); }
    fs.writeFileSync(BASE, html);
    };
    await new Promise(r => setTimeout(r, 600));
    browser = await chromium.launch();
    const errs = [];
    // the registry checks its records as it loads (reg/core.js REG): a warning there means a record needs fixing (the current build's
    // only: the baseline, an older build, is loaded in the same page)
    const regWarn = [];
    const onWarn = m => { if (m.type() === "warning" && /^REG /.test(m.text()) && !/baseline.html/.test((m.location() || {}).url || "") && !regWarn.includes(m.text())) regWarn.push(m.text()); };
    // one part on a page of its own; a part that stops with an error in the runner (it never sets its result) fails the check
    const run = (fn, key, filter) => slot(async () => {
      const ctx = await browser.newContext(), page = await ctx.newPage();
      page.on("pageerror", e => errs.push(String(e))); page.on("console", onWarn);
      await page.goto(`http://localhost:${PORT}/`); await page.waitForTimeout(1500);
      await page.evaluate(f => { document.querySelector("#inspectId").value = ""; document.querySelector("#filter").value = f; }, filter || "");
      await page.evaluate(([f, k]) => { delete window[k]; window.__ended = 0; window[f]().then(() => { window.__ended = 1; }); }, [fn, key]);
      await page.waitForFunction(() => window.__ended, null, { timeout: 3600000, polling: 250 });
      const out = await page.evaluate(k => window[k], key);
      if (out === undefined) throw new Error(fn + " stopped: " + await page.evaluate(() => (document.querySelector("#summary").innerText + " " + document.querySelector("#detail").innerText).slice(0, 2000)));
      await ctx.close();
      return out;
    });
    const ver = JSON.parse(fs.readFileSync(path.join(ROOT, "build", "version.json"), "utf8")).version;
    // the parts, started together; the interactions and the tables wait for the baseline's build
    const base = buildBaseline();
    const all = Promise.all([
      Promise.all(Array.from({ length: GOLDEN_PARTS }, (_, k) => run("runAll", "__last", "part:" + k + "/" + GOLDEN_PARTS))),
      base.then(() => run("interactions", "__inter")),
      base.then(() => run("tables", "__tables")),
      run("rulesCheck", "__rules"),
      slot(async () => { const c = await browser.newContext(); const r = await runFiles(c, PORT); await c.close(); return r; }),
      slot(() => runPlays(browser, PORT))
    ]);
    const [gParts, it, tb, rl, fl, pl] = await all;
    say(`Full check: current v${ver} against ${commit} (${sha})`);

    const g = gParts.reduce((a, p) => ({ total: a.total + p.total, match: a.match + p.match, bad: a.bad.concat(p.bad), fresh: a.fresh.concat(p.fresh), gone: a.gone.concat(p.gone || []) }), { total: 0, match: 0, bad: [], fresh: [], gone: [] });
    fs.writeFileSync(path.join(TEST, "last-run.json"), JSON.stringify(g));
    const gOk = !g.bad.length && !g.fresh.length && !(g.gone || []).length; if (!gOk) bad++;
    say(`Goldens: ${g.match} / ${g.total} match` + (g.bad.length ? `; ${g.bad.length} differ: ${g.bad.slice(0, 20).map(x => (x && x.id ? x.id + " (" + x.step + ": " + (x.what || []).join("/") + ")" : x)).join(", ")}${g.bad.length > 20 ? " …" : ""}` : "") +
      (g.fresh.length ? `; ${g.fresh.length} new` : "") + ((g.gone || []).length ? `; ${g.gone.length} gone` : ""));

    const iBad = Object.entries(it).filter(([, r]) => r.diff.length || r.errs.length); if (iBad.length) bad++;
    say(`Interactions: ${Object.keys(it).length - iBad.length} / ${Object.keys(it).length} match` +
      iBad.map(([id, r]) => `\n  ${id}: ${r.diff.join(", ")}${r.errs.length ? " errors: " + r.errs.join("; ") : ""}`).join(""));

    if (tb.rows.length) bad++;
    say(`Tables: ${tb.rows.length ? tb.rows.length + " differences" : "identical"} (${tb.n} entries)` +
      tb.rows.slice(0, 40).map(r => `\n  ${r[0]} ${r[1]}: ${r[2]}`).join(""));

    const rBad = rl.filter(x => !x.pass); if (rBad.length) bad++;
    say(`Rules: ${rl.length - rBad.length} / ${rl.length} pass` + rBad.map(x => `\n  ${x.id}: expected ${x.expect}, got ${x.got}`).join(""));

    // character-file checks (files.js) on the real sheet page, rendering on
    const fBad = fl.res.filter(x => !x.pass); if (fBad.length || fl.errs.length) bad++;
    say(`Files: ${fl.res.length - fBad.length} / ${fl.res.length} pass` + fBad.map(x => `\n  ${x.id}: expected ${x.expect}, got ${x.got}`).join("") + (fl.errs.length ? "\n  page errors: " + fl.errs.slice(0, 5).join("; ") : ""));

    // the plays (plays.js): each rule of a re-checked entry, one result each, on the real sheet with its default settings
    const pBad = pl.res.filter(x => !x.pass); if (pBad.length || pl.errs.length) bad++;
    say(`Plays: ${pl.res.length - pBad.length} / ${pl.res.length} pass (${new Set(pl.res.map(x => x.e)).size} entries)` + pBad.map(x => `\n  ${x.e}: ${x.rule} expected ${x.want}, got ${x.got}`).join("") + (pl.errs.length ? "\n  page errors: " + pl.errs.slice(0, 5).join("; ") : ""));

    if (errs.length) { bad++; say("Page errors:\n  " + errs.slice(0, 20).join("\n  ")); }
    if (regWarn.length) { bad++; say("Registry warnings:\n  " + regWarn.slice(0, 20).join("\n  ")); }
  } catch (e) { bad++; say("CHECK ERROR " + (e.stack || e)); }
  if (browser) await browser.close();
  srv.kill();
  if (!process.env.KEEP_BASELINE) { try { git("checkout", "--", "build/test/baseline.html"); } catch (e) {} }
  try { git("worktree", "remove", "--force", wt); } catch (e) {}
  say(`${bad ? "FAILED" : "PASSED"} in ${Math.round((Date.now() - t0) / 1000)} s`);
  fs.writeFileSync(path.join(TEST, "last-check-all.txt"), lines.join("\n") + "\n");
  process.exit(bad ? 1 : 0);
})();
