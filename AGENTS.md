# AGENTS.md — Wortwelt MUD v2 Architecture & Design Spec

## Project Overview
**Wortwelt MUD v2** is a modular, browser-based German-learning text dungeon crawler (MUD) targeting **CEFR A2 → B1+ (expandable to B2)**.
It prioritizes **genuine game mechanics first**—tactical telegraphed combat, weapon-style abilities, companion synergy, exploration, and replayable world loops—while weaving German reading comprehension, active command recall, and optional gold-earning grammar drills naturally into play.

---

## Core Design Principles (Do Not Violate)
1. **Purpose or Atmosphere (No Generic Filler):** Most rooms should have a clear gameplay hook (an NPC, puzzle, shortcut, clue, or encounter), while occasional transitional/scenic rooms are welcome when they give the world scale and offer rich German reading (examinable landmarks, signs, ambient details, or companion banter). Avoid generic copy-paste corridors.
2. **Zone-Based Difficulty Scaling:** Grammar complexity, ambient narration, combat windup pacing, and mini-game rewards scale by **zone**, giving the player agency over cognitive load.
   - Zone 1 (`dorf` / `dorf_gewoelbe`): **A2 → A2+** — Present tense, modals, genders, plurals, *Akkusativ*, static *Wo?* Dativ, separable verbs, and short *Perfekt* notes.
   - Zone 2 (`mine`): **A2+ / Early B1** — Separable verbs, *Perfekt*, *Wechselpräpositionen*.
   - Zone 3 (`turm`): **B1 / B1+** — Subordinate clauses (`weil`, `obwohl`, `dass`), adjective endings, inseparable prefixes.
   - *(Planned Zone 4 `zitadelle`)*: **B1+ / B2** — *Konjunktiv II*, Passive voice, nuanced diplomatic riddles.
3. **Reading Is a Combat Mechanic:** Enemies telegraph upcoming moves in German (`telegraph` state). Understanding the sentence and typing the matching counter-verb (`blocken`, `ausweichen`, `betäuben`, `zerschmettern`, `einfrieren`, `entzünden`) yields a decisive tactical advantage.
4. **No Silent `frag` Hunting (The "Sparkle" Rule):** Never hide silent `frag [companion] nach [topic]` triggers. Companions automatically offer room flavor on entry, and **only** show a visible clue badge (`💡 weiß etwas über: [Thema]`) when a tactical clue exists for that room/boss.
5. **In-Character Onboarding + Immersion Mode:** Companions teach their German imperative trigger phrases in dialogue. Training-wheel command chips appear by default and can be toggled off via **Immersion Mode** for pure active recall.
6. **Zero-Friction Lookup + Anki Export:** Every German word in the terminal log is clickable for a side-panel gloss (lemma, article/plural, Simple German, English) and auto-logged to the **Vokabelbuch** with one-click Anki `.tsv` export. All new compound nouns and irregular participles must be covered in `data/dictionary.json`.
7. **Forgiving Parser + Grammar Modeling:** Fold umlauts (`ä/ö/ü/ß` ↔ `ae/oe/ue/ss`) symmetrically, accept shorthand, gently coach English commands into German, and echo grammatically correct German in the output log.
8. **Diegetic Prose-Mechanics Consistency:** Never contradict room prose with room state. If prose says loot is hidden/stashed, gate it behind `examine.grantItem` instead of `room.items`; if an active enemy guards a room, guard its loot and hidden discoveries; if prose highlights a distinct object, make it examinable or give a fitting response; and keep companion banter/clues and room prose state-aware (tied to active enemies, untaken items, or unresolved flags rather than naive show-once so hints stay helpful until resolved and stop repeating afterward).

---

## Global Engine, Combat Clock & Multiplayer/Bot Seams
These invariants apply across all zones and keep single-player seamless while keeping co-op multiplayer and API bots easy to add later:

- **State Separation (`world` vs. `player`):**
  - `state.world` holds shared-world simulation state (`timeOfDay`, `dayCount`, `phaseMoves`, `totalMoves`, `defeatedRespawns`, `roomFlags`, `bounties`).
  - Player fields (`hp`, `inventory`, `ownedWeapons`, `quests`, `takenItems`, `defeatedEnemies`, `vocabBook`) stay per-actor so independent parties never softlock each other.
  - **Item Bind Classes (`item.bind`):** Every item in `data/items.json` defines `"bind": "soulbound" | "tradeable" | "unlock"`. Quest items/keys (`soulbound`) and weapon/relic unlocks (`unlock`) cannot be `gib`-traded and are looted per player; consumables/food/gold (`tradeable`) can be shared freely.
  - **Command Dispatch & Headless Engine Seam:** Keep core game logic (`state.js`, `parser.js`, `combat.js`, `bounty.js`, `minigame.js`, `telemetry.js`) runnable natively in pure Node without DOM/JSDOM by guarding DOM lookups (`typeof document !== "undefined"`), routing persistence through `getStorage()` (falling back to in-memory `Map` off-browser), allowing `setLogSink()`, and supporting `setCombatClockMode("manual")` + `tickCombatTimer(ms)` for deterministic 0ms timer tests.
- **3-Tier Verification & Blind Playtest Workflow:**
  1. **Fast Headless Suite (`<1s`):** Run `node scripts/validate_world.mjs && node scripts/headless_test.mjs && node scripts/balance_sweep.mjs` on every logic/content change.
  2. **Blind Learner Playtest (`scripts/cli_play.mjs`):** Periodically spawn an isolated LLM playtester in Immersion Mode forbidden from reading `src/`/`data/`, playing strictly via CLI + `--telemetry` (using `--list-checkpoints` / `--checkpoint <id>` in `scripts/checkpoints.json` to jump directly into specific sectors or quests), to catch hidden parser friction and clue gaps.
  3. **Browser UI Smoke (`scripts/ui_smoke_cdp.mjs`, `~15–25s`):** Run headless Chromium CDP against `scripts/dev_server.py` (cache disabled, injectable debug clock) to verify DOM/HUD, click-to-gloss, Save/Continue reload, and `/api/telemetry` ingestion without multi-minute browser waits.
- **Combat Clock & Speed Knob:**
  - `src/combat.js` separates `applyPlayerCommand()`, `resolveEnemyTurn()`, and `advanceTelegraph()`.
  - **Solo / Private Party:** A global **Combat Speed Knob** (`Entspannt` = turn-based; `Normal` = 30s base; `Fordernd` = 10s base) scales per-enemy/zone windup speed (`enemy.windupMult` × zone multiplier). **Pause-on-Gloss** pauses the solo countdown whenever the player clicks a word in the dictionary.
  - **Shared Multiplayer Rooms (future):** Windup speed is fixed by Zone & Enemy (generous in A2 *Das Dorf*, tighter in B1 *Der Steinturm*) so 1–5s LLM bots and humans share one fair clock.
- **Navigation, Time & Respawns:**
  - **Vertical Exits:** Support `u` (*unten/hinab*) and `h` (*hoch/hinauf*) alongside `n`/`s`/`o`/`w`.
  - **Day / Night Cycle (`Tag` ↔ `Nacht`):** Advances every 24 moves (with a 3-move dusk/dawn warning) or via `warten` / `ruhen` in safe spots. Rooms support `nightDesc`, `nightExamine`, `nightNpcs`, `nightEnemy`, and `nightDark`.
  - **Timed Respawns (`respawn: true`):** Hunting/dungeon rooms never respawn on instant re-entry; they track `{ defeatedAtMove, defeatedPhase }` and respawn after 16 moves or a Day/Night transition (while active Hunt bounties guarantee target spawns). Story guards and bosses stay permanently cleared.
  - **Revisited Brevity (`shortDesc`):** Revisited rooms in the same time phase print a 1-sentence `shortDesc`; `schauen` always prints the full description.
- **Near-Realtime Telemetry:** `src/telemetry.js` logs structured events (`command`, `room_enter`, `gloss_lookup`, `combat_start/action/end`, `minigame_answer`, `quest_update`, `bounty_update`, `time_shift`) to `localStorage` and batches them to `POST /api/telemetry` when served by `scripts/dev_server.py`.

---

## Directory Structure
```text
wortwelt-mud-v2/
├── AGENTS.md              # Universal architecture, engine invariants & process spec
├── ISSUES.md              # Prioritized bug tracker and feature backlog
├── PLAYTEST_LOG.md        # Subagent playtest findings & iteration verification
├── README.md              # Quickstart instructions (local HTTP server)
├── docs/
│   └── dorf_design.md     # Das Dorf 34-room expansion & content blueprint
├── scripts/
│   ├── dev_server.py        # Local static + /api/telemetry ingestion server
│   ├── analyze_telemetry.py # CLI summary of NDJSON playtest telemetry
│   ├── headless_loader.mjs  # Shared pure-Node ES module & data loader
│   ├── validate_world.mjs   # Graph, reference, schema & dictionary coverage checks
│   ├── headless_test.mjs    # Sub-second headless regression suite
│   ├── balance_sweep.mjs    # Monte Carlo 4-weapon x 3-companion combat sweep
│   ├── cli_play.mjs         # Interactive CLI runner for blind learners / API bots
│   └── ui_smoke_cdp.mjs     # Fast Chromium CDP UI, storage & telemetry smoke test
├── index.html             # App shell & semantic layout
├── styles.css             # Retro-modern terminal theme
├── src/
│   ├── main.js            # Bootstrapping, JSON loader, modals, event wiring
│   ├── state.js           # World/player state, multi-slot save/load, Anki TSV export
│   ├── parser.js          # Forgiving German command parser, Day/Night & puzzle router
│   ├── combat.js          # Decoupled combat, speed knob, pause-on-gloss, telegraphs
│   ├── bounty.js          # Rotating Anschlagbrett contract generator & tracker
│   ├── minigame.js        # Zone-based grammar drill engine, streaks, adaptive re-queuing
│   ├── telemetry.js       # Near-realtime playtest & learner event collector
│   └── ui.js              # Terminal renderer, click-to-gloss, 5x5 mini-map, HUD
└── data/
    ├── zones.json         # Zone metadata (CEFR level, theme color, gold scaling)
    ├── rooms.json         # Room graph, coordinates, exits (n/s/o/w/u/h), Day/Night data
    ├── items.json         # Weapons, consumables, quest items, relics + bind classes
    ├── enemies.json       # Enemy stats, windupMult, loot, German telegraphs
    ├── npcs.json          # Villagers, dialogue, topics, multi-room quests
    ├── companions.json    # Recruitable companions (orders, stances, signposted clues)
    ├── grammar_decks.json # Handcrafted CEFR grammar questions per zone
    └── dictionary.json    # Click-to-gloss lexicon (lemma, gender/plural, simpleDe, en)
```

---

## Data-First Extension Guide for Agents
When adding content, **prefer editing JSON files in `data/`** rather than hardcoding strings in `src/`:
- **Adding a new Zone:** Add zone metadata in `data/zones.json`, connected `(x, y)` rooms in `data/rooms.json` (with `shortDesc`), enemies in `data/enemies.json`, grammar deck in `data/grammar_decks.json`, and 100% content/compound coverage in `data/dictionary.json`.
- **Adding a new Item:** Define `type`, `gender` (`m`/`f`/`n`), and `bind` (`"soulbound" | "tradeable" | "unlock"`) in `data/items.json`.
- **Adding a new Weapon Style:** Define `abilities` (`cmd`, `label`, `stamina`, `effect`, `desc`) in `data/items.json` and implement any new `effect` in `src/combat.js`.

---

## Collaborative Zone Design Process
When designing a major zone expansion or new systemic feature:
1. **Initial Design Doc (`docs/<zone>_design.md`):** Sketch room districts, exact non-overlapping `(x, y)` ASCII maps, zone-specific mechanics, and mystery loops before touching `src/` or `data/`.
2. **Multi-Angle Subagent Brainstorm & Synthesis:** Launch 2–3 parallel `research` subagents—**MUD World & Mystery Designer**, **German Pedagogy Designer**, and (when adding core mechanics) **Multiplayer & Bot Architect**—and synthesize their best ideas cleanly (universal rules into `AGENTS.md`, zone content into `docs/<zone>_design.md`).
3. **User Review & Sign-Off:** Discuss design and process trade-offs before writing engine or content code.
4. **Engine-First Build, Telemetry & Subagent Playtest:** Implement core engine seams + telemetry first, populate content + 100% dictionary coverage, validate with automated checks, run an independent browser playtest subagent, and iterate using both playtester feedback and `scripts/analyze_telemetry.py`.
5. **Mystery Clue-Chain & Anti-Spoiler Gate (Two-Sided Verification):**
   - *Upper Bound (No Early Spoilers):* Every multi-step mystery defines a dependency table (`Step -> Requires -> Reveals -> Forbidden Spoilers`) audited across `quest.summary` (`aufgaben`), `offerText`/`reminderText`, `examine` prose, and `companion.clues` so early hints stay diegetically plausible and never leak later answers.
   - *Lower Bound (Guaranteed Solvability):* Whenever spoilers or clues are edited, run a fresh isolated Blind LLM Playtest (`scripts/cli_play.mjs --immersion`, zero source access) and verify both that prerequisite steps are genuinely needed and the full puzzle remains 100% solvable purely from German prose.

---

## Conventions & Constraints
- **Zero Build Step:** Uses native ES Modules (`<script type="module" src="src/main.js">`). Serve via `python3 scripts/dev_server.py` (with telemetry) or `python3 -m http.server`.
- **State Persistence:** Auto-saved to `localStorage` under `wortwelt_mud_v2_save` (v2 `{ version, savedAt, label, meta, state }` envelope) with 3 manual slots (`wortwelt_mud_v2_slot_1..3`) and portable JSON export/import.
- **German Localization:** Keep prose modern and idiomatic (avoid archaic fantasy pronouns like *Ihr/Euch*). Whenever introducing advanced B1+/B2 phrasing, pair it with a Simple German gloss in `dictionary.json` or NPC dialogue.
