# AGENTS.md — Wortwelt MUD v2 Architecture & Design Spec

## Project Overview
**Wortwelt MUD v2** is a single-player, browser-based German-learning text dungeon crawler (MUD) targeting **CEFR A2 → B1+ (expandable to B2)**.
It prioritizes **genuine game mechanics first**—tactical telegraphed combat, weapon-style abilities, companion synergy, and exploration—while weaving German reading comprehension, active command recall, and optional gold-earning grammar drills naturally into the loop.

---

## Core Design Principles (Do Not Violate)
1. **Purpose or Atmosphere (No Generic Filler):** Most rooms should have a clear gameplay hook (an NPC, puzzle, shortcut, clue, or encounter), while occasional transitional/scenic rooms are welcome when they give the world scale and offer rich German reading (examinable landmarks, signs, ambient details, or companion banter). Avoid generic copy-paste corridors.
2. **Zone-Based Difficulty Scaling:** Grammar complexity, ambient narration, and mini-game rewards scale by **zone**, not strictly by player level, giving the player agency over cognitive load.
   - Zone 1 (`dorf`): **A2** — Short present-tense sentences, genders (`der/die/das`), plurals, basic *Akkusativ*.
   - Zone 2 (`mine`): **A2+ / Early B1** — Separable verbs, *Perfekt*, *Wechselpräpositionen*.
   - Zone 3 (`turm`): **B1 / B1+** — Subordinate clauses (`weil`, `obwohl`, `dass`), adjective endings, inseparable prefixes.
   - *(Planned Zone 4 `zitadelle`)*: **B1+ / B2** — *Konjunktiv II*, Passive voice, nuanced diplomatic riddles.
3. **Reading Is a Combat Mechanic:** Enemies telegraph upcoming moves in German (`telegraph` state). Understanding the sentence and typing the matching counter-verb (`blocken`, `ausweichen`, `betäuben`, `zerschmettern`, `einfrieren`) yields a decisive tactical advantage.
4. **No Silent `frag` Hunting (The "Sparkle" Rule):** Never hide silent `frag [companion] nach [topic]` triggers. Companions automatically offer room flavor on entry, and **only** show a visible clue badge (`💡 weiß etwas über: [Thema]`) when a tactical clue exists for that room/boss.
5. **In-Character Onboarding + Immersion Mode:** Companions teach their German imperative trigger phrases in dialogue. Training-wheel command chips appear by default and can be toggled off via **Immersion Mode** for pure active recall.
6. **Zero-Friction Lookup + Anki Export:** Every German word in the terminal log is clickable for a side-panel gloss (lemma, article/plural, Simple German, English) and auto-logged to the **Vokabelbuch** with one-click Anki `.tsv` export.
7. **Forgiving Parser + Grammar Modeling:** Normalize umlauts (`ae/oe/ue/ss` → `ä/ö/ü/ß`), accept shorthand, gently coach English commands into German, and echo grammatically correct German in the output log.

---

## Directory Structure
```text
wortwelt-mud-v2/
├── AGENTS.md              # This design & architecture specification
├── ISSUES.md              # Prioritized bug tracker and feature backlog
├── PLAYTEST_LOG.md        # Subagent playtest findings & iteration verification
├── README.md              # Quickstart instructions (local HTTP server)
├── docs/
│   └── dorf_design.md     # 34-room Das Dorf expansion & replayability spec
├── index.html             # App shell & semantic layout
├── styles.css             # Retro-modern terminal theme
├── src/
│   ├── main.js            # Bootstrapping, JSON loader, event wiring
│   ├── state.js           # Central game state, save/load (localStorage), Anki TSV export
│   ├── parser.js          # Forgiving German command parser & router
│   ├── combat.js          # Turn-based combat, weapon-style abilities, enemy telegraphs, companion AI
│   ├── minigame.js        # Zone-based grammar drill engine, streaks, adaptive re-queuing
│   └── ui.js              # Terminal renderer, click-to-gloss tokenizer, SVG/grid mini-map, HUD
└── data/
    ├── zones.json         # Zone metadata (CEFR level, theme color, gold scaling)
    ├── rooms.json         # Room graph, coordinates, exits, NPCs, items, levers, enemies
    ├── items.json         # Weapons (styles + abilities), consumables, utility gear
    ├── enemies.json       # Enemy stats, loot, and German telegraphed attack patterns
    ├── companions.json    # Recruitable companions (CEFR style, orders, stances, signposted clues)
    ├── grammar_decks.json # 48 handcrafted questions across 3 zones (16 per zone)
    └── dictionary.json    # Click-to-gloss lexicon (lemma, gender/plural, simpleDe, en)
```

---

## Data-First Extension Guide for Agents
When adding content, **prefer editing JSON files in `data/`** rather than hardcoding strings in `src/`:
- **Adding a new Zone (e.g., Zone 4 *Die hohe Zitadelle*, B1+/B2):**
  1. Add zone entry to `data/zones.json`.
  2. Add interconnected rooms with `(x, y)` grid coordinates to `data/rooms.json` and link an exit from `turmspitze` or `turmvorhof`.
  3. Add new enemies with `telegraphs` to `data/enemies.json`.
  4. Add a new deck key to `data/grammar_decks.json` and assign a trainer NPC in `data/rooms.json`.
  5. Add key vocabulary words to `data/dictionary.json` (both inflected forms or lemmas; `ui.js` strips basic punctuation and checks lowercase).
- **Adding a new Weapon Style:**
  1. Define the weapon in `data/items.json` with an `abilities` array (`cmd`, `label`, `stamina`, `effect`, `desc`).
  2. If introducing a new `effect` type, implement its handler in `src/combat.js` (`executePlayerAbility`).
- **Adding a new Companion:**
  1. Add companion object to `data/companions.json` with `order`, `stances`, `roomBanter`, `clues` (keyed by room ID), and `lowHpPrompt`.

---

## Collaborative Zone Design Process
When designing a major zone expansion or new systemic feature:
1. **Initial Design Doc (`docs/<zone>_design.md`):** Sketch room districts, exact non-overlapping `(x, y)` ASCII maps, core mechanics, and puzzle loops before touching `src/` or `data/`.
2. **Dual-Angle Subagent Brainstorm & Synthesis:** Launch 2 parallel `research` subagents—one **MUD World & Mystery Designer** (spatial flow, pacing, anti-backtracking, non-cosmetic mechanics) and one **German Pedagogy Designer** (CEFR domain progression, language-native puzzles, text budget, dictionary coverage)—and fold their best ideas into the design doc with a short synthesis log.
3. **User Review & Sign-Off:** Present the design and process trade-offs for discussion before writing engine or content code.
4. **Engine-First Build & Subagent Playtest:** Implement core engine systems first, populate content + 100% dictionary coverage, validate with automated scripts, and run an independent browser playtest subagent to iterate on bugs and balance.

---

## Conventions & Constraints
- **Zero Build Step:** Uses native ES Modules (`<script type="module" src="src/main.js">`). Serve over any static HTTP server (`python3 -m http.server`) because browsers block `fetch()` for local JSON over `file://`.
- **State Persistence:** Auto-saved to `localStorage` under `wortwelt_mud_v2_save` (v2 `{ version, savedAt, label, meta, state }` envelope) with 3 manual slots (`wortwelt_mud_v2_slot_1..3`) and portable JSON export/import.
- **German Localization:** Keep prose modern and idiomatic (avoid archaic fantasy pronouns like *Ihr/Euch*). Whenever introducing advanced B1+/B2 phrasing, pair it with a Simple German gloss in `dictionary.json` or NPC dialogue.
