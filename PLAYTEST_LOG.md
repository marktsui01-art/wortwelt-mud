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

See [ISSUES.md](./ISSUES.md) and [docs/dorf_design.md](./docs/dorf_design.md) for backlog and design details.
