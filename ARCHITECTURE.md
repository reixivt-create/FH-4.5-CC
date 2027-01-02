# Architecture

How the Fallen Heroine 4.5 Simulator is put together. This file only describes parts that rarely change. The history is in
docs/archive/HANDOFF-HISTORY.md and git; where things stand now is at the top of HANDOFF.md (Start here).

**This file is checked.** The build stops if a file under `build/src/` (the code, the data files, `shell.html`,
`style.css`) or a build script isn't named here. A new file gets a line in this file in the same version.

## The product

The app is one self-contained HTML page, `Fallen Heroine 4.5 Simulator.html`. It has no server and no network access (its
Content-Security-Policy blocks both). It holds:

- the rulebook's entries as data (`window.DB`)
- the app's code (all the JS files joined into one script)
- the version and changelog (`window.APP`)
- the "not fully built" advisories (`window.IMPL`)

It's built by `node build/build.js`. Never edit the HTML itself. The itch.io release is the same page saved as `index.html`
in a zip.

## Build pipeline (`build/build.js`)

1. **Format.** Prettier rewrites `build/src/**/*.js` to the layout in `.prettierrc.json`. The data files are left alone.
2. **Data.** The data DSL files are evaluated (`BOOK`, `G`, `FROM`, `X`, `N`, `GOETIA`). Each `X(name, mods, opts)` is one
   entry: `m` holds modifier keys such as `"EVA"` or `"EVA@TAIL"` (a key with `@` applies to one zone or part only), plus
   options (`c` conditions, `meta`, `req`, `parts` …).
3. **Rule text.** Each entry's text is sliced out of `build/raw/<Book>.norm.txt` by its heading. Item modifications,
   clothing presets and the Ars Goetia section are found by landmarks in the Items text.
4. **Guards** (any of these stops the build and names the fix):

   | Guard | File | Stops when |
   |---|---|---|
   | Source audit | `test/source-audit.js` | a rulebook line wasn't read or reviewed (`source-skips.json`) |
   | Rule sources | `test/rule-sources.js` | a rules check has no quote, or its quote isn't in the rulebook |
   | One rule, one result | `test/thin.js` | more rules checks than the baseline quote more rules than they compare results (since v0.8.7.0) |
   | Claims ledger | `test/claims.js` | a claim has no status; a claim marked built has no check whose quote covers it; a partial-table row has no gap claim |
   | Parse | (vm.Script) | the joined code doesn't parse |
   | Entry-name audit | `test/audit.js` | more checks for an entry's name appear outside `build/src/reg/` |
   | Override guard | `test/overrides.js` | more top-level functions are replaced by assignment |
   | State schema | `test/state.js` | a `cur` field isn't declared in `test/state-cur.json` with its lifetime |
   | Name guard | `test/names.js` | code or data looks up a name that isn't an entry |
   | Architecture | this file | a source file or build script isn't named here |

   When the build stops, the page isn't rebuilt, so tests run afterwards test the old page.
5. **Assemble.** The JS files are joined in the fixed order of `build.js`'s `app` list and dropped into `shell.html` with
   `style.css`, the data and the version. The page is written, plus a copy in `old versions/`.
6. **Report.** `test/report.js` writes `unimplemented-entries.html`. `test/impl-notes.js` makes the sheet's ⚠ notes from the open
   entries, the partial table (`test/report-notes.json`), the hand-worded `test/manual-notes.json` and the claims ledger's gaps;
   the build lists hand-worded notes that have gone out of date. The partial table lists every entry and general rule with a
   piece missing (name, works, missing, effort S / M / L, what it waits on); `claims.js` stops the build when a gap claim belongs to
   nothing on it (`gapSections`: which row a rule section belongs to; `leftover`: old gap lines of things built since). Then `test/gap-docs.js` writes the two gap documents from the
   ledger: `CLAIMS-GAPS.md` (by rulebook line) and `gap-priorities.html` (by shared system and effort, `test/tools/gap-priorities/`;
   its systems and efforts are hand-kept in `classify.js`). Don't edit them by hand.

Other scripts in `build/`:

- `bump.js` bumps the version and adds a changelog entry to `version.json`.
- `rulebook.js` writes `Rulebook.html`, a readable copy of the rulebook (git-ignored).
- `breaks.js` gives the shown rule text back the line breaks that the import joins (text boxes: Energy Blast's Casting Modes, Blessings and Curses), from the PDF extracts.
- `encyclopedia.js` writes the user's `Encyclopedia.html`, only when asked (git-ignored).
- `tools/gdoc-import.js` re-imports the rulebook from the author's Google Doc into `build/raw/`. Diff it before using it.

## The data (`build/src/data/`)

One file per book: `body1.js`, `body2.js`, `body3.js` (Body Characteristics), `soul.js`, `physical.js`, `magic.js`,
`items.js`, `curses.js` (Blessings, Curses and their Traits). These files only state names, groups and static modifiers.
Everything an entry *does* is in the registry.

## The runtime state

| Name | Where | What |
|---|---|---|
| `TABS` | `encounter.js` | every character in the encounter (one state object each) |
| `ST` | | the active character |
| `ENC` | `positions.js` | groups and positions (Near / Far / Distant) |
| `SETTINGS` | `rollio.js` | app settings (`classic` = the old layout) |

`newState()` (in `engine.js`) shows a character's shape:

- `id`, `lvl`, `base`: who they are and their level and base stats
- `hp`, `hpMax`, `bound`: per body part
- `cur`: everything that changes in play. Each field is declared in `test/state-cur.json` with a lifetime: saved, battle,
  turn, rest or scratch.
- `chars`, `traits`, `items`, `clothes`, `bc`: what they have, one record `o` per entry
- `temps`: effects, buffs and sustained Spells
- `status`, `pen`, `penBy`, `boundBy`: statuses and who holds whom
- `incoming`, `prompts`, `log`

**The cycle.** An action changes state, then calls `commit()` (`actions.js`). `commit()` runs the watchers (`sync` hooks,
sweeps) and then `persist()` and `render()`. `compute(st)` (`engine.js`) derives the whole sheet from state each time: stats,
dice, modifiers and notes. Nothing derived is stored.

## Code map (`build/src/`, in build order)

**Engine and services**

- `engine.js`: constants, `newState`, `migrate`, `compute` (all modifiers, caps, dice), `computeDice`
- `itemmods.js`: item and clothing modifications, the clothing slot rule
- `boosts.js`: Characteristic → Trait boosts, granted and banned Traits
- `encounter.js`: tabs, rolls against other characters. `sendIncoming` sends a roll; Accept / Negate / Contest chains;
  `incAccept`; `defKinds` (the zones a defence counts); `elemStatus`
- `positions.js`: groups and moves with their AP costs
- `take.js`: taking items from others
- `holds.js`: penetration and binding: Release, Interrupt, Endure
- `forms.js`: Henshin / Magical Girl transformation states
- `locks.js`: requirement locks
- `reactions.js`: Swift Form, Counter Dodge, Parry, Trait Spells in the roll list
- `effects.js`: effects engine (`st.temps`), roll hooks (`fxDiceVs`, `fxRaw`)
- `specials.js`: special rolls, Elemental imbues, reactions, imbue AP
- `abilities.js`: automation settings, the Abilities panel, Mana payment, `apCostOf`
- `trackers.js`: per-character counters (`st.trk`), `landedHooks`, traps, created items
- `hooks.js`: group auras, act gates, turn-start dispatch, `resCheck`
- `extras.js`: True Damage, `rollCheck`, prompt handlers
- `bc.js`: Blessing & Curse engine: Strength vs Resistance, Forced Activations, Curse Rolls landing
- `more.js`: shared mechanics: bonds, devouring (`devourStage`), wearables held (`canHoldWear`), item / form helpers

**Classic sheet UI** (still drawn in the new layout's tabs)

- `ui.js`: top bar, identity, dice roller
- `ui-sheet.js`: Combat Dashboard, pleasure, characteristics, traits, Blessings & Curses
- `ui-raw.js`: Text Sheet and `render()`
- `ui_items.js`: clothing grid, Items & Clothing
- `clothaccess.js`: clothing reach and displacement
- `advanced.js` / `advanced2.js`: Advanced Characteristic editors (Cybernetics, Gemstone Host, R.A.P.E …)

**The registry** (`build/src/reg/`, see below)

**After the registry**

- `layout.js`: side-by-side view
- `compact.js`: compact view
- `examples.js`: example encounters
- `charfile.js`: character files (import / export, `readImport`)
- `rollgate.js`: `rollStops`, the one check of what stops a roll (the roll panel and `doCombatRoll` both use it), `ruleFree`
- `actions.js`: `commit`, the log, `doCombatRoll`
- `actions-sens.js`: Sensitivity rolls, statuses, climax, rest, `endTurn`
- `actions-events.js`: event delegation (`ACT`), saves, boot
- `rollio.js`: `SETTINGS`, roll import / export, rewind

**The new layout** (the default since v0.7.48.0; More › Classic layout switches back). It only draws, and the rules stay
in the code above. The goldens replace `render()`, so none of this runs in them.

- `beta.js`: frame, Table setup, Recap, Send / Paste
- `beta-play.js`: Play columns (React / Act / Dashboard), Holding lists
- `beta-build.js`: Build page
- `beta-browse.js`: the entry browser (categories beside their entries) for Characteristics, Traits, Items, Clothing and Blessings & Curses; the rule text on hover / double tap
- `beta-gear.js`: Gear page
- `beta-body.js`: Body & Pleasure tab
- `beta-dlg.js`: Text Sheet and dialogs

## The registry

One record per entry holds everything its rule does beyond the data:

```js
REG("Name", { order: 30, mods(st, o) { … }, send(st, o, P, t, info) { … }, always: { sync(st) { … } } })
```

The top of `reg/core.js` lists every hook point: the slot, where it fires, its arguments and what it returns. Read it
before adding a hook.

**How a record joins in.** `own` hooks run for the character who has the entry. `aura.<slot>` hooks run for every other
character. `always.<slot>` hooks run for everyone.

**Dispatch.** `regFire` collects every answer, `regFirst` takes the first answer, and `regReduce` passes a value through each hook.

**Other things a record can declare:**

- **Table slots** (`ability`, `special`, `spell`, `spellFx`, `reaction`, `curse`, `manual`, `apOnly`, `advanced`, `imbue`,
  `boostTier`, `boosts`) fill the per-entry tables in `views.js`.
- **Named hooks** react to another entry's action: `onSpecial` / `onSpecialUsed`, `onSpell` / `onSpellCast`, `onAbility`.
- **Rules** are switches inside shared formulas: `rules: {multiArmed: 1}` is read with `regRule(st, "multiArmed")`.
  `boostRules` and `regBoost` work the same way for boosts.
- **Item records** run once per equipped copy (`o` = that copy). Pacification Equipment that's worn runs
  `applied: {slot(wearer, r, placer, …)}`. Item-only slots: `item` (static flags read with `itemIs`), `use`, `equip` /
  `unequip` / `dropped`, `itemUI`, `proficiency`.
- **UI extras:** `blessing.on`, `actions`, `prompts`, `trackers`.

**Adding behaviour.** Put it in the entry's record. Never check an entry's name outside `reg/`: the entry-name audit
stops the build. If no slot fits, add a hook point in the shared code and add it to the table at the top of `core.js`.

**Order and bands.** A record with hook slots needs `order`; `orders: {"send": 5}` sets one slot's order. When a slot fires
from several places, each place fires only a band of orders:

- `send` / `targeted` in `sendIncoming`: `@0-5.025`, then `@5.025-10`, then `@out` (20 and up)
- `turnStart`: 0–10 aura, 10–20 Blessing & Curse, 20–21 more.js, 21–45, 50–60 boosts, 60–70 rewind

A hook outside every band never fires.

**Load-time warnings.** `REG` warns about an unknown slot, a name that isn't an entry, and hook slots without an order. The
full check fails on any `REG` warning.

**Disabled entries.** `regOffTest(st)` (`reg/core.js`) gives the reason an entry is off: Disabled, Earth-bound, Must Be
Grounded … An entry that's off has no hooks. `compute` skips such entries the same way. `metaBlock(st, e)` (`reg/shared.js`)
blocks using an Active.

**Files:**

| File | What |
|---|---|
| `core.js` | `REG`, the dispatcher, services (`immuneTo`, `elemDmgX`, `tierGate` …), `regOffTest` |
| `shared.js` | helpers several records use (`metaBlock`) |
| `tech.js` | Tech and Mana Batteries |
| `integ.js` | Items Integrated into Body Parts (Cybernetics, Metallic Frame) |
| `cymods.js` | Cybernetics Mods with an effect of their own: `cyMod` (how many work now), the Mind Mods' Blocks, `cyActs` (the moves) |
| `custom.js` | Custom Spells (S.P.E.L.L Creation): the definition on the Trait record (`o.cdef`), `cxReg` (its entry in `BYKEY`, `SR`, `FX_DEFS`), Points and Tier, `cxLand` / `cxCastFx` (its effects), and the builder form `cxEditor` |
| `custom-phys.js` | Custom Physicals (The Art of War): the same frame (`cdef.kind` "phys"), Methods, Categories, Item Use (`CXP_…`), AP Cost (`cxpAP`), `cxpSR` (rolled) / `cxpABIL` (used on themself or an Ally), `cxpRollAs` (the roll type its standard rules follow), `cxpLand` and the form's part `cxpForm` |
| `custom-combo.js` | Combo Spell: the same frame (`cdef.kind` "combo", its Base and Craft Spells), casting (`cboCast`, `cboMana`), landing (`cboLand` runs each Spell's own record, `cboSettle` its Turn Duration), the lock on the Spells used (`cboLockT` / `cboLockC`) and the builder in the Trait's row |
| `dramatic-call.js` | Dramatic Call: Energized Actions (`cur.dc`), the Call List, the shout (`dcShout`), the Extra Effects (`dcPack` / `dcApply`), sleeping Passive Traits (`dcSync`) and the builder in the Characteristic's row |
| `symbiont.js` | Cryptoid Symbiont: its own sheet (`symOpen`, `symFit`), HP and AP, the Second Skin (`symZone`, `symTakes`), Feeding (`symFeed`, `symSens`), Larvae and the Sapient Override |
| `toolconv.js` | Tool Conversion (Soul): an Opponent's Conversion (`cur.conv`: Method, Stage, Tool Forms), the Stage Penalties as one effect (`tcSync`), the cures under Abilities (`tcActs`), Rests; Support Slut's own Willing Tool (`tcSelfSet`, `conv.self`), on the Build page too (`tcBuildRow`) |
| `elevation.js` | Elevation Levels: `elevOf`, `elevSet`, `elevForce`, `elevWays` (the buttons), `elevMeans`, Subsurface, `elevTurnStart` |
| `body-a-e.js`, `body-f-l.js`, `body-m-r.js`, `body-s-w.js` | Body Characteristics, alphabetical |
| `soul-a-d.js`, `soul-e-h.js`, `soul-i-r.js`, `soul-s.js`, `soul-t-v.js` | Soul Characteristics |
| `physical.js` | Physical Traits |
| `magic-a-e.js`, `magic-f-i.js`, `magic-j-p.js`, `magic-r-y.js` | Magic Traits |
| `elemental-tech.js` | the Elemental Advanced Techniques (Pyro-, Electro-, Glacio-, Geo-, Aero- and Hydrokinesis): Target Ranges that aren't Spells (`etOpts`, `etTech`), toggled fields (`etToggle`, `etFields`), Ice (`iceBind`, `iceOn`), what draws Fulgur (`drawsPart`) |
| `terrain.js` | Terrain (optional GM rules): `ENC.terrain` / `ENC.occ`, the positions inside and Near one (`terrRel`, `terrMoveApply`), Occupying (`terrEnter`, `terrLeave`, `terrOffer`), its Effects (`terrOf`, `terrFx`, `terrMods`, `terrRollX`), Water and its Elemental interactions (`terrWays`), cover and Terrain with HP (`terrCover`, `terrHurt`), its cards in the Encounter panel and its dialog |
| `telepathy.js` | Wordless Connection's Magical Bonds |
| `bctrait.js`, `blessing.js`, `curse.js` | Blessing / Curse Traits, Blessings, Curses |
| `item.js` | core Items |
| `item-pacification.js`, `item-expendables.js`, `item-apparel.js`, `item-combat.js`, `item-seals.js`, `item-followups.js` | Items, one file per section |
| `styles.js` | clothing styles |
| `mods.js`, `mods-blessed.js`, `mods-items.js`, `mods-tsuku.js`, `mods-koinos.js` | item and clothing modifications |
| `toggles.js` | what belongs in a roll's Options: which toggles (`TOG_AT`), which next-roll actions (`OPT_NEXT`: picked in Options, paid when Roll is pressed, `optRun`) and the choices shown on the React cards |
| `views.js` | fills the per-entry tables (ABIL, SR, SPELL_FX, RX, IMBUE …) from the records |

Some records sit outside their letter range on purpose, because their order matters.

## Checks (`build/test/`)

**The full check.** `npm run check` (`test/tools/check-all.js`) builds the last commit in a temporary worktree as the
baseline, then compares it with the current build in headless Playwright. The parts run side by side, each on its own page (the
goldens split over four), in about 90 s:

- **Goldens** (`golden.json`, `harness.js`): recorded scenarios replayed step by step. Any change in state is a difference.
- **Interactions** (`interactions.js`): UI scripts.
- **Tables**: each entry's per-entry tables and its code compared with the baseline. Expected differences are named in
  each commit message.
- **Plays** (`plays.js` and `plays/*.js`, run by `tools/plays-run.js`, in the full check since v0.8.7.0): each rule of a
  re-checked entry played on the real sheet with its default settings and a plain character, through the page's own buttons where
  there is one; one quoted rule, one result, and the quotes must cover the entry's whole text. `node build/test/tools/plays-run.js
  "Futa"` runs the entries whose name matches. New entries and every bug report get a play.
- **Rules** (`rules.js`): assertions from the rulebook. Each has a quote in `rule-sources.json`: rulebook text, a user
  ruling `{r, d}` or an assumption `{a}`. The data-row checks (`rows.js` → `rows-expect.json` with `rowcheck-core.js`; `lists.js` / `listcheck-core.js`; `limits.js` / `limitcheck-core.js`)
  run here too. After a rulebook re-import, regenerate them with `node build/test/rows.js`.
- **Files** (`files.js`): character-file import and export.

`KEEP_BASELINE=1` keeps the baseline for inspection; afterwards run `git checkout -- build/test/baseline.html`.

**The fast loop.** `bash build/test/tools/fastrules.sh` builds, runs only the rules check, and lists the failures (about
1 minute).

**The ledgers:**

| File | What |
|---|---|
| `claims.json` | every statement in the rulebook, each with a status: built, text, ruling, flavour, skip or gap. `node build/test/claims.js --todo` lists the open ones. |
| `report-notes.json` `.partial` | the partial table: entries only partly built, with what's left |
| `RULES-FOR-CLARIFICATION.md` | rule texts with more than one reading, and the user's rulings (Settled) |

**Tools.** `test/tools/pw.js` drives the page or the runner headless. `page.js` opens the real sheet for a script, `only.js` runs the rule checks matching a pattern, `plan.js` adds a version to PARTIAL-BUILDOUT-PLAN.md, `zip-itch.sh` makes the itch.io zip. Scripts there use the helpers in `test/tools/lib.js`.
`test/serve.js` serves the runner (`runner.html`).

## Conventions that bite

- Patch files with Node or Edit, never Python: Python writes CRLF, which silently breaks `report.js`.
- Bump `version.json` before building a version; the full check doesn't rebuild the page.
- Don't edit `build/src` or `build/test`, or run the build, while a full check runs: it reads the live tree.
- Rewrite `claims.json` with `JSON.stringify(J, null, 1) + "\n"` (its committed layout).
