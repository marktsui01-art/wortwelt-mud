import { state, data, saveState, foldUmlauts } from "./state.js";
import { log, renderHud, tokenizeToGlossHtml } from "./ui.js";
import { track } from "./telemetry.js";
import { selectSrsQueue, recordSrsReview, getDeckSrsStats } from "./srs.js";

const ROLEPLAY_BASE_GOLD = {
  dorf: 55,
  mine: 120,
  turm: 230
};
const MAX_MOOD = 3;

const panel = () => (typeof document !== "undefined" ? document.getElementById("minigame-panel") : null);

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function normalizeRoleplayInput(str) {
  return foldUmlauts(String(str || "").replace(/[.!?,;:„“"'—–-]/g, " ").replace(/\s+/g, " "));
}

export function checkRoleplayCloze(turn, rawInput) {
  if (!turn || turn.kind !== "cloze") return false;
  const normalized = normalizeRoleplayInput(rawInput);
  if (!normalized) return false;
  for (const ans of turn.accepted || []) {
    if (normalizeRoleplayInput(ans) === normalized) return true;
    if (turn.template && turn.template.includes("___")) {
      const fullSentence = turn.template.replace("___", ans);
      if (normalizeRoleplayInput(fullSentence) === normalized) return true;
    }
  }
  return false;
}

export function startRoleplayGame(zoneId) {
  if (state.combat || state.minigame || state.typingGame || state.roleplayGame) {
    log("Beende zuerst den laufenden Kampf oder die aktuelle Übung.", "log-warn");
    return false;
  }
  const deck = data.roleplayDecks?.[zoneId];
  const zone = data.zones?.[zoneId];
  if (!Array.isArray(deck) || !deck.length || !zone) {
    log("Für diesen Ort gibt es kein Rollenspiel.", "log-warn");
    return false;
  }

  const sel = selectSrsQueue(deck, { count: 1, maxDue: 1, preferDistinctTopics: false });
  const scenario = sel.queue[0];
  if (!scenario) return false;

  const stats = getDeckSrsStats(deck);
  const preparedTurns = (scenario.turns || []).map((t) =>
    t.kind === "choice" ? { ...t, options: shuffleArray(t.options || []) } : { ...t }
  );

  state.roleplayGame = {
    zoneId,
    zoneName: zone.name,
    cefr: scenario.cefr || zone.cefr,
    baseGold: ROLEPLAY_BASE_GOLD[zoneId] || 55,
    scenarioId: scenario.id,
    title: scenario.title,
    npcName: scenario.npcName,
    topic: scenario.topic,
    setting: scenario.setting,
    turns: preparedTurns,
    index: 0,
    mood: MAX_MOOD,
    maxMood: MAX_MOOD,
    perfectTurns: 0,
    lastReply: null,
    lastNote: null
  };

  log(
    `💬 Rollenspiel gestartet: **${scenario.title}** (${scenario.cefr}) mit ${scenario.npcName} • Fortschritt: ${stats.mastered}/${stats.total} gemeistert. (Tippe 1–3, eine Antwort oder 'abbrechen')`,
    "log-system"
  );
  log(`🎭 Szene: ${scenario.setting}`, "log-room");
  log(`🗣️ ${scenario.npcName}: „${preparedTurns[0]?.npcLine || ""}“`, "log-room");
  renderRoleplayGame();
  renderHud();
  return true;
}

export function handleRoleplayCommand(rawInput) {
  const rp = state.roleplayGame;
  if (!rp || !rp.turns || rp.index >= rp.turns.length) return false;

  const trimmed = String(rawInput ?? "").trim();
  const folded = foldUmlauts(trimmed);

  if (["abbrechen", "stopp", "ende", "quit", "exit"].includes(folded)) {
    finishRoleplayGame(true);
    return true;
  }

  if (!trimmed) {
    log("Bitte wähle eine Antwort oder gib den fehlenden deutschen Ausdruck ein (oder 'abbrechen').", "log-warn");
    return true;
  }

  const turn = rp.turns[rp.index];
  if (turn.kind === "choice") {
    let picked = null;
    if (/^[1-9]$/.test(folded)) {
      const idx = parseInt(folded, 10) - 1;
      if (idx >= 0 && idx < turn.options.length) picked = turn.options[idx];
    } else {
      const normIn = normalizeRoleplayInput(trimmed);
      picked = turn.options.find((o) => normalizeRoleplayInput(o.text) === normIn);
    }

    if (!picked) {
      log(`Wähle 1–${turn.options.length} (oder klicke auf eine Option) oder tippe 'abbrechen'.`, "log-warn");
      return true;
    }

    log(`Du: „${picked.text}“`, "log-cmd");
    if (picked.quality === "best") {
      rp.perfectTurns += 1;
      rp.lastReply = picked.reply;
      rp.lastNote = `✅ ${picked.note}`;
      log(`🗣️ ${rp.npcName}: „${picked.reply}“`, "log-success");
      log(`💡 ${picked.note}`, "log-success");
    } else if (picked.quality === "ok") {
      rp.lastReply = picked.reply;
      rp.lastNote = `ℹ️ ${picked.note}`;
      log(`🗣️ ${rp.npcName}: „${picked.reply}“`, "log-system");
      log(`💡 ${picked.note}`, "log-system");
    } else {
      rp.mood = Math.max(0, rp.mood - 1);
      rp.lastReply = picked.reply;
      rp.lastNote = `⚠️ ${picked.note}`;
      log(`🗣️ ${rp.npcName}: „${picked.reply}“`, "log-warn");
      log(`⚠️ ${picked.note} (Stimmung: ${rp.mood}/${rp.maxMood})`, "log-warn");
    }
  } else if (turn.kind === "cloze") {
    const isOk = checkRoleplayCloze(turn, trimmed);
    if (isOk) {
      rp.perfectTurns += 1;
      const completedSentence = turn.template.replace("___", turn.displayAnswer || trimmed);
      rp.lastReply = turn.goodReply;
      rp.lastNote = `✅ ${turn.note}`;
      log(`Du: „${completedSentence}“`, "log-cmd");
      log(`🗣️ ${rp.npcName}: „${turn.goodReply}“`, "log-success");
      log(`💡 ${turn.note}`, "log-success");
    } else {
      rp.mood = Math.max(0, rp.mood - 1);
      rp.lastReply = turn.badReply;
      rp.lastNote = `⚠️ Gesucht war „${turn.displayAnswer}“. ${turn.note}`;
      log(`🗣️ ${rp.npcName}: „${turn.badReply}“`, "log-warn");
      log(`❌ Besser wäre „${turn.displayAnswer}“. ${turn.note} (Stimmung: ${rp.mood}/${rp.maxMood})`, "log-warn");
    }
  }

  rp.index += 1;
  if (rp.mood <= 0 || rp.index >= rp.turns.length) {
    finishRoleplayGame(false);
    return true;
  }

  const nextTurn = rp.turns[rp.index];
  log(`🗣️ ${rp.npcName}: „${nextTurn.npcLine}“`, "log-room");
  saveState();
  renderRoleplayGame();
  renderHud();
  return true;
}

export function abortRoleplayGame() {
  const el = panel();
  if (el) {
    el.classList.add("hidden");
    el.innerHTML = "";
  }
  state.roleplayGame = null;
}

function getMoodGoldMultiplier(mood, maxMood, perfectTurns, totalTurns) {
  if (mood <= 0) return 0;
  if (mood >= maxMood && perfectTurns >= totalTurns) return 1.2;
  if (mood >= maxMood) return 1.05;
  if (mood === 2) return 0.9;
  return 0.6;
}

function finishRoleplayGame(aborted = false) {
  const rp = state.roleplayGame;
  const el = panel();
  if (el) {
    el.classList.add("hidden");
    el.innerHTML = "";
  }

  if (rp && aborted) {
    log(`💬 Rollenspiel „${rp.title}“ abgebrochen.`, "log-system");
  } else if (rp) {
    const mult = getMoodGoldMultiplier(rp.mood, rp.maxMood, rp.perfectTurns, rp.turns.length);
    const goldEarned = mult > 0 ? Math.max(10, Math.round(rp.baseGold * mult)) : 0;
    if (goldEarned > 0) state.gold += goldEarned;
    recordSrsReview(rp.scenarioId, rp.mood >= rp.maxMood ? "pass" : "fail");
    track("roleplay_complete", {
      zoneId: rp.zoneId,
      scenarioId: rp.scenarioId,
      cefr: rp.cefr,
      mood: rp.mood,
      perfectTurns: rp.perfectTurns,
      turns: rp.turns.length,
      gold: goldEarned
    });
    if (goldEarned > 0) {
      log(
        `🎉 Rollenspiel abgeschlossen! Stimmung: ${rp.mood}/${rp.maxMood} • Perfekte Züge: ${rp.perfectTurns}/${rp.turns.length} • +${goldEarned} Gold`,
        "log-success"
      );
    } else {
      log(
        `💬 Gespräch gescheitert – die Stimmung ist auf 0/${rp.maxMood} gefallen. Keine Goldbelohnung diesmal; versuch es gleich noch einmal!`,
        "log-warn"
      );
    }
  }

  state.roleplayGame = null;
  saveState();
  renderHud();

  if (typeof document !== "undefined") {
    document.getElementById("cmd-input")?.focus();
  }
}

function formatMoodIcon(mood) {
  if (mood >= 3) return "😊";
  if (mood === 2) return "😐";
  if (mood === 1) return "😤";
  return "😠";
}

function renderRoleplayGame() {
  const rp = state.roleplayGame;
  if (!rp || rp.index >= rp.turns.length) return;
  if (typeof document === "undefined") return;
  const el = panel();
  if (!el) return;

  const turn = rp.turns[rp.index];
  el.classList.remove("hidden");
  el.innerHTML = "";

  const header = document.createElement("div");
  header.className = "mg-header";
  header.innerHTML = `<span>💬 ${rp.title} (${rp.cefr}) • Zug ${rp.index + 1}/${rp.turns.length}</span><span>${formatMoodIcon(rp.mood)} Stimmung: ${rp.mood}/${rp.maxMood}</span>`;
  el.appendChild(header);

  if (rp.index === 0) {
    const settingEl = document.createElement("div");
    settingEl.className = "rp-setting";
    settingEl.innerHTML = tokenizeToGlossHtml(rp.setting);
    el.appendChild(settingEl);
  } else if (rp.lastReply) {
    const prevEl = document.createElement("div");
    prevEl.className = "rp-setting";
    prevEl.innerHTML = tokenizeToGlossHtml(`${rp.npcName}: „${rp.lastReply}“`);
    el.appendChild(prevEl);
  }

  const npcBox = document.createElement("div");
  npcBox.className = "rp-npc-line";
  npcBox.innerHTML = `<strong>${tokenizeToGlossHtml(rp.npcName)}:</strong> „${tokenizeToGlossHtml(turn.npcLine)}“`;
  el.appendChild(npcBox);

  if (turn.kind === "choice") {
    const optBox = document.createElement("div");
    optBox.className = "rp-options";
    turn.options.forEach((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rp-option-btn";
      btn.textContent = `[${idx + 1}] ${opt.text}`;
      btn.addEventListener("click", () => handleRoleplayCommand(String(idx + 1)));
      optBox.appendChild(btn);
    });

    const footer = document.createElement("div");
    footer.className = "rp-footer";
    const quitBtn = document.createElement("button");
    quitBtn.type = "button";
    quitBtn.textContent = "Abbrechen";
    quitBtn.addEventListener("click", () => finishRoleplayGame(true));
    footer.appendChild(quitBtn);

    el.append(optBox, footer);
    document.getElementById("cmd-input")?.focus();
  } else {
    const tplEl = document.createElement("div");
    tplEl.className = "rp-template";
    const [before, after] = String(turn.template || "___").split("___");
    tplEl.innerHTML = `${tokenizeToGlossHtml(before)}<span class="rp-blank">___</span>${tokenizeToGlossHtml(after || "")}`;
    el.appendChild(tplEl);

    if (turn.hint) {
      const hintEl = document.createElement("div");
      hintEl.className = "rp-hint";
      hintEl.innerHTML = `💡 ${tokenizeToGlossHtml(turn.hint)}`;
      el.appendChild(hintEl);
    }

    const form = document.createElement("form");
    form.id = "roleplay-form";
    form.className = "typing-form";
    form.autocomplete = "off";

    const input = document.createElement("input");
    input.id = "roleplay-input";
    input.type = "text";
    input.maxLength = 120;
    input.autocomplete = "off";
    input.autocapitalize = "off";
    input.spellcheck = false;
    input.placeholder = "Fehlendes Wort / Phrase tippen (ae/oe/ue/ss erlaubt)...";

    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.className = "btn-primary";
    submitBtn.textContent = "Antworten";

    const quitBtn = document.createElement("button");
    quitBtn.type = "button";
    quitBtn.textContent = "Abbrechen";
    quitBtn.addEventListener("click", () => finishRoleplayGame(true));

    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finishRoleplayGame(true);
      }
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      handleRoleplayCommand(input.value);
    });

    form.append(input, submitBtn, quitBtn);
    el.appendChild(form);
    input.focus();
  }
}
