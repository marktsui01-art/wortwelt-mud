import {
  state,
  data,
  addXp,
  saveState,
  saveToSlot,
  loadFromSlot,
  getSlotSummaries,
  foldUmlauts,
  currentPhaseKey,
  hasLight,
  TORCH_MAX_CHARGES
} from "./state.js";
import { log, renderHud } from "./ui.js";
import { startCombat, applyPlayerCommand, resumeCombatTimer } from "./combat.js";
import { startMinigame, handleMinigameCommand } from "./minigame.js";
import { startTypingGame, handleTypingCommand } from "./typing_game.js";
import { startRoleplayGame, handleRoleplayCommand } from "./roleplay_game.js";
import { track } from "./telemetry.js";
import {
  ensureBounties,
  getBountyViews,
  listBounties,
  acceptBounty,
  getActiveBountyEnemy,
  onBountyExamine,
  onBountyNpcTalk
} from "./bounty.js";

const RESPAWN_MOVES = 16;
const PHASE_LENGTH_MOVES = 24;

export function getRestCost() {
  return 80 + 15 * (state.level - 1);
}

function getPronoun(item) {
  if (item.gender === "f") return "sie";
  if (item.gender === "n") return "es";
  return "ihn";
}

function getQuestSummary(q) {
  if (q.id === "verschollene_dorfglocke") {
    if (state.inventory.includes("bronzeglocke")) {
      return "Bringe die Alte Bronzeglocke zurück zu Küster Anton in die Alte Kapelle.";
    }
    if (state.world.roomFlags.cellarUnlocked) {
      return "Erkunde das Alte Gewölbe unter der Taverne und finde die Bronzeglocke.";
    }
    if (state.inventory.includes("kellerschluessel")) {
      return "Du hast den Kellerschlüssel! Finde die verschlossene Falltür im Dorf.";
    }
    if (state.world.roomFlags.clueChronikRead) {
      return "Die Chronik deutet auf den Mühlenteich um Mitternacht – untersuche ihn nachts genau!";
    }
  }
  return q.summary;
}

function getNpcStatusTag(npcId) {
  const npc = data.npcs[npcId];
  if (!npc?.quest) return "";
  if (
    npcId === "konrad" &&
    ((state.inventory.includes("eisenerz") && !state.world.roomFlags?.forgeTier1) ||
      (state.inventory.includes("runensplitter") && !state.world.roomFlags?.forgeTier3))
  ) {
    return " ✅";
  }
  const q = npc.quest;
  const status = state.quests[q.id];
  if (status === "completed") return "";
  if (q.requireItem && state.inventory.includes(q.requireItem)) return " ✅";
  if (!status) return " ❗";
  return "";
}

export function getEffectiveAggro(enemy) {
  if (!enemy || enemy.repeatable) return "passive";
  const base = enemy.aggro || "passive";
  if (base === "aggressive" && enemy.aggroNightOnly && state.world.timeOfDay !== "nacht") {
    return "territorial";
  }
  if (base === "aggressive" && !enemy.isBoss && state.level >= (enemy.targetLevel || 1) + 3) {
    return "territorial";
  }
  return base;
}

export function getEffectiveEnemyId(room) {
  if (!room) return null;
  const bountyEnemy = getActiveBountyEnemy(room.id);
  if (bountyEnemy) return bountyEnemy;

  const isNight = state.world.timeOfDay === "nacht";
  let baseEnemyId = isNight && room.nightEnemy !== undefined ? room.nightEnemy : room.enemy;
  if (!baseEnemyId) return null;

  if (room.id === "waldlichtung" && !isNight && state.world.roomFlags?.wildschweinCleared) {
    baseEnemyId = state.world.dayCount % 2 === 1 ? "alter_keiler" : "wildschwein";
  } else if (room.id === "eichenring" && isNight && state.world.roomFlags?.nebelwolfCleared) {
    baseEnemyId = "alpha_nebelwolf";
  }

  if (room.respawn) {
    const rec = state.world.defeatedRespawns[room.id];
    if (!rec) return baseEnemyId;
    if (rec.phase !== currentPhaseKey() || state.world.totalMoves - rec.atMove >= RESPAWN_MOVES) {
      delete state.world.defeatedRespawns[room.id];
      return baseEnemyId;
    }
    return null;
  }

  return state.defeatedEnemies.includes(room.id) ? null : baseEnemyId;
}

export function isRoomItemAvailable(room, itemId) {
  if (!room) return false;
  if (room.id === "bachquelle" && itemId === "quellwasser") {
    return !state.inventory.includes("quellwasser");
  }
  if (room.id === "wassermuehle" && itemId === "mehl") {
    return !state.inventory.includes("mehl");
  }
  return !state.takenItems[`${room.id}:${itemId}`];
}

export function getActiveNpcs(room) {
  if (!room) return [];
  const list = state.world.timeOfDay === "nacht" && Array.isArray(room.nightNpcs) ? room.nightNpcs : room.npcs || [];
  return state.companionId ? list.filter((id) => id !== state.companionId) : list;
}

export function getActiveExamine(room) {
  if (!room) return {};
  const base = room.examine || {};
  if (state.world.timeOfDay === "nacht" && room.nightExamine) {
    return { ...base, ...room.nightExamine };
  }
  return base;
}

export function isRoomConditionMet(when, room = data.rooms[state.roomId]) {
  if (!when) return true;
  if (Array.isArray(when.anyOf)) return when.anyOf.some((sub) => isRoomConditionMet(sub, room));
  if (Array.isArray(when.allOf)) return when.allOf.every((sub) => isRoomConditionMet(sub, room));
  if (when.enemyAlive) {
    const eff = getEffectiveEnemyId(room);
    return !!(eff && !data.enemies[eff]?.repeatable);
  }
  if (when.enemyAliveIn) {
    return !state.defeatedEnemies.includes(when.enemyAliveIn);
  }
  if (when.flagUnset) {
    return !state.world.roomFlags[when.flagUnset];
  }
  if (when.itemUntaken) {
    return !!(room && !state.takenItems[`${room.id}:${when.itemUntaken}`]);
  }
  if (when.itemUntakenIn) {
    return !state.takenItems[`${when.itemUntakenIn.roomId}:${when.itemUntakenIn.itemId}`];
  }
  if (when.questNotCompleted) {
    return state.quests[when.questNotCompleted] !== "completed";
  }
  return true;
}

function advanceTimePhase(reason = "moves") {
  const w = state.world;
  if (w.timeOfDay === "tag") {
    w.timeOfDay = "nacht";
    log("🌙 Die Sonne geht hinter den Bergen unter. Es wird Nacht im Dorf.", "log-system");
  } else {
    w.timeOfDay = "tag";
    w.dayCount += 1;
    log(`☀️ Ein neuer Morgen bricht an (Tag ${w.dayCount}).`, "log-system");
  }
  w.phaseMoves = 0;
  ensureBounties(true);
  track("time_shift", { timeOfDay: w.timeOfDay, dayCount: w.dayCount, reason });
}

function resolveRoomDesc(room, isNight) {
  const entries = Array.isArray(room?.resolvedDesc)
    ? room.resolvedDesc
    : room?.resolvedDesc
      ? [room.resolvedDesc]
      : [];
  for (let idx = 0; idx < entries.length; idx++) {
    const rd = entries[idx];
    const hasCond = !!(rd && (rd.flag || rd.takenItem || rd.defeatedEnemy));
    if (!hasCond) continue;
    if (rd.flag && !state.world.roomFlags[rd.flag]) continue;
    if (rd.takenItem && !state.takenItems[rd.takenItem]) continue;
    if (rd.defeatedEnemy && getEffectiveEnemyId(room)) continue;
    if (isNight && rd.nightClearedText && !getEffectiveEnemyId(room)) {
      return { text: rd.nightClearedText, variantKey: "r" + idx + "nc" };
    }
    if (isNight && rd.nightText) {
      return { text: rd.nightText, variantKey: "r" + idx + "n" };
    }
    return { text: rd.text, variantKey: "r" + idx };
  }
  return {
    text: isNight && room.nightDesc ? room.nightDesc : room.desc,
    variantKey: "base"
  };
}

function resolveNpcTopic(npc, topicKey) {
  const rt = npc?.resolvedTopics?.[topicKey];
  if (rt) {
    if (rt.flag && state.world.roomFlags[rt.flag]) return rt.text;
    if (rt.defeatedRoom && state.defeatedEnemies.includes(rt.defeatedRoom)) return rt.text;
  }
  return npc?.topics?.[topicKey] || "";
}

/**
 * Returns the examine description for an inspectable target, swapping in
 * post-resolution text once its puzzle flag, looted item, or defeated enemy is set.
 */
function resolveExamineText(exVal) {
  const rt = exVal?.resolvedText;
  if (rt) {
    if (rt.flag && state.world.roomFlags[rt.flag]) return rt.text;
    if (rt.takenItem && state.takenItems[rt.takenItem]) return rt.text;
    if (rt.defeatedRoom && state.defeatedEnemies.includes(rt.defeatedRoom)) return rt.text;
  }
  return exVal?.text || "";
}

export function describeRoom(full = false) {
  const room = data.rooms[state.roomId];
  const isNight = state.world.timeOfDay === "nacht";
  const isDark = !!((room.dark || (room.nightDark && isNight)) && !hasLight());
  const resolved = resolveRoomDesc(room, isNight);
  const phaseKey = `${room.id}:${state.world.timeOfDay}:${resolved.variantKey}`;
  const seenThisPhase = !!state.visitedPhase[phaseKey];
  state.visitedPhase[phaseKey] = true;

  log(`\n📍 ${room.name}`, "log-room-title");
  if (isDark) {
    log("🌑 Es ist hier stockdunkel! Ohne Fackel oder Laterne erkennst du kaum Details und kämpfst unsicher.", "log-warn");
  } else {
    if (room.dark || (room.nightDark && isNight)) {
      log("🔥 Dein Licht wirft einen warmen Schein über den Weg.", "log-system");
    }
    const text = !full && seenThisPhase && room.shortDesc ? room.shortDesc : resolved.text;
    log(text, "log-room");
  }

  const exits = Object.keys(room.exits || {}).map((d) => d.toUpperCase());
  if (room.lockedExits) {
    for (const [d, info] of Object.entries(room.lockedExits)) {
      if (state.world.roomFlags[info.flag]) exits.push(d.toUpperCase());
    }
  }
  log(`Ausgänge: ${exits.join(", ")}`, "log-system");

  const activeNpcs = getActiveNpcs(room);
  if (activeNpcs.length) {
    const npcLabels = activeNpcs.map((id) => {
      const npc = data.npcs[id];
      const name = npc?.name || data.companions[id]?.name || id;
      return `${name}${getNpcStatusTag(id)}`;
    });
    log(`Personen hier: ${npcLabels.join(", ")} (tippe \`sprich mit [name]\`)`, "log-system");
  }

  const availableItems = (room.items || []).filter((i) => isRoomItemAvailable(room, i));
  if (availableItems.length && !isDark) {
    const names = availableItems.map((i) => data.items[i]?.name || i).join(", ");
    log(`Hier liegt: ${names} (tippe \`nimm [gegenstand]\`).`, "log-system");
  }

  const activeExamine = getActiveExamine(room);
  if (!isDark && Object.keys(activeExamine).length) {
    const objs = Object.values(activeExamine).map((e) => e.label).join(", ");
    log(`Untersuchen: ${objs} (tippe \`untersuchen [ziel]\`).`, "log-system");
  }

  if (room.gateSwitch && !state.world.roomFlags[room.gateSwitch.flag]) {
    log("🚪 Ein schmiedeeisernes Tor im Westen ist noch verriegelt und lässt sich von hier aufschieben (`tor öffnen`).", "log-system");
  }
  if (room.lever && !state.world.roomFlags[room.lever.flag]) {
    log("⚙️ An der Westwand sitzt ein großer rostiger Hebel (`hebel ziehen`).", "log-system");
  }
  if (room.barrelSwitch && !state.world.roomFlags[room.barrelSwitch.flag]) {
    log("🛢️ Ein schweres Weinfass im Süden steht leicht schief (`fass drehen`).", "log-system");
  }
  if (room.trackSwitch && !state.world.roomFlags[room.trackSwitch.flag]) {
    log("🛤️ Eine verrostete Weiche blockiert die Gleise nach Osten (`weiche stellen`).", "log-system");
  }
  if (room.chest && !state.world.roomFlags[room.chest.flag]) {
    log("🧰 Eine verschlossene Schatzkiste steht in der Ecke (`öffne kiste`).", "log-system");
  }

  const enemyId = getEffectiveEnemyId(room);
  if (enemyId) {
    const enemy = data.enemies[enemyId];
    const effAggro = getEffectiveAggro(enemy);
    if (enemy.repeatable) {
      log(`🥊 Übungsziel: ${enemy.name} steht bereit (\`angreifen\`).`, "log-system");
    } else if (
      enemy.aggro === "aggressive" &&
      !enemy.isBoss &&
      (!enemy.aggroNightOnly || state.world.timeOfDay === "nacht") &&
      state.level >= (enemy.targetLevel || 1) + 3
    ) {
      log(`⚠️ ${enemy.name} lauert hier – knurrt aber respektvoll und wagt bei deiner Stärke keinen sofortigen Angriff.`, "log-warn");
    } else if (effAggro === "territorial") {
      log(`⚠️ Gefahr (territorial): ${enemy.name} lauert hier und bewacht sein Revier (\`angreifen\` oder Vorräte anrühren)!`, "log-warn");
    } else if (effAggro === "aggressive") {
      log(`⚠️ Gefahr: ${enemy.name} lauert hier und greift sofort an!`, "log-warn");
    } else {
      log(`⚠️ Gefahr: ${enemy.name} lauert hier! Tippe \`angreifen\`, um den Kampf zu beginnen.`, "log-warn");
    }
  }

  // Signpost adjacent rooms with active aggressive enemies
  const dirNames = { n: "Norden", s: "Süden", o: "Osten", w: "Westen", h: "Oben", u: "Unten" };
  const dangerDirs = [];
  for (const [dir, tid] of Object.entries(room.exits || {})) {
    const tRoom = data.rooms[tid];
    const tEnemyId = getEffectiveEnemyId(tRoom);
    if (tEnemyId && getEffectiveAggro(data.enemies[tEnemyId]) === "aggressive") {
      dangerDirs.push(dirNames[dir] || dir.toUpperCase());
    }
  }
  if (dangerDirs.length) {
    log(`👂 Warnung in der Nähe: Aus Richtung ${dangerDirs.join(", ")} droht ein sofortiger Angriff!`, "log-system");
  }

  if (state.companionId) {
    const comp = data.companions[state.companionId];
    const banter = comp.roomBanter?.[room.id];
    if (typeof banter === "string") {
      log(banter, "log-companion");
    } else if (banter && typeof banter === "object" && isRoomConditionMet(banter.when, room)) {
      log(banter.text, "log-companion");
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

  if (state.typingGame) {
    handleTypingCommand(trimmed);
    return;
  }

  if (state.roleplayGame) {
    handleRoleplayCommand(trimmed);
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
    resumeCombatTimer();
    if (["hilfe", "help", "?"].includes(folded)) {
      const weapon = data.items[state.weaponId];
      const abilities = (weapon?.abilities || []).map((a) => `\`${a.cmd}\` (${a.stamina} Ausd.)`).join(", ");
      const compCmd = state.companionId ? `, \`${data.companions[state.companionId].order.cmd}\`` : "";
      log(
        `⚔️ Kampf-Hilfe (${weapon?.name || "Waffe"}): \`angreifen\`, ${abilities}${compCmd}, \`trinken\`, \`gegengift\`, \`fliehen\`.`,
        "log-system"
      );
      return;
    }
    if (applyPlayerCommand(trimmed)) return;
    if (["n", "s", "o", "w", "u", "h", "nord", "norden", "sued", "sueden", "ost", "osten", "west", "westen", "hoch", "unten"].includes(folded)) {
      log("Im Kampf kannst du nicht einfach weitergehen – nutze `fliehen`, um dich zurückzuziehen!", "log-warn");
      return;
    }
    track("command", { raw: trimmed, unknown: true, inCombat: true });
    log("Im Kampf kannst du `angreifen`, deine Waffenfähigkeiten (`hilfe`), deinen Begleiterbefehl, `trinken`, `gegengift` oder `fliehen` nutzen.", "log-warn");
    return;
  }

  if (["blocken", "kontern", "konter", "parieren", "ausweichen", "vergiften", "betaeuben", "zerschmettern", "einfrieren", "entzuenden", "fliehen", "schlagen"].includes(folded)) {
    log("Du befindest dich gerade nicht in einem Kampf.", "log-system");
    return;
  }

  // Movement (cardinal + vertical, including natural German phrases like "gehe nach westen")
  const dirMap = {
    n: "n", nord: "n", norden: "n", north: "n",
    s: "s", sued: "s", sueden: "s", south: "s",
    o: "o", ost: "o", osten: "o", east: "o",
    w: "w", west: "w", westen: "w",
    u: "u", unten: "u", hinab: "u", runter: "u", down: "u",
    h: "h", hoch: "h", hinauf: "h", rauf: "h", up: "h"
  };
  const moveToken = folded
    .replace(/^(gehe|geh|laufe|lauf|wandere|wander|reise|folge)\s+/, "")
    .replace(/^(nach|in\s+richtung|richtung|zu|zur|zum)\s+/, "");
  if (dirMap[moveToken]) {
    if (["north", "south", "east", "west", "up", "down"].includes(moveToken)) {
      log("Tipp: Auf Deutsch kannst du einfach `n`, `s`, `o`, `w`, `u` (hinab) oder `h` (hinauf) tippen!", "log-system");
    }
    track("command", { raw: trimmed, kind: "move", dir: dirMap[moveToken] });
    move(dirMap[moveToken]);
    return;
  }

  const room = data.rooms[state.roomId];

  if (["schau", "schauen", "look", "look around", "umsehen", "l"].includes(folded)) {
    track("command", { raw: trimmed, kind: "look" });
    describeRoom(true);
    return;
  }

  if (["hilfe", "help", "?"].includes(folded)) {
    track("command", { raw: trimmed, kind: "help" });
    log(
      "Befehle: `n`/`s`/`o`/`w`/`u`/`h` (gehen), `schauen`, `untersuchen [ziel]`, `sprich mit [name]`, `frag [name] nach [thema]`, `brett`, `auftrag [1-3]`, `nimm [ding]`, `öffne kiste`, `laden`, `kaufen [ding]`, `rüste [waffe]`, `üben`, `tippen` (`abschreiben`), `rollenspiel` (`dialog`), `ruhen`, `warten`, `rekrutiere [lukas/mira]`, `entlasse`, `angreifen`, `trinken`, `gegengift`, `inventar`, `aufgaben`, `speichern [1-3]`, `fortsetzen [1-3]`, `spielstand`.",
      "log-system"
    );
    return;
  }

  if (folded.startsWith("hilfe ") || folded.startsWith("help ")) {
    const topic = folded.replace(/^(hilfe|help)\s+/, "");
    track("command", { raw: trimmed, kind: "help", topic });
    if (topic.includes("rekrutiere") || topic.includes("begleiter") || topic.includes("lukas") || topic.includes("mira")) {
      log("Hilfe Begleiter: Sprich in der Taverne mit Lukas (`rekrutiere lukas`) oder Mira (`rekrutiere mira`). Mit `entlasse` kehrst du allein zurück (+20% Solo-Mut-Bonus!).", "log-system");
    } else if (topic.includes("aufgabe") || topic.includes("quest")) {
      log("Hilfe Aufgaben: Tippe `aufgaben` für aktive Quests & Aufträge, oder schau am Dorfplatz aufs Anschlagbrett (`brett`, `auftrag 1`–`3`).", "log-system");
    } else if (topic.includes("spielstand") || topic.includes("speichern") || topic.includes("fortsetzen")) {
      log("Hilfe Spielstand: `speichern 1`–`3` speichert in einen Slot, `fortsetzen 1`–`3` lädt ihn. Auto-Save lädt beim Neuladen automatisch.", "log-system");
    } else if (topic.includes("kampf") || topic.includes("angreif")) {
      log("Hilfe Kampf: `angreifen` (oder `schlagen`) startet und greift an. Achte auf Warnungen für deine Waffenfähigkeiten (`inventar`), `trinken`, `gegengift` oder `fliehen`.", "log-system");
    } else if (topic.includes("brett") || topic.includes("auftrag")) {
      log("Hilfe Anschlagbrett: Steht auf dem Dorfplatz (`brett` zeigt 3 Aufträge, `auftrag 1`–`3` nimmt einen an).", "log-system");
    } else {
      log(
        "Befehle: `n`/`s`/`o`/`w`/`u`/`h`, `schauen`, `untersuchen [ziel]`, `sprich mit [name]`, `brett`, `nimm [ding]`, `laden`, `kaufen [ding]`, `rekrutiere [name]`, `entlasse`, `angreifen`, `inventar`, `aufgaben`, `spielstand`.",
        "log-system"
      );
    }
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
    describeRoom(true);
    renderHud();
    return;
  }

  if (["laden auto-save", "laden autosave", "auto-save", "autosave", "fortsetzen auto-save", "fortsetzen autosave"].includes(folded)) {
    log("💾 Dein Auto-Save wird beim Neuladen der Seite automatisch fortgesetzt (`spielstand` für Slots 1–3).", "log-system");
    return;
  }

  if (["spielstand", "spielstaende", "fortsetzen"].includes(folded)) {
    const { auto, slots } = getSlotSummaries();
    const lines = [];
    if (auto) lines.push(`• Auto-Save: ${auto.meta.roomName} (Level ${auto.meta.level}, ${auto.meta.gold} Gold)`);
    for (const s of slots) {
      lines.push(
        s.empty
          ? `• Slot ${s.id}: leer (\`speichern ${s.id}\`)`
          : `• Slot ${s.id}: ${s.meta.roomName} (Level ${s.meta.level}, ${s.meta.gold} Gold) — \`fortsetzen ${s.id}\``
      );
    }
    lines.push("Tipp: Über **Spielstand** oben kannst du JSON-Dateien exportieren & laden.");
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
    const curWeapon = data.items[state.weaponId];
    const abilitiesStr = (curWeapon?.abilities || [])
      .map((a) => `\`${a.cmd}\` (${a.stamina} Ausd.: ${a.desc})`)
      .join(" | ");
    log(`🎒 Tasche: ${invList}`, "log-system");
    log(`⚔️ Waffen: ${weapons}`, "log-system");
    if (abilitiesStr) log(`🛡️ Aktive Fähigkeiten (${curWeapon.name}): ${abilitiesStr}`, "log-system");
    if (state.bonusAtk > 0) log(`✨ Bonus-Schaden: +${state.bonusAtk} ATK`, "log-system");
    if (state.torchCharges > 0 && !state.inventory.includes("laterne")) {
      const rem = Math.max(0, state.torchCharges - 1);
      log(
        rem === 0
          ? "🔥 Brennende Fackel: verglimmt bald (erlischt im nächsten dunklen Raum)"
          : `🔥 Brennende Fackel: noch ${rem} ${rem === 1 ? "Schritt" : "Schritte"} Licht`,
        "log-system"
      );
    }
    if (state.playerPoisonTurns > 0) log(`☠️ Vergiftet (noch ${state.playerPoisonTurns} Runden)`, "log-danger");
    return;
  }

  if (["aufgaben", "aufgabe", "quests", "quest"].includes(folded)) {
    const active = [];
    const done = [];
    for (const npc of Object.values(data.npcs)) {
      if (!npc.quest) continue;
      const st = state.quests[npc.quest.id];
      if (st === "active") active.push(`• ${npc.quest.title} (${npc.name}): ${getQuestSummary(npc.quest)}`);
      if (st === "completed") done.push(`• ✅ ${npc.quest.title}`);
    }
    const activeBounties = getBountyViews().filter((b) => b.status === "active");
    if (active.length) log("📜 Aktive Aufgaben:\n" + active.join("\n"), "log-system");
    if (activeBounties.length) {
      log(
        "📋 Aktive Anschlagbrett-Aufträge:\n" +
          activeBounties.map((b) => `• ${b.title}: ${b.desc} (${b.where}, ${b.when})`).join("\n"),
        "log-system"
      );
    }
    if (done.length) log("🏆 Erledigte Aufgaben:\n" + done.join("\n"), "log-success");
    if (!active.length && !done.length && !activeBounties.length) {
      log("Du hast noch keine Aufgaben angenommen. Sprich mit den Bewohnern (`sprich mit [name]`) oder schau ans Anschlagbrett (`brett`)!", "log-system");
    }
    return;
  }

  if (["brett", "auftraege", "anschlagbrett"].includes(folded)) {
    if (state.roomId !== "marktplatz") {
      log("Das Anschlagbrett steht auf dem Dorfplatz (`marktplatz`).", "log-warn");
      return;
    }
    track("command", { raw: trimmed, kind: "bounty_board" });
    listBounties();
    return;
  }

  if (/^(auftrag(\s+annehmen)?)\s+[123]$/.test(folded)) {
    if (state.roomId !== "marktplatz") {
      log("Aufträge kannst du direkt am Anschlagbrett auf dem Dorfplatz annehmen.", "log-warn");
      return;
    }
    const num = parseInt(folded.split(/\s+/).pop(), 10);
    acceptBounty(num);
    return;
  }

  if (folded === "ueben" || folded === "practice") {
    if (!room.trainer) {
      log("Hier gibt es keinen Trainer. Besuche Clara (Marktstand), Bram (Mineneingang) oder Helena (Turmvorhof).", "log-warn");
      return;
    }
    track("command", { raw: trimmed, kind: "minigame_start", trainer: room.trainer });
    startMinigame(room.trainer);
    return;
  }

  if (["tippen", "abschreiben", "schreiben", "typeracer"].includes(folded)) {
    if (!room.typingStation) {
      log("Hier gibt es kein Schreibpult. Besuche die Dorfbücherei, den Mineneingang oder den Turmvorhof!", "log-warn");
      return;
    }
    track("command", { raw: trimmed, kind: "typing_start", station: room.typingStation });
    startTypingGame(room.typingStation);
    return;
  }

  if (["rollenspiel", "gespraech", "dialog", "roleplay"].includes(folded)) {
    if (!room.roleplayStation) {
      log("Hier gibt es kein Rollenspiel. Besuche die Taverne, den Mineneingang oder den Turmvorhof!", "log-warn");
      return;
    }
    track("command", { raw: trimmed, kind: "roleplay_start", station: room.roleplayStation });
    startRoleplayGame(room.roleplayStation);
    return;
  }

  if (folded === "ruhen" || folded === "rest" || folded === "beten" || folded === "gebet") {
    if (room.chapelBlessing) {
      const pk = currentPhaseKey();
      if (state.chapelUsedPhase === pk) {
        log("Du hast in dieser Tageszeit schon still gebetet. Für volle Erholung besuche die Taverne.", "log-system");
        return;
      }
      state.chapelUsedPhase = pk;
      state.hp = Math.min(state.maxHp, state.hp + 15);
      state.stamina = Math.min(state.maxStamina, state.stamina + 1);
      log("🙏 Ein stilles Gebet schenkt dir neuen Mut (+15 HP, +1 Ausdauer). Für volle Erholung ruhst du gegen Gold in der Taverne.", "log-success");
      saveState();
      renderHud();
      return;
    }
    if (folded === "beten" || folded === "gebet") {
      log("Zum stillen Gebet besuche die Alte Kapelle im Norden des Dorfes.", "log-warn");
      return;
    }
    if (!room.safeRest) {
      log("Du kannst dich nur in der Taverne voll ausruhen (oder in der Kapelle kurz `beten`).", "log-warn");
      return;
    }
    if (state.hp >= state.maxHp && state.stamina >= state.maxStamina && state.playerPoisonTurns === 0) {
      log("Du bist bereits vollständig erholt und brauchst kein Zimmer zu bezahlen.", "log-system");
      return;
    }
    const cost = getRestCost();
    if (state.gold < cost) {
      log(
        `🛏️ Eine Übernachtung mit warmem Essen kostet ${cost} Gold (aktuell: ${state.gold} Gold). Tipp: Bei Clara (\`üben\`), am \`anschlagbrett\` oder an der \`bachquelle\` sammelst du Gold und Kraft!`,
        "log-warn"
      );
      return;
    }
    const hpHealed = Math.max(0, state.maxHp - state.hp);
    state.gold -= cost;
    state.hp = state.maxHp;
    state.stamina = state.maxStamina;
    state.playerPoisonTurns = 0;
    track("inn_rest", { cost, hpHealed, level: state.level });
    log(`🛏️ Du zahlst ${cost} Gold für Zimmer und warmes Essen. HP, Ausdauer und Zustand sind wieder voll hergestellt!`, "log-success");
    saveState();
    renderHud();
    return;
  }

  if (folded === "warten" || folded === "warte" || folded === "warte bis nacht" || folded === "warte bis tag") {
    if (!room.safeWait && !room.safeRest) {
      log("Hier ist es nicht ruhig genug zum Warten. Warte in der Taverne, auf dem Dorfplatz, in der Kapelle, am Mühlenteich oder in der Jägerhütte.", "log-warn");
      return;
    }
    if (folded === "warte bis nacht" && state.world.timeOfDay === "nacht") {
      log("Es ist bereits Nacht.", "log-system");
      return;
    }
    if (folded === "warte bis tag" && state.world.timeOfDay === "tag") {
      log("Es ist bereits Tag.", "log-system");
      return;
    }
    advanceTimePhase("wait");
    consumeLightOnDarkStep(data.rooms[state.roomId]);
    saveState();
    describeRoom(true);
    renderHud();
    return;
  }

  if (folded === "quelle trinken" || folded === "trinke quelle") {
    if (!room.healingSpring) {
      log("Hier gibt es keine heilende Quelle.", "log-system");
      return;
    }
    const pk = currentPhaseKey();
    if (state.springUsedPhase === pk) {
      log("Du hast in dieser Tageszeit schon aus der Quelle getrunken. Komm später wieder!", "log-system");
      return;
    }
    state.springUsedPhase = pk;
    state.hp = Math.min(state.maxHp, state.hp + 15);
    state.stamina = Math.min(state.maxStamina, state.stamina + 2);
    log("💧 Du trinkst vom eiskalten Quellwasser (+15 HP, +2 Ausdauer).", "log-success");
    saveState();
    renderHud();
    return;
  }

  if (folded === "hebel ziehen" || folded === "hebel") {
    if (room.lever && !state.world.roomFlags[room.lever.flag]) {
      state.world.roomFlags[room.lever.flag] = true;
      log(room.lever.text, "log-success");
      track("puzzle_event", { puzzle: room.lever.flag });
      saveState();
      renderHud();
    } else {
      log("Hier gibt es keinen Hebel zu ziehen.", "log-system");
    }
    return;
  }

  if (folded === "fass drehen" || folded === "fass") {
    if (room.barrelSwitch && !state.world.roomFlags[room.barrelSwitch.flag]) {
      state.world.roomFlags[room.barrelSwitch.flag] = true;
      log(room.barrelSwitch.text, "log-success");
      track("puzzle_event", { puzzle: room.barrelSwitch.flag });
      saveState();
      renderHud();
    } else {
      log("Hier lässt sich kein Fass drehen.", "log-system");
    }
    return;
  }

  if (folded === "tor oeffnen" || folded === "pforte oeffnen" || folded === "oeffne tor" || folded === "oeffne pforte") {
    if (room.gateSwitch && !state.world.roomFlags[room.gateSwitch.flag]) {
      state.world.roomFlags[room.gateSwitch.flag] = true;
      log(room.gateSwitch.text, "log-success");
      track("puzzle_event", { puzzle: room.gateSwitch.flag });
      saveState();
      renderHud();
    } else {
      log("Hier gibt es kein verschlossenes Tor zu öffnen.", "log-system");
    }
    return;
  }

  if (folded.startsWith("laeute ") || folded.startsWith("drehe ")) {
    if (state.roomId !== "unterirdischer_kanal") {
      log("Hier gibt es keinen Glocken-Mechanismus.", "log-system");
      return;
    }
    if (state.world.roomFlags.cryptDrained) {
      log("Die Schleuse steht schon offen und die Krypta ist trocken.", "log-system");
      return;
    }
    const note = folded.replace(/^(laeute|drehe)\s+/, "");
    const validNotes = ["morgen", "abend", "mitternacht"];
    if (!validNotes.includes(note)) {
      log("Wähle eines der drei Reliefs: `morgen`, `abend` oder `mitternacht`.", "log-warn");
      return;
    }
    const expected = validNotes[state.chimeSequence.length];
    if (note === expected) {
      state.chimeSequence.push(note);
      if (state.chimeSequence.length === 3) {
        log("🔔 *Klong! Kling! Dong!* Alle drei Reliefs sind richtig eingerastet! Jetzt kannst du die `schleuse öffnen`.", "log-success");
      } else {
        log(`🔔 Das Relief **${note}** rastet mit einem klaren Ton ein (${state.chimeSequence.length}/3).`, "log-success");
      }
    } else {
      state.chimeSequence = [];
      log("💥 Ein dumpfer Ton ertönt – die Reihenfolge stimmt nicht! Alle Reliefs springen zurück (lies die 3 Hinweise aus Rathaus, Bücherei und Kapelle).", "log-warn");
    }
    saveState();
    renderHud();
    return;
  }

  if (folded === "schleuse oeffnen" || folded === "schleuse" || folded === "oeffne schleuse") {
    if (state.roomId !== "unterirdischer_kanal") {
      log("Hier gibt es keine Schleuse.", "log-system");
      return;
    }
    if (state.world.roomFlags.cryptDrained) {
      log("Die Schleuse ist bereits geöffnet.", "log-system");
      return;
    }
    if (state.chimeSequence.length < 3) {
      log("Die Eisenschleuse blockiert noch! Aktiviere zuerst die drei Zeit-Reliefs (`läute [zeit]`) in der richtigen zeitlichen Reihenfolge.", "log-warn");
      return;
    }
    state.world.roomFlags.cryptDrained = true;
    log("🌊 Mit einem tiefen Rauschen öffnet sich die Schleuse! Das Wasser fließt ab und legt den Weg im Kellergewölbe nach Osten zur Glockenkrypta frei.", "log-success");
    track("puzzle_event", { puzzle: "cryptDrained" });
    saveState();
    renderHud();
    return;
  }

  if (folded === "weiche stellen" || folded === "weiche" || folded === "lore schieben" || folded === "lore") {
    if (room.trackSwitch && !state.world.roomFlags[room.trackSwitch.flag]) {
      state.world.roomFlags[room.trackSwitch.flag] = true;
      log(room.trackSwitch.text, "log-success");
      track("puzzle_event", { puzzle: room.trackSwitch.flag });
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
    if (state.world.roomFlags[room.chest.flag]) {
      log("Die Schatzkiste ist bereits leer.", "log-system");
      return;
    }
    const chestGuard = getEffectiveEnemyId(room);
    if (chestGuard && !data.enemies[chestGuard]?.repeatable) {
      const enemy = data.enemies[chestGuard];
      if (getEffectiveAggro(enemy) !== "passive") {
        log(enemy.aggroText || `⚠️ ${enemy.name} verteidigt die Kiste und greift dich sofort an!`, "log-danger");
        startCombat(chestGuard, { trigger: "territorial" });
        return;
      }
      log(`⚠️ ${enemy.name} bewacht die Kiste noch! Besiege den Gegner zuerst.`, "log-warn");
      return;
    }
    const keyId = room.chest.requireItem;
    if (keyId && !state.inventory.includes(keyId)) {
      log(`Die Kiste ist fest verschlossen. Du brauchst: ${data.items[keyId]?.name || keyId}.`, "log-warn");
      return;
    }
    state.world.roomFlags[room.chest.flag] = true;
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
    track("puzzle_event", { puzzle: room.chest.flag });
    saveState();
    renderHud();
    return;
  }

  if (
    folded === "untersuchen" ||
    folded === "u_exam" ||
    folded.startsWith("untersuchen ") ||
    folded.startsWith("untersuche ") ||
    folded.startsWith("lies ") ||
    folded.startsWith("betrachte ") ||
    folded.startsWith("schau ") ||
    folded.startsWith("sieh ")
  ) {
    const isNight = state.world.timeOfDay === "nacht";
    const isDark = !!((room.dark || (room.nightDark && isNight)) && !hasLight());
    if (isDark) {
      log("Es ist zu dunkel zum Untersuchen! Hol dir zuerst eine Fackel oder Laterne.", "log-warn");
      return;
    }
    const activeExamine = getActiveExamine(room);
    if (!Object.keys(activeExamine).length) {
      log("Hier gibt es nichts Besonderes näher zu untersuchen.", "log-system");
      return;
    }
    const target = folded
      .replace(/^(untersuchen|untersuche|lies|betrachte|schau unter|schau|sieh)\s*/, "")
      .replace(/\s+an$/, "");
    if (!target) {
      const objs = Object.values(activeExamine).map((e) => e.label).join(", ");
      log(`Was möchtest du untersuchen? Hier gibt es: ${objs}`, "log-system");
      return;
    }
    if (state.roomId === "marktplatz" && target.includes("anschlagbrett")) {
      const ab = activeExamine.anschlagbrett;
      if (ab) log(`🔍 ${ab.label}: ${resolveExamineText(ab)}`, "log-room");
      listBounties();
      return;
    }
    const match = Object.entries(activeExamine).find(
      ([k, v]) => foldUmlauts(k).includes(target) || foldUmlauts(v.label).includes(target)
    );
    if (!match) {
      log("Das siehst du hier nicht.", "log-warn");
      return;
    }
    const [exKey, exVal] = match;
    log(`🔍 ${exVal.label}: ${resolveExamineText(exVal)}`, "log-room");
    onBountyExamine(state.roomId, exKey);
    if (room.id === "dorfbuecherei" && exKey === "chronik" && !state.world.roomFlags.clueChronikRead) {
      state.world.roomFlags.clueChronikRead = true;
      saveState();
    }

    if (exVal.grantItem && !state.takenItems[`${room.id}:${exVal.grantItem}`]) {
      const guardingEnemyId = getEffectiveEnemyId(room);
      if (guardingEnemyId && !data.enemies[guardingEnemyId]?.repeatable) {
        const enemy = data.enemies[guardingEnemyId];
        if (getEffectiveAggro(enemy) !== "passive") {
          log(enemy.aggroText || `⚠️ ${enemy.name} verteidigt sein Versteck und greift dich sofort an!`, "log-danger");
          startCombat(guardingEnemyId, { trigger: "territorial" });
          return;
        }
        log(`⚠️ ${enemy.name} lässt dich hier nicht in Ruhe suchen! Besiege den Gegner zuerst (\`angreifen\`).`, "log-warn");
        return;
      }
      state.takenItems[`${room.id}:${exVal.grantItem}`] = true;
      state.inventory.push(exVal.grantItem);
      const it = data.items[exVal.grantItem];
      log(
        exVal.grantText || `🔑 Du findest **${it?.name || exVal.grantItem}** und steckst ${getPronoun(it || {})} ein!`,
        "log-success"
      );
      track("puzzle_event", {
        puzzle: exVal.grantItem === "kellerschluessel" ? "dock_key_found" : `${room.id}_${exVal.grantItem}`,
        item: exVal.grantItem
      });
      saveState();
      renderHud();
    }
    return;
  }

  if (folded === "entgiften" || folded === "heilen" || folded === "heilung") {
    if (state.roomId !== "kraeutergarten") {
      log("Kräuterfrau Anneliese kann dich im Kräutergarten (nordöstlich vom Dorfplatz) entgiften.", "log-warn");
      return;
    }
    if (!state.playerPoisonTurns) {
      log("Du bist zum Glück nicht vergiftet!", "log-system");
      return;
    }
    curePoisonWithAnneliese();
    return;
  }

  if (folded.startsWith("sprich ") || folded.startsWith("rede ")) {
    const whoRaw = folded.replace(/^(sprich|rede)\s+(mit\s+)?/, "");
    const activeNpcs = [...getActiveNpcs(room), ...(state.companionId ? [state.companionId] : [])];
    const npcId = activeNpcs.find((id) => {
      const npc = data.npcs[id];
      const comp = data.companions[id];
      const name = npc?.name || comp?.name || id;
      return foldUmlauts(id) === whoRaw || foldUmlauts(name).includes(whoRaw);
    });
    if (!npcId) {
      log("Diese Person ist gerade nicht hier.", "log-warn");
      return;
    }
    handleNpcTalk(npcId);
    return;
  }

  if (folded === "angreifen" || folded === "attack") {
    const enemyId = getEffectiveEnemyId(room);
    if (enemyId) {
      startCombat(enemyId);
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
      const owned = state.ownedWeapons.includes(id) || (id === "laterne" && state.inventory.includes("laterne")) ? " [Im Besitz]" : "";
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
      const fromWeaponId = state.weaponId;
      state.weaponId = foundId;
      if (fromWeaponId !== foundId) track("weapon_equip", { weaponId: foundId, fromWeaponId });
      log(`Du rüstest ${item.name} wieder aus.`, "log-success");
      saveState();
      renderHud();
      return;
    }
    if (foundId === "laterne" && state.inventory.includes("laterne")) {
      log("Du besitzt die Sturmlaterne bereits – sie brennt dauerhaft und braucht keinen Nachschub.", "log-system");
      return;
    }
    if (state.gold < item.price) {
      log(`Nicht genug Gold! Du brauchst ${item.price} Gold (aktuell: ${state.gold}).`, "log-warn");
      return;
    }
    state.gold -= item.price;
    track("shop_buy", { itemId: foundId, price: item.price, itemType: item.type });
    if (item.type === "weapon") {
      const fromWeaponId = state.weaponId;
      state.ownedWeapons.push(foundId);
      state.weaponId = foundId;
      if (fromWeaponId !== foundId) track("weapon_equip", { weaponId: foundId, fromWeaponId });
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
    const fromWeaponId = state.weaponId;
    state.weaponId = foundId;
    if (fromWeaponId !== foundId) track("weapon_equip", { weaponId: foundId, fromWeaponId });
    log(`Du rüstest ${data.items[foundId].name} aus.`, "log-success");
    saveState();
    renderHud();
    return;
  }

  if (/^(nimm|take|pfluecke|pflueck|sammle|sammel|hebe|heb|hole|hol)\s+/.test(folded)) {
    const isDark = !!((room.dark || (room.nightDark && state.world.timeOfDay === "nacht")) && !hasLight());
    if (isDark) {
      log("Es ist zu dunkel, um hier etwas zu finden! Hol dir zuerst eine Fackel oder Laterne.", "log-warn");
      return;
    }
    const guardingEnemyId = getEffectiveEnemyId(room);
    if (guardingEnemyId && !data.enemies[guardingEnemyId]?.repeatable) {
      const enemy = data.enemies[guardingEnemyId];
      if (getEffectiveAggro(enemy) !== "passive") {
        log(enemy.aggroText || `⚠️ ${enemy.name} bewacht diesen Ort und greift dich sofort an!`, "log-danger");
        startCombat(guardingEnemyId, { trigger: "territorial" });
        return;
      }
      log(`⚠️ ${enemy.name} bewacht diesen Raum noch! Besiege den Gegner zuerst (\`angreifen\`).`, "log-warn");
      return;
    }
    const target = folded
      .replace(/^(nimm|take|pfluecke|pflueck|sammle|sammel|hebe|heb|hole|hol)\s+/, "")
      .replace(/\s+auf$/, "");
    const available = (room.items || []).filter((i) => isRoomItemAvailable(room, i));
    const foundId = available.find(
      (i) => foldUmlauts(data.items[i]?.name || "").includes(target) || foldUmlauts(i).includes(target)
    );
    if (!foundId) {
      if (room.id === "marktplatz" && /(muenz|kupfer|geld|coin)/.test(target)) {
        log("🪙 Hey, das sind Glücksmünzen! Wer Münzen aus dem Dorfbrunnen stiehlt, dem bringt der Dachs im Obstgarten sieben Jahre Pech. Lass sie lieber liegen!", "log-system");
        return;
      }
      log("Das kannst du hier nicht mitnehmen.", "log-warn");
      return;
    }
    const isRepeatableSupply =
      (room.id === "bachquelle" && foundId === "quellwasser") ||
      (room.id === "wassermuehle" && foundId === "mehl");
    if (!isRepeatableSupply) {
      state.takenItems[`${room.id}:${foundId}`] = true;
    }
    state.inventory.push(foundId);
    log(`Du nimmst ${data.items[foundId].name} und steckst ${getPronoun(data.items[foundId])} in deine Tasche.`, "log-success");
    saveState();
    renderHud();
    return;
  }

  if (folded.startsWith("gib ") || folded.startsWith("give ")) {
    const parts = folded.replace(/^(gib|give)\s+/, "").split(/\s+/);
    const itemQuery = parts.slice(1).join(" ") || parts[0];
    const invId = state.inventory.find((id) => foldUmlauts(data.items[id]?.name || id).includes(itemQuery));
    if (!invId) {
      log("Diesen Gegenstand hast du nicht dabei.", "log-warn");
      return;
    }
    const item = data.items[invId];
    if (item?.bind === "soulbound" || item?.bind === "unlock") {
      log("Dieser Gegenstand ist für deine eigene Aufgabe bestimmt und kann nicht weitergegeben werden.", "log-warn");
      return;
    }
    log("Im Einzelspielermodus ist kein anderer Spieler zum Tauschen hier.", "log-system");
    return;
  }

  if (folded === "rekrutiere") {
    const comps = getActiveNpcs(room).filter((id) => data.companions[id]);
    if (comps.length) {
      const opts = comps.map((id) => `\`rekrutiere ${id}\``).join(" oder ");
      log(`Wen möchtest du rekrutieren? Hier sind: ${opts}.`, "log-system");
    } else {
      log("Wen möchtest du rekrutieren? Besuche die Taverne (`rekrutiere lukas` oder `rekrutiere mira`)!", "log-system");
    }
    return;
  }

  if (folded.startsWith("rekrutiere ")) {
    const who = folded.replace(/^rekrutiere\s+/, "");
    if (!data.companions[who]) {
      log("Diese Person kannst du nicht rekrutieren. Besuche die Taverne!", "log-warn");
      return;
    }
    const comp = data.companions[who];
    if (state.companionId === who) {
      log(`${comp.name} begleitet dich bereits!`, "log-system");
      return;
    }
    if (!getActiveNpcs(room).includes(who)) {
      log("Diese Person ist gerade nicht hier. Besuche die Taverne!", "log-warn");
      return;
    }
    if (comp.unlockFavor && !state.world.roomFlags[comp.unlockFavor.flag]) {
      const idx = state.inventory.indexOf(comp.unlockFavor.itemId);
      if (idx === -1) {
        log(comp.unlockFavor.promptText, "log-companion");
        return;
      }
      state.inventory.splice(idx, 1);
      state.world.roomFlags[comp.unlockFavor.flag] = true;
      log(comp.unlockFavor.acceptText, "log-success");
    }
    if (state.companionId && state.companionId !== who) {
      const prev = data.companions[state.companionId];
      log(`🤝 ${prev.name} verabschiedet sich und kehrt in die Taverne zurück.`, "log-system");
    }
    state.companionId = who;
    state.companionCooldown = 0;
    state.pendingPrompt = null;
    log(comp.recruitText, "log-companion");
    saveState();
    renderHud();
    return;
  }

  if (
    folded === "entlasse" ||
    folded.startsWith("entlasse ") ||
    folded === "begleiter entlassen" ||
    folded === "geh zurueck" ||
    folded === "bleib hier" ||
    folded === "allein weiter"
  ) {
    if (!state.companionId) {
      log("Du bist bereits allein unterwegs (+20% Solo-Mut-Bonus auf Gold & XP!).", "log-system");
      return;
    }
    const old = data.companions[state.companionId];
    state.companionId = null;
    state.companionCooldown = 0;
    state.pendingPrompt = null;
    log(`👋 ${old.name} verabschiedet sich und kehrt in die Taverne zurück. Allein kämpfst du mit +20% Solo-Mut-Bonus auf Gold & XP!`, "log-system");
    saveState();
    renderHud();
    return;
  }

  if (folded.startsWith("frag ")) {
    if (state.companionId) {
      const comp = data.companions[state.companionId];
      const clue = comp.clues?.[state.roomId];
      if (
        clue &&
        isRoomConditionMet(clue.when, room) &&
        (folded.includes(foldUmlauts(clue.topic)) || folded.includes(foldUmlauts(clue.label))) &&
        (folded.includes(foldUmlauts(comp.name)) || folded.includes(foldUmlauts(comp.id)) || !getActiveNpcs(room).some((id) => folded.includes(id)))
      ) {
        log(clue.answer, "log-companion");
        return;
      }
    }
    for (const npcId of getActiveNpcs(room)) {
      const npc = data.npcs[npcId];
      if (!npc?.topics) continue;
      if (folded.includes(foldUmlauts(npc.name)) || folded.includes(foldUmlauts(npcId))) {
        const hit = Object.entries(npc.topics).find(([topic]) => folded.includes(foldUmlauts(topic)));
        if (hit) {
          log(`💬 ${npc.name}: „${resolveNpcTopic(npc, hit[0])}“`, "log-room");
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

  if (folded === "schleifoel" || folded === "benutze schleifoel" || folded === "oelen" || folded === "waffe oelen") {
    if ((state.nextCombatAtkBonus || 0) >= 2) {
      log("Deine Waffe glänzt bereits vor Schleiföl (+2 Angriff für den nächsten Kampf).", "log-system");
      return;
    }
    const idx = state.inventory.indexOf("schleifoel");
    if (idx === -1) {
      log("Du hast kein Schleiföl dabei.", "log-warn");
      return;
    }
    state.inventory.splice(idx, 1);
    state.nextCombatAtkBonus = 2;
    log("🛢️ Du ölst deine Waffe sorgfältig (+2 Angriff im nächsten Kampf).", "log-success");
    saveState();
    renderHud();
    return;
  }

  if (folded === "kraeutertee" || folded === "trinke kraeutertee" || folded === "benutze kraeutertee" || folded === "tee") {
    const idx = state.inventory.indexOf("kraeutertee");
    if (idx === -1) {
      log("Du hast keinen Kräutertee dabei.", "log-warn");
      return;
    }
    state.inventory.splice(idx, 1);
    state.hp = Math.min(state.maxHp, state.hp + 15);
    state.stamina = Math.min(state.maxStamina, state.stamina + 2);
    log("🍵 Du trinkst einen heißen Kräutertee (+15 HP, +2 Ausdauer).", "log-success");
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

  // Bare NPC or companion name in current room -> talk to them
  const directNpcId = [...getActiveNpcs(room), ...(state.companionId ? [state.companionId] : [])].find((id) => {
    const npc = data.npcs[id];
    const comp = data.companions[id];
    const name = npc?.name || comp?.name || id;
    return foldUmlauts(id) === folded || foldUmlauts(name) === folded;
  });
  if (directNpcId) {
    handleNpcTalk(directNpcId);
    return;
  }

  const suggestion = suggestCommand(folded);
  track("command", { raw: trimmed, unknown: true, inCombat: false });
  log(
    suggestion
      ? `Diesen Befehl kenne ich nicht. Meinst du \`${suggestion}\`? (Tippe \`hilfe\` für eine Übersicht.)`
      : "Diesen Befehl kenne ich nicht. Tippe `hilfe` für eine Übersicht.",
    "log-warn"
  );
}

const KNOWN_COMMANDS = [
  "schauen", "schau", "untersuchen", "sprich mit", "frag", "brett", "auftrag", "nimm",
  "oeffne", "essen", "kaufen", "laden", "rueste", "ueben", "tippen", "abschreiben",
  "schreiben", "typeracer", "rollenspiel", "dialog", "gespraech", "ruhen", "beten", "warten", "entgiften",
  "rekrutiere", "entlasse", "angreifen", "trinken", "gegengift", "schleifoel", "kraeutertee",
  "inventar", "aufgaben", "spielstand", "speichern", "fortsetzen", "hilfe"
];

function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
}

function suggestCommand(folded) {
  const word = folded.split(/\s+/)[0];
  if (!word || word.length < 4) return null;
  let best = null;
  let bestDist = 3;
  for (const cmd of KNOWN_COMMANDS) {
    const dist = editDistance(word, cmd.split(/\s+/)[0]);
    if (dist > 0 && dist < bestDist) {
      bestDist = dist;
      best = cmd;
    }
  }
  return best;
}

function curePoisonWithAnneliese() {
  if (!state.playerPoisonTurns) return false;
  const free = state.quests?.annelieses_kamille === "completed" || state.gold < 10;
  const cost = free ? 0 : 10;
  if (cost > 0) state.gold -= cost;
  state.playerPoisonTurns = 0;
  state.hp = Math.min(state.maxHp, state.hp + 5);
  const feeMsg = cost > 0 ? ` (${cost} Gold für die Kräuter)` : " (kostenlos als Dank für deine Hilfe)";
  log(`🌿 Kräuterfrau Anneliese reicht dir sofort einen bitteren Sud: „Trink schnell! Das Gift ist neutralisiert“ (+5 HP${feeMsg}).`, "log-success");
  saveState();
  renderHud();
  return true;
}

function handleNpcTalk(npcId) {
  onBountyNpcTalk(npcId);
  const npc = data.npcs[npcId];
  if (!npc) {
    const comp = data.companions[npcId];
    if (comp) {
      if (comp.introText) log(comp.introText, "log-companion");
      if (state.companionId === comp.id) {
        log(`💬 ${comp.name}: „Ich bin schon an deiner Seite! (Mit \`entlasse ${comp.id}\` kehre ich in die Taverne zurück.)“`, "log-companion");
      } else if (comp.unlockFavor && !state.world.roomFlags[comp.unlockFavor.flag]) {
        const idx = state.inventory.indexOf(comp.unlockFavor.itemId);
        if (idx !== -1) {
          state.inventory.splice(idx, 1);
          state.world.roomFlags[comp.unlockFavor.flag] = true;
          log(comp.unlockFavor.acceptText, "log-success");
          log(`💬 ${comp.name}: „Tippe einfach \`rekrutiere ${comp.id}\`, wenn wir direkt losziehen sollen!“`, "log-companion");
          saveState();
          renderHud();
        } else {
          log(comp.unlockFavor.promptText, "log-companion");
        }
      } else {
        log(`💬 ${comp.name}: „Sprich mich mit \`rekrutiere ${comp.id}\` an, wenn ich mitkommen soll!“`, "log-companion");
      }
    }
    return;
  }

  if (npcId === "anneliese" && state.playerPoisonTurns > 0) {
    curePoisonWithAnneliese();
  }

  if (npcId === "konrad") {
    const forgeTiers = [
      { itemId: "eisenerz", flag: "forgeTier1", bonus: 2, cost: 160, xp: 45, line: "Aus diesem Eisenerz aus dem Gewölbe schmiede ich dir +2 Angriff dauerhaft dazu!" },
      { itemId: "runensplitter", flag: "forgeTier3", bonus: 3, cost: 550, xp: 90, line: "Blauer Runensplitter! *Kling!* Deine Klinge gewinnt +3 Angriff dauerhaft dazu!" }
    ];
    let forgedAny = false;
    for (const ft of forgeTiers) {
      const idx = state.inventory.indexOf(ft.itemId);
      if (idx !== -1 && !state.world.roomFlags[ft.flag]) {
        const itemName = data.items[ft.itemId]?.name || ft.itemId;
        if (state.gold < ft.cost) {
          log(
            `🔨 Schmied Konrad begutachtet **${itemName}**: „Daraus schmiede ich dir +${ft.bonus} Angriff dauerhaft! Für meine Schmiedearbeit brauche ich ${ft.cost} Gold (aktuell: ${state.gold} Gold).“`,
            "log-warn"
          );
          continue;
        }
        state.gold -= ft.cost;
        state.inventory.splice(idx, 1);
        state.world.roomFlags[ft.flag] = true;
        state.bonusAtk = (state.bonusAtk || 0) + ft.bonus;
        log(`🔨 Du gibst Konrad **${itemName}** und zahlst ${ft.cost} Gold.`, "log-system");
        log(`💬 Schmied Konrad: „${ft.line}“`, "log-success");
        const gained = addXp(ft.xp);
        if (gained > 0) {
          log(`✨ LEVEL UP! Du bist jetzt Level ${state.level} (Max HP: ${state.maxHp}, Ausdauer: ${state.maxStamina}).`, "log-success");
        }
        track("quest_update", { questId: `konrad_${ft.flag}`, status: "completed" });
        forgedAny = true;
      }
    }
    if (forgedAny) {
      saveState();
      renderHud();
      if (!state.inventory.includes("glimmererz")) return;
    }
  }

  const q = npc.quest;
  if (q) {
    const status = state.quests[q.id];
    if (status === "completed") {
      log(`💬 ${npc.name}: „${q.afterText || npc.greeting}“`, "log-room");
    } else if (q.requireItem && state.inventory.includes(q.requireItem)) {
      const handedItemName = data.items[q.requireItem]?.name || q.requireItem;
      if (q.costGold && state.gold < q.costGold) {
        log(
          `🔨 ${npc.name} begutachtet **${handedItemName}**: „Perfekt! Für die Schmiedearbeit (+${q.rewardBonusAtk || 0} Angriff dauerhaft) brauche ich ${q.costGold} Gold (aktuell: ${state.gold} Gold).“`,
          "log-warn"
        );
        return;
      }
      if (q.costGold) state.gold -= q.costGold;
      const wasActive = status === "active";
      const idx = state.inventory.indexOf(q.requireItem);
      state.inventory.splice(idx, 1);
      state.quests[q.id] = "completed";
      if (q.rewardGold) state.gold += q.rewardGold;
      for (const it of q.rewardItems || []) {
        const itemObj = data.items[it];
        if (itemObj?.maxHpBonus) {
          state.maxHp += itemObj.maxHpBonus;
          state.hp = Math.min(state.maxHp, state.hp + itemObj.maxHpBonus);
        }
        state.inventory.push(it);
      }
      if (q.rewardBonusAtk) {
        state.bonusAtk = (state.bonusAtk || 0) + q.rewardBonusAtk;
        state.world.roomFlags.weaponSharpened = true;
        if (q.id === "konrads_erz") state.world.roomFlags.forgeTier2 = true;
      }
      if (q.setFlags) {
        for (const fl of q.setFlags) state.world.roomFlags[fl] = true;
      }
      if (!wasActive) {
        log(`📦 Du zeigst ${npc.name} **${handedItemName}** aus deiner Tasche.`, "log-system");
        if (q.preCollectedIntro) log(`💬 ${npc.name}: „${q.preCollectedIntro}“`, "log-room");
      } else {
        log(`📦 Du übergibst **${handedItemName}** an ${npc.name}.`, "log-system");
      }
      log(`💬 ${npc.name}: „${q.completeText}“`, "log-success");
      track("quest_update", { questId: q.id, status: "completed" });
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
      track("quest_update", { questId: q.id, status: "active" });
      saveState();
      renderHud();
    } else {
      log(`💬 ${npc.name}: „${q.reminderText || npc.greeting}“`, "log-room");
    }
  } else {
    log(`💬 ${npc.name}: „${npc.greeting}“`, "log-room");
  }

  if (npcId === "greta") {
    log(`🛏️ Aktueller Preis für Zimmer und warmes Essen: **${getRestCost()} Gold** (mit \`ruhen\`).`, "log-system");
  }

  if (npc.topics && Object.keys(npc.topics).length) {
    const topicList = Object.keys(npc.topics).map((t) => `\`frag ${npc.name.toLowerCase()} nach ${t}\``).join(", ");
    log(`Themen: ${topicList}`, "log-system");
  }
}

function consumeLightOnDarkStep(room) {
  const isNight = state.world.timeOfDay === "nacht";
  const darkNow = !!(room && (room.dark || (room.nightDark && isNight)));
  if (!darkNow || state.inventory.includes("laterne")) return;

  if ((state.torchCharges || 0) <= 0) {
    const idx = state.inventory.indexOf("fackel");
    if (idx === -1) return;
    state.inventory.splice(idx, 1);
    state.torchCharges = TORCH_MAX_CHARGES;
    log(`🔥 Du zündest eine Fackel an (${TORCH_MAX_CHARGES} Schritte Licht).`, "log-system");
    return;
  }

  state.torchCharges = Math.max(0, (state.torchCharges || 0) - 1);
  if (state.torchCharges === 4) {
    log("🔥 Deine Fackel flackert schwach (noch 3 weitere Schritte Licht)!", "log-warn");
  } else if (state.torchCharges === 2) {
    log("🔥 Deine Fackel brennt fast herunter (noch 1 weiterer Schritt Licht)!", "log-warn");
  } else if (state.torchCharges === 1) {
    log("🔥 Deine Fackel verglimmt – im nächsten dunklen Raum erlischt sie!", "log-warn");
  } else if (state.torchCharges === 0) {
    const spareIdx = state.inventory.indexOf("fackel");
    if (spareIdx !== -1) {
      state.inventory.splice(spareIdx, 1);
      state.torchCharges = TORCH_MAX_CHARGES;
      log(
        `🔥 Deine Fackel erlischt – du zündest sofort eine neue aus deiner Tasche an (${TORCH_MAX_CHARGES} Schritte Licht).`,
        "log-system"
      );
    } else {
      log(
        "🌑 Deine letzte Fackel ist heruntergebrannt! Es wird stockdunkel – kaufe Nachschub oder die Sturmlaterne bei Konrad.",
        "log-danger"
      );
    }
  }
}

export function move(dir) {
  const room = data.rooms[state.roomId];
  let nextId = room.exits?.[dir];

  if (!nextId && room.lockedExits?.[dir]) {
    const lock = room.lockedExits[dir];
    if (lock.flag === "cellarUnlocked" && !state.world.roomFlags.cellarUnlocked && state.inventory.includes("kellerschluessel")) {
      state.world.roomFlags.cellarUnlocked = true;
      log("🔑 Der alte Kellerschlüssel passt! Du schließt die schwere Falltür zum Weinkeller auf.", "log-success");
      track("puzzle_event", { puzzle: "cellarUnlocked" });
    }
    if (state.world.roomFlags[lock.flag]) {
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

  const blockingEnemy = getEffectiveEnemyId(room);
  if (blockingEnemy && room.blocksExits?.includes(dir)) {
    const enemy = data.enemies[blockingEnemy];
    log(`⚠️ ${enemy.name} versperrt dir den Weg nach ${dir.toUpperCase()}! Besiege den Gegner zuerst (\`angreifen\`) oder zieh dich in eine andere Richtung zurück.`, "log-warn");
    return;
  }

  const fromId = state.roomId;
  state.lastRoomId = fromId;
  state.pendingPrompt = null;
  state.roomId = nextId;
  if (!state.visited.includes(nextId)) state.visited.push(nextId);

  // Unlock crypt return shortcut automatically once reaching schatzkammer_dorf
  if (nextId === "schatzkammer_dorf" && !state.world.roomFlags.cryptShortcutOpen) {
    state.world.roomFlags.cryptShortcutOpen = true;
  }

  state.world.totalMoves += 1;
  state.world.phaseMoves += 1;
  if (state.world.phaseMoves === PHASE_LENGTH_MOVES - 3) {
    log(
      state.world.timeOfDay === "tag"
        ? "🌅 Die Dämmerung beginnt – bald wird es Nacht."
        : "🌄 Der Horizont wird heller – bald bricht der Tag an.",
      "log-system"
    );
  } else if (state.world.phaseMoves >= PHASE_LENGTH_MOVES) {
    advanceTimePhase("moves");
  }

  track("room_enter", { from: fromId, to: nextId, dir });
  consumeLightOnDarkStep(data.rooms[state.roomId]);
  if (state.playerPoisonTurns > 0) {
    state.playerPoisonTurns -= 1;
    state.hp -= 4;
    if (state.hp <= 0) {
      state.hp = Math.ceil(state.maxHp * 0.5);
      state.playerPoisonTurns = 0;
      state.roomId = "taverne";
      state.lastRoomId = "taverne";
      log("☠️ Das Gift war zu stark! Du brichst unterwegs zusammen und wachst geschwächt in der Taverne wieder auf.", "log-danger");
      saveState();
      describeRoom();
      renderHud();
      return;
    }
    const suffix = state.playerPoisonTurns > 0 ? `noch ${state.playerPoisonTurns} Schritt(e)` : "abgeklungen";
    log(`☠️ Das Gift brennt bei jedem Schritt (-4 HP, ${suffix})! Nutze \`gegengift\` oder eile zu Kräuterfrau Anneliese.`, "log-danger");
  }
  saveState();
  describeRoom();

  const arrivedRoom = data.rooms[state.roomId];
  const arrivedEnemyId = getEffectiveEnemyId(arrivedRoom);
  if (arrivedEnemyId) {
    const arrivedEnemy = data.enemies[arrivedEnemyId];
    if (getEffectiveAggro(arrivedEnemy) === "aggressive") {
      if (arrivedEnemy.aggroText) log(arrivedEnemy.aggroText, "log-danger");
      startCombat(arrivedEnemyId, { trigger: "aggressive" });
      return;
    }
  }
  renderHud();
}
