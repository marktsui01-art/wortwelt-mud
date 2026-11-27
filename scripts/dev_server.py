#!/usr/bin/env python3
"""Zero-dependency development HTTP server with near-realtime telemetry ingestion."""

import argparse
import http.server
import json
import os
import pathlib
import socketserver
import threading
from collections import Counter

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent
TELEMETRY_DIR = ROOT_DIR / "telemetry"
TELEMETRY_FILE = TELEMETRY_DIR / "events.jsonl"
WRITE_LOCK = threading.Lock()


def summarize_events(path: pathlib.Path) -> dict:
    if not path.exists():
        return {
            "totalEvents": 0,
            "sessions": 0,
            "roomsVisited": [],
            "unknownCommands": [],
            "glossMisses": [],
            "combat": {"starts": 0, "wins": 0, "flees": 0, "defeats": 0, "timeouts": 0},
        }
    sessions = set()
    rooms = set()
    unknown_cmds = Counter()
    gloss_misses = Counter()
    combat = {"starts": 0, "wins": 0, "flees": 0, "defeats": 0, "timeouts": 0}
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
            if ev.get("roomId"):
                rooms.add(ev["roomId"])
            etype = ev.get("type")
            d = ev.get("data") if isinstance(ev.get("data"), dict) else {}
            if etype == "command" and d.get("unknown"):
                unknown_cmds[d.get("raw") or ""] += 1
            elif etype == "gloss_lookup" and not d.get("hit"):
                gloss_misses[(d.get("word") or "").lower()] += 1
            elif etype == "combat_start":
                combat["starts"] += 1
            elif etype == "combat_action" and d.get("timedOut"):
                combat["timeouts"] += 1
            elif etype == "combat_end":
                outcome = d.get("outcome")
                if outcome == "win":
                    combat["wins"] += 1
                elif outcome == "flee":
                    combat["flees"] += 1
                elif outcome == "defeat":
                    combat["defeats"] += 1

    return {
        "totalEvents": total,
        "sessions": len(sessions),
        "roomsVisited": sorted(rooms),
        "unknownCommands": unknown_cmds.most_common(15),
        "glossMisses": gloss_misses.most_common(20),
        "combat": combat,
    }


class MudDevHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self):
        # Prevent stale ES module caching during live playtests
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path.split("?")[0] == "/api/telemetry/summary":
            with WRITE_LOCK:
                summary = summarize_events(TELEMETRY_FILE)
            body = json.dumps(summary, ensure_ascii=False, indent=2).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):
        if self.path.split("?")[0] != "/api/telemetry":
            self.send_error(404, "Not Found")
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception:
            self.send_error(400, "Invalid JSON")
            return

        events = payload.get("events") if isinstance(payload, dict) else payload
        if not isinstance(events, list):
            events = [payload]

        TELEMETRY_DIR.mkdir(parents=True, exist_ok=True)
        with WRITE_LOCK:
            with TELEMETRY_FILE.open("a", encoding="utf-8") as fh:
                for ev in events:
                    fh.write(json.dumps(ev, ensure_ascii=False) + "\n")

        self.send_response(204)
        self.end_headers()

    def log_message(self, format, *args):
        # Keep daemon logs compact
        if "/api/telemetry" in (args[0] if args else ""):
            return
        super().log_message(format, *args)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def main():
    global TELEMETRY_DIR, TELEMETRY_FILE
    parser = argparse.ArgumentParser(description="Wortwelt MUD v2 dev server with telemetry")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--telemetry-file", default=str(TELEMETRY_FILE))
    args = parser.parse_args()

    TELEMETRY_FILE = pathlib.Path(args.telemetry_file).resolve()
    TELEMETRY_DIR = TELEMETRY_FILE.parent

    os.chdir(ROOT_DIR)
    server = ThreadingHTTPServer((args.bind, args.port), MudDevHandler)
    print(f"Serving Wortwelt MUD v2 on http://{args.bind}:{args.port} (telemetry -> {TELEMETRY_FILE})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
