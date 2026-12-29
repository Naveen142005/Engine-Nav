import type { AnalyzedMove } from '../types/chess';
import type { useVariation } from '../lib/useVariation';
import { pvUciToSan } from '../lib/classifier';

interface Props {
  variation: ReturnType<typeof useVariation>;
  original: AnalyzedMove | null;
}

export function VariationControls({ variation, original }: Props) {
  const { branch, evaluation, error, retrySearch, reset, undo, leave } = variation;
  if (!branch) return null;
  const first = branch.moves[0];
  const line = evaluation?.lines[0];
  const preview = line && pvUciToSan(evaluation.fen, line.pv, 6).join(' ');
  const retry = branch.retry && original;
  const button = 'btn-chess-secondary rounded-[4px] px-2 h-11 font-semibold cursor-pointer';
  return (
    <section className="p-2 rounded-[5px] bg-[#262421] text-xs space-y-2" aria-label="Exploring variation">
      <div className="flex items-center gap-2">
        <strong className="shrink-0 text-[#a5cf7b]">Exploring variation</strong>
        <span className="truncate">{branch.moves.slice(-5).map(m => m.san).join(' ')}</span>
      </div>
      <div className="flex gap-1.5">
        <button className={button} onClick={undo} disabled={!first}>Undo</button>
        <button className={button} onClick={reset} disabled={!first}>Reset to Move</button>
        <button className="btn-chess-primary flex-1 rounded-[4px] px-1 font-bold cursor-pointer" onClick={leave}>Back to Game</button>
      </div>
      {retry && <p>{!first ? `Find a better move than ${retry.san}.`
        : first.lan === retry.bestMoveUci ? `Correct! ${first.san} was best.` : `Best was ${retry.bestMoveSan}. Reset to try again.`}</p>}
      {(!retry || first) && <div className="tabular-nums" aria-live="polite">
        {error ? <><span role="alert">{error}</span> <button className={button} onClick={retrySearch}>Retry</button></>
          : !evaluation ? 'Analyzing with Stockfish 19…'
          : preview ? <>Best line · d{evaluation.depth} <strong className="ml-1">{preview}</strong></>
          : evaluation.mate === 0 ? 'Checkmate' : 'Draw'}
      </div>}
    </section>
  );
}
