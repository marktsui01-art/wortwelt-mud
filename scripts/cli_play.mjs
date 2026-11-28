import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initGame } from "./headless_loader.mjs";

const CHECKPOINTS_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "checkpoints.json");

function loadCheckpoints() {
  return JSON.parse(fs.readFileSync(CHECKPOINTS_PATH, "utf8"));
}

function parseArgs(argv) {
  const opts = {
    session: null,
    telemetry: null,
    checkpoint: null,
    listCheckpoints: false,
    isNew: false,
    immersion: false,
    glosses: [],
    cmds: []
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--session") opts.session = argv[++i];
    else if (a === "--telemetry") opts.telemetry = argv[++i];
    else if (a === "--checkpoint") opts.checkpoint = argv[++i];
    else if (a === "--list-checkpoints") opts.listCheckpoints = true;
    else if (a === "--new") opts.isNew = true;
    else if (a === "--immersion") opts.immersion = true;
    else if (a === "--gloss") opts.glosses.push(argv[++i]);
    else if (a === "--cmd") opts.cmds.push(argv[++i]);
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
const checkpoints = loadCheckpoints();

if (opts.listCheckpoints) {
  console.log("=== Available Sector Checkpoints ===");
  for (const cp of Object.values(checkpoints)) {
    console.log(`- ${cp.id.padEnd(18)} | ${cp.label} — ${cp.desc}`);
  }
  process.exit(0);
}

if (!opts.session) {
  console.error("Usage: node scripts/cli_play.mjs --session <file> [--checkpoint <id>] [--list-checkpoints] [--telemetry <jsonl>] [--new] [--immersion] [--gloss <word>] [--cmd <cmd>]");
  process.exit(1);
}

const outputLines = [];
const sessionExists = fs.existsSync(opts.session);
const startingFresh = opts.isNew || !sessionExists;
const game = initGame({
  reset: startingFresh,
  clockMode: "manual",
  onLog: (text) => outputLines.push(text)
});

if (startingFresh && opts.checkpoint) {
  const cp = checkpoints[opts.checkpoint];
  if (!cp) {
    console.error(`Unknown checkpoint "${opts.checkpoint}". Valid checkpoints: ${Object.keys(checkpoints).join(", ")}`);
    process.exit(1);
  }
  game.stateMod.hydrateState(cp.state, { preserveRuntime: false });
  game.bountyMod.ensureBounties();
} else if (!startingFresh) {
  const saved = JSON.parse(fs.readFileSync(opts.session, "utf8"));
  game.stateMod.hydrateState(saved, { preserveRuntime: true });
  game.bountyMod.ensureBounties();
}

if (opts.immersion) {
  game.state.immersionMode = true;
}

const startTelIdx = game.getTelemetryEvents().length;

if (startingFresh) {
  game.telemetryMod.track("session_start", {
    restored: false,
    checkpoint: opts.checkpoint || null,
    roomId: game.state.roomId
  });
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
const bonusTag = s.bonusAtk > 0 ? ` (+${s.bonusAtk})` : "";

console.log(`[${timeLabel} | ${zone?.name || ""}] ${room?.name || "Unbekannt"}`);
console.log(`HP: ${s.hp}/${s.maxHp} | Ausdauer: ${s.stamina}/${s.maxStamina} | Level ${s.level} | Gold: ${s.gold} | Waffe: ${weapon?.name}${bonusTag} | Begleiter: ${comp}`);
console.log(`Tasche: ${invStr}`);
console.log("---");
console.log(outputLines.join("\n"));

if (s.minigame?.queue?.length) {
  const q = s.minigame.queue[0];
  console.log("\n[ÜBUNG AKTIV]");
  console.log(`Frage: ${q.prompt}`);
  console.log(q.options.map((opt, idx) => `[${idx + 1}] ${opt}`).join("  |  "));
}
if (s.typingGame?.queue && s.typingGame.index < s.typingGame.queue.length) {
  const p = s.typingGame.queue[s.typingGame.index];
  console.log(`\n[ABSCHREIBEN AKTIV — Satz ${s.typingGame.index + 1}/${s.typingGame.queue.length}]`);
  console.log(`Satz: ${p.text}`);
  console.log(`Bedeutung: ${p.en}`);
}
if (s.roleplayGame?.turns && s.roleplayGame.index < s.roleplayGame.turns.length) {
  const rp = s.roleplayGame;
  const t = rp.turns[rp.index];
  console.log(`\n[ROLLENSPIEL AKTIV — ${rp.title} (${rp.cefr}) • Zug ${rp.index + 1}/${rp.turns.length} • Stimmung ${rp.mood}/${rp.maxMood}]`);
  console.log(`${rp.npcName}: „${t.npcLine}“`);
  if (t.kind === "choice") {
    console.log(t.options.map((opt, idx) => `[${idx + 1}] ${opt.text}`).join("\n"));
  } else {
    console.log(`Vorlage: ${t.template}`);
    console.log(`Hinweis: ${t.hint}`);
  }
}
