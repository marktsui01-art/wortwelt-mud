# Wortwelt MUD v2

A modular, browser-based German-learning text dungeon crawler (CEFR A2 → B1+).

## Running Locally
Run the development server (includes near-realtime playtest telemetry at `/api/telemetry`):

```bash
python3 scripts/dev_server.py --port 8000
```

Or use any static HTTP server (`python3 -m http.server 8000`) — telemetry falls back silently to `localStorage`. Then open **http://localhost:8000** in your browser.

To analyze collected telemetry logs:

```bash
python3 scripts/analyze_telemetry.py telemetry/events.jsonl
```

## Testing, Balance & CLI Play
Run the `<1s` headless world validator, regression suite, and Monte Carlo combat sweep in pure Node (v22+):

```bash
node scripts/validate_world.mjs && node scripts/headless_test.mjs && node scripts/balance_sweep.mjs
```

Play or run blind learner sessions in headless Immersion Mode via CLI:

```bash
node scripts/cli_play.mjs --session /tmp/mud_save.json --new --immersion --cmd "untersuchen brunnen"
```

With `dev_server.py --port 8765` and headless Chromium running, verify live DOM/HUD and telemetry ingestion via `node scripts/ui_smoke_cdp.mjs`.

## Features
- **47 Handcrafted Rooms across 4 Zones:**
  - *Das Dorf* (A2, **28 surface rooms** across *Dorfkern*, *Mühle/Felder/Friedhof*, and *Südwald* timed-respawn hunting loop)
  - *Altes Gewölbe* (A2+, **6 underground rooms** beneath the village)
  - *Die alte Mine* (A2+/B1, **9 rooms**)
  - *Der Steinturm* (B1/B1+, **4 rooms**)
- **Day/Night Cycle & Timed Respawns:** 24-move `Tag` ↔ `Nacht` cycle (`warten` in safe spots), `nightNpcs` tavern schedules, `nightDark` lighting mechanics, and non-instant hunting-zone respawns (`16` moves or phase change).
- **Multi-Step Mystery Quest & Bounty Board:** Solve *Die verschollene Dorfglocke* across village archives, night clues, and a 3-chime floodgate puzzle, or pick up rotating contracts at the `Anschlagbrett` (`brett`).
- **4 Weapon Styles & Combat Speed Knob:** Switch between *Entspannt* (turn-based), *Normal (30s)*, and *Fordernd (10s)* real-time telegraphs with automatic **Pause-on-Gloss** when looking up words.
- **Recruitable Companions:** Recruit **Lukas** (A2) or **Mira** (B1) in *Die Taverne* for combat orders, stances, room banter, and signposted `frag` clues.
- **Zone-Based Grammar Mini-Games:** Practice 64 handcrafted questions (24 Dorf, 24 Mine, 16 Turm) with streak multipliers, keyboard `1`–`3` shortcuts, and adaptive mistake re-queuing.
- **Save & Continue (`Spielstand`):** Automatic continuation on reload, 3 local save slots (`speichern 1–3` / `fortsetzen 1–3` or the **Spielstand** button), and portable JSON export/import.
- **Click-to-Gloss & Anki Export:** 1,635-entry local dictionary with inflection fallback and lemma-deduplicated Anki `.tsv` export.

See [AGENTS.md](./AGENTS.md), [docs/dorf_design.md](./docs/dorf_design.md), [ISSUES.md](./ISSUES.md), and [PLAYTEST_LOG.md](./PLAYTEST_LOG.md).
