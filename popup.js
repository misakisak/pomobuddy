const phaseEl = document.getElementById("phase");
const timerEl = document.getElementById("timerText");
const todayEl = document.getElementById("today");
const weekEl = document.getElementById("week");

const startBtn = document.getElementById("start");
const skipBtn = document.getElementById("skip");
const resetLink = document.getElementById("reset");
const linkOptions = document.getElementById("linkOptions");

// Friends elements
const syncCodeEl = document.getElementById("syncCode");
const friendCodeInput = document.getElementById("friendCode");
const addFriendBtn = document.getElementById("addFriend");
const friendsListEl = document.getElementById("friendsList");
const friendCountEl = document.getElementById("friendCount");
const leaderboardListEl = document.getElementById("leaderboardList");
const refreshLeaderboardBtn = document.getElementById("refreshLeaderboard");
const regenerateCodeBtn = document.getElementById("regenerateCode");
const friendErrorEl = document.getElementById("friendError");
const friendSuccessEl = document.getElementById("friendSuccess");

let state = { settings: null, session: null, dailyCounts: {}, history: [], friendsData: { friends: [] } };
let tickInterval = null;

// Tab functionality
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    // Remove active class from all tabs and contents
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    
    // Add active class to clicked tab and corresponding content
    tab.classList.add('active');
    document.getElementById(tab.dataset.tab).classList.add('active');
    
    // Refresh friends data when switching to friends tab
    if (tab.dataset.tab === 'friends') {
      renderFriendsTab();
      refreshLeaderboard();
    }
  });
});

friendsListEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.remove-btn');
  if (!btn) return;
  const userId = btn.getAttribute('data-user-id');
  removeFriend(userId);
});

function fmtMMSS(msLeft) {
  const totalSec = Math.max(0, Math.floor(msLeft / 1000));
  const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function toDateKey(ts) {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function startOfWeekLocal(ts = Date.now()) {
  const d = new Date(ts);
  const day = d.getDay(); // Sun=0..Sat=6
  const diffToMon = (day + 6) % 7; // 0 for Mon
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - diffToMon);
  return start.getTime();
}

function render() {
  const { session, settings } = state;
  const phase = session?.phase || "idle";
  phaseEl.textContent = phase === "focus" ? "Focusing" : phase === "break" ? "On break" : "Idle";

  if (phase === "idle" || !session?.endTime) {
    timerEl.textContent = settings ? `${String(settings.focusMinutes).padStart(2, "0")}:00` : "00:00";
  } else {
    const msLeft = session.endTime - Date.now();
    timerEl.textContent = fmtMMSS(msLeft);
  }

  const focusLen = (settings && settings.focusMinutes) ?? 25;
  if (phase === "idle" || !session?.endTime) {
    timerEl.textContent = `${String(focusLen).padStart(2, "0")}:00`;
  }

  // Today count
  const todayKey = toDateKey(Date.now());
  const todayCount = (state.dailyCounts && state.dailyCounts[todayKey]) || 0;
  todayEl.textContent = `${todayCount} cycle${todayCount === 1 ? "" : "s"}`;

  // Week count (Mon–Sun)
  const weekStart = startOfWeekLocal();
  let weekCount = 0;
  if (state.history && Array.isArray(state.history)) {
    for (const ts of state.history) {
      if (ts >= weekStart) weekCount++;
    }
  }
  weekEl.textContent = `${weekCount} cycle${weekCount === 1 ? "" : "s"}`;
}

function renderFriendsTab() {
  const { settings, friendsData } = state;
  
  // Display sync code
  if (settings?.syncCode) {
    syncCodeEl.textContent = settings.syncCode;
  }

  // Display friends list
  const friends = friendsData?.friends || [];
  friendCountEl.textContent = `(${friends.length})`;
  
  if (friends.length === 0) {
    friendsListEl.innerHTML = '<div class="empty-state">No friends added yet</div>';
  } else {
    friendsListEl.innerHTML = friends.map(friend => `
      <div class="friend-item">
        <div class="friend-info">
          <div class="friend-name">${escapeHtml(friend.displayName)}</div>
          <div class="friend-code">${friend.syncCode}</div>
        </div>
        <button class="remove-btn" data-user-id="${friend.userId}">Remove</button>
      </div>
    `).join('');
  }
}

function renderLeaderboard(leaderboard) {
  if (!leaderboard || leaderboard.length === 0) {
    leaderboardListEl.innerHTML = '<div class="empty-state">No leaderboard data available</div>';
    return;
  }

  leaderboardListEl.innerHTML = leaderboard.map((user, index) => {
    const rank = index + 1;
    let rankClass = '';
    if (rank === 1) rankClass = 'gold';
    else if (rank === 2) rankClass = 'silver';
    else if (rank === 3) rankClass = 'bronze';

    return `
      <div class="leaderboard-item ${user.isCurrentUser ? 'current-user' : ''}">
        <div class="rank ${rankClass}">${rank}</div>
        <div class="user-info">
          <div class="user-name">${escapeHtml(user.displayName)}</div>
          <div class="user-count">
            <span class="cycles-today">${user.todayCount}</span> cycles today
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderNearbyUsers(users) {
  const nearbyUsersEl = document.getElementById("nearbyUsersList");
  if (!users || users.length === 0) {
    nearbyUsersEl.innerHTML = '<div class="empty-state">No nearby users found</div>';
    return;
  }

  nearbyUsersEl.innerHTML = users.map(user => `
    <div class="nearby-user-item">
      <div class="user-info">
        <div class="user-name">${escapeHtml(user.displayName)}</div>
        <div class="user-distance">${user.distance} km away</div>
      </div>
    </div>
  `).join('');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function showError(message) {
  friendErrorEl.textContent = message;
  friendErrorEl.style.display = 'block';
  friendSuccessEl.style.display = 'none';
  setTimeout(() => {
    friendErrorEl.style.display = 'none';
  }, 3000);
}

function showSuccess(message) {
  friendSuccessEl.textContent = message;
  friendSuccessEl.style.display = 'block';
  friendErrorEl.style.display = 'none';
  setTimeout(() => {
    friendSuccessEl.style.display = 'none';
  }, 3000);
}

async function fetchNearbyUsers() {
  if (!state.settings?.socialEnabled) {
    showError("Enable social features to fetch nearby users");
    return;
  }

  try {
    const result = await send({ type: "get_nearby_users" });
    if (result.ok) {
      renderNearbyUsers(result.nearbyUsers);
    } else {
      showError(result.error || "Failed to fetch nearby users");
    }
  } catch (error) {
    showError("Error fetching nearby users");
  }
}

function scheduleTick() {
  if (tickInterval) clearInterval(tickInterval);
  tickInterval = setInterval(render, 500);
}

function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, resolve));
}

async function refresh() {
  const res = await send({ type: "get_state" });
  state = res || state;
  render();
}

async function refreshLeaderboard() {
  if (!state.settings?.socialEnabled) {
    leaderboardListEl.innerHTML = '<div class="empty-state">Enable social features in Settings to see leaderboard</div>';
    return;
  }

  refreshLeaderboardBtn.textContent = 'Loading...';
  refreshLeaderboardBtn.disabled = true;

  try {
    const result = await send({ type: "get_leaderboard" });
    if (result.ok) {
      renderLeaderboard(result.leaderboard);
    } else {
      leaderboardListEl.innerHTML = `<div class="empty-state">Error: ${result.error || 'Unknown error'}</div>`;
    }
  } catch (error) {
    leaderboardListEl.innerHTML = '<div class="empty-state">Failed to load leaderboard</div>';
  } finally {
    refreshLeaderboardBtn.textContent = 'Refresh';
    refreshLeaderboardBtn.disabled = false;
  }
}

async function addFriend() {
  const syncCode = friendCodeInput.value.trim().toUpperCase();
  
  if (!syncCode) {
    showError('Please enter a sync code');
    return;
  }

  if (syncCode.length !== 6) {
    showError('Sync code must be 6 characters');
    return;
  }

  addFriendBtn.textContent = 'Adding...';
  addFriendBtn.disabled = true;

  try {
    const result = await send({ type: "add_friend", syncCode });
    if (result.ok) {
      showSuccess(`Added ${result.friend.displayName} as a friend!`);
      friendCodeInput.value = '';
      await refresh();
      renderFriendsTab();
      refreshLeaderboard();
    } else {
      showError(result.error || 'Failed to add friend');
    }
  } catch (error) {
    showError('Failed to add friend');
  } finally {
    addFriendBtn.textContent = 'Add';
    addFriendBtn.disabled = false;
  }
}

async function removeFriend(userId) {
  if (!confirm('Remove this friend?')) return;

  try {
    const result = await send({ type: "remove_friend", userId });
    if (result.ok) {
      showSuccess('Friend removed');
      await refresh();
      renderFriendsTab();
      refreshLeaderboard();
    } else {
      showError('Failed to remove friend');
    }
  } catch (error) {
    showError('Failed to remove friend');
  }
}

async function regenerateSyncCode() {
  if (!confirm('Generate a new sync code? Your friends will need to re-add you.')) return;

  regenerateCodeBtn.textContent = 'Generating...';
  regenerateCodeBtn.disabled = true;

  try {
    const result = await send({ type: "regenerate_sync_code" });
    if (result.ok) {
      showSuccess('New sync code generated!');
      await refresh();
      renderFriendsTab();
    } else {
      showError('Failed to generate new code');
    }
  } catch (error) {
    showError('Failed to generate new code');
  }

  regenerateCodeBtn.textContent = 'Generate New Code';
  regenerateCodeBtn.disabled = false;
}

// Event listeners
startBtn.addEventListener("click", async () => {
  await send({ type: "start_focus" });
  await refresh();
});

skipBtn.addEventListener("click", async () => {
  await send({ type: "skip_break" });
  await refresh();
});

resetLink.addEventListener("click", async (e) => {
  e.preventDefault();
  if (confirm("Reset today's count?")) {
    await send({ type: "reset_day" });
    await refresh();
  }
});

linkOptions.addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

addFriendBtn.addEventListener("click", addFriend);

friendCodeInput.addEventListener("keypress", (e) => {
  if (e.key === 'Enter') {
    addFriend();
  }
});

friendCodeInput.addEventListener("input", (e) => {
  // Auto-uppercase and limit to 6 characters
  e.target.value = e.target.value.toUpperCase().slice(0, 6);
});

refreshLeaderboardBtn.addEventListener("click", refreshLeaderboard);
regenerateCodeBtn.addEventListener("click", regenerateSyncCode);
document.getElementById("fetchNearbyUsersBtn").addEventListener("click", fetchNearbyUsers);

// Global function for remove buttons (called from HTML)
window.removeFriend = removeFriend;

// Receive push updates
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "session_update") {
    state.session = msg.session;
    render();
  }
});

// On popup open, hydrate + start ticking
(async function init() {
  await refresh();
  scheduleTick();
  renderFriendsTab();

  // If social mode is on, try to update location once (best effort)
  if (state.settings?.socialEnabled) {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        send({ type: "update_location", lat, lon });
      });
    }
    
    // Auto-refresh leaderboard if social is enabled
    refreshLeaderboard();
  }
})();