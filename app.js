"use strict";

const STORAGE_KEY = "daily-water-intake";
const GLASS_OUNCES = 8;
const MAX_OUNCES = 2147483647;
const VISUAL_REFERENCE_OUNCES = 64;
const MILLILITERS_PER_OUNCE = 29.5735;

const amountElement = document.getElementById("amount");
const amountMlElement = document.getElementById("amount-ml");
const dateElement = document.getElementById("today-date");
const glassWater = document.getElementById("glass-water");
const messageElement = document.getElementById("water-message");
const saveNote = document.getElementById("save-note");
const retryButton = document.getElementById("retry");
const decrementButton = document.getElementById("decrement");
const incrementButton = document.getElementById("increment");
const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("daily-water-updates") : null;

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

let currentDate = localDateKey(new Date());
let ounces = 0;
let loaded = false;
let busy = false;
let refreshPending = false;

function setStatus(message, isError = false) {
  saveNote.textContent = message;
  saveNote.classList.toggle("is-error", isError);
  retryButton.hidden = !isError;
}

function render() {
  dateElement.dateTime = currentDate;
  const [year, month, day] = currentDate.split("-").map(Number);
  dateElement.textContent = new Date(year, month - 1, day).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  amountElement.textContent = loaded ? ounces.toLocaleString() : "—";
  amountMlElement.textContent = loaded ? Math.round(ounces * MILLILITERS_PER_OUNCE).toLocaleString() : "—";
  glassWater.style.height = `${loaded ? Math.min(ounces / VISUAL_REFERENCE_OUNCES, 1) * 100 : 0}%`;
  decrementButton.disabled = busy || !loaded || ounces === 0;
  incrementButton.disabled = busy || !loaded || ounces > MAX_OUNCES - GLASS_OUNCES;
  messageElement.textContent = !loaded ? "Connect to see today’s total." : ounces === 0 ? "Your first glass is waiting." : "Every glass counts.";
}

async function api(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`Request failed (${response.status}).`);
  return response.json();
}

function legacyTotal(date) {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  const saved = JSON.parse(raw);
  if (saved && saved.date === date && Number.isInteger(saved.ounces) && saved.ounces >= 0 && saved.ounces <= MAX_OUNCES) return saved.ounces;
  return null;
}

function finishRequest() {
  busy = false;
  render();
  if (refreshPending || localDateKey(new Date()) !== currentDate) {
    refreshPending = false;
    void loadToday();
  }
}

async function loadToday() {
  if (busy) {
    refreshPending = true;
    return;
  }
  busy = true;
  loaded = false;
  currentDate = localDateKey(new Date());
  setStatus("Connecting to the database…");
  render();
  try {
    let result = await api(`/api/intake?date=${encodeURIComponent(currentDate)}`);
    if (!result.exists) {
      let legacy;
      try {
        legacy = legacyTotal(currentDate);
      } catch (error) {
        console.error("Could not read the previous browser-saved total:", error);
        throw new Error("Could not read the previous browser-saved total.");
      }
      if (legacy !== null) {
        result = await api("/api/intake/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date: currentDate, ounces: legacy })
        });
      }
    }
    ounces = result.ounces;
    loaded = true;
    setStatus("Saved in PostgreSQL for today");
  } catch (error) {
    console.error("Could not load today's water total:", error);
    setStatus(`${error.message} Check the database connection and retry.`, true);
  } finally {
    finishRequest();
  }
}

async function adjustWater(change) {
  if (busy || !loaded) return;
  if (localDateKey(new Date()) !== currentDate) {
    await loadToday();
    if (!loaded || busy) return;
  }
  busy = true;
  setStatus("Saving…");
  render();
  try {
    const result = await api("/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: currentDate, change })
    });
    ounces = result.ounces;
    setStatus("Saved in PostgreSQL for today");
    if (channel) channel.postMessage({ date: currentDate });
  } catch (error) {
    console.error("Could not save today's water total:", error);
    loaded = false;
    setStatus("Could not confirm the save. Check the database connection and retry.", true);
  } finally {
    finishRequest();
  }
}

incrementButton.addEventListener("click", () => void adjustWater(GLASS_OUNCES));
decrementButton.addEventListener("click", () => void adjustWater(-GLASS_OUNCES));
retryButton.addEventListener("click", () => void loadToday());
window.addEventListener("focus", () => void loadToday());
if (channel) channel.addEventListener("message", () => void loadToday());
setInterval(() => {
  if (localDateKey(new Date()) !== currentDate) void loadToday();
}, 60_000);

void loadToday();
