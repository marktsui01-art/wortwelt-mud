import { performance } from "node:perf_hooks";
import { withPage } from "/media/documents/2025/gemini_scratch/.agents/skills/browser-scout/scripts/cdp_helper.mjs";

const BASE_URL = process.env.MUD_URL || "http://127.0.0.1:8765";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = performance.now();

const checks = [];
function assert(name, cond, detail = "") {
  checks.push({ name, pass: Boolean(cond), detail });
  console.log(`[${cond ? "PASS" : "FAIL"}] ${name}${detail ? " — " + detail : ""}`);
}

const out = await withPage(async ({ send, on, evaluate, goto, clickVisible }) => {
  const consoleErrors = [];
  const exceptions = [];
  const failedRequests = [];

  await send("Network.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Page.enable");
  await send("Runtime.enable");

  on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error") consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? "").join(" "));
  });
  on("Runtime.exceptionThrown", (p) => {
    exceptions.push(p.exceptionDetails?.text || JSON.stringify(p.exceptionDetails));
  });
  on("Network.responseReceived", (p) => {
    if (p.response.status >= 400 && !p.response.url.includes("favicon.ico")) {
      failedRequests.push(`${p.response.status} ${p.response.url}`);
    }
  });

  async function cmd(text, waitMs = 60) {
    await evaluate(`(() => {
      const input = document.getElementById("cmd-input");
      const form = document.getElementById("cmd-form");
      input.value = ${JSON.stringify(text)};
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    })()`);
    await sleep(waitMs);
  }

  await goto(BASE_URL, 600);
  await evaluate("localStorage.clear()");
  await send("Page.reload", { ignoreCache: true });
  await sleep(900);

  const initSnap = await evaluate(`({
    zone: document.getElementById("zone-badge")?.innerText || "",
    time: document.getElementById("time-badge")?.innerText || "",
    chips: document.querySelectorAll("#action-chips .chip").length,
    mapCells: document.querySelectorAll("#mini-map .map-cell").length
  })`);
  assert("Boot HUD, time badge, chips & mini-map rendered", initSnap.zone.includes("Dorf") && initSnap.time.includes("Tag") && initSnap.chips > 0 && initSnap.mapCells > 0);

  // Move south to Waldrand to scroll Marktplatz off 5x5 mini-map, verify edge hint, then step back to Übungsplatz
  await cmd("s");
  await cmd("s");
  await cmd("s");
  const mapSnap = await evaluate(`({
    cells: document.querySelectorAll("#mini-map .map-cell").length,
    hint: document.querySelector("#mini-map .map-edge-hint")?.innerText || "",
    roomOk: document.getElementById("log")?.innerText.includes("Waldrand")
  })`);
  await cmd("n");
  assert("5x5 mini-map viewport <=25 cells + edge hint", mapSnap.roomOk && mapSnap.cells <= 25 && mapSnap.hint.includes("Weitere Räume"), JSON.stringify(mapSnap));

  // Click-to-gloss updates panel & Vokabelbuch
  const clicked = await clickVisible(`document.querySelectorAll("#log .gloss-word")`, `e.innerText.trim().length >= 4`);
  await sleep(80);
  const glossCount = await evaluate(`Number(document.getElementById("vocab-count")?.innerText || "0")`);
  assert("Click-to-gloss updates Vokabelbuch", clicked && glossCount >= 1, `vocabCount=${glossCount}`);

  // Combat speed knob + Pause-on-Gloss + fast injected timeout
  await evaluate(`(() => {
    const sel = document.getElementById("speed-select");
    sel.value = "fast";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await cmd("angreifen", 80);
  const timerStart = await evaluate(`!document.getElementById("combat-timer")?.classList.contains("hidden")`);
  await clickVisible(`document.querySelectorAll("#log .gloss-word")`, `e.innerText.trim().length >= 4`);
  await sleep(80);
  const pausedLabel = await evaluate(`document.getElementById("combat-timer-label")?.innerText || ""`);
  assert("Combat Speed & Pause-on-Gloss UI active", timerStart && pausedLabel.includes("Pausiert"), pausedLabel);

  await cmd("blocken", 60);
  const timeoutTriggered = await evaluate(`window.__wortweltDebug.tickCombatTimer(25000)`);
  await sleep(60);
  const hasTimeoutLog = await evaluate(`document.getElementById("log")?.innerText.includes("⏱️ Zu langsam!")`);
  assert("Fast-clock timeout triggers Zu langsam UI", timeoutTriggered && hasTimeoutLog);
  await cmd("fliehen", 60);

  // Immersion toggle hides chips cleanly
  await clickVisible(`document.querySelectorAll("#btn-immersion")`, "true");
  await sleep(60);
  const chipsImm = await evaluate(`document.querySelectorAll("#action-chips .chip").length`);
  await clickVisible(`document.querySelectorAll("#btn-immersion")`, "true");
  await sleep(60);
  const chipsBack = await evaluate(`document.querySelectorAll("#action-chips .chip").length`);
  assert("Immersion button toggles action chips", chipsImm === 0 && chipsBack > 0);

  // Save/Continue modal + auto-resume reload
  await evaluate(`document.getElementById("btn-save").click()`);
  await sleep(60);
  await clickVisible(`document.querySelectorAll("#save-slots-list button")`, `e.innerText === "Speichern"`);
  await sleep(60);
  await evaluate(`document.getElementById("btn-save-close").click()`);
  await cmd("n", 60);
  await evaluate(`document.getElementById("btn-save").click()`);
  await sleep(60);
  await clickVisible(`document.querySelectorAll("#save-slots-list button")`, `e.innerText === "Fortsetzen"`);
  await sleep(80);
  await send("Page.reload", { ignoreCache: true });
  await sleep(900);
  const resumeText = await evaluate(`document.getElementById("log")?.innerText || ""`);
  assert("Save modal & reload auto-resume work", resumeText.includes("Spielstand fortgesetzt") && resumeText.includes("Übungsplatz"));

  // T6 TypeRacer UI smoke test at Dorfbücherei
  await cmd("n", 60);
  await cmd("n", 60);
  await cmd("w", 60);
  await cmd("w", 60);
  await cmd("n", 60);
  const hasTypingChip = await evaluate(`Array.from(document.querySelectorAll("#action-chips .chip")).some((c) => c.innerText.includes("Tippen"))`);
  await cmd("tippen", 80);
  const typingOpened = await evaluate(`!document.getElementById("minigame-panel")?.classList.contains("hidden") && !!document.getElementById("typing-input") && document.activeElement?.id === "typing-input"`);
  for (let i = 0; i < 3; i++) {
    await evaluate(`(() => {
      const target = document.getElementById("typing-phrase")?.textContent || "";
      const inp = document.getElementById("typing-input");
      const form = document.getElementById("typing-form");
      inp.value = target
        .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
        .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue");
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    })()`);
    await sleep(60);
  }
  const typingDone = await evaluate(`document.getElementById("minigame-panel")?.classList.contains("hidden") && (document.getElementById("log")?.innerText || "").includes("Schreibrunde abgeschlossen")`);
  assert("TypeRacer UI renders #typing-input & completes 3 phrases cleanly", hasTypingChip && typingOpened && typingDone, `chip=${hasTypingChip}, open=${typingOpened}, done=${typingDone}`);

  // Rollenspiel-Dialog UI smoke test at Taverne (chip + inline click-to-gloss + choice + cloze)
  await cmd("s", 60); // rathaus
  await cmd("o", 60); // taverne
  const hasRpChip = await evaluate(`Array.from(document.querySelectorAll("#action-chips .chip")).some((c) => c.innerText.includes("Rollenspiel"))`);
  await cmd("rollenspiel", 80);
  const rpOpened = await evaluate(`!document.getElementById("minigame-panel")?.classList.contains("hidden") && ((document.querySelectorAll("#minigame-panel .rp-option-btn").length === 3) || !!document.getElementById("roleplay-input"))`);
  const glossBeforeRp = await evaluate(`Number(document.getElementById("vocab-count")?.innerText || "0")`);
  const clickedRpGloss = await clickVisible(`document.querySelectorAll("#minigame-panel .gloss-word")`, `e.innerText.trim().length >= 5 && !e.closest("button")`);
  await sleep(60);
  const rpStillOpen = await evaluate(`!document.getElementById("minigame-panel")?.classList.contains("hidden")`);
  for (let i = 0; i < 4; i++) {
    const done = await evaluate(`document.getElementById("minigame-panel")?.classList.contains("hidden")`);
    if (done) break;
    const isChoice = await evaluate(`document.querySelectorAll("#minigame-panel .rp-option-btn").length > 0`);
    if (isChoice) {
      await clickVisible(`document.querySelectorAll("#minigame-panel .rp-option-btn")`, "true");
    } else {
      await evaluate(`(() => {
        const inp = document.getElementById("roleplay-input");
        const form = document.getElementById("roleplay-form");
        if (inp && form) {
          inp.value = "bitte";
          form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        }
      })()`);
    }
    await sleep(60);
  }
  const rpDone = await evaluate(`document.getElementById("minigame-panel")?.classList.contains("hidden") && (document.getElementById("log")?.innerText || "").includes("Rollenspiel abgeschlossen")`);
  assert("Rollenspiel UI supports glossing, choices & cloze turns to completion", hasRpChip && rpOpened && clickedRpGloss && rpStillOpen && rpDone, `chip=${hasRpChip}, open=${rpOpened}, gloss=${clickedRpGloss}, vocabBefore=${glossBeforeRp}, done=${rpDone}`);

  await evaluate(`window.__wortweltTelemetry.flush()`);
  await sleep(300);

  return { consoleErrors, exceptions, failedRequests };
});

const telSummary = await fetch(`${BASE_URL}/api/telemetry/summary`).then((r) => r.json());
assert("Telemetry ingested by dev_server.py", telSummary.totalEvents > 0, `events=${telSummary.totalEvents}`);
assert("Zero console/runtime/HTTP errors", !out.consoleErrors.length && !out.exceptions.length && !out.failedRequests.length);

const sec = ((performance.now() - t0) / 1000).toFixed(1);
const passedCount = checks.filter((c) => c.pass).length;
console.log(`UI Smoke CDP: ${passedCount}/${checks.length} PASS in ${sec}s`);
if (passedCount !== checks.length) process.exit(1);
