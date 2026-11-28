# ISSUES.md — Wortwelt MUD v2 Backlog

> **Workflow:** Check off `- [x]` when resolved, reference `Fixes #N` in commit messages, and keep commits focused on one issue or a small cohesive group.

---

## P0 — Bugs & Broken Mechanics

- [x] **#1 Shield telegraph timing is backwards** (`src/combat.js`)
- [x] **#2 Wire up enemy poison and usable `Gegengift`** (`src/combat.js`, `src/parser.js`, `data/items.json`, `data/enemies.json`)
- [x] **#3 Enforce telegraph `counters` lists** (`src/combat.js`, `data/enemies.json`)
- [x] **#4 Fix `ausweichen` infinite stamina / invincibility exploit** (`src/combat.js`, `data/items.json`)
- [x] **#5 Lock command parser during grammar minigames** (`src/parser.js`, `src/minigame.js`)
- [x] **#6 Fix hardcoded taunt name & single-step XP level-up** (`src/combat.js`, `src/state.js`)
- [x] **#7 Escape HTML & render inline markdown in terminal log** (`src/ui.js`)

---

## P1 — UX, Parser & German Polish

- [x] **#8 Fix Immersion Mode outside combat** (`src/ui.js`)
- [x] **#9 Stop companion heal prompt from hijacking `n` (North)** (`src/parser.js`)
- [x] **#10 Umlaut normalization & German prose fixes** (`src/parser.js`, `src/state.js`, `data/rooms.json`)
- [x] **#11 Terminal & HUD quality-of-life** (`src/main.js`, `src/parser.js`, `src/ui.js`, `styles.css`)
- [x] **#12 Enemy room-blocking / progression check** (`src/parser.js`, `data/rooms.json`)

---

## P2 — Learning & Content Expansion

- [x] **#13 Expand click-to-gloss dictionary & deduplicate Anki export** (`data/dictionary.json`, `src/ui.js`, `src/state.js`)
  Expanded to **1,212 entries** (98.8% Dorf + Gewölbe + Mine content coverage) covering compound nouns, irregular participles, and core A2 function words.
- [x] **#14 Wire up `fackel` & `rostiger_schluessel` puzzles** (`data/rooms.json`, `src/parser.js`, `src/combat.js`)
- [x] **#15 Add NPC dialogue (`sprich mit [npc]`)** (`data/npcs.json`, `data/rooms.json`, `src/parser.js`)
- [x] **#17 Save / Continue system (`Spielstand`)** (`src/state.js`, `src/main.js`, `src/parser.js`, `index.html`, `styles.css`)
- [x] **#18 Expand *Das Dorf* to 34 rooms + Day/Night, Timed Respawns, Mystery Quest & Bounty Board** (`docs/dorf_design.md`, `src/`, `data/`)
  Implemented 28 surface rooms across Dorfkern, Mühle/Felder/Friedhof, and Südwald + 6 underground rooms in *Altes Gewölbe*, 24-move `Tag`/`Nacht` cycle + `warten`, timed hunting-zone respawns, *Die verschollene Dorfglocke* mystery chain, rotating `Anschlagbrett` bounties, `5×5` mini-map viewport, and `shortDesc` brevity.
- [x] **#19 Real-time Combat Speed Knob + Pause-on-Gloss & Multiplayer Seams** (`src/combat.js`, `src/state.js`, `data/items.json`)
  Added `Entspannt` / `Normal (10s)` / `Fordernd (5s)` combat speed selector, auto-pause when looking up words in the dictionary, `world`/`player` state split, and `item.bind` (`soulbound`/`tradeable`/`unlock`).
- [x] **#20 Near-realtime Telemetry Pipeline** (`src/telemetry.js`, `scripts/dev_server.py`, `scripts/analyze_telemetry.py`)
  Added client event buffer + `/api/telemetry` ingestion server and CLI summary analyzer.
- [x] **#23 Headless Test Harness, Balance Sweep & Blind Learner Playtest Polish** (`src/`, `scripts/`, `data/`)
  Decoupled core engine from DOM/storage for `<1s` Node regression (`77/77`) + Monte Carlo balance sweeps (`2,160` trials, `0` outliers), added `scripts/cli_play.mjs` and fast `scripts/ui_smoke_cdp.mjs`, and fixed Immersion Mode combat `hilfe`/ability discovery, `konter`/`parieren`/`schlagen`/`pflücke`/`gehe nach ...` aliases, `aufgaben` bounty details, `kellerkaefer` telegraph variety (`11.9t -> 5.8t`), and room/dictionary polish (`1,222` entries, `99.0%` coverage).

---

## Human Playtest UX Backlog

- [x] **#24 Clarify pre-collected quest auto-turn-ins** (`src/parser.js`, `data/npcs.json`)
  When talking to an NPC while already carrying their quest item before accepting the quest (e.g., Anneliese + `Wilde Kamille`), explicitly log the item hand-off and brief intro context instead of silently consuming the item and jumping straight to `completeText`.
- [x] **#25 Make the fireplace mine map examinable in Die Taverne** (`data/rooms.json`)
  Added `karte` examine entry over the tavern fireplace with a charcoal ASCII Mine sketch (`???` for hidden *Kristallhöhle* & *Erzader*).
- [x] **#26 Companion introductions, swap feedback, recruitment favors & dismiss command** (`src/parser.js`, `src/ui.js`, `data/companions.json`, `src/state.js`)
  Added companion `introText` for `sprich mit lukas/mira`, kept Lukas free while gating Mira on `Flasche Quellwasser` (`miraUnlocked` + repeatable `quellwasser` at `bachquelle`), added swap feedback when recruiting another companion, and added `entlasse` + UI dismiss button.
- [x] **#27 Consider companion tradeoffs / solo incentives** (`src/combat.js`)
  Added a positive **+20% Solo-Mut-Bonus** on combat Gold & XP whenever traveling without a companion.
- [x] **#28 Expand dictionary validator & coverage to all text surfaces** (`scripts/validate_world.mjs`, `data/dictionary.json`)
  Extended `validate_world.mjs` to scan all 47 rooms (including `turm`), `enemies`, `npcs.topics` & all quest fields, `companions`, `items`, `bounty.js`, and player-facing `src/*.js` logs; added 406 dictionary entries (`1,635` total) reaching **99.7%** core / **98.9%** all-surface coverage and resolving all 18 real-session gloss misses (`verlierst`, `fortsetzen`, `speicherstände`, `eingenistet`, `nachlässt`, `lücke`, `bricht`, `waffenfähigkeiten`, etc.).
- [x] **#29 Diegetic consistency audit: hidden loot, enemy-guarded items, interactive prose & state-aware banter** (`data/rooms.json`, `data/companions.json`, `src/parser.js`, `src/ui.js`)
  Audited all 47 rooms & 33 companion banter/clue entries: moved `gewuerzkiste` into `alte_scheune.examine.heu.grantItem`, gated `nimm` and `grantItem` searches + `Nimm` chips behind clearing active room enemies, added missing examine targets (`zettel`, `pult`, `runen`, `regale`, `inschrift`, `holzkisten`, `schleuse`, `hebel`, `laternen`, `wetzstein`), and made hazard/puzzle `roomBanter` & `clues` state-aware via `isRoomConditionMet()`.
- [x] **#30 Log explicit `shop_buy` and `weapon_equip` telemetry events** (`src/parser.js`, `scripts/analyze_telemetry.py`, `src/combat.js`)
  Emitted `shop_buy` and `weapon_equip` telemetry events, enhanced `analyze_telemetry.py` with economy/loadout & per-enemy/telegraph metrics, added `--telemetry-file` isolation to `dev_server.py`, and fixed real-telemetry parser friction (`lukas: lenk ihn ab`, `aufgabe`, `look around`, `hilfe <topic>`, bare `rekrutiere`, bare NPC names, and Levenshtein typo hints).
- [x] **#31 Mystery clue-chain & anti-spoiler audit (`Dorfglocke` + general verification gate)** (`data/npcs.json`, `data/rooms.json`, `data/companions.json`, `docs/dorf_design.md`, `src/parser.js`)
  Removed premature spoilers from Anton's `summary`/`reminderText`, `kapelle.tagebuch`, `schleuse öffnen`, and `mira` clues; connected the `schmugglerkammer` *Kritzelei* to chronological order; added stage-aware `aufgaben` progress (`clueChronikRead`), documented the Clue Dependency Table in `docs/dorf_design.md`, and verified zero spoilers + 100% blind solvability with an isolated Blind LLM Playtester.

---

## Balance, Aggro, Economy A+D & TypeRacer (`T1`–`T6`)

- [x] **#32 Combat anti-cheese & companion guardrails (`T1`)** (`src/combat.js`, `src/ui.js`)
  Added consecutive `blocken` fatigue, normal-attack chip damage, `1`-turn `counterWindow`, post-stun `ccImmune`, Lukas `2`-taunt & Mira `3`-heal caps, action-linked `aggressive` assist, proportional `defensive` stance, and `50%` defeat respawn.
- [x] **#33 Enemy rebalance, tactical-punish `★` roster & farmable rematches (`T2`)** (`data/enemies.json`, `src/bounty.js`, `src/parser.js`, `src/state.js`)
  Added `targetLevel` and Guard-Breaker telegraphs across enemies, raised Zone-1 attrition, and added farmable `alter_keiler`, `alpha_nebelwolf`, and repeatable mid/late bounty contracts.
- [x] **#34 3-tier aggro & learner fairness safeguards (`T3`)** (`data/enemies.json`, `src/parser.js`, `src/combat.js`, `src/state.js`, `src/ui.js`)
  Added `passive` / `territorial` / `aggressive` aggro with safe `fliehen` retreat to `lastRoomId`, `1.5×` Turn-1 reading grace, adjacent exit signposting, and `+3` level intimidation.
- [x] **#35 Economy A+D, sidegrade weapons, 3-tier forging & paid inn (`T4`)** (`data/items.json`, `data/rooms.json`, `data/npcs.json`, `src/state.js`, `src/parser.js`, `src/combat.js`)
  Flattened weapon base ATK (`8/9/10/10`), added 3 Konrad forging tiers (`eisenerz`, `glimmererz`, `runensplitter`), priced tavern `ruhen` at `35g + 5g*(level-1)`, scoped `kapelle` to once-per-phase prayer, and added `schleifoel` / `kraeutertee`.
- [x] **#36 4-persona balance harness, enriched telemetry & calibration (`T5`)** (`scripts/balance_sweep.mjs`, `src/combat.js`, `scripts/analyze_telemetry.py`)
  Implemented `naive_masher`, `cheese_bot`, `tactical_player`, and `progression_audit` (0 hard failures), enriched `combat_end` telemetry, and added Calibration Delta checks.
- [x] **#37 German TypeRacer mini-game (`tippen` / `abschreiben`, `T6`)** (`src/typing_game.js`, `data/typing_decks.json`, `src/main.js`, `src/parser.js`, `src/ui.js`, `styles.css`)
  Added CEFR phrase typing stations (`dorf`, `mine`, `turm`) with seamless `ae/oe/ue/ss` equivalence, WPM × Accuracy gold scaling, personal-best bonuses, telemetry, and live DOM highlights.

---

## Future / Deferred Backlog

- [ ] **#16 Build Zone 4: *Die hohe Zitadelle* (B1+/B2)** (`data/*.json`, `AGENTS.md`)
  *(Deferred by request to focus on Das Dorf & Die alte Mine.)*
- [ ] **#21 Crafting (`brauen` / `schmieden`), Village Reputation & Weapon Mastery**
  *(Deferred from design brainstorm for a future iteration.)*
- [ ] **#22 Co-op Multiplayer Server & LLM API Bot Runner** (`AGENTS.md`)
  *(Built-in architectural seams ready: `world`/`player` state, `item.bind`, decoupled `resolveEnemyTurn()`.)*
