import {
  state,
  data,
  loadState,
  saveState,
  resetState,
  saveToSlot,
  loadFromSlot,
  deleteSlot,
  getSlotSummaries,
  exportSaveJson,
  importSaveJson,
  exportAnkiTsv
} from "./state.js";
import { log, showGloss, renderHud, setCommandHandler } from "./ui.js";
import { parseCommand, describeRoom } from "./parser.js";
import {
  syncCombatSpeedTimer,
  resumeCombatTimer,
  stopCombatTimer,
  tickCombatTimer,
  getCombatTimerState
} from "./combat.js";
import { track, exportTelemetryJsonl } from "./telemetry.js";
import { ensureBounties } from "./bounty.js";
import { abortTypingGame } from "./typing_game.js";
import { abortRoleplayGame, handleRoleplayCommand } from "./roleplay_game.js";

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

function formatTimestamp(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return iso;
  }
}

function renderSaveModal() {
  const { auto, slots } = getSlotSummaries();
  const autoEl = document.getElementById("save-auto-summary");
  const listEl = document.getElementById("save-slots-list");
  if (!autoEl || !listEl) return;

  autoEl.innerHTML = "";
  const autoInfo = document.createElement("div");
  autoInfo.className = "slot-info";
  const autoTitle = document.createElement("strong");
  autoTitle.textContent = "Auto-Save (aktuell)";
  const autoSub = document.createElement("small");
  autoSub.textContent = auto
    ? `${auto.meta.roomName} • Level ${auto.meta.level} • ${auto.meta.gold} Gold (${formatTimestamp(auto.savedAt)})`
    : `${data.rooms[state.roomId]?.name || state.roomId} • Level ${state.level} • ${state.gold} Gold`;
  autoInfo.append(autoTitle, autoSub);
  autoEl.appendChild(autoInfo);

  listEl.innerHTML = "";
  for (const slot of slots) {
    const row = document.createElement("div");
    row.className = "slot-row";

    const info = document.createElement("div");
    info.className = "slot-info";
    const title = document.createElement("strong");
    title.textContent = `Slot ${slot.id}`;
    const sub = document.createElement("small");
    sub.textContent = slot.empty
      ? "Leer"
      : `${slot.meta.roomName} • Level ${slot.meta.level} • ${slot.meta.gold} Gold (${formatTimestamp(slot.savedAt)})`;
    info.append(title, sub);

    const actions = document.createElement("div");
    actions.className = "slot-actions";

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "Speichern";
    saveBtn.addEventListener("click", () => {
      const saved = saveToSlot(slot.id);
      if (saved) {
        log(`💾 Spielstand in Slot ${slot.id} gespeichert (${saved.meta.roomName}).`, "log-success");
        renderSaveModal();
      }
    });
    actions.appendChild(saveBtn);

    if (!slot.empty) {
      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "btn-primary";
      loadBtn.textContent = "Fortsetzen";
      loadBtn.addEventListener("click", () => {
        const res = loadFromSlot(slot.id);
        if (res.ok) {
          stopCombatTimer();
          abortTypingGame();
          abortRoleplayGame();
          closeSaveModal();
          document.getElementById("log").innerHTML = "";
          log(`💾 Spielstand aus Slot ${slot.id} fortgesetzt (Level ${res.meta.level}, ${res.meta.gold} Gold).`, "log-success");
          describeRoom(true);
          renderHud();
        }
      });
      actions.appendChild(loadBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-danger";
      delBtn.textContent = "Löschen";
      delBtn.addEventListener("click", () => {
        deleteSlot(slot.id);
        renderSaveModal();
      });
      actions.appendChild(delBtn);
    }

    row.append(info, actions);
    listEl.appendChild(row);
  }
}

function openSaveModal() {
  renderSaveModal();
  document.getElementById("save-modal")?.classList.remove("hidden");
}

function closeSaveModal() {
  document.getElementById("save-modal")?.classList.add("hidden");
}

async function boot() {
  try {
    const [zones, rooms, items, enemies, companions, npcs, grammarDecks, typingDecks, roleplayDecks, dictionary] = await Promise.all([
      loadJson("data/zones.json"),
      loadJson("data/rooms.json"),
      loadJson("data/items.json"),
      loadJson("data/enemies.json"),
      loadJson("data/companions.json"),
      loadJson("data/npcs.json"),
      loadJson("data/grammar_decks.json"),
      loadJson("data/typing_decks.json"),
      loadJson("data/roleplay_decks.json"),
      loadJson("data/dictionary.json")
    ]);
    Object.assign(data, { zones, rooms, items, enemies, companions, npcs, grammarDecks, typingDecks, roleplayDecks, dictionary });
  } catch (err) {
    log("Fehler beim Laden der JSON-Daten. Bitte starte `python3 scripts/dev_server.py` oder `python3 -m http.server 8000`.", "log-danger");
    console.error(err);
    return;
  }

  const loadInfo = loadState();
  ensureBounties();
  setCommandHandler(parseCommand);
  track("session_start", { restored: loadInfo.restored, roomId: state.roomId });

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

  input.addEventListener("input", () => resumeCombatTimer());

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
  document.getElementById("minigame-panel")?.addEventListener("click", (e) => {
    const gw = e.target.closest?.(".gloss-word");
    if (gw && !gw.closest("button")) {
      showGloss(gw.dataset.word);
    }
  });

  const speedSel = document.getElementById("speed-select");
  if (speedSel) {
    speedSel.value = state.combatSpeed || "relaxed";
    speedSel.addEventListener("change", () => {
      state.combatSpeed = speedSel.value;
      saveState();
      syncCombatSpeedTimer();
      log(`⏱️ Kampftempo geändert: ${speedSel.options[speedSel.selectedIndex].text}`, "log-system");
    });
  }

  document.getElementById("btn-save").addEventListener("click", openSaveModal);
  document.getElementById("btn-save-close").addEventListener("click", closeSaveModal);
  document.getElementById("save-modal-backdrop").addEventListener("click", closeSaveModal);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const modal = document.getElementById("save-modal");
    if (modal && !modal.classList.contains("hidden")) {
      closeSaveModal();
    } else if (state.roleplayGame) {
      handleRoleplayCommand("abbrechen");
    }
  });

  document.getElementById("btn-save-export").addEventListener("click", () => {
    const json = exportSaveJson();
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const day = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `wortwelt_save_${day}.json`;
    a.click();
    URL.revokeObjectURL(url);
    log(`💾 Spielstand als JSON exportiert (wortwelt_save_${day}.json).`, "log-success");
  });

  const telemetryBtn = document.getElementById("btn-telemetry-export");
  if (telemetryBtn) {
    telemetryBtn.addEventListener("click", () => {
      const jsonl = exportTelemetryJsonl();
      if (!jsonl) {
        log("Noch keine Telemetrie-Ereignisse aufgezeichnet.", "log-warn");
        return;
      }
      const blob = new Blob([jsonl], { type: "application/x-ndjson;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "wortwelt_telemetry.jsonl";
      a.click();
      URL.revokeObjectURL(url);
      log("📊 Telemetrie-Log exportiert (wortwelt_telemetry.jsonl).", "log-success");
    });
  }

  const fileInput = document.getElementById("save-file-input");
  document.getElementById("btn-save-import").addEventListener("click", () => {
    fileInput.value = "";
    fileInput.click();
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importSaveJson(text);
    if (!res.ok) {
      log(`❌ ${res.error}`, "log-danger");
      return;
    }
    stopCombatTimer();
    abortTypingGame();
    abortRoleplayGame();
    closeSaveModal();
    document.getElementById("log").innerHTML = "";
    log(`💾 Spielstand aus Datei geladen (${res.meta.roomName}, Level ${res.meta.level}, ${res.meta.gold} Gold).`, "log-success");
    describeRoom(true);
    renderHud();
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
    stopCombatTimer();
    abortTypingGame();
    abortRoleplayGame();
    resetState();
    ensureBounties();
    document.getElementById("log").innerHTML = "";
    log("Willkommen zurück in Wortwelt MUD v2!", "log-system");
    describeRoom(true);
    renderHud();
  });

  log("⚔️ Willkommen in Wortwelt MUD v2! Klicke auf jedes deutsche Wort für das Wörterbuch oder tippe `hilfe`.", "log-system");
  if (loadInfo.restored) {
    const roomName = data.rooms[state.roomId]?.name || state.roomId;
    log(`💾 Spielstand fortgesetzt — Level ${state.level}, ${state.gold} Gold, Ort: ${roomName}.`, "log-success");
  }
  describeRoom();
  renderHud();
}

if (typeof window !== "undefined") {
  window.__wortweltDebug = { tickCombatTimer, getCombatTimerState };
}

boot();
