import { state, data, addXp, saveState, foldUmlauts, currentPhaseKey, hasLight } from "./state.js";
import { log, renderHud } from "./ui.js";
import { track } from "./telemetry.js";
import { onBountyKill } from "./bounty.js";
import { describeRoom } from "./parser.js";

const SPEED_BASE_MS = {
  relaxed: 0,
  normal: 30000,
  fast: 10000
};

const ZONE_SPEED_MULT = {
  dorf: 1.15,
  dorf_gewoelbe: 1.0,
  mine: 1.0,
  turm: 0.85
};

let combatInterval = null;
let timerTotalMs = 0;
let timerRemainingMs = 0;
let timerPausedReason = null;
let lastTickAt = 0;
let turnStartedAt = 0;
let clockMode = "realtime";

export function setCombatClockMode(mode) {
  clockMode = mode === "manual" ? "manual" : "realtime";
}

function isDarkWithoutLight() {
  const room = data.rooms[state.roomId];
  if (!room) return false;
  const darkNow = room.dark || (room.nightDark && state.world.timeOfDay === "nacht");
  return !!(darkNow && !hasLight());
}

function isCounterVerb(telegraph, cmd) {
  if (!telegraph?.counters) return true;
  const target = foldUmlauts(cmd);
  return telegraph.counters.some((c) => foldUmlauts(c) === target);
}

function getWindupDurationMs(combat) {
  const base = SPEED_BASE_MS[state.combatSpeed] || 0;
  if (!base) return 0;
  const room = data.rooms[state.roomId];
  const zoneMult = ZONE_SPEED_MULT[room?.zone] ?? 1.0;
  const tpl = data.enemies[combat.enemyId];
  const enemyMult = tpl?.windupMult ?? 1.0;
  let ms = Math.max(2500, Math.round(base * zoneMult * enemyMult));
  if (combat.turn1Grace && combat.turns === 0) {
    ms = Math.round(ms * 1.5);
  }
  return ms;
}

export function getCombatTimerState() {
  if (!state.combat || !timerTotalMs) return null;
  return {
    totalMs: timerTotalMs,
    remainingMs: Math.max(0, timerRemainingMs),
    pausedReason: timerPausedReason
  };
}

function updateTimerUi() {
  if (typeof document === "undefined") return;
  const box = document.getElementById("combat-timer");
  const label = document.getElementById("combat-timer-label");
  const fill = document.getElementById("combat-timer-fill");
  if (!box || !label || !fill) return;
  if (!state.combat || !timerTotalMs) {
    box.classList.add("hidden");
    return;
  }
  box.classList.remove("hidden");
  const pct = Math.max(0, Math.min(100, (timerRemainingMs / timerTotalMs) * 100));
  fill.style.width = `${pct}%`;
  const secs = (Math.max(0, timerRemainingMs) / 1000).toFixed(1);
  label.textContent = timerPausedReason
    ? `⏸️ Pausiert (${timerPausedReason}) • ${secs}s`
    : `⏳ Gegnerzug in ${secs}s`;
  box.classList.toggle("paused", !!timerPausedReason);
}

export function stopCombatTimer() {
  if (combatInterval) {
    clearInterval(combatInterval);
    combatInterval = null;
  }
  timerTotalMs = 0;
  timerRemainingMs = 0;
  timerPausedReason = null;
  updateTimerUi();
}

export function pauseCombatTimer(reason = "Wörterbuch") {
  if (!state.combat || !timerTotalMs || timerPausedReason) return;
  timerPausedReason = reason;
  updateTimerUi();
}

export function resumeCombatTimer() {
  if (!state.combat || !timerTotalMs || !timerPausedReason) return;
  timerPausedReason = null;
  lastTickAt = Date.now();
  updateTimerUi();
}

function startTurnTimer() {
  stopCombatTimer();
  const c = state.combat;
  if (!c) return;
  turnStartedAt = Date.now();
  const duration = getWindupDurationMs(c);
  if (!duration) return;

  timerTotalMs = duration;
  timerRemainingMs = duration;
  timerPausedReason = null;
  lastTickAt = Date.now();
  updateTimerUi();
  if (clockMode === "manual") return;

  combatInterval = setInterval(() => {
    if (!state.combat) {
      stopCombatTimer();
      return;
    }
    const now = Date.now();
    if (!timerPausedReason) {
      timerRemainingMs -= now - lastTickAt;
    }
    lastTickAt = now;
    if (timerRemainingMs <= 0) {
      const elapsed = timerTotalMs;
      stopCombatTimer();
      handleCombatTimeout(elapsed);
      return;
    }
    updateTimerUi();
  }, 100);
}

export function tickCombatTimer(deltaMs) {
  if (!state.combat || !timerTotalMs || timerPausedReason) return false;
  timerRemainingMs -= deltaMs;
  if (timerRemainingMs <= 0) {
    const elapsed = timerTotalMs;
    stopCombatTimer();
    handleCombatTimeout(elapsed);
    return true;
  }
  updateTimerUi();
  return false;
}

function handleCombatTimeout(elapsedMs = 0) {
  const c = state.combat;
  if (!c) return;
  log("⏱️ Zu langsam! Der Gegner nutzt die Lücke aus!", "log-warn");
  track("combat_action", {
    enemyId: c.enemyId,
    action: "timeout",
    timedOut: true,
    responseMs: elapsedMs || timerTotalMs || 0
  });
  c.lastDodged = false;
  c.lastBlocked = false;
  c.wasConsecutiveBlock = false;
  c.playerAttackedThisTurn = false;
  resolveEnemyTurn();
}

export function syncCombatSpeedTimer() {
  if (!state.combat) {
    stopCombatTimer();
    return;
  }
  startTurnTimer();
}

function trackCombatEnd(c, outcome) {
  const hpLeft = outcome === "defeat" ? 0 : Math.max(0, state.hp);
  const startHp = typeof c.startHp === "number" ? c.startHp : state.maxHp;
  const hpLostPct =
    state.maxHp > 0
      ? Math.max(0, Math.round(((startHp - hpLeft) / state.maxHp) * 100))
      : 0;
  track("combat_end", {
    enemyId: c.enemyId,
    outcome,
    turns: c.turns,
    hpLeft,
    maxHp: state.maxHp,
    hpLostPct,
    weaponId: state.weaponId,
    companionId: state.companionId || null,
    level: state.level,
    potionsUsed: c.potionsUsed || 0,
    aggroTrigger: c.aggroTrigger || "manual"
  });
}

export function startCombat(enemyId, opts = {}) {
  const tpl = data.enemies[enemyId];
  if (!tpl) return;
  state.pendingPrompt = null;
  state.combat = {
    enemyId,
    name: tpl.name,
    hp: tpl.maxHp,
    maxHp: tpl.maxHp,
    atk: tpl.atk,
    gold: tpl.gold,
    xp: tpl.xp,
    isBoss: !!tpl.isBoss,
    repeatable: !!tpl.repeatable,
    enrageAtHalf: !!tpl.enrageAtHalf,
    enraged: false,
    poisonTurns: 0,
    burnTurns: 0,
    stunned: false,
    ccImmune: 0,
    shielded: false,
    shieldTurns: 0,
    telegraph: null,
    playerBlocking: false,
    playerDodging: false,
    lastDodged: false,
    lastBlocked: false,
    wasConsecutiveBlock: false,
    poisonImmuneThisTurn: false,
    counterWindow: 0,
    counterReady: false,
    taunted: false,
    tauntsUsed: 0,
    miraHealsUsed: 0,
    playerAttackedThisTurn: false,
    aggroTrigger: opts.trigger || "manual",
    turn1Grace: opts.trigger === "aggressive",
    potionsUsed: 0,
    startHp: state.hp,
    combatBonusAtk: state.nextCombatAtkBonus || 0,
    turns: 0
  };
  state.nextCombatAtkBonus = 0;
  log(`⚔️ Kampf begonnen gegen ${tpl.name} (${tpl.maxHp} HP)!`, "log-danger");
  if (state.combat.combatBonusAtk > 0) {
    log(`🛢️ Deine geschliffene Waffe glänzt scharf (+${state.combat.combatBonusAtk} Angriff in diesem Kampf)!`, "log-success");
  }
  if (isDarkWithoutLight()) {
    log("🌑 Es ist stockdunkel ohne Licht! (-2 eigener Schaden, +3 gegnerischer Schaden)", "log-warn");
  }
  track("combat_start", { enemyId, combatSpeed: state.combatSpeed, aggroTrigger: state.combat.aggroTrigger });
  advanceTelegraph();
  startTurnTimer();
  saveState();
  renderHud();
}

export function advanceTelegraph() {
  const c = state.combat;
  if (!c) return;
  const tpl = data.enemies[c.enemyId];
  if (tpl.telegraphs?.length && Math.random() < 0.65) {
    c.telegraph = tpl.telegraphs[Math.floor(Math.random() * tpl.telegraphs.length)];
    if (c.telegraph.grantsShield) {
      c.shielded = true;
      c.shieldTurns = 2;
      log(`⚠️ WARNUNG: ${c.telegraph.warn} (Schild aktiv!)`, "log-warn");
    } else {
      log(`⚠️ WARNUNG: ${c.telegraph.warn}`, "log-warn");
    }
  } else {
    c.telegraph = null;
  }
}

function consumeFoodInCombat(foodId) {
  const idx = state.inventory.indexOf(foodId);
  if (idx === -1) return false;
  const item = data.items[foodId];
  state.inventory.splice(idx, 1);
  if (item.heal) state.hp = Math.min(state.maxHp, state.hp + item.heal);
  if (item.stamina) state.stamina = Math.min(state.maxStamina, state.stamina + item.stamina);
  const parts = [];
  if (item.heal) parts.push(`+${item.heal} HP`);
  if (item.stamina) parts.push(`+${item.stamina} Ausdauer`);
  const verbWord = foodId === "kraeutertee" ? "trinkst" : "isst";
  log(`Du ${verbWord} ${item.name} (${parts.join(", ")}).`, "log-success");
  return true;
}

export function applyPlayerCommand(rawVerb) {
  const c = state.combat;
  if (!c) return false;
  const verb = foldUmlauts(rawVerb);
  const weapon = data.items[state.weaponId];
  const responseMs = turnStartedAt ? Date.now() - turnStartedAt : 0;

  if (state.companionId) {
    const comp = data.companions[state.companionId];
    const order = comp.order;
    const orderVerb = verb
      .replace(new RegExp(`^(${foldUmlauts(comp.name)}|${foldUmlauts(comp.id)})\\s*[:\\-,]?\\s+`), "")
      .trim();
    if (orderVerb === foldUmlauts(order.cmd) || order.aliases.some((a) => foldUmlauts(a) === orderVerb)) {
      if (state.companionCooldown > 0) {
        log(`${comp.name} braucht noch ${state.companionCooldown} Runde(n) zum Erholen.`, "log-system");
        return true;
      }
      if (order.effect === "taunt" && (c.tauntsUsed || 0) >= 2) {
        log("Lukas keucht schwer: „Mein Schildarm braucht erst eine Verschnaufpause!“", "log-warn");
        return true;
      }
      if (order.effect === "heal" && (c.miraHealsUsed || 0) >= 3) {
        log("Mira ruft: „Meine Kampfphiolen sind für diesen Kampf leer!“", "log-warn");
        return true;
      }
      stopCombatTimer();
      c.lastDodged = false;
      c.lastBlocked = false;
      c.wasConsecutiveBlock = false;
      c.playerAttackedThisTurn = false;
      log(order.echo, "log-companion");
      log(order.result, "log-companion");
      if (order.effect === "taunt") {
        c.taunted = true;
        c.tauntsUsed = (c.tauntsUsed || 0) + 1;
      }
      if (order.effect === "heal") {
        c.miraHealsUsed = (c.miraHealsUsed || 0) + 1;
        state.hp = Math.min(state.maxHp, state.hp + order.healAmount);
      }
      state.companionCooldown = order.cooldown + 1;
      track("combat_action", { enemyId: c.enemyId, action: order.cmd, responseMs });
      resolveEnemyTurn();
      return true;
    }
  }

  if (verb === "fliehen" || verb === "flee") {
    stopCombatTimer();
    const shouldRetreat =
      c.aggroTrigger === "aggressive" &&
      state.lastRoomId &&
      state.lastRoomId !== state.roomId &&
      data.rooms[state.lastRoomId];
    log("Du ziehst dich vorsichtig aus dem Kampf zurück.", "log-system");
    trackCombatEnd(c, "flee");
    state.combat = null;
    if (shouldRetreat) {
      state.roomId = state.lastRoomId;
      log(`Du weichst hastig zurück in Richtung ${data.rooms[state.roomId].name}!`, "log-system");
      saveState();
      describeRoom();
      renderHud();
      return true;
    }
    saveState();
    renderHud();
    return true;
  }

  if (verb === "trinken" || verb === "heiltrank" || verb === "benutze heiltrank" || verb === "trinke heiltrank") {
    const idx = state.inventory.indexOf("heiltrank");
    if (idx === -1) {
      log("Du hast keinen Heiltrank in deiner Tasche.", "log-warn");
      return true;
    }
    stopCombatTimer();
    c.lastDodged = false;
    c.lastBlocked = false;
    c.wasConsecutiveBlock = false;
    c.playerAttackedThisTurn = false;
    c.potionsUsed = (c.potionsUsed || 0) + 1;
    state.inventory.splice(idx, 1);
    state.hp = Math.min(state.maxHp, state.hp + 30);
    log("Du trinkst einen Heiltrank und gewinnst +30 HP!", "log-success");
    track("combat_action", { enemyId: c.enemyId, action: "heiltrank", responseMs });
    resolveEnemyTurn();
    return true;
  }

  if (verb === "gegengift" || verb === "benutze gegengift" || verb === "trinke gegengift" || verb === "antidote") {
    const idx = state.inventory.findIndex((id) => id === "gegengift" || id === "gegenden_gift");
    if (idx === -1) {
      log("Du hast kein Gegengift in deiner Tasche.", "log-warn");
      return true;
    }
    stopCombatTimer();
    c.lastDodged = false;
    c.lastBlocked = false;
    c.wasConsecutiveBlock = false;
    c.playerAttackedThisTurn = false;
    c.potionsUsed = (c.potionsUsed || 0) + 1;
    c.poisonImmuneThisTurn = true;
    state.inventory.splice(idx, 1);
    state.playerPoisonTurns = 0;
    state.hp = Math.min(state.maxHp, state.hp + 10);
    log("Du trinkst Gegengift! Die Vergiftung ist geheilt (+10 HP, diese Runde immun gegen Gift).", "log-success");
    track("combat_action", { enemyId: c.enemyId, action: "gegengift", responseMs });
    resolveEnemyTurn();
    return true;
  }

  if (verb === "apfelkuchen" || verb === "essen apfelkuchen" || verb === "iss apfelkuchen" || verb === "benutze apfelkuchen") {
    if (!consumeFoodInCombat("apfelkuchen")) {
      log("Du hast keinen Apfelkuchen dabei.", "log-warn");
      return true;
    }
    stopCombatTimer();
    c.lastDodged = false;
    c.lastBlocked = false;
    c.wasConsecutiveBlock = false;
    c.playerAttackedThisTurn = false;
    c.potionsUsed = (c.potionsUsed || 0) + 1;
    track("combat_action", { enemyId: c.enemyId, action: "apfelkuchen", responseMs });
    resolveEnemyTurn();
    return true;
  }

  if (verb === "brezel" || verb === "essen brezel" || verb === "iss brezel" || verb === "benutze brezel") {
    if (!consumeFoodInCombat("brezel")) {
      log("Du hast keine Brezel dabei.", "log-warn");
      return true;
    }
    stopCombatTimer();
    c.lastDodged = false;
    c.lastBlocked = false;
    c.wasConsecutiveBlock = false;
    c.playerAttackedThisTurn = false;
    c.potionsUsed = (c.potionsUsed || 0) + 1;
    track("combat_action", { enemyId: c.enemyId, action: "brezel", responseMs });
    resolveEnemyTurn();
    return true;
  }

  if (verb === "kraeutertee" || verb === "trinke kraeutertee" || verb === "benutze kraeutertee" || verb === "tee") {
    if (!consumeFoodInCombat("kraeutertee")) {
      log("Du hast keinen Kräutertee dabei.", "log-warn");
      return true;
    }
    stopCombatTimer();
    c.lastDodged = false;
    c.lastBlocked = false;
    c.wasConsecutiveBlock = false;
    c.playerAttackedThisTurn = false;
    c.potionsUsed = (c.potionsUsed || 0) + 1;
    track("combat_action", { enemyId: c.enemyId, action: "kraeutertee", responseMs });
    resolveEnemyTurn();
    return true;
  }

  if (verb === "angreifen" || verb === "attack" || verb === "schlagen" || verb === "schlag" || verb === "hauen") {
    stopCombatTimer();
    c.lastDodged = false;
    c.lastBlocked = false;
    c.wasConsecutiveBlock = false;
    c.playerAttackedThisTurn = true;
    const darkPenalty = isDarkWithoutLight() ? 2 : 0;
    let dmg = Math.max(1, weapon.atk + state.level + (state.bonusAtk || 0) + (c.combatBonusAtk || 0) - darkPenalty);
    if (c.shielded) {
      dmg = Math.max(2, Math.floor(dmg * 0.35));
      log(`Dein Angriff trifft ${c.name}, aber der Schild dämpft den Schaden (${dmg} Schaden — brich Schilde mit Fähigkeiten/Konter!).`, "log-system");
    } else {
      log(`Du greifst ${c.name} mit ${weapon.name} an (${dmg} Schaden).`, "log-room");
    }
    c.hp -= dmg;
    state.stamina = Math.min(state.maxStamina, state.stamina + 1);
    track("combat_action", { enemyId: c.enemyId, action: "angreifen", dmg, responseMs });
    resolveEnemyTurn();
    return true;
  }

  const ability = weapon.abilities.find(
    (a) => foldUmlauts(a.cmd) === verb || (a.aliases || []).some((al) => foldUmlauts(al) === verb)
  );
  if (ability) {
    if (ability.effect === "dodge" && c.lastDodged) {
      log("Du brauchst erst wieder festen Stand, bevor du erneut ausweichen kannst!", "log-warn");
      return true;
    }
    if (state.stamina < ability.stamina) {
      log(`Nicht genug Ausdauer! Du brauchst ${ability.stamina} Ausdauer (nutze \`angreifen\`, um +1 Ausdauer zu sammeln).`, "log-warn");
      return true;
    }
    stopCombatTimer();
    state.stamina -= ability.stamina;
    c.lastDodged = ability.effect === "dodge";
    if (ability.effect === "block") {
      c.wasConsecutiveBlock = !!c.lastBlocked;
      c.lastBlocked = true;
    } else {
      c.wasConsecutiveBlock = false;
      c.lastBlocked = false;
    }
    c.playerAttackedThisTurn = !["block", "dodge"].includes(ability.effect);
    const hadTelegraph = !!c.telegraph;
    const ccBlocked = (ability.effect === "stun" || ability.effect === "freeze") && c.ccImmune > 0;
    const countered = hadTelegraph && !ccBlocked && isCounterVerb(c.telegraph, ability.cmd);
    executePlayerAbility(ability, weapon);
    track("combat_action", {
      enemyId: c.enemyId,
      action: ability.cmd,
      hadTelegraph,
      countered,
      responseMs
    });
    resolveEnemyTurn();
    return true;
  }

  return false;
}

export const handleCombatAction = applyPlayerCommand;

function executePlayerAbility(ab, weapon) {
  const c = state.combat;
  const darkPenalty = isDarkWithoutLight() ? 2 : 0;
  const atkPower = weapon.atk + (state.bonusAtk || 0) + (c.combatBonusAtk || 0);
  const countered = isCounterVerb(c.telegraph, ab.cmd);

  switch (ab.effect) {
    case "block":
      c.playerBlocking = true;
      log("Du hebst deinen Schild und gehst in Abwehrstellung!", "log-success");
      break;
    case "counter": {
      const wasCounterReady = c.counterReady || c.counterWindow > 0;
      const mult = wasCounterReady ? 2.2 : 1.2;
      let dmg = Math.max(1, Math.round((atkPower + state.level) * mult) - darkPenalty);
      if (c.shielded && !wasCounterReady) dmg = Math.max(2, Math.floor(dmg * 0.5));
      if (c.shielded && wasCounterReady) {
        c.shielded = false;
        c.shieldTurns = 0;
        log(`🎯 Dein perfekter Konter durchbricht den Schild von ${c.name} für ${dmg} Schaden!`, "log-success");
      } else {
        log(`Du konterst blitzschnell für ${dmg} Schaden!`, "log-success");
      }
      c.counterWindow = 0;
      c.counterReady = false;
      c.hp -= dmg;
      break;
    }
    case "dodge":
      c.playerDodging = true;
      log("Du gehst in die Knie und bereitest ein Ausweichmanöver vor!", "log-success");
      break;
    case "poison": {
      const dmg = Math.max(1, Math.round(atkPower * 0.8) - darkPenalty);
      c.hp -= dmg;
      c.poisonTurns = 3;
      log(`Deine Dolche treffen für ${dmg} Schaden und vergiften ${c.name} (3 Runden)!`, "log-success");
      break;
    }
    case "stun": {
      const dmg = Math.max(1, Math.round(atkPower * 0.9) - darkPenalty);
      c.hp -= dmg;
      if (c.ccImmune > 0) {
        log(`Wuchtiger Treffer (${dmg} Schaden), aber ${c.name} ist noch unerschütterlich und schüttelt die Wirkung ab!`, "log-warn");
      } else if (c.telegraph && !countered) {
        log(`Wuchtiger Treffer (${dmg} Schaden), aber ${c.name} lässt sich davon nicht unterbrechen!`, "log-warn");
      } else {
        c.stunned = true;
        c.telegraph = null;
        log(`🎯 Wuchtiger Treffer (${dmg} Schaden)! ${c.name} ist betäubt und verliert den nächsten Zug!`, "log-success");
      }
      break;
    }
    case "shatter": {
      const hadShield = c.shielded;
      c.shielded = false;
      c.shieldTurns = 0;
      const dmg = Math.max(1, Math.round((atkPower + state.level) * (hadShield ? 1.8 : 1.3)) - darkPenalty);
      c.hp -= dmg;
      log(
        hadShield
          ? `🎯 Du zerschmetterst den Schild von ${c.name} und verursachst ${dmg} Schaden!`
          : `Du schlägst hart zu und verursachst ${dmg} Schaden!`,
        "log-success"
      );
      break;
    }
    case "freeze": {
      const dmg = Math.max(1, Math.round(atkPower * 0.7) - darkPenalty);
      c.hp -= dmg;
      if (c.ccImmune > 0) {
        log(`Eisige Runen treffen (${dmg} Schaden), aber ${c.name} ist noch unerschütterlich und schüttelt die Wirkung ab!`, "log-warn");
      } else if (c.telegraph && !countered) {
        log(`Eisige Runen treffen (${dmg} Schaden), aber ${c.name} bricht durch das Eis!`, "log-warn");
      } else {
        c.stunned = true;
        c.telegraph = null;
        log(`🎯 Eisige Runen frieren ${c.name} ein (${dmg} Schaden, Zug unterbrochen)!`, "log-success");
      }
      break;
    }
    case "burn": {
      const dmg = Math.max(1, Math.round(atkPower * 0.9) - darkPenalty);
      const hadShield = c.shielded;
      c.hp -= dmg;
      c.burnTurns = 3;
      c.shielded = false;
      c.shieldTurns = 0;
      log(
        hadShield
          ? `🎯 Flammen schmelzen den Schild von ${c.name} (${dmg} Schaden, brennt 3 Runden)!`
          : `Flammen erfassen ${c.name} (${dmg} Schaden, brennt 3 Runden)!`,
        "log-success"
      );
      break;
    }
  }
}

export function resolveEnemyTurn() {
  const c = state.combat;
  if (!c) return;
  c.turns += 1;
  // Unspent counter windows expire after 1 player turn
  c.counterWindow = 0;
  c.counterReady = false;

  if (state.companionId && c.hp > 0 && c.playerAttackedThisTurn) {
    const comp = data.companions[state.companionId];
    if (state.companionStance === "aggressive") {
      const assist = 3 + Math.floor(state.level / 2);
      c.hp -= assist;
      log(`${comp.name} greift mit an (${assist} Schaden).`, "log-companion");
    }
  }
  c.playerAttackedThisTurn = false;

  if (c.poisonTurns > 0 && c.hp > 0) {
    c.hp -= 6;
    c.poisonTurns -= 1;
    log(`${c.name} erleidet 6 Giftschaden.`, "log-system");
  }
  if (c.burnTurns > 0 && c.hp > 0) {
    c.hp -= 7;
    c.burnTurns -= 1;
    log(`${c.name} erleidet 7 Feuerschaden.`, "log-system");
  }

  if (c.hp <= 0) {
    winCombat();
    return;
  }

  if (c.enrageAtHalf && !c.enraged && c.hp <= Math.ceil(c.maxHp * 0.5)) {
    c.enraged = true;
    c.atk += 3;
    log(`🔥 ${c.name} gerät in Raserei (+3 Angriff)!`, "log-danger");
  }

  if (c.stunned) {
    log(`${c.name} kann sich in dieser Runde nicht bewegen!`, "log-success");
    c.stunned = false;
    c.ccImmune = 1;
  } else {
    const darkExtra = isDarkWithoutLight() ? 3 : 0;
    const incoming = (c.telegraph ? c.telegraph.damage : c.atk) + darkExtra;

    if (c.taunted) {
      const compName = data.companions[state.companionId]?.name || "Dein Begleiter";
      if (c.isBoss || c.telegraph?.unstoppableTaunt) {
        const splash = Math.max(1, Math.round(incoming * 0.4));
        state.hp -= splash;
        log(`${compName} fängt die Wucht teilweise ab, aber der Stoß trifft dich (-${splash} HP)!`, "log-warn");
      } else {
        log(`${compName} fängt den Angriff von ${c.name} ab! Du nimmst 0 Schaden.`, "log-companion");
      }
      c.taunted = false;
    } else if (c.playerBlocking) {
      if (c.wasConsecutiveBlock) {
        const fatigueDmg = Math.max(1, Math.floor(incoming * 0.5));
        state.hp -= fatigueDmg;
        log(`Dein Arm zittert noch vom letzten Block (-${fatigueDmg} HP)!`, "log-warn");
      } else if (c.telegraph && isCounterVerb(c.telegraph, "blocken")) {
        log(`🎯 Du blockst den Angriff von ${c.name} perfekt ab! Dein Konter ist bereit.`, "log-success");
        c.counterWindow = 1;
        c.counterReady = true;
      } else if (!c.telegraph) {
        const chip = Math.max(1, Math.round(incoming * 0.3));
        state.hp -= chip;
        log(`Du fängst den Schlag teilweise mit dem Schild ab (-${chip} HP).`, "log-warn");
      } else {
        const partial = Math.max(1, Math.floor(incoming * 0.5));
        state.hp -= partial;
        log(`Du blockst teilweise, aber ${c.name} durchbricht deine Deckung (-${partial} HP).`, "log-warn");
      }
    } else if (c.playerDodging) {
      if (isCounterVerb(c.telegraph, "ausweichen")) {
        if (c.telegraph) {
          state.stamina = Math.min(state.maxStamina, state.stamina + 1);
          log(`🎯 Du weichst ${c.name} perfekt aus! (+1 Ausdauer zurück)`, "log-success");
        } else {
          log(`Du weichst dem Angriff von ${c.name} elegant aus!`, "log-success");
        }
      } else {
        const partial = Math.max(1, Math.floor(incoming * 0.5));
        state.hp -= partial;
        log(`Du weichst halb aus, wirst aber noch gestreift (-${partial} HP).`, "log-warn");
      }
    } else {
      const defCut =
        state.companionId && state.companionStance === "defensive"
          ? Math.min(4, Math.max(1, Math.floor(incoming * 0.2)))
          : 0;
      const reduced = Math.max(1, incoming - defCut);
      state.hp -= reduced;
      log(`${c.telegraph ? c.telegraph.hitText : `${c.name} greift dich an!`} (-${reduced} HP)`, "log-danger");
      if (c.telegraph?.appliesPoison && !c.poisonImmuneThisTurn) {
        state.playerPoisonTurns = 3;
        log("☠️ Du wurdest vergiftet (3 Runden)! Nutze `gegengift`, um das Gift zu heilen.", "log-danger");
      } else if (c.telegraph?.appliesPoison && c.poisonImmuneThisTurn) {
        log("🛡️ Dein Gegengift schützt dich in dieser Runde vor neuem Gift!", "log-success");
      }
    }
    if (c.ccImmune > 0) c.ccImmune -= 1;
  }

  if (state.playerPoisonTurns > 0 && state.hp > 0) {
    state.hp -= 4;
    state.playerPoisonTurns -= 1;
    const suffix = state.playerPoisonTurns > 0 ? `noch ${state.playerPoisonTurns} Runde(n)` : "abgeklungen";
    log(`☠️ Das Gift schwächt dich (-4 HP, ${suffix}).`, "log-danger");
  }

  c.playerBlocking = false;
  c.wasConsecutiveBlock = false;
  c.playerDodging = false;
  c.poisonImmuneThisTurn = false;
  c.turn1Grace = false;
  if (c.shieldTurns > 0) {
    c.shieldTurns -= 1;
    if (c.shieldTurns === 0 && c.shielded) {
      c.shielded = false;
      log(`Der Schutz von ${c.name} lässt wieder nach.`, "log-system");
    }
  }
  if (state.companionCooldown > 0) state.companionCooldown -= 1;

  if (state.hp <= 0) {
    stopCombatTimer();
    trackCombatEnd(c, "defeat");
    state.hp = Math.ceil(state.maxHp * 0.5);
    state.playerPoisonTurns = 0;
    state.roomId = "taverne";
    state.combat = null;
    log("Du wurdest besiegt und wachst sicher in der Taverne wieder auf.", "log-danger");
    saveState();
    renderHud();
    return;
  }

  log(`[Status] ${c.name}: ${c.hp}/${c.maxHp} HP${c.shielded ? " (Geschützt)" : ""}`, "log-system");
  advanceTelegraph();
  startTurnTimer();
  saveState();
  renderHud();
}

function winCombat() {
  stopCombatTimer();
  const c = state.combat;
  const room = data.rooms[state.roomId];
  trackCombatEnd(c, "win");

  const soloMult = !state.companionId ? 1.2 : 1.0;
  const goldGain = Math.round(c.gold * soloMult);
  const xpGain = Math.round(c.xp * soloMult);
  const soloTag = !state.companionId ? " (inkl. +20% Solo-Mut-Bonus!)" : "";

  if (c.repeatable) {
    if (!state.world.roomFlags.sparringCleared) {
      state.world.roomFlags.sparringCleared = true;
      state.gold += goldGain;
      log(`🏆 Erste Übung geschafft! Du erhältst ${goldGain} Gold und ${xpGain} XP${soloTag}.`, "log-success");
      const gained = addXp(xpGain);
      if (gained > 0) {
        log(`✨ LEVEL UP! Du bist jetzt Level ${state.level} (Max HP: ${state.maxHp}, Ausdauer: ${state.maxStamina}).`, "log-success");
      }
    } else {
      log(`🏆 Gute Trainingsrunde gegen ${c.name}!`, "log-success");
    }
    state.combat = null;
    saveState();
    renderHud();
    return;
  }

  state.gold += goldGain;
  if (c.enemyId === "wildschwein") state.world.roomFlags.wildschweinCleared = true;
  if (c.enemyId === "nebelwolf") state.world.roomFlags.nebelwolfCleared = true;
  if (room?.respawn) {
    state.world.defeatedRespawns[state.roomId] = {
      atMove: state.world.totalMoves,
      phase: currentPhaseKey()
    };
  } else if (!state.defeatedEnemies.includes(state.roomId)) {
    state.defeatedEnemies.push(state.roomId);
  }

  log(`🏆 Sieg! Du besiegst ${c.name} und erhältst ${goldGain} Gold und ${xpGain} XP${soloTag}.`, "log-success");
  if (c.isBoss) {
    log("🎉 GLÜCKWUNSCH! Du hast den Steingolem besiegt und die aktuelle Welt von Wortwelt MUD gemeistert!", "log-success");
  }
  const gained = addXp(xpGain);
  if (gained > 0) {
    log(`✨ LEVEL UP! Du bist jetzt Level ${state.level} (Max HP: ${state.maxHp}, Ausdauer: ${state.maxStamina}).`, "log-success");
  }
  state.combat = null;

  onBountyKill(state.roomId, c.enemyId);

  if (state.companionId && state.hp <= state.maxHp * 0.5) {
    const comp = data.companions[state.companionId];
    state.pendingPrompt = { type: "companion_heal", amount: comp.lowHpHeal, name: comp.name };
    log(comp.lowHpPrompt, "log-companion");
  }

  saveState();
  renderHud();
}
