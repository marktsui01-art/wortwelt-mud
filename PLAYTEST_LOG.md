# Playtest & Iteration Log

## Scope
End-to-end automated browser playtests in headless Chromium against `scripts/dev_server.py` (`http://127.0.0.1:8765`) with live `/api/telemetry` ingestion, covering:
- All **34 rooms of *Das Dorf*** (28 surface rooms + 6 underground rooms in *Altes Gewölbe*)
- **9 rooms of *Die alte Mine*** and **5 Mine/Dorf NPC quests** + *Die verschollene Dorfglocke*
- **Day/Night cycle** (`warten`, `nightNpcs`, `nightDark`), **timed hunting-zone respawns**, **Bounty Board (`brett`)**, **real-time Combat Speed Knob + Pause-on-Gloss**, **Save/Continue (`Spielstand`)**, **Immersion Mode**, and **Telemetry**

## Verification Results
- **World & Data Validator (`verify_mud.mjs`):**
  - 47 total rooms (`dorf`: 28, `dorf_gewoelbe`: 6, `mine`: 9, `turm`: 4), 0 exit/coordinate/bind/reference errors.
  - Grammar decks: `dorf` 24, `mine` 24, `turm` 16.
  - Dictionary: **1,212 entries** (**98.8%** content-word coverage across Dorf, Gewölbe & Mine).
- **34-Room Dorf & Telemetry Playtest (`playtest_dorf34.mjs`):**
  - **62 / 62 checks passed**, all 34 Dorf + Gewölbe rooms visited, 0 JS console errors, 0 runtime exceptions, 0 HTTP errors, and `0` unknown commands / `0` gloss misses in clean post-iteration telemetry.
- **Save/Continue & Mine Regression Suite (`verify_iteration.mjs` + `playtest_mud.mjs`):**
  - `verify_iteration.mjs`: **10 / 10 passed** (auto-resume banner, slots, JSON roundtrip, `gegengift` immunity, `Brezel`/`Rekrutiere` chips, `*italic*` rendering).

## Issues Found by Playtester & Telemetry — Fixed
1. **Permanent enemy shield slog (`src/combat.js`):** `c.shielded` never expired for `Schwert & Schild` players against `kellerwaechter` (taking 30 turns). Added 2-turn `shieldTurns` duration and allowed perfected `kontern` (`counterReady`) to break shields (reducing `kellerwaechter` fight to 17 turns).
2. **Dorf dictionary & function-word gaps (`data/dictionary.json`):** Expanded from 653 to **1,212 entries**, adding missing Dorf compounds (`Dorfglocke`, `Kräuterbeete`, `Weinregal`, `Eichenfass`, `Messinglaterne`, `Bergquellwasser`), participles, and core A2 articles/pronouns/prepositions/modals.
3. **`jaegerhuette` examine key mismatch (`data/rooms.json`):** Aligned key `"trophäe"` → `"jagdkarte"` to match its `"Jagdkarte"` label.
4. **Repeatable training & non-combat feedback (`src/ui.js`, `src/parser.js`):** Labeled `strohpuppe` chip as `Übungskampf`, added friendly hint when typing movement directions inside combat, and handled combat verbs typed immediately after combat ends cleanly without noisy `unknown` telemetry.

## Headless Harness, Monte Carlo Balance Sweep & Blind Learner Playtest
- **Headless Regression Suite (`scripts/headless_test.mjs`):** **77 / 77 checks pass in 168.5ms** (pure Node ESM with manual combat clock — ~1,000x faster than multi-minute Chromium runs).
- **World Validator (`scripts/validate_world.mjs`):** **47 rooms**, `0` structural errors, **1,222 dictionary entries** (**99.0%** Dorf + Gewölbe + Mine content-word coverage).
- **Monte Carlo Balance Sweep (`scripts/balance_sweep.mjs`):** **2,160 simulated fights** (60 trials x 12 enemies x 4 weapons x 3 companion states), **0 outliers** (`win% >= 93%` solo, `100%` with companions, `<= 13.0` avg turns). Adding a blockable claw telegraph to `kellerkaefer` reduced `Schwert & Schild` solo average turns from **11.9t** to **5.8t**.
- **Blind A2/B1 Learner Playtest (`scripts/cli_play.mjs` in Immersion Mode):** Fresh isolated subagent with zero access to source/JSON files visited **26 rooms**, reached Level 4 / 314 Gold, won 5/5 fights, solved *Die verschollene Dorfglocke* 100% from German clues, and hit **37 / 38** gloss lookups across **172 telemetry events**.
- **UI & Telemetry Browser Smoke (`scripts/ui_smoke_cdp.mjs`):** **9 / 9 checks pass in 6.5s** in headless Chromium (`Network.setCacheDisabled: true`, injectable debug clock) with live `/api/telemetry` ingestion and `0` console/runtime/HTTP errors.

### Blind Playtest Issues Found — Fixed
1. **Immersion Mode combat & starter weapon discoverability (`src/parser.js`, `src/combat.js`, `data/items.json`):** `hilfe` during combat was tracked as an unknown command instead of listing equipped weapon skills, and `inventar` hid active abilities. Added combat `hilfe`, `inventar` active abilities display, and weapon/attack aliases (`konter`, `parieren`, `schlagen`).
2. **Natural German parser phrasings (`src/parser.js`):** Supported `gehe/geh/lauf nach [richtung]`, item verbs (`pflücke`, `sammle`, `hebe ... auf`), and `schau ... an` / `betrachte ...`.
3. **Active bounty visibility (`src/parser.js`):** Updated `aufgaben` to print active Anschlagbrett bounty titles, descriptions, and locations instead of only a count.
4. **World, clue & gloss polish (`data/rooms.json`, `data/enemies.json`, `data/dictionary.json`):** Removed duplicate `anton` placement from `glockenturm`, added `alte_scheune` `nightDesc`, replaced `westgasse` `shortDesc` mini-map codes with plain German room names, fixed `Kritzelei` spelling, and added missing `rastet`/`einrasten` + compound entries.

## Human Playtest Backlog (#24–#31), Blind Mystery V2 & Final Audit
- **Human Playtest Improvements (`#24`–`#31`):** Clarified pre-collected quest turn-ins, added examinable ASCII Mine `karte` over the tavern fireplace, audited all 47 rooms for enemy-guarded & hidden loot plus state-aware companion banter/clues, made Lukas free & Mira favor-gated (`Quellwasser`), added companion intros/swap/dismiss + **+20% Solo-Mut-Bonus**, removed early *Dorfglocke* spoilers, expanded dictionary coverage to **1,635 entries** (**99.7%** core / **98.8%** all-surface), and added `shop_buy`/`weapon_equip` telemetry + real-session parser polish.
- **Blind Mystery V2 Solvability Verification (`cli_play.mjs --immersion`):** Fresh isolated `flash` subagent verified zero spoilers on `kapelle.tagebuch` & initial `aufgaben` and solved *Die verschollene Dorfglocke* **100% blind** (`20` rooms, `111` telemetry events, `0` gloss misses).
- **UI Smoke & Final Audit:** `scripts/ui_smoke_cdp.mjs` passed **9/9 in 6.9s** against isolated `--telemetry-file` (preserving live `telemetry/events.jsonl`), and an independent `pro` changeset review caught 4 fixes (`karte` layout, `stun`/`freeze` `hadTelegraph` snapshot, legacy Mira save flag, telemetry `None` safety), all resolved and re-verified (`112/112` headless checks pass, `0` balance outliers).

## Game Balance, Anti-Cheese, 3-Tier Aggro, A+D Economy & TypeRacer (`T1`–`T6`)
- **Combat Anti-Cheese & Threat Rebalance (`T1`, `T2`):** Closed `blocken` spam (consecutive guard fatigue `50%` mitigation + no counter, normal-hit `30%` chip dmg, 1-turn `counterWindow`), added post-stun `ccImmune`, capped Lukas (`2` taunts, action-linked `3 + floor(lvl/2)` assist, proportional `defensive`) and Mira (`3` combat heals), lowered defeat respawn to `50%` HP, tuned all 17 foes (`steinmarder`/`alter_dachs` inflict ~58–69% `naive_masher` attrition; Zone-1 `★` Guard-Breakers punish spam), and added repeatable veteran rematches (`alter_keiler`, `alpha_nebelwolf`, dungeon/mine bounties).
- **3-Tier Aggro & Economy A+D (`T3`, `T4`):** Added `passive` / `territorial` / `aggressive` aggro with safe `fliehen` retreat to `lastRoomId`, `1.5x` Turn-1 reading grace, exit signposting, and `+3` level intimidation; flattened weapon bases (`8/9/10/10`) as tactic sidegrades unlocked via uncapped `üben`, gated raw ATK behind 3 Konrad forge tiers (`eisenerz`, `glimmererz`, `runensplitter`), priced tavern `ruhen` at `35g + 5g*(level-1)`, limited `kapelle` to once-per-phase prayer (`+15 HP, +1 Ausdauer`), and added `schleifoel` & `kraeutertee`.
- **4-Persona Sweep, German TypeRacer & Pro Review (`T5`, `T6`):** Upgraded `scripts/balance_sweep.mjs` (`100` trials × 19 enemies across `naive_masher`, `cheese_bot`, `tactical_player`, `progression_audit`: **0 hard failures**), enriched `combat_end` telemetry + Calibration Delta, added `tippen`/`abschreiben` TypeRacer (`dorfbuecherei`, `mineneingang`, `turmvorhof` with seamless `ae/oe/ue/ss` support, WPM × Accuracy gold + PB), verified Chromium CDP UI Smoke **10/10 in 12.2s**, and resolved all 4 must-fix findings from an independent `pro` diff review (updated Guard-Breaker clues, `analyze_telemetry.py` `None` guards, TypeRacer empty submit guard, double-`schleifoel` guard).

## Blind Sector-Checkpoint LLM Playtests (Post `T1`–`T6`)
- **Sector Checkpoint CLI (`scripts/checkpoints.json`, `scripts/cli_play.mjs`):** Added 6 jump-in checkpoints (`dorf_start`, `suedwald_hunt`, `gewoelbe_crypt`, `mine_delve`, `turm_ascent`, `rematch_veterans`) plus CLI minigame/TypeRacer prompt rendering (`138/138` headless checks pass).
- **Playtester A (`dorf_start`, isolated `flash` subagent, `--immersion`):** Visited **32 rooms** (`Dorf` + `Gewölbe` + `Südwald`), completed *Die verschollene Dorfglocke*, 3 village quests, `bounty_nebelwolf`, `tippen` (`100%` acc w/ `oe/ue/ss`, `+73g`), and `üben` (`+56g`); went **7W / 0D / 1F** (fled night `Nebelwolf` at `22/84 HP`), `21/21` gloss hits (`0` misses), `0` unknown commands.
- **Playtester B (`mine_delve`, isolated `flash` subagent, `--immersion`):** Visited **14 rooms** across *Die alte Mine* + Dorf turn-in, completed `Kristalle aus der Tiefe` & `Glänzendes Glimmererz` (`+3` bonusAtk -> `+5`), `tippen` (`+121g`), and `üben` (`+144g`); went **5W / 0D / 1F** (fled `Grubenfledermaus` with `Schwert & Schild` to swap to `Zwillingsdolche`, beat `Minentroll` in `12t / 72% hpLost` and `Kristallgeist` in `9t / 50% hpLost`), `5/5` gloss hits (`0` misses).
- **Actionable Findings Logged:** (1) Ambush rooms print `"Tippe angreifen"` right before auto-starting combat; (2) Greta doesn't state exact `ruhen` price upfront, and `ruhen` is allowed when `hp === maxHp` (only stamina down); (3) `üben`/`tippen` gold (`56–144g`) + CLI `220 WPM` clamping allow rapid weapon buys; (4) `Ausdauer` stays `0/6` post-combat & leftover poison ticks on Turn 1 of the next combat; (5) Static `Dorfausgang`/`Lorenkreuzung` descriptions remain unchanged after opening shortcuts; (6) Active companion (`Mira`) still listed in `Taverne` NPCs; (7) Minor UX: `backt` vs `bäckt` in `dorf` grammar deck, `schau` alias for `schauen`, and `Sack Mehl` loose end with Otto.

See [ISSUES.md](./ISSUES.md), [docs/balance_and_aggro_spec.md](./docs/balance_and_aggro_spec.md), and [docs/dorf_design.md](./docs/dorf_design.md) for backlog and design details.
