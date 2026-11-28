import { state, data, saveState, foldUmlauts } from "./state.js";
import { log, renderHud } from "./ui.js";
import { track } from "./telemetry.js";
import { selectSrsQueue, recordSrsReview, getCardStatus, getDeckSrsStats } from "./srs.js";

const panel = () => document.getElementById("minigame-panel");

export function startMinigame(zoneId) {
  if (state.combat || state.minigame || state.typingGame || state.roleplayGame) {
    log("Beende zuerst den laufenden Kampf oder die aktuelle Übung.", "log-warn");
    return;
  }
  const deck = data.grammarDecks[zoneId];
  const zone = data.zones[zoneId];
  if (!deck || !zone) return;

  const sel = selectSrsQueue(deck, { count: 5, maxDue: 3, preferDistinctTopics: true });
  const stats = getDeckSrsStats(deck);
  state.minigame = {
    zoneId,
    zoneName: zone.name,
    cefr: zone.cefr,
    baseGold: zone.baseGold,
    queue: sel.queue,
    missedIds: [],
    streak: 0,
    totalGold: 0,
    answered: 0
  };
  log(
    `📚 Übung gestartet in ${zone.name} (${zone.cefr}): ${sel.dueCount} Wiederholungen, ${sel.newCount} neue Fragen • Fortschritt: ${stats.mastered}/${stats.total} gemeistert. (1–3 oder klicken, 'abbrechen' zum Beenden)`,
    "log-system"
  );
  renderMinigame();
  renderHud();
}

export function handleMinigameCommand(rawInput) {
  const mg = state.minigame;
  if (!mg || mg.queue.length === 0) return false;
  const cmd = foldUmlauts(rawInput);

  if (["abbrechen", "stopp", "ende", "quit", "exit"].includes(cmd)) {
    finishMinigame(true);
    return true;
  }

  const q = mg.queue[0];
  if (/^[1-9]$/.test(cmd)) {
    const idx = parseInt(cmd, 10) - 1;
    if (idx >= 0 && idx < q.options.length) {
      submitAnswer(q.options[idx]);
      return true;
    }
  }

  const matched = q.options.find((opt) => foldUmlauts(opt) === cmd);
  if (matched) {
    submitAnswer(matched);
    return true;
  }

  log(`Du bist gerade in einer Übung. Wähle 1–${q.options.length} (oder klicke auf eine Antwort) oder tippe 'abbrechen'.`, "log-warn");
  return true;
}

function renderMinigame() {
  const mg = state.minigame;
  if (!mg || mg.queue.length === 0) {
    finishMinigame();
    return;
  }
  if (typeof document === "undefined") return;
  const el = panel();
  if (!el) return;

  const q = mg.queue[0];
  const mult = mg.streak >= 4 ? 2 : mg.streak >= 2 ? 1.5 : 1;
  const status = getCardStatus(q.id);
  const statusLabel =
    status === "new" ? "🆕 Neu" : status === "scheduled" ? "⚡ Festigung" : "🔁 Wiederholung";
  const topicTag = q.topic ? `[${q.topic}] ` : "";

  el.classList.remove("hidden");
  el.innerHTML = "";

  const header = document.createElement("div");
  header.className = "mg-header";
  header.innerHTML = `<span>${mg.zoneName} (${mg.cefr}) • ${statusLabel} • Übrige Fragen: ${mg.queue.length}</span><span>Serie: ${mg.streak} (×${mult}) • Verdient: ${mg.totalGold} Gold</span>`;
  el.appendChild(header);

  const promptEl = document.createElement("div");
  promptEl.className = "mg-prompt";
  promptEl.textContent = `${topicTag}${q.prompt}`;
  el.appendChild(promptEl);

  const optBox = document.createElement("div");
  optBox.className = "mg-options";
  q.options.forEach((opt, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = `[${idx + 1}] ${opt}`;
    btn.addEventListener("click", () => submitAnswer(opt));
    optBox.appendChild(btn);
  });

  const quitBtn = document.createElement("button");
  quitBtn.type = "button";
  quitBtn.textContent = "Abbrechen";
  quitBtn.style.marginLeft = "auto";
  quitBtn.addEventListener("click", () => finishMinigame(true));
  optBox.appendChild(quitBtn);

  el.appendChild(optBox);
}

function submitAnswer(choice) {
  const mg = state.minigame;
  const q = mg.queue.shift();
  const isCorrect = choice === q.answer;
  track("minigame_answer", { zoneId: mg.zoneId, correct: isCorrect });

  if (isCorrect) {
    recordSrsReview(q.id, mg.missedIds?.includes(q.id) ? "retry" : "pass");
    mg.streak += 1;
    const mult = mg.streak >= 4 ? 2 : mg.streak >= 2 ? 1.5 : 1;
    const reward = Math.round(mg.baseGold * mult);
    mg.totalGold += reward;
    state.gold += reward;
    log(`✅ Richtig! (+${reward} Gold) — ${q.explain}`, "log-success");

    if (mg.zoneId === "mine" && mg.streak === 3) {
      state.inventory.push("heiltrank");
      log("🧪 Serien-Bonus von Bram: Du erhältst einen kostenlosen Heiltrank!", "log-success");
    }
  } else {
    mg.missedIds ??= [];
    if (!mg.missedIds.includes(q.id)) {
      mg.missedIds.push(q.id);
      recordSrsReview(q.id, "fail");
    }
    mg.streak = 0;
    log(`❌ Nicht ganz. Richtig wäre „${q.answer}“. ${q.explain} (Frage kommt später noch einmal!)`, "log-warn");
    mg.queue.splice(Math.min(2, mg.queue.length), 0, q);
  }

  saveState();
  renderMinigame();
  renderHud();
}

function finishMinigame(aborted = false) {
  const mg = state.minigame;
  const el = typeof document !== "undefined" ? panel() : null;
  if (el) {
    el.classList.add("hidden");
    el.innerHTML = "";
  }
  if (mg) {
    log(
      aborted
        ? `Übung beendet. Du hast ${mg.totalGold} Gold verdient.`
        : `🎉 Schicht abgeschlossen! Gesamtgewinn: ${mg.totalGold} Gold.`,
      "log-success"
    );
  }
  state.minigame = null;
  saveState();
  renderHud();
}
