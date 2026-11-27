import { state, data } from "./state.js";

const TELEMETRY_KEY = "wortwelt_mud_v2_telemetry";
const MAX_LOCAL_EVENTS = 1000;
const FLUSH_INTERVAL_MS = 1500;

const sessionId =
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);

let localEvents = [];
let pendingBatch = [];
let serverEnabled = typeof window !== "undefined";
let flushTimer = null;

try {
  if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    const saved = window.localStorage.getItem(TELEMETRY_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) localEvents = parsed.slice(-MAX_LOCAL_EVENTS);
    }
  }
} catch {
  localEvents = [];
}

function persistLocal() {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") return;
  try {
    window.localStorage.setItem(TELEMETRY_KEY, JSON.stringify(localEvents.slice(-MAX_LOCAL_EVENTS)));
  } catch {
    // ignore storage quota errors
  }
}

export async function flushTelemetry() {
  if (!serverEnabled || !pendingBatch.length) return;
  const batch = pendingBatch.splice(0, pendingBatch.length);
  try {
    const res = await fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch })
    });
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      serverEnabled = false;
    } else if (!res.ok) {
      pendingBatch.unshift(...batch);
    }
  } catch {
    // Plain static server or offline — disable HTTP push silently
    serverEnabled = false;
  }
}

function scheduleFlush() {
  if (!serverEnabled || flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushTelemetry();
  }, FLUSH_INTERVAL_MS);
}

export function track(type, payload = {}) {
  const room = data.rooms?.[state.roomId];
  const evt = {
    ts: new Date().toISOString(),
    sessionId,
    roomId: state.roomId,
    zone: room?.zone || "unknown",
    timeOfDay: state.world?.timeOfDay || "tag",
    dayCount: state.world?.dayCount || 1,
    level: state.level,
    gold: state.gold,
    hp: state.hp,
    type,
    data: payload
  };
  localEvents.push(evt);
  if (localEvents.length > MAX_LOCAL_EVENTS) {
    localEvents = localEvents.slice(-MAX_LOCAL_EVENTS);
  }
  persistLocal();

  if (serverEnabled) {
    pendingBatch.push(evt);
    if (pendingBatch.length >= 10) {
      flushTelemetry();
    } else {
      scheduleFlush();
    }
  }
  return evt;
}

export function exportTelemetryJsonl() {
  if (!localEvents.length) return null;
  return localEvents.map((e) => JSON.stringify(e)).join("\n") + "\n";
}

export function clearTelemetry() {
  localEvents = [];
  pendingBatch = [];
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") return;
  try {
    window.localStorage.removeItem(TELEMETRY_KEY);
  } catch {
    // ignore
  }
}

export function getTelemetryEvents() {
  return [...localEvents];
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (!serverEnabled || !pendingBatch.length || !navigator.sendBeacon) return;
    const batch = pendingBatch.splice(0, pendingBatch.length);
    navigator.sendBeacon(
      "/api/telemetry",
      new Blob([JSON.stringify({ events: batch })], { type: "application/json" })
    );
  });
  window.__wortweltTelemetry = {
    sessionId,
    getEvents: getTelemetryEvents,
    flush: flushTelemetry,
    exportJsonl: exportTelemetryJsonl,
    clear: clearTelemetry
  };
}
