# Wortwelt MUD v2

A modular, browser-based German-learning text dungeon crawler (CEFR A2 → B1+).

## Running Locally
Because the game loads its world, companions, grammar decks, and dictionary from `data/*.json` via ES Modules and `fetch()`, run a lightweight local static server from this directory:

```bash
python3 -m http.server 8000
```

Then open **http://localhost:8000** in your browser.

## Features
- **3 Scaling Zones (13 Rooms):** *Das Dorf* (A2), *Die alte Mine* (A2+/B1), and *Der Steinturm* (B1/B1+).
- **4 Weapon Styles:** *Schwert & Schild*, *Zwillingsdolche*, *Streithammer*, and *Runenstab*, each unlocking stamina-based German combat verbs.
- **Telegraphed German Combat:** Read enemy announcements in German and react with the right verb.
- **Recruitable Companions:** Recruit **Lukas** (A2) or **Mira** (B1) in *Die Taverne* for combat orders, stances, reactive prompts, and signposted `frag` clues.
- **Zone-Based Grammar Mini-Games:** Earn gold and potions with streak multipliers and adaptive mistake re-queuing.
- **Click-to-Gloss & Anki Export:** Click any German word in the log to inspect it and export your **Vokabelbuch** as an Anki-ready `.tsv`.

See `AGENTS.md` for full architecture and extension guidelines.
