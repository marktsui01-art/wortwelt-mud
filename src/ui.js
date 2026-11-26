import { state, data, saveState } from "./state.js";

const el = {
  log: () => document.getElementById("log"),
  zoneBadge: () => document.getElementById("zone-badge"),
  hpText: () => document.getElementById("stat-hp"),
  hpBar: () => document.getElementById("bar-hp"),
  stamText: () => document.getElementById("stat-stamina"),
  stamBar: () => document.getElementById("bar-stamina"),
  level: () => document.getElementById("stat-level"),
  gold: () => document.getElementById("stat-gold"),
  weapon: () => document.getElementById("stat-weapon"),
  inventory: () => document.getElementById("stat-inventory"),
  companionBox: () => document.getElementById("companion-box"),
  miniMap: () => document.getElementById("mini-map"),
  glossBox: () => document.getElementById("gloss-box"),
  vocabCount: () => document.getElementById("vocab-count"),
  chips: () => document.getElementById("action-chips"),
  immersionBtn: () => document.getElementById("btn-immersion")
};

let commandHandler = () => {};
export function setCommandHandler(fn) {
  commandHandler = fn;
}

function tokenizeToGlossHtml(text) {
  return text.replace(/([A-Za-zÄÖÜäöüß]+)/g, (word) => {
    return `<span class="gloss-word" data-word="${word}">${word}</span>`;
  });
}

export function log(text, cls = "log-room") {
  const div = document.createElement("div");
  div.className = `log-entry ${cls}`;
  div.innerHTML = tokenizeToGlossHtml(text);
  const container = el.log();
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

export function showGloss(rawWord) {
  const key = rawWord.toLowerCase();
  const entry = data.dictionary[key];
  const box = el.glossBox();
  if (entry) {
    state.vocabBook[key] = entry;
    saveState();
    box.innerHTML = `
      <div><strong>${entry.lemma}</strong></div>
      <div style="margin-top:4px;color:#4ade80">${entry.en}</div>
      <div style="margin-top:4px;font-size:12px;color:#cbd5e1"><em>Einfaches Deutsch:</em> ${entry.simpleDe}</div>
    `;
  } else {
    box.innerHTML = `<div><strong>${rawWord}</strong></div><div class="muted" style="margin-top:4px">Kein Eintrag im lokalen Wörterbuch (erweitere <code>data/dictionary.json</code>).</div>`;
  }
  el.vocabCount().textContent = Object.keys(state.vocabBook).length;
}

export function renderHud() {
  const room = data.rooms[state.roomId];
  const zone = data.zones[room.zone];
  const weapon = data.items[state.weaponId];

  const badge = el.zoneBadge();
  badge.textContent = `${zone.name} (${zone.cefr})`;
  badge.style.color = zone.color;
  badge.style.borderColor = zone.color;

  el.hpText().textContent = `${state.hp} / ${state.maxHp}`;
  el.hpBar().style.width = `${Math.max(0, (state.hp / state.maxHp) * 100)}%`;
  el.stamText().textContent = `${state.stamina} / ${state.maxStamina}`;
  el.stamBar().style.width = `${Math.max(0, (state.stamina / state.maxStamina) * 100)}%`;
  el.level().textContent = state.level;
  el.gold().textContent = state.gold;
  el.weapon().textContent = weapon.name;

  const counts = {};
  for (const id of state.inventory) {
    const name = data.items[id]?.name || id;
    counts[name] = (counts[name] || 0) + 1;
  }
  const invStr = Object.entries(counts).map(([k, v]) => (v > 1 ? `${k} ×${v}` : k)).join(", ");
  el.inventory().textContent = invStr ? `Tasche: ${invStr}` : "Tasche: leer";
  el.vocabCount().textContent = Object.keys(state.vocabBook).length;

  const immBtn = el.immersionBtn();
  immBtn.textContent = `Immersion: ${state.immersionMode ? "AN" : "AUS"}`;
  immBtn.classList.toggle("active", state.immersionMode);

  renderCompanion();
  renderMiniMap();
  renderChips();
}

function renderCompanion() {
  const box = el.companionBox();
  if (!state.companionId) {
    box.innerHTML = `<span class="muted">Kein Begleiter. Besuche die Taverne im Westen!</span>`;
    return;
  }
  const comp = data.companions[state.companionId];
  const clue = comp.clues?.[state.roomId];
  let html = `
    <div><strong>${comp.name}</strong> <span class="pill">${comp.cefr}</span></div>
    <div class="muted" style="margin-top:2px">${comp.role} • Stil: ${state.companionStance === "defensive" ? "Vorsichtig" : "Offensiv"}</div>
    <div class="muted" style="margin-top:4px">Befehl: <code>${comp.order.cmd}</code> ${state.companionCooldown > 0 ? `(CD: ${state.companionCooldown})` : "(Bereit)"}</div>
  `;
  if (clue) {
    html += `<div class="clue-badge" id="clue-trigger">💡 ${comp.name} weiß etwas über: <strong>${clue.label}</strong> (klicken oder <code>frag ${comp.name.toLowerCase()} nach ${clue.topic}</code>)</div>`;
  }
  box.innerHTML = html;
  const trigger = document.getElementById("clue-trigger");
  if (trigger && clue) {
    trigger.addEventListener("click", () => commandHandler(`frag ${comp.name.toLowerCase()} nach ${clue.topic}`));
  }
}

function renderMiniMap() {
  const mapEl = el.miniMap();
  mapEl.innerHTML = "";
  const byCoord = {};
  Object.values(data.rooms).forEach(r => {
    byCoord[`${r.x},${r.y}`] = r;
  });

  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 6; x++) {
      const cell = document.createElement("div");
      cell.className = "map-cell";
      const room = byCoord[`${x},${y}`];
      if (room && state.visited.includes(room.id)) {
        cell.classList.add("visited");
        if (room.id === state.roomId) cell.classList.add("current");
        if (room.id === "turmspitze") cell.classList.add("boss");
        cell.title = room.name;
        cell.textContent = room.name.slice(0, 2).toUpperCase();
      }
      mapEl.appendChild(cell);
    }
  }
}

function renderChips() {
  const container = el.chips();
  container.innerHTML = "";
  if (state.minigame) return;

  const addChip = (label, cmd, extraClass = "") => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip ${extraClass}`;
    btn.textContent = label;
    btn.addEventListener("click", () => commandHandler(cmd));
    container.appendChild(btn);
  };

  if (state.pendingPrompt) {
    addChip("Ja", "ja", "companion");
    addChip("Nein", "nein", "companion");
    return;
  }

  if (state.combat) {
    if (state.immersionMode) return;
    addChip("Angreifen", "angreifen", "combat");
    const weapon = data.items[state.weaponId];
    for (const ab of weapon.abilities) {
      addChip(`${ab.label} (${ab.stamina} Ausd.)`, ab.cmd, "combat");
    }
    if (state.inventory.includes("heiltrank")) {
      addChip("Heiltrank trinken", "trinken", "combat");
    }
    if (state.companionId && state.companionCooldown === 0) {
      const comp = data.companions[state.companionId];
      addChip(comp.order.label, comp.order.cmd, "companion");
    }
    addChip("Fliehen", "fliehen");
    return;
  }

  const room = data.rooms[state.roomId];
  const dirLabels = { n: "Nord (n)", s: "Süd (s)", o: "Ost (o)", w: "West (w)" };
  for (const dir of Object.keys(room.exits)) {
    addChip(dirLabels[dir] || dir, dir);
  }
  if (room.lockedExits) {
    for (const [dir, info] of Object.entries(room.lockedExits)) {
      if (state.flags[info.flag]) addChip(dirLabels[dir] || dir, dir);
    }
  }
  if (room.trainer) addChip("Üben (Gold)", "üben");
  if (room.shop) addChip("Laden", "laden");
  if (room.safeRest) addChip("Ruhen", "ruhen");
  if (room.lever && !state.flags[room.lever.flag]) addChip("Hebel ziehen", "hebel ziehen");
  if (room.enemy && !state.defeatedEnemies.includes(room.id)) addChip("Angreifen", "angreifen", "combat");
}
