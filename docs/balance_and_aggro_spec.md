# Wortwelt MUD v2 — Balance, Anti-Cheese, Aggro & Tuning Spec

> **Status:** Approved Economy Direction (A + D Hybrid, No C) — Ready for Implementation Review  
> **Scope:** [src/combat.js](../src/combat.js), [src/parser.js](../src/parser.js), [src/state.js](../src/state.js), [src/minigame.js](../src/minigame.js), [data/enemies.json](../data/enemies.json), [data/items.json](../data/items.json), [data/companions.json](../data/companions.json), [scripts/balance_sweep.mjs](../scripts/balance_sweep.mjs), [scripts/analyze_telemetry.py](../scripts/analyze_telemetry.py)

---

## 1. Goals & Target Feel

1. **Gentle on-ramp, real attrition early:** Tutorial/warm-up mobs (`strohpuppe`, `waldratte`) remain accessible, while standard Zone-1 encounters (`steinmarder`, `alter_dachs`) reliably inflict **~45–55% HP attrition** on a level-appropriate player rather than being scratchless pushovers.
2. **Tactical punishing where German telegraphs matter (`★`):** At least **20%+ of level-appropriate mobs (target ~35–40%, starting in Zone 1)** punish mindless `angreifen` spam through defeat or severe HP loss (`≥65%` HP, forced healing, or retreat).
3. **Rewarding overleveling:** An overleveled player (`targetLevel + 3` or higher) *should* feel strong enough to `angreifen`-spam or overpower earlier mobs.
4. **No universal cheese:** Matchup-specific advantages are desirable (e.g., shattering a shielded foe), but no single cheese tactic (`blocken` spam, hiding behind Lukas forever, infinite stun-locks) may trivialize all encounters.
5. **Living danger via 3-tier aggro:** Passive wildlife waits, territorial beasts attack when you raid their stash (`nimm` / search), and nocturnal/dungeon predators ambush on entry—with reading-friendly fairness safeguards for A2/B1 learners.

---

## 2. Root-Cause Audit (Current Mechanics + Live Telemetry)

Grounded in [src/combat.js](../src/combat.js), [data/enemies.json](../data/enemies.json), [data/items.json](../data/items.json), [data/companions.json](../data/companions.json), and the live playthrough log [telemetry/events.jsonl](../telemetry/events.jsonl) (**853 events**, **16 sessions**, **24 rooms**):

### Live Telemetry Snapshot (`events.jsonl`)
- **Combat:** `15` starts → `12` wins, `1` defeat (`irrlicht` in `6t`), `2` flees (`rotfuchs`), `5` timeouts, `avgResponseMs = 16.5s`, `telegraphCounter = 11/18 (61%)`.
- **Per-enemy observed:** `strohpuppe` (`w=3`, `3.7t`), `steinmarder` (`w=3`, `4.3t`), `alter_dachs` (`w=2`, `9.0t`), `wildschwein` (`w=1`, `3.0t`), `nebelwolf` (`w=2`, `4.0t`), `rotfuchs` (`w=1/f=2`, `2.0t`), `irrlicht` (`w=0/d=1`, `6.0t`).
- **Economy & Practice:** `gold = [25 -> max 352 -> 190]`, `spent = 124g` (`apfelkuchen 14g`, `streithammer 110g`), `equips = [schwert_schild -> streithammer]`, `minigame = 30 correct / 2 wrong`.

### Why Zone 1 Felt Too Easy
1. **Grammar-gold sequence break:** Acing Clara's `üben` deck (`baseGold: 8` with `1.5×–2.0×` streak bonuses ≈ `56g` per 5-question round) let the player reach `352g` and buy the Tier-3 **`Streithammer` (`atk: 14`, `110g`)** before clearing Zone 1. Compared to `Schwert & Schild` (`atk: 8`, `9` dmg at L1), `Streithammer` jumps basic attacks to `15` dmg (+67%) and `zerschmettern` to `~20` dmg, melting `wildschwein` (`36 HP`) in `3t` and `nebelwolf` (`42 HP`) in `4t`.
2. **Low early enemy stats:** `steinmarder` (`28 HP / 6 atk`), `alter_dachs` (`30 HP / 7 atk`), `wildschwein` (`36 HP / 7 atk`), and `nebelwolf` (`42 HP / 9 atk`) die in `3–5` hits even to modest weapons before dealing meaningful pressure.
3. **Code-level cheese holes in [src/combat.js](../src/combat.js):**
   - **Unrestricted `blocken`:** Unlike `ausweichen` (guarded by `c.lastDodged`), `blocken` costs `1` stamina with zero anti-repeat check. Worse, `isCounterVerb(null, "blocken")` returns `true`, so `blocken` blocks **100%** of normal untelegraphed attacks (`0` dmg) *and* grants `c.counterReady = true`.
   - **Permanent `counterReady`:** `c.counterReady` never expires across turns until `kontern` is used.
   - **Lukas infinite-HP carry:** `lukas` has no HP bar or intercept limit; `lenk ihn ab` absorbs `100%` of any attack every `3` turns (`cooldown: 2` → `state.companionCooldown = 3`); `aggressive` deals `5 + state.level` (`6–11`) free damage every turn even when the player only blocks, taunts, or eats food; `defensive` subtracts flat `-3` dmg every turn (halving Zone-1 `6–7` ATK).
   - **Stun-lock potential:** `betäuben` and `einfrieren` apply `c.stunned = true` with no post-wake crowd-control immunity window.

---

## 3. Anti-Cheese Mechanics

The goal is to keep tactical German counters strong while closing universal exploits across [src/combat.js](../src/combat.js) and [data/companions.json](../data/companions.json):

### 3.1 `blocken` & `kontern` Rework (`src/combat.js`)
| Mechanic | Current Behavior | Proposed Behavior |
|---|---|---|
| **Blocking a matching telegraph** | `0` dmg + `counterReady = true` | Keep **`0` dmg + `counterReady = true`** (unless repeated). |
| **Blocking a normal (non-telegraphed) attack** | `isCounterVerb(null, "blocken") === true` → `0` dmg + `counterReady = true` | **Partial mitigation (70%):** player takes `max(1, Math.round(incoming * 0.3))` chip damage and gains **no** `counterReady`. Log: *„Du fängst den Schlag teilweise mit dem Schild ab (-X HP).“* |
| **Consecutive `blocken` (`c.lastBlocked`)** | Unlimited | Guard fatigue: mitigation drops to **50%** (`Math.floor(incoming * 0.5)`), **no** `counterReady`. Log: *„Dein Arm zittert noch vom letzten Block (-X HP)!“* (`c.lastBlocked` clears on any non-block action.) |
| **`counterReady` lifetime** | Never expires | Lasts **1 player turn** (`counterWindow`), decaying cleanly if the player delays instead of using `kontern` (or kept explicitly for 1 turn after a perfect block). |
| **Guard-Breaker telegraphs** | Nearly every heavy/charge telegraph allows `"blocken"` | ~25% of dangerous enemies feature **Guard-Breaker telegraphs** (removing `"blocken"` from `counters`), forcing `ausweichen`, `betäuben`, or `einfrieren`. Blocking a Guard-Breaker deals 50% breakthrough damage (`partial` path already handles non-matching counters!). |

### 3.2 Companion Guardrails (`src/combat.js` & `data/companions.json`)
- **Action-linked `aggressive` assist:** Companion bonus damage fires **only** when the player performs an offensive combat action (`angreifen` or a weapon ability), **not** on `blocken`, `ausweichen`, `lenk ihn ab`, `trinken`, `apfelkuchen`, or `brezel`. No passive turtling while Lukas kills the mob.
- **Tuned `aggressive` scaling:** Reduce from `5 + state.level` (`6–11` dmg) to `3 + Math.floor(state.level / 2)` (`3–6` dmg)—helpful ~30–40% DPS support rather than a second full weapon.
- **Proportional `defensive` stance:** Replace flat `-3` dmg reduction with `Math.max(1, Math.floor(incoming * 0.2))` capped at `-4` (e.g., `-1` vs `6–9` ATK, `-3` vs `15` ATK, `-4` vs `20+` ATK), so Zone-1 hits still matter.
- **Taunt exhaustion & elite breakthrough (`lenk ihn ab`):**
  - Lukas can cleanly intercept up to **`2` times per combat** (`c.tauntsUsed < 2`, `cooldown: 2` → every 3rd turn). Beyond that, he is *erschöpft* for the remainder of that fight (*„Lukas keucht schwer: ‚Mein Schildarm braucht erst eine Verschnaufpause!‘“*).
  - **Bosses / heavy AoE (`isBoss` or telegraph `unstoppableTaunt`):** `lenk ihn ab` halves damage to `40%` instead of `0%` (*„Lukas fängt die Wucht teilweise ab, aber der Bodenstoß trifft dich (-X HP)!“*).
- **Mira heal cap (`heil mich`):** Keep `healAmount: 24` (`cooldown: 2` → 3 turns), capped at **`3` combat heals per fight** (*„Mira ruft: ‚Meine Kampfphiolen sind für diesen Kampf leer!‘“*) to prevent infinite stalemate loops.

### 3.3 Anti-Stun-Lock Immunity (`src/combat.js`)
- When a `stunned` enemy recovers at the end of its skipped turn (`c.stunned = false`), set `c.ccImmune = 1` for the next turn.
- While `c.ccImmune > 0`, `betäuben` and `einfrieren` still deal weapon damage, but log *„${c.name} schüttelt die Betäubung sofort ab!“* instead of re-stunning. `ccImmune` decrements to `0` after the enemy acts.

---

## 4. Enemy Balance Table, Tactical-Punish Roster & Rematches

### Baseline Player Power Curve (Reference)
- **L1 (`0` XP):** `60 HP`, `4 Stamina` | Starter `Schwert & Schild` (`atk 8` → `9` dmg/hit, `kontern` `20` dmg).
- **L2 (`50` XP):** `72 HP`, `5 Stamina` | Zone-1 upgrades / `10–11` dmg/hit.
- **L3 (`150` XP):** `84 HP`, `6 Stamina` | `Silberamulett`/`Glockenamulett` (`+12` HP each), Gewölbe/early Mine.
- **L4 (`300` XP):** `96 HP` (`108–120` w/ relic) | Late Mine + Konrad's `+3` Glimmererz (`bonusAtk: 3`).
- **L5–L6 (`500+` XP):** `108–132 HP` | Steinturm.

### Roster Overview (`17` Existing Mobs + `2` Veteran Rematches)
`★` = **Tactical-Punish mob** (`9 / 19 = 47%` overall; `7 / 17 = 41%` of base roster; `3 / 8 = 37.5%` in Zone 1). `GB` = Guard-Breaker telegraph (`"blocken"` omitted from `counters`).

| Enemy (`id`) | Room / Zone | Lvl | Current (HP / ATK / Tele) | Proposed (HP / ATK / Tele) | Aggro Tier | `★` | Target `naive_masher` HP Loss | Target `tactical_player` Win / Loss |
|---|---|---:|---|---|---|---|---|---|
| `strohpuppe` | `trainingsplatz` (`dorf`) | 1 | 22 / 3 / 7 heavy | **22 / 3 / 7 heavy** | `passive` | — | ~20–25% | 100% / ~10% |
| `waldratte` | `dorfausgang` (`dorf`) | 1 | 28 / 6 / 12 heavy | **28 / 6 / 12 heavy** | `passive` | — | ~35–45% | 95%+ / ~15–25% |
| `steinmarder` | `alte_scheune` (`dorf`) | 1 | 28 / 6 / 12 heavy | **34 / 7 / 14 heavy** | `territorial` | — | **~50–60%** | 90%+ / ~20–30% |
| `alter_dachs` | `obstgarten` (`dorf`) | 1–2 | 30 / 7 / 12h, 6s | **40 / 8 / 15h, 8s** | `territorial` | — | **~50–70%** | 85–95% / ~25–35% |
| `rotfuchs` | `fuchsbaue` (`dorf`) | 2 | 30 / 7 / 13 charge | **36 / 8 / 15 charge** (`0.95×`) | `passive` | — | ~45–55% | 90%+ / ~20–35% |
| `wildschwein` | `waldlichtung` (`dorf`) | 2 | 36 / 7 / 14 heavy | **48 / 9 / 17 GB tusk charge** | `territorial` | **★** | **~75–95% or Defeat** | 80–90% / ~30–45% |
| `nebelwolf` | `waldlichtung`/`fuchsbaue`/`eichenring` (Nacht) | 2 | 42 / 9 / 16 charge | **52 / 10 / 19 GB pounce** (`0.9×`) | `aggressive` (night) | **★** | **Defeat / ≥80% loss** | 75–85% / ~35–50% |
| `irrlicht` | `alter_friedhof` (Nacht) | 2–3 | 38 / 8 / 9s, 15c | **44 / 9 / 10s, 17 GB frost** | `aggressive` (night) | **★** | **Defeat / Shield trap** | 75–85% / ~35–50% |
| `kellerkaefer` | `schmugglerkammer` (`dorf_gewoelbe`) | 2 | 38 / 8 / 8s, 14h | **46 / 9 / 10s, 16h** | `territorial` | — | ~55–75% | 80–90% / ~30–45% |
| `kellerwaechter` | `glockenkrypta` (`dorf_gewoelbe`) | 3 | 62 / 11 / 20h, 10s | **68 / 12 / 22h, 12s** | `aggressive` | **★** | **Defeat** | 70–85% / ~40–60% |
| `hoehlenspinne` | `dunkler_stollen` (`mine`) | 3 | 44 / 9 / 14 poison | **52 / 10 / 16 poison** | `aggressive` | **★** | **Defeat / Poison trap** | 75–85% / ~35–55% |
| `minen_kobold` | `verlassene_kammer` (`mine`) | 3 | 48 / 10 / 8s | **54 / 11 / 11s, 18h** | `territorial` | — | ~65–85% | 80–90% / ~35–50% |
| `grubenfledermaus` | `lorenkreuzung` (`mine`) | 3–4 | 52 / 11 / 18 charge | **56 / 11 / 20 GB dive** (`0.9×`) | `aggressive` | **—/★** | ~70–90% | 75–85% / ~40–55% |
| `minentroll` | `tiefschacht` (`mine`) | 4 | 72 / 13 / 24 heavy | **80 / 14 / 26 GB slam** | `aggressive` | **★** | **Defeat** | 65–80% / ~45–65% |
| `kristallgeist` | `kristallhoehle` (`mine`) | 4 | 78 / 13 / 10s, 20c | **82 / 13 / 12s, 22 GB ray** | `territorial` | **★** | **Defeat** | 65–80% / ~45–65% |
| `runenwaechter` | `bibliothek` (`turm`) | 5 | 85 / 14 / 12s, 26c | **90 / 15 / 13s, 26 GB lance** | `aggressive` | **★** | **Defeat** | 65–80% / ~50–65% |
| `steingolem` | `turmspitze` (`turm`) | 6 | 130 / 17 / 32h, 14s | **140 / 17 / 34 GB quake, 15s** | `aggressive` (Boss) | **★** | **Defeat** | 60–75% / ~60–80% |
| **`alter_keiler`** *(new)* | `waldlichtung` (Rematch / Tier-2 Bounty) | 3–4 | — | **70 / 12 / 22 GB gore** + *Raserei* (+3 ATK <50% HP) | `territorial` / `aggressive` on rematch | **★** | **Defeat** | 70–80% / ~45–60% |
| **`alpha_nebelwolf`** *(new)* | `eichenring` (Nacht Rematch / L3+) | 4 | — | **74 / 13 / 23 GB lunge** (`0.85×`) + bleed/heavy | `aggressive` (night) | **★** | **Defeat** | 70–80% / ~45–65% |

### Wildschwein, Nebelwolf & Farmable Challenging Rematches
- **Strong & always farmable base hunts:** Both normal **`wildschwein`** and **`nebelwolf`** are tuned as genuine tactical (`★`) threats rather than pushovers, and remain **repeatable/farmable** (`waldlichtung` daytime `wildschwein`, `waldlichtung`/`fuchsbaue` nighttime `nebelwolf`, plus `Anschlagbrett` bounties) via [src/combat.js](../src/combat.js) `respawn: true` (`16` moves, Day/Night shift, or bounty acceptance).
- **Additive Veteran Escalation (`alter_keiler` & `alpha_nebelwolf`):** Veteran variants are **additive farmable challenges** that never erase access to the standard fights:
  - **`alpha_nebelwolf`:** Unlocks at `eichenring` (night) after first `nebelwolf` defeat and respawns normally (`16` moves / Day-Night shift), leaving standard `nebelwolf` farmable at `waldlichtung` and `fuchsbaue` at night.
  - **`alter_keiler`:** Unlocks after first `wildschwein` defeat via a repeatable Tier-2 *Anschlagbrett* bounty (*„Der alte Keiler auf der Lichtung“*, `55g`) and alternates on `waldlichtung` respawns (odd `dayCount` → `alter_keiler`, even `dayCount` → `wildschwein`; accepting `bounty_wildschwein` forces `wildschwein`, `bounty_alter_keiler` forces `alter_keiler`) so **both tiers stay farmable anytime**.
- **Mid/Late-Game Rematch Farming (*Gewölbe* / *Mine*):** Enable repeatable farming (`respawn` or *Anschlagbrett* contracts unlocked after room clear) for `hoehlenspinne`, `minen_kobold`, `kellerwaechter`, and `minentroll`, keeping high-risk XP/gold hunting alive at every level.

---

## 5. 3-Tier Aggro System

### 5.1 Enemy & Room Schema (`data/enemies.json`)
```json
"aggro": "passive" | "territorial" | "aggressive",
"aggroNightOnly": true,
"aggroText": "🐺 Aus dem Nebel schnellt ein grauer Schatten hervor — der Nebelwolf greift dich an!"
```
- **`passive` (`strohpuppe`, `waldratte`, `rotfuchs`):** Waits until the player enters `angreifen`.
- **`territorial` (`steinmarder`, `alter_dachs`, `wildschwein`, `kellerkaefer`, `minen_kobold`, `kristallgeist`):** Entering the room shows a warning in the room log (e.g., the mob blocks or watches its hoard). Attempting to take/loot (`nimm [item]`, `öffne kiste`, or an item-granting `untersuchen`) **immediately triggers combat** (`startCombat(enemyId, { trigger: "territorial" })`) instead of only printing a passive refusal message!
- **`aggressive` (`nebelwolf` at night, `irrlicht` at night, `kellerwaechter`, `hoehlenspinne`, `grubenfledermaus`, `minentroll`, `runenwaechter`, `steingolem`, `alter_keiler`, `alpha_nebelwolf`):** Entering the room renders the room header/description cleanly, prints `aggroText`, and **immediately calls** `startCombat(enemyId, { trigger: "aggressive" })`.

### 5.2 Learner Fairness Safeguards (`src/parser.js`, `src/combat.js`, `src/state.js`)
1. **Safe Retreat (`fliehen`):** Store `state.lastRoomId` right before moving rooms. Fleeing from an `aggressive` enemy automatically steps the player back to `state.lastRoomId` (*„Du weichst hastig zurück in Richtung …“*), preventing an infinite re-aggro softlock. Fleeing from `passive`/`territorial` stays in the current room.
2. **Turn-1 Reading Grace Timer:** In `normal` (`30s`) and `fast` (`10s`) modes, when `trigger === "aggressive"`, Turn 1 applies a **`1.5×` reading grace multiplier** (so `45s` / `15s` on Turn 1, capped reasonably, while Pause-on-Gloss remains active) so learners are never timed out while reading the new room text.
3. **Adjacent Exit Signposting:** Before entering a room with an active `aggressive` enemy, adjacent rooms/exits include subtle diegetic cues (e.g., howling at night near *Eichenring*, spider webs at *Dunkler Stollen*, heavy footsteps before *Glockenkrypta*).
4. **Overleveled Intimidation Rule:** If `state.level >= enemy.targetLevel + 3` and `!enemy.isBoss`, an `aggressive` enemy downgrades to `territorial` (*„Der Nebelwolf knurrt leise, wagt aber bei deiner Stärke keinen sofortigen Angriff.“*), matching the principle that overleveled players control the pace.

---

## 6. Economy & Gear Progression (Approved: A + D Hybrid, No C)

### Complete Gold Sources in Wortwelt MUD v2
Grammar practice (`üben`) stays **100% uncapped** (Option C rejected), while gold also flows from active adventuring:

1. **Grammar Drills (`üben`, Uncapped):**
   - Clara (`dorf`, A2): `baseGold 8g` (`1.5×` at 2-streak, `2×` at 4-streak → **`40–64g`** per 5-question round).
   - Bram (`mine`, A2+/B1): `baseGold 18g` (**`90–144g`** per round + free `Heiltrank` at 3-streak).
   - Helena (`turm`, B1/B1+): `baseGold 35g` (**`175–280g`** per round).
2. **Repeatable Combat Farming:**
   - *Dorf* / *Südwald* respawns (`14–26g`, or `~17–31g` with `+20%` Solo-Mut bonus), plus Veteran rematches (`alter_keiler` / `alpha_nebelwolf` at `~40–45g`), plus *Gewölbe* / *Mine* / *Turm* foes (`22–65g`, `steingolem 200g`).
3. **Anschlagbrett Bounties (Repeatable per Day/Night Phase):**
   - Delivery/patrol contracts (`bounty_mehl 28g`, `bounty_patrol_teich 30g`, `bounty_quellwasser 32g`) and hunt contracts (`bounty_wildschwein 30g`, `bounty_irrlicht 40g`, `bounty_nebelwolf 42g`, plus `bounty_alter_keiler 55g`), all paying XP + bonus consumables.
4. **One-Time NPC Quests & Chests:**
   - Quests (`260g` total: Anneliese `20g`, Otto `25g`, Clara `35g`, Konrad `40g`, Bram `60g`, Anton `80g`) + `tiefschacht` chest (`50g`).

### Pillar A — Sidegrade Weapons + Zone Smithing Upgrades (`data/items.json`, `data/npcs.json`)
- **Sidegrade weapon bases:** Buying early weapons with `üben` gold unlocks **new German combat verbs & tactical styles**, not raw Zone-1 one-shot DPS:
  - `Schwert & Schild`: **`atk 8`** (`0g`, `blocken` / `kontern`)
  - `Zwillingsdolche`: **`atk 9`** (`60g`, `ausweichen` / `vergiften`)
  - `Streithammer`: **`atk 10`** (`110g`, `betäuben` / `zerschmettern`)
  - `Runenstab`: **`atk 10`** (`150g`, `einfrieren` / `entzünden`)
- **Zone-gated power scaling (Konrad's Forge upgrades → `bonusAtk`):** Raw damage upgrades require delving into tougher zones for forging materials:
  - **Tier 1 (*Altes Gewölbe*):** `Eisenerz` / `kellerwaechter` clear → Konrad forges `+2 bonusAtk`.
  - **Tier 2 (*Die alte Mine*):** Existing `glimmererz` quest (`konrads_erz`) → `+3 bonusAtk` (total `+5`).
  - **Tier 3 (*Der Steinturm*):** `Runensplitter` (`bibliothek` / `runenwaechter`) → `+3 bonusAtk` (total `+8`).

### Pillar D — Expensive Inn Rest & Meaningful Gold Sinks (`src/parser.js`, `src/combat.js`, `data/items.json`)
- **Expensive Tavern `ruhen`:** Full HP + full Stamina + poison cure in `taverne` costs **`35g + 5g * (state.level - 1)`** (`35g` L1, `40g` L2, `45g` L3, `50g` L4—roughly one Clara `üben` shift or 1–2 hunts/bounties). If `state.gold < cost`, Greta warmly reminds you of Clara's `üben` stand (1 safe room away), the `Anschlagbrett`, or `bachquelle`—**zero softlock**, real reason to earn gold.
- **Close the `kapelle` free full-heal loophole:** Currently [data/rooms.json](../data/rooms.json) marks `kapelle` as `safeRest: true` (`0g` full heal in [src/parser.js](../src/parser.js)). Change `kapelle` to `safeWait: true` plus a once-per-phase quiet prayer (`+15 HP`, `+1 Stamina`, matching `bachquelle`), making the tavern the sole full-heal/cure service.
- **Defeat recovery nerf (`src/combat.js`):** Reduce defeat respawn from `60%` to **`50%` HP** so losing is never cheaper than preparing or paying for rest.
- **Combat & recovery sinks:** Existing consumables (`Brezel 10g`, `Apfelkuchen 14g`, `Heiltrank 20g`, `Gegengift 25g`) plus optional prep items at Konrad/Otto (`Schleiföl 25g`: `+2 ATK` next fight; `Kräutertee 18g`: `+15 HP, +2 Stamina`), turning `steinmarder`/`alter_dachs`/`wildschwein` attrition into ongoing potion and inn demand.

---

## 7. Systematic Balance Process

### 7.1 Upgrade [scripts/balance_sweep.mjs](../scripts/balance_sweep.mjs) to 4 Personas
Run `100` Monte Carlo trials per cell (`<2s` pure-Node headless runtime) across **4 automated personas**:

1. **`naive_masher`** — Spams `angreifen` only; uses `heiltrank` only at `<25%` HP; ignores telegraphs.
   - **Zone-1 Standard (`steinmarder`, `alter_dachs`, L1–L2):** Must suffer **45–65% average HP loss** (`avgHpLostPct`).
   - **Tactical-Punish Gate (`★`):** At least **≥20% (target 35–45%)** of non-tutorial level-appropriate mobs must defeat `naive_masher` (`win% ≤ 60%`) **or** inflict **`≥65%` HP loss** / require emergency potion use.
   - **Overleveled Gate (`+3` lvl):** `naive_masher` at L4–L5 vs Zone-1 mobs must win **`≥95%`** cleanly.
2. **`cheese_bot`** — Executes dedicated exploit scripts against every mob (`blocken`-only + `kontern`, `lukas` `aggressive` + `lenk ihn ab`/`blocken` turtle, stun-spam).
   - **Anti-Cheese Gate:** No single cheese script may exceed `>85%` win rate across the whole roster; on `★` mobs, `cheese_bot` must have strictly lower win rate or higher turn/HP cost than `tactical_player`.
3. **`tactical_player`** — Reads telegraphs, matches counters, manages stamina, equips zone-appropriate weapon & companion.
   - **Per-Zone Target Bands:**
     - Tutorial (`strohpuppe`, `waldratte`): `95–100%` win, `3–5t`, `10–25%` HP loss.
     - Zone-1 Standard (`steinmarder`, `alter_dachs`, `rotfuchs`): `85–95%` win, `4–6t`, `20–35%` HP loss.
     - Zone-1 Threat (`wildschwein`, `nebelwolf`, `irrlicht`): `75–85%` win, `5–7t`, `35–50%` HP loss.
     - Gewölbe / Mine (`kellerkaefer` → `kristallgeist`): `65–85%` win, `5–9t`, `35–60%` HP loss.
     - Turm / Bosses / Alphas (`runenwaechter`, `steingolem`, `alter_keiler`, `alpha_nebelwolf`): `60–75%` win, `7–11t`, `50–75%` HP loss.
4. **`progression_audit`** — Evaluates worst-case *legal* Zone-1 gear (`Streithammer`/`Runenstab` at flattened `atk 10` unlocked via uncapped `üben` gold) plus gold-earn vs. inn/consumable drain (`ruhen` at `35g+`) to verify neither `üben` gear nor `ruhen` breaks Zone-1 `★` threats.

### 7.2 Telemetry Enrichment & Calibration Report
1. **Extend `combat_end` in [src/combat.js](../src/combat.js):** Add `{ hpLeft, maxHp, hpLostPct, weaponId, companionId, level, potionsUsed, aggroTrigger }` so live plays report exact attrition (`hpLostPct`) and whether the player used cheese/overgeared weapons.
2. **Extend [scripts/analyze_telemetry.py](../scripts/analyze_telemetry.py):** Print a **Calibration Delta** comparing observed live human `win%`, `avgTurns`, `avgHpLostPct`, and `telegraphCounter%` against the spec bands above, flagging any mob where human fights deviate by `>20%` HP loss or `>2` turns.

### 7.3 Repeatable Tuning Cadence
1. **Sweep:** Run `node scripts/balance_sweep.mjs` (must report `0` band/gate violations).
2. **Tune:** Adjust `data/enemies.json`, `data/items.json`, `data/companions.json`, or `src/combat.js` formulas cleanly in small commits.
3. **Verify & Playtest:** Run `headless_test.mjs` + `balance_sweep.mjs` + `ui_smoke_cdp.mjs --telemetry-file /tmp/...`, followed by real human play sessions.
4. **Calibrate:** Run `python3 scripts/analyze_telemetry.py telemetry/events.jsonl` and log deltas in [PLAYTEST_LOG.md](../PLAYTEST_LOG.md).
