import { state } from "./state.js";

export const MIN_EASE = 1.5;
export const DEFAULT_EASE = 2.3;
export const MAX_EASE = 2.7;
export const STEP_INTERVALS_MS = [4 * 3600_000, 24 * 3600_000, 72 * 3600_000];
export const LAPSE_COOLDOWN_MS = 10 * 60_000;
export const MAX_INTERVAL_MS = 60 * 24 * 3600_000;

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function ensureSrs() {
  if (!state.srs || typeof state.srs !== "object") {
    state.srs = { cards: {}, reviews: 0 };
  }
  if (!state.srs.cards || typeof state.srs.cards !== "object") {
    state.srs.cards = {};
  }
  if (typeof state.srs.reviews !== "number") {
    state.srs.reviews = Number(state.srs.reviews) || 0;
  }
  return state.srs;
}

export function getSrsCard(cardId) {
  if (!cardId) return null;
  return state.srs?.cards?.[cardId] || null;
}

export function getCardStatus(cardId, now = Date.now()) {
  const card = getSrsCard(cardId);
  if (!card) return "new";
  if ((card.reps || 0) === 0 && (card.lapses || 0) > 0) return "relearn";
  if ((card.dueAt || 0) <= now) return "due";
  return "scheduled";
}

export function recordSrsReview(cardId, outcome, now = Date.now()) {
  if (!cardId) return null;
  const srs = ensureSrs();
  const prev = srs.cards[cardId] || {
    reps: 0,
    lapses: 0,
    ease: DEFAULT_EASE,
    intervalMs: 0,
    dueAt: 0,
    seen: 0,
    lastReviewedAt: 0
  };

  let next;
  if (outcome === "fail") {
    next = {
      reps: 0,
      lapses: (prev.lapses || 0) + 1,
      ease: Math.max(MIN_EASE, Number(((prev.ease || DEFAULT_EASE) - 0.2).toFixed(2))),
      intervalMs: 0,
      dueAt: now + LAPSE_COOLDOWN_MS,
      seen: (prev.seen || 0) + 1,
      lastReviewedAt: now
    };
  } else if (outcome === "retry") {
    next = {
      ...prev,
      reps: 0,
      dueAt: now + LAPSE_COOLDOWN_MS,
      lastReviewedAt: now
    };
  } else {
    const reps = (prev.reps || 0) + 1;
    const ease = Math.min(MAX_EASE, Number(((prev.ease || DEFAULT_EASE) + 0.08).toFixed(2)));
    const intervalMs =
      reps <= STEP_INTERVALS_MS.length
        ? STEP_INTERVALS_MS[reps - 1]
        : Math.min(MAX_INTERVAL_MS, Math.round((prev.intervalMs || STEP_INTERVALS_MS[2]) * ease));
    next = {
      reps,
      lapses: prev.lapses || 0,
      ease,
      intervalMs,
      dueAt: now + intervalMs,
      seen: (prev.seen || 0) + 1,
      lastReviewedAt: now
    };
    srs.reviews = (srs.reviews || 0) + 1;
  }

  srs.cards[cardId] = next;
  return next;
}

export function selectSrsQueue(
  deck,
  { count = 5, maxDue = 3, preferDistinctTopics = true, now = Date.now() } = {}
) {
  if (!Array.isArray(deck) || deck.length === 0) {
    return { queue: [], dueCount: 0, newCount: 0, scheduledCount: 0 };
  }

  const srs = ensureSrs();
  const targetCount = Math.min(count, deck.length);
  const due = [];
  const unseenRaw = [];
  const scheduled = [];

  for (const item of deck) {
    const card = item?.id ? srs.cards[item.id] : null;
    if (!card) {
      unseenRaw.push(item);
    } else if ((card.dueAt || 0) <= now) {
      due.push({ item, card });
    } else {
      scheduled.push({ item, card });
    }
  }

  due.sort((a, b) => {
    const aRelearn = (a.card.reps || 0) === 0 ? 0 : 1;
    const bRelearn = (b.card.reps || 0) === 0 ? 0 : 1;
    if (aRelearn !== bRelearn) return aRelearn - bRelearn;
    return (a.card.dueAt || 0) - (b.card.dueAt || 0);
  });

  scheduled.sort((a, b) => (a.card.dueAt || 0) - (b.card.dueAt || 0));
  const unseen = shuffleArray(unseenRaw);

  const dueTarget =
    unseen.length >= targetCount - maxDue
      ? Math.min(maxDue, due.length)
      : Math.min(targetCount, due.length);

  const picked = [];
  const usedTopics = new Set();
  let dueCount = 0;
  let newCount = 0;
  let scheduledCount = 0;

  for (let i = 0; i < dueTarget && picked.length < targetCount; i++) {
    const item = due[i].item;
    picked.push(item);
    if (item.topic) usedTopics.add(item.topic);
    dueCount++;
  }

  const leftoverUnseen = [];
  for (const item of unseen) {
    if (picked.length >= targetCount) break;
    if (preferDistinctTopics && item.topic && usedTopics.has(item.topic)) {
      leftoverUnseen.push(item);
      continue;
    }
    picked.push(item);
    if (item.topic) usedTopics.add(item.topic);
    newCount++;
  }

  for (const item of leftoverUnseen) {
    if (picked.length >= targetCount) break;
    picked.push(item);
    newCount++;
  }

  for (let i = dueTarget; i < due.length && picked.length < targetCount; i++) {
    picked.push(due[i].item);
    dueCount++;
  }

  for (let i = 0; i < scheduled.length && picked.length < targetCount; i++) {
    picked.push(scheduled[i].item);
    scheduledCount++;
  }

  return {
    queue: shuffleArray(picked),
    dueCount,
    newCount,
    scheduledCount
  };
}

export function getDeckSrsStats(deck, now = Date.now()) {
  if (!Array.isArray(deck) || deck.length === 0) {
    return { total: 0, seen: 0, mastered: 0, learning: 0, due: 0 };
  }
  const srs = ensureSrs();
  let seen = 0;
  let mastered = 0;
  let due = 0;
  for (const item of deck) {
    const card = item?.id ? srs.cards[item.id] : null;
    if (!card) continue;
    seen++;
    if ((card.reps || 0) >= 2) mastered++;
    if ((card.dueAt || 0) <= now) due++;
  }
  return {
    total: deck.length,
    seen,
    mastered,
    learning: seen - mastered,
    due
  };
}
