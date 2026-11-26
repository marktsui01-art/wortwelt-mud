import { state, data, loadState, saveState, resetState, exportAnkiTsv } from "./state.js";
import { log, showGloss, renderHud, setCommandHandler } from "./ui.js";
import { parseCommand, describeRoom } from "./parser.js";

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

async function boot() {
  try {
    const [zones, rooms, items, enemies, companions, npcs, grammarDecks, dictionary] = await Promise.all([
      loadJson("data/zones.json"),
      loadJson("data/rooms.json"),
      loadJson("data/items.json"),
      loadJson("data/enemies.json"),
      loadJson("data/companions.json"),
      loadJson("data/npcs.json"),
      loadJson("data/grammar_decks.json"),
      loadJson("data/dictionary.json")
    ]);
    Object.assign(data, { zones, rooms, items, enemies, companions, npcs, grammarDecks, dictionary });
  } catch (err) {
    log("Fehler beim Laden der JSON-Daten. Bitte starte einen lokalen HTTP-Server (z.B. `python3 -m http.server 8000`).", "log-danger");
    console.error(err);
    return;
  }

  loadState();
  setCommandHandler(parseCommand);

  const form = document.getElementById("cmd-form");
  const input = document.getElementById("cmd-input");
  const cmdHistory = [];
  let historyIdx = -1;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = input.value;
    input.value = "";
    if (val.trim()) {
      cmdHistory.push(val.trim());
      if (cmdHistory.length > 50) cmdHistory.shift();
      historyIdx = cmdHistory.length;
    }
    parseCommand(val);
  });

  input.addEventListener("keydown", (e) => {
    if (!cmdHistory.length) return;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (historyIdx > 0) historyIdx -= 1;
      input.value = cmdHistory[historyIdx] || "";
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIdx < cmdHistory.length - 1) {
        historyIdx += 1;
        input.value = cmdHistory[historyIdx] || "";
      } else {
        historyIdx = cmdHistory.length;
        input.value = "";
      }
    }
  });

  document.getElementById("log").addEventListener("click", (e) => {
    if (e.target.classList.contains("gloss-word")) {
      showGloss(e.target.dataset.word);
    }
  });

  document.getElementById("btn-immersion").addEventListener("click", () => {
    state.immersionMode = !state.immersionMode;
    saveState();
    renderHud();
  });

  document.getElementById("btn-anki").addEventListener("click", () => {
    const tsv = exportAnkiTsv();
    if (!tsv) {
      log("Dein Vokabelbuch ist noch leer. Klicke zuerst auf Wörter im Text!", "log-warn");
      return;
    }
    const blob = new Blob([tsv], { type: "text/tab-separated-values;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "wortwelt_vokabelbuch.tsv";
    a.click();
    URL.revokeObjectURL(url);
    log("Anki TSV wurde exportiert (wortwelt_vokabelbuch.tsv).", "log-success");
  });

  document.getElementById("btn-reset").addEventListener("click", () => {
    if (!confirm("Spielstand wirklich zurücksetzen?")) return;
    resetState();
    document.getElementById("log").innerHTML = "";
    log("Willkommen zurück in Wortwelt MUD v2!", "log-system");
    describeRoom();
    renderHud();
  });

  log("⚔️ Willkommen in Wortwelt MUD v2! Klicke auf jedes deutsche Wort für das Wörterbuch oder tippe `hilfe`.", "log-system");
  describeRoom();
  renderHud();
}

boot();
