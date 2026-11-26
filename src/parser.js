import { state, data, saveState } from "./state.js";
import { log, renderHud } from "./ui.js";
import { startCombat, handleCombatAction } from "./combat.js";
import { startMinigame } from "./minigame.js";

function normalize(input) {
  return input
    .trim()
    .toLowerCase()
    .replace(/ae/g, "ä")
    .replace(/oe/g, "ö")
    .replace(/ue/g, "ü");
}

export function describeRoom() {
  const room = data.rooms[state.roomId];
  log(`\n📍 ${room.name}`, "log-room-title");
  log(room.desc, "log-room");

  const exits = Object.keys(room.exits).map(d => d.toUpperCase());
  if (room.lockedExits) {
    for (const [d, info] of Object.entries(room.lockedExits)) {
      if (state.flags[info.flag]) exits.push(d.toUpperCase());
    }
  }
  log(`Ausgänge: ${exits.join(", ")}`, "log-system");

  const availableItems = (room.items || []).filter(i => !state.takenItems[`${room.id}:${i}`]);
  if (availableItems.length) {
    const names = availableItems.map(i => data.items[i]?.name || i).join(", ");
    log(`Hier liegt: ${names} (tippe 'nimm [gegenstand]').`, "log-system");
  }

  if (room.enemy && !state.defeatedEnemies.includes(room.id)) {
    const enemy = data.enemies[room.enemy];
    log(`⚠️ Gefahr: ${enemy.name} lauert hier! Tippe 'angreifen', um den Kampf zu beginnen.`, "log-warn");
  }

  if (state.companionId) {
    const comp = data.companions[state.companionId];
    if (comp.roomBanter?.[room.id]) {
      log(comp.roomBanter[room.id], "log-companion");
    }
  }
}

export function parseCommand(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed) return;
  log(`> ${trimmed}`, "log-cmd");

  const clean = trimmed.toLowerCase();
  const norm = normalize(trimmed);

  // Reactive companion prompt (ja / nein)
  if (state.pendingPrompt) {
    if (clean === "ja" || clean === "j") {
      state.hp = Math.min(state.maxHp, state.hp + state.pendingPrompt.amount);
      log(`${state.pendingPrompt.name} hilft dir schnell (+${state.pendingPrompt.amount} HP).`, "log-companion");
      state.pendingPrompt = null;
      saveState();
      renderHud();
      return;
    }
    if (clean === "nein" || clean === "n") {
      log(`${state.pendingPrompt.name} nickt: „Alles klar, sag einfach Bescheid.“`, "log-companion");
      state.pendingPrompt = null;
      renderHud();
      return;
    }
  }

  // Stance commands work anytime
  if (state.companionId && (clean === "sei vorsichtig" || clean === "vorsichtig")) {
    state.companionStance = "defensive";
    log(data.companions[state.companionId].stances.defensive, "log-companion");
    saveState();
    renderHud();
    return;
  }
  if (state.companionId && (clean === "gib alles" || clean === "offensiv")) {
    state.companionStance = "aggressive";
    log(data.companions[state.companionId].stances.aggressive, "log-companion");
    saveState();
    renderHud();
    return;
  }

  // Combat routing
  if (state.combat) {
    if (handleCombatAction(norm) || handleCombatAction(clean)) return;
    log("Im Kampf kannst du 'angreifen', deine Waffenfähigkeiten, deinen Begleiterbefehl, 'trinken' oder 'fliehen' nutzen.", "log-warn");
    return;
  }

  // Movement
  const dirMap = {
    n: "n", nord: "n", norden: "n", north: "n",
    s: "s", süd: "s", süden: "s", sued: "s", sueden: "s", south: "s",
    o: "o", ost: "o", osten: "o", east: "o",
    w: "w", west: "w", westen: "w"
  };
  if (dirMap[clean] || dirMap[norm]) {
    if (["north", "south", "east", "west"].includes(clean)) {
      log("Tipp: Auf Deutsch kannst du einfach n, s, o oder w tippen!", "log-system");
    }
    move(dirMap[clean] || dirMap[norm]);
    return;
  }

  const room = data.rooms[state.roomId];

  if (["schauen", "look", "umsehen", "l"].includes(clean)) {
    describeRoom();
    return;
  }

  if (["hilfe", "help", "?"].includes(clean)) {
    log("Befehle: n/s/o/w (gehen), schauen, nimm [ding], laden, kaufen [ding], rüste [waffe], üben, ruhen, rekrutiere [lukas/mira], frag [name] nach [thema], angreifen, hebel ziehen.", "log-system");
    return;
  }

  if (clean === "üben" || clean === "ueben" || clean === "practice") {
    if (!room.trainer) {
      log("Hier gibt es keinen Trainer. Besuche Clara (Marktstand), Bram (Mineneingang) oder Helena (Turmvorhof).", "log-warn");
      return;
    }
    startMinigame(room.trainer);
    return;
  }

  if (clean === "ruhen" || clean === "rest") {
    if (!room.safeRest) {
      log("Du kannst dich nur in der Taverne sicher ausruhen.", "log-warn");
      return;
    }
    state.hp = state.maxHp;
    state.stamina = state.maxStamina;
    log("Du ruhst dich am warmen Kaminfeuer aus. HP und Ausdauer sind wieder voll!", "log-success");
    saveState();
    renderHud();
    return;
  }

  if (clean === "hebel ziehen" || clean === "hebel") {
    if (room.lever && !state.flags[room.lever.flag]) {
      state.flags[room.lever.flag] = true;
      log(room.lever.text, "log-success");
      saveState();
      renderHud();
    } else {
      log("Hier gibt es keinen Hebel zu ziehen.", "log-system");
    }
    return;
  }

  if (clean === "angreifen" || clean === "attack") {
    if (room.enemy && !state.defeatedEnemies.includes(room.id)) {
      startCombat(room.enemy);
    } else {
      log("Hier gibt es keinen Gegner.", "log-system");
    }
    return;
  }

  if (clean === "laden" || clean === "shop") {
    if (!room.shop) {
      log("Hier gibt es keinen Laden. Besuche Konrads Schmiede im Norden des Dorfplatzes.", "log-warn");
      return;
    }
    log("⚒️ Konrads Schmiede — Angebot:", "log-room-title");
    room.shop.forEach(id => {
      const it = data.items[id];
      const owned = state.ownedWeapons.includes(id) ? " [Im Besitz]" : "";
      log(`- ${it.name} (${it.price} Gold)${owned}: ${it.desc}`, "log-room");
    });
    log("Tippe `kaufen [name]` oder `rüste [waffe]`.", "log-system");
    return;
  }

  if (clean.startsWith("kaufen ") || clean.startsWith("buy ")) {
    const target = clean.replace(/^(kaufen|buy)\s+/, "");
    if (!room.shop) {
      log("Hier kannst du nichts kaufen.", "log-warn");
      return;
    }
    const foundId = room.shop.find(id => data.items[id].name.toLowerCase().includes(target) || id.includes(target));
    if (!foundId) {
      log("Diesen Gegenstand führt Konrad nicht.", "log-warn");
      return;
    }
    const item = data.items[foundId];
    if (item.type === "weapon" && state.ownedWeapons.includes(foundId)) {
      state.weaponId = foundId;
      log(`Du rüstest ${item.name} wieder aus.`, "log-success");
      saveState();
      renderHud();
      return;
    }
    if (state.gold < item.price) {
      log(`Nicht genug Gold! Du brauchst ${item.price} Gold (aktuell: ${state.gold}).`, "log-warn");
      return;
    }
    state.gold -= item.price;
    if (item.type === "weapon") {
      state.ownedWeapons.push(foundId);
      state.weaponId = foundId;
      log(`Du kaufst und rüstest ${item.name} aus! Neue Fähigkeiten freigeschaltet.`, "log-success");
    } else {
      state.inventory.push(foundId);
      log(`Du kaufst ${item.name} und steckst ihn in deine Tasche.`, "log-success");
    }
    saveState();
    renderHud();
    return;
  }

  if (clean.startsWith("rüste ") || clean.startsWith("rueste ") || clean.startsWith("equip ")) {
    const target = clean.replace(/^(rüste|rueste|equip)\s+/, "");
    const foundId = state.ownedWeapons.find(id => data.items[id].name.toLowerCase().includes(target) || id.includes(target));
    if (!foundId) {
      log("Diese Waffe besitzt du nicht.", "log-warn");
      return;
    }
    state.weaponId = foundId;
    log(`Du rüstest ${data.items[foundId].name} aus.`, "log-success");
    saveState();
    renderHud();
    return;
  }

  if (clean.startsWith("nimm ") || clean.startsWith("take ")) {
    const target = clean.replace(/^(nimm|take)\s+/, "");
    const available = (room.items || []).filter(i => !state.takenItems[`${room.id}:${i}`]);
    const foundId = available.find(i => data.items[i]?.name.toLowerCase().includes(target) || i.includes(target));
    if (!foundId) {
      log("Das kannst du hier nicht mitnehmen.", "log-warn");
      return;
    }
    state.takenItems[`${room.id}:${foundId}`] = true;
    state.inventory.push(foundId);
    log(`Du nimmst ${data.items[foundId].name} und steckst den Gegenstand in deine Tasche.`, "log-success");
    saveState();
    renderHud();
    return;
  }

  if (clean.startsWith("rekrutiere ")) {
    const who = clean.replace(/^rekrutiere\s+/, "");
    if (!room.npcs?.includes(who) || !data.companions[who]) {
      log("Diese Person kannst du hier nicht rekrutieren. Besuche die Taverne!", "log-warn");
      return;
    }
    state.companionId = who;
    state.companionCooldown = 0;
    log(data.companions[who].recruitText, "log-companion");
    saveState();
    renderHud();
    return;
  }

  if (clean.startsWith("frag ")) {
    if (!state.companionId) {
      log("Du hast keinen Begleiter dabei.", "log-warn");
      return;
    }
    const comp = data.companions[state.companionId];
    const clue = comp.clues?.[state.roomId];
    if (clue && (clean.includes(clue.topic) || clean.includes(clue.label.toLowerCase()))) {
      log(clue.answer, "log-companion");
    } else {
      log(`${comp.name} schüttelt den Kopf: „Darüber weiß ich hier nichts Besonderes.“`, "log-companion");
    }
    return;
  }

  if (clean === "trinken" || clean === "benutze heiltrank") {
    const idx = state.inventory.indexOf("heiltrank");
    if (idx === -1) {
      log("Du hast keinen Heiltrank.", "log-warn");
      return;
    }
    state.inventory.splice(idx, 1);
    state.hp = Math.min(state.maxHp, state.hp + 30);
    log("Du trinkst einen Heiltrank (+30 HP).", "log-success");
    saveState();
    renderHud();
    return;
  }

  log("Diesen Befehl kenne ich nicht. Tippe 'hilfe' für eine Übersicht.", "log-warn");
}

function move(dir) {
  const room = data.rooms[state.roomId];
  let nextId = room.exits[dir];

  if (!nextId && room.lockedExits?.[dir]) {
    const lock = room.lockedExits[dir];
    if (state.flags[lock.flag]) {
      nextId = lock.target;
    } else {
      log(lock.desc, "log-warn");
      return;
    }
  }

  if (!nextId) {
    log("In diese Richtung gibt es keinen Weg.", "log-warn");
    return;
  }

  state.roomId = nextId;
  if (!state.visited.includes(nextId)) state.visited.push(nextId);
  saveState();
  describeRoom();
  renderHud();
}
