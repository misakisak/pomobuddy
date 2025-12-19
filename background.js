// Helper functions for Chrome storage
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

async function getNearbyUsers() {
  const { settings, latestLocation } = await getStore(["settings", "latestLocation"]);

  if (!settings?.socialEnabled) {
    throw new Error("Social features must be enabled to fetch nearby users");
  }

  if (!settings?.backendUrl) {
    throw new Error("Backend URL is not configured");
  }

  if (!latestLocation) {
    throw new Error("Location data is not available");
  }

  console.log("Fetching nearby users from backend:", settings.backendUrl);

  try {
    const response = await fetch(`${settings.backendUrl.replace(/\/$/, "")}/nearby-users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lat: latestLocation.lat,
        lon: latestLocation.lon
      })
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch nearby users: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Error fetching nearby users:", error);
    throw new Error("Error fetching nearby users: " + error.message);
  }
}

function generateSyncCode() {
  // Generate a 6-character alphanumeric code
  const chars = 'ABCDEFGHIJKLMNPQRSTUVWXYZ123456789'; // Exclude O and 0 for clarity
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  console.log("Generated sync code:", code); // Debug log
  return code;
}

// Ensure sync code is generated during initialization
async function initOnInstall() {
  const { settings } = await getStore(["settings"]);
  if (!settings) {
    const newSettings = { ...DEFAULT_SETTINGS, syncCode: generateSyncCode() };
    await setStore({ settings: newSettings });
    console.log("Initialized settings with sync code:", newSettings.syncCode); // Debug log
  }
  // ...existing code...
}

// Ensure sync code regeneration works
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    // ...existing code...
    switch (msg?.type) {
      case "regenerate_sync_code":
        {
          const newSyncCode = generateSyncCode();
          const { settings } = await getStore(["settings"]);
          const updatedSettings = { ...(settings || {}), syncCode: newSyncCode };
          await setStore({ settings: updatedSettings });
          console.log("Regenerated sync code:", newSyncCode); // Debug log
          sendResponse({ ok: true, syncCode: newSyncCode });
        }
        break;
      // ...existing code...
    }
  })();
  return true; // Keep the message channel open for async
});