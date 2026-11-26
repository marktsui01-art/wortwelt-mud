const SAVE_KEY = "wortwelt_mud_v2_save";

export const data = {
  zones: {},
  rooms: {},
  items: {},
  enemies: {},
  companions: {},
  grammarDecks: {},
  dictionary: {}
};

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
    weaponId: "schwert_schild",
    ownedWeapons: ["schwert_schild"],
    inventory: ["heiltrank"],
    flags: {
      mineShortcutOpen: false
    },
    defeatedEnemies: [],
    takenItems: {},
    companionId: null,
    companionStance: "defensive",
    companionCooldown: 0,
    pendingPrompt: null, // e.g., { type: "companion_heal", amount: 15 }
    combat: null,
    minigame: null,
    immersionMode: false,
    vocabBook: {} // word -> { lemma, en, simpleDe }
  };
}

export let state = createInitialState();

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = { ...createInitialState(), ...parsed, combat: null, minigame: null };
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
  const needed = state.level * 50;
  if (state.xp >= needed) {
    state.xp -= needed;
    state.level += 1;
    state.maxHp += 12;
    state.hp = state.maxHp;
    state.maxStamina = Math.min(6, state.maxStamina + 1);
    state.stamina = state.maxStamina;
    return true;
  }
  return false;
}

export function exportAnkiTsv() {
  const entries = Object.values(state.vocabBook);
  if (!entries.length) return null;
  const rows = entries.map(e => `${e.lemma}\t${e.en} — ${e.simpleDe}`);
  return rows.join("\n");
}
