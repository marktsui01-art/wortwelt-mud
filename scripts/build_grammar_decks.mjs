#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ORIGINAL_BANKS } from "./grammar_banks/originals.mjs";
import { DORF_BANK } from "./grammar_banks/dorf.mjs";
import { MINE_BANK } from "./grammar_banks/mine.mjs";
import { TURM_BANK } from "./grammar_banks/turm.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_PATH = path.join(ROOT_DIR, "data", "grammar_decks.json");

const EXPECTED_COUNTS = { dorf: 240, mine: 240, turm: 160 };

function normalizePrompt(prompt) {
  return String(prompt || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function buildZone(zoneId, tuples) {
  return tuples.map((tuple, idx) => {
    if (!Array.isArray(tuple) || tuple.length !== 5) {
      throw new Error(`Invalid tuple at ${zoneId}[${idx}]`);
    }
    const [topic, prompt, options, answerIdx, explain] = tuple;
    if (!Array.isArray(options) || options.length !== 3) {
      throw new Error(`Expected 3 options at ${zoneId}[${idx}]`);
    }
    if (typeof answerIdx !== "number" || answerIdx < 0 || answerIdx > 2) {
      throw new Error(`Invalid answerIdx at ${zoneId}[${idx}]: ${answerIdx}`);
    }
    const id = `${zoneId}_g${String(idx + 1).padStart(3, "0")}`;
    return {
      id,
      topic: String(topic),
      prompt: String(prompt),
      options: options.map(String),
      answer: String(options[answerIdx]),
      explain: String(explain)
    };
  });
}

const decks = {
  dorf: buildZone("dorf", [...ORIGINAL_BANKS.dorf, ...DORF_BANK]),
  mine: buildZone("mine", [...ORIGINAL_BANKS.mine, ...MINE_BANK]),
  turm: buildZone("turm", [...ORIGINAL_BANKS.turm, ...TURM_BANK])
};

const errors = [];
const seenIds = new Set();
const seenPrompts = new Set();

const SAME_CASE_ARTICLE_PAIRS = [
  ["der", "ein"],
  ["den", "einen"],
  ["dem", "einem"],
  ["die", "eine"],
  ["das", "ein"]
];

for (const [zoneId, list] of Object.entries(decks)) {
  if (list.length !== EXPECTED_COUNTS[zoneId]) {
    errors.push(`Zone ${zoneId} count ${list.length} !== expected ${EXPECTED_COUNTS[zoneId]}`);
  }
  for (const q of list) {
    for (const f of ["id", "topic", "prompt", "answer", "explain"]) {
      if (!q[f] || typeof q[f] !== "string" || !q[f].trim()) {
        errors.push(`Missing/empty field ${f} on ${q.id}`);
      }
    }
    if (!q.prompt.includes("___")) {
      errors.push(`Prompt missing blank ___ on ${q.id}: ${q.prompt}`);
    }
    const blankCount = (q.prompt.match(/___/g) || []).length;
    if (blankCount >= 2 && q.options.some((o) => !o.includes("..."))) {
      errors.push(`Multi-blank prompt on ${q.id} expects options with "...": ${q.prompt}`);
    }
    if (seenIds.has(q.id)) errors.push(`Duplicate id: ${q.id}`);
    seenIds.add(q.id);

    const norm = normalizePrompt(q.prompt);
    if (seenPrompts.has(norm)) errors.push(`Duplicate prompt on ${q.id}: ${q.prompt}`);
    seenPrompts.add(norm);

    const optLow = q.options.map((o) => o.trim().toLowerCase());
    if (new Set(optLow).size !== 3) {
      errors.push(`Duplicate options on ${q.id}: ${JSON.stringify(q.options)}`);
    }
    if (!q.options.includes(q.answer)) {
      errors.push(`Answer not in options on ${q.id}`);
    }
    if (optLow.includes("backt") && optLow.includes("bäckt")) {
      errors.push(`Ambiguous backt/bäckt pair on ${q.id}`);
    }
    if (!/bestimmt|unbestimmt/i.test(q.prompt)) {
      for (const [a, b] of SAME_CASE_ARTICLE_PAIRS) {
        if (optLow.includes(a) && optLow.includes(b)) {
          errors.push(`Ambiguous def/indef article pair (${a}/${b}) on ${q.id}: ${q.prompt}`);
        }
      }
    }
  }
}

if (errors.length) {
  console.error("Grammar deck build errors:\n" + errors.join("\n"));
  process.exit(1);
}

fs.writeFileSync(OUT_PATH, JSON.stringify(decks, null, 2) + "\n", "utf8");
console.log(
  `Built grammar_decks.json: dorf=${decks.dorf.length}, mine=${decks.mine.length}, turm=${decks.turm.length} (total=${seenIds.size})`
);
