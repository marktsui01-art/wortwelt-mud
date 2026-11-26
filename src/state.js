const SAVE_KEY = "wortwelt_mud_v2_save";
const SLOT_KEY_PREFIX = "wortwelt_mud_v2_slot_";
const SAVE_VERSION = 2;

export const data = {
  zones: {},
  rooms: {},
  items: {},
  enemies: {},
  companions: {},
  npcs: {},
  grammarDecks: {},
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

export function createInitialState() {
  return {
    roomId: "marktplatz",
    visited: ["marktplatz"],
    hp: 60,
    maxHp: 60,
    stamina: 4,
    maxStamina: 4,
    level: 1,
    xp: 0,
    gold: 25,
    bonusAtk: 0,
    playerPoisonTurns: 0,
    weaponId: "schwert_schild",
    ownedWeapons: ["schwert_schild"],
    inventory: ["heiltrank"],
    quests: {},
    flags: {
      mineShortcutOpen: false,
      mineCartCleared: false,
      tiefschachtChestOpen: false,
      weaponSharpened: false,
      sparringCleared: false
    },
    defeatedEnemies: [],
    takenItems: {},
    companionId: null,
    companionStance: "defensive",
    companionCooldown: 0,
    pendingPrompt: null,
    combat: null,
    minigame: null,
    immersionMode: false,
    vocabBook: {}
  };
}

export let state = createInitialState();

function normalizeLoadedState(parsed) {
  const init = createInitialState();
  const safe = parsed && typeof parsed === "object" ? parsed : {};
  const merged = {
    ...init,
    ...safe,
    flags: { ...init.flags, ...(safe.flags || {}) },
    quests: { ...(safe.quests || {}) },
    combat: null,
    minigame: null
  };

  if (Object.keys(data.rooms).length > 0 && !data.rooms[merged.roomId]) {
    merged.roomId = "marktplatz";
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
    state: { ...state, combat: null, minigame: null }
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

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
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
    localStorage.setItem(SAVE_KEY, JSON.stringify(serializeSave("Auto-Save")));
  } catch {
    // ignore storage quota errors
  }
}

export function resetState() {
  localStorage.removeItem(SAVE_KEY);
  state = createInitialState();
}

export function saveToSlot(slotId) {
  const id = String(slotId);
  if (!["1", "2", "3"].includes(id)) return null;
  const payload = serializeSave(`Slot ${id}`);
  try {
    localStorage.setItem(`${SLOT_KEY_PREFIX}${id}`, JSON.stringify(payload));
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
    const raw = localStorage.getItem(`${SLOT_KEY_PREFIX}${id}`);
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
  localStorage.removeItem(`${SLOT_KEY_PREFIX}${id}`);
}

export function getSlotSummaries() {
  const readSummary = (key) => {
    try {
      const raw = localStorage.getItem(key);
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
