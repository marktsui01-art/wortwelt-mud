import fs from "node:fs";
import path from "node:path";
import { initGame } from "./headless_loader.mjs";

function parseArgs(argv) {
  const opts = {
    session: null,
    telemetry: null,
    isNew: false,
    immersion: false,
    glosses: [],
    cmds: []
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--session") opts.session = argv[++i];
    else if (a === "--telemetry") opts.telemetry = argv[++i];
    else if (a === "--new") opts.isNew = true;
    else if (a === "--immersion") opts.immersion = true;
    else if (a === "--gloss") opts.glosses.push(argv[++i]);
    else if (a === "--cmd") opts.cmds.push(argv[++i]);
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.session) {
  console.error("Usage: node scripts/cli_play.mjs --session <file> [--telemetry <jsonl>] [--new] [--immersion] [--gloss <word>] [--cmd <cmd>]");
  process.exit(1);
}

const outputLines = [];
const sessionExists = fs.existsSync(opts.session);
const game = initGame({
  reset: opts.isNew || !sessionExists,
  clockMode: "manual",
  onLog: (text) => outputLines.push(text)
});

if (!opts.isNew && sessionExists) {
  const saved = JSON.parse(fs.readFileSync(opts.session, "utf8"));
  game.stateMod.hydrateState(saved, { preserveRuntime: true });
  game.bountyMod.ensureBounties();
}

if (opts.immersion) {
  game.state.immersionMode = true;
}

const startTelIdx = game.getTelemetryEvents().length;

if (opts.isNew || !sessionExists) {
  game.telemetryMod.track("session_start", { restored: false, roomId: game.state.roomId });
  game.describeRoom(true);
}

for (const word of opts.glosses) {
  const entry = game.showGloss(word);
  if (entry) {
    outputLines.push(`📖 Wörterbuch [${entry.lemma}]: ${entry.en} — ${entry.simpleDe}`);
  } else {
    outputLines.push(`📖 Wörterbuch [${word}]: Kein Eintrag im lokalen Wörterbuch.`);
  }
}

for (const cmd of opts.cmds) {
  game.parseCommand(cmd);
}

fs.mkdirSync(path.dirname(path.resolve(opts.session)), { recursive: true });
fs.writeFileSync(opts.session, JSON.stringify(game.state, null, 2));

if (opts.telemetry) {
  const newEvents = game.getTelemetryEvents().slice(startTelIdx);
  if (newEvents.length) {
    fs.mkdirSync(path.dirname(path.resolve(opts.telemetry)), { recursive: true });
    fs.appendFileSync(opts.telemetry, newEvents.map((e) => JSON.stringify(e)).join("\n") + "\n");
  }
}

const s = game.state;
const room = game.data.rooms[s.roomId];
const zone = game.data.zones[room?.zone];
const weapon = game.data.items[s.weaponId];
const comp = s.companionId ? game.data.companions[s.companionId]?.name : "keiner";
const timeLabel = s.world.timeOfDay === "nacht" ? `🌙 Nacht ${s.world.dayCount}` : `☀️ Tag ${s.world.dayCount}`;

const invCounts = {};
for (const id of s.inventory) {
  const name = game.data.items[id]?.name || id;
  invCounts[name] = (invCounts[name] || 0) + 1;
}
const invStr = Object.entries(invCounts).map(([k, v]) => (v > 1 ? `${k} x${v}` : k)).join(", ") || "leer";

console.log(`[${timeLabel} | ${zone?.name || ""}] ${room?.name || "Unbekannt"}`);
console.log(`HP: ${s.hp}/${s.maxHp} | Ausdauer: ${s.stamina}/${s.maxStamina} | Level ${s.level} | Gold: ${s.gold} | Waffe: ${weapon?.name} | Begleiter: ${comp}`);
console.log(`Tasche: ${invStr}`);
console.log("---");
console.log(outputLines.join("\n"));
