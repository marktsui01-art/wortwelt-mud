import { state, data, addXp, saveState, foldUmlauts } from "./state.js";
import { log, renderHud } from "./ui.js";

function isDarkWithoutTorch() {
  const room = data.rooms[state.roomId];
  return !!(room?.dark && !state.inventory.includes("fackel"));
}

function isCounterVerb(telegraph, cmd) {
  if (!telegraph?.counters) return true;
  const target = foldUmlauts(cmd);
  return telegraph.counters.some((c) => foldUmlauts(c) === target);
}

export function startCombat(enemyId) {
  const tpl = data.enemies[enemyId];
  if (!tpl) return;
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
    poisonTurns: 0,
    burnTurns: 0,
    stunned: false,
    shielded: false,
    telegraph: null,
    playerBlocking: false,
    playerDodging: false,
    lastDodged: false,
    poisonImmuneThisTurn: false,
    counterReady: false,
    taunted: false
  };
  log(`⚔️ Kampf begonnen gegen ${tpl.name} (${tpl.maxHp} HP)!`, "log-danger");
  if (isDarkWithoutTorch()) {
    log("🌑 Es ist stockdunkel ohne Fackel! (-2 eigener Schaden, +3 gegnerischer Schaden)", "log-warn");
  }
  rollTelegraph();
  saveState();
  renderHud();
}

function rollTelegraph() {
  const c = state.combat;
  if (!c) return;
  const tpl = data.enemies[c.enemyId];
  if (tpl.telegraphs?.length && Math.random() < 0.65) {
    c.telegraph = tpl.telegraphs[Math.floor(Math.random() * tpl.telegraphs.length)];
    if (c.telegraph.grantsShield) {
      c.shielded = true;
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
  if (item.heal) {
    state.hp = Math.min(state.maxHp, state.hp + item.heal);
  }
  if (item.stamina) {
    state.stamina = Math.min(state.maxStamina, state.stamina + item.stamina);
  }
  const parts = [];
  if (item.heal) parts.push(`+${item.heal} HP`);
  if (item.stamina) parts.push(`+${item.stamina} Ausdauer`);
  log(`Du isst ${item.name} (${parts.join(", ")}).`, "log-success");
  return true;
}

export function handleCombatAction(rawVerb) {
  const c = state.combat;
  if (!c) return false;
  const verb = foldUmlauts(rawVerb);
  const weapon = data.items[state.weaponId];

  // Companion order
  if (state.companionId) {
    const comp = data.companions[state.companionId];
    const order = comp.order;
    if (verb === foldUmlauts(order.cmd) || order.aliases.some((a) => foldUmlauts(a) === verb)) {
      if (state.companionCooldown > 0) {
        log(`${comp.name} braucht noch ${state.companionCooldown} Runde(n) zum Erholen.`, "log-system");
        return true;
      }
      c.lastDodged = false;
      log(order.echo, "log-companion");
      log(order.result, "log-companion");
      if (order.effect === "taunt") c.taunted = true;
      if (order.effect === "heal") {
        state.hp = Math.min(state.maxHp, state.hp + order.healAmount);
      }
      state.companionCooldown = order.cooldown + 1;
      endPlayerTurn();
      return true;
    }
  }

  if (verb === "fliehen" || verb === "flee") {
    log("Du ziehst dich vorsichtig aus dem Kampf zurück.", "log-system");
    state.combat = null;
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
    c.lastDodged = false;
    state.inventory.splice(idx, 1);
    state.hp = Math.min(state.maxHp, state.hp + 30);
    log("Du trinkst einen Heiltrank und gewinnst +30 HP!", "log-success");
    endPlayerTurn();
    return true;
  }

  if (verb === "gegengift" || verb === "benutze gegengift" || verb === "trinke gegengift" || verb === "antidote") {
    const idx = state.inventory.findIndex((id) => id === "gegengift" || id === "gegenden_gift");
    if (idx === -1) {
      log("Du hast kein Gegengift in deiner Tasche.", "log-warn");
      return true;
    }
    c.lastDodged = false;
    c.poisonImmuneThisTurn = true;
    state.inventory.splice(idx, 1);
    state.playerPoisonTurns = 0;
    state.hp = Math.min(state.maxHp, state.hp + 10);
    log("Du trinkst Gegengift! Die Vergiftung ist geheilt (+10 HP, diese Runde immun gegen Gift).", "log-success");
    endPlayerTurn();
    return true;
  }

  if (verb === "apfelkuchen" || verb === "essen apfelkuchen" || verb === "iss apfelkuchen" || verb === "benutze apfelkuchen") {
    if (!consumeFoodInCombat("apfelkuchen")) {
      log("Du hast keinen Apfelkuchen dabei.", "log-warn");
      return true;
    }
    c.lastDodged = false;
    endPlayerTurn();
    return true;
  }

  if (verb === "brezel" || verb === "essen brezel" || verb === "iss brezel" || verb === "benutze brezel") {
    if (!consumeFoodInCombat("brezel")) {
      log("Du hast keine Brezel dabei.", "log-warn");
      return true;
    }
    c.lastDodged = false;
    endPlayerTurn();
    return true;
  }

  if (verb === "angreifen" || verb === "attack") {
    c.lastDodged = false;
    const darkPenalty = isDarkWithoutTorch() ? 2 : 0;
    let dmg = Math.max(1, weapon.atk + state.level + (state.bonusAtk || 0) - darkPenalty);
    if (c.shielded) {
      dmg = Math.max(2, Math.floor(dmg * 0.35));
      log(`Dein Angriff trifft ${c.name}, aber der Schild dämpft den Schaden (${dmg} Schaden).`, "log-system");
    } else {
      log(`Du greifst ${c.name} mit ${weapon.name} an (${dmg} Schaden).`, "log-room");
    }
    c.hp -= dmg;
    state.stamina = Math.min(state.maxStamina, state.stamina + 1);
    endPlayerTurn();
    return true;
  }

  const ability = weapon.abilities.find((a) => foldUmlauts(a.cmd) === verb);
  if (ability) {
    if (ability.effect === "dodge" && c.lastDodged) {
      log("Du brauchst erst wieder festen Stand, bevor du erneut ausweichen kannst!", "log-warn");
      return true;
    }
    if (state.stamina < ability.stamina) {
      log(`Nicht genug Ausdauer! Du brauchst ${ability.stamina} Ausdauer (nutze 'angreifen', um +1 Ausdauer zu sammeln).`, "log-warn");
      return true;
    }
    state.stamina -= ability.stamina;
    c.lastDodged = ability.effect === "dodge";
    executePlayerAbility(ability, weapon);
    endPlayerTurn();
    return true;
  }

  return false;
}

function executePlayerAbility(ab, weapon) {
  const c = state.combat;
  const darkPenalty = isDarkWithoutTorch() ? 2 : 0;
  const atkPower = weapon.atk + (state.bonusAtk || 0);
  const countered = isCounterVerb(c.telegraph, ab.cmd);

  switch (ab.effect) {
    case "block":
      c.playerBlocking = true;
      log("Du hebst deinen Schild und gehst in Abwehrstellung!", "log-success");
      break;
    case "counter": {
      const mult = c.counterReady ? 2.2 : 1.2;
      let dmg = Math.max(1, Math.round((atkPower + state.level) * mult) - darkPenalty);
      if (c.shielded) dmg = Math.max(2, Math.floor(dmg * 0.5));
      c.counterReady = false;
      c.hp -= dmg;
      log(`Du konterst blitzschnell für ${dmg} Schaden!`, "log-success");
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
      if (c.telegraph && !countered) {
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
      if (c.telegraph && !countered) {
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

function endPlayerTurn() {
  const c = state.combat;
  if (!c) return;

  // Companion passive assist
  if (state.companionId && c.hp > 0) {
    const comp = data.companions[state.companionId];
    if (state.companionStance === "aggressive") {
      const assist = 5 + state.level;
      c.hp -= assist;
      log(`${comp.name} greift mit an (${assist} Schaden).`, "log-companion");
    }
  }

  // Enemy status damage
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

  // Enemy turn
  if (c.stunned) {
    log(`${c.name} kann sich in dieser Runde nicht bewegen!`, "log-success");
    c.stunned = false;
  } else {
    const darkExtra = isDarkWithoutTorch() ? 3 : 0;
    const incoming = (c.telegraph ? c.telegraph.damage : c.atk) + darkExtra;

    if (c.taunted) {
      const compName = data.companions[state.companionId]?.name || "Dein Begleiter";
      log(`${compName} fängt den Angriff von ${c.name} ab! Du nimmst 0 Schaden.`, "log-companion");
      c.taunted = false;
    } else if (c.playerBlocking) {
      if (isCounterVerb(c.telegraph, "blocken")) {
        log(`🎯 Du blockst den Angriff von ${c.name} perfekt ab! Dein Konter ist bereit.`, "log-success");
        c.counterReady = true;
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
      const reduced = state.companionId && state.companionStance === "defensive" ? Math.max(1, incoming - 3) : incoming;
      state.hp -= reduced;
      log(`${c.telegraph ? c.telegraph.hitText : `${c.name} greift dich an!`} (-${reduced} HP)`, "log-danger");
      if (c.telegraph?.appliesPoison && !c.poisonImmuneThisTurn) {
        state.playerPoisonTurns = 3;
        log("☠️ Du wurdest vergiftet (3 Runden)! Nutze `gegengift`, um das Gift zu heilen.", "log-danger");
      } else if (c.telegraph?.appliesPoison && c.poisonImmuneThisTurn) {
        log("🛡️ Dein Gegengift schützt dich in dieser Runde vor neuem Gift!", "log-success");
      }
    }
  }

  // Player poison damage at end of round
  if (state.playerPoisonTurns > 0 && state.hp > 0) {
    state.hp -= 4;
    state.playerPoisonTurns -= 1;
    const suffix = state.playerPoisonTurns > 0 ? `noch ${state.playerPoisonTurns} Runde(n)` : "abgeklungen";
    log(`☠️ Das Gift schwächt dich (-4 HP, ${suffix}).`, "log-danger");
  }

  c.playerBlocking = false;
  c.playerDodging = false;
  c.poisonImmuneThisTurn = false;
  if (state.companionCooldown > 0) state.companionCooldown -= 1;

  if (state.hp <= 0) {
    state.hp = Math.ceil(state.maxHp * 0.6);
    state.playerPoisonTurns = 0;
    state.roomId = "taverne";
    state.combat = null;
    log("Du wurdest besiegt und wachst sicher in der Taverne wieder auf.", "log-danger");
    saveState();
    renderHud();
    return;
  }

  log(`[Status] ${c.name}: ${c.hp}/${c.maxHp} HP${c.shielded ? " (Geschützt)" : ""}`, "log-system");
  rollTelegraph();
  saveState();
  renderHud();
}

function winCombat() {
  const c = state.combat;
  if (c.repeatable) {
    if (!state.flags.sparringCleared) {
      state.flags.sparringCleared = true;
      state.gold += c.gold;
      log(`🏆 Erste Übung geschafft! Du erhältst ${c.gold} Gold und ${c.xp} XP.`, "log-success");
      const gained = addXp(c.xp);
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

  state.gold += c.gold;
  if (!state.defeatedEnemies.includes(state.roomId)) {
    state.defeatedEnemies.push(state.roomId);
  }
  log(`🏆 Sieg! Du besiegst ${c.name} und erhältst ${c.gold} Gold und ${c.xp} XP.`, "log-success");
  if (c.isBoss) {
    log("🎉 GLÜCKWUNSCH! Du hast den Steingolem besiegt und die aktuelle Welt von Wortwelt MUD gemeistert!", "log-success");
  }
  const gained = addXp(c.xp);
  if (gained > 0) {
    log(`✨ LEVEL UP! Du bist jetzt Level ${state.level} (Max HP: ${state.maxHp}, Ausdauer: ${state.maxStamina}).`, "log-success");
  }
  state.combat = null;

  // Companion reactive low-HP prompt
  if (state.companionId && state.hp <= state.maxHp * 0.5) {
    const comp = data.companions[state.companionId];
    state.pendingPrompt = { type: "companion_heal", amount: comp.lowHpHeal, name: comp.name };
    log(comp.lowHpPrompt, "log-companion");
  }

  saveState();
  renderHud();
}
