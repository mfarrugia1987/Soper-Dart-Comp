/**
 * Soper Dart Comp — Local Storage Adapter
 *
 * All persistence flows through this single module so that in Stage 2
 * we can swap in Firebase Firestore without rewriting the game rules or UI.
 *
 * No sample or invented championship data is seeded here.
 */

const STORAGE_KEYS = Object.freeze({
  players: 'soper_dart_comp_players_v1',
  history: 'soper_dart_comp_history_v1',
  activeGame: 'soper_dart_comp_active_game_v1',
  preferences: 'soper_dart_comp_prefs_v1'
});

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeKey(key) {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function loadPlayers() {
  const data = readJson(STORAGE_KEYS.players, []);
  return Array.isArray(data) ? data : [];
}

export function savePlayers(players) {
  return writeJson(STORAGE_KEYS.players, players);
}

export function loadHistory() {
  const data = readJson(STORAGE_KEYS.history, []);
  return Array.isArray(data) ? data : [];
}

export function saveHistory(history) {
  return writeJson(STORAGE_KEYS.history, history);
}

export function loadActiveGame() {
  const data = readJson(STORAGE_KEYS.activeGame, null);
  if (!data || typeof data !== 'object' || !Array.isArray(data.players)) {
    return null;
  }
  return data;
}

export function saveActiveGame(game) {
  if (!game) {
    return removeKey(STORAGE_KEYS.activeGame);
  }
  return writeJson(STORAGE_KEYS.activeGame, game);
}

export function clearActiveGame() {
  return removeKey(STORAGE_KEYS.activeGame);
}

export function loadPreferences() {
  const prefs = readJson(STORAGE_KEYS.preferences, {});
  return {
    scoringMode: prefs?.scoringMode === 'quick' ? 'quick' : 'darts'
  };
}

export function savePreferences(prefs) {
  return writeJson(STORAGE_KEYS.preferences, {
    scoringMode: prefs?.scoringMode === 'quick' ? 'quick' : 'darts'
  });
}

export function exportBackup() {
  return {
    app: 'Soper Dart Comp',
    version: 1,
    exportedAt: new Date().toISOString(),
    players: loadPlayers(),
    history: loadHistory(),
    activeGame: loadActiveGame(),
    preferences: loadPreferences()
  };
}

export function importBackup(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'That file does not look like a Soper Dart Comp backup.' };
  }
  if (!Array.isArray(payload.players) || !Array.isArray(payload.history)) {
    return { ok: false, error: 'Backup file is missing player or history data.' };
  }
  savePlayers(payload.players);
  saveHistory(payload.history);
  if (payload.activeGame && typeof payload.activeGame === 'object') {
    saveActiveGame(payload.activeGame);
  }
  if (payload.preferences && typeof payload.preferences === 'object') {
    savePreferences(payload.preferences);
  }
  return {
    ok: true,
    playersCount: payload.players.length,
    historyCount: payload.history.length
  };
}

export function isStorageAvailable() {
  try {
    const testKey = '__soper_dart_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}
