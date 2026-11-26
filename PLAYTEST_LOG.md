# Playtest & Iteration Log

## Scope
End-to-end automated browser playtest in headless Chromium against the local HTTP server, covering all **12 rooms in *Das Dorf***, all **9 rooms in *Die alte Mine***, NPC quests, puzzles, combat mechanics, grammar minigames, Immersion Mode, click-to-gloss, Anki TSV export, and the Save/Continue system.

## Automated Verification Results
- **World & Data Validator (`verify_mud.mjs`):**
  - 25 rooms (`dorf`: 12, `mine`: 9, `turm`: 4), 0 exit/coordinate/reference errors.
  - Grammar decks: `dorf` 24, `mine` 24, `turm` 16.
  - Dictionary: 653 entries (**94.3%** Dorf + Mine content-word coverage with inflection fallback).
- **Playtest Re-Run After Fixes (`playtest_mud.mjs`, 92/92 passed):**
  - Verified all 12 Dorf rooms & all 9 Mine rooms, all 5 quests completed (*Äpfel für den Bäcker*, *Die verlorene Gewürzkiste*, *Wilde Kamille*, *Glänzendes Glimmererz*, *Kristalle aus der Tiefe*), all 8 non-repeatable Dorf/Mine enemies defeated, dark-room `fackel` mechanics, `hebel ziehen`, `weiche stellen`, `rostiger_schluessel` chest in `tiefschacht`, minigame input lock + keyboard `1`–`3`, `ausweichen` anti-exploit, shield telegraph timing, Immersion Mode chip hiding, `ArrowUp`/`ArrowDown` history, zero raw markdown/asterisks, and zero JS console/runtime errors.
- **Iteration & Save/Continue Verification (`verify_iteration.mjs`, 10/10 passed):**
  - Verified every playtest fix (`gegengift` immunity turn, `Brezel` combat chip, `Rekrutiere` chips, `*Kling! Kling!*` italics) plus `speichern 1` / `fortsetzen 1`, page-reload auto-save continuation banner, **Spielstand** modal UI, and JSON export/import roundtrip.

## Issues Found by Playtester & Fixed
1. **Combat `gegengift` same-turn re-poisoning (`src/combat.js`):** Drinking `gegengift` against `hoehlenspinne` cured poison, then the spider's `charge` attack could re-apply poison on the exact same turn. Fixed by granting 1-turn poison immunity (`poisonImmuneThisTurn`) when using `gegengift` in combat.
2. **Missing `Laugenbrezel` combat chip (`src/ui.js`):** `combat.js` supported `brezel`, but no chip was shown in combat. Added the `Brezel (+10 HP/+1 Ausd.)` chip alongside `Heiltrank (+30 HP)` and `Apfelkuchen (+20 HP)`.
3. **Companion recruitment visibility in `taverne` (`src/ui.js`):** Added `Rekrutiere Lukas` and `Rekrutiere Mira` chips in `taverne` when Immersion Mode is OFF.
4. **Mine / Dorf combat balance (`data/enemies.json`):** Added `betäuben` as a valid counter and reduced `kristallgeist` `charge` damage (`23` → `20`) so `Streithammer` buyers aren't punished; softened `alter_dachs` (`34` → `30` HP, `14` → `12` heavy damage) for Level 1 village exploration.
5. **Inline `*italic*` rendering (`src/ui.js`):** Added `*...*` parsing in `tokenizeToGlossHtml()` so italicized dialogue cues like `*Kling! Kling!*` render as `<em>` without raw asterisks.

See [ISSUES.md](./ISSUES.md) and [README.md](./README.md) for current backlog and usage.
