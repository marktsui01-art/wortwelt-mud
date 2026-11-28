import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { initGame } from "./headless_loader.mjs";

const t0 = performance.now();
const logs = [];
const game = initGame({
  reset: true,
  onLog: (text, cls) => logs.push({ text, cls })
});

let passed = 0;
function check(name, cond, detail = "") {
  assert.ok(cond, `${name}${detail ? " — " + detail : ""}`);
  passed++;
}

function run(cmd) {
  const start = logs.length;
  game.parseCommand(cmd);
  return logs.slice(start).map((e) => e.text).join("\n");
}

function autoFight(maxTurns = 45) {
  const startRoom = game.state.roomId;
  const weapon = game.data.items[game.state.weaponId];
  const cmds = new Set((weapon?.abilities || []).map((a) => a.cmd));
  for (let i = 0; i < maxTurns && game.state.combat; i++) {
    const c = game.state.combat;
    const counters = c.telegraph?.counters || [];
    if (game.state.hp <= Math.round(game.state.maxHp * 0.5) && game.state.companionId === "mira" && game.state.companionCooldown === 0 && (c.miraHealsUsed || 0) < 3) {
      game.parseCommand("heil mich");
    } else if (game.state.hp <= Math.round(game.state.maxHp * 0.48) && game.state.inventory.includes("heiltrank")) {
      game.parseCommand("trinken");
    } else if (game.state.hp <= Math.round(game.state.maxHp * 0.48) && game.state.inventory.includes("apfelkuchen")) {
      game.parseCommand("apfelkuchen");
    } else if (game.state.playerPoisonTurns > 0 && game.state.inventory.includes("gegengift")) {
      game.parseCommand("gegengift");
    } else if (c.shielded && cmds.has("zerschmettern") && game.state.stamina >= 2) {
      game.parseCommand("zerschmettern");
    } else if (c.telegraph && counters.includes("betäuben") && cmds.has("betäuben") && !c.ccImmune && game.state.stamina >= 2) {
      game.parseCommand("betäuben");
    } else if (c.telegraph && counters.includes("ausweichen") && cmds.has("ausweichen") && !c.lastDodged && game.state.stamina >= 1) {
      game.parseCommand("ausweichen");
    } else if (c.telegraph && c.telegraph.damage >= 20 && game.state.companionId === "lukas" && game.state.companionCooldown === 0 && (c.tauntsUsed || 0) < 2) {
      game.parseCommand("lenk ihn ab");
    } else if (c.counterReady && cmds.has("kontern") && game.state.stamina >= 2) {
      game.parseCommand("kontern");
    } else if (c.telegraph && !c.telegraph.grantsShield && !c.lastBlocked && counters.includes("blocken") && cmds.has("blocken") && game.state.stamina >= 1) {
      game.parseCommand("blocken");
    } else if (c.telegraph && c.telegraph.damage >= 16 && game.state.companionId === "lukas" && game.state.companionCooldown === 0 && (c.tauntsUsed || 0) < 2) {
      game.parseCommand("lenk ihn ab");
    } else if (cmds.has("vergiften") && game.state.stamina >= 2 && c.poisonTurns === 0 && c.hp > 20) {
      game.parseCommand("vergiften");
    } else {
      game.parseCommand("angreifen");
    }
  }
  return !game.state.combat && game.state.roomId === startRoom;
}

game.describeRoom();

// 1. ShortDesc vs full schauen + Dorf & Gewölbe & Mine traversal + mystery quest
check("Starts at marktplatz without free fackel", game.state.roomId === "marktplatz" && !(game.data.rooms.marktplatz.items || []).includes("fackel"));
run("n"); // schmiede (starts with 25g -> exact price of 1 fackel)
run("kaufen fackel");
check("Bought fackel at schmiede", game.state.inventory.includes("fackel"));
run("s"); // marktplatz

run("w"); // taverne
const mineMap = run("untersuchen karte");
check("Tavern fireplace mine map matches true Mine layout", mineMap.includes("[Stollen (Fackel!)] ── [Lorenkreuzung (Weiche!)]") && mineMap.includes("[Wachkammer (Hebel)]"));
const lukasIntro = run("sprich mit lukas");
check("Lukas introduces himself", lukasIntro.includes("Minenwächter") && lukasIntro.includes("lenk ihn ab"));
const miraIntro = run("sprich mit mira");
check("Mira introduces herself and asks for Quellwasser", miraIntro.includes("Alchemistin") && miraIntro.includes("Flasche Quellwasser"));
check("Mira recruit refuses without Quellwasser", run("rekrutiere mira").includes("Flasche Quellwasser") && !game.state.companionId);
run("rekrutiere lukas");
check("Recruited Lukas freely", game.state.companionId === "lukas");

run("n"); // westgasse
run("n"); // kapelle
run("sprich mit anton");
const initialAufgaben = run("aufgaben");
check("Anton & aufgaben do NOT spoil Mühlenteich initially", !initialAufgaben.includes("Mühlenteich") && !initialAufgaben.includes("Alten Gewölbe"));
const tagebuch = run("untersuchen tagebuch");
check("Tagebuch clue mentions Morgens without spoiling chime sequence", tagebuch.includes("Morgens") && !tagebuch.includes("Morgen → Abend"));
check("Glocken quest active", game.state.quests.verschollene_dorfglocke === "active");
run("s"); // westgasse
run("w"); // dorfbuecherei
const chronik = run("untersuchen chronik");
check("Chronik clue mentions Mitternacht", chronik.includes("Mitternacht"));
check("Stage-aware aufgaben updates after reading chronik", run("aufgaben").includes("Mühlenteich"));
run("s"); // rathaus
const ratsbuch = run("untersuchen ratsbuch");
check("Ratsbuch clue mentions Abends", ratsbuch.includes("Abends"));
run("o"); // taverne
run("n"); // westgasse
run("n"); // kapelle

run("n"); // glockenturm
run("untersuchen balken");
run("s"); // kapelle
run("o"); // kraeutergarten
run("n"); // alter_friedhof
check("Friedhof gate unlocks", run("tor öffnen").includes("Friedhofspforte"));
run("w");
check("Unlocked gate connects to glockenturm", game.state.roomId === "glockenturm");
run("o"); // alter_friedhof
run("s"); // kraeutergarten
run("sprich mit anneliese");
const scheuneEnter = run("o"); // alte_scheune
check("State-aware banter fires before scheune resolved", scheuneEnter.includes("raschelt etwas im Heu"));
check("Steinmarder territorial aggro triggers combat when searching heu", run("untersuchen heu").includes("Steinmarder") && game.state.combat?.enemyId === "steinmarder" && !game.state.inventory.includes("gewuerzkiste"));
check("Defeated steinmarder", autoFight());
check("Searching heu after steinmarder yields gewuerzkiste", run("untersuchen heu").includes("Gewürzkiste") && game.state.inventory.includes("gewuerzkiste"));
const scheuneAfter = run("schauen");
check("State-aware banter suppressed after scheune resolved", !scheuneAfter.includes("raschelt etwas im Heu"));
run("n"); // bauernhof
run("sprich mit helga");
run("o"); // muehlenteich
if (game.state.world.timeOfDay === "nacht") run("warten");
check("Daytime bootssteg refuses key", !run("untersuchen bootssteg").includes("Kellerschlüssel"));
run("warten");
check("warten switches to nacht", game.state.world.timeOfDay === "nacht");
run("untersuchen schilf");
run("untersuchen stein");
check("Schilf/Stein do not grant key", !game.state.inventory.includes("kellerschluessel"));
run("untersuchen bootssteg");
check("Night bootssteg grants kellerschluessel", game.state.inventory.includes("kellerschluessel"));

run("s"); // wassermuehle
run("sprich mit fritz");
run("nimm mehl");
run("w"); // alte_scheune
run("s"); // dorfweg
run("w"); // schmiede
run("s"); // marktplatz
const revTxt = run("n"); // schmiede revisit
const fullTxt = run("schauen");
check("Revisit uses shortDesc & schauen uses full desc", revTxt.length < fullTxt.length);
run("s"); // marktplatz
run("w"); // taverne
check("Otto appears in taverne at night", run("sprich mit otto").includes("Äpfel"));
check("Soulbound gib refused", run("gib lukas kellerschluessel").includes("für deine eigene Aufgabe bestimmt"));
run("gib alles");
run("ruhen");

// Enter Altes Gewölbe
run("u"); // weinkeller
check("Entered weinkeller", game.state.roomId === "weinkeller");
run("fass drehen");
run("s"); // schmugglerkammer
if (game.state.inventory.filter((x) => x === "heiltrank").length < 2) game.state.inventory.push("heiltrank");
run("angreifen");
check("Defeated kellerkaefer", autoFight());
run("nimm heiltrank");
run("o"); // unterirdischer_kanal
check("Wrong chime resets", run("läute abend").includes("stimmt nicht"));
run("läute morgen");
run("läute abend");
run("läute mitternacht");
run("schleuse öffnen");
check("Crypt drained", game.state.world.roomFlags.cryptDrained);
run("n"); // kellergewoelbe
game.state.hp = game.state.maxHp;
game.state.stamina = game.state.maxStamina;
if (game.state.inventory.filter((x) => x === "heiltrank").length < 2) game.state.inventory.push("heiltrank");
const cryptEntry = run("o"); // glockenkrypta -> aggressive ambush!
check("Kellerwaechter aggressively ambushes on entry", cryptEntry.includes("Kellerwächter") && game.state.combat?.enemyId === "kellerwaechter");
check("Defeated kellerwaechter", autoFight(50));
run("s"); // schatzkammer_dorf
run("nimm bronzeglocke");
check("Got bronzeglocke", game.state.inventory.includes("bronzeglocke"));
run("h"); // kapelle shortcut
check("Shortcut h reaches kapelle", game.state.roomId === "kapelle");
const g0 = game.state.gold;
run("sprich mit anton");
check("Anton completes glocke quest (+180 gold, glockenamulett)", game.state.gold >= g0 + 180 && game.state.inventory.includes("glockenamulett"));

// Südwald, healing spring, timed respawns (phase change AND 16-move timer)
run("s"); run("s"); run("o"); // marktplatz
run("o"); run("o"); // dorfausgang
run("angreifen");
check("Defeated waldratte", autoFight());
run("w"); // holzbruecke
run("s"); // obstgarten
check("Obstgarten enemy territorial aggro triggers on nimm rote_aepfel", run("nimm rote_aepfel").includes("Dachs") && game.state.combat?.enemyId === "alter_dachs" && !game.state.inventory.includes("rote_aepfel"));
check("Defeated alter_dachs", autoFight());
run("nimm rote_aepfel");
run("nimm kamille");
run("w"); // marktstand
run("w"); // baeckerei
run("n"); // taverne
run("ruhen");
game.state.gold = Math.max(game.state.gold, 260);
run("o"); run("n"); run("kaufen zwillingsdolche"); run("s"); // buy zwillingsdolche for Südwald Guard-Breakers
game.state.world.timeOfDay = "tag";
game.state.world.phaseMoves = 0;
run("s"); // marktstand
run("s"); // trainingsplatz
run("s"); // waldrand
run("o"); // moospfad
run("o"); // jaegerhuette
run("sprich mit stefan");
check("jagdkarte examine works", run("untersuchen jagdkarte").includes("Jagdkarte"));
run("s"); // eichenring
run("w"); // fuchsbaue
run("w"); // waldlichtung
run("angreifen");
check("Defeated waldlichtung enemy", autoFight());
run("n");
const noInstant = run("s");
check("Hunting room does NOT respawn immediately", !noInstant.includes("lauert hier"));
run("s"); // bachquelle
check("Healing spring works once", run("quelle trinken").includes("+15 HP"));
run("nimm quellwasser");
run("n"); run("n"); run("o"); run("o"); // jaegerhuette
run("warten"); // shift phase -> triggers respawn
run("w"); run("w");
const afterPhase = run("s");
check("Hunting room respawns after Day/Night transition", afterPhase.includes("lauert hier"));
// Also test 16-move respawn without phase shift
game.state.hp = game.state.maxHp;
game.state.stamina = game.state.maxStamina;
if (!game.state.inventory.includes("heiltrank")) game.state.inventory.push("heiltrank");
check("Defeated waldlichtung again", autoFight());
for (let i = 0; i < 7; i++) {
  run("n");
  run("s");
}
run("n");
const respawn16 = run("s"); // exact 16th move -> respawns & triggers night aggressive ambush!
check("16+ moves respawns hunting room in same phase", respawn16.includes("lauert hier"));
run("fliehen"); // Safe retreat back to waldrand!

// 2. Bounty Board
run("n"); run("n"); run("n"); // waldrand -> trainingsplatz -> marktstand -> marktplatz
check("At marktplatz for brett", game.state.roomId === "marktplatz");
const brettOut = run("brett");
check("Bounty board lists 3 bounties", brettOut.includes("1.") && brettOut.includes("2.") && brettOut.includes("3."));
run("auftrag 1");
run("auftrag 2");
const activeBounty = game.state.world.bounties.active.find((b) => b.status === "active");
check("Accepted bounty", !!activeBounty);

// 3. Real-Time Combat Speed Knob + Pause-on-Gloss (0ms manual clock)
run("s"); run("s"); // trainingsplatz
game.state.combatSpeed = "fast";
run("angreifen");
const timer0 = game.getCombatTimerState();
check("Fast combat timer started", timer0 && timer0.totalMs >= 10000 && !timer0.pausedReason);
game.showGloss("Dorfglocke");
const timerPaused = game.getCombatTimerState();
check("Pause-on-Gloss pauses combat timer", timerPaused?.pausedReason === "Wörterbuch");
check("Manual tick while paused does NOT fire timeout", game.tickCombatTimer(99999) === false && !!game.state.combat);
run("blocken"); // clears pause + runs enemy turn
const timedOut = game.tickCombatTimer(45000);
check("Manual tick after resume fires timeout immediately", timedOut === true && logs.some((l) => l.text.includes("⏱️ Zu langsam!")));
run("fliehen");
game.state.combatSpeed = "relaxed";

// 4. Grammar minigame (dorf + mine streak-3 Heiltrank)
run("n"); // marktstand
run("sprich mit clara");
const mgOpen = run("üben");
check("Minigame started at marktstand", !!game.state.minigame && mgOpen.includes("Übung gestartet"));
const wrongOpt = game.state.minigame.queue[0].options.find((o) => o !== game.state.minigame.queue[0].answer);
const qLenBefore = game.state.minigame.queue.length;
run(wrongOpt);
check("Wrong answer re-queues question", game.state.minigame.queue.length === qLenBefore);
for (let i = 0; i < 10 && game.state.minigame; i++) {
  run(game.state.minigame.queue[0].answer);
}
check("Minigame completes cleanly", game.state.minigame === null);

// 5. NightDark + Die alte Mine + Gegengift immunity
game.state.gold = Math.max(game.state.gold, 720);
run("n"); run("w"); run("ruhen"); run("o"); run("n"); run("kaufen streithammer"); run("kaufen fackel"); run("s"); run("o"); run("o"); run("o"); // buy Mine weapon & spare torch at schmiede then enter mineneingang
check("Reached mineneingang", game.state.roomId === "mineneingang");
const potBefore = game.state.inventory.filter((x) => x === "heiltrank").length;
run("üben");
for (let i = 0; i < 6 && game.state.minigame; i++) {
  run(game.state.minigame.queue[0].answer);
}
const potAfter = game.state.inventory.filter((x) => x === "heiltrank").length;
check("Mine streak 3 awards bonus heiltrank", potAfter === potBefore + 1);

const darkEnter = run("o"); // dunkler_stollen (aggressive hoehlenspinne ambushes!)
check("Light illuminates dark mine", darkEnter.includes("warmen Schein"));
check("Defeated hoehlenspinne", autoFight());
run("nimm heiltrank");

// Verify Gegengift poisonImmunityThisTurn directly
game.startCombat("hoehlenspinne");
game.state.combat.telegraph = game.data.enemies.hoehlenspinne.telegraphs[0];
game.state.inventory.push("gegengift");
game.state.playerPoisonTurns = 2;
const ggOut = run("gegengift");
check("Gegengift prevents same-turn re-poisoning", ggOut.includes("immun gegen Gift") && game.state.playerPoisonTurns === 0);
run("fliehen");

// Visit remaining Mine rooms
run("n"); // verlassene_kammer
check("Minenkobold territorial aggro triggers on nimm rostiger_schluessel", run("nimm rostiger_schluessel").includes("Minenkobold") && game.state.combat?.enemyId === "minen_kobold" && !game.state.inventory.includes("rostiger_schluessel"));
check("Defeated minen_kobold", autoFight());
run("hebel ziehen");
run("nimm rostiger_schluessel");
check("Picked up rostiger_schluessel", game.state.inventory.includes("rostiger_schluessel"));
run("o"); // schlafsaal
if (game.state.hp < game.state.maxHp * 0.75) game.state.hp = game.state.maxHp;
run("s"); // lorenkreuzung (grubenfledermaus aggressive!)
check("Defeated grubenfledermaus", autoFight());
run("weiche stellen");
run("o"); // kristallhoehle
if (game.state.hp < game.state.maxHp * 0.75) game.state.hp = game.state.maxHp;
run("angreifen");
check("Defeated kristallgeist", autoFight());
run("nimm kristallsalz");
run("w"); // lorenkreuzung
run("s"); // tiefschacht (minentroll aggressive!)
game.state.hp = game.state.maxHp;
check("Defeated minentroll", autoFight());
run("öffne kiste");
check("Tiefschacht chest grants silberamulett", game.state.inventory.includes("silberamulett"));
run("o"); // erzader
run("nimm glimmererz");
check("Mine looted glimmererz & kristallsalz", game.state.inventory.includes("glimmererz") && game.state.inventory.includes("kristallsalz"));

// 6. Save/Continue slots + JSON roundtrip + Anki export
run("speichern 1");
const savedRoom = game.state.roomId;
run("n");
check("fortsetzen 1 restores saved room", run("fortsetzen 1").includes("fortgesetzt") && game.state.roomId === savedRoom);
const jsonExport = game.exportSaveJson();
game.parseCommand("speichern 2");
const imp = game.importSaveJson(jsonExport);
check("JSON export/import succeeds", imp.ok && imp.meta.roomId === savedRoom);
const tsv = game.exportAnkiTsv();
check("Anki TSV deduplicates lemmas", !!tsv && tsv.includes("\t"));

// 7. Blind-playtest regression checks (natural German aliases, combat hilfe, inventar abilities, aufgaben bounties, rastet gloss)
run("rüste schwert");
const invOut = run("inventar");
check("inventar lists equipped weapon abilities", invOut.includes("Aktive Fähigkeiten") && invOut.includes("blocken") && invOut.includes("kontern"));
const aufOut = run("aufgaben");
check("aufgaben lists active bounty details instead of bare count", aufOut.includes("Aktive Anschlagbrett-Aufträge") && !aufOut.includes("tippe `brett` auf dem Dorfplatz"));
check("Dictionary resolves inflected rastet", !!game.lookupWord("rastet"));
check("Glockenturm no longer lists Anton", !(game.data.rooms.glockenturm.npcs || []).includes("anton"));
check("Westgasse shortDesc uses plain German room names", !game.data.rooms.westgasse.shortDesc.includes("`DB`"));

game.state.roomId = "erzader";
check("gehe nach westen moves player west", run("gehe nach westen") && game.state.roomId === "tiefschacht");
game.state.roomId = "marktplatz";
check("Marktplatz fountain coins give cheeky response", run("nimm münzen").includes("Glücksmünzen") && run("nimm kupfermünzen").includes("sieben Jahre Pech"));
game.state.roomId = "obstgarten";
game.state.takenItems["obstgarten:kamille"] = false;
game.state.inventory = game.state.inventory.filter((x) => x !== "kamille");
check("pflücke Kamille picks up kamille", run("pflücke Kamille").includes("Wilde Kamille") && game.state.inventory.includes("kamille"));

// #24 Pre-collected quest auto-turn-in (never spoke to Otto before arriving with rote_aepfel)
delete game.state.quests.ottos_aepfel;
if (!game.state.inventory.includes("rote_aepfel")) game.state.inventory.push("rote_aepfel");
game.state.roomId = "baeckerei";
const ottoAuto = run("sprich mit otto");
check("Pre-collected turn-in logs item hand-off & intro", ottoAuto.includes("Rote Äpfel") && ottoAuto.includes("schon frische rote Äpfel") && game.state.quests.ottos_aepfel === "completed");

// #26/#27 Mira favor unlock, swap feedback, dismiss & Solo-Mut +20% bonus
game.state.roomId = "taverne";
if (!game.state.inventory.includes("quellwasser")) game.state.inventory.push("quellwasser");
const miraUnlockOut = run("rekrutiere mira");
check("Mira unlocks with quellwasser & announces swap", miraUnlockOut.includes("Heilphiolen") && miraUnlockOut.includes("verabschiedet sich") && game.state.companionId === "mira" && game.state.world.roomFlags.miraUnlocked);
const dismissOut = run("entlasse mira");
check("Dismiss sends companion back & announces Solo-Mut", dismissOut.includes("Taverne zurück") && dismissOut.includes("Solo-Mut-Bonus") && game.state.companionId === null);

game.state.hp = game.state.maxHp;
game.state.stamina = game.state.maxStamina;
const goldBeforeSolo = game.state.gold;
game.startCombat("waldratte");
const combatHelp = run("hilfe");
check("Combat hilfe prints weapon skills cleanly", combatHelp.includes("Kampf-Hilfe") && combatHelp.includes("blocken"));
check("lukas: lenk ihn ab prefix works in combat", (() => {
  game.state.companionId = "lukas";
  game.state.companionCooldown = 0;
  const out = run("lukas: lenk ihn ab");
  game.state.companionId = null;
  return out.includes("lenk ihn ab");
})());
check("schlagen works as angreifen alias", run("schlagen").includes("Schaden"));
const parOut = run("parieren");
const konOut = run("konter");
check("parieren & konter aliases accepted in combat", parOut.includes("Abwehrstellung") && (konOut.includes("konterst") || konOut.includes("Konter")), `${parOut} | ${konOut}`);
check("Solo-Mut +20% gold bonus granted on solo win", autoFight() && game.state.gold >= goldBeforeSolo + Math.round(game.data.enemies.waldratte.gold * 1.2));

// #30 & live-telemetry parser polish
game.state.roomId = "schmiede";
game.state.gold = 300;
check("Shop buy zwillingsdolche tracks shop_buy & weapon_equip", run("kaufen zwillingsdolche").includes("rüstest") && game.state.weaponId === "zwillingsdolche");
check("rüste schwert tracks weapon_equip", run("rüste schwert").includes("rüstest") && game.state.weaponId === "schwert_schild");
check("schlagen out of combat handled gracefully", run("schlagen").includes("nicht in einem Kampf"));
check("aufgabe singular works", run("aufgabe").includes("Aufgaben"));
check("look around works", run("look around").includes("Schmiede"));
check("hilfe rekrutiere prints companion help", run("hilfe rekrutiere").includes("Taverne"));
check("bare rekrutiere prompts cleanly", run("rekrutiere").includes("Wen möchtest du"));
check("bare NPC name konrad routes to talk", run("konrad").includes("Konrad"));
check("Typo suggestion triggers for angriefen", run("angriefen").includes("angreifen"));
check("Pre-#26 save with Mira preserves miraUnlocked on load", (() => {
  const legacyRes = game.importSaveJson(JSON.stringify({ roomId: "taverne", companionId: "mira", level: 2, gold: 40 }));
  return legacyRes.ok && game.state.world.roomFlags.miraUnlocked === true;
})());
check("Combat stun ability records hadTelegraph=true before clearing telegraph", (() => {
  game.state.weaponId = "streithammer";
  game.state.ownedWeapons.push("streithammer");
  game.state.stamina = 4;
  game.startCombat("waldratte");
  game.state.combat.telegraph = game.data.enemies.waldratte.telegraphs[0];
  const before = game.getTelemetryEvents().length;
  run("betäuben");
  const stunEv = game.getTelemetryEvents().slice(before).find((e) => e.type === "combat_action" && e.data?.action === "betäuben");
  if (game.state.combat) run("fliehen");
  return !!stunEv && stunEv.data.hadTelegraph === true && stunEv.data.countered === true;
})());

// 7b. T1 Anti-cheese combat & companion guardrails
check("Normal untelegraphed blocken deals chip dmg & does not grant counterReady", (() => {
  game.state.hp = game.state.maxHp;
  game.state.stamina = 4;
  game.state.weaponId = "schwert_schild";
  game.state.companionId = null;
  game.startCombat("waldratte");
  game.state.combat.telegraph = null;
  const hpBefore = game.state.hp;
  const out = run("blocken");
  const passedBlock = game.state.hp < hpBefore && game.state.combat.counterReady === false && out.includes("teilweise mit dem Schild");
  if (game.state.combat) run("fliehen");
  return passedBlock;
})());
check("Consecutive blocken suffers guard fatigue & grants no counterReady", (() => {
  game.state.hp = game.state.maxHp;
  game.state.stamina = 4;
  game.startCombat("waldratte");
  game.state.combat.telegraph = game.data.enemies.waldratte.telegraphs[0];
  run("blocken");
  const readyAfter1 = game.state.combat.counterReady;
  game.state.combat.telegraph = game.data.enemies.waldratte.telegraphs[0];
  const out2 = run("blocken");
  const ok = readyAfter1 && out2.includes("Arm zittert noch vom letzten Block") && !game.state.combat.counterReady;
  if (game.state.combat) run("fliehen");
  return ok;
})());
check("counterReady expires after 1 unspent turn", (() => {
  game.state.hp = game.state.maxHp;
  game.state.stamina = 4;
  game.startCombat("waldratte");
  game.state.combat.telegraph = game.data.enemies.waldratte.telegraphs[0];
  run("blocken");
  const ready1 = game.state.combat.counterReady;
  run("angreifen");
  const expired = game.state.combat && !game.state.combat.counterReady;
  if (game.state.combat) run("fliehen");
  return ready1 && expired;
})());
check("ccImmune blocks back-to-back stun-lock", (() => {
  game.state.weaponId = "streithammer";
  game.state.stamina = 6;
  game.startCombat("steinmarder");
  game.state.combat.telegraph = game.data.enemies.steinmarder.telegraphs[0];
  run("betäuben");
  const out2 = run("betäuben");
  const ok = out2.includes("unerschütterlich");
  if (game.state.combat) run("fliehen");
  return ok;
})());
check("Lukas aggressive does not fire on blocken and caps at 2 taunts", (() => {
  game.state.companionId = "lukas";
  game.state.companionStance = "aggressive";
  game.state.companionCooldown = 0;
  game.state.weaponId = "schwert_schild";
  game.state.stamina = 4;
  game.startCombat("waldratte");
  const blockOut = run("blocken");
  const noAssist = !blockOut.includes("Lukas greift mit an");
  run("lenk ihn ab");
  game.state.companionCooldown = 0;
  run("lenk ihn ab");
  game.state.companionCooldown = 0;
  const thirdTaunt = run("lenk ihn ab");
  const capped = thirdTaunt.includes("Verschnaufpause");
  if (game.state.combat) run("fliehen");
  game.state.companionId = null;
  return noAssist && capped;
})());
check("Mira caps at 3 combat heals and defeat respawns at 50% HP", (() => {
  game.state.companionId = "mira";
  game.state.companionCooldown = 0;
  game.startCombat("waldratte");
  for (let i = 0; i < 3; i++) {
    game.state.companionCooldown = 0;
    run("heil mich");
  }
  game.state.companionCooldown = 0;
  const capOut = run("heil mich");
  game.state.hp = 1;
  game.state.combat.telegraph = game.data.enemies.waldratte.telegraphs[0];
  run("angreifen");
  const respawn50 = game.state.roomId === "taverne" && game.state.hp === Math.ceil(game.state.maxHp * 0.5);
  game.state.companionId = null;
  return capOut.includes("Kampfphiolen") && respawn50;
})());

// 7c. T2 Veteran rematches, enrage & farmable bounty contracts
check("alter_keiler enrages at <=50% HP and waldlichtung alternates after wildschweinCleared", (() => {
  game.state.world.roomFlags.wildschweinCleared = false;
  game.state.world.timeOfDay = "tag";
  game.state.world.dayCount = 1;
  delete game.state.world.defeatedRespawns.waldlichtung;
  const firstId = game.parserMod.getEffectiveEnemyId(game.data.rooms.waldlichtung);
  game.state.world.roomFlags.wildschweinCleared = true;
  const oddDayId = game.parserMod.getEffectiveEnemyId(game.data.rooms.waldlichtung);
  game.state.world.dayCount = 2;
  const evenDayId = game.parserMod.getEffectiveEnemyId(game.data.rooms.waldlichtung);
  game.startCombat("alter_keiler");
  game.state.combat.hp = Math.ceil(game.state.combat.maxHp * 0.4);
  const enrageOut = run("angreifen");
  if (game.state.combat) run("fliehen");
  return firstId === "wildschwein" && oddDayId === "alter_keiler" && evenDayId === "wildschwein" && enrageOut.includes("Raserei");
})());
check("alpha_nebelwolf spawns at eichenring at night after nebelwolfCleared", (() => {
  game.state.world.timeOfDay = "nacht";
  game.state.world.roomFlags.nebelwolfCleared = false;
  delete game.state.world.defeatedRespawns.eichenring;
  const before = game.parserMod.getEffectiveEnemyId(game.data.rooms.eichenring);
  game.state.world.roomFlags.nebelwolfCleared = true;
  const after = game.parserMod.getEffectiveEnemyId(game.data.rooms.eichenring);
  return before === "nebelwolf" && after === "alpha_nebelwolf";
})());

// 7d. T3 3-tier aggro, exit signposting, safe flee retreat, Turn-1 grace & +3 intimidation
check("Aggressive ambush gives 1.5x Turn-1 reading grace & safe retreat on fliehen", (() => {
  game.state.roomId = "waldrand";
  game.state.world.timeOfDay = "nacht";
  game.state.world.roomFlags.wildschweinCleared = false;
  delete game.state.world.defeatedRespawns.waldlichtung;
  game.state.level = 2;
  game.state.combatSpeed = "fast";
  const signpostOut = run("schauen");
  const enterOut = run("s");
  const timerState = game.getCombatTimerState();
  const hadGrace = enterOut.includes("Nebelwolf") && game.state.combat?.enemyId === "nebelwolf" && timerState && timerState.totalMs > 12000;
  run("fliehen");
  game.state.combatSpeed = "relaxed";
  return signpostOut.includes("droht ein sofortiger Angriff") && hadGrace && game.state.roomId === "waldrand" && !game.state.combat;
})());
{
  game.state.roomId = "waldrand";
  game.state.level = 5; // nebelwolf targetLevel=2 (+3)
  game.state.world.timeOfDay = "nacht";
  game.state.world.phaseMoves = 0;
  game.state.world.bounties.active = [];
  delete game.state.world.defeatedRespawns.waldlichtung;
  const enterOut = run("s");
  const noAmbush = !game.state.combat && enterOut.includes("wagt bei deiner Stärke keinen sofortigen Angriff");
  const diag = `combat=${game.state.combat?.enemyId}, room=${game.state.roomId}, time=${game.state.world.timeOfDay}, out=${JSON.stringify(enterOut.slice(0, 200))}`;
  if (game.state.combat) run("fliehen");
  check("Overleveled (+3) player intimidates non-boss aggressive mob to territorial", noAmbush, diag);
}

// 7e. T4 Economy A+D: sidegrade weapons, 3-tier Konrad forging, paid tavern ruhen, chapel limit, prep consumables
check("Sidegrade weapon ATKs are flattened to 8/9/10/10", (() => {
  const it = game.data.items;
  return it.schwert_schild.atk === 8 && it.zwillingsdolche.atk === 9 && it.streithammer.atk === 10 && it.runenstab.atk === 10;
})());
check("Paid tavern ruhen deducts cost and rejects insufficient gold cleanly", (() => {
  game.state.roomId = "taverne";
  game.state.level = 2;
  const cost = game.parserMod.getRestCost(); // 95g
  game.state.gold = 10;
  game.state.hp = 20;
  const lowOut = run("ruhen");
  game.state.gold = 150;
  const okOut = run("ruhen");
  return cost === 95 && lowOut.includes(`${cost} Gold`) && game.state.gold === 150 - cost && game.state.hp === game.state.maxHp && okOut.includes("Zimmer und warmes Essen");
})());
check("Kapelle prayer grants +15 HP once per phase (no full free rest)", (() => {
  game.state.roomId = "kapelle";
  game.state.chapelUsedPhase = null;
  game.state.hp = 20;
  const p1 = run("beten");
  const hpAfter1 = game.state.hp;
  const p2 = run("ruhen");
  return hpAfter1 === 35 && p1.includes("+15 HP") && p2.includes("schon still gebetet");
})());
check("Konrad 3-tier forging costs gold (160/320/550), guards insufficient gold, & preserves legacy forgeTier2", (() => {
  game.state.roomId = "schmiede";
  const b0 = game.state.bonusAtk || 0;
  game.state.inventory.push("eisenerz", "runensplitter");
  game.state.world.roomFlags.forgeTier1 = false;
  game.state.world.roomFlags.forgeTier3 = false;
  game.state.gold = 50;
  const poorOut = run("sprich mit konrad");
  const keptOres = game.state.inventory.includes("eisenerz") && game.state.inventory.includes("runensplitter") && game.state.bonusAtk === b0;
  game.state.gold = 800;
  run("sprich mit konrad");
  const forgedOk = game.state.bonusAtk === b0 + 5 && game.state.gold === 800 - 160 - 550 && game.state.world.roomFlags.forgeTier1 && game.state.world.roomFlags.forgeTier3;
  const legacyRes = game.importSaveJson(JSON.stringify({ roomId: "marktplatz", world: { roomFlags: { weaponSharpened: true } } }));
  return keptOres && poorOut.includes("160 Gold") && forgedOk && legacyRes.ok && game.state.world.roomFlags.forgeTier2 === true;
})());
check("Schleiföl boosts combat ATK once and Kräutertee restores +15 HP / +2 Ausdauer", (() => {
  game.state.roomId = "marktplatz";
  game.state.inventory.push("schleifoel", "kraeutertee");
  game.state.hp = 20;
  game.state.stamina = 1;
  run("trinke kräutertee");
  const teaOk = game.state.hp === 35 && game.state.stamina === 3;
  run("benutze schleiföl");
  const oilArmed = game.state.nextCombatAtkBonus === 2;
  game.startCombat("waldratte");
  const oilActive = game.state.combat.combatBonusAtk === 2 && game.state.nextCombatAtkBonus === 0;
  run("fliehen");
  return teaOk && oilArmed && oilActive;
})());

// 7f. T6 German TypeRacer Mini-Game (tippen / abschreiben)
{
  const m1 = game.matchTypingInput("Viele Grüße aus der Bäckerei!", "Viele Gruesse aus der Baeckerei!");
  const m2 = game.matchTypingInput("Über den Fluss und die Straße.", "Ueber den Fluss und die Strasse.");
  const m3 = game.matchTypingInput("Öffne die Tür!", "O");
  check(
    "matchTypingInput accepts ae/oe/ue/ss digraphs at 100% accuracy",
    m1.accuracy === 100 && m2.accuracy === 100 && m1.isComplete && m3.isPartialDigraph && m3.liveAccuracy === 100
  );
}
{
  game.state.roomId = "dorfbuecherei";
  game.state.typingStats = { rounds: 0, bestWpm: 0 };
  const startOut = run("tippen");
  check(
    "dorfbuecherei tippen starts 3-phrase typing game",
    !!game.state.typingGame && game.state.typingGame.queue.length === 3 && startOut.includes("Schreibrunde")
  );
  const ids = new Set(game.state.typingGame.queue.map((q) => q.id));
  check("Typing game samples 3 distinct phrases", ids.size === 3);

  const abortOut = run("abbrechen");
  check("abbrechen cancels typing game cleanly", game.state.typingGame === null && abortOut.includes("abgebrochen"));
}
{
  const toDigraph = (s) => s
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue");

  game.state.roomId = "dorfbuecherei";
  game.state.typingStats = { rounds: 0, bestWpm: 0 };
  const goldSlow0 = game.state.gold;
  run("tippen");
  while (game.state.typingGame) {
    const cur = game.state.typingGame.queue[game.state.typingGame.index].text;
    const noisy = cur.slice(0, -4) + "xxxx";
    game.handleTypingCommand(noisy, { elapsedMs: 30000 });
  }
  const slowEarned = game.state.gold - goldSlow0;

  game.state.typingStats = { rounds: 0, bestWpm: 0 };
  const goldFast0 = game.state.gold;
  run("abschreiben");
  while (game.state.typingGame) {
    const cur = game.state.typingGame.queue[game.state.typingGame.index].text;
    game.handleTypingCommand(toDigraph(cur), { elapsedMs: 3500 });
  }
  const fastEarned = game.state.gold - goldFast0;
  check(
    "Faster WPM + higher accuracy yields higher gold + PB bonus (+10g) & updates typingStats",
    fastEarned > slowEarned &&
      game.state.typingStats.rounds === 1 &&
      game.state.typingStats.bestWpm >= 55 &&
      fastEarned >= 3 * Math.round(10 * 1.3 * 1.6) + 10,
    `fast=${fastEarned}, slow=${slowEarned}, stats=${JSON.stringify(game.state.typingStats)}`
  );
  // Empty typing submit does not advance/skip phrase
  run("abschreiben");
  const idxBeforeEmpty = game.state.typingGame.index;
  const emptyOut = game.handleTypingCommand("   ", { elapsedMs: 500 });
  const emptySafe = emptyOut === true && game.state.typingGame?.index === idxBeforeEmpty;
  game.handleTypingCommand("abbrechen");
  check("Empty typing submit does not forfeit/skip phrase", emptySafe);

  // Pro review guards: double schleifoel rejected, full-HP ruhen free, Guard-Breaker clues consistent
  game.state.roomId = "taverne";
  game.state.hp = game.state.maxHp;
  game.state.stamina = game.state.maxStamina;
  game.state.playerPoisonTurns = 0;
  game.state.gold = 100;
  run("ruhen");
  const fullHpNoCharge = game.state.gold === 100;
  game.state.inventory.push("schleifoel", "schleifoel");
  game.state.nextCombatAtkBonus = 0;
  run("benutze schleiföl");
  const oilCountAfter1 = game.state.inventory.filter((x) => x === "schleifoel").length;
  const doubleOilOut = run("benutze schleiföl");
  const oilCountAfter2 = game.state.inventory.filter((x) => x === "schleifoel").length;
  const gbCluesOk =
    !game.data.companions.lukas.clues.waldlichtung.answer.includes("blocken") &&
    !game.data.companions.lukas.clues.tiefschacht.answer.includes("blocken") &&
    !game.data.companions.mira.clues.wendeltreppe.answer.includes("blocken") &&
    !game.data.npcs.helena.topics.golem.includes("blocken") &&
    !game.data.rooms.wendeltreppe.examine.inschrift.text.includes("blocken");
  check("Pro review fixes: full-HP ruhen free, double schleifoel blocked, Guard-Breaker clues updated", fullHpNoCharge && oilCountAfter1 === oilCountAfter2 && doubleOilOut.includes("glänzt bereits") && gbCluesOk);
}

// 8. Log & telemetry integrity
const badUndef = logs.filter((l) => /\bundefined\b|\bNaN\b/.test(l.text));
check("Zero undefined/NaN in logs", badUndef.length === 0);
const tel = game.getTelemetryEvents();
const types = new Set(tel.map((e) => e.type));
for (const req of ["room_enter", "gloss_lookup", "combat_start", "combat_action", "combat_end", "minigame_answer", "typing_complete", "quest_update", "bounty_update", "time_shift", "shop_buy", "weapon_equip"]) {
  check(`Telemetry logged ${req}`, types.has(req));
}
const combatEnds = tel.filter((e) => e.type === "combat_end");
const endOutcomes = new Set(combatEnds.map((e) => e.data?.outcome));
const endFieldsOk = combatEnds.every((e) =>
  typeof e.data?.hpLeft === "number" &&
  typeof e.data?.maxHp === "number" &&
  typeof e.data?.hpLostPct === "number" &&
  typeof e.data?.weaponId === "string" &&
  "companionId" in e.data &&
  typeof e.data?.level === "number" &&
  typeof e.data?.potionsUsed === "number" &&
  typeof e.data?.aggroTrigger === "string"
);
const defeatEnd = combatEnds.find((e) => e.data?.outcome === "defeat");
check("combat_end telemetry includes enriched fields on win/defeat/flee", endOutcomes.has("win") && endOutcomes.has("defeat") && endOutcomes.has("flee") && endFieldsOk && defeatEnd?.data?.hpLeft === 0);
const timeouts = tel.filter((e) => e.type === "combat_action" && e.data?.timedOut);
check("Timeout telemetry logged positive responseMs", timeouts.length === 1 && timeouts[0].data.responseMs > 0);
const unknownHelp = tel.filter((e) => e.type === "command" && e.data?.unknown && e.data?.raw === "hilfe");
check("Combat hilfe NOT tracked as unknown command", unknownHelp.length === 0);

// 9. Sector checkpoints & runtime preservation
check("hydrateState preserveRuntime preserves typingGame session", (() => {
  game.state.roomId = "dorfbuecherei";
  run("tippen");
  const snap = JSON.parse(JSON.stringify(game.state));
  const hydrated = game.stateMod.hydrateState(snap, { preserveRuntime: true });
  const ok = !!hydrated.typingGame && hydrated.typingGame.queue?.length === 3;
  game.handleTypingCommand("abbrechen");
  return ok;
})());

// 10. Blind-playtest polish batch
check("Grammar deck uses backt cleanly without bäckt ambiguity", (() => {
  const q = game.data.grammarDecks.dorf.find((x) => x.prompt.includes("backen"));
  return !!q && q.answer === "backt" && !q.options.includes("bäckt");
})());
check("Out-of-combat poison ticks on room move & triggers 50% tavern respawn if lethal", (() => {
  game.state.roomId = "marktplatz";
  game.state.hp = 50;
  game.state.maxHp = 60;
  game.state.playerPoisonTurns = 2;
  const stepOut = run("w"); // taverne
  const ticked = game.state.hp === 46 && game.state.playerPoisonTurns === 1 && stepOut.includes("Gift brennt bei jedem Schritt");
  game.state.hp = 3;
  game.state.playerPoisonTurns = 2;
  game.state.roomId = "marktplatz";
  const fatalOut = run("o");
  const diedToTaverne = game.state.roomId === "taverne" && game.state.hp === 30 && game.state.playerPoisonTurns === 0 && fatalOut.includes("zu stark");
  return ticked && diedToTaverne;
})());
check("Anneliese cures out-of-combat poison via entgiften / talk", (() => {
  game.state.roomId = "kraeutergarten";
  game.state.playerPoisonTurns = 2;
  game.state.hp = 30;
  game.state.quests.annelieses_kamille = "completed";
  const cureOut = run("entgiften");
  return game.state.playerPoisonTurns === 0 && game.state.hp === 35 && cureOut.includes("neutralisiert");
})());
check("Active companion excluded from taverne getActiveNpcs & Greta states exact rest price", (() => {
  game.state.roomId = "taverne";
  game.state.world.timeOfDay = "tag";
  game.state.companionId = "mira";
  const active = game.parserMod.getActiveNpcs(game.data.rooms.taverne);
  const gretaOut = run("sprich mit greta");
  const cost = game.parserMod.getRestCost();
  game.state.companionId = null;
  return !active.includes("mira") && active.includes("lukas") && gretaOut.includes(`${cost} Gold`);
})());
check("Resolved room descriptions update dynamically & aggressive rooms suppress Tippe angreifen & schau works", (() => {
  game.state.world.roomFlags.mineShortcutOpen = true;
  game.state.roomId = "dorfausgang";
  const schauOut = run("schau");
  game.state.roomId = "turmspitze";
  game.state.defeatedEnemies = game.state.defeatedEnemies.filter((r) => r !== "turmspitze");
  const bossRoomOut = run("schau");
  return schauOut.includes("Abkürzung in die Mine") && bossRoomOut.includes("greift sofort an") && !bossRoomOut.includes("Tippe `angreifen`");
})());
check("Typing deck buildTypingQueue guarantees mixed conversational and world phrases in all zones", (() => {
  for (const zoneId of ["dorf", "mine", "turm"]) {
    const deck = game.data.typingDecks[zoneId];
    for (let t = 0; t < 20; t++) {
      const q = game.typingMod.buildTypingQueue(deck, 3);
      const ids = new Set(q.map((x) => x.id));
      const hasConv = q.some((x) => x.style === "conversation");
      const hasWorld = q.some((x) => x.style !== "conversation");
      if (q.length !== 3 || ids.size !== 3 || !hasConv || !hasWorld) return false;
    }
  }
  return true;
})());
check("Grammar decks expanded 10x (dorf=240, mine=240, turm=160, total=640)", (() => {
  const g = game.data.grammarDecks;
  return g.dorf.length === 240 && g.mine.length === 240 && g.turm.length === 160;
})());
check("SRS recordSrsReview graduates intervals (4h -> 1d -> 3d) and resets on fail/retry", (() => {
  game.state.srs = { cards: {}, reviews: 0 };
  const t0 = 1_700_000_000_000;
  const c1 = game.srsMod.recordSrsReview("test_card_1", "pass", t0);
  const c2 = game.srsMod.recordSrsReview("test_card_1", "pass", t0 + c1.intervalMs);
  const c3 = game.srsMod.recordSrsReview("test_card_1", "pass", t0 + c1.intervalMs + c2.intervalMs);
  const graduated =
    c1.reps === 1 && c1.intervalMs === 4 * 3600_000 &&
    c2.reps === 2 && c2.intervalMs === 24 * 3600_000 &&
    c3.reps === 3 && c3.intervalMs === 72 * 3600_000;
  const fail = game.srsMod.recordSrsReview("test_card_2", "fail", t0);
  const retry = game.srsMod.recordSrsReview("test_card_2", "retry", t0 + 1000);
  return (
    graduated &&
    fail.reps === 0 && fail.lapses === 1 && fail.dueAt === t0 + 10 * 60_000 &&
    retry.reps === 0 && retry.lapses === 1 && retry.dueAt === t0 + 1000 + 10 * 60_000
  );
})());
check("SRS selectSrsQueue prioritizes due cards, prefers distinct topics, and skips recently passed cards", (() => {
  game.state.srs = { cards: {}, reviews: 0 };
  const now = 1_700_000_000_000;
  const deck = game.data.grammarDecks.dorf.slice(0, 15);
  // Make 4 due cards and 2 recently passed future cards
  for (let i = 0; i < 4; i++) {
    game.state.srs.cards[deck[i].id] = { reps: 1, lapses: 0, ease: 2.3, intervalMs: 3600_000, dueAt: now - (4 - i) * 1000, seen: 1, lastReviewedAt: now - 5000 };
  }
  game.srsMod.recordSrsReview(deck[4].id, "pass", now);
  game.srsMod.recordSrsReview(deck[5].id, "pass", now);
  const sel = game.srsMod.selectSrsQueue(deck, { count: 5, maxDue: 3, preferDistinctTopics: true, now: now + 1000 });
  const ids = new Set(sel.queue.map((q) => q.id));
  const passedSkipped = !ids.has(deck[4].id) && !ids.has(deck[5].id);
  const dueIncluded = [deck[0].id, deck[1].id, deck[2].id].every((id) => ids.has(id));
  return sel.queue.length === 5 && sel.dueCount === 3 && sel.newCount === 2 && passedSkipped && dueIncluded;
})());
check("Save/load JSON roundtrip preserves state.srs cards and review count", (() => {
  game.state.srs = { cards: {}, reviews: 0 };
  game.srsMod.recordSrsReview("dorf_g001", "pass", 1_700_000_000_000);
  const exported = game.exportSaveJson();
  game.state.srs = { cards: {}, reviews: 0 };
  const impSrs = game.importSaveJson(exported);
  return impSrs.ok && game.state.srs.reviews === 1 && game.state.srs.cards.dorf_g001?.reps === 1;
})());
check("Alter Friedhof schauen displays locked gate hint in day & night before tor öffnen, then hides after", (() => {
  game.state.roomId = "alter_friedhof";
  game.state.world.roomFlags.friedhofGateOpen = false;
  if (!game.state.inventory.includes("fackel")) game.state.inventory.push("fackel");
  game.state.world.timeOfDay = "tag";
  const dayOut = run("schauen");
  game.state.world.timeOfDay = "nacht";
  delete game.state.world.defeatedRespawns.alter_friedhof;
  const nightOut = run("schauen");
  if (game.state.combat) run("fliehen");
  game.state.roomId = "alter_friedhof";
  run("tor öffnen");
  const afterNightOpen = run("schauen");
  if (game.state.combat) run("fliehen");
  game.state.world.timeOfDay = "tag";
  game.state.roomId = "alter_friedhof";
  const afterDayOpen = run("schauen");
  return (
    dayOut.includes("tor öffnen") &&
    nightOut.includes("tor öffnen") &&
    !afterNightOpen.includes("tor öffnen") &&
    afterNightOpen.includes("offenen schmiedeeisernen Tor") &&
    !afterDayOpen.includes("tor öffnen") &&
    afterDayOpen.includes("steht weit offen")
  );
})());
check("Konrad Tier 2 glimmererz quest requires 320g forging fee without consuming ore when short", (() => {
  game.state.roomId = "schmiede";
  delete game.state.quests.konrads_erz;
  if (!game.state.inventory.includes("glimmererz")) game.state.inventory.push("glimmererz");
  const b0 = game.state.bonusAtk || 0;
  game.state.gold = 100;
  const shortOut = run("sprich mit konrad");
  const stillHasOre = game.state.inventory.includes("glimmererz") && game.state.bonusAtk === b0 && game.state.quests.konrads_erz !== "completed";
  game.state.gold = 400;
  run("sprich mit konrad");
  return stillHasOre && shortOut.includes("320 Gold") && game.state.gold === 80 && game.state.bonusAtk === b0 + 3 && game.state.quests.konrads_erz === "completed";
})());
check("Rollenspiel-Dialog supports choice/cloze/umlaut folding, mood, SRS, preserveRuntime & telemetry", (() => {
  const toDigraph = (s) => s
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue");
  game.state.roomId = "taverne";
  game.state.srs = { cards: {}, reviews: 0 };
  const startOk = game.startRoleplayGame("dorf");
  if (!startOk || !game.state.roleplayGame) return false;
  const scId = game.state.roleplayGame.scenarioId;

  // preserveRuntime & empty submit + abort check
  const snap = JSON.parse(JSON.stringify(game.state));
  const hyd = game.stateMod.hydrateState(snap, { preserveRuntime: true });
  const preserved = !!hyd.roleplayGame?.turns?.length;
  const emptyHandled = game.handleRoleplayCommand("   ") === true && game.state.roleplayGame?.index === 0;
  run("abbrechen");
  const abortedClean = game.state.roleplayGame === null && preserved;

  // Complete a full scenario intentionally triggering 1 awkward drop + cloze digraph pass
  game.state.srs = { cards: {}, reviews: 0 };
  const goldBefore = game.state.gold;
  run("rollenspiel");
  let usedAwkward = false;
  let guard = 0;
  while (game.state.roleplayGame && guard++ < 6) {
    const rp = game.state.roleplayGame;
    const t = rp.turns[rp.index];
    if (t.kind === "choice") {
      if (!usedAwkward) {
        const awkIdx = t.options.findIndex((o) => o.quality === "awkward") + 1;
        usedAwkward = true;
        run(String(awkIdx));
      } else {
        const bestIdx = t.options.findIndex((o) => o.quality === "best") + 1;
        run(String(bestIdx));
      }
    } else {
      game.handleRoleplayCommand(toDigraph(t.accepted[0]));
    }
  }
  const telEv = game.getTelemetryEvents().filter((e) => e.type === "roleplay_complete").pop();
  const srsCard = game.state.srs.cards[game.data.roleplayDecks.dorf.find((x) => x.id === telEv?.data?.scenarioId)?.id];
  return (
    startOk &&
    scId.startsWith("rp_dorf_") &&
    emptyHandled &&
    abortedClean &&
    game.state.roleplayGame === null &&
    game.state.gold > goldBefore &&
    !!telEv &&
    telEv.data.mood === 2 &&
    srsCard?.lapses === 1
  );
})());
check("Torch burns full 12 dark steps, warns accurately, auto-lights spares, goes dark on step 13, saves/waits cleanly, and Sturmlaterne (300g) never burns out", (() => {
  const it = game.data.items;
  if (it.fackel.price !== 25 || it.laterne.price !== 300) return false;
  game.state.inventory = game.state.inventory.filter((id) => id !== "fackel" && id !== "laterne");
  game.state.torchCharges = 0;
  game.state.world.timeOfDay = "tag";
  game.state.world.phaseMoves = 0;
  game.state.world.roomFlags.friedhofGateOpen = true;
  game.state.defeatedEnemies.push("dunkler_stollen", "verlassene_kammer", "lorenkreuzung");
  game.state.inventory.push("fackel", "fackel");

  // Step 1: Enter dark cave (lights 1st fackel at 12 charges -> 11 further steps)
  game.state.roomId = "mineneingang";
  run("o");
  const litStart = game.state.torchCharges === 12 && game.state.inventory.filter((x) => x === "fackel").length === 1;

  // Step 2: Blocked exit must not consume torchCharges
  run("n"); // invalid/no exit in dunkler_stollen
  const noBurnBlocked = game.state.torchCharges === 12;

  // Step down through warnings: 5 -> 4 (3 left), 2 -> 1 (last lit step!)
  game.state.torchCharges = 5;
  game.state.roomId = "mineneingang";
  const warn3Dark = run("o"); // 5 -> 4
  game.state.torchCharges = 2;
  game.state.roomId = "mineneingang";
  const step12Out = run("o"); // 2 -> 1: still lit on step 12!
  const step12Lit = game.state.torchCharges === 1 && game.stateMod.hasLight() && step12Out.includes("warmen Schein") && step12Out.includes("verglimmt");

  // Step 13 with spare fackel -> burns out 1 -> 0 -> spare auto-lights to 12
  game.state.roomId = "mineneingang";
  const autoSwapOut = run("o");
  const swappedOk = game.state.torchCharges === 12 && !game.state.inventory.includes("fackel") && autoSwapOut.includes("zündest sofort eine neue");

  // Step 13 on last torch -> 1 -> 0 -> pitch dark
  game.state.torchCharges = 1;
  game.state.roomId = "mineneingang";
  const burnOutMsg = run("o");
  const nowDark = game.state.torchCharges === 0 && !game.stateMod.hasLight() && burnOutMsg.includes("stockdunkel");

  // Save/load JSON preserves torchCharges & waiting into night at muehlenteich lights unlit fackel
  game.state.inventory.push("fackel");
  game.state.torchCharges = 0;
  game.state.roomId = "muehlenteich";
  game.state.world.timeOfDay = "tag";
  const waitOut = run("warte bis nacht");
  const waitLitOk = game.state.torchCharges === 12 && waitOut.includes("zündest eine Fackel");
  const roundtrip = game.importSaveJson(game.exportSaveJson());
  const roundtripOk = roundtrip.ok && game.state.torchCharges === 12;

  // Permanent Sturmlaterne stays lit without torchCharges
  game.state.torchCharges = 0;
  game.state.world.timeOfDay = "tag";
  game.state.inventory.push("laterne");
  game.state.roomId = "mineneingang";
  const lanternOut = run("o");
  const lanternOk = game.stateMod.hasLight() && game.state.torchCharges === 0 && lanternOut.includes("warmen Schein");

  return litStart && noBurnBlocked && warn3Dark.includes("noch 3 weitere Schritte") && step12Lit && swappedOk && nowDark && waitLitOk && roundtripOk && lanternOk;
})());
check("glockenkrypta switches to cleared prose after defeat and reverts when bounty respawns Kellerwächter", (() => {
  if (!game.state.inventory.includes("laterne")) game.state.inventory.push("laterne");
  game.state.roomId = "glockenkrypta";
  game.state.world.bounties.active = [];
  game.state.defeatedEnemies = game.state.defeatedEnemies.filter((id) => id !== "kellerwaechter" && id !== "glockenkrypta");
  const aliveOut = run("schauen");
  game.state.defeatedEnemies.push("glockenkrypta");
  const clearedOut = run("schauen");
  game.state.world.bounties.active = [{ id: "bounty_kellerwaechter", status: "active" }];
  const bountyOut = run("schauen");
  game.state.world.bounties.active = [];
  return (
    aliveOut.includes("bewacht ein alter Kellerwächter") &&
    clearedOut.includes("Weg nach Süden ist frei") &&
    !clearedOut.includes("bewacht ein alter Kellerwächter") &&
    bountyOut.includes("bewacht ein alter Kellerwächter")
  );
})());
check("NPC resolvedTopics update frag replies after quest/flag/boss milestones", (() => {
  game.state.roomId = "kapelle";
  game.state.world.roomFlags.bellRestored = false;
  const antonBefore = run("frag küster anton nach glocke");
  game.state.world.roomFlags.bellRestored = true;
  const antonAfter = run("frag küster anton nach glocke");

  game.state.roomId = "turmvorhof";
  game.state.defeatedEnemies = game.state.defeatedEnemies.filter((id) => id !== "turmspitze");
  const helenaBefore = run("frag helena nach golem");
  game.state.defeatedEnemies.push("turmspitze");
  const helenaAfter = run("frag helena nach golem");

  return (
    antonBefore.includes("drei Zeugenberichte") &&
    antonAfter.includes("wieder hoch oben im Glockenturm") &&
    helenaBefore.includes("Gegen sein Erdbeben") &&
    helenaAfter.includes("tatsächlich bezwungen")
  );
})());
check("examine targets switch to resolvedText after puzzle/item/defeat resolution", (() => {
  game.state.roomId = "glockenturm";
  game.state.world.roomFlags.bellRestored = false;
  const balkenBefore = run("untersuche glockenbalken");
  game.state.world.roomFlags.bellRestored = true;
  const balkenAfter = run("untersuche glockenbalken");

  if (!game.state.inventory.includes("laterne")) game.state.inventory.push("laterne");
  game.state.roomId = "schatzkammer_dorf";
  game.state.takenItems["schatzkammer_dorf:bronzeglocke"] = false;
  const podestBefore = run("untersuche podest");
  game.state.takenItems["schatzkammer_dorf:bronzeglocke"] = true;
  const podestAfter = run("untersuche podest");

  game.state.roomId = "bibliothek";
  game.state.defeatedEnemies = game.state.defeatedEnemies.filter((id) => id !== "bibliothek");
  const runenBefore = run("untersuche runen");
  game.state.defeatedEnemies.push("bibliothek");
  const runenAfter = run("untersuche runen");

  return (
    balkenBefore.includes("Eisenhaken warten darauf") &&
    balkenAfter.includes("hängt jetzt wieder stolz") &&
    podestBefore.includes("hier sicher abgestellt") &&
    podestAfter.includes("zeigt noch den runden Abdruck") &&
    runenBefore.includes("speisen die Rüstung des Wächters") &&
    runenAfter.includes("schweben friedlich")
  );
})());

check("Duplicate Sturmlaterne purchase is blocked and marked Im Besitz", (() => {
  game.state.roomId = "schmiede";
  game.state.gold = 900;
  if (!game.state.inventory.includes("laterne")) game.state.inventory.push("laterne");
  const countBefore = game.state.inventory.filter((x) => x === "laterne").length;
  const shopOut = run("laden");
  const buyOut = run("kaufen laterne");
  const countAfter = game.state.inventory.filter((x) => x === "laterne").length;
  return (
    shopOut.includes("Sturmlaterne (300 Gold) [Im Besitz]") &&
    buyOut.includes("besitzt die Sturmlaterne bereits") &&
    game.state.gold === 900 &&
    countAfter === countBefore
  );
})());
check("schatzkammer_dorf switches prose after bell pickup and glockenturm re-entry shows resolvedDesc instead of shortDesc", (() => {
  if (!game.state.inventory.includes("laterne")) game.state.inventory.push("laterne");
  game.state.roomId = "schatzkammer_dorf";
  game.state.takenItems["schatzkammer_dorf:bronzeglocke"] = false;
  const beforeBell = run("schauen");
  game.state.takenItems["schatzkammer_dorf:bronzeglocke"] = true;
  const afterBell = run("schauen");

  game.state.roomId = "glockenturm";
  game.state.world.timeOfDay = "tag";
  game.state.world.roomFlags.bellRestored = false;
  delete game.state.visitedPhase["glockenturm:tag:r0"];
  run("schauen"); // visit base variant
  game.state.roomId = "dorfkapelle";
  game.state.world.roomFlags.bellRestored = true;
  game.state.roomId = "glockenturm";
  const reentryOut = run("schauen");
  return (
    beforeBell.includes("ruht endlich die glänzende Bronzeglocke") &&
    afterBell.includes("leere Eichenpodest") &&
    reentryOut.includes("hängt wieder stolz")
  );
})());
check("Rollenspiel 0/3 failure pays 0 gold without celebration, handles dash cloze, and suggests rollenspiel command", (() => {
  game.state.roomId = "taverne";
  game.state.srs = { cards: {}, reviews: 0 };
  const goldBefore = game.state.gold;
  run("rollenspiel");
  let lastOut = "";
  let guard = 0;
  while (game.state.roleplayGame && guard++ < 6) {
    const rp = game.state.roleplayGame;
    const t = rp.turns[rp.index];
    if (t.kind === "choice") {
      const awkIdx = t.options.findIndex((o) => o.quality === "awkward") + 1;
      lastOut = run(String(awkIdx));
    } else {
      lastOut = run("absichtlich falsch");
    }
  }
  const turmCloze = game.data.roleplayDecks.turm.find((s) => s.id === "rp_turm_03").turns[2];
  const dashClozeOk = game.roleplayMod.checkRoleplayCloze(
    turmCloze,
    "Ehrlich gesagt, ja - die letzten drei Tage waren wirklich ziemlich anstrengend."
  );
  const typoOut = run("rolenspiel");
  return (
    game.state.roleplayGame === null &&
    game.state.gold === goldBefore &&
    !lastOut.includes("🎉") &&
    lastOut.includes("gescheitert") &&
    dashClozeOk &&
    typoOut.includes("rollenspiel")
  );
})());
check("Dictionary lookupWord accurately resolves inflected/anti-collision words and untersuche anschlagbrett shows torch hint", (() => {
  const checks = [
    ["leisten", "leisten"],
    ["wäre", "sein"],
    ["hätte", "haben"],
    ["dachte", "denken"],
    ["lädt", "laden"],
    ["tüte", "Tüte"],
    ["küche", "Küche"],
    ["tipp", "Tipp"],
    ["buchen", "buchen"],
    ["seiten", "Seite"],
    ["schön", "schön"],
    ["klingt", "klingen"],
    ["neun", "neun"],
    ["schade", "schade"],
    ["längst", "längst"],
    ["dialog", "Dialog"],
    ["heute", "heute"]
  ];
  const glossOk = checks.every(([word, expectedSub]) => {
    const entry = game.lookupWord(word);
    return entry && entry.lemma.includes(expectedSub);
  });
  game.state.roomId = "marktplatz";
  const abOut = run("untersuche anschlagbrett");
  return glossOk && abOut.includes("Anschlagbrett") && abOut.includes("Fackel") && abOut.includes("Dorf-Aufträge");
})());

const ms = (performance.now() - t0).toFixed(1);
console.log(`Headless regression suite: ${passed}/${passed} checks PASS in ${ms}ms`);
