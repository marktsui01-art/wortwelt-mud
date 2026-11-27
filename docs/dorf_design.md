# Design Spec: Das Dorf — 34-Room Expansion & Replayability Systems

> **Scope:** Expand *Das Dorf* (CEFR A2 → A2+ bridge) from 12 to **34 handcrafted rooms** across 4 distinct districts, adding a **Day/Night cycle**, **timed hunting-zone respawns**, a **language-native multi-step mystery quest**, and a **rotating Bounty Board** (`Anschlagbrett`).

---

## 1. World Structure & Pedagogical Ramp (34 Rooms, 4 Districts)

Each district pairs a distinct sense of place with a deliberate A2 → A2+ German domain:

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

- **`==(FP)==` (*Friedhofspforte*):** Locked East/West gate between `glockenturm` (`1,0`) and `alter_friedhof` (`2,0`), unlocked from the graveyard side or upon solving the mystery, creating a northern village loop.
- **No empty pass-throughs:** Connector tiles carry micro-hooks (`westgasse` night-watch notice; `moospfad` inspectable animal tracks; `jaegerhuette` safe forest outpost with `warten`; `bachquelle` once-per-phase +15 HP/Stamina healing spring).

### Underground Grid (`zone: "dorf_gewoelbe"`, 6 rooms, `x: 0..2, y: 0..1`)

```text
y=0: [WK 0,0]                    [KG 1,0] ==(CD)== [GK 2,0]
        || (SD)                     |                  |
y=1: [SK 0,1] ------------------ [UK 1,1]          [SZ 2,1]
```

- **Vertical Exits (`u` = *unten/hinab*, `h` = *hoch/hinauf*):**
  - `taverne` (`TA 1,3`) `--u (locked: kellerschluessel)-->` `weinkeller` (`WK 0,0`, `--h-->` `taverne`).
  - `schatzkammer_dorf` (`SZ 2,1`) `--h (unlocked on guardian clear)-->` `kapelle` (`KA 1,1`), depositing the player right beside `glockenturm`.
- **Anti-Skip Dungeon Loop:** `WK --(SD: smugglerDoorOpen via "fass drehen")--> SK --o--> UK --n--> KG --(CD: cryptDrained via 3-chime sluice puzzle in UK)--> GK --s--> SZ`.

---

## 3. Core Replayability Systems

### A. Day / Night Cycle (`Tag` ↔ `Nacht`)
- **Pacing:** `timeOfDay: "tag" | "nacht"`, `dayCount: 1`, `phaseMoves: 0`. Auto-shifts every **24 moves** (with a 3-move dusk/dawn warning: *„🌅 Die Dämmerung beginnt – bald wird es Nacht.“*).
- **Commands & HUD:** Topbar pill `☀️ Tag X (tagsüber)` / `🌙 Nacht X (nachts)`. Safe/scenic spots (`taverne`, `kapelle`, `marktplatz`, `jaegerhuette`, `muehlenteich`) allow **`warten`** (`warte bis nacht` / `warte bis tag`) to shift time without tedious waiting; **`ruhen`** (Taverne/Kapelle) restores full HP/Stamina and advances phase if desired.
- **Gameplay & Routine Shifts:**
  - Rooms support `nightDesc`, `nightExamine`, `nightNpcs`, and `nightEnemy` (e.g., *Südwald* swaps *Wildschwein* → *Nebelwolf*, *Alter Friedhof* spawns night watch / *Irrlicht*).
  - **`nightDark: true`** on `alter_friedhof`, `muehlenteich`, and outer *Südwald* (`WL`, `FB`, `ER`, `BQ`): carrying `fackel` keeps normal visibility/combat; without it, combat is penalized, motivating torch carry outside the Mine too.
  - **No Night Errand Lockouts:** Off-duty villagers (`otto`, `konrad`) gather in `taverne` at night (`nightNpcs`) so players can still turn in daytime errands while reading cozy evening tavern dialogue and rumors.

### B. Timed Hunting-Zone Respawns (No Instant Re-Entry Respawn)
- Story guards (`waldratte`, `steinmarder`, `alter_dachs`) and bosses stay permanently cleared.
- Hunting & dungeon rooms (`respawn: true` in *Südwald* and *Altes Gewölbe* corridors) track `{ defeatedAtMove, defeatedPhase }` and respawn only after **16 moves** OR **a Day/Night transition**, never on instant room exit/re-entry.
- **Bounty Override:** Accepting a Hunt contract immediately ensures the target (or named bounty variant) is present in its target room so timers never block contracts.

### C. Multi-Step Mystery Quest: *„Das Geheimnis der verschollenen Dorfglocke“*
A 4-step investigative chain using **core commands** (`untersuchen`, `nimm`, `sprich mit`, `öffne`, `warten`, plus `fass drehen` / `schleuse` chips) and **language-native comprehension puzzles**:
1. **Hook (`glockenturm` / `kapelle`):** Küster Anton reports the stolen bronze village bell and points to **Rathaus** and **Dorfbücherei**.
2. **Split Witness Clues (`rathaus` = Where, `dorfbuecherei` = How/Order, `kapelle` = When):** Three short witness notes pair time-of-day adverbs with landmarks (*„**Morgens** war die Glocke noch im Turm… **Abends** trugen zwei Männer eine Kiste **über die Holzbrücke**… **Um Mitternacht** versenkten sie den Schlüssel **im stillen Wasser**.“*).
3. **Wechselpräpositionen Precision Check (`muehlenteich`):**
   - By `Tag`: examining `bootssteg` hints at a faint glint under the glare and invites `warten`.
   - At `Nacht`: *„Im Mondlicht glänzt etwas **unter dem alten Holzsteg**—nicht im Schilf und nicht auf dem Stein.“* Only `untersuche steg` (not `schilf` or `stein`) yields `kellerschluessel`!
4. **Infiltration & 3-Chime Sluice Puzzle (`taverne` → `dorf_gewoelbe`):**
   - Unlock `weinkeller`, rotate the marked barrel (`fass drehen`) to enter `schmugglerkammer` and `unterirdischer_kanal`.
   - Set the three reliefs/chimes (`Morgen` → `Abend` → `Mitternacht`, or `Sonne` → `Brücke` → `Mond`) in chronological witness order and pull the sluice (`schleuse öffnen`) to drain `glockenkrypta`, defeat the cellar guardian, recover the bronze bell seal, and ascend to `kapelle` → `glockenturm`.

### D. Rotating Bounty Board (`Anschlagbrett` on `marktplatz`)
- Displays **3 distinct contract archetypes** at once (refreshed on completion or Day/Night shift):
  1. **Jagdauftrag** (Akkusativ target in *Südwald* / *Friedhof*, e.g. *Silberrücken-Keiler* or night *Irrlicht*).
  2. **Lieferung / Sammlung** (Separable verbs + Dativ recipient across District B/C, e.g. *Mehl von der Wassermühle an Otto*, *Quellwasser an Anneliese*).
  3. **Nachtwache / Erkundung** (Temporal-condition contract at `Nacht` on `alter_friedhof` or `muehlenteich`).
- Strict **2-sentence + `Ort / Wann / Lohn`** card budget for clean A2 scannability.

### E. Readability, Dictionary & Mini-Map Upgrades
- **Text Budget & `shortDesc`:** Room `desc`/`nightDesc` capped at 2–3 sentences (~35–45 words). Revisited rooms in the same phase display a crisp 1-sentence `shortDesc` (`schauen` reprints full `desc`).
- **100% Compound & Participle Coverage:** Every new compound noun (`Glockenkrypta`, `Kellerschlüssel`, `Friedhofspforte`) and irregular participle (`verschollen`, `versenkt`) gets an explicit entry in `dictionary.json` (showing root breakdown in `lemma`), verified by `verify_mud.mjs`.
- **Local `5×5` Mini-Map Viewport:** Zones larger than `5×5` render a centered `5×5` grid around the player with edge arrows when visited rooms lie outside the window.
- **Companion Sparkle Clues:** Lukas (A2) and Mira (B1) gain `💡` clues for `weinkeller`, `muehlenteich`, `dorfbuecherei`, `unterirdischer_kanal`, `alter_friedhof`, and `glockenkrypta`.

### F. Deferred Ideas
- Crafting (`brauen`, `schmieden`), Village Reputation tiers, and Weapon Skill Mastery remain deferred for a future phase.

---

## 4. Brainstorming Synthesis (Process & Decisions)

Two parallel subagents reviewed the initial draft before finalizing this spec:
- **MUD World & Mystery Designer:** Caught the ambiguous `GT–AF` ASCII edge and vertical exit gap (`u`/`h` instead of overloading `o`); proposed `jaegerhuette` as a forest `warten` outpost and `bachquelle` as a healing spring; prevented `muehlenteich` wait-frustration; added the anti-skip `WK → SK → UK → KG → GK → SZ → Kapelle` loop; moved daytime NPCs to `taverne` at night; and ensured Bounty Board contracts guarantee target spawns regardless of respawn timers.
- **German A2 Pedagogy Designer:** Defined district-by-district A2 → A2+ grammar domains; designed the *Wechselpräpositionen* dock check (`unter dem Steg` vs. `im Schilf` / `auf dem Stein`) and 3-time-adverb witness sequence puzzle; slowed Day/Night from 16 to 24 moves with dusk warnings and `tagsüber`/`nachts` phrasing; structured Bounty Board templates around Accusative/Dative, separable verbs, and temporal clauses; added `shortDesc` for revisited rooms; and mandated 100% compound-noun dictionary verification.
- **Intentional Trade-offs:** Kept full `ruhen` restricted to `taverne`/`kapelle` (so town remains the healing anchor while `jaegerhuette`/`muehlenteich` only offer `warten`), and stuck to core verbs (`untersuchen`, `nimm`, `sprich mit`, `warten`, `öffne`) plus chip support so Immersion Mode stays fair.
