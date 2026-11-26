const SAVE_KEY = "wortwelt_mud_v2_save";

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

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const init = createInitialState();
      state = {
        ...init,
        ...parsed,
        flags: { ...init.flags, ...(parsed.flags || {}) },
        quests: { ...(parsed.quests || {}) },
        combat: null,
        minigame: null
      };
      state.inventory = (state.inventory || []).map((id) =>
        id === "gegenden_gift" ? "gegengift" : id
      );
      if (state.vocabBook && typeof state.vocabBook === "object") {
        const deduped = {};
        for (const entry of Object.values(state.vocabBook)) {
          if (entry?.lemma) deduped[entry.lemma] = entry;
        }
        state.vocabBook = deduped;
      }
    }
  } catch {
    state = createInitialState();
  }
}

export function saveState() {
  try {
    const copy = { ...state, combat: null, minigame: null };
    localStorage.setItem(SAVE_KEY, JSON.stringify(copy));
  } catch {
    // ignore storage quota errors
  }
}

export function resetState() {
  localStorage.removeItem(SAVE_KEY);
  state = createInitialState();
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
