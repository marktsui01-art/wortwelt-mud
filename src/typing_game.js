import { state, data, saveState, foldUmlauts } from "./state.js";
import { log, renderHud } from "./ui.js";
import { track } from "./telemetry.js";
import { selectSrsQueue, recordSrsReview } from "./srs.js";

const PHRASES_PER_ROUND = 3;
const TYPING_BASE_GOLD = {
  dorf: 10,
  mine: 18,
  turm: 30
};

const DIGRAPH_MAP = {
  "ä": ["ä", "ae"],
  "ö": ["ö", "oe"],
  "ü": ["ü", "ue"],
  "ß": ["ß", "ss", "SS"],
  "Ä": ["Ä", "Ae", "AE"],
  "Ö": ["Ö", "Oe", "OE"],
  "Ü": ["Ü", "Ue", "UE"]
};

const panel = () => (typeof document !== "undefined" ? document.getElementById("minigame-panel") : null);

function getAcceptedForms(ch) {
  return DIGRAPH_MAP[ch] || [ch];
}

function getPartialPrefixChar(ch) {
  const forms = DIGRAPH_MAP[ch];
  if (!forms) return [];
  return forms.filter((f) => f.length > 1).map((f) => f[0]);
}

function expandDigraphLength(str) {
  let len = 0;
  for (const ch of String(str || "")) {
    len += ch === "ä" || ch === "ö" || ch === "ü" || ch === "ß" || ch === "Ä" || ch === "Ö" || ch === "Ü" ? 2 : 1;
  }
  return len;
}

/**
 * Aligns typedText against targetText while accepting German umlauts/eszett
 * and their ASCII digraph equivalents (ae, oe, ue, ss, Ae, Oe, Ue, SS).
 * Returns live char-by-char highlight states, cursor index, and exact accuracy.
 */
export function matchTypingInput(targetText, typedText) {
  const target = String(targetText || "");
  const typed = String(typedText || "");
  const N = target.length;
  const M = typed.length;

  const INF = 1e9;
  const dp = Array.from({ length: N + 1 }, () => new Int32Array(M + 1).fill(INF));
  const parent = Array.from({ length: N + 1 }, () => new Array(M + 1).fill(null));

  dp[0][0] = 0;

  const relax = (ni, nj, cost, pi, pj, op) => {
    if (cost < dp[ni][nj] || (cost === dp[ni][nj] && op === "match" && parent[ni][nj]?.op !== "match")) {
      dp[ni][nj] = cost;
      parent[ni][nj] = { pi, pj, op };
    }
  };

  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= M; j++) {
      const cur = dp[i][j];
      if (cur >= INF) continue;

      if (i < N) {
        const forms = getAcceptedForms(target[i]);
        for (const form of forms) {
          if (j + form.length <= M && typed.slice(j, j + form.length) === form) {
            relax(i + 1, j + form.length, cur, i, j, "match");
          }
        }
        if (j < M) {
          relax(i + 1, j + 1, cur + 1, i, j, "sub");
        }
        relax(i + 1, j, cur + 1, i, j, "del");
      }
      if (j < M) {
        relax(i, j + 1, cur + 1, i, j, "ins");
      }
    }
  }

  const backtrack = (endI, endJ) => {
    const slotStates = new Array(endI).fill("err");
    let matches = 0;
    let ins = 0;
    let subs = 0;
    let dels = 0;
    let ci = endI;
    let cj = endJ;
    while (ci > 0 || cj > 0) {
      const p = parent[ci][cj];
      if (!p) break;
      if (p.op === "match") {
        slotStates[p.pi] = "ok";
        matches += 1;
      } else if (p.op === "sub") {
        slotStates[p.pi] = "err";
        subs += 1;
      } else if (p.op === "del") {
        slotStates[p.pi] = "err";
        dels += 1;
      } else if (p.op === "ins") {
        ins += 1;
      }
      ci = p.pi;
      cj = p.pj;
    }
    return { slotStates, matches, ins, subs, dels };
  };

  // Exact full-phrase accuracy
  const full = backtrack(N, M);
  const fullErrors = full.subs + full.dels + full.ins;
  const fullDenom = Math.max(1, N + full.ins);
  const accuracy =
    N === 0
      ? 100
      : M === 0
        ? 0
        : Math.max(0, Math.round((full.matches / fullDenom) * 100));

  // Live prefix state
  if (M === 0) {
    const states = Array.from({ length: N }, (_, idx) => (idx === 0 ? "cursor" : "todo"));
    return {
      states,
      cursor: 0,
      isComplete: N === 0,
      isPartialDigraph: false,
      accuracy,
      liveAccuracy: 100,
      errors: fullErrors,
      matches: full.matches
    };
  }

  let bestCost = INF;
  let bestI = 0;
  let bestPartial = false;

  for (let i = 0; i <= N; i++) {
    const c = dp[i][M];
    if (c < bestCost || (c === bestCost && !bestPartial && i > bestI)) {
      bestCost = c;
      bestI = i;
      bestPartial = false;
    }
  }

  // Allow an in-progress first character of a 2-char digraph (e.g. 'u' for 'ü') at the cursor without flashing red
  const lastChar = typed[M - 1];
  for (let i = 0; i < N; i++) {
    const prefixes = getPartialPrefixChar(target[i]);
    if (prefixes.includes(lastChar)) {
      const c = dp[i][M - 1];
      if (c < bestCost || (c === bestCost && bestCost > 0)) {
        bestCost = c;
        bestI = i;
        bestPartial = true;
      }
    }
  }

  const prefix = backtrack(bestI, bestPartial ? M - 1 : M);
  const states = new Array(N).fill("todo");
  for (let i = 0; i < bestI; i++) {
    states[i] = prefix.slotStates[i];
  }
  if (bestI < N) {
    states[bestI] = "cursor";
  }

  const liveGood = prefix.matches + (bestPartial ? 1 : 0);
  const liveDenom = Math.max(1, bestI + prefix.ins + (bestPartial ? 1 : 0));
  const liveAccuracy = Math.max(0, Math.round((liveGood / liveDenom) * 100));

  return {
    states,
    cursor: bestI,
    isComplete: !bestPartial && bestI >= N,
    isPartialDigraph: bestPartial,
    accuracy,
    liveAccuracy,
    errors: fullErrors,
    matches: full.matches
  };
}

export function computeWpm(targetText, typedText, elapsedMs) {
  const typedLen = String(typedText || "").length;
  if (typedLen === 0) return 0;
  const maxUsefulChars = Math.max(String(targetText || "").length, expandDigraphLength(targetText));
  const effectiveChars = Math.min(typedLen, maxUsefulChars);
  const safeMs = Math.max(400, Number(elapsedMs) || 400);
  const minutes = safeMs / 60000;
  return Math.min(220, Math.round(effectiveChars / 5 / minutes));
}

function getAccuracyMultiplier(accuracy) {
  if (accuracy === 100) return 1.3;
  if (accuracy >= 95) return 1.1;
  if (accuracy >= 85) return 0.9;
  if (accuracy >= 50) return 0.6;
  return 0;
}

function getSpeedMultiplier(wpm) {
  if (wpm >= 55) return 1.6;
  if (wpm >= 40) return 1.35;
  if (wpm >= 28) return 1.15;
  return 1.0;
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Builds a randomized typing round queue guaranteed to include a mix of
 * conversational and world phrases when both styles exist in the deck.
 */
export function buildTypingQueue(deck, count = PHRASES_PER_ROUND) {
  if (!Array.isArray(deck) || deck.length === 0) return [];
  const targetCount = Math.min(count, deck.length);
  const convPool = deck.filter((p) => p.style === "conversation");
  const worldPool = deck.filter((p) => p.style !== "conversation");

  if (targetCount >= 2 && convPool.length > 0 && worldPool.length > 0) {
    const convPick = selectSrsQueue(convPool, { count: 1, maxDue: 1, preferDistinctTopics: true }).queue;
    const worldPick = selectSrsQueue(worldPool, { count: 1, maxDue: 1, preferDistinctTopics: true }).queue;
    const picked = [...convPick, ...worldPick];
    const pickedIds = new Set(picked.map((p) => p.id));
    if (picked.length < targetCount) {
      const remainingPool = deck.filter((p) => !pickedIds.has(p.id));
      const extra = selectSrsQueue(remainingPool, {
        count: targetCount - picked.length,
        maxDue: Math.max(1, targetCount - picked.length),
        preferDistinctTopics: true
      }).queue;
      picked.push(...extra);
    }
    return shuffleArray(picked);
  }
  return selectSrsQueue(deck, {
    count: targetCount,
    maxDue: Math.max(1, Math.ceil(targetCount / 2)),
    preferDistinctTopics: true
  }).queue;
}

export function startTypingGame(zoneId) {
  if (state.combat || state.minigame || state.typingGame || state.roleplayGame) {
    log("Beende zuerst den laufenden Kampf oder die aktuelle Übung.", "log-warn");
    return false;
  }
  const deck = data.typingDecks?.[zoneId];
  const zone = data.zones?.[zoneId];
  if (!Array.isArray(deck) || !deck.length || !zone) {
    log("Für diesen Ort gibt es keine Schreibübung.", "log-warn");
    return false;
  }

  const queue = buildTypingQueue(deck, PHRASES_PER_ROUND);
  const baseGold = TYPING_BASE_GOLD[zoneId] || 10;

  state.typingGame = {
    zoneId,
    zoneName: zone.name,
    cefr: zone.cefr,
    baseGold,
    queue,
    index: 0,
    results: [],
    totalGold: 0,
    phraseStartedAt: Date.now(),
    firstInputAt: null
  };

  log(
    `✍️ Schreibrunde gestartet in ${zone.name} (${zone.cefr}). Tippe ${queue.length} Sätze möglichst schnell und fehlerfrei (ä/ö/ü/ß oder ae/oe/ue/ss erlaubt, Esc oder 'abbrechen' zum Beenden)!`,
    "log-system"
  );
  renderTypingGame();
  renderHud();
  return true;
}

export function handleTypingCommand(rawInput, { elapsedMs } = {}) {
  const tg = state.typingGame;
  if (!tg || !tg.queue || tg.index >= tg.queue.length) return false;

  const trimmed = String(rawInput ?? "").trim();
  const folded = foldUmlauts(trimmed);

  if (["abbrechen", "stopp", "ende", "quit", "exit"].includes(folded)) {
    finishTypingGame(true);
    return true;
  }

  if (!trimmed) {
    log("Tippe zuerst den angezeigten Satz ab (oder 'abbrechen').", "log-warn");
    return true;
  }

  const phrase = tg.queue[tg.index];
  const usedMs =
    typeof elapsedMs === "number"
      ? Math.max(400, elapsedMs)
      : Math.max(400, Date.now() - (tg.firstInputAt || tg.phraseStartedAt || Date.now()));

  const match = matchTypingInput(phrase.text, String(rawInput ?? "").trim());
  recordSrsReview(phrase.id, match.accuracy >= 90 ? "pass" : "fail");
  const wpm = match.accuracy === 0 && !trimmed ? 0 : computeWpm(phrase.text, trimmed, usedMs);
  const accMult = getAccuracyMultiplier(match.accuracy);
  const speedMult = getSpeedMultiplier(wpm);
  const goldEarned = accMult === 0 ? 0 : Math.max(1, Math.round(tg.baseGold * accMult * speedMult));

  tg.totalGold += goldEarned;
  state.gold += goldEarned;
  tg.results.push({
    id: phrase.id,
    wpm,
    accuracy: match.accuracy,
    gold: goldEarned
  });

  if (accMult === 0) {
    log(
      `⚠️ Satz ${tg.index + 1}/${tg.queue.length}: ${match.accuracy}% Genauigkeit (${wpm} WPM) — unter 50% gibt es diesmal kein Gold.`,
      "log-warn"
    );
  } else {
    log(
      `✅ Satz ${tg.index + 1}/${tg.queue.length}: ${match.accuracy}% Genauigkeit • ${wpm} WPM • +${goldEarned} Gold`,
      "log-success"
    );
  }

  tg.index += 1;
  if (tg.index >= tg.queue.length) {
    finishTypingGame(false);
    return true;
  }

  tg.phraseStartedAt = Date.now();
  tg.firstInputAt = null;
  saveState();
  renderTypingGame();
  renderHud();
  return true;
}

export function abortTypingGame() {
  const el = panel();
  if (el) {
    el.classList.add("hidden");
    el.innerHTML = "";
  }
  state.typingGame = null;
}

function finishTypingGame(aborted = false) {
  const tg = state.typingGame;
  const el = panel();
  if (el) {
    el.classList.add("hidden");
    el.innerHTML = "";
  }

  if (tg && aborted) {
    log(`✍️ Schreibrunde abgebrochen. Verdientes Gold bisher: ${tg.totalGold} Gold.`, "log-system");
  } else if (tg) {
    const count = tg.results.length || 1;
    const avgWpm = Math.round(tg.results.reduce((s, r) => s + r.wpm, 0) / count);
    const avgAcc = Math.round(tg.results.reduce((s, r) => s + r.accuracy, 0) / count);

    state.typingStats ??= { rounds: 0, bestWpm: 0 };
    state.typingStats.rounds = (state.typingStats.rounds || 0) + 1;

    let personalBest = false;
    let totalGold = tg.totalGold;
    if (avgAcc >= 90 && avgWpm > (state.typingStats.bestWpm || 0)) {
      personalBest = true;
      state.typingStats.bestWpm = avgWpm;
      state.gold += 10;
      totalGold += 10;
    }

    track("typing_complete", {
      zoneId: tg.zoneId,
      cefr: tg.cefr,
      wpm: avgWpm,
      accuracy: avgAcc,
      gold: totalGold,
      phrases: count,
      personalBest
    });

    const pbNote = personalBest ? " 🏆 Neuer Geschwindigkeitsrekord (+10 Bonus-Gold)!" : "";
    log(
      `🎉 Schreibrunde abgeschlossen! Schnitt: ${avgWpm} WPM • ${avgAcc}% Genauigkeit • Gesamtgewinn: ${totalGold} Gold.${pbNote}`,
      "log-success"
    );
  }

  state.typingGame = null;
  saveState();
  renderHud();

  if (typeof document !== "undefined") {
    document.getElementById("cmd-input")?.focus();
  }
}

function renderTypingGame() {
  const tg = state.typingGame;
  if (!tg || tg.index >= tg.queue.length) return;
  const el = panel();
  if (!el) return;

  const phrase = tg.queue[tg.index];
  const bestWpm = state.typingStats?.bestWpm || 0;

  el.classList.remove("hidden");
  el.innerHTML = "";

  const header = document.createElement("div");
  header.className = "mg-header typing-header";

  const leftSpan = document.createElement("span");
  leftSpan.textContent = `${tg.zoneName} (${phrase.cefr || tg.cefr}) • Satz ${tg.index + 1} / ${tg.queue.length}`;

  const rightSpan = document.createElement("span");
  rightSpan.id = "typing-live-stats";
  const bestStr = bestWpm > 0 ? ` • Rekord: ${bestWpm} WPM` : "";
  rightSpan.textContent = `0 WPM • 100% Genauigkeit • Verdient: ${tg.totalGold} Gold${bestStr}`;

  header.append(leftSpan, rightSpan);
  el.appendChild(header);

  const phraseBox = document.createElement("div");
  phraseBox.className = "typing-phrase";
  phraseBox.id = "typing-phrase";

  const charSpans = [];
  for (let i = 0; i < phrase.text.length; i++) {
    const sp = document.createElement("span");
    sp.className = i === 0 ? "typing-char char-cursor" : "typing-char char-todo";
    sp.textContent = phrase.text[i];
    phraseBox.appendChild(sp);
    charSpans.push(sp);
  }
  el.appendChild(phraseBox);

  const hint = document.createElement("div");
  hint.className = "typing-hint";
  const stylePrefix = phrase.style === "conversation" ? "💬 " : "";
  hint.textContent = `${stylePrefix}${phrase.topic ? `[${phrase.topic}] ` : ""}${phrase.en}`;
  el.appendChild(hint);

  const form = document.createElement("form");
  form.id = "typing-form";
  form.className = "typing-form";
  form.autocomplete = "off";

  const input = document.createElement("input");
  input.id = "typing-input";
  input.type = "text";
  input.maxLength = Math.max(240, phrase.text.length * 2 + 40);
  input.autocomplete = "off";
  input.autocapitalize = "off";
  input.spellcheck = false;
  input.placeholder = "Deutschen Satz abtippen (ae/oe/ue/ss erlaubt, Enter zum Absenden)...";

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn-primary";
  submitBtn.textContent = "Weiter";

  const quitBtn = document.createElement("button");
  quitBtn.type = "button";
  quitBtn.textContent = "Abbrechen";
  quitBtn.addEventListener("click", () => finishTypingGame(true));

  form.append(input, submitBtn, quitBtn);
  el.appendChild(form);

  const updateHighlights = () => {
    const val = input.value;
    if (val.length > 0 && !tg.firstInputAt) {
      tg.firstInputAt = Date.now();
    }
    const res = matchTypingInput(phrase.text, val);
    for (let i = 0; i < charSpans.length; i++) {
      const st = res.states[i] || "todo";
      charSpans[i].className = `typing-char char-${st}`;
    }
    const elapsed = tg.firstInputAt ? Math.max(400, Date.now() - tg.firstInputAt) : 0;
    const liveWpm = val.length > 0 ? computeWpm(phrase.text, val, elapsed) : 0;
    rightSpan.textContent = `${liveWpm} WPM • ${res.liveAccuracy}% Genauigkeit • Verdient: ${tg.totalGold} Gold${bestStr}`;
  };

  input.addEventListener("input", updateHighlights);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      finishTypingGame(true);
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = input.value;
    const elapsed = tg.firstInputAt
      ? Math.max(400, Date.now() - tg.firstInputAt)
      : Math.max(400, Date.now() - (tg.phraseStartedAt || Date.now()));
    handleTypingCommand(val, { elapsedMs: elapsed });
  });

  input.focus();
}
