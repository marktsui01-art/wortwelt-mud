import { state, data, saveState } from "./state.js";
import { log, renderHud } from "./ui.js";

const panel = () => document.getElementById("minigame-panel");

export function startMinigame(zoneId) {
  const deck = data.grammarDecks[zoneId];
  const zone = data.zones[zoneId];
  if (!deck || !zone) return;

  const queue = [...deck].sort(() => Math.random() - 0.5).slice(0, 5);
  state.minigame = {
    zoneId,
    zoneName: zone.name,
    cefr: zone.cefr,
    baseGold: zone.baseGold,
    queue,
    streak: 0,
    totalGold: 0,
    answered: 0
  };
  log(`📚 Übung gestartet in ${zone.name} (${zone.cefr}). Beantworte 5 Fragen für Gold und Serien-Boni!`, "log-system");
  renderMinigame();
  renderHud();
}

function renderMinigame() {
  const mg = state.minigame;
  const el = panel();
  if (!mg || mg.queue.length === 0) {
    finishMinigame();
    return;
  }

  const q = mg.queue[0];
  const mult = mg.streak >= 4 ? 2 : mg.streak >= 2 ? 1.5 : 1;

  el.classList.remove("hidden");
  el.innerHTML = `
    <div class="mg-header">
      <span>${mg.zoneName} (${mg.cefr}) • Übrige Fragen: ${mg.queue.length}</span>
      <span>Serie: ${mg.streak} (×${mult}) • Verdient: ${mg.totalGold} Gold</span>
    </div>
    <div class="mg-prompt">${q.prompt}</div>
    <div class="mg-options"></div>
  `;

  const optBox = el.querySelector(".mg-options");
  q.options.forEach(opt => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = opt;
    btn.addEventListener("click", () => submitAnswer(opt));
    optBox.appendChild(btn);
  });

  const quitBtn = document.createElement("button");
  quitBtn.type = "button";
  quitBtn.textContent = "Abbrechen";
  quitBtn.style.marginLeft = "auto";
  quitBtn.addEventListener("click", () => finishMinigame(true));
  optBox.appendChild(quitBtn);
}

function submitAnswer(choice) {
  const mg = state.minigame;
  const q = mg.queue.shift();

  if (choice === q.answer) {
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
    mg.streak = 0;
    log(`❌ Nicht ganz. Richtig wäre „${q.answer}“. ${q.explain} (Frage kommt später noch einmal!)`, "log-warn");
    // Adaptive re-queue
    mg.queue.splice(Math.min(2, mg.queue.length), 0, q);
  }

  saveState();
  renderMinigame();
  renderHud();
}

function finishMinigame(aborted = false) {
  const mg = state.minigame;
  panel().classList.add("hidden");
  panel().innerHTML = "";
  if (mg) {
    log(aborted
      ? `Übung beendet. Du hast ${mg.totalGold} Gold verdient.`
      : `🎉 Schicht abgeschlossen! Gesamtgewinn: ${mg.totalGold} Gold.`, "log-success");
  }
  state.minigame = null;
  saveState();
  renderHud();
}
