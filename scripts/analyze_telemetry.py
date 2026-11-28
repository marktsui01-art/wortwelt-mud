#!/usr/bin/env python3
"""Summarize a Wortwelt MUD v2 NDJSON telemetry log."""

import json
import pathlib
import sys
from collections import Counter

DEFAULT_LOG = pathlib.Path(__file__).resolve().parent.parent / "telemetry" / "events.jsonl"

# Target spec bands from docs/balance_and_aggro_spec.md Section 7.1
TARGET_BANDS = {
    "strohpuppe":      {"turns": (3.0, 5.0),  "hpLoss": (10.0, 25.0)},
    "waldratte":       {"turns": (3.0, 5.0),  "hpLoss": (10.0, 25.0)},
    "steinmarder":     {"turns": (4.0, 6.0),  "hpLoss": (20.0, 35.0)},
    "alter_dachs":     {"turns": (4.0, 6.0),  "hpLoss": (20.0, 35.0)},
    "rotfuchs":        {"turns": (4.0, 6.0),  "hpLoss": (20.0, 35.0)},
    "wildschwein":     {"turns": (5.0, 7.0),  "hpLoss": (35.0, 50.0)},
    "nebelwolf":       {"turns": (5.0, 7.0),  "hpLoss": (35.0, 50.0)},
    "irrlicht":        {"turns": (5.0, 7.0),  "hpLoss": (35.0, 50.0)},
    "kellerkaefer":    {"turns": (5.0, 9.0),  "hpLoss": (35.0, 60.0)},
    "kellerwaechter":  {"turns": (5.0, 9.0),  "hpLoss": (35.0, 60.0)},
    "hoehlenspinne":   {"turns": (5.0, 9.0),  "hpLoss": (35.0, 60.0)},
    "minen_kobold":    {"turns": (5.0, 9.0),  "hpLoss": (35.0, 60.0)},
    "grubenfledermaus":{"turns": (5.0, 9.0),  "hpLoss": (35.0, 60.0)},
    "minentroll":      {"turns": (5.0, 9.0),  "hpLoss": (35.0, 60.0)},
    "kristallgeist":   {"turns": (5.0, 9.0),  "hpLoss": (35.0, 60.0)},
    "runenwaechter":   {"turns": (7.0, 11.0), "hpLoss": (50.0, 75.0)},
    "steingolem":      {"turns": (7.0, 11.0), "hpLoss": (50.0, 75.0)},
    "alter_keiler":    {"turns": (7.0, 11.0), "hpLoss": (50.0, 75.0)},
    "alpha_nebelwolf": {"turns": (7.0, 11.0), "hpLoss": (50.0, 75.0)},
}


def _is_num(val) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool)


def analyze(path: pathlib.Path) -> dict:
    if not path.exists():
        print(f"No telemetry file found at {path}")
        return {}

    sessions = set()
    rooms = Counter()
    event_types = Counter()
    unknown_cmds = Counter()
    gloss_hits = 0
    gloss_misses = Counter()
    combat_starts = 0
    combat_outcomes = Counter()
    combat_response_ms = []
    combat_timeouts = 0
    combat_weapons = Counter()
    combat_companions = Counter()
    combat_triggers = Counter()
    mg_correct = 0
    mg_wrong = 0
    typing_rounds = 0
    typing_wpms = []
    typing_accs = []
    typing_gold = 0
    typing_pbs = 0
    quests = []
    bounties = []
    time_shifts = 0
    shop_buys = []
    total_spent = 0
    weapon_equips = []
    gold_series = []
    telegraph_checks = 0
    telegraph_hits = 0
    enemy_stats = {}
    inn_rest_count = 0
    inn_rest_cost = 0
    inn_rest_heals = []
    total = 0

    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                ev = json.loads(line)
            except json.JSONDecodeError:
                continue
            total += 1
            if ev.get("sessionId"):
                sessions.add(ev["sessionId"])
            if _is_num(ev.get("gold")):
                gold_series.append(int(ev["gold"]))
            etype = ev.get("type", "unknown")
            event_types[etype] += 1
            d = ev.get("data") if isinstance(ev.get("data"), dict) else {}

            if etype == "room_enter":
                rooms[d.get("to") or ev.get("roomId")] += 1
            elif etype == "command" and d.get("unknown"):
                unknown_cmds[d.get("raw") or ""] += 1
            elif etype == "gloss_lookup":
                if d.get("hit"):
                    gloss_hits += 1
                else:
                    gloss_misses[(d.get("word") or "").lower()] += 1
            elif etype == "combat_start":
                combat_starts += 1
            elif etype == "combat_action":
                if d.get("timedOut"):
                    combat_timeouts += 1
                if _is_num(d.get("responseMs")):
                    combat_response_ms.append(d["responseMs"])
                if d.get("hadTelegraph"):
                    telegraph_checks += 1
                    if d.get("countered"):
                        telegraph_hits += 1
            elif etype == "combat_end":
                outcome = str(d.get("outcome") or "unknown")
                combat_outcomes[outcome] += 1
                eid = str(d.get("enemyId") or "unknown")
                st = enemy_stats.setdefault(
                    eid,
                    {"win": 0, "defeat": 0, "flee": 0, "turns": [], "hpLeft": [], "maxHp": [], "hpLostPct": []},
                )
                st[outcome] = st.get(outcome, 0) + 1
                if _is_num(d.get("turns")):
                    st["turns"].append(float(d["turns"]))
                if _is_num(d.get("hpLeft")):
                    st["hpLeft"].append(float(d["hpLeft"]))
                if _is_num(d.get("maxHp")):
                    st["maxHp"].append(float(d["maxHp"]))
                if _is_num(d.get("hpLostPct")):
                    st["hpLostPct"].append(float(d["hpLostPct"]))
                if d.get("weaponId") is not None:
                    combat_weapons[str(d["weaponId"])] += 1
                if "companionId" in d:
                    combat_companions[str(d["companionId"] or "solo")] += 1
                if d.get("aggroTrigger") is not None:
                    combat_triggers[str(d["aggroTrigger"])] += 1
            elif etype == "minigame_answer":
                if d.get("correct"):
                    mg_correct += 1
                else:
                    mg_wrong += 1
            elif etype == "typing_complete":
                typing_rounds += 1
                if _is_num(d.get("wpm")):
                    typing_wpms.append(float(d["wpm"]))
                if _is_num(d.get("accuracy")):
                    typing_accs.append(float(d["accuracy"]))
                if _is_num(d.get("gold")):
                    typing_gold += int(d["gold"])
                if d.get("personalBest"):
                    typing_pbs += 1
            elif etype == "quest_update":
                quests.append(f"{d.get('questId')}:{d.get('status')}")
            elif etype == "bounty_update":
                bounties.append(f"{d.get('bountyId')}:{d.get('status')}")
            elif etype == "time_shift":
                time_shifts += 1
            elif etype == "shop_buy":
                price = d.get("price")
                p_num = int(price) if _is_num(price) else 0
                total_spent += p_num
                shop_buys.append(f"{d.get('itemId')}({p_num}g)")
            elif etype == "weapon_equip":
                weapon_equips.append(f"{d.get('fromWeaponId')}->{d.get('weaponId')}")
            elif etype == "inn_rest":
                inn_rest_count += 1
                if _is_num(d.get("cost")):
                    inn_rest_cost += int(d["cost"])
                if _is_num(d.get("hpHealed")):
                    inn_rest_heals.append(float(d["hpHealed"]))

    avg_ms = round(sum(combat_response_ms) / len(combat_response_ms)) if combat_response_ms else 0
    gold_summary = (
        f"{gold_series[0]} -> max {max(gold_series)} -> {gold_series[-1]}"
        if gold_series
        else "n/a"
    )
    counter_pct = f"{round((telegraph_hits / telegraph_checks) * 100)}%" if telegraph_checks else "n/a"
    avg_inn_heal = f"{(sum(inn_rest_heals) / len(inn_rest_heals)):.1f}" if inn_rest_heals else "0.0"
    avg_typing_wpm = round(sum(typing_wpms) / len(typing_wpms), 1) if typing_wpms else 0.0
    best_typing_wpm = int(max(typing_wpms)) if typing_wpms else 0
    avg_typing_acc = round(sum(typing_accs) / len(typing_accs), 1) if typing_accs else None
    avg_typing_acc_str = f"{avg_typing_acc:.1f}%" if avg_typing_acc is not None else "n/a"

    print(f"=== Telemetry Summary ({path.name}) ===")
    print(f"Events: {total} | Sessions: {len(sessions)} | Unique rooms entered: {len(rooms)}")
    print(f"Time shifts: {time_shifts}")
    print(f"Combat: starts={combat_starts}, outcomes={dict(combat_outcomes)}, timeouts={combat_timeouts}, avgResponseMs={avg_ms}, telegraphCounter={telegraph_hits}/{telegraph_checks} ({counter_pct})")
    if combat_weapons or combat_companions or combat_triggers:
        print(f"Combat loadouts: weapons={dict(combat_weapons)}, companions={dict(combat_companions)}, triggers={dict(combat_triggers)}")
    if enemy_stats:
        per_enemy = {}
        for k, v in enemy_stats.items():
            if not v["turns"]:
                continue
            avg_t = sum(v["turns"]) / len(v["turns"])
            loss_str = f", avgHpLost={(sum(v['hpLostPct']) / len(v['hpLostPct'])):.1f}%" if v["hpLostPct"] else ""
            per_enemy[k] = f"w={v['win']}/d={v['defeat']}/f={v['flee']}, avgT={avg_t:.1f}{loss_str}"
        print(f"Combat per enemy: {per_enemy}")
    print(f"Economy: gold=[{gold_summary}], spent={total_spent}g, buys={shop_buys}, equips={weapon_equips}")
    print(f"Inn rests: count={inn_rest_count}, totalCost={inn_rest_cost}g, avgHpHealed={avg_inn_heal}")
    print(f"Minigame answers: correct={mg_correct}, wrong={mg_wrong}")
    print(f"Typing rounds: rounds={typing_rounds}, avgWpm={avg_typing_wpm:.1f}, bestWpm={best_typing_wpm}, avgAccuracy={avg_typing_acc_str}, totalGold={typing_gold}g, personalBests={typing_pbs}")
    print(f"Gloss lookups: hits={gloss_hits}, misses={sum(gloss_misses.values())} -> top misses: {gloss_misses.most_common(15)}")
    print(f"Unknown commands ({sum(unknown_cmds.values())}): {unknown_cmds.most_common(15)}")
    print(f"Quests: {quests}")
    print(f"Bounties: {bounties}")

    print("\n=== Calibration Delta (Observed vs Target Spec Bands) ===")
    if not enemy_stats:
        print("No combat_end records to calibrate.")
    else:
        flagged = 0
        for eid, st in sorted(enemy_stats.items()):
            band = TARGET_BANDS.get(eid)
            obs_t = (sum(st["turns"]) / len(st["turns"])) if st["turns"] else None
            obs_loss = (sum(st["hpLostPct"]) / len(st["hpLostPct"])) if st["hpLostPct"] else None
            if not band:
                obs_t_str = f"{obs_t:.1f}t" if obs_t is not None else "n/a"
                obs_loss_str = "n/a" if obs_loss is None else f"{obs_loss:.1f}%"
                print(f"  {eid.ljust(17)} | avgT={obs_t_str} | avgHpLost={obs_loss_str} | NO SPEC BAND")
                continue
            t_min, t_max = band["turns"]
            h_min, h_max = band["hpLoss"]
            t_delta = 0.0
            if obs_t is not None:
                if obs_t > t_max:
                    t_delta = obs_t - t_max
                elif obs_t < t_min:
                    t_delta = obs_t - t_min
            h_delta = 0.0
            if obs_loss is not None:
                if obs_loss > h_max:
                    h_delta = obs_loss - h_max
                elif obs_loss < h_min:
                    h_delta = obs_loss - h_min
            flags = []
            if abs(t_delta) > 2.0:
                flags.append(f"turns {t_delta:+.1f}t")
            if obs_loss is not None and abs(h_delta) > 20.0:
                flags.append(f"hpLoss {h_delta:+.1f}%")
            if flags:
                flagged += 1
            t_str = f"{obs_t:.1f}t" if obs_t is not None else "n/a"
            h_str = f"{obs_loss:.1f}%" if obs_loss is not None else "n/a (legacy)"
            status = f"FLAG ({', '.join(flags)})" if flags else "OK"
            print(f"  {eid.ljust(17)} | obs={t_str} vs [{t_min:.0f}-{t_max:.0f}t] | hpLost={h_str} vs [{h_min:.0f}-{h_max:.0f}%] | {status}")
        print(f"Calibration flags (>2t or >20% HP loss): {flagged}")

    return {
        "total": total,
        "rooms": len(rooms),
        "unknown": unknown_cmds.most_common(15),
        "glossMisses": gloss_misses.most_common(15),
        "innRests": {"count": inn_rest_count, "totalCost": inn_rest_cost, "avgHpHealed": avg_inn_heal},
        "typing": {
            "rounds": typing_rounds,
            "avgWpm": avg_typing_wpm,
            "bestWpm": best_typing_wpm,
            "avgAccuracy": avg_typing_acc,
            "totalGold": typing_gold,
            "personalBests": typing_pbs,
        },
    }


if __name__ == "__main__":
    target = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_LOG
    analyze(target)
