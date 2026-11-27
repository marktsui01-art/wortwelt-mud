# Design Spec: Das Dorf — 34-Room Expansion & Content Blueprint

> **Scope:** *Das Dorf*-specific blueprint expanding the starting region from 12 to **34 handcrafted rooms** across 4 districts (CEFR A2 → A2+ bridge). Universal engine invariants (`world`/`player` state split, `item.bind`, Day/Night cadence, `respawn: true`, `shortDesc`, Combat Speed Knob, and Telemetry) live in [AGENTS.md](../AGENTS.md).

---

## 1. District Breakdown & Pedagogical Ramp (34 Rooms)

1. **District A — Dorfkern (11 rooms | A2 Core: Town, Services & Modals)**
   - Existing (6): `marktplatz` (`PL`), `taverne` (`TA`), `baeckerei` (`BA`), `schmiede` (`SM`), `marktstand` (`MK`), `trainingsplatz` (`TP`).
   - New (5): `westgasse` (`WG`), `rathaus` (`RH`), `dorfbuecherei` (`DB`), `kapelle` (`KA`), `glockenturm` (`GT`).
   - *German focus:* Buildings, directions, modal verbs (`kann`, `muss`, `darf`), present tense.
2. **District B — Mühle, Felder & Friedhof (10 rooms | A2 Core: Landscape, Weather & Static *Wo?* Dativ)**
   - Existing (6): `kraeutergarten` (`KR`), `alte_scheune` (`SC`), `dorfweg` (`DW`), `holzbruecke` (`BR`), `obstgarten` (`OB`), `dorfausgang` (`AU`).
   - New (4): `alter_friedhof` (`AF`), `bauernhof` (`BH`), `muehlenteich` (`MT`), `wassermuehle` (`WM`).
   - *German focus:* Nature, weather/atmosphere, static *Wechselpräpositionen* (*am Mühlenteich, auf dem Feld, hinter der Kapelle*).
3. **District C — Südwald (7 rooms | A2+ Bridge: Tracking, Nature & Separable Verbs)**
   - `waldrand` (`WR`), `moospfad` (`MP`), `jaegerhuette` (`JH`), `waldlichtung` (`WL`), `fuchsbaue` (`FB`), `eichenring` (`ER`), `bachquelle` (`BQ`).
   - *German focus:* Separable verbs in main clauses (*aufpassen, umkehren, nachsehen*), wildlife, spatial orientation.
4. **District D — Altes Gewölbe (6 rooms | A2+ → B1 On-Ramp: *Perfekt* & Narrative Clues)**
   - Sub-zone `dorf_gewoelbe`: `weinkeller` (`WK`), `schmugglerkammer` (`SK`), `unterirdischer_kanal` (`UK`), `kellergewoelbe` (`KG`), `glockenkrypta` (`GK`), `schatzkammer_dorf` (`SZ`).
   - *German focus:* Short *Perfekt* diary/wall notes (*„Die Schmuggler haben die Glocke hier versteckt.“*) priming players for *Die alte Mine*.

---

## 2. ASCII Grid Maps & Coordinates

### Surface Grid (`zone: "dorf"`, 28 rooms, `x: 0..4, y: 0..8`)

```text
y=0:           [GT 1,0] ==(FP)== [AF 2,0]         [BH 3,0] --- [MT 4,0]
                   |                 |                |            |
y=1:           [KA 1,1] -------- [KR 2,1] -------- [SC 3,1] --- [WM 4,1]
                   |                 |                |
y=2: [DB 0,2] -- [WG 1,2] -------- [SM 2,2] -------- [DW 3,2]
         |           |                 |                |
y=3: [RH 0,3] -- [TA 1,3] -------- [PL 2,3] -------- [BR 3,3] --- [AU 4,3] ==> Mine
                     |                 |                |            ^ (locked N -> VK)
y=4:             [BA 1,4] -------- [MK 2,4] -------- [OB 3,4]
                                       |
y=5:                               [TP 2,5]
                                       |
y=6:                               [WR 2,6] -------- [MP 3,6] --- [JH 4,6]
                                       |                |            |
y=7:                               [WL 2,7] -------- [FB 3,7] --- [ER 4,7]
                                       |
y=8:                               [BQ 2,8]
```

- **`==(FP)==` (*Friedhofspforte*):** Locked East/West gate between `glockenturm` (`1,0`) and `alter_friedhof` (`2,0`), unlocked from the graveyard side (`tor öffnen`), creating a northern village loop.
- **No empty pass-throughs:** Connector tiles carry micro-hooks (`westgasse` night-watch notice; `moospfad` inspectable animal tracks; `jaegerhuette` safe forest `warten` outpost with Jäger Stefan; `bachquelle` once-per-phase +15 HP/Stamina healing spring).

### Underground Grid (`zone: "dorf_gewoelbe"`, 6 rooms, `x: 0..2, y: 0..1`)

```text
y=0: [WK 0,0]                    [KG 1,0] ==(CD)== [GK 2,0]
        || (SD)                     |                  |
y=1: [SK 0,1] ------------------ [UK 1,1]          [SZ 2,1]
```

- **Vertical Exits (`u` / `h`):**
  - `taverne` (`TA 1,3`) `--u (locked: kellerschluessel)-->` `weinkeller` (`WK 0,0`, `--h-->` `taverne`).
  - `schatzkammer_dorf` (`SZ 2,1`) `--h (unlocked after clearing GK guardian)-->` `kapelle` (`KA 1,1`), depositing the player right beside `glockenturm`.
- **Anti-Skip Loop:** `WK --(SD: "fass drehen")--> SK --o--> UK --n--> KG --(CD: 3-chime + "schleuse öffnen" in UK)--> GK --s--> SZ`.

---

## 3. Dorf-Specific Day/Night, Mystery & Bounty Content

### A. Dorf Day / Night Highlights
- **`nightDark: true`:** `alter_friedhof`, `muehlenteich`, `waldlichtung`, `fuchsbaue`, `eichenring`, `bachquelle` require `fackel` or `laterne` at night to avoid combat penalties.
- **Tavern `nightNpcs`:** At `Nacht`, `otto` and `konrad` join `greta`, `lukas`, and `mira` in `taverne` so daytime errands can still be turned in at night alongside evening tavern rumors.
- **Encounter Shifts (`respawn: true` in *Südwald* + `alter_friedhof`):**
  - `waldlichtung`: *Wildschwein* (Tag) ↔ *Nebelwolf* (Nacht).
  - `fuchsbaue`: *Rotfuchs* (Tag) ↔ *Nebelwolf* (Nacht).
  - `alter_friedhof`: peaceful by day ↔ *Irrlicht* (Nacht).

### B. Multi-Step Mystery Quest: *„Das Geheimnis der verschollenen Dorfglocke“*
1. **Hook (`kapelle` / `glockenturm`):** Küster Anton asks for help recovering the stolen bronze village bell and points to **Rathaus** and **Dorfbücherei**.
2. **Split Witness Clues (`rathaus` = Abends/Where, `dorfbuecherei` = Mitternacht/Key, `kapelle` = Morgens):**
   - *Rathaus* ledger: *„**Abends** um 20 Uhr trugen zwei Männer eine Kiste **über die Holzbrücke** zur Taverne.“*
   - *Dorfbücherei* chronicle: *„**Um Mitternacht** versenkten sie den Schlüssel **im stillen Mühlenteich**.“*
   - *Kapelle* diary: *„**Morgens** um 7 Uhr hing unsere Bronzeglocke noch im Turm.“* (no mechanism spoiler — chime order is deduced later from the `schmugglerkammer` *Kritzelei*).
3. **Wechselpräpositionen Dock Check (`muehlenteich`):**
   - By `Tag`: `untersuchen bootssteg` sees glare on the water and hints at `warten`.
   - At `Nacht`: *„Im Mondlicht glänzt etwas **unter dem alten Holzsteg**—nicht im Schilf und nicht auf dem Stein.“* Only `untersuche steg` reveals `kellerschluessel` (`soulbound`).
4. **Infiltration & 3-Chime Sluice (`taverne` → `dorf_gewoelbe`):**
   - Descend (`u`) from `taverne` to `weinkeller`, rotate barrel (`fass drehen`), traverse `schmugglerkammer` to `unterirdischer_kanal`.
   - Ring the 3 reliefs in chronological order (`läute morgen` → `läute abend` → `läute mitternacht`) and pull `schleuse öffnen` to drain `glockenkrypta`.
   - Defeat `kellerwaechter` in `glockenkrypta`, recover `bronzeglocke` (`soulbound`), pass through `schatzkammer_dorf`, ascend (`h`) to `kapelle`, and return the bell to Anton (`glockenturm`) for `glockenamulett` (+12 Max HP), 80 Gold, and 80 XP.

### C. Dorf Rotating Bounty Board (`Anschlagbrett` on `marktplatz`)
Displays **3 contracts** at once (refreshed on completion or Day/Night shift):
1. **Jagdauftrag:** Hunt *Wildschwein* / *Nebelwolf* / *Rotfuchs* in *Südwald* or *Irrlicht* at *Alter Friedhof* (accepting guarantees target spawn).
2. **Lieferung / Sammlung:** Bring `mehl` (`wassermuehle`) to Otto, `quellwasser` (`bachquelle`) to Anneliese, or `apfelkuchen` to Stefan (`jaegerhuette`).
3. **Nachtwache / Erkundung:** Patrol `alter_friedhof` or `muehlenteich` at `Nacht` and inspect the night landmark.

### D. Companion Sparkle Clues (`data/companions.json`)
- **Lukas (A2):** Clues in `weinkeller`, `alter_friedhof`, `glockenkrypta`, `waldlichtung`.
- **Mira (B1):** Clues in `dorfbuecherei`, `muehlenteich`, `unterirdischer_kanal`, `eichenring`.

---

## 4. Brainstorming Synthesis (Process & Decisions)
Three parallel `research` subagents shaped this blueprint and `AGENTS.md`:
- **MUD World & Mystery Designer:** Caught the `GT–AF` ASCII ambiguity; added vertical `u`/`h` exits, `jaegerhuette` safe `warten` outpost, `bachquelle` healing spring, `muehlenteich` glare + `warten`, anti-skip `WK → SK → UK → KG → GK → SZ` dungeon loop, `nightNpcs` in `taverne`, and Bounty Board target spawn guarantee.
- **German A2 Pedagogy Designer:** Defined the 4-district A2 → A2+ ramp; designed the *Wechselpräpositionen* dock check and 3-adverb chime lock; slowed Day/Night to 24 moves with dusk warnings; formatted Bounty Board templates around Accusative/Dative, separable verbs, and temporal clauses; added `shortDesc` brevity; and mandated 100% compound-noun dictionary checks.
- **Multiplayer & Bot Architect:** Defined `world` vs. `player` state separation, `item.bind` (`soulbound`/`tradeable`/`unlock`), per-player quest pickups vs. room-shared doors, decoupled `resolveEnemyTurn()` for the Combat Speed Knob + Pause-on-Gloss (solo) vs. zone-fixed windups (multiplayer), and DOM-free command routing for future API bots.

---

## 5. Mystery Clue-Chain & Anti-Spoiler Matrix (*Die verschollene Dorfglocke*)

| Step | Source (`room` / `npc`) | Requires | Reveals | Forbidden Spoilers |
|---|---|---|---|---|
| 1 | `kapelle` (`anton`, `tagebuch`) | Talk / `untersuchen tagebuch` | **Morgens 7 Uhr** in tower + inspect **Rathaus** & **Dorfbücherei** | No *Mühlenteich*, no cellar chute, no `Morgen -> Abend -> Mitternacht` chime sequence |
| 2 | `rathaus` (`ratsbuch`) | Arrive from village rumors | **Abends 20 Uhr**, heavy chest carried across **Holzbrücke** toward **Taverne** | Do not reveal the exact cellar trapdoor command |
| 3 | `dorfbuecherei` (`chronik`) | Read archives | **Um Mitternacht**, `Kellerschlüssel` sunk in **Mühlenteich** | Keep chime sequence implicit in the 3 timestamps |
| 4 | `muehlenteich` (`nightExamine.bootssteg`) | `Nacht` (`warten`) | `Kellerschlüssel` (+ unlocks stage-aware Taverne falldoor trail) | Key stays invisible during daylight glare |
| 5 | `schmugglerkammer` (`notiz` *Kritzelei*) | Unlock `taverne` `u` + `fass drehen` | Bell is behind sluice; ring time-reliefs in **chronological order of the crime** | Do not print literal `läute morgen, läute abend, läute mitternacht` |
| 6 | `unterirdischer_kanal` (`reliefs`) | `morgen` -> `abend` -> `mitternacht`, `schleuse öffnen` | Drains `kellergewoelbe` -> `glockenkrypta` -> `bronzeglocke` | Chime lock resets cleanly on wrong order without spoiling sequence |
