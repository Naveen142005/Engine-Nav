import { Chess } from 'chess.js';
import type {
  AnalyzedMove,
  MoveClassification,
  PositionEval,
  SideSummary,
} from '../types/chess.ts';
import { createEmptyCounts } from '../types/chess.ts';
import { evalToWinPctWhite } from './engine.ts';
import { isBookSequence, lookupOpening } from './openings.ts';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export function formatEvalDisplay(ev: PositionEval | null | undefined, fen?: string): string {
  if (!ev) return '0.0';
  if (ev.mate !== null) {
    if (ev.mate === 0) {
      return ev.winPctWhite >= 50 ? '1-0' : '0-1';
    }
    const sign = ev.mate > 0 ? '+' : '-';
    return `${sign}M${Math.abs(ev.mate)}`;
  }
  if (ev.scoreCp === null) return '0.0';
  const pawns = ev.scoreCp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  const prefix = pawns > 0 ? '+' : '';
  if (Math.abs(pawns) >= 10) {
    return `${prefix}${pawns.toFixed(0)}`;
  }
  return `${prefix}${pawns.toFixed(1)}`;
}

export function pvUciToSan(fen: string, pvUci: string[], maxLen = 5): string[] {
  const result: string[] = [];
  try {
    const chess = new Chess(fen);
    for (let i = 0; i < Math.min(maxLen, pvUci.length); i++) {
      const uci = pvUci[i];
      if (!uci || uci.length < 4) break;
      const move = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (!move) break;
      result.push(move.san);
    }
  } catch {
    // Ignore malformed PV
  }
  return result;
}

export function moveAccuracyFromWinLoss(winPctLoss: number): number {
  const loss = Math.max(0, winPctLoss);
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

export function getMaterialScore(fen: string, color: 'w' | 'b'): number {
  const chess = new Chess(fen);
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color) {
        total += PIECE_VALUES[sq.type] ?? 0;
      }
    }
  }
  return total;
}

/**
 * Checks whether the moved piece (or another piece left hanging) is a genuine
 * tactical sacrifice (not a simple recapture or equal trade).
 */
function isMaterialSacrifice(
  fenBefore: string,
  fenAfter: string,
  moverColor: 'w' | 'b',
  fromSq: string,
  toSq: string,
  capturedPiece?: string
): boolean {
  try {
    const before = new Chess(fenBefore);
    const after = new Chess(fenAfter);
    const movedPiece = before.get(fromSq as never);
    if (!movedPiece || movedPiece.type === 'p' || movedPiece.type === 'k') {
      return false;
    }

    const oppColor: 'w' | 'b' = moverColor === 'w' ? 'b' : 'w';
    const movedValue = PIECE_VALUES[movedPiece.type] ?? 0;
    const capturedValue = capturedPiece ? (PIECE_VALUES[capturedPiece] ?? 0) : 0;

    // Material balance already down or moving a piece where it can be captured profitably
    const myMatBefore = getMaterialScore(fenBefore, moverColor);
    const oppMatBefore = getMaterialScore(fenBefore, oppColor);
    const myMatAfter = getMaterialScore(fenAfter, moverColor);
    const oppMatAfter = getMaterialScore(fenAfter, oppColor);

    const diffBefore = myMatBefore - oppMatBefore;
    const diffAfter = myMatAfter - oppMatAfter;

    // Check if the destination piece is attacked by opponent
    const oppAttackers = after.attackers(toSq as never, oppColor);
    if (oppAttackers.length === 0) return false;

    const myDefenders = after.attackers(toSq as never, moverColor);
    const minAttackerValue = Math.min(
      ...oppAttackers.map((sq) => PIECE_VALUES[after.get(sq as never)?.type ?? 'q'] ?? 9)
    );

    // Clear sacrifice: undefended non-pawn piece OR attacked by strictly weaker piece
    const hangsPiece = myDefenders.length === 0 || minAttackerValue < movedValue;
    if (!hangsPiece) return false;

    // Exclude trivial winning trades where we already took more valuable material
    if (capturedValue >= movedValue) return false;

    // Only count if material is roughly equal or sacrificed (not already up a queen)
    if (diffBefore >= 4 && diffAfter >= 4) return false;

    return true;
  } catch {
    return false;
  }
}

function getMoverWinPct(ev: PositionEval, moverColor: 'w' | 'b'): number {
  return moverColor === 'w' ? ev.winPctWhite : 100 - ev.winPctWhite;
}

function findMaterialHangingWarning(fenAfter: string, moverColor: 'w' | 'b'): string | null {
  try {
    const chess = new Chess(fenAfter);
    const oppColor: 'w' | 'b' = moverColor === 'w' ? 'b' : 'w';
    let worst: { type: string; sq: string; val: number } | null = null;

    for (const row of chess.board()) {
      for (const cell of row) {
        if (!cell || cell.color !== moverColor) continue;
        if (cell.type === 'p' || cell.type === 'k') continue;
        const attackers = chess.attackers(cell.square, oppColor);
        if (attackers.length === 0) continue;
        const defenders = chess.attackers(cell.square, moverColor);
        const minAtk = Math.min(
          ...attackers.map((sq) => PIECE_VALUES[chess.get(sq)?.type ?? 'q'] ?? 9)
        );
        const val = PIECE_VALUES[cell.type] ?? 0;
        if (defenders.length === 0 || minAtk < val) {
          if (!worst || val > worst.val) {
            worst = { type: cell.type, sq: cell.square, val };
          }
        }
      }
    }
    if (worst) {
      return `leaves the ${PIECE_NAMES[worst.type]} on ${worst.sq} vulnerable`;
    }
    return null;
  } catch {
    return null;
  }
}

export function classifyAndCommentMove(params: {
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: string;
  captured?: string;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: PositionEval;
  evalAfter: PositionEval;
  prevMoveClassification?: MoveClassification;
  sanHistory: string[];
  openingHint?: string;
  legalMovesCount: number;
  clock?: string;
}): AnalyzedMove {
  const {
    ply,
    moveNumber,
    color,
    san,
    uci,
    from,
    to,
    piece,
    captured,
    promotion,
    fenBefore,
    fenAfter,
    evalBefore,
    evalAfter,
    prevMoveClassification,
    sanHistory,
    legalMovesCount,
    clock,
  } = params;

  const isTopMove =
    evalBefore.bestMoveUci !== null &&
    evalBefore.bestMoveUci.toLowerCase() === uci.toLowerCase();

  const winBefore = getMoverWinPct(evalBefore, color);
  const winAfter = getMoverWinPct(evalAfter, color);
  const rawLoss = Math.max(0, winBefore - winAfter);
  // The chosen PV is already the baseline. A fresh horizon can move its
  // evaluation, but that change isn't a mistake by the player.
  const winPctLoss = isTopMove || legalMovesCount === 1 ? 0 : rawLoss;
  const accuracy = moveAccuracyFromWinLoss(winPctLoss);

  // Gap between best move and #2 move (for Great move detection)
  const line1 = evalBefore.lines[0];
  const line2 = evalBefore.lines[1];
  let secondBestGap = 0;
  if (line1 && line2) {
    const w1 = evalToWinPctWhite(line1.scoreCp, line1.mate);
    const w2 = evalToWinPctWhite(line2.scoreCp, line2.mate);
    const m1 = color === 'w' ? w1 : 100 - w1;
    const m2 = color === 'w' ? w2 : 100 - w2;
    secondBestGap = Math.max(0, m1 - m2);
  }

  const opening = lookupOpening(sanHistory);
  const inBook = isBookSequence(sanHistory, params.openingHint);

  let classification: MoveClassification;

  if (legalMovesCount === 1) {
    classification = 'forced';
  } else if (inBook && winPctLoss <= 9) {
    classification = 'book';
  } else {
    const isSacrifice =
      winPctLoss <= 3.5 &&
      winAfter >= 42 &&
      winBefore <= 92 &&
      isMaterialSacrifice(fenBefore, fenAfter, color, from, to, captured);

    const oppBlunderedPrev =
      prevMoveClassification === 'blunder' || prevMoveClassification === 'mistake';

    const missedForcedMate =
      evalBefore.mate !== null &&
      ((color === 'w' && evalBefore.mate > 0) ||
        (color === 'b' && evalBefore.mate < 0)) &&
      evalAfter.mate !== 0 &&
      (evalAfter.mate === null ||
        (color === 'w' && evalAfter.mate <= 0) ||
        (color === 'b' && evalAfter.mate >= 0));

    if (isSacrifice && (isTopMove || winPctLoss <= 2.2) && ply >= 8) {
      classification = 'brilliant';
    } else if (
      isTopMove &&
      secondBestGap >= 11 &&
      winAfter >= 40 &&
      winBefore <= 95 &&
      ply >= 6
    ) {
      classification = 'great';
    } else if (isTopMove || winPctLoss <= 0.6) {
      classification = 'best';
    } else if (winPctLoss <= 2.5) {
      classification = 'excellent';
    } else if (winPctLoss <= 5.5) {
      classification = 'good';
    } else if (
      (oppBlunderedPrev && winPctLoss >= 10 && winAfter >= 35) ||
      (missedForcedMate && winAfter >= 55)
    ) {
      classification = 'miss';
    } else if (winPctLoss <= 10.5) {
      classification = 'inaccuracy';
    } else if (winPctLoss <= 20) {
      classification = 'mistake';
    } else {
      classification = 'blunder';
    }
  }

  const bestPvSan = evalBefore.lines[0]
    ? pvUciToSan(fenBefore, evalBefore.lines[0].pv, 5)
    : [];

  const comment = buildCoachComment({
    san,
    classification,
    bestMoveSan: evalBefore.bestMoveSan,
    piece,
    captured,
    promotion,
    to,
    winBefore,
    winAfter,
    winPctLoss,
    evalBefore,
    evalAfter,
    color,
    fenAfter,
    openingName: opening?.name ?? params.openingHint,
  });

  return {
    ply,
    moveNumber,
    color,
    san,
    uci,
    from,
    to,
    promotion,
    piece,
    captured,
    fenBefore,
    fenAfter,
    evalBefore,
    evalAfter,
    bestMoveUci: evalBefore.bestMoveUci,
    bestMoveSan: evalBefore.bestMoveSan,
    bestPvSan,
    winPctLoss,
    accuracy,
    classification,
    comment,
    openingName: opening?.name ?? params.openingHint,
    clock,
  };
}

function buildCoachComment(ctx: {
  san: string;
  classification: MoveClassification;
  bestMoveSan: string | null;
  piece: string;
  captured?: string;
  promotion?: string;
  to: string;
  winBefore: number;
  winAfter: number;
  winPctLoss: number;
  evalBefore: PositionEval;
  evalAfter: PositionEval;
  color: 'w' | 'b';
  fenAfter: string;
  openingName?: string;
}): string {
  const {
    san,
    classification,
    bestMoveSan,
    piece,
    captured,
    promotion,
    to,
    evalBefore,
    evalAfter,
    color,
    fenAfter,
    openingName,
  } = ctx;

  const isCheckmate = san.endsWith('#');
  const isCheck = san.endsWith('+');
  const isCastle = san === 'O-O' || san === 'O-O-O';
  const pieceName = PIECE_NAMES[piece] ?? 'piece';

  if (isCheckmate) {
    return `${san} delivers checkmate and wins the game!`;
  }

  const mateBeforeForMover =
    evalBefore.mate !== null &&
    ((color === 'w' && evalBefore.mate > 0) || (color === 'b' && evalBefore.mate < 0));
  const mateAfterForMover =
    evalAfter.mate !== null &&
    ((color === 'w' && evalAfter.mate > 0) || (color === 'b' && evalAfter.mate < 0));
  const mateAfterForOpp =
    evalAfter.mate !== null &&
    ((color === 'w' && evalAfter.mate < 0) || (color === 'b' && evalAfter.mate > 0));

  switch (classification) {
    case 'book':
      return openingName
        ? `A theory move in the ${openingName}.`
        : `${san} is a standard opening book move.`;

    case 'forced':
      return `${san} is the only legal move in this position.`;

    case 'brilliant':
      return `What a move! ${san} sacrifices material for a powerful tactical advantage.`;

    case 'great':
      return `Great find! ${san} is the only move that keeps you in control here.`;

    case 'best':
      if (mateAfterForMover && evalAfter.mate !== null) {
        return `${san} is the best move — forcing checkmate in ${Math.abs(evalAfter.mate)}!`;
      }
      if (promotion) return `${san} promotes to a stronger piece and is the engine's top choice.`;
      if (isCastle) return `${san} gets your king to safety and activates your rook.`;
      if (isCheck) return `${san} is the strongest move, putting the king under pressure.`;
      if (captured) return `${san} wins key material and is the strongest continuation.`;
      return `${san} is the best move according to Stockfish.`;

    case 'excellent':
      return `${san} is an excellent move — practically just as strong as ${bestMoveSan ?? 'the top line'}.`;

    case 'good':
      return `${san} is a solid, playable move.${bestMoveSan && bestMoveSan !== san ? ` ${bestMoveSan} was slightly stronger.` : ''}`;

    case 'inaccuracy': {
      const hint = bestMoveSan && bestMoveSan !== san ? ` Better was ${bestMoveSan}.` : '';
      return `${san} is a small inaccuracy that gives your opponent a little more counterplay.${hint}`;
    }

    case 'mistake': {
      const hang = findMaterialHangingWarning(fenAfter, color);
      const hint = bestMoveSan && bestMoveSan !== san ? ` ${bestMoveSan} was much better.` : '';
      if (hang) {
        return `${san} is a mistake — it ${hang}.${hint}`;
      }
      return `${san} lets your position slip significantly.${hint}`;
    }

    case 'miss': {
      const hint = bestMoveSan && bestMoveSan !== san ? ` ${bestMoveSan} would have seized the advantage.` : '';
      if (mateBeforeForMover && !mateAfterForMover) {
        return `You had a forced checkmate in ${Math.abs(evalBefore.mate!)}, and ${san} lets it slip.${hint}`;
      }
      return `${san} missed a big opportunity to punish your opponent's last move.${hint}`;
    }

    case 'blunder': {
      const hint = bestMoveSan && bestMoveSan !== san ? ` Best was ${bestMoveSan}.` : '';
      if (mateAfterForOpp && evalAfter.mate !== null) {
        return `${san} is a blunder — it allows forced checkmate in ${Math.abs(evalAfter.mate)}.${hint}`;
      }
      const hang = findMaterialHangingWarning(fenAfter, color);
      if (hang) {
        return `${san} is a blunder that ${hang}.${hint}`;
      }
      if (piece === 'q' && captured) {
        return `${san} is a major blunder losing decisive material on ${to}.${hint}`;
      }
      return `${san} severely worsens the position for the ${pieceName}.${hint}`;
    }
  }
}

export function summarizeSide(
  moves: AnalyzedMove[],
  color: 'w' | 'b',
  playerRating?: number
): SideSummary {
  const counts = createEmptyCounts();
  const sideMoves = moves.filter((m) => m.color === color);
  if (sideMoves.length === 0) {
    return {
      accuracy: 100,
      counts,
      estimatedElo: playerRating ?? 1200,
    };
  }

  // Use both players' positions to measure local volatility. Only the
  // player's own decisions contribute accuracy samples, once each.
  const chances = [moves[0].evalBefore.winPctWhite, ...moves.map(m => m.evalAfter.winPctWhite)];
  const radius = Math.min(6, Math.max(2, Math.round(moves.length / 20)));
  let weighted = 0;
  let weightSum = 0;
  let reciprocalSum = 0;
  for (const [index, move] of moves.entries()) {
    if (move.color !== color) continue;
    counts[move.classification]++;
    const window = chances.slice(Math.max(0, index - radius), index + radius + 2);
    const mean = window.reduce((sum, x) => sum + x, 0) / window.length;
    const variance = window.reduce((sum, x) => sum + (x - mean) ** 2, 0) / window.length;
    const weight = Math.min(12, Math.max(0.5, Math.sqrt(variance)));
    weighted += move.accuracy * weight;
    weightSum += weight;
    // A single zero would otherwise force the entire harmonic mean to zero.
    reciprocalSum += 1 / Math.max(1, move.accuracy);
  }
  const harmonic = sideMoves.length / reciprocalSum;
  const accuracy = Number(((weighted / weightSum + harmonic) / 2).toFixed(1));

  // Simple Chess.com-style performance estimate anchored around player rating
  const base = playerRating && playerRating > 100 ? playerRating : 1200;
  const delta = (accuracy - 75) * 14;
  const estimatedElo = Math.max(
    100,
    Math.min(3500, Math.round((base * 0.55 + (1400 + delta) * 0.45) / 50) * 50)
  );

  return { accuracy, counts, estimatedElo };
}
