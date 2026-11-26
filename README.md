# Wortwelt MUD v2

A modular, browser-based German-learning text dungeon crawler (CEFR A2 → B1+).

## Running Locally
Because the game loads its world, companions, NPCs, grammar decks, and dictionary from `data/*.json` via ES Modules and `fetch()`, run a lightweight local static server from this directory:

```bash
python3 -m http.server 8000
```

Then open **http://localhost:8000** in your browser.

## Features
- **3 Scaling Zones (25 Rooms):** *Das Dorf* (A2, 12 rooms), *Die alte Mine* (A2+/B1, 9 rooms), and *Der Steinturm* (B1/B1+, 4 rooms).
- **Rich Exploration & Quests:** Examine landmarks (`untersuchen [ziel]`), talk to villagers (`sprich mit [name]`), complete 5 multi-room quests, and solve torch, lever, track-switch, and locked-chest puzzles.
- **4 Weapon Styles:** *Schwert & Schild*, *Zwillingsdolche*, *Streithammer*, and *Runenstab*, each unlocking stamina-based German combat verbs.
- **Telegraphed German Combat:** Read enemy announcements in German and react with the matching counter-verb (`blocken`, `ausweichen`, `betäuben`, `zerschmettern`, `einfrieren`, `entzünden`).
- **Recruitable Companions:** Recruit **Lukas** (A2) or **Mira** (B1) in *Die Taverne* for combat orders, stances, reactive prompts, room banter, and signposted `frag` clues.
- **Zone-Based Grammar Mini-Games:** Practice 64 handcrafted questions (24 in *Das Dorf*, 24 in *Die alte Mine*, 16 in *Der Steinturm*) with streak multipliers, keyboard `1`–`3` shortcuts, and adaptive mistake re-queuing.
- **Save & Continue (`Spielstand`):** Automatic continuation on reload, 3 local save slots (`speichern 1–3` / `fortsetzen 1–3` or the **Spielstand** button), and portable JSON save export/import.
- **Click-to-Gloss & Anki Export:** 653-entry local dictionary with inflection fallback and lemma-deduplicated Anki `.tsv` export.

See [AGENTS.md](./AGENTS.md) for architecture and [ISSUES.md](./ISSUES.md) for the tracked backlog.
