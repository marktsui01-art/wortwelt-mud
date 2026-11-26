# ISSUES.md — Wortwelt MUD v2 Backlog

> **Workflow:** Check off `- [x]` when resolved, reference `Fixes #N` in commit messages, and keep commits focused on one issue or a small cohesive group.

---

## P0 — Bugs & Broken Mechanics

- [x] **#1 Shield telegraph timing is backwards** (`src/combat.js`)
  `c.shielded = true` is now set immediately in `rollTelegraph()` so proactive `zerschmettern`/`entzünden` breaks/melts the shield on the same turn.
- [x] **#2 Wire up enemy poison and usable `Gegengift`** (`src/combat.js`, `src/parser.js`, `data/items.json`, `data/enemies.json`)
  `hoehlenspinne` applies 3-turn poison on hit, `gegengift` cures poison + grants 1-turn immunity + 10 HP, and `gegenden_gift` was renamed to `gegengift` with save migration.
- [x] **#3 Enforce telegraph `counters` lists** (`src/combat.js`, `data/enemies.json`)
  Combat checks `c.telegraph.counters` for `blocken`, `ausweichen`, `betäuben`, and `einfrieren`.
- [x] **#4 Fix `ausweichen` infinite stamina / invincibility exploit** (`src/combat.js`, `data/items.json`)
  Back-to-back `ausweichen` is blocked (`lastDodged`), and only timed counters refund +1 stamina (net 0).
- [x] **#5 Lock command parser during grammar minigames** (`src/parser.js`, `src/minigame.js`)
  `parseCommand()` routes to `handleMinigameCommand()` while `state.minigame` is active, supporting `1`–`3` keyboard selection and `abbrechen`.
- [x] **#6 Fix hardcoded taunt name & single-step XP level-up** (`src/combat.js`, `src/state.js`)
  Taunt uses `data.companions[state.companionId].name`; `addXp()` loops with `while` for multi-level overflow.
- [x] **#7 Escape HTML & render inline markdown in terminal log** (`src/ui.js`)
  `tokenizeToGlossHtml()` escapes plain text HTML and renders `` `code` ``, `**bold**`, and `*italic*` cleanly.

---

## P1 — UX, Parser & German Polish

- [x] **#8 Fix Immersion Mode outside combat** (`src/ui.js`)
  `state.immersionMode` hides both combat and exploration chips (plus clickable companion clue triggers and inline weapon buttons).
- [x] **#9 Stop companion heal prompt from hijacking `n` (North)** (`src/parser.js`)
  Declining `state.pendingPrompt` requires `nein`, leaving `n` free for moving North.
- [x] **#10 Umlaut normalization & German prose fixes** (`src/parser.js`, `src/state.js`, `data/rooms.json`)
  Symmetric `foldUmlauts()` avoids mangling `feuer`, `kaufen`/`rüste`/`nimm` fold umlauts, purchase messages respect item gender, and `wendeltreppe` inscription uses Dativ for `ausweichen`.
- [x] **#11 Terminal & HUD quality-of-life** (`src/main.js`, `src/parser.js`, `src/ui.js`, `styles.css`)
  Added `ArrowUp`/`ArrowDown` command history, `inventar`/`waffen`/`status`/`aufgaben` commands, zone-scoped dynamic mini-map with unique `mapCode`s and adjacent click navigation, and HUD weapon/poison/quest displays.
- [x] **#12 Enemy room-blocking / progression check** (`src/parser.js`, `data/rooms.json`)
  Undefeated enemies block configured forward exits (`blocksExits`) while still allowing retreat.

---

## P2 — Learning & Content Expansion

- [x] **#13 Expand click-to-gloss dictionary & deduplicate Anki export** (`data/dictionary.json`, `src/ui.js`, `src/state.js`)
  Expanded `dictionary.json` to 653 entries (94.3% Dorf + Mine content word coverage), added suffix + umlaut stem fallback, and deduplicated `vocabBook` & Anki `.tsv` by `lemma`.
- [x] **#14 Wire up `fackel` & `rostiger_schluessel` puzzles** (`data/rooms.json`, `src/parser.js`, `src/combat.js`)
  Dark mine rooms penalize combat and block `untersuchen`/`nimm` without `fackel`; `rostiger_schluessel` unlocks the `tiefschacht` chest; `weiche stellen` clears `lorenkreuzung`.
- [x] **#15 Add NPC dialogue (`sprich mit [npc]`)** (`data/npcs.json`, `data/rooms.json`, `src/parser.js`)
  Added `sprich mit [name]`, `frag [name] nach [thema]`, and 5 multi-room quests across Dorf & Mine.
- [x] **#17 Save / Continue system (`Spielstand`)** (`src/state.js`, `src/main.js`, `src/parser.js`, `index.html`, `styles.css`)
  Added boot auto-save continuation banner, 3 local save slots (modal + `speichern 1-3` / `fortsetzen 1-3` / `spielstand`), and portable JSON export/import.
- [ ] **#16 Build Zone 4: *Die hohe Zitadelle* (B1+/B2)** (`data/*.json`, `AGENTS.md`)
  Add B1+/B2 rooms, enemies, grammar deck (*Konjunktiv II*, passive voice), and vocabulary. *(Deferred by request to focus on Dorf & Mine.)*
