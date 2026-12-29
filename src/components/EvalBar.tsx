import type { PositionEval } from '../types/chess';
import { formatEvalDisplay } from '../lib/classifier';

export function EvalBar({ evaluation, flipped }: { evaluation: PositionEval | null; flipped: boolean }) {
  const chance = evaluation?.winPctWhite ?? 50;
  const mate = evaluation?.mate ?? null;
  // Mate distances are signed for White. At checkmate both signs are zero,
  // so use the terminal result recorded by the engine.
  const whiteAhead = mate === null || mate === 0 ? chance >= 50 : mate > 0;
  const whiteWidth = mate === null ? Math.min(96, Math.max(4, chance)) : whiteAhead ? 100 : 0;
  const label = mate ? `M${Math.abs(mate)}` : evaluation ? formatEvalDisplay(evaluation) : '—';

  return (
    <div aria-label={`Evaluation ${label}`}
      className="relative h-5 mb-1 shrink-0 rounded-[3px] overflow-hidden bg-[#403d39] select-none">
      <div className={`absolute inset-y-0 bg-[#eeedea] ${mate === null ? 'transition-[width] duration-300 ease-out' : ''} ${flipped ? 'right-0' : 'left-0'}`}
        style={{ width: whiteWidth + '%' }} />
      {mate === null && <span className="absolute inset-y-0 left-1/2 w-px bg-black/25" />}
      <span className={`absolute px-2 text-[12px] leading-5 font-extrabold tabular-nums ${whiteAhead !== flipped ? 'left-0' : 'right-0'} ${whiteAhead ? 'text-[#262421]' : 'text-white'}`}>
        {label}
      </span>
    </div>
  );
}
