import React from 'react';
import {
  CLASSIFICATION_META,
  type AnalyzedMove,
  type PositionEval,
} from '../types/chess';

interface EvalGraphProps {
  startEval: PositionEval | null;
  moves: AnalyzedMove[];
  totalPlies: number;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({
  startEval,
  moves,
  totalPlies,
  currentPly,
  onSelectPly,
}) => {
  const width = 360;
  const height = 74;
  const denom = Math.max(1, totalPlies);

  const points: { ply: number; winPct: number; x: number; y: number; move?: AnalyzedMove }[] = [];
  const startWin = startEval?.winPctWhite ?? 50;
  points.push({
    ply: 0,
    winPct: startWin,
    x: 0,
    y: height - (startWin / 100) * height,
  });

  for (const m of moves) {
    const winPct = m.evalAfter.winPctWhite;
    points.push({
      ply: m.ply,
      winPct,
      x: (m.ply / denom) * width,
      y: height - (winPct / 100) * height,
      move: m,
    });
  }

  const linePath =
    points.length > 1
      ? points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
      : `M0,${height / 2} L${width},${height / 2}`;

  const lastX = points[points.length - 1]?.x ?? 0;
  const areaPath =
    points.length > 1
      ? `${linePath} L${lastX.toFixed(1)},${height} L0,${height} Z`
      : '';

  const currentX = (currentPly / denom) * width;

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetPly = Math.round(relX * denom);
    const maxAvail = moves.length > 0 ? moves[moves.length - 1].ply : 0;
    onSelectPly(Math.min(targetPly, maxAvail));
  };

  const notableMoves = points.filter(
    (p) =>
      p.move &&
      (p.move.classification === 'blunder' ||
        p.move.classification === 'miss' ||
        p.move.classification === 'brilliant' ||
        p.move.classification === 'great')
  );

  return (
    <div className="w-full rounded-[4px] overflow-hidden bg-[#1e1d1a] border border-[#3a3733]">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full h-[68px] cursor-pointer"
        preserveAspectRatio="none"
        onClick={handleClick}
        role="img"
        aria-label="Game evaluation graph"
      >
        {/* Subtle 50/50 center line */}
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="#46433e"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* White advantage fill */}
        {areaPath && <path d={areaPath} fill="#e8e6e1" fillOpacity="0.88" />}

        {/* Eval line */}
        <path
          d={linePath}
          fill="none"
          stroke="#b8b5af"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />

        {/* Current ply cursor */}
        <line
          x1={currentX}
          y1="0"
          x2={currentX}
          y2={height}
          stroke="#81b64c"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />

        {/* Key moment markers */}
        {notableMoves.map((p) => (
          <circle
            key={p.ply}
            cx={p.x}
            cy={Math.max(4, Math.min(height - 4, p.y))}
            r="3"
            fill={CLASSIFICATION_META[p.move!.classification].bgColor}
            stroke="#1e1d1a"
            strokeWidth="1"
          />
        ))}
      </svg>
    </div>
  );
};
