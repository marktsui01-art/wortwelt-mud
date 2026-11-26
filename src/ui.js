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
  weaponsList: () => document.getElementById("stat-weapons"),
  statusEffects: () => document.getElementById("stat-effects"),
  questsList: () => document.getElementById("stat-quests"),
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

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapAndEscapeWords(plainText) {
  const parts = plainText.split(/([A-Za-zÄÖÜäöüß]+)/g);
  return parts
    .map((part, idx) =>
      idx % 2 === 1
        ? `<span class="gloss-word" data-word="${part}">${part}</span>`
        : escapeHtml(part)
    )
    .join("");
}

function tokenizeToGlossHtml(text) {
  const tokens = String(text).split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens
    .map((tok) => {
      if (tok.startsWith("`") && tok.endsWith("`") && tok.length >= 2) {
        return `<code class="inline-cmd">${wrapAndEscapeWords(tok.slice(1, -1))}</code>`;
      }
      if (tok.startsWith("**") && tok.endsWith("**") && tok.length >= 4) {
        return `<strong>${wrapAndEscapeWords(tok.slice(2, -2))}</strong>`;
      }
      if (tok.startsWith("*") && tok.endsWith("*") && tok.length >= 2) {
        return `<em>${wrapAndEscapeWords(tok.slice(1, -1))}</em>`;
      }
      return wrapAndEscapeWords(tok);
    })
    .join("");
}

export function log(text, cls = "log-room") {
  const div = document.createElement("div");
  div.className = `log-entry ${cls}`;
  div.innerHTML = tokenizeToGlossHtml(text);
  const container = el.log();
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

export function lookupWord(rawWord) {
  const key = rawWord.toLowerCase();
  if (data.dictionary[key]) return data.dictionary[key];

  const deUmlaut = (s) => s.replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u");
  const tryBase = (b) => {
    for (const form of [b, deUmlaut(b)]) {
      for (const cand of [form, `${form}en`, `${form}n`, `${form}e`]) {
        if (data.dictionary[cand]) return data.dictionary[cand];
      }
    }
    return null;
  };

  const direct = tryBase(key);
  if (direct) return direct;

  // Basic inflection fallback for German nouns, adjectives, and verbs
  const suffixes = ["ten", "test", "tet", "est", "end", "en", "er", "es", "em", "st", "te", "e", "n", "s", "t"];
  for (const suf of suffixes) {
    if (key.length - suf.length >= 3 && key.endsWith(suf)) {
      const hit = tryBase(key.slice(0, -suf.length));
      if (hit) return hit;
    }
  }
  return null;
}

export function showGloss(rawWord) {
  const entry = lookupWord(rawWord);
  const box = el.glossBox();
  if (entry) {
    state.vocabBook[entry.lemma] = entry;
    saveState();
    box.innerHTML = "";
    const title = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = entry.lemma;
    title.appendChild(strong);
    const enDiv = document.createElement("div");
    enDiv.style.marginTop = "4px";
    enDiv.style.color = "#4ade80";
    enDiv.textContent = entry.en;
    const deDiv = document.createElement("div");
    deDiv.style.marginTop = "4px";
    deDiv.style.fontSize = "12px";
    deDiv.style.color = "#cbd5e1";
    const em = document.createElement("em");
    em.textContent = "Einfaches Deutsch: ";
    deDiv.appendChild(em);
    deDiv.appendChild(document.createTextNode(entry.simpleDe));
    box.append(title, enDiv, deDiv);
  } else {
    box.innerHTML = "";
    const title = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = rawWord;
    title.appendChild(strong);
    const msg = document.createElement("div");
    msg.className = "muted";
    msg.style.marginTop = "4px";
    msg.textContent = "Kein Eintrag im lokalen Wörterbuch.";
    box.append(title, msg);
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
  el.weapon().textContent = state.bonusAtk > 0 ? `${weapon.name} (+${state.bonusAtk})` : weapon.name;

  const counts = {};
  for (const id of state.inventory) {
    const name = data.items[id]?.name || id;
    counts[name] = (counts[name] || 0) + 1;
  }
  const invStr = Object.entries(counts).map(([k, v]) => (v > 1 ? `${k} ×${v}` : k)).join(", ");
  el.inventory().textContent = invStr ? `Tasche: ${invStr}` : "Tasche: leer";

  const weaponsBox = el.weaponsList();
  if (weaponsBox) {
    const others = state.ownedWeapons.filter((id) => id !== state.weaponId);
    weaponsBox.innerHTML = "";
    if (others.length) {
      const label = document.createElement("span");
      label.textContent = "Weitere Waffen: ";
      weaponsBox.appendChild(label);
      others.forEach((id, idx) => {
        const name = data.items[id]?.name || id;
        if (!state.immersionMode) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "inline-equip";
          btn.textContent = name;
          btn.addEventListener("click", () => commandHandler(`rüste ${name}`));
          weaponsBox.appendChild(btn);
        } else {
          weaponsBox.appendChild(document.createTextNode(idx > 0 ? `, ${name}` : name));
        }
      });
    }
  }

  const fxBox = el.statusEffects();
  if (fxBox) {
    if (state.playerPoisonTurns > 0) {
      fxBox.textContent = `☠️ Vergiftet (${state.playerPoisonTurns} Runden)`;
      fxBox.classList.remove("hidden");
    } else {
      fxBox.textContent = "";
      fxBox.classList.add("hidden");
    }
  }

  const qBox = el.questsList();
  if (qBox) {
    const activeQuests = Object.values(data.npcs)
      .filter((n) => n.quest && state.quests[n.quest.id] === "active")
      .map((n) => n.quest.title);
    qBox.textContent = activeQuests.length ? `Aufgaben: ${activeQuests.join(", ")}` : "";
  }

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
  if (clue && !state.immersionMode) {
    html += `<div class="clue-badge" id="clue-trigger">💡 ${comp.name} weiß etwas über: <strong>${clue.label}</strong> (klicken oder <code>frag ${comp.name.toLowerCase()} nach ${clue.topic}</code>)</div>`;
  } else if (clue) {
    html += `<div class="clue-badge" id="clue-trigger">💡 ${comp.name} weiß etwas über: <strong>${clue.label}</strong></div>`;
  }
  box.innerHTML = html;
  const trigger = document.getElementById("clue-trigger");
  if (trigger && clue && !state.immersionMode) {
    trigger.addEventListener("click", () => commandHandler(`frag ${comp.name.toLowerCase()} nach ${clue.topic}`));
  }
}

function renderMiniMap() {
  const mapEl = el.miniMap();
  mapEl.innerHTML = "";

  const currentRoom = data.rooms[state.roomId];
  const zoneRooms = Object.values(data.rooms).filter((r) => r.zone === currentRoom.zone);
  if (!zoneRooms.length) return;

  const xs = zoneRooms.map((r) => r.x);
  const ys = zoneRooms.map((r) => r.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const cols = maxX - minX + 1;

  mapEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

  const byCoord = {};
  zoneRooms.forEach((r) => {
    byCoord[`${r.x},${r.y}`] = r;
  });

  // Adjacent exits from current room (including unlocked lockedExits)
  const adjacentDirByTarget = {};
  for (const [d, targetId] of Object.entries(currentRoom.exits || {})) {
    adjacentDirByTarget[targetId] = d;
  }
  for (const [d, info] of Object.entries(currentRoom.lockedExits || {})) {
    if (state.flags[info.flag]) adjacentDirByTarget[info.target] = d;
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const cell = document.createElement("div");
      cell.className = "map-cell";
      const room = byCoord[`${x},${y}`];
      if (room && state.visited.includes(room.id)) {
        cell.classList.add("visited");
        if (room.id === state.roomId) cell.classList.add("current");
        if (room.id === "turmspitze") cell.classList.add("boss");
        cell.title = room.name;
        cell.textContent = room.mapCode || room.name.slice(0, 2).toUpperCase();
        const adjDir = adjacentDirByTarget[room.id];
        if (adjDir && !state.combat && !state.minigame && !state.immersionMode) {
          cell.classList.add("clickable");
          cell.addEventListener("click", () => commandHandler(adjDir));
        } else if (room.id !== state.roomId) {
          cell.addEventListener("click", () => log(`🗺️ ${room.name}`, "log-system"));
        }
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

  if (state.immersionMode) {
    const hint = document.createElement("span");
    hint.className = "muted";
    hint.textContent = "Immersion aktiv — tippe Befehle selbst (z.B. hilfe)";
    container.appendChild(hint);
    return;
  }

  if (state.combat) {
    addChip("Angreifen", "angreifen", "combat");
    const weapon = data.items[state.weaponId];
    for (const ab of weapon.abilities) {
      addChip(`${ab.label} (${ab.stamina} Ausd.)`, ab.cmd, "combat");
    }
    if (state.inventory.includes("heiltrank")) {
      addChip("Heiltrank (+30 HP)", "trinken", "combat");
    }
    if (state.inventory.some((id) => id === "gegengift" || id === "gegenden_gift")) {
      addChip("Gegengift", "gegengift", "combat");
    }
    if (state.inventory.includes("apfelkuchen")) {
      addChip("Apfelkuchen (+20 HP)", "apfelkuchen", "combat");
    }
    if (state.inventory.includes("brezel")) {
      addChip("Brezel (+10 HP/+1 Ausd.)", "brezel", "combat");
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
  if (room.trackSwitch && !state.flags[room.trackSwitch.flag]) addChip("Weiche stellen", "weiche stellen");
  if (room.chest && !state.flags[room.chest.flag]) addChip("Kiste öffnen", "öffne kiste");

  const isDark = !!(room.dark && !state.inventory.includes("fackel"));
  if (!isDark) {
    for (const itemId of room.items || []) {
      if (!state.takenItems[`${room.id}:${itemId}`]) {
        const name = data.items[itemId]?.name || itemId;
        addChip(`Nimm ${name}`, `nimm ${name}`);
      }
    }
  }
  for (const npcId of room.npcs || []) {
    const npcName = data.npcs[npcId]?.name || data.companions[npcId]?.name || npcId;
    if (data.npcs[npcId]) {
      addChip(`Sprich mit ${npcName}`, `sprich mit ${npcName}`);
    }
    if (data.companions[npcId] && state.companionId !== npcId) {
      addChip(`Rekrutiere ${npcName}`, `rekrutiere ${npcId}`, "companion");
    }
  }
  if (room.enemy && !state.defeatedEnemies.includes(room.id)) addChip("Angreifen", "angreifen", "combat");
}
