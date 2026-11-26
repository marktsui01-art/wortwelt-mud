# ISSUES.md — Wortwelt MUD v2 Backlog

> **Workflow:** Check off `- [x]` when resolved, reference `Fixes #N` in commit messages, and keep commits focused on one issue or a small cohesive group.

---

## P0 — Bugs & Broken Mechanics

- [ ] **#1 Shield telegraph timing is backwards** (`src/combat.js`)
  `c.shielded = true` is set in `endPlayerTurn()` *after* player abilities run, so proactive `zerschmettern`/`entzünden` misses the shatter bonus and the enemy still raises its shield afterward.
- [ ] **#2 Wire up enemy poison and usable `Gegengift`** (`src/combat.js`, `src/parser.js`, `data/items.json`, `data/enemies.json`)
  Apply player poison when `hoehlenspinne` hits with `appliesPoison: true`, add a command/chip to use `Gegengift`, and fix the `gegenden_gift` item ID typo cleanly.
- [ ] **#3 Enforce telegraph `counters` lists** (`src/combat.js`, `data/enemies.json`)
  Respect `c.telegraph.counters` so uncounterable telegraphs (e.g., Steingolem's earthquake excluding `betäuben`) cannot be bypassed by excluded verbs.
- [ ] **#4 Fix `ausweichen` infinite stamina / invincibility exploit** (`src/combat.js`, `data/items.json`)
  Currently costs 1 stamina, avoids 100% damage, and grants +2 stamina (net +1/turn), allowing infinite zero-risk stalling.
- [ ] **#5 Lock command parser during grammar minigames** (`src/parser.js`, `src/minigame.js`)
  Guard `parseCommand()` while `state.minigame` is active so players cannot walk away or enter combat mid-quiz (optionally support keyboard `1`/`2`/`3` and `abbrechen`).
- [ ] **#6 Fix hardcoded taunt name & single-step XP level-up** (`src/combat.js`, `src/state.js`)
  Use the active companion's name instead of hardcoded `"Lukas"` on taunt; change `addXp()` from `if` to `while` for multi-level XP overflow.
- [ ] **#7 Escape HTML & render inline markdown in terminal log** (`src/ui.js`)
  Escape HTML before `innerHTML` in `log()` (prevents broken output/self-XSS on `<`/`>`) and render `` `code` `` / `**bold**` formatting cleanly instead of raw markers.

---

## P1 — UX, Parser & German Polish

- [ ] **#8 Fix Immersion Mode outside combat** (`src/ui.js`)
  `state.immersionMode` currently only hides combat chips; hide exploration/action chips too (or keep only movement) when Immersion is `AN`.
- [ ] **#9 Stop companion heal prompt from hijacking `n` (North)** (`src/parser.js`)
  Require `nein` (not `n`) to decline `state.pendingPrompt` so `n` still moves North cleanly.
- [ ] **#10 Umlaut normalization & German prose fixes** (`src/parser.js`, `data/rooms.json`)
  Prevent `normalize()` from mangling valid words (`feuer` → `feür`), normalize umlauts in `kaufen`/`rüste`/`nimm`, fix the `wendeltreppe` inscription case mismatch (*„nicht blockt oder ihm nicht ausweicht“*), and fix purchase pronoun (*„steckst ihn“* for *das Gegengift*).
- [ ] **#11 Terminal & HUD quality-of-life** (`src/main.js`, `src/parser.js`, `src/ui.js`, `styles.css`)
  Add Up/Down arrow command history, `inventar`/`waffen`/`status` commands (and list owned weapons in HUD), fix duplicate `DO` mini-map labels (*Dorfplatz* vs *Dorfausgang*), and either make visited map cells clickable or remove `cursor: pointer`.
- [ ] **#12 Enemy room-blocking / progression check** (`src/parser.js`)
  Currently players can walk straight past living enemies to `turmspitze`; decide whether undefeated enemies should block forward exits while allowing retreat.

---

## P2 — Learning & Content Expansion

- [ ] **#13 Expand click-to-gloss dictionary & deduplicate Anki export** (`data/dictionary.json`, `src/ui.js`, `src/state.js`)
  Expand beyond the current 33 entries to cover room/combat/companion prose, add basic inflection/lemma lookup fallback, and deduplicate `vocabBook` by lemma for Anki `.tsv`.
- [ ] **#14 Wire up `fackel` & `rostiger_schluessel` puzzles** (`data/rooms.json`, `src/parser.js`, `src/combat.js`)
  Give `fackel` a mechanical purpose in dark mine rooms and use `rostiger_schluessel` to unlock the `tiefschacht` chest or a locked passage.
- [ ] **#15 Add NPC dialogue (`sprich mit [npc]`)** (`data/rooms.json`, `src/parser.js`)
  Add interactive German dialogue for `konrad`, `clara`, `bram`, `helena`, `lukas`, and `mira`.
- [ ] **#16 Build Zone 4: *Die hohe Zitadelle* (B1+/B2)** (`data/*.json`, `AGENTS.md`)
  Add B1+/B2 rooms, enemies, grammar deck (*Konjunktiv II*, passive voice), and vocabulary.
