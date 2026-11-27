import { initGame } from "./headless_loader.mjs";

const { data, uiMod } = initGame();
const { zones, rooms, items, enemies, companions, npcs, grammarDecks, dictionary } = data;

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

for (const [zoneId, qs] of Object.entries(grammarDecks)) {
  qs.forEach((q, idx) => {
    if (!q.options.includes(q.answer)) {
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
  "lukas","mira","otto","clara","konrad","anneliese","jonas","bram","helena","greta","anton","marta","heinrich","fritz","helga","stefan"
]);

const missing = new Map();
let totalContent = 0;
let hitContent = 0;

const scan = (txt) => {
  for (const w of String(txt || "").match(/[A-Za-zÄÖÜäöüß]+/g) || []) {
    const low = w.toLowerCase();
    if (stopWords.has(low) || low.length < 3) continue;
    totalContent++;
    if (uiMod.lookupWord(low)) hitContent++;
    else missing.set(low, (missing.get(low) || 0) + 1);
  }
};

for (const r of Object.values(rooms)) {
  if (["dorf", "dorf_gewoelbe", "mine"].includes(r.zone)) {
    scan(r.name);
    scan(r.desc);
    scan(r.nightDesc);
    scan(r.shortDesc);
    for (const ex of Object.values({ ...(r.examine || {}), ...(r.nightExamine || {}) })) {
      scan(ex.label);
      scan(ex.text);
    }
  }
}
for (const e of Object.values(enemies)) {
  if (["dorf", "dorf_gewoelbe", "mine"].includes(e.zone)) {
    scan(e.name);
    for (const t of e.telegraphs || []) {
      scan(t.warn);
      scan(t.hitText);
    }
  }
}
for (const n of Object.values(npcs)) {
  scan(n.greeting);
  if (n.quest) {
    scan(n.quest.offerText);
    scan(n.quest.completeText);
  }
}

const coverage = (hitContent / totalContent) * 100;
console.log("Zone rooms:", zoneCounts, `| Total: ${Object.keys(rooms).length}`);
console.log("Grammar decks:", Object.fromEntries(Object.entries(grammarDecks).map(([k, v]) => [k, v.length])));
console.log(`Dictionary entries: ${Object.keys(dictionary).length} | Dorf+Gewölbe+Mine coverage: ${hitContent}/${totalContent} (${coverage.toFixed(1)}%)`);
if (missing.size) {
  console.log("Top missing tokens:", [...missing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15));
}

if (coverage < 95) errors.push(`Content coverage too low: ${coverage.toFixed(1)}%`);
if (errors.length) {
  console.error("Validation errors:", errors);
  process.exit(1);
}
console.log("World validation: PASS");
