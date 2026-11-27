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
- [ ] **#25 Make the fireplace mine map examinable in Die Taverne** (`data/rooms.json`)
  `kamin` mentions `"eine alte Karte der Mine"`, so add a `karte` examine entry showing an ASCII charcoal sketch of main Mine landmarks (*Eingang → Dunkler Stollen (Fackel!) → Kammer (Hebel) → Lorenkreuzung → Tiefschacht (Troll!)*) while marking secret *Kristallhöhle* & *Erzader* as `???`.
- [ ] **#26 Companion introductions, swap feedback, recruitment favors & dismiss command** (`src/parser.js`, `data/companions.json`)
  Have `sprich mit lukas` / `sprich mit mira` introduce themselves (personality, role, CEFR level, combat style); announce when recruiting a second companion replaces the current one; consider a warm favor/reagent gate (e.g., Lukas after sparring, Mira for `Quellwasser` or `25 Gold` reagents); and add `entlasse [name]` / send back to tavern.
- [ ] **#27 Consider companion tradeoffs / solo incentives** (`src/combat.js`, `AGENTS.md`)
  Prefer a positive **Solo-Mut `+20%` XP/Gold** bonus (or light gear/potion cut) so solo play vs. companion play is a meaningful choice without feeling punishing.
- [ ] **#28 Expand dictionary validator & coverage to all text surfaces** (`scripts/validate_world.mjs`, `data/dictionary.json`)
  `validate_world.mjs` currently only scans rooms, enemies, and NPC greetings/offer/complete strings — skipping `npcs.topics` (where `verlierst` appears), `npcs.quest.summary`/`reminderText`/`afterText`, `companions.json`, `items.json`, `bounty.js`, and `src/*.js` log strings. Extend the scanner across all player-facing surfaces and add missing entries (`verlieren`, etc.) + telemetry `glossMisses`.
- [ ] **#29 Diegetic consistency audit: hidden loot, enemy-guarded items, interactive prose & state-aware banter** (`data/rooms.json`, `data/companions.json`, `src/parser.js`, `src/ui.js`)
  Audit all 47 rooms for prose-vs-mechanics mismatches: (1) items described as hidden/stashed (e.g., `Gewürzkiste` in *Heuhaufen*) should be discovered via `examine.grantItem` rather than listed openly in `room.items`; (2) active enemies in a room should guard `room.items` and `grantItem` searches (matching `room.chest`) so players cannot loot past lurking enemies without fighting; (3) prominent objects named in prose (`karte` over the tavern fireplace, fountain coins, etc.) should be examinable or return a fitting response; (4) companion `roomBanter`, clue badges, and room prose should be state-aware (tied to active enemies, untaken items, or unresolved puzzle flags rather than naive show-once — remaining visible if returned to before solving, and suppressed/updated once resolved).
- [ ] **#30 Log explicit `shop_buy` and `weapon_equip` telemetry events** (`src/parser.js`, `scripts/analyze_telemetry.py`)
  Emit `shop_buy` (`itemId`, `price`, `itemType`) on purchases and `weapon_equip` (`weaponId`, `fromWeaponId`) on weapon switches, and summarize economy/loadout metrics (items bought, gold curve, telegraph counter accuracy) in `scripts/analyze_telemetry.py`.
- [ ] **#31 Mystery clue-chain & anti-spoiler audit (`Dorfglocke` + general verification gate)** (`data/npcs.json`, `data/rooms.json`, `data/companions.json`, `src/parser.js`)
  Remove premature spoilers from Anton's `summary` (`aufgaben`), `reminderText`, and `kapelle` `tagebuch` (keep `tagebuch` diegetic to Anton — only *Morgens 7 Uhr* — and let players deduce the 3-chime order from the 3 chronological reports + `schmugglerkammer` *Kritzelei*, with optional stage-aware quest summaries). Audit all quest/clue chains for spoilers and verify the edited mystery via a fresh Blind LLM Playtest (`scripts/cli_play.mjs --immersion`) to guarantee both zero spoilers and 100% blind solvability.

---

## Future / Deferred Backlog

- [ ] **#16 Build Zone 4: *Die hohe Zitadelle* (B1+/B2)** (`data/*.json`, `AGENTS.md`)
  *(Deferred by request to focus on Das Dorf & Die alte Mine.)*
- [ ] **#21 Crafting (`brauen` / `schmieden`), Village Reputation & Weapon Mastery**
  *(Deferred from design brainstorm for a future iteration.)*
- [ ] **#22 Co-op Multiplayer Server & LLM API Bot Runner** (`AGENTS.md`)
  *(Built-in architectural seams ready: `world`/`player` state, `item.bind`, decoupled `resolveEnemyTurn()`.)*
