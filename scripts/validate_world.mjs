import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initGame } from "./headless_loader.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { data, stateMod, uiMod, roleplayMod } = initGame();
const validFlags = new Set(Object.keys(stateMod.createDefaultRoomFlags()));
const { zones, rooms, items, enemies, companions, npcs, grammarDecks, typingDecks, roleplayDecks, dictionary } = data;

const errors = [];
const opp = { n: "s", s: "n", o: "w", w: "o", u: "h", h: "u" };
const delta = { n: [0, -1], s: [0, 1], o: [1, 0], w: [-1, 0] };

const zoneCounts = {};
const coordsByZone = {};
const mapCodesByZone = {};

for (const [id, it] of Object.entries(items)) {
  if (!["soulbound", "tradeable", "unlock"].includes(it.bind)) {
    errors.push(`Item ${id} missing valid bind (${it.bind})`);
  }
  if (!["m", "f", "n"].includes(it.gender)) {
    errors.push(`Item ${id} missing valid gender (${it.gender})`);
  }
}

for (const [id, en] of Object.entries(enemies)) {
  if (typeof en.windupMult !== "number" || en.windupMult <= 0) {
    errors.push(`Enemy ${id} missing valid windupMult (${en.windupMult})`);
  }
  if (typeof en.targetLevel !== "number" || en.targetLevel < 1) {
    errors.push(`Enemy ${id} missing valid targetLevel (${en.targetLevel})`);
  }
  if (!["passive", "territorial", "aggressive"].includes(en.aggro)) {
    errors.push(`Enemy ${id} missing valid aggro (${en.aggro})`);
  }
}

for (const [id, r] of Object.entries(rooms)) {
  if (r.id !== id) errors.push(`Room key mismatch: ${id} vs ${r.id}`);
  if (!zones[r.zone]) errors.push(`Unknown zone ${r.zone} in room ${id}`);
  zoneCounts[r.zone] = (zoneCounts[r.zone] || 0) + 1;

  coordsByZone[r.zone] ??= new Set();
  const ck = `${r.x},${r.y}`;
  if (coordsByZone[r.zone].has(ck)) errors.push(`Duplicate coord ${ck} in zone ${r.zone} (room ${id})`);
  coordsByZone[r.zone].add(ck);

  mapCodesByZone[r.zone] ??= new Set();
  if (!r.mapCode) errors.push(`Missing mapCode on ${id}`);
  else if (mapCodesByZone[r.zone].has(r.mapCode)) errors.push(`Duplicate mapCode ${r.mapCode} in zone ${r.zone}`);
  mapCodesByZone[r.zone].add(r.mapCode);

  for (const [dir, targetId] of Object.entries(r.exits || {})) {
    const t = rooms[targetId];
    if (!t) {
      errors.push(`Broken exit ${id}.${dir} -> ${targetId}`);
      continue;
    }
    const back = t.exits?.[opp[dir]] || t.lockedExits?.[opp[dir]]?.target;
    if (back !== id && id !== "schatzkammer_dorf") {
      errors.push(`Non-bidirectional exit: ${id}.${dir} -> ${targetId} (back=${back})`);
    }
    if (r.zone === t.zone && delta[dir]) {
      const [dx, dy] = delta[dir];
      if (t.x !== r.x + dx || t.y !== r.y + dy) {
        errors.push(`Grid mismatch: ${id}(${r.x},${r.y}) --${dir}--> ${targetId}(${t.x},${t.y})`);
      }
    }
  }

  for (const [dir, info] of Object.entries(r.lockedExits || {})) {
    if (!rooms[info.target]) errors.push(`Broken lockedExit ${id}.${dir} -> ${info.target}`);
  }

  for (const it of r.items || []) if (!items[it]) errors.push(`Unknown room item ${it} in ${id}`);
  for (const it of r.shop || []) if (!items[it]) errors.push(`Unknown shop item ${it} in ${id}`);
  if (r.enemy && !enemies[r.enemy]) errors.push(`Unknown enemy ${r.enemy} in ${id}`);
  if (r.nightEnemy && !enemies[r.nightEnemy]) errors.push(`Unknown nightEnemy ${r.nightEnemy} in ${id}`);
  if (r.trainer && !grammarDecks[r.trainer]) errors.push(`Unknown trainer deck ${r.trainer} in ${id}`);
  if (r.typingStation && !typingDecks?.[r.typingStation]) errors.push(`Unknown typing deck ${r.typingStation} in ${id}`);
  if (r.roleplayStation && !roleplayDecks?.[r.roleplayStation]) errors.push(`Unknown roleplay deck ${r.roleplayStation} in ${id}`);
  for (const npcId of [...(r.npcs || []), ...(r.nightNpcs || [])]) {
    if (!npcs[npcId] && !companions[npcId]) errors.push(`Unknown NPC ${npcId} in ${id}`);
  }
  if (r.chest) {
    if (r.chest.requireItem && !items[r.chest.requireItem]) errors.push(`Unknown chest key ${r.chest.requireItem}`);
    for (const it of r.chest.items || []) if (!items[it]) errors.push(`Unknown chest reward ${it}`);
  }
}

for (const npc of Object.values(npcs)) {
  const q = npc.quest;
  if (q) {
    if (q.requireItem && !items[q.requireItem]) errors.push(`Quest ${q.id} unknown requireItem ${q.requireItem}`);
    for (const it of q.rewardItems || []) if (!items[it]) errors.push(`Quest ${q.id} unknown rewardItem ${it}`);
  }
}

for (const [id, comp] of Object.entries(companions)) {
  for (const rId of Object.keys(comp.roomBanter || {})) {
    if (!rooms[rId]) errors.push(`Companion ${id} banter unknown room ${rId}`);
  }
  for (const rId of Object.keys(comp.clues || {})) {
    if (!rooms[rId]) errors.push(`Companion ${id} clue unknown room ${rId}`);
  }
}

const seenGrammarIds = new Set();
const seenGrammarPrompts = new Set();
for (const [zoneId, qs] of Object.entries(grammarDecks)) {
  qs.forEach((q, idx) => {
    for (const f of ["id", "topic", "prompt", "answer", "explain"]) {
      if (!q[f] || typeof q[f] !== "string" || !q[f].trim()) {
        errors.push(`Deck ${zoneId}[${idx}] missing ${f}`);
      }
    }
    if (q.id) {
      if (seenGrammarIds.has(q.id)) errors.push(`Duplicate grammar id ${q.id}`);
      seenGrammarIds.add(q.id);
    }
    if (q.prompt) {
      const norm = q.prompt.toLowerCase().replace(/\s+/g, " ").trim();
      if (seenGrammarPrompts.has(norm)) errors.push(`Duplicate grammar prompt on ${q.id || zoneId + "[" + idx + "]"}`);
      seenGrammarPrompts.add(norm);
    }
    if (!Array.isArray(q.options) || q.options.length !== 3 || new Set(q.options.map((o) => String(o).trim().toLowerCase())).size !== 3) {
      errors.push(`Deck ${zoneId}[${idx}] must have 3 unique options`);
    }
    if (!q.options?.includes(q.answer)) {
      errors.push(`Deck ${zoneId}[${idx}] answer "${q.answer}" not in options`);
    }
  });
}

const stopWords = new Set([
  "der","die","das","den","dem","des","ein","eine","einen","einem","einer","eines",
  "und","oder","aber","denn","doch","sondern","wenn","dass","ob","als","wie","wo","was","wer",
  "in","im","an","am","auf","aus","bei","beim","mit","nach","von","vom","vor","zu","zum","zur","für","über","unter","zwischen","gegen","durch","ohne","um","hinter","neben",
  "ich","du","er","sie","es","wir","ihr","mich","dich","sich","uns","euch","mir","dir","ihm","ihnen",
  "mein","meine","meinen","meinem","meiner","dein","deine","deinen","deinem","deiner","sein","seine","seinen","seinem",
  "ist","sind","bist","bin","war","waren","wird","werden","hat","haben","hast","kann","kannst","muss","musst","müssen","soll","sollst","darf","will",
  "hier","dort","da","noch","schon","sehr","so","nur","auch","nicht","kein","keine","keinen","ja","nein",
  "mal","ganz","mehr","viel","viele","alle","alles","etwas","nichts","man","jeder","jede","jedes","dieser","diese","dieses","diesen","diesem",
  "hin","her","ab","weiter","heute","früher","jetzt","gleich","sofort","immer","nie","oft","gut","besser","uhr",
  "mud","wortwelt","anki","json","jsonl","tsv","atk","slot","wpm"
]);

const missing = new Map();
const allMissing = new Map();
let totalContent = 0;
let hitContent = 0;
let totalAll = 0;
let hitAll = 0;

const scanTokens = (txt, isCore = false) => {
  for (const w of String(txt || "").match(/[A-Za-zÄÖÜäöüßÉé]+/g) || []) {
    const low = w.toLowerCase();
    if (stopWords.has(low) || low.length < 3) continue;
    const ok = !!uiMod.lookupWord(low);
    totalAll++;
    if (ok) hitAll++;
    else allMissing.set(low, (allMissing.get(low) || 0) + 1);
    if (isCore) {
      totalContent++;
      if (ok) hitContent++;
      else missing.set(low, (missing.get(low) || 0) + 1);
    }
  }
};

for (const r of Object.values(rooms)) {
  const isCore = ["dorf", "dorf_gewoelbe", "mine"].includes(r.zone);
  scanTokens(r.name, isCore);
  scanTokens(r.desc, isCore);
  const rdList = Array.isArray(r.resolvedDesc) ? r.resolvedDesc : r.resolvedDesc ? [r.resolvedDesc] : [];
  for (const rd of rdList) {
    if (!rd || typeof rd.text !== "string" || !rd.text.trim()) {
      errors.push(`Room ${id} resolvedDesc missing text`);
      continue;
    }
    if (!rd.flag && !rd.takenItem && !rd.defeatedEnemy) {
      errors.push(`Room ${id} resolvedDesc missing condition (flag/takenItem/defeatedEnemy)`);
    }
    if (rd.flag && !validFlags.has(rd.flag)) errors.push(`Room ${id} resolvedDesc unknown flag ${rd.flag}`);
    if (rd.takenItem) {
      const [tiRoom, tiItem] = String(rd.takenItem).split(":");
      if (!rooms[tiRoom] || !items[tiItem]) errors.push(`Room ${id} resolvedDesc invalid takenItem ${rd.takenItem}`);
    }
    if (rd.defeatedEnemy && typeof rd.defeatedEnemy !== "boolean" && !enemies[rd.defeatedEnemy]) {
      errors.push(`Room ${id} resolvedDesc unknown enemy ${rd.defeatedEnemy}`);
    }
    scanTokens(rd.text, isCore);
    scanTokens(rd.nightText, isCore);
    scanTokens(rd.nightClearedText, isCore);
  }
  scanTokens(r.nightDesc, isCore);
  scanTokens(r.shortDesc, isCore);
  for (const ex of Object.values({ ...(r.examine || {}), ...(r.nightExamine || {}) })) {
    scanTokens(ex.label, isCore);
    scanTokens(ex.text, isCore);
    scanTokens(ex.grantText, isCore);
    if (ex.resolvedText) {
      const rt = ex.resolvedText;
      if (typeof rt.text !== "string" || !rt.text.trim()) errors.push(`Room ${id} examine resolvedText missing text`);
      if (!rt.flag && !rt.takenItem && !rt.defeatedRoom) errors.push(`Room ${id} examine resolvedText missing condition`);
      if (rt.flag && !validFlags.has(rt.flag)) errors.push(`Room ${id} examine resolvedText unknown flag ${rt.flag}`);
      if (rt.takenItem) {
        const [tiRoom, tiItem] = String(rt.takenItem).split(":");
        if (!rooms[tiRoom] || !items[tiItem]) errors.push(`Room ${id} examine resolvedText invalid takenItem ${rt.takenItem}`);
      }
      if (rt.defeatedRoom && !rooms[rt.defeatedRoom]) errors.push(`Room ${id} examine resolvedText unknown defeatedRoom ${rt.defeatedRoom}`);
      scanTokens(rt.text, isCore);
    }
  }
  for (const le of Object.values(r.lockedExits || {})) scanTokens(le.desc, false);
  for (const sw of [r.lever, r.barrelSwitch, r.gateSwitch, r.trackSwitch]) {
    if (sw?.text) scanTokens(sw.text, false);
  }
  if (r.chest) {
    scanTokens(r.chest.label, false);
    scanTokens(r.chest.openText, false);
  }
}
for (const e of Object.values(enemies)) {
  const isCore = ["dorf", "dorf_gewoelbe", "mine"].includes(e.zone);
  scanTokens(e.name, isCore);
  if (e.aggroText) scanTokens(e.aggroText, isCore);
  for (const t of e.telegraphs || []) {
    scanTokens(t.warn, isCore);
    scanTokens(t.hitText, isCore);
  }
}
for (const [npcId, n] of Object.entries(npcs)) {
  scanTokens(n.greeting, true);
  for (const val of Object.values(n.topics || {})) scanTokens(val, false);
  for (const [topicKey, rt] of Object.entries(n.resolvedTopics || {})) {
    if (!n.topics?.[topicKey]) errors.push(`NPC ${npcId} resolvedTopics unknown key ${topicKey}`);
    if (!rt || typeof rt.text !== "string" || !rt.text.trim()) errors.push(`NPC ${npcId} resolvedTopics.${topicKey} missing text`);
    if (!rt?.flag && !rt?.defeatedRoom) errors.push(`NPC ${npcId} resolvedTopics.${topicKey} missing condition`);
    if (rt?.flag && !validFlags.has(rt.flag)) errors.push(`NPC ${npcId} resolvedTopics.${topicKey} unknown flag ${rt.flag}`);
    if (rt?.defeatedRoom && !rooms[rt.defeatedRoom]) errors.push(`NPC ${npcId} resolvedTopics.${topicKey} unknown defeatedRoom ${rt.defeatedRoom}`);
    scanTokens(rt?.text, false);
  }
  if (n.quest) {
    scanTokens(n.quest.offerText, true);
    scanTokens(n.quest.completeText, true);
    scanTokens(n.quest.title, false);
    scanTokens(n.quest.summary, false);
    scanTokens(n.quest.preCollectedIntro, false);
    scanTokens(n.quest.reminderText, false);
    scanTokens(n.quest.afterText, false);
  }
}
for (const c of Object.values(companions)) {
  scanTokens(c.role, false);
  scanTokens(c.introText, false);
  scanTokens(c.recruitText, false);
  if (c.unlockFavor) {
    scanTokens(c.unlockFavor.promptText, false);
    scanTokens(c.unlockFavor.acceptText, false);
  }
  scanTokens(c.order?.echo, false);
  scanTokens(c.order?.result, false);
  for (const s of Object.values(c.stances || {})) scanTokens(s, false);
  scanTokens(c.lowHpPrompt, false);
  for (const b of Object.values(c.roomBanter || {})) {
    scanTokens(typeof b === "string" ? b : b?.text, false);
  }
  for (const cl of Object.values(c.clues || {})) {
    scanTokens(cl.label, false);
    scanTokens(cl.answer, false);
  }
}
for (const it of Object.values(items)) {
  scanTokens(it.name, false);
  scanTokens(it.style, false);
  scanTokens(it.desc, false);
  for (const ab of it.abilities || []) scanTokens(ab.desc, false);
}

// Scan hardcoded player-facing German strings in src/
const srcTextClean = (raw) =>
  raw
    .replace(/\$\{[^}]*\}/g, " ")
    .replace(/`[^`]+`/g, " ")
    .replace(/\\n/g, " ");
for (const srcFile of ["src/bounty.js", "src/combat.js", "src/parser.js", "src/minigame.js", "src/typing_game.js", "src/roleplay_game.js", "src/main.js"]) {
  const src = fs.readFileSync(path.join(ROOT_DIR, srcFile), "utf8");
  for (const m of src.matchAll(/\blog\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    scanTokens(srcTextClean(m[2]), false);
  }
  if (srcFile === "src/bounty.js") {
    for (const m of src.matchAll(/(?:title|desc|where|when|archetype):\s*"([^"]+)"/g)) {
      scanTokens(m[1], false);
    }
  }
}

const REQUIRED_USER_GLOSS_WORDS = [
  "verlierst", "fortsetzen", "speicherstände", "eingenistet", "schicht", "aktiv",
  "los", "darüber", "begleite", "nachlässt", "gib", "anneliese",
  "waffenfähigkeiten", "begleiterbefehl", "lücke", "exportieren", "spielstand", "bricht"
];
for (const word of REQUIRED_USER_GLOSS_WORDS) {
  if (!uiMod.lookupWord(word)) {
    errors.push(`Missing required user-telemetry gloss word: "${word}"`);
  }
}

const seenTypingIds = new Set();
for (const [zoneId, entries] of Object.entries(typingDecks || {})) {
  if (!zones[zoneId]) errors.push(`Typing deck unknown zone ${zoneId}`);
  const seenIds = seenTypingIds;
  entries.forEach((entry, idx) => {
    for (const field of ["id", "text", "en", "cefr", "topic"]) {
      if (!entry[field] || typeof entry[field] !== "string") {
        errors.push(`Typing deck ${zoneId}[${idx}] missing ${field}`);
      }
    }
    if (entry.id) {
      if (seenIds.has(entry.id)) errors.push(`Duplicate typing phrase id ${entry.id}`);
      seenIds.add(entry.id);
    }
    scanTokens(entry.text, zoneId === "dorf" || zoneId === "mine");
  });
}

const seenRpIds = new Set();
for (const [zoneId, scenarios] of Object.entries(roleplayDecks || {})) {
  if (!zones[zoneId]) errors.push(`Roleplay deck unknown zone ${zoneId}`);
  const isRpCore = zoneId === "dorf" || zoneId === "mine";
  scenarios.forEach((sc, idx) => {
    for (const f of ["id", "title", "npcName", "cefr", "topic", "setting"]) {
      if (!sc[f] || typeof sc[f] !== "string") errors.push(`Roleplay ${zoneId}[${idx}] missing ${f}`);
    }
    if (sc.id) {
      if (seenRpIds.has(sc.id)) errors.push(`Duplicate roleplay id ${sc.id}`);
      seenRpIds.add(sc.id);
    }
    scanTokens(sc.title, isRpCore);
    scanTokens(sc.setting, isRpCore);
    if (!Array.isArray(sc.turns) || sc.turns.length < 2) {
      errors.push(`Roleplay ${sc.id} needs >=2 turns`);
    } else {
      sc.turns.forEach((t, tidx) => {
        if (t.kind === "choice") {
          if (!Array.isArray(t.options) || t.options.length !== 3) {
            errors.push(`Roleplay ${sc.id} turn ${tidx} needs 3 options`);
          } else {
            if (!t.options.some((o) => o.quality === "best")) {
              errors.push(`Roleplay ${sc.id} turn ${tidx} missing best option`);
            }
            if (!t.options.some((o) => o.quality === "awkward")) {
              errors.push(`Roleplay ${sc.id} turn ${tidx} missing awkward option`);
            }
            t.options.forEach((o, oidx) => {
              if (!["best", "ok", "awkward"].includes(o.quality)) {
                errors.push(`Roleplay ${sc.id} turn ${tidx} option ${oidx} invalid quality ${o.quality}`);
              }
              for (const f of ["text", "reply", "note"]) {
                if (typeof o[f] !== "string" || !o[f].trim()) {
                  errors.push(`Roleplay ${sc.id} turn ${tidx} option ${oidx} missing ${f}`);
                }
              }
              scanTokens(o.text, isRpCore);
              scanTokens(o.reply, isRpCore);
              scanTokens(o.note, isRpCore);
            });
          }
        } else if (t.kind === "cloze") {
          const blanks = String(t.template || "").split("___").length - 1;
          if (blanks !== 1 || !Array.isArray(t.accepted) || !t.accepted.length || !t.displayAnswer) {
            errors.push(`Roleplay ${sc.id} turn ${tidx} invalid cloze turn`);
          } else {
            if (!roleplayMod.checkRoleplayCloze(t, t.displayAnswer)) {
              errors.push(`Roleplay ${sc.id} turn ${tidx} displayAnswer fails checkRoleplayCloze`);
            }
            if (!roleplayMod.checkRoleplayCloze(t, t.template.replace("___", t.displayAnswer))) {
              errors.push(`Roleplay ${sc.id} turn ${tidx} full-sentence displayAnswer fails checkRoleplayCloze`);
            }
          }
          for (const f of ["goodReply", "badReply", "note"]) {
            if (typeof t[f] !== "string" || !t[f].trim()) {
              errors.push(`Roleplay ${sc.id} turn ${tidx} missing ${f}`);
            }
          }
          scanTokens(t.goodReply, isRpCore);
          scanTokens(t.badReply, isRpCore);
          scanTokens(t.note, isRpCore);
        } else {
          errors.push(`Roleplay ${sc.id} turn ${tidx} unknown kind ${t.kind}`);
        }
        scanTokens(t.npcLine, isRpCore);
        scanTokens(t.template, isRpCore);
        scanTokens(t.hint, isRpCore);
      });
    }
  });
}

const coverage = (hitContent / totalContent) * 100;
const allCoverage = (hitAll / totalAll) * 100;
console.log("Zone rooms:", zoneCounts, `| Total: ${Object.keys(rooms).length}`);
console.log("Grammar decks:", Object.fromEntries(Object.entries(grammarDecks).map(([k, v]) => [k, v.length])));
console.log("Typing decks:", Object.fromEntries(Object.entries(typingDecks || {}).map(([k, v]) => [k, v.length])));
console.log("Roleplay decks:", Object.fromEntries(Object.entries(roleplayDecks || {}).map(([k, v]) => [k, v.length])));
console.log(
  `Dictionary entries: ${Object.keys(dictionary).length} | Core coverage: ${hitContent}/${totalContent} (${coverage.toFixed(1)}%) | All-surface coverage: ${hitAll}/${totalAll} (${allCoverage.toFixed(1)}%)`
);
if (allMissing.size) {
  console.log(`All-surface unique missing (${allMissing.size}):`, [...allMissing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40));
}

const checkpointsPath = path.join(ROOT_DIR, "scripts", "checkpoints.json");
if (fs.existsSync(checkpointsPath)) {
  const cps = JSON.parse(fs.readFileSync(checkpointsPath, "utf8"));
  for (const [id, cp] of Object.entries(cps)) {
    const st = cp?.state || {};
    if (!rooms[st.roomId]) errors.push(`Checkpoint ${id} unknown roomId ${st.roomId}`);
    if (st.lastRoomId && !rooms[st.lastRoomId]) errors.push(`Checkpoint ${id} unknown lastRoomId ${st.lastRoomId}`);
    if (st.weaponId && !items[st.weaponId]) errors.push(`Checkpoint ${id} unknown weaponId ${st.weaponId}`);
    for (const w of st.ownedWeapons || []) if (!items[w]) errors.push(`Checkpoint ${id} unknown ownedWeapon ${w}`);
    for (const it of st.inventory || []) if (!items[it]) errors.push(`Checkpoint ${id} unknown item ${it}`);
    if (st.companionId && !companions[st.companionId]) errors.push(`Checkpoint ${id} unknown companion ${st.companionId}`);
  }
}

if (coverage < 98) errors.push(`Core content coverage too low: ${coverage.toFixed(1)}%`);
if (allCoverage < 96) errors.push(`All-surface coverage too low: ${allCoverage.toFixed(1)}%`);
if (errors.length) {
  console.error("Validation errors:", errors);
  process.exit(1);
}
console.log("World validation: PASS");
