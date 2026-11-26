import {
  state,
  data,
  addXp,
  saveState,
  saveToSlot,
  loadFromSlot,
  getSlotSummaries,
  foldUmlauts
} from "./state.js";
import { log, renderHud } from "./ui.js";
import { startCombat, handleCombatAction } from "./combat.js";
import { startMinigame, handleMinigameCommand } from "./minigame.js";

function getPronoun(item) {
  if (item.gender === "f") return "sie";
  if (item.gender === "n") return "es";
  return "ihn";
}

function getNpcStatusTag(npcId) {
  const npc = data.npcs[npcId];
  if (!npc?.quest) return "";
  const q = npc.quest;
  const status = state.quests[q.id];
  if (status === "completed") return "";
  if (q.requireItem && state.inventory.includes(q.requireItem)) return " ✅";
  if (!status) return " ❗";
  return "";
}

export function describeRoom() {
  const room = data.rooms[state.roomId];
  const isDark = !!(room.dark && !state.inventory.includes("fackel"));

  log(`\n📍 ${room.name}`, "log-room-title");
  if (isDark) {
    log("🌑 Es ist hier unten stockdunkel! Ohne eine Fackel erkennst du kaum Details und kämpfst unsicher.", "log-warn");
  } else {
    if (room.dark && state.inventory.includes("fackel")) {
      log("🔥 Deine Fackel wirft warmes Licht an die feuchten Felswände.", "log-system");
    }
    log(room.desc, "log-room");
  }

  const exits = Object.keys(room.exits).map((d) => d.toUpperCase());
  if (room.lockedExits) {
    for (const [d, info] of Object.entries(room.lockedExits)) {
      if (state.flags[info.flag]) exits.push(d.toUpperCase());
    }
  }
  log(`Ausgänge: ${exits.join(", ")}`, "log-system");

  if (room.npcs?.length) {
    const npcLabels = room.npcs.map((id) => {
      const npc = data.npcs[id];
      const name = npc?.name || data.companions[id]?.name || id;
      return `${name}${getNpcStatusTag(id)}`;
    });
    log(`Personen hier: ${npcLabels.join(", ")} (tippe \`sprich mit [name]\`)`, "log-system");
  }

  const availableItems = (room.items || []).filter((i) => !state.takenItems[`${room.id}:${i}`]);
  if (availableItems.length && !isDark) {
    const names = availableItems.map((i) => data.items[i]?.name || i).join(", ");
    log(`Hier liegt: ${names} (tippe \`nimm [gegenstand]\`).`, "log-system");
  }

  if (!isDark && room.examine && Object.keys(room.examine).length) {
    const objs = Object.values(room.examine).map((e) => e.label).join(", ");
    log(`Untersuchen: ${objs} (tippe \`untersuchen [ziel]\`).`, "log-system");
  }

  if (room.trackSwitch && !state.flags[room.trackSwitch.flag]) {
    log("🛤️ Eine verrostete Weiche blockiert die Gleise nach Osten (`weiche stellen`).", "log-system");
  }

  if (room.chest && !state.flags[room.chest.flag]) {
    log("🧰 Eine verschlossene Schatzkiste steht in der Ecke (`öffne kiste`).", "log-system");
  }

  if (room.enemy && !state.defeatedEnemies.includes(room.id)) {
    const enemy = data.enemies[room.enemy];
    const msg = enemy.repeatable
      ? `🥊 Übungsziel: ${enemy.name} steht bereit (\`angreifen\`).`
      : `⚠️ Gefahr: ${enemy.name} lauert hier! Tippe \`angreifen\`, um den Kampf zu beginnen.`;
    log(msg, enemy.repeatable ? "log-system" : "log-warn");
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

  if (state.minigame) {
    handleMinigameCommand(trimmed);
    return;
  }

  const folded = foldUmlauts(trimmed);

  // Reactive companion prompt (ja / nein — never hijack 'n' for Nord!)
  if (state.pendingPrompt) {
    if (folded === "ja" || folded === "j") {
      state.hp = Math.min(state.maxHp, state.hp + state.pendingPrompt.amount);
      log(`${state.pendingPrompt.name} hilft dir schnell (+${state.pendingPrompt.amount} HP).`, "log-companion");
      state.pendingPrompt = null;
      saveState();
      renderHud();
      return;
    }
    if (folded === "nein") {
      log(`${state.pendingPrompt.name} nickt: „Alles klar, sag einfach Bescheid.“`, "log-companion");
      state.pendingPrompt = null;
      saveState();
      renderHud();
      return;
    }
  }

  // Stance commands work anytime
  if (state.companionId && (folded === "sei vorsichtig" || folded === "vorsichtig")) {
    state.companionStance = "defensive";
    log(data.companions[state.companionId].stances.defensive, "log-companion");
    saveState();
    renderHud();
    return;
  }
  if (state.companionId && (folded === "gib alles" || folded === "offensiv")) {
    state.companionStance = "aggressive";
    log(data.companions[state.companionId].stances.aggressive, "log-companion");
    saveState();
    renderHud();
    return;
  }

  // Combat routing
  if (state.combat) {
    if (handleCombatAction(trimmed)) return;
    log("Im Kampf kannst du `angreifen`, deine Waffenfähigkeiten, deinen Begleiterbefehl, `trinken`, `gegengift` oder `fliehen` nutzen.", "log-warn");
    return;
  }

  // Movement
  const dirMap = {
    n: "n", nord: "n", norden: "n", north: "n",
    s: "s", sued: "s", sueden: "s", south: "s",
    o: "o", ost: "o", osten: "o", east: "o",
    w: "w", west: "w", westen: "w"
  };
  if (dirMap[folded]) {
    if (["north", "south", "east", "west"].includes(folded)) {
      log("Tipp: Auf Deutsch kannst du einfach `n`, `s`, `o` oder `w` tippen!", "log-system");
    }
    move(dirMap[folded]);
    return;
  }

  const room = data.rooms[state.roomId];

  if (["schauen", "look", "umsehen", "l"].includes(folded)) {
    describeRoom();
    return;
  }

  if (["hilfe", "help", "?"].includes(folded)) {
    log(
      "Befehle: `n`/`s`/`o`/`w` (gehen), `schauen`, `untersuchen [ziel]`, `sprich mit [name]`, `frag [name] nach [thema]`, `nimm [ding]`, `öffne kiste`, `laden`, `kaufen [ding]`, `rüste [waffe]`, `üben`, `ruhen`, `rekrutiere [lukas/mira]`, `angreifen`, `trinken`, `gegengift`, `inventar`, `aufgaben`, `speichern [1-3]`, `fortsetzen [1-3]`, `spielstand`, `hebel ziehen`, `weiche stellen`.",
      "log-system"
    );
    return;
  }

  if (folded === "speichern" || folded === "save") {
    saveState();
    log("💾 Aktueller Spielstand automatisch gespeichert. Mit `speichern 1`–`3` legst du einen festen Slot an.", "log-success");
    return;
  }

  if (/^speichern\s+[123]$/.test(folded)) {
    const slotId = folded.split(/\s+/)[1];
    const saved = saveToSlot(slotId);
    if (saved) {
      log(`💾 Spielstand in Slot ${slotId} gespeichert (${saved.meta.roomName}, Level ${saved.meta.level}).`, "log-success");
    } else {
      log("Spielstand konnte nicht gespeichert werden.", "log-warn");
    }
    return;
  }

  if (/^(fortsetzen|spielstand laden)\s+[123]$/.test(folded)) {
    const slotId = folded.split(/\s+/).pop();
    const res = loadFromSlot(slotId);
    if (!res.ok) {
      log(`Slot ${slotId} ist leer oder ungültig.`, "log-warn");
      return;
    }
    log(`💾 Spielstand aus Slot ${slotId} fortgesetzt (Level ${res.meta.level}, ${res.meta.gold} Gold).`, "log-success");
    describeRoom();
    renderHud();
    return;
  }

  if (["spielstand", "spielstaende", "fortsetzen"].includes(folded)) {
    const { auto, slots } = getSlotSummaries();
    const lines = [];
    if (auto) {
      lines.push(`• Auto-Save: ${auto.meta.roomName} (Level ${auto.meta.level}, ${auto.meta.gold} Gold)`);
    }
    for (const s of slots) {
      lines.push(
        s.empty
          ? `• Slot ${s.id}: leer (\`speichern ${s.id}\`)`
          : `• Slot ${s.id}: ${s.meta.roomName} (Level ${s.meta.level}, ${s.meta.gold} Gold) — \`fortsetzen ${s.id}\``
      );
    }
    lines.push("Tipp: Über den Button **Spielstand** oben kannst du auch JSON-Dateien exportieren & laden.");
    log("💾 Speicherstände:\n" + lines.join("\n"), "log-system");
    return;
  }

  if (["inventar", "tasche", "i", "waffen", "status"].includes(folded)) {
    const counts = {};
    for (const id of state.inventory) {
      const name = data.items[id]?.name || id;
      counts[name] = (counts[name] || 0) + 1;
    }
    const invList = Object.entries(counts).map(([k, v]) => (v > 1 ? `${k} ×${v}` : k)).join(", ") || "leer";
    const weapons = state.ownedWeapons
      .map((id) => `${data.items[id]?.name || id}${id === state.weaponId ? " [ausgerüstet]" : ""}`)
      .join(", ");
    log(`🎒 Tasche: ${invList}`, "log-system");
    log(`⚔️ Waffen: ${weapons}`, "log-system");
    if (state.bonusAtk > 0) log(`✨ Bonus-Schaden: +${state.bonusAtk} ATK`, "log-system");
    if (state.playerPoisonTurns > 0) log(`☠️ Vergiftet (noch ${state.playerPoisonTurns} Runden)`, "log-danger");
    return;
  }

  if (["aufgaben", "quests", "quest"].includes(folded)) {
    const active = [];
    const done = [];
    for (const npc of Object.values(data.npcs)) {
      if (!npc.quest) continue;
      const st = state.quests[npc.quest.id];
      if (st === "active") active.push(`• ${npc.quest.title} (${npc.name}): ${npc.quest.summary}`);
      if (st === "completed") done.push(`• ✅ ${npc.quest.title}`);
    }
    if (!active.length && !done.length) {
      log("Du hast noch keine Aufgaben angenommen. Sprich mit den Bewohnern im Dorf (`sprich mit [name]`)!", "log-system");
      return;
    }
    if (active.length) log("📜 Aktive Aufgaben:\n" + active.join("\n"), "log-system");
    if (done.length) log("🏆 Erledigte Aufgaben:\n" + done.join("\n"), "log-success");
    return;
  }

  if (folded === "ueben" || folded === "practice") {
    if (!room.trainer) {
      log("Hier gibt es keinen Trainer. Besuche Clara (Marktstand), Bram (Mineneingang) oder Helena (Turmvorhof).", "log-warn");
      return;
    }
    startMinigame(room.trainer);
    return;
  }

  if (folded === "ruhen" || folded === "rest") {
    if (!room.safeRest) {
      log("Du kannst dich nur in der Taverne sicher ausruhen.", "log-warn");
      return;
    }
    state.hp = state.maxHp;
    state.stamina = state.maxStamina;
    state.playerPoisonTurns = 0;
    log("Du ruhst dich am warmen Kaminfeuer aus. HP, Ausdauer und Zustand sind wieder voll hergestellt!", "log-success");
    saveState();
    renderHud();
    return;
  }

  if (folded === "hebel ziehen" || folded === "hebel") {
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

  if (folded === "weiche stellen" || folded === "weiche" || folded === "lore schieben" || folded === "lore") {
    if (room.trackSwitch && !state.flags[room.trackSwitch.flag]) {
      state.flags[room.trackSwitch.flag] = true;
      log(room.trackSwitch.text, "log-success");
      saveState();
      renderHud();
    } else {
      log("Hier gibt es keine Weiche zu stellen.", "log-system");
    }
    return;
  }

  if (folded.startsWith("oeffne ") || folded === "oeffne" || folded === "kiste") {
    const target = folded === "kiste" ? "kiste" : folded.replace(/^oeffne\s*/, "");
    if (!room.chest) {
      log("Hier gibt es nichts zu öffnen.", "log-system");
      return;
    }
    if (target && !foldUmlauts(room.chest.label).includes(target) && !"schatzkiste".includes(target)) {
      log("Das kannst du hier nicht öffnen.", "log-warn");
      return;
    }
    if (state.flags[room.chest.flag]) {
      log("Die Schatzkiste ist bereits leer.", "log-system");
      return;
    }
    if (room.enemy && !state.defeatedEnemies.includes(room.id)) {
      log(`⚠️ ${data.enemies[room.enemy].name} bewacht die Kiste noch! Besiege den Gegner zuerst.`, "log-warn");
      return;
    }
    const keyId = room.chest.requireItem;
    if (keyId && !state.inventory.includes(keyId)) {
      log(`Die Kiste ist fest verschlossen. Du brauchst: ${data.items[keyId]?.name || keyId}.`, "log-warn");
      return;
    }
    state.flags[room.chest.flag] = true;
    state.gold += room.chest.gold || 0;
    for (const itemId of room.chest.items || []) {
      const it = data.items[itemId];
      if (it?.maxHpBonus) {
        state.maxHp += it.maxHpBonus;
        state.hp = Math.min(state.maxHp, state.hp + it.maxHpBonus);
      }
      state.inventory.push(itemId);
    }
    log(room.chest.openText, "log-success");
    saveState();
    renderHud();
    return;
  }

  if (folded === "untersuchen" || folded === "u" || folded.startsWith("untersuchen ") || folded.startsWith("untersuche ") || folded.startsWith("u ") || folded.startsWith("lies ")) {
    if (room.dark && !state.inventory.includes("fackel")) {
      log("Es ist zu dunkel zum Untersuchen! Hol dir zuerst eine Fackel auf dem Dorfplatz.", "log-warn");
      return;
    }
    if (!room.examine || !Object.keys(room.examine).length) {
      log("Hier gibt es nichts Besonderes näher zu untersuchen.", "log-system");
      return;
    }
    const target = folded.replace(/^(untersuchen|untersuche|u|lies)\s*/, "");
    if (!target) {
      const objs = Object.values(room.examine).map((e) => e.label).join(", ");
      log(`Was möchtest du untersuchen? Hier gibt es: ${objs}`, "log-system");
      return;
    }
    const match = Object.entries(room.examine).find(
      ([k, v]) => foldUmlauts(k).includes(target) || foldUmlauts(v.label).includes(target)
    );
    if (!match) {
      log("Das siehst du hier nicht.", "log-warn");
      return;
    }
    log(`🔍 ${match[1].label}: ${match[1].text}`, "log-room");
    return;
  }

  if (folded.startsWith("sprich ") || folded.startsWith("rede ")) {
    const whoRaw = folded.replace(/^(sprich|rede)\s+(mit\s+)?/, "");
    const npcId = (room.npcs || []).find((id) => {
      const npc = data.npcs[id];
      const comp = data.companions[id];
      const name = npc?.name || comp?.name || id;
      return foldUmlauts(id) === whoRaw || foldUmlauts(name).includes(whoRaw);
    });
    if (!npcId) {
      log("Diese Person ist nicht hier.", "log-warn");
      return;
    }
    handleNpcTalk(npcId);
    return;
  }

  if (folded === "angreifen" || folded === "attack") {
    if (room.enemy && !state.defeatedEnemies.includes(room.id)) {
      startCombat(room.enemy);
    } else {
      log("Hier gibt es keinen Gegner.", "log-system");
    }
    return;
  }

  if (folded === "laden" || folded === "shop") {
    if (!room.shop) {
      log("Hier gibt es keinen Laden. Besuche Konrads Schmiede oder Ottos Bäckerei!", "log-warn");
      return;
    }
    const shopTitle = room.shopName || "Angebot";
    log(`🛒 ${shopTitle}:`, "log-room-title");
    room.shop.forEach((id) => {
      const it = data.items[id];
      const owned = state.ownedWeapons.includes(id) ? " [Im Besitz]" : "";
      log(`- ${it.name} (${it.price} Gold)${owned}: ${it.desc}`, "log-room");
    });
    log("Tippe `kaufen [name]` oder `rüste [waffe]`.", "log-system");
    return;
  }

  if (folded.startsWith("kaufen ") || folded.startsWith("buy ")) {
    const target = folded.replace(/^(kaufen|buy)\s+/, "");
    if (!room.shop) {
      log("Hier kannst du nichts kaufen.", "log-warn");
      return;
    }
    const foundId = room.shop.find(
      (id) => foldUmlauts(data.items[id].name).includes(target) || foldUmlauts(id).includes(target)
    );
    if (!foundId) {
      log("Diesen Gegenstand gibt es hier nicht.", "log-warn");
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
      log(`Du kaufst ${item.name} und steckst ${getPronoun(item)} in deine Tasche.`, "log-success");
    }
    saveState();
    renderHud();
    return;
  }

  if (folded.startsWith("rueste ") || folded.startsWith("equip ")) {
    const target = folded.replace(/^(rueste|equip)\s+/, "");
    const foundId = state.ownedWeapons.find(
      (id) => foldUmlauts(data.items[id].name).includes(target) || foldUmlauts(id).includes(target)
    );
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

  if (folded.startsWith("nimm ") || folded.startsWith("take ")) {
    if (room.dark && !state.inventory.includes("fackel")) {
      log("Es ist zu dunkel, um hier etwas zu finden! Hol dir zuerst eine Fackel auf dem Dorfplatz.", "log-warn");
      return;
    }
    const target = folded.replace(/^(nimm|take)\s+/, "");
    const available = (room.items || []).filter((i) => !state.takenItems[`${room.id}:${i}`]);
    const foundId = available.find(
      (i) => foldUmlauts(data.items[i]?.name || "").includes(target) || foldUmlauts(i).includes(target)
    );
    if (!foundId) {
      log("Das kannst du hier nicht mitnehmen.", "log-warn");
      return;
    }
    state.takenItems[`${room.id}:${foundId}`] = true;
    state.inventory.push(foundId);
    log(`Du nimmst ${data.items[foundId].name} und steckst ${getPronoun(data.items[foundId])} in deine Tasche.`, "log-success");
    saveState();
    renderHud();
    return;
  }

  if (folded.startsWith("rekrutiere ")) {
    const who = folded.replace(/^rekrutiere\s+/, "");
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

  if (folded.startsWith("frag ")) {
    if (state.companionId) {
      const comp = data.companions[state.companionId];
      const clue = comp.clues?.[state.roomId];
      if (
        (folded.includes(foldUmlauts(comp.name)) || folded.includes(foldUmlauts(comp.id))) &&
        clue &&
        (folded.includes(foldUmlauts(clue.topic)) || folded.includes(foldUmlauts(clue.label)))
      ) {
        log(clue.answer, "log-companion");
        return;
      }
      if (clue && (folded.includes(foldUmlauts(clue.topic)) || folded.includes(foldUmlauts(clue.label)))) {
        log(clue.answer, "log-companion");
        return;
      }
    }
    for (const npcId of room.npcs || []) {
      const npc = data.npcs[npcId];
      if (!npc?.topics) continue;
      if (folded.includes(foldUmlauts(npc.name)) || folded.includes(foldUmlauts(npcId))) {
        const hit = Object.entries(npc.topics).find(([topic]) => folded.includes(foldUmlauts(topic)));
        if (hit) {
          log(`💬 ${npc.name}: „${hit[1]}“`, "log-room");
          return;
        }
      }
    }
    log("Darüber weiß hier niemand etwas Genaues.", "log-system");
    return;
  }

  if (folded === "trinken" || folded === "benutze heiltrank" || folded === "trinke heiltrank") {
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

  if (folded === "gegengift" || folded === "benutze gegengift" || folded === "trinke gegengift" || folded === "antidote") {
    const idx = state.inventory.findIndex((id) => id === "gegengift" || id === "gegenden_gift");
    if (idx === -1) {
      log("Du hast kein Gegengift.", "log-warn");
      return;
    }
    state.inventory.splice(idx, 1);
    state.playerPoisonTurns = 0;
    state.hp = Math.min(state.maxHp, state.hp + 10);
    log("Du trinkst Gegengift (+10 HP, Vergiftung geheilt).", "log-success");
    saveState();
    renderHud();
    return;
  }

  if (folded.startsWith("essen ") || folded.startsWith("iss ") || folded.startsWith("benutze ") || ["apfelkuchen", "brezel"].includes(folded)) {
    const target = folded.replace(/^(essen|iss|benutze)\s+/, "");
    const foodId = ["apfelkuchen", "brezel"].find((id) =>
      foldUmlauts(data.items[id]?.name || id).includes(target)
    );
    if (!foodId) {
      log("Das kannst du nicht essen.", "log-warn");
      return;
    }
    const idx = state.inventory.indexOf(foodId);
    if (idx === -1) {
      log(`Du hast ${data.items[foodId]?.name || foodId} nicht dabei.`, "log-warn");
      return;
    }
    const item = data.items[foodId];
    state.inventory.splice(idx, 1);
    if (item.heal) state.hp = Math.min(state.maxHp, state.hp + item.heal);
    if (item.stamina) state.stamina = Math.min(state.maxStamina, state.stamina + item.stamina);
    log(`Du isst ${item.name} und fühlst dich gestärkt!`, "log-success");
    saveState();
    renderHud();
    return;
  }

  log("Diesen Befehl kenne ich nicht. Tippe `hilfe` für eine Übersicht.", "log-warn");
}

function handleNpcTalk(npcId) {
  const npc = data.npcs[npcId];
  if (!npc) {
    const comp = data.companions[npcId];
    if (comp) {
      log(`💬 ${comp.name}: „Sprich mich einfach mit \`rekrutiere ${comp.id}\` an, wenn ich mitkommen soll!“`, "log-companion");
    }
    return;
  }

  const q = npc.quest;
  if (q) {
    const status = state.quests[q.id];
    if (status === "completed") {
      log(`💬 ${npc.name}: „${q.afterText || npc.greeting}“`, "log-room");
    } else if (q.requireItem && state.inventory.includes(q.requireItem)) {
      const idx = state.inventory.indexOf(q.requireItem);
      state.inventory.splice(idx, 1);
      state.quests[q.id] = "completed";
      if (q.rewardGold) state.gold += q.rewardGold;
      if (q.rewardItems) {
        for (const it of q.rewardItems) state.inventory.push(it);
      }
      if (q.rewardBonusAtk) {
        state.bonusAtk = (state.bonusAtk || 0) + q.rewardBonusAtk;
        state.flags.weaponSharpened = true;
      }
      log(`💬 ${npc.name}: „${q.completeText}“`, "log-success");
      if (q.rewardXp) {
        const gained = addXp(q.rewardXp);
        if (gained > 0) {
          log(`✨ LEVEL UP! Du bist jetzt Level ${state.level} (Max HP: ${state.maxHp}, Ausdauer: ${state.maxStamina}).`, "log-success");
        }
      }
      saveState();
      renderHud();
    } else if (!status) {
      state.quests[q.id] = "active";
      log(`💬 ${npc.name}: „${q.offerText}“`, "log-room");
      log(`📜 Neue Aufgabe: ${q.title} — ${q.summary}`, "log-success");
      saveState();
      renderHud();
    } else {
      log(`💬 ${npc.name}: „${q.reminderText || npc.greeting}“`, "log-room");
    }
  } else {
    log(`💬 ${npc.name}: „${npc.greeting}“`, "log-room");
  }

  if (npc.topics && Object.keys(npc.topics).length) {
    const topicList = Object.keys(npc.topics).map((t) => `\`frag ${npc.name.toLowerCase()} nach ${t}\``).join(", ");
    log(`Themen: ${topicList}`, "log-system");
  }
}

export function move(dir) {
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

  if (room.enemy && !state.defeatedEnemies.includes(room.id) && room.blocksExits?.includes(dir)) {
    const enemy = data.enemies[room.enemy];
    log(`⚠️ ${enemy.name} versperrt dir den Weg nach ${dir.toUpperCase()}! Besiege den Gegner zuerst (\`angreifen\`) oder zieh dich in eine andere Richtung zurück.`, "log-warn");
    return;
  }

  state.pendingPrompt = null;
  state.roomId = nextId;
  if (!state.visited.includes(nextId)) state.visited.push(nextId);
  saveState();
  describeRoom();
  renderHud();
}
