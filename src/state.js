const SAVE_KEY = "wortwelt_mud_v2_save";
const SLOT_KEY_PREFIX = "wortwelt_mud_v2_slot_";
const SAVE_VERSION = 3;
export const TORCH_MAX_CHARGES = 12;

const memoryStorage = new Map();

function getStorage() {
  if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    return window.localStorage;
  }
  return {
    getItem: (k) => (memoryStorage.has(k) ? memoryStorage.get(k) : null),
    setItem: (k, v) => memoryStorage.set(k, String(v)),
    removeItem: (k) => memoryStorage.delete(k)
  };
}

export function clearMemoryStorage() {
  memoryStorage.clear();
}

export const data = {
  zones: {},
  rooms: {},
  items: {},
  enemies: {},
  companions: {},
  npcs: {},
  grammarDecks: {},
  typingDecks: {},
  roleplayDecks: {},
  dictionary: {}
};

export function foldUmlauts(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss");
}

export function createDefaultRoomFlags() {
  return {
    mineShortcutOpen: false,
    mineCartCleared: false,
    tiefschachtChestOpen: false,
    weaponSharpened: false,
    sparringCleared: false,
    friedhofGateOpen: false,
    cellarUnlocked: false,
    smugglerDoorOpen: false,
    cryptDrained: false,
    cryptShortcutOpen: false,
    bellRestored: false,
    miraUnlocked: false,
    clueChronikRead: false,
    wildschweinCleared: false,
    nebelwolfCleared: false,
    forgeTier1: false,
    forgeTier2: false,
    forgeTier3: false
  };
}

function createDefaultWorld() {
  return {
    timeOfDay: "tag",
    dayCount: 1,
    phaseMoves: 0,
    totalMoves: 0,
    defeatedRespawns: {},
    roomFlags: createDefaultRoomFlags(),
    bounties: {
      active: [],
      completedCount: 0,
      lastRefreshKey: ""
    }
  };
}

export function createInitialState() {
  const world = createDefaultWorld();
  return {
    roomId: "marktplatz",
    lastRoomId: "marktplatz",
    visited: ["marktplatz"],
    visitedPhase: {},
    hp: 60,
    maxHp: 60,
    stamina: 4,
    maxStamina: 4,
    level: 1,
    xp: 0,
    gold: 25,
    bonusAtk: 0,
    nextCombatAtkBonus: 0,
    playerPoisonTurns: 0,
    torchCharges: 0,
    combatSpeed: "relaxed",
    weaponId: "schwert_schild",
    ownedWeapons: ["schwert_schild"],
    inventory: ["heiltrank"],
    quests: {},
    world,
    flags: world.roomFlags,
    defeatedEnemies: [],
    takenItems: {},
    springUsedPhase: null,
    chapelUsedPhase: null,
    chimeSequence: [],
    companionId: null,
    companionStance: "defensive",
    companionCooldown: 0,
    pendingPrompt: null,
    combat: null,
    minigame: null,
    typingGame: null,
    roleplayGame: null,
    typingStats: { rounds: 0, bestWpm: 0 },
    immersionMode: false,
    vocabBook: {},
    srs: { cards: {}, reviews: 0 }
  };
}

export let state = createInitialState();

export function currentPhaseKey() {
  const w = state.world || createDefaultWorld();
  return `${w.dayCount}:${w.timeOfDay}`;
}

export function hasLight() {
  return (
    state.inventory.includes("laterne") ||
    (state.torchCharges || 0) > 0 ||
    state.inventory.includes("fackel")
  );
}

function normalizeLoadedState(parsed) {
  const init = createInitialState();
  const safe = parsed && typeof parsed === "object" ? parsed : {};
  const defaultWorld = createDefaultWorld();
  const parsedWorld = safe.world && typeof safe.world === "object" ? safe.world : {};
  const mergedFlags = {
    ...createDefaultRoomFlags(),
    ...(safe.flags || {}),
    ...(parsedWorld.roomFlags || {})
  };
  const world = {
    ...defaultWorld,
    ...parsedWorld,
    defeatedRespawns: { ...(parsedWorld.defeatedRespawns || {}) },
    roomFlags: mergedFlags,
    bounties: {
      ...defaultWorld.bounties,
      ...(parsedWorld.bounties || {}),
      active: Array.isArray(parsedWorld.bounties?.active) ? parsedWorld.bounties.active : []
    }
  };

  const merged = {
    ...init,
    ...safe,
    torchCharges: Math.max(0, Number(safe.torchCharges) || 0),
    world,
    flags: world.roomFlags,
    quests: { ...(safe.quests || {}) },
    visitedPhase: { ...(safe.visitedPhase || {}) },
    chimeSequence: Array.isArray(safe.chimeSequence) ? safe.chimeSequence : [],
    combat: null,
    minigame: null,
    typingGame: null,
    roleplayGame: null,
    typingStats: {
      rounds: Number(safe.typingStats?.rounds) || 0,
      bestWpm: Number(safe.typingStats?.bestWpm) || 0
    },
    srs: {
      cards: safe.srs?.cards && typeof safe.srs.cards === "object" ? { ...safe.srs.cards } : {},
      reviews: Number(safe.srs?.reviews) || 0
    }
  };

  if (!["relaxed", "normal", "fast"].includes(merged.combatSpeed)) {
    merged.combatSpeed = "relaxed";
  }

  if (Object.keys(data.items).length > 0 && !data.items[merged.weaponId]) {
    merged.weaponId = "schwert_schild";
  }
  if (merged.companionId && Object.keys(data.companions).length > 0 && !data.companions[merged.companionId]) {
    merged.companionId = null;
  }
  if (merged.companionId === "mira") {
    merged.world.roomFlags.miraUnlocked = true;
  }
  if (merged.world.roomFlags.weaponSharpened && !merged.world.roomFlags.forgeTier2) {
    merged.world.roomFlags.forgeTier2 = true;
  }
  if (typeof merged.nextCombatAtkBonus !== "number") {
    merged.nextCombatAtkBonus = 0;
  }

  if (Object.keys(data.rooms).length > 0 && !data.rooms[merged.roomId]) {
    merged.roomId = "marktplatz";
  }
  if (!merged.lastRoomId || (Object.keys(data.rooms).length > 0 && !data.rooms[merged.lastRoomId])) {
    merged.lastRoomId = merged.roomId;
  }
  if (!Array.isArray(merged.visited) || !merged.visited.length) {
    merged.visited = [merged.roomId];
  } else if (!merged.visited.includes(merged.roomId)) {
    merged.visited.push(merged.roomId);
  }

  merged.inventory = (Array.isArray(merged.inventory) ? merged.inventory : init.inventory).map(
    (id) => (id === "gegenden_gift" ? "gegengift" : id)
  );

  if (merged.vocabBook && typeof merged.vocabBook === "object") {
    const deduped = {};
    for (const entry of Object.values(merged.vocabBook)) {
      if (entry?.lemma) deduped[entry.lemma] = entry;
    }
    merged.vocabBook = deduped;
  } else {
    merged.vocabBook = {};
  }
  return merged;
}

function serializeSave(label = "Auto-Save") {
  const roomName = data.rooms[state.roomId]?.name || state.roomId;
  const questsDone = Object.values(state.quests || {}).filter((v) => v === "completed").length;
  const copy = { ...state, combat: null, minigame: null, typingGame: null, roleplayGame: null };
  copy.flags = state.world.roomFlags;
  return {
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    label,
    meta: {
      roomId: state.roomId,
      roomName,
      level: state.level,
      gold: state.gold,
      questsDone
    },
    state: copy
  };
}

function unwrapSaveRecord(rawJson) {
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.state && typeof parsed.state === "object") {
    return {
      savedAt: parsed.savedAt || null,
      meta: parsed.meta || null,
      rawState: parsed.state
    };
  }
  if (typeof parsed.roomId === "string") {
    return {
      savedAt: null,
      meta: {
        roomId: parsed.roomId,
        roomName: data.rooms[parsed.roomId]?.name || parsed.roomId,
        level: parsed.level || 1,
        gold: parsed.gold ?? 25,
        questsDone: Object.values(parsed.quests || {}).filter((v) => v === "completed").length
      },
      rawState: parsed
    };
  }
  return null;
}

export function hydrateState(rawState, { preserveRuntime = false } = {}) {
  const merged = normalizeLoadedState(rawState);
  if (preserveRuntime && rawState && typeof rawState === "object") {
    merged.combat = rawState.combat ? { ...rawState.combat } : null;
    merged.minigame = rawState.minigame
      ? {
          ...rawState.minigame,
          queue: [...(rawState.minigame.queue || [])],
          missedIds: [...(rawState.minigame.missedIds || [])]
        }
      : null;
    merged.typingGame = rawState.typingGame
      ? {
          ...rawState.typingGame,
          queue: [...(rawState.typingGame.queue || [])],
          results: [...(rawState.typingGame.results || [])]
        }
      : null;
    merged.roleplayGame = rawState.roleplayGame
      ? {
          ...rawState.roleplayGame,
          turns: (rawState.roleplayGame.turns || []).map((t) =>
            t.kind === "choice" ? { ...t, options: [...(t.options || [])] } : { ...t }
          )
        }
      : null;
    merged.pendingPrompt = rawState.pendingPrompt ? { ...rawState.pendingPrompt } : null;
  }
  state = merged;
  return state;
}

export function loadState() {
  try {
    const raw = getStorage().getItem(SAVE_KEY);
    if (raw) {
      const rec = unwrapSaveRecord(raw);
      if (rec) {
        state = normalizeLoadedState(rec.rawState);
        return { restored: true, savedAt: rec.savedAt };
      }
    }
  } catch {
    state = createInitialState();
  }
  return { restored: false, savedAt: null };
}

export function saveState() {
  try {
    getStorage().setItem(SAVE_KEY, JSON.stringify(serializeSave("Auto-Save")));
  } catch {
    // ignore storage quota errors
  }
}

export function resetState() {
  getStorage().removeItem(SAVE_KEY);
  state = createInitialState();
}

export function saveToSlot(slotId) {
  const id = String(slotId);
  if (!["1", "2", "3"].includes(id)) return null;
  const payload = serializeSave(`Slot ${id}`);
  try {
    getStorage().setItem(`${SLOT_KEY_PREFIX}${id}`, JSON.stringify(payload));
    saveState();
    return payload;
  } catch {
    return null;
  }
}

export function loadFromSlot(slotId) {
  const id = String(slotId);
  if (!["1", "2", "3"].includes(id)) return { ok: false };
  try {
    const raw = getStorage().getItem(`${SLOT_KEY_PREFIX}${id}`);
    if (!raw) return { ok: false };
    const rec = unwrapSaveRecord(raw);
    if (!rec) return { ok: false };
    state = normalizeLoadedState(rec.rawState);
    saveState();
    return {
      ok: true,
      savedAt: rec.savedAt,
      meta: {
        roomId: state.roomId,
        roomName: data.rooms[state.roomId]?.name || state.roomId,
        level: state.level,
        gold: state.gold
      }
    };
  } catch {
    return { ok: false };
  }
}

export function deleteSlot(slotId) {
  const id = String(slotId);
  if (!["1", "2", "3"].includes(id)) return;
  getStorage().removeItem(`${SLOT_KEY_PREFIX}${id}`);
}

export function getSlotSummaries() {
  const readSummary = (key) => {
    try {
      const raw = getStorage().getItem(key);
      if (!raw) return null;
      const rec = unwrapSaveRecord(raw);
      if (!rec) return null;
      return {
        savedAt: rec.savedAt,
        meta: rec.meta || {
          roomId: rec.rawState.roomId,
          roomName: data.rooms[rec.rawState.roomId]?.name || rec.rawState.roomId,
          level: rec.rawState.level || 1,
          gold: rec.rawState.gold ?? 0
        }
      };
    } catch {
      return null;
    }
  };
  return {
    auto: readSummary(SAVE_KEY),
    slots: ["1", "2", "3"].map((id) => ({
      id,
      ...(readSummary(`${SLOT_KEY_PREFIX}${id}`) || { empty: true })
    }))
  };
}

export function exportSaveJson() {
  return JSON.stringify(serializeSave("Export"), null, 2);
}

export function importSaveJson(rawText) {
  try {
    const rec = unwrapSaveRecord(rawText);
    if (!rec || typeof rec.rawState.roomId !== "string" || !data.rooms[rec.rawState.roomId]) {
      return { ok: false, error: "Ungültige Spielstand-Datei (unbekannter Raum oder Format)." };
    }
    state = normalizeLoadedState(rec.rawState);
    saveState();
    return {
      ok: true,
      savedAt: rec.savedAt,
      meta: {
        roomId: state.roomId,
        roomName: data.rooms[state.roomId]?.name || state.roomId,
        level: state.level,
        gold: state.gold
      }
    };
  } catch {
    return { ok: false, error: "JSON-Datei konnte nicht gelesen werden." };
  }
}

export function addXp(amount) {
  state.xp += amount;
  let levelsGained = 0;
  while (state.xp >= state.level * 50) {
    state.xp -= state.level * 50;
    state.level += 1;
    state.maxHp += 12;
    state.hp = state.maxHp;
    state.maxStamina = Math.min(6, state.maxStamina + 1);
    state.stamina = state.maxStamina;
    levelsGained += 1;
  }
  return levelsGained;
}

export function exportAnkiTsv() {
  const unique = new Map();
  for (const entry of Object.values(state.vocabBook)) {
    if (entry?.lemma && !unique.has(entry.lemma)) {
      unique.set(entry.lemma, `${entry.lemma}\t${entry.en} — ${entry.simpleDe}`);
    }
  }
  if (!unique.size) return null;
  return Array.from(unique.values()).join("\n");
}
