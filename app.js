/**
 * Soper Dart Comp — Main Application Controller
 *
 * Pure ES module SPA compatible with GitHub Pages (relative paths, zero build step).
 * Uses localStorage via ./storage.js until Firebase is connected in Stage 2.
 */

import {
  AVATAR_COLORS,
  DART_OPTIONS,
  MAX_GAME_SCORE,
  MAX_PLAYERS,
  ROUNDS,
  computeLeaderboard,
  computePlayerStats,
  createGame,
  createPlayerProfile,
  editTargetScore,
  formatDartLabel,
  formatDartShort,
  getCompletedTargetsCount,
  getCurrentTurn,
  getGameTotalTurns,
  getGameWinners,
  getPlayerInitials,
  getPlayerRoundScore,
  getPlayerTotal,
  getRoundProgress,
  getStandings,
  recordDart,
  recordQuickScore,
  undoLastAction,
  validatePlayerName
} from './rules.js';
import {
  clearActiveGame,
  exportBackup,
  importBackup,
  isStorageAvailable,
  loadActiveGame,
  loadHistory,
  loadPlayers,
  loadPreferences,
  saveActiveGame,
  saveHistory,
  savePlayers,
  savePreferences
} from './storage.js';
import { ICONS, escapeHtml, formatAvg, formatDateTime, renderAvatar, showToast } from './ui.js';
import { subscribeCollection, savePlayer, deletePlayer, saveCompletedGame, deleteCompletedGame } from './firebase.js';
const isAdmin = () => window.soperMember?.role === 'admin';
const currentUid = () => window.soperMember?.uid;


// Application State
const state = {
  screen: 'home', // 'home' | 'play' | 'players' | 'leaderboard' | 'history'
  players: [],
  history: [],
  activeGame: loadActiveGame(),
  prefs: loadPreferences(),
  // Game Setup state (selected player IDs in playing order)
  setupOrderIds: [],
  setupError: '',
  setupNewPlayerName: '',
  // UI filters & modal state
  leaderboardSort: 'wins',
  playerSearch: '',
  modal: null,
  storageOk: isStorageAvailable()
};

// If there is an active game saved as completed on reload, treat cleanly
if (state.activeGame && state.activeGame.status === 'completed') {
  state.activeGame = null; clearActiveGame();
}

// Keep DOM references
const headerEl = document.getElementById('app-header');
const mainEl = document.getElementById('main-content');
const navEl = document.getElementById('bottom-nav');
const modalRootEl = document.getElementById('modal-root');

function persistPlayers() {
  // Cloud players are written individually by the action that changed them.
}

function persistHistory() {
  // History comes from Firestore snapshots, not a shared array overwrite.
}

function persistActiveGame() {
  saveActiveGame(state.activeGame);
}

function persistPrefs() {
  savePreferences(state.prefs);
}

function ensureGameRecordedInHistory(game) {
  if (!game || game.status !== 'completed') return;
  const idx = state.history.findIndex((g) => g.id === game.id);
  const snapshot = JSON.parse(JSON.stringify(game));
  if (idx === -1) {
    state.history.unshift(snapshot);
  } else {
    state.history[idx] = snapshot;
  }
  // Preserve a local backup while the remote save completes.
  saveHistory(state.history);
  saveCompletedGame(snapshot).catch(err => showToast('Cloud save failed: '+err.message,'danger',6000));
}

function removeGameFromHistory(gameId) {
  const before = state.history.length;
  state.history = state.history.filter((g) => g.id !== gameId);
  if (state.history.length !== before) {
    if (isAdmin()) deleteCompletedGame(gameId).catch(err=>showToast('Delete failed: '+err.message,'danger',5000));
  }
}

function getPlayerById(id) {
  return state.players.find((p) => p.id === id) || null;
}

function pruneSetupSelection() {
  const validIds = new Set(state.players.map((p) => p.id));
  const seen = new Set();
  state.setupOrderIds = state.setupOrderIds.filter((id) => {
    if (!validIds.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function navigate(screen) {
  if (
    screen !== 'play' &&
    state.activeGame &&
    state.activeGame.status === 'completed'
  ) {
    state.activeGame = null;
    clearActiveGame();
  }
  state.screen = screen;
  state.setupError = '';
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function openModal(modal) {
  state.modal = modal;
  renderModal();
}

function closeModal() {
  state.modal = null;
  renderModal();
}

// ==========================================================================
// Rendering: Header & Bottom Navigation
// ==========================================================================

function renderHeader() {
  const subtitles = {
    home: 'Family Darts Championship',
    play:
      state.activeGame && state.activeGame.status === 'in_progress'
        ? 'Live Match'
        : state.activeGame && state.activeGame.status === 'completed'
          ? 'Match Complete'
          : 'New Game Setup',
    players: `${state.players.length} Player${state.players.length === 1 ? '' : 's'}`,
    leaderboard: 'Championship Standings',
    history: `${state.history.length} Completed Game${state.history.length === 1 ? '' : 's'}`
  };

  let rightActions = '';
  if (state.screen === 'play' && state.activeGame && state.activeGame.status === 'in_progress') {
    rightActions = `
      <button type="button" class="icon-btn" id="hdr-standings-btn" title="Current standings" aria-label="View current standings">
        ${ICONS.list}
      </button>
      <button type="button" class="icon-btn" id="hdr-save-btn" title="Save game" aria-label="Save unfinished game">
        ${ICONS.save}
      </button>
      <button type="button" class="icon-btn icon-btn-danger" id="hdr-cancel-btn" title="Cancel game" aria-label="Cancel game">
        ${ICONS.close}
      </button>
    `;
  } else if (state.screen === 'players' && isAdmin()) {
    rightActions = `
      <button type="button" class="btn btn-primary btn-sm" id="hdr-add-player-btn">
        ${ICONS.plus}<span>Add</span>
      </button>
    `;
  }

  headerEl.innerHTML = `
    <div class="header-brand">
      <img src="./assets/emblem.jpg" alt="Soper Dart Comp emblem" class="header-logo" />
      <div class="header-title-wrap">
        <div class="header-title">Soper Dart Comp</div>
        <div class="header-subtitle">${escapeHtml(subtitles[state.screen] || '')}</div>
      </div>
    </div>
    <div class="header-actions">${rightActions}</div>
  `;
}

function renderBottomNav() {
  const items = [
    { id: 'home', label: 'Home', icon: ICONS.home },
    { id: 'play', label: 'Play', icon: ICONS.target },
    { id: 'players', label: 'Players', icon: ICONS.users },
    { id: 'leaderboard', label: 'Leaders', icon: ICONS.trophy },
    { id: 'history', label: 'History', icon: ICONS.history }
  ];

  navEl.innerHTML = items
    .map(
      (item) => `
      <button
        type="button"
        class="nav-item ${state.screen === item.id ? 'is-active' : ''}"
        data-nav="${item.id}"
        aria-current="${state.screen === item.id ? 'page' : 'false'}"
      >
        ${item.icon}
        <span>${item.label}</span>
      </button>
    `
    )
    .join('');
}

// ==========================================================================
// Screen 1: Home
// ==========================================================================

function renderHomeScreen() {
  const hasUnfinished = state.activeGame && state.activeGame.status === 'in_progress';
  const leaderboard = computeLeaderboard(state.history, state.players, 'high');
  const bestScore = leaderboard.records.highestGame ? leaderboard.records.highestGame.score : '—';

  let resumeCard = '';
  if (hasUnfinished) {
    const turn = getCurrentTurn(state.activeGame);
    const done = getCompletedTargetsCount(state.activeGame);
    const totalTurns = getGameTotalTurns(state.activeGame);
    const pct = totalTurns > 0 ? Math.round((done / totalTurns) * 100) : 0;

    resumeCard = `
      <section class="card resume-card" aria-label="Unfinished game">
        <div class="resume-top">
          <div>
            <span class="badge badge-green">Saved Game in Progress</span>
            <div class="resume-title">
              Round ${turn.roundNumber} of 5 · Target #${turn.target}
            </div>
            <div class="resume-detail">
              ${escapeHtml(turn.player.name)}'s turn · Dart ${turn.dartNumber} of 3 · ${state.activeGame.players.length} player${state.activeGame.players.length === 1 ? '' : 's'}
            </div>
          </div>
          <div class="turn-score-box">
            <div class="stat-value tabular">${pct}%</div>
            <div class="stat-label">Done</div>
          </div>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="home-resume-btn">
            ${ICONS.play}<span>Resume</span>
          </button>
          <button type="button" class="btn btn-danger" id="home-discard-btn">
            Discard
          </button>
        </div>
      </section>
    `;
  }

  return `
    <section class="card hero-card">
      <img src="./assets/emblem.jpg" alt="Soper Dart Comp gold trophy and emerald dartboard crest" class="hero-emblem" />
      <div>
        <h1 class="hero-title">Soper Dart Comp</h1>
        <p class="hero-subtitle">
          Family Around the World darts championship — track every dart, crown every champion.
        </p>
      </div>
      <div class="hero-actions">
        <button type="button" class="btn btn-primary btn-lg btn-block" id="home-play-btn">
          ${ICONS.target}<span>${hasUnfinished ? 'Start New Game' : 'Play Game'}</span>
        </button>
      </div>
    </section>

    ${resumeCard}

    <section class="stats-strip" aria-label="Championship overview">
      <div class="stat-tile">
        <div class="stat-value tabular">${state.players.length}</div>
        <div class="stat-label">Players</div>
      </div>
      <div class="stat-tile">
        <div class="stat-value tabular">${state.history.length}</div>
        <div class="stat-label">Games Played</div>
      </div>
      <div class="stat-tile">
        <div class="stat-value tabular ${bestScore !== '—' ? 'is-gold' : ''}">${bestScore}</div>
        <div class="stat-label">High Score</div>
      </div>
    </section>

    <section class="quick-grid" aria-label="Quick navigation">
      <button type="button" class="quick-tile" data-nav="players">
        ${ICONS.users}
        <span>Players</span>
      </button>
      <button type="button" class="quick-tile is-gold" data-nav="leaderboard">
        ${ICONS.trophy}
        <span>Leaderboard</span>
      </button>
      <button type="button" class="quick-tile" data-nav="history">
        ${ICONS.history}
        <span>History</span>
      </button>
    </section>

    <section class="card card-compact">
      <details class="rules-details">
        <summary>
          <span>Around the World Rules</span>
          <span class="chevron">${ICONS.down}</span>
        </summary>
        <div class="rules-body">
          <p>
            Players throw <strong>3 darts</strong> at every number from <strong>1 through 20</strong>.
            Each number has a max score of <strong>9 points</strong>, and the max game score is <strong>180</strong>.
          </p>
          <div class="rules-list">
            <div class="rule-chip"><span>Miss</span><strong>0 pts</strong></div>
            <div class="rule-chip"><span>Single</span><strong>1 pt</strong></div>
            <div class="rule-chip"><span>Double</span><strong>2 pts</strong></div>
            <div class="rule-chip"><span class="text-gold">Triple</span><strong class="text-gold">3 pts</strong></div>
          </div>
          <p>Each player finishes 4 numbers before passing the turn:</p>
          <div class="rounds-grid">
            ${ROUNDS.map((r) => `<span class="round-tag">R${r.number}: ${r.range}</span>`).join('')}
          </div>
          <p class="text-muted">After all players finish a round, play returns to Player 1 for the next round.</p>
        </div>
      </details>
    </section>

    ${
      !state.storageOk
        ? `<div class="storage-note">${ICONS.info}<span>Browser storage is unavailable right now. Keep this tab open while playing so your scores stay visible.</span></div>`
        : `<div class="storage-note">${ICONS.info}<span>Completed games sync to the family leaderboard. Unfinished games stay on this device.</span></div>`
    }
  `;
}

// ==========================================================================
// Screen 2A: Play Game — Setup
// ==========================================================================

function renderSetupScreen() {
  pruneSetupSelection();
  const selectedPlayers = state.setupOrderIds.map((id) => getPlayerById(id)).filter(Boolean);
  const selectedSet = new Set(state.setupOrderIds);
  const atMax = selectedPlayers.length >= MAX_PLAYERS;

  const orderHtml =
    selectedPlayers.length === 0
      ? `<p class="text-sm text-muted text-center" style="padding:10px 0;">Tap players above to add them in throwing order (1 to ${MAX_PLAYERS} players).</p>`
      : `
        <div class="setup-order-list">
          ${selectedPlayers
            .map(
              (p, idx) => `
              <div class="order-row">
                <span class="order-num tabular">${idx + 1}</span>
                ${renderAvatar({ ...p, initials: getPlayerInitials(p.name) }, 'avatar-sm')}
                <span class="order-name">${escapeHtml(p.name)}</span>
                <div class="order-controls">
                  <button type="button" class="icon-btn icon-btn-sm" data-move-up="${idx}" aria-label="Move ${escapeHtml(p.name)} up" ${idx === 0 ? 'disabled' : ''}>
                    ${ICONS.up}
                  </button>
                  <button type="button" class="icon-btn icon-btn-sm" data-move-down="${idx}" aria-label="Move ${escapeHtml(p.name)} down" ${idx === selectedPlayers.length - 1 ? 'disabled' : ''}>
                    ${ICONS.down}
                  </button>
                  <button type="button" class="icon-btn icon-btn-sm icon-btn-danger" data-remove-setup="${escapeHtml(p.id)}" aria-label="Remove ${escapeHtml(p.name)}">
                    ${ICONS.close}
                  </button>
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      `;

  const poolHtml =
    state.players.length === 0
      ? `<p class="text-sm text-muted text-center" style="padding:8px 0;">No player profiles yet. Add your family members above!</p>`
      : `
        <div class="pool-grid">
          ${state.players
            .map((p) => {
              const isSelected = selectedSet.has(p.id);
              const orderPos = state.setupOrderIds.indexOf(p.id) + 1;
              return `
                <button
                  type="button"
                  class="pool-chip ${isSelected ? 'is-selected' : ''}"
                  data-toggle-player="${escapeHtml(p.id)}"
                  ${!isSelected && atMax ? 'disabled' : ''}
                  aria-pressed="${isSelected}"
                >
                  ${renderAvatar({ ...p, initials: getPlayerInitials(p.name) }, 'avatar-sm')}
                  <span class="pool-chip-name">${escapeHtml(p.name)}</span>
                  ${isSelected ? `<span class="pool-chip-status">#${orderPos}</span>` : ''}
                </button>
              `;
            })
            .join('')}
        </div>
      `;

  return `
    <h1 class="sr-only">New Game Setup</h1>

    <section class="card stack-md">
      <div class="section-header" style="margin-bottom:0;">
        <h2 class="section-title">Quick Add Player</h2>
        <span class="section-meta">${state.players.length} saved</span>
      </div>
      <form id="setup-quick-add-form" class="stack-sm" novalidate ${isAdmin()?'':'hidden'}>
        <div class="inline-add-row">
          <input
            type="text"
            id="setup-new-player-input"
            class="input"
            placeholder="Player name (e.g. Sarah)"
            maxlength="30"
            autocomplete="off"
            value="${escapeHtml(state.setupNewPlayerName)}"
          />
          <button type="submit" class="btn btn-secondary">
            ${ICONS.plus}<span>Add</span>
          </button>
        </div>
        ${state.setupError ? `<div class="field-error">${escapeHtml(state.setupError)}</div>` : ''}
      </form>
    </section>

    <section class="card stack-sm">
      <div class="section-header" style="margin-bottom:0;">
        <h2 class="section-title">Select Players</h2>
        <span class="section-meta tabular">${selectedPlayers.length} / ${MAX_PLAYERS} selected</span>
      </div>
      ${poolHtml}
    </section>

    <section class="card stack-sm">
      <div class="section-header" style="margin-bottom:0;">
        <h2 class="section-title">Playing Order</h2>
        ${
          selectedPlayers.length >= 2
            ? `<button type="button" class="btn btn-ghost btn-sm" id="setup-shuffle-btn">${ICONS.shuffle}<span>Shuffle</span></button>`
            : `<span class="section-meta">Round 1–5</span>`
        }
      </div>
      ${orderHtml}
    </section>

    <section class="card card-compact stack-sm">
      <div class="section-header" style="margin-bottom:0;">
        <h2 class="section-title" style="font-size:1rem;">Starting Score Pad</h2>
      </div>
      <div class="segmented" role="group" aria-label="Scoring method">
        <button type="button" class="segmented-btn ${state.prefs.scoringMode === 'darts' ? 'is-active' : ''}" data-setup-mode="darts">
          Individual Darts
        </button>
        <button type="button" class="segmented-btn ${state.prefs.scoringMode === 'quick' ? 'is-active' : ''}" data-setup-mode="quick">
          Quick Score (0–9)
        </button>
      </div>
    </section>

    <button
      type="button"
      class="btn btn-primary btn-lg btn-block"
      id="setup-start-btn"
      ${selectedPlayers.length < 1 ? 'disabled' : ''}
    >
      ${ICONS.play}<span>Start Game${selectedPlayers.length > 0 ? ` (${selectedPlayers.length})` : ''}</span>
    </button>
  `;
}

// ==========================================================================
// Screen 2B: Play Game — Live Scoring
// ==========================================================================

function renderLiveScoringScreen() {
  const game = state.activeGame;
  const turn = getCurrentTurn(game);
  const currentTotal = getPlayerTotal(game, turn.player.id);
  const roundProgress = getRoundProgress(game, turn.player.id, turn.roundIndex);
  const standings = getStandings(game);
  const mode = game.scoringMode === 'quick' ? 'quick' : 'darts';
  const entry = turn.targetEntry;
  const targetSubtotal = entry?.total || 0;
  const canUndo = Array.isArray(game.history) && game.history.length > 0;

  // Build 3 dart visual slots
  const dartSlotsHtml = [0, 1, 2]
    .map((slotIdx) => {
      const hasValue = entry.mode === 'darts' && slotIdx < entry.darts.length;
      const val = hasValue ? entry.darts[slotIdx] : null;
      const isActive = slotIdx === turn.dartIndex && !hasValue;
      const isTriple = hasValue && val === 3;
      return `
        <div class="dart-slot ${isActive ? 'is-active' : ''} ${hasValue ? 'is-filled' : ''} ${isTriple ? 'is-triple' : ''}">
          <span class="dart-slot-label">Dart ${slotIdx + 1}</span>
          <span class="dart-slot-value tabular">${hasValue ? `${formatDartShort(val)} · ${val}` : isActive ? 'Next' : '—'}</span>
        </div>
      `;
    })
    .join('');

  // Build scoring input pad
  const padHtml =
    mode === 'darts'
      ? `
        <div class="dart-pad" role="group" aria-label="Score individual dart">
          ${DART_OPTIONS.map(
            (opt) => `
              <button
                type="button"
                class="dart-btn dart-btn-${opt.key}"
                data-score-dart="${opt.value}"
              >
                <span class="dart-btn-label">${opt.label}</span>
                <span class="dart-btn-pts tabular">${opt.points} ${opt.points === 1 ? 'pt' : 'pts'}</span>
              </button>
            `
          ).join('')}
        </div>
      `
      : `
        <div class="stack-sm">
          <div class="quick-pad" role="group" aria-label="Quick score from 0 to 9">
            ${Array.from({ length: 10 }, (_, n) => {
              const cls = n === 0 ? 'is-zero' : n === 9 ? 'is-max' : '';
              return `<button type="button" class="quick-num-btn tabular ${cls}" data-score-quick="${n}">${n}</button>`;
            }).join('')}
          </div>
          <div class="quick-pad-hint">Tap the total score for <strong>#${turn.target}</strong> (3 darts, 0–9 pts)</div>
        </div>
      `;

  return `
    <h1 class="sr-only">Live Scoring — Soper Dart Comp</h1>

    <div class="scoring-topbar">
      <div class="round-indicator">
        <span class="round-indicator-title">${turn.round.label} of 5</span>
        <span class="round-indicator-sub">Numbers ${turn.round.range} · Player ${turn.playerIndex + 1} of ${game.players.length}</span>
      </div>
      <span class="badge badge-gold tabular">Max ${MAX_GAME_SCORE}</span>
    </div>

    <section class="card turn-card" aria-label="Current player">
      <div class="turn-player-row">
        <div class="turn-player-info">
          ${renderAvatar(turn.player, 'avatar-lg')}
          <div style="min-width:0;">
            <div class="turn-label">Now Throwing</div>
            <div class="turn-player-name">${escapeHtml(turn.player.name)}</div>
          </div>
        </div>
        <div class="turn-score-box">
          <div class="turn-score-value tabular">${currentTotal}</div>
          <div class="turn-score-max tabular">/ ${MAX_GAME_SCORE} pts</div>
        </div>
      </div>

      <div class="target-pills" aria-label="Current round numbers">
        ${roundProgress
          .map((tp) => {
            const isPerfect = tp.isComplete && tp.entry.total === 9;
            return `
              <div class="target-pill ${tp.isCurrent ? 'is-current' : ''} ${tp.isComplete ? 'is-done' : ''} ${isPerfect ? 'is-perfect' : ''}">
                <div class="target-pill-num">#${tp.target}</div>
                <div class="target-pill-score tabular">${tp.isComplete ? tp.entry.total : tp.isCurrent ? tp.entry.total : '—'}</div>
              </div>
            `;
          })
          .join('')}
      </div>
    </section>

    <section class="target-stage" aria-label="Active target number and dart">
      <div class="target-stage-top">
        <div class="target-hero">
          <span class="target-caption">Target</span>
          <span class="target-number tabular">#${turn.target}</span>
        </div>
        <div class="target-dart-meta">
          <div class="dart-step-label">Dart ${turn.dartNumber} of 3</div>
          <div class="target-subtotal tabular">Number score: ${targetSubtotal} / 9</div>
        </div>
      </div>
      <div class="dart-slots">${dartSlotsHtml}</div>
    </section>

    <div class="segmented" role="group" aria-label="Scoring method">
      <button type="button" class="segmented-btn ${mode === 'darts' ? 'is-active' : ''}" data-set-mode="darts">
        Individual Darts
      </button>
      <button type="button" class="segmented-btn ${mode === 'quick' ? 'is-active' : ''}" data-set-mode="quick">
        Quick Score (0–9)
      </button>
    </div>

    ${padHtml}

    <div class="scoring-actions">
      <button type="button" class="btn btn-secondary" id="score-undo-btn" ${canUndo ? '' : 'disabled'}>
        ${ICONS.undo}<span>Undo Dart</span>
      </button>
      <button type="button" class="btn btn-secondary" id="score-edit-btn">
        ${ICONS.edit}<span>Edit Scores</span>
      </button>
    </div>

    <section class="card card-compact stack-sm" aria-label="Current standings">
      <div class="section-header" style="margin-bottom:0;">
        <h2 class="section-title" style="font-size:1rem;">Standings</h2>
        <button type="button" class="btn btn-ghost btn-sm" id="score-standings-btn">Full Table</button>
      </div>
      <div class="live-standings-list">
        ${standings
          .map((row) => {
            const isCurrent = row.player.id === turn.player.id;
            const roundPts = getPlayerRoundScore(game, row.player.id, turn.roundIndex);
            return `
              <div class="live-player-row ${isCurrent ? 'is-current' : ''}">
                <span class="live-player-rank tabular ${row.rank === 1 && row.total > 0 ? 'is-first' : ''}">
                  ${row.rank === 1 && row.total > 0 ? '★' : row.rank}
                </span>
                ${renderAvatar(row.player, 'avatar-sm')}
                <span class="live-player-name">${escapeHtml(row.player.name)}</span>
                <span class="live-player-meta tabular">R${turn.roundNumber}: ${roundPts}</span>
                <span class="live-player-score tabular">${row.total}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    </section>

    <div class="btn-row">
      <button type="button" class="btn btn-secondary" id="score-save-btn">
        ${ICONS.save}<span>Save & Pause</span>
      </button>
      <button type="button" class="btn btn-danger" id="score-cancel-btn">
        ${ICONS.close}<span>Cancel Game</span>
      </button>
    </div>
  `;
}

// ==========================================================================
// Screen 2C: Play Game — Match Complete Summary
// ==========================================================================

function renderGameCompleteScreen() {
  const game = state.activeGame;
  const standings = getStandings(game);
  const winners = getGameWinners(game);
  const winnerLabel =
    winners.length > 1 ? winners.map((w) => w.player.name).join(' & ') : winners[0]?.player.name || '';
  const topScore = winners[0]?.total ?? 0;

  return `
    <section class="card winner-hero">
      <div class="winner-trophy">${ICONS.trophySolid}</div>
      <div class="winner-kicker">${winners.length > 1 ? 'Joint Champions!' : 'Game Champion!'}</div>
      <h1 class="winner-names">${escapeHtml(winnerLabel)}</h1>
      <div class="winner-score tabular">${topScore} / ${MAX_GAME_SCORE} points</div>
      <span class="badge badge-green mt-1">${ICONS.check}<span>Saved to Game History</span></span>
    </section>

    <section class="card stack-sm">
      <div class="section-header" style="margin-bottom:0;">
        <h2 class="section-title">Final Standings</h2>
        <span class="section-meta">${game.players.length} player${game.players.length === 1 ? '' : 's'}</span>
      </div>
      ${renderStandingsTableHtml(game, standings)}
    </section>

    <div class="stack-sm">
      <button type="button" class="btn btn-primary btn-lg btn-block" id="complete-rematch-btn">
        ${ICONS.play}<span>Play Again</span>
      </button>
      <div class="btn-row">
        <button type="button" class="btn btn-gold" id="complete-leaders-btn">
          ${ICONS.trophy}<span>Leaderboard</span>
        </button>
        <button type="button" class="btn btn-secondary" id="complete-home-btn">
          ${ICONS.home}<span>Home</span>
        </button>
      </div>
      <div class="btn-row" hidden>
        <button type="button" class="btn btn-ghost btn-sm" id="complete-edit-btn">
          ${ICONS.edit}<span>Edit Scores</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" id="complete-undo-btn">
          ${ICONS.undo}<span>Undo Final Dart</span>
        </button>
      </div>
    </div>
  `;
}

function renderStandingsTableHtml(game, standings) {
  return `
    <div class="table-scroll">
      <table class="score-table">
        <thead>
          <tr>
            <th>Player</th>
            ${ROUNDS.map((r) => `<th class="tabular">R${r.number}</th>`).join('')}
            <th class="tabular">Total</th>
          </tr>
        </thead>
        <tbody>
          ${standings
            .map(
              (row) => `
              <tr class="${row.isWinner || (row.rank === 1 && row.total > 0) ? 'is-winner' : ''}">
                <td>
                  <strong>${row.rank}.</strong> ${escapeHtml(row.player.name)}
                </td>
                ${row.roundScores.map((s) => `<td class="tabular">${s}</td>`).join('')}
                <td class="total-cell tabular">${row.total}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ==========================================================================
// Screen 3: Players
// ==========================================================================

function renderPlayersScreen() {
  const query = state.playerSearch.trim().toLowerCase();
  const filtered = query
    ? state.players.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          (p.nickname && p.nickname.toLowerCase().includes(query))
      )
    : state.players;

  return `
    <h1 class="sr-only">Players</h1>

    <section class="card stack-sm">
      <div class="section-header" style="margin-bottom:0;">
        <h2 class="section-title">Player Profiles</h2>
        <span class="section-meta">${state.players.length} total</span>
      </div>

      <button type="button" class="btn btn-primary btn-block" id="players-create-btn" ${isAdmin()?'':'hidden'}>
        ${ICONS.plus}<span>Create New Player</span>
      </button>

      ${
        state.players.length >= 5
          ? `<input type="search" id="players-search-input" class="input" placeholder="Search players…" value="${escapeHtml(state.playerSearch)}" />`
          : ''
      }
    </section>

    ${
      state.players.length === 0
        ? `
          <section class="card empty-state">
            <div class="empty-icon">${ICONS.users}</div>
            <h2 class="empty-title">No Players Yet</h2>
            <p class="empty-text">Add your family and friends so you can pick your lineup and start keeping score.</p>
          </section>
        `
        : filtered.length === 0
          ? `<section class="card empty-state"><p class="empty-text">No players match "${escapeHtml(state.playerSearch)}".</p></section>`
          : `
            <div class="list-stack">
              ${filtered
                .map((p) => {
                  const stats = computePlayerStats(p.id, state.history);
                  const statsText =
                    stats.gamesPlayed === 0
                      ? 'No games played yet'
                      : `${stats.gamesPlayed} game${stats.gamesPlayed === 1 ? '' : 's'} · ${stats.wins} win${stats.wins === 1 ? '' : 's'} · Best ${stats.bestScore} · Avg ${formatAvg(stats.averageScore)}`;
                  return `
                    <article class="player-card">
                      ${renderAvatar({ ...p, initials: getPlayerInitials(p.name) })}
                      <div class="player-card-info">
                        <div class="player-card-name">
                          ${escapeHtml(p.name)}
                          ${p.nickname ? `<span class="text-muted text-sm"> (${escapeHtml(p.nickname)})</span>` : ''}
                        </div>
                        <div class="player-card-stats tabular">${statsText}</div>
                      </div>
                      <div class="player-card-actions" ${isAdmin()?'':'hidden'}>
                        <button type="button" class="icon-btn icon-btn-sm" data-edit-player="${escapeHtml(p.id)}" aria-label="Edit ${escapeHtml(p.name)}">
                          ${ICONS.edit}
                        </button>
                        <button type="button" class="icon-btn icon-btn-sm icon-btn-danger" data-delete-player="${escapeHtml(p.id)}" aria-label="Delete ${escapeHtml(p.name)}">
                          ${ICONS.trash}
                        </button>
                      </div>
                    </article>
                  `;
                })
                .join('')}
            </div>
          `
    }

    <div class="storage-note">
      ${ICONS.info}
      <span>Deleting a player profile removes them from future games, while keeping past game history intact.</span>
    </div>
  `;
}

// ==========================================================================
// Screen 4: Leaderboard
// ==========================================================================

function renderLeaderboardScreen() {
  const board = computeLeaderboard(state.history, state.players, state.leaderboardSort);

  if (!board.hasGames) {
    return `
      <h1 class="sr-only">Leaderboard</h1>
      <section class="card empty-state" style="padding:40px 20px;">
        <div class="empty-icon is-gold">${ICONS.trophySolid}</div>
        <h2 class="empty-title">Championship Awaits</h2>
        <p class="empty-text">
          No games have been completed yet. Finish your first Around the World match to see real family standings and records here.
        </p>
        <button type="button" class="btn btn-primary mt-2" data-nav="play">
          ${ICONS.play}<span>Play First Game</span>
        </button>
      </section>
    `;
  }

  const { records } = board;
  const sort = state.leaderboardSort;

  return `
    <h1 class="sr-only">Leaderboard</h1>

    <section class="records-grid" aria-label="Championship records">
      <div class="record-card">
        <div class="record-label">High Score</div>
        <div class="record-value tabular">${records.highestGame ? records.highestGame.score : '—'}</div>
        <div class="record-holder">${records.highestGame ? escapeHtml(records.highestGame.playerName) : '—'}</div>
      </div>
      <div class="record-card">
        <div class="record-label">Most Wins</div>
        <div class="record-value tabular">${records.mostWins ? records.mostWins.count : '—'}</div>
        <div class="record-holder">${records.mostWins ? escapeHtml(records.mostWins.playerName) : '—'}</div>
      </div>
      <div class="record-card">
        <div class="record-label">Most 9-Pt Targets</div>
        <div class="record-value tabular">${records.mostNines ? records.mostNines.count : '0'}</div>
        <div class="record-holder">${records.mostNines ? escapeHtml(records.mostNines.playerName) : 'None yet'}</div>
      </div>
      <div class="record-card">
        <div class="record-label">Most Games</div>
        <div class="record-value tabular">${records.mostGames ? records.mostGames.count : '—'}</div>
        <div class="record-holder">${records.mostGames ? escapeHtml(records.mostGames.playerName) : '—'}</div>
      </div>
    </section>

    <div class="segmented segmented-3" role="group" aria-label="Sort leaderboard">
      <button type="button" class="segmented-btn ${sort === 'wins' ? 'is-active' : ''}" data-lb-sort="wins">Wins</button>
      <button type="button" class="segmented-btn ${sort === 'high' ? 'is-active' : ''}" data-lb-sort="high">High Score</button>
      <button type="button" class="segmented-btn ${sort === 'avg' ? 'is-active' : ''}" data-lb-sort="avg">Average</button>
    </div>

    <section class="list-stack" aria-label="Ranked players">
      ${board.rows
        .map((row) => {
          const metricVal =
            sort === 'high'
              ? row.bestScore
              : sort === 'avg'
                ? formatAvg(row.averageScore)
                : row.wins;
          const metricLabel = sort === 'high' ? 'Best' : sort === 'avg' ? 'Avg' : row.wins === 1 ? 'Win' : 'Wins';
          const badgeClass = row.rank === 2 ? 'is-silver' : row.rank === 3 ? 'is-bronze' : '';
          return `
            <article class="leader-row ${row.rank === 1 ? 'is-first' : ''}">
              <div class="rank-badge tabular ${badgeClass}">
                ${row.rank === 1 ? ICONS.trophySolid : `#${row.rank}`}
              </div>
              ${renderAvatar(row.player, 'avatar-sm')}
              <div class="leader-info">
                <div class="leader-name">${escapeHtml(row.player.name)}</div>
                <div class="leader-sub tabular">
                  ${row.gamesPlayed} game${row.gamesPlayed === 1 ? '' : 's'} · Best ${row.bestScore} · Avg ${formatAvg(row.averageScore)}
                </div>
              </div>
              <div class="leader-metric">
                <div class="leader-metric-val tabular">${metricVal}</div>
                <div class="leader-metric-label">${metricLabel}</div>
              </div>
            </article>
          `;
        })
        .join('')}
    </section>

    <p class="text-sm text-muted text-center">Based on ${board.totalGames} completed game${board.totalGames === 1 ? '' : 's'} shared by approved family members.</p>
  `;
}

// ==========================================================================
// Screen 5: Game History
// ==========================================================================

function renderHistoryScreen() {
  const backupCard = `
    <section class="card card-compact stack-sm">
      <div class="section-header" style="margin-bottom:0;">
        <h2 class="section-title" style="font-size:1rem;">Device Storage & Backup</h2>
      </div>
      <p class="text-sm text-secondary">
        Completed games are shared in Firebase. Unfinished games and preferences are saved on this device. Backup export is a local safety copy.
      </p>
      <div class="btn-row">
        <button type="button" class="btn btn-secondary btn-sm" id="backup-export-btn">
          ${ICONS.download}<span>Export Backup</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="backup-import-btn">
          ${ICONS.upload}<span>Import Backup</span>
        </button>
      </div>
      <input type="file" id="backup-file-input" accept="application/json,.json" class="sr-only" />
    </section>
  `;

  if (state.history.length === 0) {
    return `
      <h1 class="sr-only">Game History</h1>
      <section class="card empty-state" style="padding:36px 20px;">
        <div class="empty-icon">${ICONS.history}</div>
        <h2 class="empty-title">No Games Yet</h2>
        <p class="empty-text">Completed games will automatically appear here with full Round 1–5 scorecards.</p>
        <button type="button" class="btn btn-primary mt-2" data-nav="play">
          ${ICONS.play}<span>Start a Game</span>
        </button>
      </section>
      ${backupCard}
    `;
  }

  return `
    <h1 class="sr-only">Game History</h1>
    <div class="list-stack">
      ${state.history
        .map((game) => {
          const standings = getStandings(game);
          const winners = getGameWinners(game);
          const winnerIds = new Set(winners.map((w) => w.player.id));
          const winnerNames = winners.map((w) => w.player.name).join(' & ');
          return `
            <article class="history-card">
              <div class="history-head">
                <div>
                  <div class="history-winner">
                    ${ICONS.trophySolid}
                    <span>${escapeHtml(winnerNames)}</span>
                  </div>
                  <div class="history-date">
                    ${escapeHtml(formatDateTime(game.completedAt || game.updatedAt))} · ${game.players.length} player${game.players.length === 1 ? '' : 's'}
                  </div>
                </div>
                <button type="button" class="icon-btn icon-btn-sm icon-btn-danger" ${isAdmin()?'':'hidden'} data-delete-game="${escapeHtml(game.id)}" aria-label="Delete game">
                  ${ICONS.trash}
                </button>
              </div>
              <div class="history-players">
                ${standings
                  .map(
                    (row) => `
                    <span class="score-pill tabular ${winnerIds.has(row.player.id) ? 'is-winner' : ''}">
                      ${escapeHtml(row.player.name)} <strong>${row.total}</strong>
                    </span>
                  `
                  )
                  .join('')}
              </div>
              <button type="button" class="btn btn-secondary btn-sm btn-block" data-view-game="${escapeHtml(game.id)}">
                ${ICONS.list}<span>View Full Scorecard</span>
              </button>
            </article>
          `;
        })
        .join('')}
    </div>
    ${backupCard}
  `;
}

// ==========================================================================
// Modals
// ==========================================================================

function renderModal() {
  const m = state.modal;
  if (!m) {
    modalRootEl.innerHTML = '';
    return;
  }

  let title = '';
  let body = '';
  let footer = '';

  if (m.type === 'confirm') {
    title = m.title;
    body = `<p class="text-secondary">${escapeHtml(m.message)}</p>`;
    footer = `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
      <button type="button" class="btn ${m.danger ? 'btn-danger' : 'btn-primary'}" id="modal-confirm-btn">${escapeHtml(m.confirmLabel || 'Confirm')}</button>
    `;
  } else if (m.type === 'player_form') {
    title = m.playerId ? 'Edit Player' : 'Create Player';
    body = `
      <form id="modal-player-form" class="stack-md" novalidate>
        <div class="field">
          <label class="field-label" for="modal-player-name">Player Name *</label>
          <input type="text" id="modal-player-name" class="input" maxlength="30" placeholder="e.g. Mark" value="${escapeHtml(m.name)}" autocomplete="off" />
          ${m.error ? `<div class="field-error">${escapeHtml(m.error)}</div>` : ''}
        </div>
        <div class="field">
          <label class="field-label" for="modal-player-nick">Nickname (optional)</label>
          <input type="text" id="modal-player-nick" class="input" maxlength="20" placeholder="e.g. Bullseye" value="${escapeHtml(m.nickname)}" autocomplete="off" />
        </div>
        <div class="field">
          <span class="field-label">Badge Colour</span>
          <div class="color-swatches">
            ${AVATAR_COLORS.map(
              (c) => `
                <button
                  type="button"
                  class="color-swatch ${m.color === c ? 'is-selected' : ''}"
                  style="background:${c}"
                  data-pick-color="${c}"
                  aria-label="Pick colour ${c}"
                  aria-pressed="${m.color === c}"
                ></button>
              `
            ).join('')}
          </div>
        </div>
      </form>
    `;
    footer = `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
      <button type="submit" form="modal-player-form" class="btn btn-primary">${m.playerId ? 'Save Changes' : 'Create Player'}</button>
    `;
  } else if (m.type === 'standings') {
    const game = state.activeGame;
    const standings = getStandings(game);
    title = 'Current Standings';
    body = `
      ${renderStandingsTableHtml(game, standings)}
      <div class="list-stack mt-2">
        ${standings
          .map(
            (row) => `
            <div class="live-player-row ${row.rank === 1 && row.total > 0 ? 'is-current' : ''}">
              <span class="live-player-rank tabular ${row.rank === 1 && row.total > 0 ? 'is-first' : ''}">#${row.rank}</span>
              ${renderAvatar(row.player, 'avatar-sm')}
              <div style="flex:1;min-width:0;">
                <div class="live-player-name">${escapeHtml(row.player.name)}</div>
                <div class="live-player-meta tabular">
                  ${row.completedTargets}/20 targets · Avg ${formatAvg(row.average)} · Max possible ${row.maxPossible}
                </div>
              </div>
              <span class="live-player-score tabular">${row.total}</span>
            </div>
          `
          )
          .join('')}
      </div>
    `;
    footer = `<button type="button" class="btn btn-primary" data-modal-close>Close</button>`;
  } else if (m.type === 'edit_scores') {
    const game = state.activeGame;
    const selectedPid = m.playerId || game.players[0].id;
    const playerScores = game.scores[selectedPid];

    if (m.editingTarget !== null && m.editingTarget !== undefined) {
      const target = m.editingTarget;
      const mode = m.editMode;
      const dartSum = m.editDarts.reduce((s, v) => s + v, 0);
      title = `Edit Target #${target}`;
      body = `
        <div class="text-sm text-secondary">
          Player: <strong>${escapeHtml(game.players.find((p) => p.id === selectedPid)?.name || '')}</strong>
        </div>
        <div class="segmented">
          <button type="button" class="segmented-btn ${mode === 'darts' ? 'is-active' : ''}" data-edit-mode="darts">Individual Darts</button>
          <button type="button" class="segmented-btn ${mode === 'quick' ? 'is-active' : ''}" data-edit-mode="quick">Quick Score (0–9)</button>
        </div>
        ${
          mode === 'darts'
            ? `
              <div class="mt-2">
                ${[0, 1, 2]
                  .map(
                    (di) => `
                    <div class="edit-dart-row">
                      <span class="field-label">Dart ${di + 1}: <strong>${formatDartLabel(m.editDarts[di])} (${m.editDarts[di]})</strong></span>
                      <div class="edit-dart-options">
                        ${DART_OPTIONS.map(
                          (opt) => `
                            <button
                              type="button"
                              class="mini-opt ${m.editDarts[di] === opt.value ? 'is-selected' : ''}"
                              data-edit-dart-idx="${di}"
                              data-edit-dart-val="${opt.value}"
                            >${opt.label}</button>
                          `
                        ).join('')}
                      </div>
                    </div>
                  `
                  )
                  .join('')}
                <div class="text-center mt-2">
                  <span class="text-secondary text-sm">New Total: </span>
                  <strong class="text-gold tabular" style="font-size:1.3rem;">${dartSum} / 9</strong>
                </div>
              </div>
            `
            : `
              <div class="mt-2 stack-sm">
                <div class="quick-pad">
                  ${Array.from({ length: 10 }, (_, n) => {
                    const selected = m.editQuick === n;
                    return `
                      <button
                        type="button"
                        class="quick-num-btn tabular ${selected ? 'is-max' : ''}"
                        data-edit-quick-val="${n}"
                      >${n}</button>
                    `;
                  }).join('')}
                </div>
                <div class="text-center text-sm text-secondary mt-1">
                  Selected Score: <strong class="text-gold tabular">${m.editQuick} / 9</strong>
                </div>
              </div>
            `
        }
      `;
      footer = `
        <button type="button" class="btn btn-secondary" id="edit-target-back-btn">Back</button>
        <button type="button" class="btn btn-primary" id="edit-target-save-btn">Save Score</button>
      `;
    } else {
      title = 'Edit Previous Scores';
      body = `
        <div class="edit-player-tabs" role="tablist" aria-label="Select player to edit">
          ${game.players
            .map(
              (p) => `
              <button
                type="button"
                class="tab-chip ${p.id === selectedPid ? 'is-active' : ''}"
                data-edit-player-tab="${escapeHtml(p.id)}"
              >${escapeHtml(p.name)}</button>
            `
            )
            .join('')}
        </div>
        <div class="text-sm text-muted">
          Total: <strong class="text-green tabular">${getPlayerTotal(game, selectedPid)} / ${MAX_GAME_SCORE}</strong> · Tap any completed number to edit it.
        </div>
        <div>
          ${ROUNDS.map((r) => {
            const rScore = getPlayerRoundScore(game, selectedPid, r.index);
            return `
              <div class="edit-round-block">
                <div class="edit-round-title">
                  <span>${r.label} (${r.range})</span>
                  <span class="tabular">${rScore} / 36</span>
                </div>
                <div class="edit-targets-grid">
                  ${r.targets
                    .map((t) => {
                      const entry = playerScores[t];
                      const sub = entry.complete
                        ? entry.mode === 'darts'
                          ? entry.darts.map(formatDartShort).join('·')
                          : 'Quick'
                        : '—';
                      return `
                        <button
                          type="button"
                          class="edit-target-btn ${entry.complete ? 'is-editable' : ''}"
                          data-edit-target="${t}"
                          ${entry.complete ? '' : 'disabled'}
                        >
                          <span class="edit-target-num">#${t}</span>
                          <span class="edit-target-val tabular">${entry.complete ? entry.total : '—'}</span>
                          <span class="edit-target-sub">${sub}</span>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      footer = `<button type="button" class="btn btn-primary" data-modal-close>Done</button>`;
    }
  } else if (m.type === 'scorecard') {
    const game = state.history.find((g) => g.id === m.gameId);
    if (!game) {
      closeModal();
      return;
    }
    const standings = getStandings(game);
    const activePid = m.playerId || standings[0].player.id;
    title = 'Match Scorecard';
    body = `
      <div class="text-sm text-secondary">${escapeHtml(formatDateTime(game.completedAt || game.updatedAt))}</div>
      ${renderStandingsTableHtml(game, standings)}
      <div class="edit-player-tabs mt-2">
        ${standings
          .map(
            (row) => `
            <button
              type="button"
              class="tab-chip ${row.player.id === activePid ? 'is-active' : ''}"
              data-sc-player-tab="${escapeHtml(row.player.id)}"
            >${escapeHtml(row.player.name)}</button>
          `
          )
          .join('')}
      </div>
      <div>
        ${ROUNDS.map((r) => {
          const rScore = getPlayerRoundScore(game, activePid, r.index);
          return `
            <div class="edit-round-block">
              <div class="edit-round-title">
                <span>${r.label} (${r.range})</span>
                <span class="tabular">${rScore} / 36</span>
              </div>
              <div class="edit-targets-grid">
                ${r.targets
                  .map((t) => {
                    const entry = game.scores[activePid][t];
                    const sub = entry.mode === 'darts' ? entry.darts.map(formatDartShort).join('·') : 'Quick';
                    return `
                      <div class="edit-target-btn is-editable">
                        <span class="edit-target-num">#${t}</span>
                        <span class="edit-target-val tabular">${entry.total}</span>
                        <span class="edit-target-sub">${sub}</span>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    footer = `<button type="button" class="btn btn-primary" data-modal-close>Close</button>`;
  }

  modalRootEl.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title-el">
      <div class="modal-sheet">
        <div class="modal-header">
          <h2 class="modal-title" id="modal-title-el">${escapeHtml(title)}</h2>
          <button type="button" class="icon-btn icon-btn-sm" data-modal-close aria-label="Close">
            ${ICONS.close}
          </button>
        </div>
        <div class="modal-body">${body}</div>
        <div class="modal-footer">${footer}</div>
      </div>
    </div>
  `;

  if (m.type === 'player_form' && !m.error) {
    const input = document.getElementById('modal-player-name');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }
}

// ==========================================================================
// Master Render
// ==========================================================================

function render() {
  renderHeader();
  renderBottomNav();

  const isScoring =
    state.screen === 'play' && state.activeGame && state.activeGame.status === 'in_progress';
  mainEl.classList.toggle('is-scoring', Boolean(isScoring));

  if (state.screen === 'home') {
    mainEl.innerHTML = renderHomeScreen();
  } else if (state.screen === 'play') {
    if (state.activeGame && state.activeGame.status === 'in_progress') {
      mainEl.innerHTML = renderLiveScoringScreen();
    } else if (state.activeGame && state.activeGame.status === 'completed') {
      mainEl.innerHTML = renderGameCompleteScreen();
    } else {
      mainEl.innerHTML = renderSetupScreen();
    }
  } else if (state.screen === 'players') {
    mainEl.innerHTML = renderPlayersScreen();
  } else if (state.screen === 'leaderboard') {
    mainEl.innerHTML = renderLeaderboardScreen();
  } else if (state.screen === 'history') {
    mainEl.innerHTML = renderHistoryScreen();
  }

  renderModal();
}

// ==========================================================================
// Actions & Event Delegation
// ==========================================================================

function promptDiscardActiveGame(onConfirmed) {
  openModal({
    type: 'confirm',
    title: 'Cancel This Game?',
    message: 'This unfinished game will be discarded and its scores will not be saved to Game History.',
    confirmLabel: 'Discard Game',
    danger: true,
    onConfirm: onConfirmed
  });
}

function startNewGameSetup(preselectPlayers = null) {
  if (preselectPlayers) {
    const validIds = new Set(state.players.map((p) => p.id));
    state.setupOrderIds = preselectPlayers.map((p) => p.id).filter((id) => validIds.has(id));
  }
  state.activeGame = null;
  clearActiveGame();
  state.setupError = '';
  navigate('play');
}

function handleScoreDart(value) {
  if (!state.activeGame || state.activeGame.status === 'completed') return;
  const prevTurn = getCurrentTurn(state.activeGame);
  state.activeGame = recordDart(state.activeGame, value);
  persistActiveGame();

  if (state.activeGame.status === 'completed') {
    ensureGameRecordedInHistory(state.activeGame);
    showToast('Game complete! Sending result to cloud...', 'gold', 3200);
  } else {
    const nextTurn = getCurrentTurn(state.activeGame);
    if (nextTurn.roundIndex > prevTurn.roundIndex) {
      showToast(`${nextTurn.round.label}! Back to ${nextTurn.player.name}.`, 'gold', 2600);
    } else if (nextTurn.player.id !== prevTurn.player.id) {
      showToast(`Next up: ${nextTurn.player.name} (#${nextTurn.target})`, 'default', 2000);
    }
  }
  render();
}

function handleScoreQuick(value) {
  if (!state.activeGame || state.activeGame.status === 'completed') return;
  const prevTurn = getCurrentTurn(state.activeGame);
  state.activeGame = recordQuickScore(state.activeGame, value);
  persistActiveGame();

  if (state.activeGame.status === 'completed') {
    ensureGameRecordedInHistory(state.activeGame);
    showToast('Game complete! Sending result to cloud...', 'gold', 3200);
  } else {
    const nextTurn = getCurrentTurn(state.activeGame);
    if (nextTurn.roundIndex > prevTurn.roundIndex) {
      showToast(`${nextTurn.round.label}! Back to ${nextTurn.player.name}.`, 'gold', 2600);
    } else if (nextTurn.player.id !== prevTurn.player.id) {
      showToast(`Next up: ${nextTurn.player.name} (#${nextTurn.target})`, 'default', 2000);
    }
  }
  render();
}

function handleUndo() {
  if (!state.activeGame) return;
  const wasCompleted = state.activeGame.status === 'completed';
  const reverted = undoLastAction(state.activeGame);
  if (!reverted) return;
  if (wasCompleted) {
    removeGameFromHistory(state.activeGame.id);
  }
  state.activeGame = reverted;
  persistActiveGame();
  showToast('Last action undone.');
  render();
}

function openEditScoresModal() {
  if (!state.activeGame) return;
  const turn = getCurrentTurn(state.activeGame);
  openModal({
    type: 'edit_scores',
    playerId: turn?.player?.id || state.activeGame.players[0].id,
    editingTarget: null,
    editMode: 'darts',
    editDarts: [0, 0, 0],
    editQuick: 0
  });
}

function openPlayerModal(player = null) {
  openModal({
    type: 'player_form',
    playerId: player ? player.id : null,
    name: player ? player.name : '',
    nickname: player ? player.nickname || '' : '',
    color: player ? player.color : AVATAR_COLORS[state.players.length % AVATAR_COLORS.length],
    error: ''
  });
}

function handleExportBackup() {
  const payload = exportBackup();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `soper-dart-comp-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Backup file downloaded.');
}

// Global Click Delegation
document.addEventListener('click', (event) => {
  const btn = event.target.closest('button');
  if (!btn) {
    if (event.target.id === 'modal-backdrop') {
      closeModal();
    }
    return;
  }

  // Modal close / confirm
  if (btn.hasAttribute('data-modal-close')) {
    closeModal();
    return;
  }
  if (btn.id === 'modal-confirm-btn' && state.modal?.onConfirm) {
    const fn = state.modal.onConfirm;
    closeModal();
    fn();
    return;
  }

  // Navigation buttons
  if (btn.hasAttribute('data-nav')) {
    navigate(btn.dataset.nav);
    return;
  }

  // Header actions
  if (btn.id === 'hdr-standings-btn' || btn.id === 'score-standings-btn') {
    openModal({ type: 'standings' });
    return;
  }
  if (btn.id === 'hdr-save-btn' || btn.id === 'score-save-btn') {
    persistActiveGame();
    showToast('Game saved! You can resume anytime from Home.', 'default', 2800);
    navigate('home');
    return;
  }
  if (btn.id === 'hdr-cancel-btn' || btn.id === 'score-cancel-btn') {
    promptDiscardActiveGame(() => {
      state.activeGame = null;
      clearActiveGame();
      showToast('Game cancelled.', 'danger');
      navigate('home');
    });
    return;
  }
  if (btn.id === 'hdr-add-player-btn' || btn.id === 'players-create-btn') {
    if (!isAdmin()) { showToast('Only Mark can manage players.','danger'); return; }
    openPlayerModal();
    return;
  }

  // Home actions
  if (btn.id === 'home-play-btn') {
    if (state.activeGame && state.activeGame.status === 'in_progress') {
      openModal({
        type: 'confirm',
        title: 'Start a New Game?',
        message: 'You already have a saved game in progress. Starting a new game will replace it.',
        confirmLabel: 'Replace & Start New',
        danger: true,
        onConfirm: () => startNewGameSetup()
      });
    } else {
      startNewGameSetup();
    }
    return;
  }
  if (btn.id === 'home-resume-btn') {
    navigate('play');
    return;
  }
  if (btn.id === 'home-discard-btn') {
    promptDiscardActiveGame(() => {
      state.activeGame = null;
      clearActiveGame();
      showToast('Saved game discarded.', 'danger');
      render();
    });
    return;
  }

  // Setup actions
  if (btn.hasAttribute('data-toggle-player')) {
    const pid = btn.dataset.togglePlayer;
    const idx = state.setupOrderIds.indexOf(pid);
    if (idx !== -1) {
      state.setupOrderIds.splice(idx, 1);
    } else if (state.setupOrderIds.length < MAX_PLAYERS) {
      state.setupOrderIds.push(pid);
    }
    state.setupError = '';
    render();
    return;
  }
  if (btn.hasAttribute('data-remove-setup')) {
    const pid = btn.dataset.removeSetup;
    state.setupOrderIds = state.setupOrderIds.filter((id) => id !== pid);
    render();
    return;
  }
  if (btn.hasAttribute('data-move-up')) {
    const idx = Number(btn.dataset.moveUp);
    if (idx > 0) {
      const arr = state.setupOrderIds;
      [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
      render();
    }
    return;
  }
  if (btn.hasAttribute('data-move-down')) {
    const idx = Number(btn.dataset.moveDown);
    const arr = state.setupOrderIds;
    if (idx < arr.length - 1) {
      [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
      render();
    }
    return;
  }
  if (btn.id === 'setup-shuffle-btn') {
    const arr = [...state.setupOrderIds];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    state.setupOrderIds = arr;
    showToast('Playing order shuffled.');
    render();
    return;
  }
  if (btn.hasAttribute('data-setup-mode')) {
    state.prefs.scoringMode = btn.dataset.setupMode === 'quick' ? 'quick' : 'darts';
    persistPrefs();
    render();
    return;
  }
  if (btn.id === 'setup-start-btn') {
    const orderedPlayers = state.setupOrderIds.map((id) => getPlayerById(id)).filter(Boolean);
    try {
      state.activeGame = createGame(orderedPlayers, { scoringMode: state.prefs.scoringMode });
      persistActiveGame();
      state.setupError = '';
      render();
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      state.setupError = err.message;
      render();
    }
    return;
  }

  // Live scoring actions
  if (btn.hasAttribute('data-set-mode') && state.activeGame) {
    const mode = btn.dataset.setMode === 'quick' ? 'quick' : 'darts';
    state.activeGame.scoringMode = mode;
    state.prefs.scoringMode = mode;
    persistActiveGame();
    persistPrefs();
    render();
    return;
  }
  if (btn.hasAttribute('data-score-dart')) {
    handleScoreDart(Number(btn.dataset.scoreDart));
    return;
  }
  if (btn.hasAttribute('data-score-quick')) {
    handleScoreQuick(Number(btn.dataset.scoreQuick));
    return;
  }
  if (btn.id === 'score-undo-btn' || btn.id === 'complete-undo-btn') {
    if (state.activeGame?.status === 'completed') return;
    handleUndo();
    return;
  }
  if (btn.id === 'score-edit-btn' || btn.id === 'complete-edit-btn') {
    if (state.activeGame?.status === 'completed') return;
    openEditScoresModal();
    return;
  }

  // Complete screen actions
  if (btn.id === 'complete-rematch-btn') {
    const prevPlayers = state.activeGame ? state.activeGame.players : [];
    startNewGameSetup(prevPlayers);
    return;
  }
  if (btn.id === 'complete-leaders-btn') {
    state.activeGame = null;
    clearActiveGame();
    navigate('leaderboard');
    return;
  }
  if (btn.id === 'complete-home-btn') {
    state.activeGame = null;
    clearActiveGame();
    navigate('home');
    return;
  }

  // Players screen actions
  if (btn.hasAttribute('data-edit-player')) {
    if (!isAdmin()) return;
    const player = getPlayerById(btn.dataset.editPlayer);
    if (player) openPlayerModal(player);
    return;
  }
  if (btn.hasAttribute('data-delete-player')) {
    if (!isAdmin()) return;
    const player = getPlayerById(btn.dataset.deletePlayer);
    if (!player) return;
    openModal({
      type: 'confirm',
      title: `Delete ${player.name}?`,
      message: 'This removes the player profile from future games. Past game history will stay intact.',
      confirmLabel: 'Delete Player',
      danger: true,
      onConfirm: () => {
        state.players = state.players.filter((p) => p.id !== player.id);
        state.setupOrderIds = state.setupOrderIds.filter((id) => id !== player.id);
        deletePlayer(player.id).catch(err=>showToast('Player delete failed: '+err.message,'danger',5000));
        showToast(`${player.name} deleted.`);
        render();
      }
    });
    return;
  }

  // Modal: Player color swatch
  if (btn.hasAttribute('data-pick-color') && state.modal?.type === 'player_form') {
    const nameInput = document.getElementById('modal-player-name');
    const nickInput = document.getElementById('modal-player-nick');
    if (nameInput) state.modal.name = nameInput.value;
    if (nickInput) state.modal.nickname = nickInput.value;
    state.modal.color = btn.dataset.pickColor;
    renderModal();
    return;
  }

  // Modal: Edit scores
  if (state.modal?.type === 'edit_scores') {
    if (btn.hasAttribute('data-edit-player-tab')) {
      state.modal.playerId = btn.dataset.editPlayerTab;
      state.modal.editingTarget = null;
      renderModal();
      return;
    }
    if (btn.hasAttribute('data-edit-target')) {
      const target = Number(btn.dataset.editTarget);
      const entry = state.activeGame.scores[state.modal.playerId][target];
      state.modal.editingTarget = target;
      state.modal.editMode = entry.mode === 'quick' ? 'quick' : 'darts';
      state.modal.editDarts = entry.mode === 'darts' && entry.darts.length === 3 ? [...entry.darts] : [0, 0, 0];
      state.modal.editQuick = entry.total || 0;
      renderModal();
      return;
    }
    if (btn.id === 'edit-target-back-btn') {
      state.modal.editingTarget = null;
      renderModal();
      return;
    }
    if (btn.hasAttribute('data-edit-mode')) {
      state.modal.editMode = btn.dataset.editMode === 'quick' ? 'quick' : 'darts';
      if (state.modal.editMode === 'quick') {
        state.modal.editQuick = state.modal.editDarts.reduce((s, v) => s + v, 0);
      }
      renderModal();
      return;
    }
    if (btn.hasAttribute('data-edit-dart-idx')) {
      const idx = Number(btn.dataset.editDartIdx);
      const val = Number(btn.dataset.editDartVal);
      state.modal.editDarts[idx] = val;
      renderModal();
      return;
    }
    if (btn.hasAttribute('data-edit-quick-val')) {
      state.modal.editQuick = Number(btn.dataset.editQuickVal);
      renderModal();
      return;
    }
    if (btn.id === 'edit-target-save-btn') {
      if (state.activeGame?.status === 'completed') return;
      const { playerId, editingTarget, editMode, editDarts, editQuick } = state.modal;
      const payload =
        editMode === 'quick' ? { mode: 'quick', total: editQuick } : { mode: 'darts', darts: editDarts };
      state.activeGame = editTargetScore(state.activeGame, playerId, editingTarget, payload);
      persistActiveGame();
      if (state.activeGame.status === 'completed') {
        ensureGameRecordedInHistory(state.activeGame);
      }
      state.modal.editingTarget = null;
      showToast(`Target #${editingTarget} updated.`);
      render();
      return;
    }
  }

  // Leaderboard sort
  if (btn.hasAttribute('data-lb-sort')) {
    state.leaderboardSort = btn.dataset.lbSort;
    render();
    return;
  }

  // History actions
  if (btn.hasAttribute('data-view-game')) {
    openModal({ type: 'scorecard', gameId: btn.dataset.viewGame, playerId: null });
    return;
  }
  if (btn.hasAttribute('data-sc-player-tab') && state.modal?.type === 'scorecard') {
    state.modal.playerId = btn.dataset.scPlayerTab;
    renderModal();
    return;
  }
  if (btn.hasAttribute('data-delete-game')) {
    if (!isAdmin()) return;
    const gid = btn.dataset.deleteGame;
    openModal({
      type: 'confirm',
      title: 'Delete This Game?',
      message: 'This game will be permanently removed from Game History and Leaderboard calculations.',
      confirmLabel: 'Delete Game',
      danger: true,
      onConfirm: () => {
        removeGameFromHistory(gid);
        if (state.activeGame && state.activeGame.id === gid) {
          state.activeGame = null;
          clearActiveGame();
        }
        showToast('Game removed from history.');
        render();
      }
    });
    return;
  }
  if (btn.id === 'backup-export-btn') {
    handleExportBackup();
    return;
  }
  if (btn.id === 'backup-import-btn') {
    showToast('Import is disabled in cloud mode to protect shared results.','danger'); return;
    document.getElementById('backup-file-input')?.click();
  }
});

// Form Submissions
document.addEventListener('submit', (event) => {
  if (event.target.id === 'setup-quick-add-form') {
    if (!isAdmin()) { event.preventDefault(); showToast('Ask Mark to add a player.','danger'); return; }
    event.preventDefault();
    const input = document.getElementById('setup-new-player-input');
    const name = input ? input.value : '';
    const result = createPlayerProfile({ name }, state.players);
    if (!result.ok) {
      state.setupNewPlayerName = name;
      state.setupError = result.error;
      render();
      document.getElementById('setup-new-player-input')?.focus();
      return;
    }
    if (!isAdmin()) { showToast('Only Mark can add players.','danger'); return; }
    state.players.push(result.player);
    savePlayer(result.player).catch(err=>showToast('Player save failed: '+err.message,'danger',5000));
    if (state.setupOrderIds.length < MAX_PLAYERS) {
      state.setupOrderIds.push(result.player.id);
    }
    state.setupNewPlayerName = '';
    state.setupError = '';
    showToast(`Added ${result.player.name}.`);
    render();
    return;
  }

  if (event.target.id === 'modal-player-form' && state.modal?.type === 'player_form') {
    if (!isAdmin()) { event.preventDefault(); return; }
    event.preventDefault();
    const name = document.getElementById('modal-player-name')?.value || '';
    const nickname = (document.getElementById('modal-player-nick')?.value || '').trim().slice(0, 20);
    const { playerId, color } = state.modal;

    const check = validatePlayerName(name, state.players, playerId);
    if (!check.ok) {
      state.modal.name = name;
      state.modal.nickname = nickname;
      state.modal.error = check.error;
      renderModal();
      return;
    }

    if (playerId) {
      const idx = state.players.findIndex((p) => p.id === playerId);
      if (idx !== -1) {
        state.players[idx] = {
          ...state.players[idx],
          name: check.name,
          nickname,
          color
        };
        savePlayer(state.players[idx]).catch(err=>showToast('Player update failed: '+err.message,'danger',5000));
        showToast(`Updated ${check.name}.`);
      }
    } else {
      const created = createPlayerProfile({ name: check.name, nickname, color }, state.players);
      if (created.ok) {
        state.players.push(created.player);
        savePlayer(created.player).catch(err=>showToast('Player save failed: '+err.message,'danger',5000));
        showToast(`Created ${created.player.name}.`);
      }
    }
    closeModal();
    render();
  }
});

// Input handlers (search, backup file import)
document.addEventListener('input', (event) => {
  if (event.target.id === 'players-search-input') {
    const pos = event.target.selectionStart;
    state.playerSearch = event.target.value;
    render();
    const nextInput = document.getElementById('players-search-input');
    if (nextInput) {
      nextInput.focus();
      if (pos !== null) nextInput.setSelectionRange(pos, pos);
    }
  } else if (event.target.id === 'setup-new-player-input') {
    state.setupNewPlayerName = event.target.value;
  }
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'backup-file-input') {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = importBackup(parsed);
        if (!res.ok) {
          showToast(res.error, 'danger', 3400);
          return;
        }
        state.players = loadPlayers();
        state.history = loadHistory();
        state.activeGame = loadActiveGame();
        state.prefs = loadPreferences();
        showToast(`Restored ${res.playersCount} players & ${res.historyCount} games.`, 'gold', 3400);
        render();
      } catch {
        showToast('Could not read that backup file.', 'danger', 3200);
      }
    };
    reader.readAsText(file);
  }
});

// Escape closes active modal
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.modal) {
    closeModal();
  }
});

// Shared data subscriptions. Changes on Dad's phone appear on Mark's phone.
const cloudError = err => showToast('Cloud connection: '+err.message, 'danger', 6000);
subscribeCollection('players', rows => { state.players=rows; pruneSetupSelection(); render(); }, cloudError);
subscribeCollection('games', rows => { state.history=rows.filter(g=>g.status==='completed').sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt))); render(); }, cloudError);
// Initial render
render();
