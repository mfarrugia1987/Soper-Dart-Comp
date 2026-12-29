/**
 * Soper Dart Comp — Around the World Game Rules & Pure Logic
 *
 * Zero DOM or storage dependencies so every rule can be tested cleanly
 * with Node's built-in test runner (`npm test`).
 */

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 10;
export const DARTS_PER_TARGET = 3;
export const MAX_SCORE_PER_TARGET = 9;
export const MAX_GAME_SCORE = 180;
export const TOTAL_TARGETS = 20;

export const ROUNDS = Object.freeze([
  Object.freeze({ number: 1, index: 0, label: 'Round 1', range: '1–4', targets: Object.freeze([1, 2, 3, 4]) }),
  Object.freeze({ number: 2, index: 1, label: 'Round 2', range: '5–8', targets: Object.freeze([5, 6, 7, 8]) }),
  Object.freeze({ number: 3, index: 2, label: 'Round 3', range: '9–12', targets: Object.freeze([9, 10, 11, 12]) }),
  Object.freeze({ number: 4, index: 3, label: 'Round 4', range: '13–16', targets: Object.freeze([13, 14, 15, 16]) }),
  Object.freeze({ number: 5, index: 4, label: 'Round 5', range: '17–20', targets: Object.freeze([17, 18, 19, 20]) })
]);

export const DART_OPTIONS = Object.freeze([
  Object.freeze({ value: 0, key: 'miss', label: 'Miss', short: 'M', points: 0 }),
  Object.freeze({ value: 1, key: 'single', label: 'Single', short: 'S', points: 1 }),
  Object.freeze({ value: 2, key: 'double', label: 'Double', short: 'D', points: 2 }),
  Object.freeze({ value: 3, key: 'triple', label: 'Triple', short: 'T', points: 3 })
]);

// Curated palette harmonious with dark obsidian, emerald green, and gold theme
export const AVATAR_COLORS = Object.freeze([
  '#1f9d55',
  '#d4a73d',
  '#147d64',
  '#c48a34',
  '#2d8a4e',
  '#a67c32',
  '#1d7a85',
  '#5e8c3e',
  '#2e6f5e',
  '#b89242'
]);

export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function normalizeName(name) {
  return String(name ?? '').trim().replace(/\s+/g, ' ');
}

export function getPlayerInitials(name) {
  const clean = normalizeName(name);
  if (!clean) return '?';
  const parts = clean.split(' ');
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function validatePlayerName(name, existingPlayers = [], excludeId = null) {
  const clean = normalizeName(name);
  if (!clean) {
    return { ok: false, error: 'Please enter a player name.' };
  }
  if (clean.length > 30) {
    return { ok: false, error: 'Player name must be 30 characters or fewer.' };
  }
  const lower = clean.toLowerCase();
  const duplicate = existingPlayers.some(
    (p) => p.id !== excludeId && normalizeName(p.name).toLowerCase() === lower
  );
  if (duplicate) {
    return { ok: false, error: `"${clean}" already exists. Please use a unique name.` };
  }
  return { ok: true, name: clean };
}

export function createPlayerProfile(input, existingPlayers = []) {
  const nameCheck = validatePlayerName(input?.name, existingPlayers);
  if (!nameCheck.ok) {
    return nameCheck;
  }
  const nickname = normalizeName(input?.nickname || '').slice(0, 20);
  const color = AVATAR_COLORS.includes(input?.color)
    ? input.color
    : AVATAR_COLORS[existingPlayers.length % AVATAR_COLORS.length];

  return {
    ok: true,
    player: {
      id: generateId('pl'),
      name: nameCheck.name,
      nickname,
      color,
      createdAt: new Date().toISOString()
    }
  };
}

export function formatDartShort(value) {
  const found = DART_OPTIONS.find((opt) => opt.value === value);
  return found ? found.short : String(value);
}

export function formatDartLabel(value) {
  const found = DART_OPTIONS.find((opt) => opt.value === value);
  return found ? found.label : String(value);
}

function makeEmptyTargetEntry() {
  return {
    mode: 'darts',
    darts: [],
    total: 0,
    complete: false
  };
}

function cloneTargetEntry(entry) {
  return {
    mode: entry.mode,
    darts: Array.isArray(entry.darts) ? [...entry.darts] : [],
    total: entry.total,
    complete: Boolean(entry.complete)
  };
}

export function cloneGame(game) {
  return JSON.parse(JSON.stringify(game));
}

export function validateGamePlayers(players) {
  if (!Array.isArray(players)) {
    return { ok: false, error: 'Please select players to start.' };
  }
  if (players.length < MIN_PLAYERS) {
    return { ok: false, error: 'Select at least 1 player to start a game.' };
  }
  if (players.length > MAX_PLAYERS) {
    return { ok: false, error: `You can have at most ${MAX_PLAYERS} players per game.` };
  }
  const seenIds = new Set();
  const seenNames = new Set();
  for (const player of players) {
    if (!player?.id || seenIds.has(player.id)) {
      return { ok: false, error: 'Duplicate players are not allowed in the same game.' };
    }
    const lowerName = normalizeName(player.name).toLowerCase();
    if (!lowerName) {
      return { ok: false, error: 'Every player must have a valid name.' };
    }
    if (seenNames.has(lowerName)) {
      return { ok: false, error: `Duplicate player name "${player.name}" is not allowed.` };
    }
    seenIds.add(player.id);
    seenNames.add(lowerName);
  }
  return { ok: true };
}

export function createGame(orderedPlayers, options = {}) {
  const check = validateGamePlayers(orderedPlayers);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const now = new Date().toISOString();
  const scoringMode = options.scoringMode === 'quick' ? 'quick' : 'darts';

  const players = orderedPlayers.map((p, idx) => ({
    id: p.id,
    name: normalizeName(p.name),
    nickname: normalizeName(p.nickname || ''),
    initials: getPlayerInitials(p.name),
    color: AVATAR_COLORS.includes(p.color) ? p.color : AVATAR_COLORS[idx % AVATAR_COLORS.length]
  }));

  const scores = {};
  for (const player of players) {
    scores[player.id] = {};
    for (let target = 1; target <= TOTAL_TARGETS; target += 1) {
      scores[player.id][target] = makeEmptyTargetEntry();
    }
  }

  return {
    id: generateId('game'),
    status: 'in_progress',
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    scoringMode,
    players,
    scores,
    currentRoundIndex: 0,
    currentPlayerIndex: 0,
    currentTargetOffset: 0,
    currentDartIndex: 0,
    history: []
  };
}

export function getCurrentTurn(game) {
  if (!game) return null;
  if (game.status === 'completed') {
    return {
      isComplete: true,
      round: ROUNDS[ROUNDS.length - 1],
      roundIndex: ROUNDS.length - 1,
      roundNumber: ROUNDS.length,
      player: game.players[game.players.length - 1],
      playerIndex: game.players.length - 1,
      target: 20,
      targetOffset: 3,
      dartIndex: 2,
      dartNumber: 3,
      targetEntry: null
    };
  }
  const round = ROUNDS[game.currentRoundIndex];
  const player = game.players[game.currentPlayerIndex];
  const target = round.targets[game.currentTargetOffset];
  const targetEntry = game.scores[player.id][target];

  return {
    isComplete: false,
    round,
    roundIndex: game.currentRoundIndex,
    roundNumber: round.number,
    player,
    playerIndex: game.currentPlayerIndex,
    target,
    targetOffset: game.currentTargetOffset,
    dartIndex: game.currentDartIndex,
    dartNumber: game.currentDartIndex + 1,
    targetEntry
  };
}

function advanceToNextTarget(game) {
  // Each player completes all 4 numbers in the current round before rotating
  if (game.currentTargetOffset < 3) {
    game.currentTargetOffset += 1;
    game.currentDartIndex = 0;
    return;
  }

  // Rotate to the next player for the same round
  if (game.currentPlayerIndex < game.players.length - 1) {
    game.currentPlayerIndex += 1;
    game.currentTargetOffset = 0;
    game.currentDartIndex = 0;
    return;
  }

  // All players finished this round — return to Player 1 for next round
  if (game.currentRoundIndex < ROUNDS.length - 1) {
    game.currentRoundIndex += 1;
    game.currentPlayerIndex = 0;
    game.currentTargetOffset = 0;
    game.currentDartIndex = 0;
    return;
  }

  // All players completed Round 5 (Number 20) — game over!
  game.status = 'completed';
  game.completedAt = new Date().toISOString();
}

export function recordDart(game, dartValue) {
  if (!Number.isInteger(dartValue) || dartValue < 0 || dartValue > 3) {
    throw new Error('Dart value must be 0 (Miss), 1 (Single), 2 (Double), or 3 (Triple).');
  }
  if (game.status === 'completed') {
    throw new Error('Game is already completed.');
  }

  const next = cloneGame(game);
  const turn = getCurrentTurn(next);
  const currentEntry = next.scores[turn.player.id][turn.target];

  // Snapshot exact state before applying this dart for perfect Undo
  next.history.push({
    type: 'dart',
    roundIndex: next.currentRoundIndex,
    playerIndex: next.currentPlayerIndex,
    targetOffset: next.currentTargetOffset,
    dartIndex: next.currentDartIndex,
    playerId: turn.player.id,
    target: turn.target,
    previousEntry: cloneTargetEntry(currentEntry)
  });

  const darts = currentEntry.mode === 'darts' ? [...currentEntry.darts] : [];
  darts[next.currentDartIndex] = dartValue;
  const trimmedDarts = darts.slice(0, next.currentDartIndex + 1);
  const total = trimmedDarts.reduce((sum, v) => sum + v, 0);
  const isTargetFinished = trimmedDarts.length >= DARTS_PER_TARGET;

  next.scores[turn.player.id][turn.target] = {
    mode: 'darts',
    darts: trimmedDarts,
    total,
    complete: isTargetFinished
  };

  if (isTargetFinished) {
    advanceToNextTarget(next);
  } else {
    next.currentDartIndex += 1;
  }

  next.updatedAt = new Date().toISOString();
  return next;
}

export function recordQuickScore(game, scoreValue) {
  if (!Number.isInteger(scoreValue) || scoreValue < 0 || scoreValue > MAX_SCORE_PER_TARGET) {
    throw new Error(`Quick score must be an integer between 0 and ${MAX_SCORE_PER_TARGET}.`);
  }
  if (game.status === 'completed') {
    throw new Error('Game is already completed.');
  }

  const next = cloneGame(game);
  const turn = getCurrentTurn(next);
  const currentEntry = next.scores[turn.player.id][turn.target];

  next.history.push({
    type: 'quick',
    roundIndex: next.currentRoundIndex,
    playerIndex: next.currentPlayerIndex,
    targetOffset: next.currentTargetOffset,
    dartIndex: next.currentDartIndex,
    playerId: turn.player.id,
    target: turn.target,
    previousEntry: cloneTargetEntry(currentEntry)
  });

  next.scores[turn.player.id][turn.target] = {
    mode: 'quick',
    darts: [],
    total: scoreValue,
    complete: true
  };

  advanceToNextTarget(next);
  next.updatedAt = new Date().toISOString();
  return next;
}

export function undoLastAction(game) {
  if (!game || !Array.isArray(game.history) || game.history.length === 0) {
    return null;
  }
  const next = cloneGame(game);
  const last = next.history.pop();

  next.status = 'in_progress';
  next.completedAt = null;
  next.currentRoundIndex = last.roundIndex;
  next.currentPlayerIndex = last.playerIndex;
  next.currentTargetOffset = last.targetOffset;
  next.currentDartIndex = last.dartIndex;
  next.scores[last.playerId][last.target] = cloneTargetEntry(last.previousEntry);
  next.updatedAt = new Date().toISOString();

  return next;
}

export function editTargetScore(game, playerId, targetNumber, payload) {
  if (!game?.scores?.[playerId]) {
    throw new Error('Player not found in this game.');
  }
  if (!Number.isInteger(targetNumber) || targetNumber < 1 || targetNumber > TOTAL_TARGETS) {
    throw new Error('Target number must be between 1 and 20.');
  }

  const next = cloneGame(game);
  let updatedEntry;

  if (payload?.mode === 'darts') {
    const darts = payload.darts;
    if (!Array.isArray(darts) || darts.length !== DARTS_PER_TARGET) {
      throw new Error('Individual dart edit requires exactly 3 darts.');
    }
    for (const d of darts) {
      if (!Number.isInteger(d) || d < 0 || d > 3) {
        throw new Error('Each dart must be 0, 1, 2, or 3.');
      }
    }
    const total = darts.reduce((sum, v) => sum + v, 0);
    updatedEntry = {
      mode: 'darts',
      darts: [...darts],
      total,
      complete: true
    };
  } else if (payload?.mode === 'quick') {
    const total = payload.total;
    if (!Number.isInteger(total) || total < 0 || total > MAX_SCORE_PER_TARGET) {
      throw new Error(`Score must be an integer between 0 and ${MAX_SCORE_PER_TARGET}.`);
    }
    updatedEntry = {
      mode: 'quick',
      darts: [],
      total,
      complete: true
    };
  } else {
    throw new Error('Invalid score edit mode.');
  }

  next.scores[playerId][targetNumber] = updatedEntry;
  next.updatedAt = new Date().toISOString();
  return next;
}

export function getPlayerTotal(game, playerId) {
  const playerScores = game?.scores?.[playerId];
  if (!playerScores) return 0;
  let total = 0;
  for (let target = 1; target <= TOTAL_TARGETS; target += 1) {
    total += playerScores[target]?.total || 0;
  }
  return total;
}

export function getPlayerRoundScore(game, playerId, roundIndex) {
  const round = ROUNDS[roundIndex];
  const playerScores = game?.scores?.[playerId];
  if (!round || !playerScores) return 0;
  return round.targets.reduce((sum, t) => sum + (playerScores[t]?.total || 0), 0);
}

export function getPlayerCompletedTargets(game, playerId) {
  const playerScores = game?.scores?.[playerId];
  if (!playerScores) return 0;
  let count = 0;
  for (let target = 1; target <= TOTAL_TARGETS; target += 1) {
    if (playerScores[target]?.complete) count += 1;
  }
  return count;
}

export function getPlayerNinesCount(game, playerId) {
  const playerScores = game?.scores?.[playerId];
  if (!playerScores) return 0;
  let count = 0;
  for (let target = 1; target <= TOTAL_TARGETS; target += 1) {
    if (playerScores[target]?.complete && playerScores[target]?.total === MAX_SCORE_PER_TARGET) {
      count += 1;
    }
  }
  return count;
}

export function getPlayerMaxPossible(game, playerId) {
  const total = getPlayerTotal(game, playerId);
  const playerScores = game?.scores?.[playerId];
  if (!playerScores) return total;
  let remainingPoints = 0;
  for (let target = 1; target <= TOTAL_TARGETS; target += 1) {
    const entry = playerScores[target];
    if (!entry?.complete) {
      if (entry?.mode === 'darts' && Array.isArray(entry.darts) && entry.darts.length > 0) {
        const dartsLeft = DARTS_PER_TARGET - entry.darts.length;
        remainingPoints += dartsLeft * 3;
      } else {
        remainingPoints += MAX_SCORE_PER_TARGET;
      }
    }
  }
  return total + remainingPoints;
}

export function getCompletedTargetsCount(game) {
  if (!game?.players) return 0;
  return game.players.reduce((sum, p) => sum + getPlayerCompletedTargets(game, p.id), 0);
}

export function getGameTotalTurns(game) {
  if (!game?.players) return 0;
  return game.players.length * TOTAL_TARGETS;
}

export function getStandings(game) {
  if (!game?.players) return [];

  const rows = game.players.map((player, orderIndex) => {
    const total = getPlayerTotal(game, player.id);
    const completedTargets = getPlayerCompletedTargets(game, player.id);
    const roundScores = ROUNDS.map((r) => getPlayerRoundScore(game, player.id, r.index));
    const nines = getPlayerNinesCount(game, player.id);
    const maxPossible = getPlayerMaxPossible(game, player.id);
    const average = completedTargets > 0 ? total / completedTargets : null;

    return {
      player,
      orderIndex,
      total,
      completedTargets,
      roundScores,
      nines,
      maxPossible,
      average
    };
  });

  rows.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    if (b.nines !== a.nines) return b.nines - a.nines;
    return a.orderIndex - b.orderIndex;
  });

  // Competition ranking by total score (ties share the same rank: 1, 1, 3)
  let currentRank = 1;
  rows.forEach((row, index) => {
    if (index > 0 && row.total < rows[index - 1].total) {
      currentRank = index + 1;
    }
    row.rank = currentRank;
    row.isWinner = currentRank === 1 && row.total >= 0 && game.status === 'completed';
    row.isLeader = currentRank === 1 && (row.total > 0 || game.status === 'completed');
  });

  return rows;
}

export function getGameWinners(game) {
  if (!game || game.status !== 'completed') return [];
  const standings = getStandings(game);
  if (standings.length === 0) return [];
  const topScore = standings[0].total;
  return standings.filter((row) => row.total === topScore);
}

export function isTargetEditable(game, playerId, targetNumber) {
  const entry = game?.scores?.[playerId]?.[targetNumber];
  return Boolean(entry?.complete);
}

export function getRoundProgress(game, playerId, roundIndex) {
  const round = ROUNDS[roundIndex];
  const turn = getCurrentTurn(game);
  return round.targets.map((target, offset) => {
    const entry = game.scores[playerId][target];
    const isCurrent =
      !turn.isComplete &&
      turn.player.id === playerId &&
      turn.roundIndex === roundIndex &&
      turn.targetOffset === offset;
    return {
      target,
      entry,
      isCurrent,
      isComplete: Boolean(entry.complete)
    };
  });
}

export function computePlayerStats(playerId, completedGames = []) {
  let gamesPlayed = 0;
  let wins = 0;
  let bestScore = null;
  let totalPoints = 0;
  let totalNines = 0;

  for (const game of completedGames) {
    if (game?.status !== 'completed') continue;
    const played = game.players.some((p) => p.id === playerId);
    if (!played) continue;

    gamesPlayed += 1;
    const score = getPlayerTotal(game, playerId);
    totalPoints += score;
    totalNines += getPlayerNinesCount(game, playerId);
    if (bestScore === null || score > bestScore) {
      bestScore = score;
    }

    const winners = getGameWinners(game);
    if (winners.some((w) => w.player.id === playerId)) {
      wins += 1;
    }
  }

  return {
    gamesPlayed,
    wins,
    bestScore,
    averageScore: gamesPlayed > 0 ? totalPoints / gamesPlayed : null,
    totalPoints,
    totalNines
  };
}

export function computeLeaderboard(completedGames = [], savedPlayers = [], sortBy = 'wins') {
  const validGames = completedGames.filter((g) => g && g.status === 'completed');
  if (validGames.length === 0) {
    return {
      hasGames: false,
      totalGames: 0,
      rows: [],
      records: {
        highestGame: null,
        mostNines: null,
        mostWins: null,
        mostGames: null
      }
    };
  }

  const byId = new Map();
  // Seed map from saved players so current name/color are used when available
  for (const p of savedPlayers) {
    byId.set(p.id, {
      player: {
        id: p.id,
        name: p.name,
        initials: getPlayerInitials(p.name),
        color: p.color
      },
      gamesPlayed: 0,
      wins: 0,
      bestScore: 0,
      totalPoints: 0,
      totalNines: 0
    });
  }

  let highestGame = null;

  for (const game of validGames) {
    const winners = getGameWinners(game);
    const winnerIds = new Set(winners.map((w) => w.player.id));

    for (const p of game.players) {
      if (!byId.has(p.id)) {
        byId.set(p.id, {
          player: {
            id: p.id,
            name: p.name,
            initials: p.initials || getPlayerInitials(p.name),
            color: p.color || AVATAR_COLORS[0]
          },
          gamesPlayed: 0,
          wins: 0,
          bestScore: 0,
          totalPoints: 0,
          totalNines: 0
        });
      }
      const stat = byId.get(p.id);
      const score = getPlayerTotal(game, p.id);
      const nines = getPlayerNinesCount(game, p.id);

      stat.gamesPlayed += 1;
      stat.totalPoints += score;
      stat.totalNines += nines;
      if (score > stat.bestScore) {
        stat.bestScore = score;
      }
      if (winnerIds.has(p.id)) {
        stat.wins += 1;
      }

      if (!highestGame || score > highestGame.score) {
        highestGame = {
          playerName: stat.player.name,
          score,
          date: game.completedAt || game.updatedAt
        };
      }
    }
  }

  // Only show players who have actually completed at least 1 game
  const rows = Array.from(byId.values())
    .filter((r) => r.gamesPlayed > 0)
    .map((r) => ({
      ...r,
      averageScore: r.totalPoints / r.gamesPlayed
    }));

  rows.sort((a, b) => {
    if (sortBy === 'high') {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
      return b.wins - a.wins;
    }
    if (sortBy === 'avg') {
      if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.bestScore - a.bestScore;
    }
    // Default: wins -> best score -> average score
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    return b.averageScore - a.averageScore;
  });

  rows.forEach((row, index) => {
    row.rank = index + 1;
  });

  const mostNines = [...rows].sort((a, b) => b.totalNines - a.totalNines)[0];
  const mostWins = [...rows].sort((a, b) => b.wins - a.wins)[0];
  const mostGames = [...rows].sort((a, b) => b.gamesPlayed - a.gamesPlayed)[0];

  return {
    hasGames: true,
    totalGames: validGames.length,
    rows,
    records: {
      highestGame,
      mostNines: mostNines && mostNines.totalNines > 0 ? { playerName: mostNines.player.name, count: mostNines.totalNines } : null,
      mostWins: mostWins && mostWins.wins > 0 ? { playerName: mostWins.player.name, count: mostWins.wins } : null,
      mostGames: mostGames ? { playerName: mostGames.player.name, count: mostGames.gamesPlayed } : null
    }
  };
}
