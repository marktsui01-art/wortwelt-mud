import { initGame } from "./headless_loader.mjs";

const TRIALS = 60;
const game = initGame({ reset: true });

const MATCHUPS = [
  { enemyId: "waldratte", level: 1, maxHpBonus: 0, bonusAtk: 0, roomId: "dorfausgang" },
  { enemyId: "alter_dachs", level: 1, maxHpBonus: 0, bonusAtk: 0, roomId: "obstgarten" },
  { enemyId: "wildschwein", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "waldlichtung" },
  { enemyId: "nebelwolf", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "eichenring" },
  { enemyId: "irrlicht", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "alter_friedhof" },
  { enemyId: "kellerkaefer", level: 2, maxHpBonus: 0, bonusAtk: 0, roomId: "schmugglerkammer" },
  { enemyId: "kellerwaechter", level: 3, maxHpBonus: 0, bonusAtk: 0, roomId: "glockenkrypta" },
  { enemyId: "hoehlenspinne", level: 3, maxHpBonus: 12, bonusAtk: 0, roomId: "dunkler_stollen" },
  { enemyId: "minentroll", level: 4, maxHpBonus: 12, bonusAtk: 0, roomId: "tiefschacht" },
  { enemyId: "kristallgeist", level: 4, maxHpBonus: 12, bonusAtk: 0, roomId: "kristallhoehle" },
  { enemyId: "runenwaechter", level: 5, maxHpBonus: 24, bonusAtk: 3, roomId: "halle_der_runen" },
  { enemyId: "steingolem", level: 6, maxHpBonus: 24, bonusAtk: 3, roomId: "turmspitze" }
];

const WEAPONS = ["schwert_schild", "zwillingsdolche", "streithammer", "runenstab"];
const COMPANIONS = [null, "lukas", "mira"];

function pickAction(state, data) {
  const c = state.combat;
  const weapon = data.items[state.weaponId];
  const cmds = new Set(weapon.abilities.map((a) => a.cmd));

  if (state.playerPoisonTurns > 0 && state.inventory.includes("gegengift")) return "gegengift";
  if (state.hp <= state.maxHp * 0.42 && state.companionId === "mira" && state.companionCooldown === 0) return "heil mich";
  if (state.hp <= state.maxHp * 0.35 && state.inventory.includes("heiltrank")) return "trinken";
  if (c.counterReady && cmds.has("kontern") && state.stamina >= 2) return "kontern";

  if (c.telegraph) {
    const counters = c.telegraph.counters || [];
    if (c.shielded) {
      if (counters.includes("zerschmettern") && cmds.has("zerschmettern") && state.stamina >= 2) return "zerschmettern";
      if (counters.includes("entzünden") && cmds.has("entzünden") && state.stamina >= 2) return "entzünden";
    }
    if (counters.includes("betäuben") && cmds.has("betäuben") && state.stamina >= 2) return "betäuben";
    if (counters.includes("einfrieren") && cmds.has("einfrieren") && state.stamina >= 2) return "einfrieren";
    if (counters.includes("blocken") && cmds.has("blocken") && state.stamina >= 1) return "blocken";
    if (counters.includes("ausweichen") && cmds.has("ausweichen") && state.stamina >= 1 && !c.lastDodged) return "ausweichen";
    if (c.telegraph.damage >= 18 && state.companionId === "lukas" && state.companionCooldown === 0) return "lenk ihn ab";
  }

  if (c.shielded) {
    if (cmds.has("zerschmettern") && state.stamina >= 2) return "zerschmettern";
    if (cmds.has("entzünden") && state.stamina >= 2) return "entzünden";
  }
  if (cmds.has("vergiften") && state.stamina >= 2 && c.poisonTurns === 0 && c.hp > 20) return "vergiften";
  if (cmds.has("entzünden") && state.stamina >= 2 && c.burnTurns === 0 && c.hp > 20) return "entzünden";
  if (cmds.has("zerschmettern") && state.stamina >= 2 && state.weaponId === "streithammer") return "zerschmettern";
  return "angreifen";
}

function runTrial(matchup, weaponId, companionId) {
  const s = game.state;
  s.roomId = matchup.roomId;
  s.level = matchup.level;
  s.maxHp = 60 + (matchup.level - 1) * 12 + matchup.maxHpBonus;
  s.hp = s.maxHp;
  s.maxStamina = Math.min(6, 4 + (matchup.level - 1));
  s.stamina = s.maxStamina;
  s.bonusAtk = matchup.bonusAtk;
  s.playerPoisonTurns = 0;
  s.weaponId = weaponId;
  s.ownedWeapons = [weaponId];
  s.inventory = ["fackel", "heiltrank", "heiltrank", "gegengift"];
  s.companionId = companionId;
  s.companionStance = companionId === "lukas" ? "aggressive" : "defensive";
  s.companionCooldown = 0;
  s.world.timeOfDay = "tag";
  s.combat = null;

  game.combatMod.startCombat(matchup.enemyId);
  let turns = 0;
  while (s.combat && turns < 60) {
    turns++;
    const cmd = pickAction(s, game.data);
    game.combatMod.applyPlayerCommand(cmd);
  }
  const won = s.combat === null && s.roomId === matchup.roomId;
  const potionsUsed = 2 - s.inventory.filter((x) => x === "heiltrank").length;
  return { won, turns, hpLeft: won ? s.hp : 0, potionsUsed };
}

console.log(`=== Monte Carlo Combat Balance Sweep (${TRIALS} trials/cell) ===`);
const outliers = [];

for (const m of MATCHUPS) {
  console.log(`\n-- ${m.enemyId} (L${m.level}, HP=${60 + (m.level - 1) * 12 + m.maxHpBonus}, +Atk=${m.bonusAtk}) --`);
  for (const w of WEAPONS) {
    const cells = [];
    for (const comp of COMPANIONS) {
      let wins = 0;
      let sumTurns = 0;
      let sumHp = 0;
      let sumPot = 0;
      for (let i = 0; i < TRIALS; i++) {
        const res = runTrial(m, w, comp);
        if (res.won) {
          wins++;
          sumHp += res.hpLeft;
        }
        sumTurns += res.turns;
        sumPot += res.potionsUsed;
      }
      const winPct = Math.round((wins / TRIALS) * 100);
      const avgT = (sumTurns / TRIALS).toFixed(1);
      const avgHp = wins ? Math.round(sumHp / wins) : 0;
      const compTag = comp || "solo";
      cells.push(`${compTag}:${winPct}%/${avgT}t/${avgHp}hp`);
      if (winPct < 75 || Number(avgT) > 20) {
        outliers.push({ enemy: m.enemyId, level: m.level, weapon: w, comp: compTag, winPct, avgT: Number(avgT), avgHp });
      }
    }
    console.log(`  ${w.padEnd(15)} | ${cells.join(" | ")}`);
  }
}

console.log(`\nOutliers (win% < 75 or avgTurns > 20): ${outliers.length}`);
for (const o of outliers) {
  console.log(`  WARN ${o.enemy} (L${o.level}) + ${o.weapon} + ${o.comp}: win=${o.winPct}%, avgTurns=${o.avgT}, avgHp=${o.avgHp}`);
}
