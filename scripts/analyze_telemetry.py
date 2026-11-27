#!/usr/bin/env python3
"""Summarize a Wortwelt MUD v2 NDJSON telemetry log."""

import json
import pathlib
import sys
from collections import Counter

DEFAULT_LOG = pathlib.Path(__file__).resolve().parent.parent / "telemetry" / "events.jsonl"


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
    mg_correct = 0
    mg_wrong = 0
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
            if isinstance(ev.get("gold"), (int, float)) and not isinstance(ev.get("gold"), bool):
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
                if isinstance(d.get("responseMs"), (int, float)) and not isinstance(d.get("responseMs"), bool):
                    combat_response_ms.append(d["responseMs"])
                if d.get("hadTelegraph"):
                    telegraph_checks += 1
                    if d.get("countered"):
                        telegraph_hits += 1
            elif etype == "combat_end":
                outcome = d.get("outcome", "unknown")
                combat_outcomes[outcome] += 1
                eid = d.get("enemyId", "unknown")
                st = enemy_stats.setdefault(eid, {"win": 0, "defeat": 0, "flee": 0, "turns": []})
                st[outcome] = st.get(outcome, 0) + 1
                if isinstance(d.get("turns"), (int, float)) and not isinstance(d.get("turns"), bool):
                    st["turns"].append(d["turns"])
            elif etype == "minigame_answer":
                if d.get("correct"):
                    mg_correct += 1
                else:
                    mg_wrong += 1
            elif etype == "quest_update":
                quests.append(f"{d.get('questId')}:{d.get('status')}")
            elif etype == "bounty_update":
                bounties.append(f"{d.get('bountyId')}:{d.get('status')}")
            elif etype == "time_shift":
                time_shifts += 1
            elif etype == "shop_buy":
                price = d.get("price")
                p_num = int(price) if isinstance(price, (int, float)) and not isinstance(price, bool) else 0
                total_spent += p_num
                shop_buys.append(f"{d.get('itemId')}({p_num}g)")
            elif etype == "weapon_equip":
                weapon_equips.append(f"{d.get('fromWeaponId')}->{d.get('weaponId')}")

    avg_ms = round(sum(combat_response_ms) / len(combat_response_ms)) if combat_response_ms else 0
    gold_summary = (
        f"{gold_series[0]} -> max {max(gold_series)} -> {gold_series[-1]}"
        if gold_series
        else "n/a"
    )
    counter_pct = f"{round((telegraph_hits / telegraph_checks) * 100)}%" if telegraph_checks else "n/a"
    print(f"=== Telemetry Summary ({path.name}) ===")
    print(f"Events: {total} | Sessions: {len(sessions)} | Unique rooms entered: {len(rooms)}")
    print(f"Time shifts: {time_shifts}")
    print(f"Combat: starts={combat_starts}, outcomes={dict(combat_outcomes)}, timeouts={combat_timeouts}, avgResponseMs={avg_ms}, telegraphCounter={telegraph_hits}/{telegraph_checks} ({counter_pct})")
    if enemy_stats:
        per_enemy = {
            k: f"w={v['win']}/d={v['defeat']}/f={v['flee']}, avgT={(sum(v['turns'])/len(v['turns'])):.1f}"
            for k, v in enemy_stats.items() if v["turns"]
        }
        print(f"Combat per enemy: {per_enemy}")
    print(f"Economy: gold=[{gold_summary}], spent={total_spent}g, buys={shop_buys}, equips={weapon_equips}")
    print(f"Minigame answers: correct={mg_correct}, wrong={mg_wrong}")
    print(f"Gloss lookups: hits={gloss_hits}, misses={sum(gloss_misses.values())} -> top misses: {gloss_misses.most_common(15)}")
    print(f"Unknown commands ({sum(unknown_cmds.values())}): {unknown_cmds.most_common(15)}")
    print(f"Quests: {quests}")
    print(f"Bounties: {bounties}")
    return {"total": total, "rooms": len(rooms), "unknown": unknown_cmds.most_common(15), "glossMisses": gloss_misses.most_common(15)}


if __name__ == "__main__":
    target = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_LOG
    analyze(target)
