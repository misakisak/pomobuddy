// options.js - MV3-safe (no inline JS allowed)

// Helpers
const el = (id) => document.getElementById(id);
const getStore = (keys) => new Promise((resolve, reject) => {
  chrome.storage.local.get(keys, (result) => {
    if (chrome.runtime.lastError) {
      reject(chrome.runtime.lastError);
    } else {
      resolve(result);
    }
  });
});
const setStore = (obj) => new Promise((resolve, reject) => {
  chrome.storage.local.set(obj, () => {
    if (chrome.runtime.lastError) {
      reject(chrome.runtime.lastError);
    } else {
      resolve();
    }
  });
});
const send = (msg) => new Promise((resolve, reject) => {
  chrome.runtime.sendMessage(msg, (response) => {
    if (chrome.runtime.lastError) {
      reject(chrome.runtime.lastError);
    } else {
      resolve(response);
    }
  });
});

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

function getGeo() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("No geolocation"));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, ts: Date.now() }),
      (err) => reject(err),
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 }
    );
  });
}

async function hydrate() {
  const { settings } = await getStore(["settings"]);
  const s = settings || {};
  document.getElementById("focus").value = s.focusMinutes ?? 25;
  document.getElementById("break").value = s.breakMinutes ?? 5;
  document.getElementById("every").value = s.longBreakEvery ?? 4;
  document.getElementById("long").value = s.longBreakMinutes ?? 15;
  document.getElementById("social").checked = !!s.socialEnabled;
  document.getElementById("name").value = s.displayName || "";
  document.getElementById("backend").value = s.backendUrl || "";
  document.getElementById("displaySyncCode").textContent = s.syncCode || "Not generated yet";
  console.log("Hydrated settings with sync code:", s.syncCode); // Debug log
}

async function save() {
  const s = {
    focusMinutes: clamp(+document.getElementById("focus").value, 1, 120),
    breakMinutes: clamp(+document.getElementById("break").value, 1, 60),
    longBreakEvery: clamp(+document.getElementById("every").value, 0, 10),
    longBreakMinutes: clamp(+document.getElementById("long").value, 1, 60),
    socialEnabled: document.getElementById("social").checked,
    displayName: document.getElementById("name").value.trim(),
    backendUrl: document.getElementById("backend").value.trim(),
  };
  const { settings } = await getStore(["settings"]);
  const merged = { ...(settings || {}), ...s };
  await setStore({ settings: merged });

  // Update location if social is enabled
  if (merged.socialEnabled) {
    const geoStatus = document.getElementById("geoStatus");
    geoStatus.textContent = "Requesting location permission…";
    try {
      const loc = await getGeo();
      console.log("Location set:", loc);
      await setStore({ latestLocation: loc });
      geoStatus.textContent = `Location set (${loc.lat.toFixed(5)}, ${loc.lon.toFixed(5)})`;
      chrome.runtime.sendMessage({ type: "update_location", lat: loc.lat, lon: loc.lon }, () => {});
    } catch (e) {
      geoStatus.textContent = "Location unavailable (you can allow it later from the popup).";
    }
  }

  document.getElementById("saved").style.display = "inline";
  setTimeout(() => (document.getElementById("saved").style.display = "none"), 1500);
}

document.addEventListener("DOMContentLoaded", () => {
  const saveBtn = document.getElementById("save");
  if (saveBtn) saveBtn.addEventListener("click", save);
  hydrate();
});