import { useCallback, useEffect, useRef, useState } from 'react';
import type { Move } from 'chess.js';
import type { GameReviewResult, PositionEval } from '../types/chess';
import { StockfishEngine } from './engine';

interface Branch {
  root: string;
  moves: Move[];
  retry: boolean;
}

export function useVariation(depth: number, review: GameReviewResult | null) {
  const [branch, setBranch] = useState<Branch | null>(null);
  const [result, setResult] = useState<PositionEval | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const cache = useRef(new Map<string, PositionEval>());
  const gate = useRef<{ ready: Promise<void>; resume: () => void } | null>(null);
  const lastMove = branch?.moves.at(-1);
  const fen = lastMove?.after ?? branch?.root;

  const known = fen && review?.depth === depth
    ? review.startEval.fen === fen ? review.startEval : review.moves.find(m => m.fenAfter === fen)?.evalAfter
    : undefined;

  // Finish any in-flight position, then park the review at its next boundary.
  // No review scores, ply selections or IndexedDB records belong to the branch.
  const waitForGame = useCallback(async (signal: AbortSignal) => {
    while (gate.current && !signal.aborted) {
      const { ready, resume } = gate.current;
      signal.addEventListener('abort', resume, { once: true });
      await ready;
      signal.removeEventListener('abort', resume);
    }
    signal.throwIfAborted();
  }, []);

  function enter(next: Branch) {
    if (!gate.current) {
      let resume!: () => void;
      const ready = new Promise<void>(resolve => { resume = resolve; });
      gate.current = { ready, resume };
    }
    setBranch(next);
  }

  const release = useCallback(() => {
    gate.current?.resume();
    gate.current = null;
  }, []);

  const leave = useCallback(() => {
    release();
    setBranch(null);
  }, [release]);

  useEffect(() => release, [release]);
  useEffect(() => {
    setResult(null);
    setError('');
    if (!fen || known) return;
    const controller = new AbortController();
    const engine = new StockfishEngine(controller.signal, cache.current);
    const update = (evaluation: PositionEval) => {
      if (!controller.signal.aborted) setResult(evaluation);
    };
    engine.evaluate(fen, depth, update).then(update).catch(err => {
      if (!controller.signal.aborted) setError(err.message || 'Variation analysis failed.');
    }).finally(() => engine.dispose());
    return () => controller.abort();
  }, [fen, depth, attempt, known]);

  return {
    branch, fen, lastMove, error, waitForGame, leave,
    evaluation: known ?? (result?.fen === fen ? result : null),
    retrySearch: () => setAttempt(n => n + 1),
    startRetry: (root: string) => enter({ root, moves: [], retry: true }),
    play: (move: Move) => {
      const current = branch ?? { root: move.before, moves: [], retry: false };
      enter({ ...current, moves: [...current.moves, move] });
    },
    undo: () => branch && setBranch({ ...branch, moves: branch.moves.slice(0, -1) }),
    reset: () => branch && setBranch({ ...branch, moves: [] }),
  };
}
