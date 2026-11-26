import { state, data, addXp, saveState } from "./state.js";
import { log, renderHud } from "./ui.js";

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
    poisonTurns: 0,
    burnTurns: 0,
    stunned: false,
    shielded: false,
    telegraph: null,
    playerBlocking: false,
    playerDodging: false,
    counterReady: false,
    taunted: false
  };
  log(`⚔️ Kampf begonnen gegen ${tpl.name} (${tpl.maxHp} HP)!`, "log-danger");
  rollTelegraph();
  renderHud();
}

function rollTelegraph() {
  const c = state.combat;
  if (!c) return;
  const tpl = data.enemies[c.enemyId];
  if (tpl.telegraphs?.length && Math.random() < 0.65) {
    c.telegraph = tpl.telegraphs[Math.floor(Math.random() * tpl.telegraphs.length)];
    log(`⚠️ WARNUNG: ${c.telegraph.warn}`, "log-warn");
  } else {
    c.telegraph = null;
  }
}

export function handleCombatAction(verb) {
  const c = state.combat;
  if (!c) return false;
  const weapon = data.items[state.weaponId];

  // Check companion order
  if (state.companionId) {
    const comp = data.companions[state.companionId];
    const order = comp.order;
    if (verb === order.cmd || order.aliases.includes(verb)) {
      if (state.companionCooldown > 0) {
        log(`${comp.name} braucht noch ${state.companionCooldown} Runde(n) zum Erholen.`, "log-system");
        return true;
      }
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
    renderHud();
    return true;
  }

  if (verb === "trinken" || verb === "heiltrank" || verb === "benutze heiltrank") {
    const idx = state.inventory.indexOf("heiltrank");
    if (idx === -1) {
      log("Du hast keinen Heiltrank in deiner Tasche.", "log-warn");
      return true;
    }
    state.inventory.splice(idx, 1);
    state.hp = Math.min(state.maxHp, state.hp + 30);
    log("Du trinkst einen Heiltrank und gewinnst +30 HP!", "log-success");
    endPlayerTurn();
    return true;
  }

  if (verb === "angreifen" || verb === "attack") {
    let dmg = weapon.atk + state.level;
    if (c.shielded) {
      dmg = Math.max(2, Math.floor(dmg * 0.35));
      log(`Dein Angriff trifft ${c.name}, aber die Rüstung dämpft den Schaden (${dmg} Schaden).`, "log-system");
    } else {
      log(`Du greifst ${c.name} mit ${weapon.name} an (${dmg} Schaden).`, "log-room");
    }
    c.hp -= dmg;
    state.stamina = Math.min(state.maxStamina, state.stamina + 1);
    endPlayerTurn();
    return true;
  }

  const ability = weapon.abilities.find(a => a.cmd === verb);
  if (ability) {
    if (state.stamina < ability.stamina) {
      log(`Nicht genug Ausdauer! Du brauchst ${ability.stamina} Ausdauer (nutze 'angreifen', um +1 Ausdauer zu sammeln).`, "log-warn");
      return true;
    }
    state.stamina -= ability.stamina;
    executePlayerAbility(ability, weapon);
    endPlayerTurn();
    return true;
  }

  return false;
}

function executePlayerAbility(ab, weapon) {
  const c = state.combat;
  switch (ab.effect) {
    case "block":
      c.playerBlocking = true;
      log("Du hebst deinen Schild und gehst in perfekte Abwehrstellung!", "log-success");
      break;
    case "counter": {
      const mult = c.counterReady ? 2.2 : 1.2;
      const dmg = Math.round((weapon.atk + state.level) * mult);
      c.counterReady = false;
      c.hp -= dmg;
      log(`Du konterst blitzschnell für ${dmg} Schaden!`, "log-success");
      break;
    }
    case "dodge":
      c.playerDodging = true;
      state.stamina = Math.min(state.maxStamina, state.stamina + 2);
      log("Du weichst geschmeidig aus und sammelst +2 Ausdauer!", "log-success");
      break;
    case "poison": {
      const dmg = Math.round(weapon.atk * 0.8);
      c.hp -= dmg;
      c.poisonTurns = 3;
      log(`Deine Dolche treffen für ${dmg} Schaden und vergiften ${c.name} (3 Runden)!`, "log-success");
      break;
    }
    case "stun": {
      const dmg = Math.round(weapon.atk * 0.9);
      c.hp -= dmg;
      c.stunned = true;
      c.telegraph = null;
      log(`Wuchtiger Treffer (${dmg} Schaden)! ${c.name} ist betäubt und verliert den nächsten Zug!`, "log-success");
      break;
    }
    case "shatter": {
      const hadShield = c.shielded;
      c.shielded = false;
      const dmg = Math.round((weapon.atk + state.level) * (hadShield ? 1.8 : 1.3));
      c.hp -= dmg;
      log(hadShield
        ? `Du zerschmetterst die Rüstung von ${c.name} und verursachst ${dmg} Schaden!`
        : `Du schlägst hart zu und verursachst ${dmg} Schaden!`, "log-success");
      break;
    }
    case "freeze": {
      const dmg = Math.round(weapon.atk * 0.7);
      c.hp -= dmg;
      c.stunned = true;
      c.telegraph = null;
      log(`Eisige Runen frieren ${c.name} ein (${dmg} Schaden, Zug unterbrochen)!`, "log-success");
      break;
    }
    case "burn": {
      const dmg = Math.round(weapon.atk * 0.9);
      c.hp -= dmg;
      c.burnTurns = 3;
      c.shielded = false;
      log(`Flammen erfassen ${c.name} (${dmg} Schaden, brennt 3 Runden, Schilde geschmolzen)!`, "log-success");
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

  // Status damage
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
    const incoming = c.telegraph ? c.telegraph.damage : c.atk;
    if (c.telegraph?.grantsShield) c.shielded = true;

    if (c.taunted) {
      log(`Lukas fängt den Angriff von ${c.name} mit seinem Schild ab! Du nimmst 0 Schaden.`, "log-companion");
      c.taunted = false;
    } else if (c.playerBlocking) {
      log(`Du blockst den Angriff von ${c.name} perfekt ab! Dein Konter ist bereit.`, "log-success");
      c.counterReady = true;
    } else if (c.playerDodging) {
      log(`Du weichst dem Angriff von ${c.name} elegant aus!`, "log-success");
    } else {
      const reduced = state.companionId && state.companionStance === "defensive" ? Math.max(1, incoming - 3) : incoming;
      state.hp -= reduced;
      log(`${c.telegraph ? c.telegraph.hitText : `${c.name} greift dich an!`} (-${reduced} HP)`, "log-danger");
    }
  }

  c.playerBlocking = false;
  c.playerDodging = false;
  if (state.companionCooldown > 0) state.companionCooldown -= 1;

  if (state.hp <= 0) {
    state.hp = Math.ceil(state.maxHp * 0.6);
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
  state.gold += c.gold;
  if (!state.defeatedEnemies.includes(state.roomId)) {
    state.defeatedEnemies.push(state.roomId);
  }
  log(`🏆 Sieg! Du besiegst ${c.name} und erhältst ${c.gold} Gold und ${c.xp} XP.`, "log-success");
  if (c.isBoss) {
    log("🎉 GLÜCKWUNSCH! Du hast den Steingolem besiegt und die aktuelle Welt von Wortwelt MUD gemeistert!", "log-success");
  }
  if (addXp(c.xp)) {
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
