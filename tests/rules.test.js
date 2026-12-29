import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_GAME_SCORE,
  MAX_PLAYERS,
  ROUNDS,
  computeLeaderboard,
  computePlayerStats,
  createGame,
  createPlayerProfile,
  editTargetScore,
  getCurrentTurn,
  getGameWinners,
  getPlayerRoundScore,
  getPlayerTotal,
  getStandings,
  recordDart,
  recordQuickScore,
  undoLastAction,
  validateGamePlayers
} from '../js/rules.js';

function makePlayers(count) {
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const res = createPlayerProfile({ name: `Player ${i + 1}` }, list);
    assert.equal(res.ok, true);
    list.push(res.player);
  }
  return list;
}

test('prevents duplicate player names case-insensitively', () => {
  const first = createPlayerProfile({ name: 'Mark' }, []);
  assert.equal(first.ok, true);

  const dup = createPlayerProfile({ name: '  mark  ' }, [first.player]);
  assert.equal(dup.ok, false);
  assert.match(dup.error, /already exists/i);
});

test('validates 1 to 10 players and rejects duplicates in same game', () => {
  assert.equal(validateGamePlayers([]).ok, false);
  assert.equal(validateGamePlayers(makePlayers(1)).ok, true);
  assert.equal(validateGamePlayers(makePlayers(MAX_PLAYERS)).ok, true);
  assert.equal(validateGamePlayers(makePlayers(11)).ok, false);

  const p = makePlayers(1)[0];
  assert.equal(validateGamePlayers([p, p]).ok, false);
});

test('rotates players correctly: 4 numbers per player per round, returning to Player 1', () => {
  const players = makePlayers(3);
  let game = createGame(players);

  // Player 1 throws Round 1: targets 1, 2, 3, 4
  for (const expectedTarget of [1, 2, 3, 4]) {
    const turn = getCurrentTurn(game);
    assert.equal(turn.roundNumber, 1);
    assert.equal(turn.player.id, players[0].id);
    assert.equal(turn.target, expectedTarget);
    game = recordDart(game, 1);
    game = recordDart(game, 2);
    game = recordDart(game, 0);
  }

  // After #4, switches to Player 2 on target #1 in Round 1
  let turn = getCurrentTurn(game);
  assert.equal(turn.roundNumber, 1);
  assert.equal(turn.player.id, players[1].id);
  assert.equal(turn.target, 1);

  // Complete Player 2 (Round 1) via quick score
  for (let i = 0; i < 4; i += 1) {
    game = recordQuickScore(game, 4);
  }
  turn = getCurrentTurn(game);
  assert.equal(turn.roundNumber, 1);
  assert.equal(turn.player.id, players[2].id);
  assert.equal(turn.target, 1);

  // Complete Player 3 (Round 1) via quick score -> returns to Player 1 for Round 2 (#5)
  for (let i = 0; i < 4; i += 1) {
    game = recordQuickScore(game, 5);
  }
  turn = getCurrentTurn(game);
  assert.equal(turn.roundNumber, 2);
  assert.equal(turn.player.id, players[0].id);
  assert.equal(turn.target, 5);
  assert.equal(ROUNDS[1].targets[0], 5);
});

test('solo perfect game scores exactly 180 and marks completed', () => {
  const [p1] = makePlayers(1);
  let game = createGame([p1]);

  // 20 targets * 3 triples = 60 darts = 180 points
  for (let target = 1; target <= 20; target += 1) {
    assert.equal(getCurrentTurn(game).target, target);
    game = recordDart(game, 3);
    game = recordDart(game, 3);
    game = recordDart(game, 3);
  }

  assert.equal(game.status, 'completed');
  assert.equal(getPlayerTotal(game, p1.id), MAX_GAME_SCORE);
  for (let r = 0; r < 5; r += 1) {
    assert.equal(getPlayerRoundScore(game, p1.id, r), 36);
  }
});

test('undo works accurately across darts, targets, players, rounds, and completion', () => {
  const players = makePlayers(2);
  let game = createGame(players);

  // Complete Player 1 Round 1 (#1-#4) with quick score
  game = recordQuickScore(game, 6);
  game = recordQuickScore(game, 7);
  game = recordQuickScore(game, 8);
  game = recordQuickScore(game, 9);

  // Now Player 2, Target #1, Dart 1
  assert.equal(getCurrentTurn(game).player.id, players[1].id);
  assert.equal(getCurrentTurn(game).target, 1);

  // Undo should return to Player 1, Target #4 with score reset to 0
  game = undoLastAction(game);
  assert.equal(getCurrentTurn(game).player.id, players[0].id);
  assert.equal(getCurrentTurn(game).target, 4);
  assert.equal(getPlayerTotal(game, players[0].id), 21);

  // Throw 1 single dart, then quick score overrides -> undo should restore the 1 single dart!
  game = recordDart(game, 1);
  assert.equal(getCurrentTurn(game).dartNumber, 2);
  game = recordQuickScore(game, 9);
  assert.equal(getCurrentTurn(game).player.id, players[1].id);

  game = undoLastAction(game);
  assert.equal(getCurrentTurn(game).player.id, players[0].id);
  assert.equal(getCurrentTurn(game).target, 4);
  assert.equal(getCurrentTurn(game).dartNumber, 2);
  assert.equal(game.scores[players[0].id][4].total, 1);

  // Finish full game and verify undo reopens completed game
  game = recordQuickScore(game, 5);
  while (game.status !== 'completed') {
    game = recordQuickScore(game, 3);
  }
  assert.equal(game.status, 'completed');
  game = undoLastAction(game);
  assert.equal(game.status, 'in_progress');
  assert.equal(getCurrentTurn(game).roundNumber, 5);
  assert.equal(getCurrentTurn(game).target, 20);
  assert.equal(getCurrentTurn(game).player.id, players[1].id);
});

test('editTargetScore recalculates totals without shifting turn position', () => {
  const players = makePlayers(2);
  let game = createGame(players);

  game = recordDart(game, 1);
  game = recordDart(game, 1);
  game = recordDart(game, 1); // total 3 on #1
  game = recordDart(game, 2); // mid-turn on #2

  const turnBefore = getCurrentTurn(game);
  game = editTargetScore(game, players[0].id, 1, { mode: 'darts', darts: [3, 3, 2] });
  const turnAfter = getCurrentTurn(game);

  assert.equal(getPlayerTotal(game, players[0].id), 10); // 8 + 2
  assert.equal(turnAfter.target, turnBefore.target);
  assert.equal(turnAfter.dartNumber, turnBefore.dartNumber);

  game = editTargetScore(game, players[0].id, 1, { mode: 'quick', total: 9 });
  assert.equal(getPlayerTotal(game, players[0].id), 11); // 9 + 2
});

test('handles ties in standings, joint winners, and empty/real leaderboard', () => {
  assert.equal(computeLeaderboard([], []).hasGames, false);

  const players = makePlayers(2);
  let game = createGame(players);
  while (game.status !== 'completed') {
    game = recordQuickScore(game, 4); // Both score 80
  }

  const standings = getStandings(game);
  assert.equal(standings[0].rank, 1);
  assert.equal(standings[1].rank, 1);
  assert.equal(getGameWinners(game).length, 2);

  const board = computeLeaderboard([game], players, 'wins');
  assert.equal(board.hasGames, true);
  assert.equal(board.totalGames, 1);
  assert.equal(board.records.highestGame.score, 80);

  const stats = computePlayerStats(players[0].id, [game]);
  assert.equal(stats.gamesPlayed, 1);
  assert.equal(stats.wins, 1);
  assert.equal(stats.bestScore, 80);
  assert.equal(stats.averageScore, 80);
});

test('rejects invalid dart and quick score inputs', () => {
  const [p1] = makePlayers(1);
  const game = createGame([p1]);
  assert.throws(() => recordDart(game, -1));
  assert.throws(() => recordDart(game, 4));
  assert.throws(() => recordQuickScore(game, -1));
  assert.throws(() => recordQuickScore(game, 10));
});
