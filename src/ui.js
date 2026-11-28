import { state, data, saveState, hasLight } from "./state.js";
import { track } from "./telemetry.js";
import { pauseCombatTimer } from "./combat.js";
import { getEffectiveEnemyId, getEffectiveAggro, getActiveNpcs, getActiveExamine, isRoomConditionMet, isRoomItemAvailable, getRestCost } from "./parser.js";

const el = {
  log: () => document.getElementById("log"),
  zoneBadge: () => document.getElementById("zone-badge"),
  timeBadge: () => document.getElementById("time-badge"),
  speedSelect: () => document.getElementById("speed-select"),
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
let logSink = null;
export function setCommandHandler(fn) {
  commandHandler = fn;
}
export function setLogSink(fn) {
  logSink = typeof fn === "function" ? fn : null;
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
  const parts = plainText.split(/([A-Za-zÄÖÜäöüßÉé]+)/g);
  return parts
    .map((part, idx) =>
      idx % 2 === 1
        ? `<span class="gloss-word" data-word="${part}">${part}</span>`
        : escapeHtml(part)
    )
    .join("");
}

export function tokenizeToGlossHtml(text) {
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
  if (logSink) logSink(text, cls);
  if (typeof document === "undefined") return;
  const container = el.log();
  if (!container) return;
  const div = document.createElement("div");
  div.className = `log-entry ${cls}`;
  div.innerHTML = tokenizeToGlossHtml(text);
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

export function lookupWord(rawWord) {
  const key = rawWord.toLowerCase();
  if (data.dictionary[key]) return data.dictionary[key];

  // Pass 2: exact-stem suffix matching without de-umlauting so unrelated words don't collide
  const tryExactStem = (stem, allowFinalE) => {
    if (data.dictionary[stem]) return data.dictionary[stem];
    if (data.dictionary[`${stem}en`]) return data.dictionary[`${stem}en`];
    if (data.dictionary[`${stem}n`]) return data.dictionary[`${stem}n`];
    if (allowFinalE && data.dictionary[`${stem}e`]) return data.dictionary[`${stem}e`];
    return null;
  };

  if (key.length >= 3) {
    if (data.dictionary[`${key}en`]) return data.dictionary[`${key}en`];
    if (data.dictionary[`${key}n`]) return data.dictionary[`${key}n`];
  }

  const suffixes = ["ten", "test", "tet", "est", "end", "en", "er", "es", "em", "st", "te", "e", "n", "s", "t"];
  const blockFinalE = new Set(["ten", "te", "t"]);
  for (const suf of suffixes) {
    if (key.length - suf.length >= 3 && key.endsWith(suf)) {
      const hit = tryExactStem(key.slice(0, -suf.length), !blockFinalE.has(suf));
      if (hit) return hit;
    }
  }

  // Pass 3: conservative de-umlaut fallback only when the word actually has an umlaut
  if (/[äöü]/.test(key)) {
    const deUmlaut = (s) => s.replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u");
    const tryDeUmlaut = (stem) => {
      const u = deUmlaut(stem);
      return data.dictionary[u] || data.dictionary[`${u}en`] || data.dictionary[`${u}n`] || null;
    };
    if (key.length >= 5) {
      const hit = tryDeUmlaut(key);
      if (hit) return hit;
    }
    for (const suf of suffixes) {
      if (key.length - suf.length >= 4 && key.endsWith(suf)) {
        const hit = tryDeUmlaut(key.slice(0, -suf.length));
        if (hit) return hit;
      }
    }
  }
  return null;
}

export function showGloss(rawWord) {
  pauseCombatTimer("Wörterbuch");
  const entry = lookupWord(rawWord);
  track("gloss_lookup", { word: rawWord, hit: !!entry, lemma: entry?.lemma || null });
  if (entry) {
    state.vocabBook[entry.lemma] = entry;
    saveState();
  }
  if (typeof document === "undefined") return entry;
  const box = el.glossBox();
  if (!box) return entry;
  if (entry) {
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
  const vc = el.vocabCount();
  if (vc) vc.textContent = Object.keys(state.vocabBook).length;
  return entry;
}

export function renderHud() {
  if (typeof document === "undefined" || !el.zoneBadge()) return;
  const room = data.rooms[state.roomId];
  const zone = data.zones[room.zone];
  const weapon = data.items[state.weaponId];

  const badge = el.zoneBadge();
  badge.textContent = `${zone.name} (${zone.cefr})`;
  badge.style.color = zone.color;
  badge.style.borderColor = zone.color;

  const tBadge = el.timeBadge();
  if (tBadge) {
    const isNight = state.world.timeOfDay === "nacht";
    tBadge.textContent = isNight
      ? `🌙 Nacht ${state.world.dayCount} (nachts)`
      : `☀️ Tag ${state.world.dayCount} (tagsüber)`;
    tBadge.classList.toggle("night", isNight);
  }

  const speedSel = el.speedSelect();
  if (speedSel && speedSel.value !== state.combatSpeed) {
    speedSel.value = state.combatSpeed;
  }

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
    const fx = [];
    if (state.playerPoisonTurns > 0) fx.push(`☠️ Vergiftet (${state.playerPoisonTurns} Runden)`);
    if (state.torchCharges > 0 && !state.inventory.includes("laterne")) {
      const rem = Math.max(0, state.torchCharges - 1);
      fx.push(rem === 0 ? "🔥 Fackel: verglimmt" : `🔥 Fackel: ${rem} ${rem === 1 ? "Schritt" : "Schritte"}`);
    }
    if (fx.length) {
      fxBox.textContent = fx.join(" • ");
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
    const activeBounties = (state.world.bounties?.active || []).filter((b) => b.status === "active").length;
    const parts = [];
    if (activeQuests.length) parts.push(`Aufgaben: ${activeQuests.join(", ")}`);
    if (activeBounties) parts.push(`Brett: ${activeBounties} aktiv`);
    qBox.textContent = parts.join(" • ");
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
    box.innerHTML = `<span class="muted">Kein Begleiter (+20% Solo-Mut-Bonus). Besuche die Taverne!</span>`;
    return;
  }
  const comp = data.companions[state.companionId];
  const rawClue = comp.clues?.[state.roomId];
  const clue = rawClue && isRoomConditionMet(rawClue.when, data.rooms[state.roomId]) ? rawClue : null;
  let html = `
    <div><strong>${comp.name}</strong> <span class="pill">${comp.cefr}</span></div>
    <div class="muted" style="margin-top:2px">${comp.role} • Stil: ${state.companionStance === "defensive" ? "Vorsichtig" : "Offensiv"}</div>
    <div class="muted" style="margin-top:4px">Befehl: <code>${comp.order.cmd}</code> ${state.companionCooldown > 0 ? `(CD: ${state.companionCooldown})` : "(Bereit)"}</div>
  `;
  if (!state.immersionMode && !state.combat && !state.minigame && !state.typingGame && !state.roleplayGame) {
    html += `<div style="margin-top:4px"><button type="button" class="inline-equip" id="btn-dismiss-comp">Entlassen</button></div>`;
  }
  if (clue && !state.immersionMode) {
    html += `<div class="clue-badge" id="clue-trigger">💡 ${comp.name} weiß etwas über: <strong>${clue.label}</strong> (klicken oder <code>frag ${comp.name.toLowerCase()} nach ${clue.topic}</code>)</div>`;
  } else if (clue) {
    html += `<div class="clue-badge" id="clue-trigger">💡 ${comp.name} weiß etwas über: <strong>${clue.label}</strong></div>`;
  }
  box.innerHTML = html;
  const dismissBtn = document.getElementById("btn-dismiss-comp");
  if (dismissBtn) {
    dismissBtn.addEventListener("click", () => commandHandler(`entlasse ${comp.id}`));
  }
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
  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);

  const fullW = maxX - minX + 1;
  const fullH = maxY - minY + 1;
  const useViewport = fullW > 5 || fullH > 5;

  if (useViewport) {
    const viewCols = Math.min(5, fullW);
    const viewRows = Math.min(5, fullH);
    const halfX = Math.floor(viewCols / 2);
    const halfY = Math.floor(viewRows / 2);
    const origMinX = minX;
    const origMaxX = maxX;
    const origMinY = minY;
    const origMaxY = maxY;
    minX = Math.max(origMinX, Math.min(currentRoom.x - halfX, origMaxX - viewCols + 1));
    maxX = minX + viewCols - 1;
    minY = Math.max(origMinY, Math.min(currentRoom.y - halfY, origMaxY - viewRows + 1));
    maxY = minY + viewRows - 1;
  }

  const cols = maxX - minX + 1;
  mapEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

  const byCoord = {};
  zoneRooms.forEach((r) => {
    byCoord[`${r.x},${r.y}`] = r;
  });

  const adjacentDirByTarget = {};
  for (const [d, targetId] of Object.entries(currentRoom.exits || {})) {
    adjacentDirByTarget[targetId] = d;
  }
  for (const [d, info] of Object.entries(currentRoom.lockedExits || {})) {
    if (state.world.roomFlags[info.flag]) adjacentDirByTarget[info.target] = d;
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const cell = document.createElement("div");
      cell.className = "map-cell";
      const room = byCoord[`${x},${y}`];
      if (room && state.visited.includes(room.id)) {
        cell.classList.add("visited");
        if (room.id === state.roomId) cell.classList.add("current");
        if (room.id === "turmspitze" || room.id === "glockenkrypta") cell.classList.add("boss");
        cell.title = room.name;
        cell.textContent = room.mapCode || room.name.slice(0, 2).toUpperCase();
        const adjDir = adjacentDirByTarget[room.id];
        if (adjDir && !state.combat && !state.minigame && !state.typingGame && !state.roleplayGame && !state.immersionMode) {
          cell.classList.add("clickable");
          cell.addEventListener("click", () => commandHandler(adjDir));
        } else if (room.id !== state.roomId) {
          cell.addEventListener("click", () => log(`🗺️ ${room.name}`, "log-system"));
        }
      }
      mapEl.appendChild(cell);
    }
  }

  if (useViewport) {
    const visitedInZone = zoneRooms.filter((r) => state.visited.includes(r.id));
    const dirs = [];
    if (visitedInZone.some((r) => r.y < minY)) dirs.push("▲ N");
    if (visitedInZone.some((r) => r.y > maxY)) dirs.push("▼ S");
    if (visitedInZone.some((r) => r.x < minX)) dirs.push("◄ W");
    if (visitedInZone.some((r) => r.x > maxX)) dirs.push("► O");
    if (dirs.length) {
      const hint = document.createElement("div");
      hint.className = "map-edge-hint";
      hint.style.gridColumn = `1 / span ${cols}`;
      hint.textContent = `Weitere Räume: ${dirs.join("  ")}`;
      mapEl.appendChild(hint);
    }
  }
}

function renderChips() {
  const container = el.chips();
  container.innerHTML = "";
  if (state.minigame || state.typingGame || state.roleplayGame) return;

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
    if (state.inventory.includes("heiltrank")) addChip("Heiltrank (+30 HP)", "trinken", "combat");
    if (state.inventory.some((id) => id === "gegengift" || id === "gegenden_gift")) addChip("Gegengift", "gegengift", "combat");
    if (state.inventory.includes("apfelkuchen")) addChip("Apfelkuchen (+20 HP)", "apfelkuchen", "combat");
    if (state.inventory.includes("brezel")) addChip("Brezel (+10 HP/+1 Ausd.)", "brezel", "combat");
    if (state.inventory.includes("kraeutertee")) addChip("Kräutertee (+15 HP/+2 Ausd.)", "kraeutertee", "combat");
    if (state.companionId && state.companionCooldown === 0) {
      const comp = data.companions[state.companionId];
      const exhausted =
        (comp.order.effect === "taunt" && (state.combat.tauntsUsed || 0) >= 2) ||
        (comp.order.effect === "heal" && (state.combat.miraHealsUsed || 0) >= 3);
      if (!exhausted) addChip(comp.order.label, comp.order.cmd, "companion");
    }
    addChip("Fliehen", "fliehen");
    return;
  }

  const room = data.rooms[state.roomId];
  const dirLabels = { n: "Nord (n)", s: "Süd (s)", o: "Ost (o)", w: "West (w)", u: "Hinab (u)", h: "Hinauf (h)" };
  for (const dir of Object.keys(room.exits || {})) {
    addChip(dirLabels[dir] || dir, dir);
  }
  if (room.lockedExits) {
    for (const [dir, info] of Object.entries(room.lockedExits)) {
      const unlocked = state.world.roomFlags[info.flag] || (info.flag === "cellarUnlocked" && state.inventory.includes("kellerschluessel"));
      if (unlocked) addChip(dirLabels[dir] || dir, dir);
    }
  }

  if (room.id === "marktplatz") addChip("Anschlagbrett", "brett");
  if (room.trainer) addChip("Üben (Gold)", "üben");
  if (room.typingStation) addChip("Abschreiben (Tippen)", "tippen");
  if (room.roleplayStation) addChip("Rollenspiel (Dialog)", "rollenspiel");
  if (room.shop) addChip("Laden", "laden");
  if (room.safeRest) addChip(`Ruhen (${getRestCost()}g)`, "ruhen");
  if (room.chapelBlessing && state.chapelUsedPhase !== `${state.world.dayCount}:${state.world.timeOfDay}`) {
    addChip("Beten (+15 HP)", "beten");
  }
  if (room.safeWait || room.safeRest) addChip("Warten (Tag/Nacht)", "warten");
  if (room.healingSpring && state.springUsedPhase !== `${state.world.dayCount}:${state.world.timeOfDay}`) {
    addChip("Quelle trinken", "quelle trinken");
  }
  if (room.id === "kraeutergarten" && state.playerPoisonTurns > 0) {
    addChip("Entgiften (Anneliese)", "entgiften");
  }
  if (room.lever && !state.world.roomFlags[room.lever.flag]) addChip("Hebel ziehen", "hebel ziehen");
  if (room.barrelSwitch && !state.world.roomFlags[room.barrelSwitch.flag]) addChip("Fass drehen", "fass drehen");
  if (room.gateSwitch && !state.world.roomFlags[room.gateSwitch.flag]) addChip("Tor öffnen", "tor öffnen");
  if (room.trackSwitch && !state.world.roomFlags[room.trackSwitch.flag]) addChip("Weiche stellen", "weiche stellen");
  if (room.chest && !state.world.roomFlags[room.chest.flag]) addChip("Kiste öffnen", "öffne kiste");
  if (room.id === "unterirdischer_kanal" && !state.world.roomFlags.cryptDrained) {
    if (state.chimeSequence.length < 3) {
      addChip("Läute Morgen", "läute morgen");
      addChip("Läute Abend", "läute abend");
      addChip("Läute Mitternacht", "läute mitternacht");
    } else {
      addChip("Schleuse öffnen", "schleuse öffnen");
    }
  }

  const isDark = !!((room.dark || (room.nightDark && state.world.timeOfDay === "nacht")) && !hasLight());
  const effEnemy = getEffectiveEnemyId(room);
  const effAggro = effEnemy ? getEffectiveAggro(data.enemies[effEnemy]) : "passive";
  const lootBlocked = !!(effEnemy && !data.enemies[effEnemy]?.repeatable && effAggro === "passive");
  const lootRisk = !!(effEnemy && !data.enemies[effEnemy]?.repeatable && effAggro === "territorial");
  if (!isDark) {
    if (!lootBlocked) {
      for (const itemId of room.items || []) {
        if (isRoomItemAvailable(room, itemId)) {
          const name = data.items[itemId]?.name || itemId;
          addChip(lootRisk ? `Nimm ${name} (⚠️)` : `Nimm ${name}`, `nimm ${name}`);
        }
      }
    }
    const ex = getActiveExamine(room);
    for (const [k, v] of Object.entries(ex)) {
      if (k !== "anschlagbrett") addChip(`Untersuche ${v.label}`, `untersuchen ${k}`);
    }
  }
  for (const npcId of getActiveNpcs(room)) {
    const npcName = data.npcs[npcId]?.name || data.companions[npcId]?.name || npcId;
    if (data.npcs[npcId]) addChip(`Sprich mit ${npcName}`, `sprich mit ${npcName}`);
    if (data.companions[npcId] && state.companionId !== npcId) addChip(`Rekrutiere ${npcName}`, `rekrutiere ${npcId}`, "companion");
  }
  const effectiveEnemy = getEffectiveEnemyId(room);
  if (effectiveEnemy) {
    const label = data.enemies[effectiveEnemy]?.repeatable ? "Übungskampf" : "Angreifen";
    addChip(label, "angreifen", "combat");
  }
}
