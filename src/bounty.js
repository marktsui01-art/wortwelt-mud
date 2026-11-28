import { state, data, addXp, saveState, currentPhaseKey } from "./state.js";
import { log, renderHud } from "./ui.js";
import { track } from "./telemetry.js";

const BOUNTY_POOL = [
  {
    id: "bounty_wildschwein",
    archetype: "Jagdauftrag",
    kind: "hunt",
    title: "Wildschwein-Plage auf der Lichtung",
    desc: "Besiege ein wildes Wildschwein auf der Waldlichtung im Südwald.",
    where: "Waldlichtung (Südwald)",
    when: "Jederzeit",
    roomId: "waldlichtung",
    enemyId: "wildschwein",
    rewardGold: 65,
    rewardXp: 30,
    rewardItems: ["apfelkuchen"]
  },
  {
    id: "bounty_nebelwolf",
    archetype: "Jagdauftrag",
    kind: "hunt",
    title: "Grauer Nebelwolf am Fuchsbau",
    desc: "Vertreibe einen gefährlichen Nebelwolf bei den Fuchsbauen im Südwald.",
    where: "Fuchsbaue (Südwald)",
    when: "Jederzeit (besonders nachts)",
    roomId: "fuchsbaue",
    enemyId: "nebelwolf",
    rewardGold: 90,
    rewardXp: 38,
    rewardItems: ["heiltrank"]
  },
  {
    id: "bounty_mehl",
    archetype: "Lieferung",
    kind: "deliver",
    title: "Frisches Mehl für den Bäcker",
    desc: "Hol feines Mehl aus der Wassermühle und bring es dem Bäcker Otto.",
    where: "Wassermühle → Bäckerei",
    when: "Jederzeit",
    sourceRoomId: "wassermuehle",
    itemId: "mehl",
    targetNpcId: "otto",
    rewardGold: 60,
    rewardXp: 25,
    rewardItems: ["brezel"]
  },
  {
    id: "bounty_quellwasser",
    archetype: "Sammlung",
    kind: "deliver",
    title: "Quellwasser für Anneliese",
    desc: "Sammle klares Quellwasser an der Waldbach-Quelle und gib es Anneliese ab.",
    where: "Waldbach-Quelle → Kräutergarten",
    when: "Jederzeit",
    sourceRoomId: "bachquelle",
    itemId: "quellwasser",
    targetNpcId: "anneliese",
    rewardGold: 70,
    rewardXp: 30,
    rewardItems: ["gegengift"]
  },
  {
    id: "bounty_irrlicht",
    archetype: "Nachtwache",
    kind: "hunt",
    title: "Nachtwache am alten Friedhof",
    desc: "Halte nachts auf dem alten Friedhof Wache und vertreibe das Irrlicht.",
    where: "Alter Friedhof",
    when: "Nachts",
    roomId: "alter_friedhof",
    enemyId: "irrlicht",
    requireNight: true,
    rewardGold: 85,
    rewardXp: 35,
    rewardItems: ["gegengift"]
  },
  {
    id: "bounty_patrol_teich",
    archetype: "Nachtwache",
    kind: "patrol",
    title: "Kontrolle am Mühlenteich",
    desc: "Untersuche nachts den alten Bootssteg am Mühlenteich für die Dorfwache.",
    where: "Mühlenteich",
    when: "Nachts",
    roomId: "muehlenteich",
    examineKeys: ["bootssteg", "steg"],
    requireNight: true,
    rewardGold: 65,
    rewardXp: 28,
    rewardItems: ["heiltrank"]
  },
  {
    id: "bounty_alter_keiler",
    archetype: "Jagdauftrag",
    kind: "hunt",
    requiresFlag: "wildschweinCleared",
    title: "Der alte Keiler auf der Lichtung",
    desc: "Stelle dich dem gefürchteten Alten Keiler auf der Waldlichtung im Südwald.",
    where: "Waldlichtung (Südwald)",
    when: "Jederzeit",
    roomId: "waldlichtung",
    enemyId: "alter_keiler",
    rewardGold: 120,
    rewardXp: 55,
    rewardItems: ["heiltrank"]
  },
  {
    id: "bounty_kellerwaechter",
    archetype: "Jagdauftrag",
    kind: "hunt",
    requiresDefeatedRoom: "glockenkrypta",
    title: "Rückkehr in die Glockenkrypta",
    desc: "Prüfe das Alte Gewölbe und vertreibe den rastlosen Kellerwächter erneut.",
    where: "Glockenkrypta (Gewölbe)",
    when: "Jederzeit",
    roomId: "glockenkrypta",
    enemyId: "kellerwaechter",
    rewardGold: 130,
    rewardXp: 60,
    rewardItems: ["heiltrank"]
  },
  {
    id: "bounty_hoehlenspinne",
    archetype: "Jagdauftrag",
    kind: "hunt",
    requiresDefeatedRoom: "dunkler_stollen",
    title: "Spinnennest im Stollen",
    desc: "Sichere den dunklen Stollen der alten Mine vor einer weiteren Höhlenspinne.",
    where: "Dunkler Stollen (Mine)",
    when: "Jederzeit",
    roomId: "dunkler_stollen",
    enemyId: "hoehlenspinne",
    rewardGold: 110,
    rewardXp: 50,
    rewardItems: ["gegengift"]
  },
  {
    id: "bounty_minen_kobold",
    archetype: "Jagdauftrag",
    kind: "hunt",
    requiresDefeatedRoom: "verlassene_kammer",
    title: "Plünderer in der Wachkammer",
    desc: "Vertreibe einen dreisten Minenkobold aus der verlassenen Kammer.",
    where: "Verlassene Kammer (Mine)",
    when: "Jederzeit",
    roomId: "verlassene_kammer",
    enemyId: "minen_kobold",
    rewardGold: 115,
    rewardXp: 52,
    rewardItems: ["apfelkuchen"]
  },
  {
    id: "bounty_minentroll",
    archetype: "Jagdauftrag",
    kind: "hunt",
    requiresDefeatedRoom: "tiefschacht",
    title: "Herausforderung im Tiefschacht",
    desc: "Stelle dich erneut einem mächtigen Minentroll tief unten in der Mine.",
    where: "Tiefschacht (Mine)",
    when: "Jederzeit",
    roomId: "tiefschacht",
    enemyId: "minentroll",
    rewardGold: 165,
    rewardXp: 75,
    rewardItems: ["heiltrank", "heiltrank"]
  }
];

function findTemplate(id) {
  return BOUNTY_POOL.find((b) => b.id === id);
}

function isBountyUnlocked(tpl) {
  if (!tpl) return false;
  if (tpl.requiresFlag && !state.world.roomFlags?.[tpl.requiresFlag]) return false;
  if (tpl.requiresDefeatedRoom && !state.defeatedEnemies.includes(tpl.requiresDefeatedRoom)) return false;
  return true;
}

function buildActiveList(existingActive = []) {
  const keep = existingActive.filter((b) => b.status === "active");
  const keepIds = new Set(keep.map((b) => b.id));
  const usedKinds = new Set(keep.map((b) => findTemplate(b.id)?.archetype));
  const unlockedPool = BOUNTY_POOL.filter((tpl) => isBountyUnlocked(tpl));

  const desiredArchetypes = ["Jagdauftrag", "Lieferung", "Nachtwache"];
  const picked = [...keep];

  for (const arch of desiredArchetypes) {
    if (picked.length >= 3) break;
    if (usedKinds.has(arch)) continue;
    const candidates = unlockedPool.filter(
      (tpl) => !keepIds.has(tpl.id) && (tpl.archetype === arch || (arch === "Lieferung" && tpl.archetype === "Sammlung"))
    );
    if (candidates.length) {
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      picked.push({ id: pick.id, status: "open" });
      keepIds.add(pick.id);
      usedKinds.add(arch);
    }
  }

  for (const tpl of unlockedPool) {
    if (picked.length >= 3) break;
    if (!keepIds.has(tpl.id)) {
      picked.push({ id: tpl.id, status: "open" });
      keepIds.add(tpl.id);
    }
  }
  return picked.slice(0, 3);
}

export function ensureBounties(forceRefresh = false) {
  const bState = state.world.bounties;
  const key = currentPhaseKey();
  if (forceRefresh || !bState.active.length || bState.lastRefreshKey !== key) {
    bState.active = buildActiveList(bState.active);
    bState.lastRefreshKey = key;
  }
  return bState.active;
}

export function getBountyViews() {
  const list = ensureBounties();
  return list
    .map((entry, idx) => {
      const tpl = findTemplate(entry.id);
      if (!tpl) return null;
      return { index: idx + 1, status: entry.status, ...tpl };
    })
    .filter(Boolean);
}

export function listBounties() {
  const views = getBountyViews();
  const lines = ["📋 Anschlagbrett — Aktuelle Dorf-Aufträge:"];
  for (const b of views) {
    const tag = b.status === "active" ? "[Aktiv]" : b.status === "completed" ? "[Erledigt]" : `[Offen — \`auftrag ${b.index}\`]`;
    const rewards = [
      `${b.rewardGold} Gold`,
      `${b.rewardXp} XP`,
      ...(b.rewardItems || []).map((id) => data.items[id]?.name || id)
    ].join(", ");
    lines.push(`${b.index}. **${b.title}** (${b.archetype}) ${tag}\n   ${b.desc}\n   Ort: ${b.where} | Wann: ${b.when} | Lohn: ${rewards}`);
  }
  log(lines.join("\n"), "log-system");
}

export function acceptBounty(indexNum) {
  const list = ensureBounties();
  const idx = indexNum - 1;
  const entry = list[idx];
  if (!entry) {
    log("Diesen Auftrag gibt es am Anschlagbrett nicht (wähle 1–3).", "log-warn");
    return;
  }
  const tpl = findTemplate(entry.id);
  if (entry.status === "active") {
    log(`Der Auftrag **${tpl.title}** läuft bereits!`, "log-system");
    return;
  }
  if (entry.status === "completed") {
    log("Dieser Auftrag wurde in dieser Tageszeit schon erledigt.", "log-system");
    return;
  }
  entry.status = "active";
  // Clear respawn lock on target hunt room so contract target is immediately available
  if (tpl.kind === "hunt" && tpl.roomId && state.world.defeatedRespawns[tpl.roomId]) {
    delete state.world.defeatedRespawns[tpl.roomId];
  }
  log(`📜 Auftrag angenommen: **${tpl.title}** — ${tpl.desc}`, "log-success");
  track("bounty_update", { bountyId: tpl.id, status: "active" });
  saveState();
  renderHud();
}

function grantBountyReward(entry, tpl) {
  entry.status = "completed";
  state.world.bounties.completedCount += 1;
  state.gold += tpl.rewardGold;
  for (const itemId of tpl.rewardItems || []) {
    state.inventory.push(itemId);
  }
  const itemNames = (tpl.rewardItems || []).map((id) => data.items[id]?.name || id).join(", ");
  log(
    `🎉 Auftrag erfüllt: **${tpl.title}**! Lohn: +${tpl.rewardGold} Gold, +${tpl.rewardXp} XP${itemNames ? `, ${itemNames}` : ""}.`,
    "log-success"
  );
  const gained = addXp(tpl.rewardXp);
  if (gained > 0) {
    log(`✨ LEVEL UP! Du bist jetzt Level ${state.level} (Max HP: ${state.maxHp}, Ausdauer: ${state.maxStamina}).`, "log-success");
  }
  track("bounty_update", { bountyId: tpl.id, status: "completed" });
  saveState();
  renderHud();
}

export function getActiveBountyEnemy(roomId) {
  const list = ensureBounties();
  for (const entry of list) {
    if (entry.status !== "active") continue;
    const tpl = findTemplate(entry.id);
    if (tpl?.kind === "hunt" && tpl.roomId === roomId) {
      if (tpl.requireNight && state.world.timeOfDay !== "nacht") continue;
      return tpl.enemyId;
    }
  }
  return null;
}

export function onBountyKill(roomId, enemyId) {
  const list = ensureBounties();
  for (const entry of list) {
    if (entry.status !== "active") continue;
    const tpl = findTemplate(entry.id);
    if (tpl?.kind === "hunt" && tpl.roomId === roomId && tpl.enemyId === enemyId) {
      grantBountyReward(entry, tpl);
    }
  }
}

export function onBountyExamine(roomId, examineKey) {
  const list = ensureBounties();
  for (const entry of list) {
    if (entry.status !== "active") continue;
    const tpl = findTemplate(entry.id);
    if (
      tpl?.kind === "patrol" &&
      tpl.roomId === roomId &&
      tpl.examineKeys?.includes(examineKey) &&
      (!tpl.requireNight || state.world.timeOfDay === "nacht")
    ) {
      grantBountyReward(entry, tpl);
    }
  }
}

export function onBountyNpcTalk(npcId) {
  const list = ensureBounties();
  let completedAny = false;
  for (const entry of list) {
    if (entry.status !== "active") continue;
    const tpl = findTemplate(entry.id);
    if (tpl?.kind === "deliver" && tpl.targetNpcId === npcId && state.inventory.includes(tpl.itemId)) {
      const idx = state.inventory.indexOf(tpl.itemId);
      state.inventory.splice(idx, 1);
      log(`💬 ${data.npcs[npcId]?.name || npcId}: „Perfekt, genau das habe ich gebraucht! Danke für die Lieferung!“`, "log-success");
      grantBountyReward(entry, tpl);
      completedAny = true;
    }
  }
  return completedAny;
}
