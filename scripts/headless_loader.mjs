import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as stateMod from "../src/state.js";
import * as uiMod from "../src/ui.js";
import * as parserMod from "../src/parser.js";
import * as combatMod from "../src/combat.js";
import * as bountyMod from "../src/bounty.js";
import * as telemetryMod from "../src/telemetry.js";
import * as minigameMod from "../src/minigame.js";
import * as typingMod from "../src/typing_game.js";
import * as roleplayMod from "../src/roleplay_game.js";
import * as srsMod from "../src/srs.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT_DIR, "data");

let dataLoaded = false;

export function loadAllData() {
  if (dataLoaded) return stateMod.data;
  const readJson = (file) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8"));
  Object.assign(stateMod.data, {
    zones: readJson("zones.json"),
    rooms: readJson("rooms.json"),
    items: readJson("items.json"),
    enemies: readJson("enemies.json"),
    companions: readJson("companions.json"),
    npcs: readJson("npcs.json"),
    grammarDecks: readJson("grammar_decks.json"),
    typingDecks: readJson("typing_decks.json"),
    roleplayDecks: readJson("roleplay_decks.json"),
    dictionary: readJson("dictionary.json")
  });
  dataLoaded = true;
  return stateMod.data;
}

export function initGame({ reset = true, onLog = null, clockMode = "manual" } = {}) {
  loadAllData();
  combatMod.stopCombatTimer();
  combatMod.setCombatClockMode(clockMode);

  if (reset) {
    stateMod.clearMemoryStorage();
    stateMod.resetState();
    telemetryMod.clearTelemetry();
  }

  bountyMod.ensureBounties();
  uiMod.setCommandHandler(parserMod.parseCommand);
  uiMod.setLogSink(onLog);

  return {
    get state() {
      return stateMod.state;
    },
    data: stateMod.data,
    stateMod,
    uiMod,
    parserMod,
    combatMod,
    bountyMod,
    telemetryMod,
    minigameMod,
    typingMod,
    roleplayMod,
    srsMod,
    startTypingGame: typingMod.startTypingGame,
    handleTypingCommand: typingMod.handleTypingCommand,
    matchTypingInput: typingMod.matchTypingInput,
    startRoleplayGame: roleplayMod.startRoleplayGame,
    handleRoleplayCommand: roleplayMod.handleRoleplayCommand,
    parseCommand: parserMod.parseCommand,
    describeRoom: parserMod.describeRoom,
    showGloss: uiMod.showGloss,
    lookupWord: uiMod.lookupWord,
    startCombat: combatMod.startCombat,
    getCombatTimerState: combatMod.getCombatTimerState,
    tickCombatTimer: combatMod.tickCombatTimer,
    exportSaveJson: stateMod.exportSaveJson,
    importSaveJson: stateMod.importSaveJson,
    exportAnkiTsv: stateMod.exportAnkiTsv,
    getTelemetryEvents: telemetryMod.getTelemetryEvents
  };
}
