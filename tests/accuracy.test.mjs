import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { classifyAndCommentMove, moveAccuracyFromWinLoss, summarizeSide } from '../src/lib/classifier.ts';
import { makeTerminalEval, mateToWinPct } from '../src/lib/engine.ts';
import { isBookSequence } from '../src/lib/openings.ts';
import { officialAccuracy } from '../src/lib/chesscom.ts';

function classify(color, before, after, bestMoveUci = null) {
  const chess = new Chess();
  if (color === 'b') chess.move('e4');
  const move = chess.move(color === 'w' ? 'd4' : 'c5');
  return classifyAndCommentMove({
    ...move, ply: color === 'w' ? 1 : 2, moveNumber: 1,
    fenBefore: move.before, fenAfter: move.after, uci: move.lan,
    evalBefore: { lines: [], mate: null, bestMoveUci, winPctWhite: before },
    evalAfter: { lines: [], mate: null, winPctWhite: after },
    legalMovesCount: 20, sanHistory: chess.history(),
  });
}

test('win probability losses are charged to the mover once and only for a worse move', () => {
  const white = classify('w', 60, 50);
  const black = classify('b', 50, 60);
  assert.equal(white.winPctLoss, 10);
  assert.equal(black.winPctLoss, 10);
  assert.equal(black.accuracy, 103.1668 * Math.exp(-0.04354 * 10) - 3.1669);
  assert.equal(classify('b', 60, 50).winPctLoss, 0);
  assert.equal(classify('b', 50, 60, 'c7c5').winPctLoss, 0);
  assert.equal(classify('b', 50, 60, 'e7e5').winPctLoss, 10);
  assert.equal(moveAccuracyFromWinLoss(100), 0);
});

test('volatility and harmonic averaging include only the selected side’s decisions', () => {
  const moves = Array.from({ length: 10 }, (_, i) => ({
    color: i % 2 ? 'b' : 'w',
    evalBefore: { winPctWhite: 50 },
    evalAfter: { winPctWhite: i === 9 ? 10 : 50 },
    classification: 'good',
    accuracy: i % 2 ? 10 : 100,
  }));
  moves[8].accuracy = 25;
  const side = summarizeSide(moves, 'w');
  // Four quiet positions (weight .5), one sharp position (weight 12).
  const weighted = (4 * .5 * 100 + 12 * 25) / 14;
  const harmonic = 5 / (4 / 100 + 1 / 25);
  assert.equal(side.accuracy, +((weighted + harmonic) / 2).toFixed(1));
  assert.equal(side.counts.good, 5);
  assert.equal(summarizeSide(moves, 'b').accuracy, 10);
});

test('mate chances and terminal results retain the White perspective', () => {
  assert(mateToWinPct(-2) < 1 && mateToWinPct(2) > 99);
  for (const [pgn, expected] of [
    ['1. f3 e5 2. g4 Qh4#', 0],
    ['1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#', 100],
  ]) {
    const chess = new Chess();
    chess.loadPgn(pgn);
    assert.equal(makeTerminalEval(chess.fen()).winPctWhite, expected);
  }
});

test('official scores preserve zero and missing API values fall back to estimates', () => {
  const accuracies = { white: 0, black: 95.8 };
  assert.deepEqual(officialAccuracy({ accuracies }), accuracies);
  assert.equal(officialAccuracy({ accuracies: { white: null, black: 60 } }), undefined);
});

test('extended theory and ECO fallback stop before unrelated middlegame moves', () => {
  const moves = 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 O-O d6 c3 O-O Re1 a6 Bb3 Ba7'.split(' ');
  assert(isBookSequence(moves));
  assert(!isBookSequence([...moves, 'h3'], 'Italian Game'));
  assert(isBookSequence(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'd6'], 'Italian Game'));
});
