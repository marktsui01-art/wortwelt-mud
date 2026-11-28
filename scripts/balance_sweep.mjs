import { initGame } from "./headless_loader.mjs";

const TRIALS = 100;
const game = initGame({ reset: true });

const MATCHUPS = [
  { enemyId: "strohpuppe", level: 1, maxHpBonus: 0, bonusAtk: 0, roomId: "trainingsplatz", band: "tutorial", tacticalWeapons: ["schwert_schild"], tacticalComps: [null] },
  { enemyId: "waldratte", level: 1, maxHpBonus: 0, bonusAtk: 0, roomId: "dorfausgang", band: "tutorial", tacticalWeapons: ["schwert_schild"], tacticalComps: [null] },
  { enemyId: "steinmarder", level: 1, maxHpBonus: 0, bonusAtk: 0, roomId: "alte_scheune", band: "zone1_std", tacticalWeapons: ["schwert_schild", "zwillingsdolche"], tacticalComps: [null, "lukas"] },
  { enemyId: "alter_dachs", level: 1, maxHpBonus: 0, bonusAtk: 0, roomId: "obstgarten", band: "zone1_std", tacticalWeapons: ["schwert_schild", "zwillingsdolche", "streithammer"], tacticalComps: [null, "lukas"] },
  { enemyId: "rotfuchs", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "fuchsbaue", band: "zone1_std", tacticalWeapons: ["schwert_schild", "zwillingsdolche"], tacticalComps: [null, "lukas"] },
  { enemyId: "wildschwein", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "waldlichtung", band: "zone1_threat", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas"] },
  { enemyId: "nebelwolf", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "eichenring", timeOfDay: "nacht", band: "zone1_threat", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas"] },
  { enemyId: "irrlicht", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "alter_friedhof", timeOfDay: "nacht", band: "zone1_threat", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas"] },
  { enemyId: "kellerkaefer", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "schmugglerkammer", band: "gewoelbe_mine", tacticalWeapons: ["schwert_schild", "zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas"] },
  { enemyId: "kellerwaechter", level: 3, maxHpBonus: 0, bonusAtk: 0, roomId: "glockenkrypta", band: "gewoelbe_mine", tacticalWeapons: ["schwert_schild", "zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas"] },
  { enemyId: "hoehlenspinne", level: 3, maxHpBonus: 12, bonusAtk: 2, roomId: "dunkler_stollen", band: "gewoelbe_mine", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] },
  { enemyId: "minen_kobold", level: 3, maxHpBonus: 12, bonusAtk: 2, roomId: "verlassene_kammer", band: "gewoelbe_mine", tacticalWeapons: ["schwert_schild", "zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] },
  { enemyId: "grubenfledermaus", level: 3, maxHpBonus: 12, bonusAtk: 2, roomId: "lorenkreuzung", band: "gewoelbe_mine", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] },
  { enemyId: "minentroll", level: 4, maxHpBonus: 12, bonusAtk: 5, roomId: "tiefschacht", band: "gewoelbe_mine", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] },
  { enemyId: "kristallgeist", level: 4, maxHpBonus: 24, bonusAtk: 5, roomId: "kristallhoehle", band: "gewoelbe_mine", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] },
  { enemyId: "runenwaechter", level: 5, maxHpBonus: 24, bonusAtk: 8, roomId: "bibliothek", band: "turm_boss", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] },
  { enemyId: "steingolem", level: 6, maxHpBonus: 24, bonusAtk: 8, roomId: "turmspitze", band: "turm_boss", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] },
  { enemyId: "alter_keiler", level: 3, maxHpBonus: 12, bonusAtk: 2, roomId: "waldlichtung", band: "turm_boss", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] },
  { enemyId: "alpha_nebelwolf", level: 4, maxHpBonus: 24, bonusAtk: 5, roomId: "eichenring", timeOfDay: "nacht", band: "turm_boss", tacticalWeapons: ["zwillingsdolche", "streithammer", "runenstab"], tacticalComps: [null, "lukas", "mira"] }
];

const BANDS = {
  tutorial:      { winMin: 95, winMax: 100, turnMin: 2.0, turnMax: 5.5, lossMin: 5,  lossMax: 25 },
  zone1_std:     { winMin: 85, winMax: 100, turnMin: 3.5, turnMax: 6.5, lossMin: 18, lossMax: 40 },
  zone1_threat:  { winMin: 75, winMax: 90,  turnMin: 4.5, turnMax: 7.5, lossMin: 30, lossMax: 55 },
  gewoelbe_mine: { winMin: 65, winMax: 90,  turnMin: 4.5, turnMax: 9.5, lossMin: 30, lossMax: 62 },
  turm_boss:     { winMin: 60, winMax: 85,  turnMin: 6.0, turnMax: 11.5, lossMin: 40, lossMax: 75 }
};

const TACTICAL_PUNISH_MOBS = new Set([
  "wildschwein", "nebelwolf", "irrlicht", "alter_keiler", "alpha_nebelwolf",
  "kellerwaechter", "hoehlenspinne", "minentroll", "kristallgeist", "runenwaechter", "steingolem"
]);

function pickNaiveMasher(state) {
  if (state.hp < state.maxHp * 0.25 && state.inventory.includes("heiltrank")) return "trinken";
  return "angreifen";
}

function pickCheeseAction(mode) {
  return (state) => {
    const c = state.combat;
    if (state.hp < state.maxHp * 0.3 && state.inventory.includes("heiltrank")) return "trinken";
    if (mode === "block_spam") {
      if (c.counterReady && state.stamina >= 2) return "kontern";
      if (state.stamina >= 1) return "blocken";
      return "angreifen";
    }
    if (mode === "lukas_turtle") {
      if (state.companionId === "lukas" && state.companionCooldown === 0 && (c.tauntsUsed || 0) < 2) return "lenk ihn ab";
      if (c.counterReady && state.stamina >= 2) return "kontern";
      if (state.stamina >= 1) return "blocken";
      return "angreifen";
    }
    if (mode === "stun_spam") {
      if (state.stamina >= 2) return "betäuben";
      return "angreifen";
    }
    return "angreifen";
  };
}

function pickTacticalPlayer(state, data) {
  const c = state.combat;
  const weapon = data.items[state.weaponId];
  const cmds = new Set(weapon.abilities.map((a) => a.cmd));

  if (state.playerPoisonTurns > 0 && state.inventory.includes("gegengift")) return "gegengift";
  if (state.hp <= state.maxHp * 0.45 && state.companionId === "mira" && state.companionCooldown === 0 && (c.miraHealsUsed || 0) < 3) {
    return "heil mich";
  }
  if (state.hp <= state.maxHp * 0.35 && state.inventory.includes("heiltrank")) return "trinken";
  if (c.counterReady && cmds.has("kontern") && state.stamina >= 2) return "kontern";

  if (c.shielded) {
    if (cmds.has("zerschmettern") && state.stamina >= 2) return "zerschmettern";
    if (cmds.has("entzünden") && state.stamina >= 2) return "entzünden";
  }

  if (c.telegraph) {
    const counters = c.telegraph.counters || [];
    if (counters.includes("betäuben") && cmds.has("betäuben") && !c.ccImmune && state.stamina >= 2) return "betäuben";
    if (counters.includes("einfrieren") && cmds.has("einfrieren") && !c.ccImmune && state.stamina >= 2) return "einfrieren";
    if (counters.includes("ausweichen") && cmds.has("ausweichen") && state.stamina >= 1 && !c.lastDodged) return "ausweichen";
    if (counters.includes("blocken") && cmds.has("blocken") && state.stamina >= 1 && !c.lastBlocked) return "blocken";
    if (c.telegraph.damage >= 16 && state.companionId === "lukas" && state.companionCooldown === 0 && (c.tauntsUsed || 0) < 2) {
      return "lenk ihn ab";
    }
  }

  if (cmds.has("vergiften") && state.stamina >= 2 && c.poisonTurns === 0 && c.hp > 18) return "vergiften";
  if (cmds.has("entzünden") && state.stamina >= 2 && c.burnTurns === 0 && c.hp > 18) return "entzünden";
  if (cmds.has("zerschmettern") && state.stamina >= 3 && state.weaponId === "streithammer") return "zerschmettern";
  return "angreifen";
}

function runTrial({ enemyId, level, maxHpBonus = 0, bonusAtk = 0, roomId, timeOfDay = "tag" }, weaponId, companionId, picker, opts = {}) {
  const s = game.state;
  s.roomId = roomId;
  s.lastRoomId = roomId;
  s.level = level;
  s.xp = 0;
  s.maxHp = 60 + (level - 1) * 12 + maxHpBonus;
  s.hp = s.maxHp;
  s.maxStamina = Math.min(6, 4 + (level - 1));
  s.stamina = s.maxStamina;
  s.bonusAtk = bonusAtk;
  s.nextCombatAtkBonus = 0;
  s.playerPoisonTurns = 0;
  s.weaponId = weaponId;
  s.ownedWeapons = [weaponId];
  const pots = opts.potions ?? 1;
  s.inventory = opts.inventory ? [...opts.inventory] : ["fackel", ...Array(pots).fill("heiltrank"), "gegengift"];
  s.companionId = companionId;
  s.companionStance = companionId === "lukas" ? "aggressive" : "defensive";
  s.companionCooldown = 0;
  s.pendingPrompt = null;
  s.world.timeOfDay = timeOfDay;
  s.combat = null;

  const startHp = s.hp;
  let totalHealed = 0;
  game.combatMod.startCombat(enemyId);

  let turns = 0;
  while (s.combat && turns < 60) {
    turns++;
    const cmd = picker(s, game.data);
    const hpBefore = s.hp;
    const isHealCmd = ["trinken", "gegengift", "heil mich", "apfelkuchen", "brezel", "kraeutertee"].includes(cmd);
    if (isHealCmd) {
      if (cmd === "trinken") totalHealed += Math.min(s.maxHp - hpBefore, 30);
      else if (cmd === "gegengift") totalHealed += Math.min(s.maxHp - hpBefore, 10);
      else if (cmd === "heil mich") totalHealed += Math.min(s.maxHp - hpBefore, 24);
    }
    game.combatMod.applyPlayerCommand(cmd);
  }

  const won = s.combat === null && s.roomId === roomId;
  const hpLeft = won ? Math.max(0, s.hp) : 0;
  const effectivePool = startHp + totalHealed;
  const hpLostPct = effectivePool > 0 ? Math.max(0, ((effectivePool - hpLeft) / effectivePool) * 100) : 0;
  const potionsUsed = pots - s.inventory.filter((x) => x === "heiltrank").length;
  return { won, turns, hpLeft, hpLostPct, potionsUsed };
}

function runBatch(setup, weaponId, companionId, picker, trials = TRIALS, opts = {}) {
  let wins = 0;
  let sumTurns = 0;
  let sumHpLostPct = 0;
  let sumPot = 0;
  for (let i = 0; i < trials; i++) {
    const res = runTrial(setup, weaponId, companionId, picker, opts);
    if (res.won) wins++;
    sumTurns += res.turns;
    sumHpLostPct += res.hpLostPct;
    sumPot += res.potionsUsed;
  }
  return {
    winPct: Math.round((wins / trials) * 100),
    avgTurns: Number((sumTurns / trials).toFixed(1)),
    avgHpLostPct: Number((sumHpLostPct / trials).toFixed(1)),
    avgPotionsUsed: Number((sumPot / trials).toFixed(2))
  };
}

function avgStats(list) {
  const n = list.length || 1;
  return {
    winPct: Math.round(list.reduce((a, b) => a + b.winPct, 0) / n),
    avgTurns: Number((list.reduce((a, b) => a + b.avgTurns, 0) / n).toFixed(1)),
    avgHpLostPct: Number((list.reduce((a, b) => a + b.avgHpLostPct, 0) / n).toFixed(1)),
    avgPotionsUsed: Number((list.reduce((a, b) => a + b.avgPotionsUsed, 0) / n).toFixed(2))
  };
}

const failures = [];
const warnings = [];

console.log(`=== 4-Persona Monte Carlo Combat Balance Sweep (${TRIALS} trials/cell, 19 enemies) ===`);

// 1. NAIVE MASHER
console.log("\n[Persona 1: naive_masher] (schwert_schild, solo)");
const naiveResults = {};
let punishCount = 0;
const nonTutorial = MATCHUPS.filter((m) => m.band !== "tutorial");

for (const m of MATCHUPS) {
  const r = runBatch(m, "schwert_schild", null, pickNaiveMasher);
  naiveResults[m.enemyId] = r;
  const punished = r.winPct <= 65 || r.avgHpLostPct >= 65 || r.avgPotionsUsed >= 1.0;
  if (m.band !== "tutorial" && punished) punishCount++;
  const star = TACTICAL_PUNISH_MOBS.has(m.enemyId) ? "★" : " ";
  console.log(`  ${star} ${m.enemyId.padEnd(17)} (L${m.level} +${m.bonusAtk}atk +${m.maxHpBonus}hp): win=${String(r.winPct).padStart(3)}% | turns=${String(r.avgTurns).padStart(4)} | hpLost=${String(r.avgHpLostPct).padStart(5)}% | pots=${r.avgPotionsUsed.toFixed(2)}${punished ? " [PUNISH]" : ""}`);
}

for (const id of ["steinmarder", "alter_dachs"]) {
  const r = naiveResults[id];
  if (r.avgHpLostPct < 45 || r.avgHpLostPct > 75) {
    failures.push(`naive_masher Zone-1 Standard ${id}: avgHpLostPct=${r.avgHpLostPct}% outside 45-75%`);
  }
}
const punishRate = Math.round((punishCount / nonTutorial.length) * 100);
console.log(`  -> Tactical-Punish coverage: ${punishCount}/${nonTutorial.length} (${punishRate}%) non-tutorial mobs`);
if (punishRate < 20) {
  failures.push(`naive_masher punish rate ${punishRate}% < 20% floor`);
} else if (punishRate < 35) {
  warnings.push(`naive_masher punish rate ${punishRate}% below 35% aim`);
}

console.log("  -> Overleveled sanity (+3 lvl, schwert_schild, bonusAtk=2, solo):");
for (const id of ["waldratte", "steinmarder", "alter_dachs"]) {
  const m = MATCHUPS.find((x) => x.enemyId === id);
  const tpl = game.data.enemies[id];
  const over = { ...m, level: tpl.targetLevel + 3, bonusAtk: 2, maxHpBonus: 0 };
  const r = runBatch(over, "schwert_schild", null, pickNaiveMasher);
  console.log(`     ${id.padEnd(14)} (L${over.level}): win=${r.winPct}% | turns=${r.avgTurns} | hpLost=${r.avgHpLostPct}%`);
  if (r.winPct < 95) {
    failures.push(`Overleveled sanity ${id} (L${over.level}): win=${r.winPct}% < 95%`);
  }
}

// 2. TACTICAL PLAYER
console.log("\n[Persona 3: tactical_player] (zone-appropriate weapon + companion averaged)");
const tacticalResults = {};
for (const m of MATCHUPS) {
  const cells = [];
  for (const w of m.tacticalWeapons) {
    for (const c of m.tacticalComps) {
      cells.push(runBatch(m, w, c, pickTacticalPlayer));
    }
  }
  const agg = avgStats(cells);
  tacticalResults[m.enemyId] = agg;
  const band = BANDS[m.band];
  const okWin = agg.winPct >= band.winMin && agg.winPct <= band.winMax;
  const okTurn = agg.avgTurns >= band.turnMin && agg.avgTurns <= band.turnMax;
  const okLoss = agg.avgHpLostPct >= band.lossMin && agg.avgHpLostPct <= band.lossMax;
  const tag = agg.winPct < band.winMin ? "FAIL" : okWin && okTurn && okLoss ? "PASS" : "WARN";
  const star = TACTICAL_PUNISH_MOBS.has(m.enemyId) ? "★" : " ";
  console.log(`  ${star} ${m.enemyId.padEnd(17)} [${m.band.padEnd(13)}]: win=${String(agg.winPct).padStart(3)}% (${band.winMin}-${band.winMax}) | turns=${String(agg.avgTurns).padStart(4)} (${band.turnMin}-${band.turnMax}) | hpLost=${String(agg.avgHpLostPct).padStart(5)}% (${band.lossMin}-${band.lossMax}) [${tag}]`);
  if (agg.winPct < band.winMin) failures.push(`tactical_player ${m.enemyId}: win=${agg.winPct}% < ${band.winMin}% floor`);
  else if (agg.winPct > band.winMax) warnings.push(`tactical_player ${m.enemyId}: win=${agg.winPct}% > ${band.winMax}% spec band`);
  if (agg.avgTurns > band.turnMax + 2.0) failures.push(`tactical_player ${m.enemyId}: avgTurns=${agg.avgTurns} > ${band.turnMax + 2.0}`);
  else if (!okTurn) warnings.push(`tactical_player ${m.enemyId}: avgTurns=${agg.avgTurns} outside [${band.turnMin}, ${band.turnMax}]`);
  if (!okLoss) warnings.push(`tactical_player ${m.enemyId}: avgHpLostPct=${agg.avgHpLostPct}% outside [${band.lossMin}, ${band.lossMax}]`);
}

// 3. CHEESE BOT
console.log("\n[Persona 2: cheese_bot] (block_spam | lukas_turtle | stun_spam)");
const cheeseModes = [
  { key: "block_spam", weapon: "schwert_schild", comp: null },
  { key: "lukas_turtle", weapon: "schwert_schild", comp: "lukas" },
  { key: "stun_spam", weapon: "streithammer", comp: null }
];
const cheeseRoster = { block_spam: [], lukas_turtle: [], stun_spam: [] };
for (const m of MATCHUPS) {
  const row = {};
  for (const cm of cheeseModes) {
    const r = runBatch(m, cm.weapon, cm.comp, pickCheeseAction(cm.key));
    row[cm.key] = r;
    cheeseRoster[cm.key].push(r);
  }
  const tac = tacticalResults[m.enemyId];
  const star = TACTICAL_PUNISH_MOBS.has(m.enemyId) ? "★" : " ";
  console.log(
    `  ${star} ${m.enemyId.padEnd(17)} | blk:${String(row.block_spam.winPct).padStart(3)}%/${row.block_spam.avgHpLostPct}% | luk:${String(row.lukas_turtle.winPct).padStart(3)}%/${row.lukas_turtle.avgHpLostPct}% | stun:${String(row.stun_spam.winPct).padStart(3)}%/${row.stun_spam.avgHpLostPct}% | tac:${tac.winPct}%/${tac.avgHpLostPct}%`
  );
  if (TACTICAL_PUNISH_MOBS.has(m.enemyId)) {
    for (const cm of cheeseModes) {
      const cr = row[cm.key];
      const underperforms =
        cr.winPct < tac.winPct ||
        cr.avgHpLostPct > tac.avgHpLostPct + 3 ||
        cr.avgTurns > tac.avgTurns + 1.0;
      if (!underperforms) {
        failures.push(`cheese_bot (${cm.key}) matches/beats tactical_player on ★ mob ${m.enemyId} (cheese=${cr.winPct}%/${cr.avgHpLostPct}%/${cr.avgTurns}t vs tac=${tac.winPct}%/${tac.avgHpLostPct}%/${tac.avgTurns}t)`);
      }
    }
  }
}

for (const cm of cheeseModes) {
  const avg = avgStats(cheeseRoster[cm.key]);
  console.log(`  -> Roster avg ${cm.key.padEnd(13)}: win=${avg.winPct}% | turns=${avg.avgTurns} | hpLost=${avg.avgHpLostPct}%`);
  if (avg.winPct > 85) {
    failures.push(`cheese_bot (${cm.key}) roster average win=${avg.winPct}% > 85% ceiling`);
  }
}

// 4. PROGRESSION AUDIT (Zone-1 worst-case legal gear via uncapped ueben: streithammer/runenstab atk 10, L2, bonusAtk 0)
console.log("\n[Persona 4: progression_audit] (L2, bonusAtk=0, solo, streithammer & runenstab vs Zone-1 ★)");
for (const id of ["wildschwein", "nebelwolf", "irrlicht"]) {
  const m = MATCHUPS.find((x) => x.enemyId === id);
  const naiveCells = [];
  const tacCells = [];
  for (const w of ["streithammer", "runenstab"]) {
    naiveCells.push(runBatch(m, w, null, pickNaiveMasher, TRIALS, { potions: 1 }));
    tacCells.push(runBatch(m, w, null, pickTacticalPlayer, TRIALS, { potions: 0 }));
  }
  const nAgg = avgStats(naiveCells);
  const tAgg = avgStats(tacCells);
  console.log(`  ★ ${id.padEnd(14)} | naive(1pot): win=${nAgg.winPct}%, hpLost=${nAgg.avgHpLostPct}% | tactical(0pot): win=${tAgg.winPct}%, hpLost=${tAgg.avgHpLostPct}%`);
  if (nAgg.winPct > 75 && nAgg.avgHpLostPct < 55) {
    failures.push(`progression_audit naive_masher trivializes ${id} with ueben gear (win=${nAgg.winPct}%, hpLost=${nAgg.avgHpLostPct}%)`);
  }
  if (tAgg.winPct < 70 || tAgg.winPct > 95) {
    failures.push(`progression_audit tactical_player on ${id} win=${tAgg.winPct}% outside [70, 95]`);
  }
}

console.log("\n=== Gate Summary ===");
console.log(`Hard failures: ${failures.length}`);
for (const f of failures) console.log(`  FAIL: ${f}`);
console.log(`Band warnings: ${warnings.length}`);
for (const w of warnings) console.log(`  WARN: ${w}`);

if (failures.length > 0) {
  process.exit(1);
}
console.log("ALL 4 PERSONA GATES: PASS");
