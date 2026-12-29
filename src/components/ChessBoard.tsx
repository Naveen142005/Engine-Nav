import React, { useMemo, useRef, useState } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import { CLASSIFICATION_META, type MoveClassification } from '../types/chess';
import { ChessPiece } from './ChessPieces';
import { ClassificationBadge } from './ClassificationBadge';

export interface BoardArrow {
  from: string;
  to: string;
  color?: string;
}

interface ChessBoardProps {
  fen: string;
  flipped: boolean;
  lastMove?: { from: string; to: string } | null;
  classification?: MoveClassification | null;
  arrows?: BoardArrow[];
  onMove: (move: Move) => void;
  onInteract: () => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToCoords(square: string, flipped: boolean): { x: number; y: number } {
  const fileIdx = FILES.indexOf(square[0]);
  const rankIdx = RANKS.indexOf(square[1]);
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { x: (col + 0.5) * 100, y: (row + 0.5) * 100 };
}

function buildArrowPolygon(
  from: { x: number; y: number },
  to: { x: number; y: number }
): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return '';
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const shaftWidth = 10.5;
  const headWidth = 24;
  const headLength = 30;
  const startOffset = 14;
  const endOffset = 8;

  const sx = from.x + ux * startOffset;
  const sy = from.y + uy * startOffset;
  const ex = to.x - ux * endOffset;
  const ey = to.y - uy * endOffset;
  const bx = ex - ux * headLength;
  const by = ey - uy * headLength;

  const pts = [
    [sx + px * shaftWidth, sy + py * shaftWidth],
    [bx + px * shaftWidth, by + py * shaftWidth],
    [bx + px * headWidth, by + py * headWidth],
    [ex, ey],
    [bx - px * headWidth, by - py * headWidth],
    [bx - px * shaftWidth, by - py * shaftWidth],
    [sx - px * shaftWidth, sy - py * shaftWidth],
  ];

  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  flipped,
  lastMove,
  classification,
  arrows = [],
  onMove,
  onInteract,
}) => {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = chess.board();
  const checkedKingSquare = chess.isCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null;
  const [selectedSquare, select] = useState<Square | null>(null);
  const [promotions, setPromotions] = useState<Move[]>([]);
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number } | null>(null);
  const pointer = useRef<{ id: number; from: Square; x: number; y: number } | null>(null);
  const ignoreClick = useRef(false);
  const legal = useMemo(() => selectedSquare
    ? chess.moves({ square: selectedSquare, verbose: true }) : [], [chess, selectedSquare]);

  function tryMove(from: Square, to: Square) {
    const choices = chess.moves({ square: from, verbose: true }).filter(m => m.to === to);
    select(null);
    if (choices.length > 1) setPromotions(choices);
    else if (choices.length === 1) onMove(choices[0]);
  }

  function click(sq: Square) {
    if (ignoreClick.current) { ignoreClick.current = false; return; }
    if (promotions.length) return;
    if (chess.get(sq)?.color === chess.turn()) {
      onInteract();
      select(sq === selectedSquare ? null : sq);
    } else if (selectedSquare) tryMove(selectedSquare, sq);
  }

  function begin(event: React.PointerEvent<HTMLDivElement>, from: Square) {
    ignoreClick.current = false;
    if (event.button !== 0 || pointer.current || promotions.length || chess.get(from)?.color !== chess.turn()) return;
    onInteract();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { from, id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function track(event: React.PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    if (!drag && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5) return;
    const rect = event.currentTarget.getBoundingClientRect();
    select(start.from);
    setDrag({ from: start.from, x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  function release(event: React.PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    pointer.current = null;
    setDrag(null);
    if (!drag && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5) return;
    ignoreClick.current = true;
    const rect = event.currentTarget.getBoundingClientRect();
    const col = Math.floor(8 * (event.clientX - rect.left) / rect.width);
    const row = Math.floor(8 * (event.clientY - rect.top) / rect.height);
    if (col < 0 || col > 7 || row < 0 || row > 7) { select(null); return; }
    tryMove(start.from, (FILES[cols[col]] + RANKS[rows[row]]) as Square);
  }

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const classColor = classification ? CLASSIFICATION_META[classification].color : null;
  const held = drag && chess.get(drag.from);

  return (
    <div onPointerMove={track} onPointerUp={release}
      onPointerCancel={() => { pointer.current = null; setDrag(null); select(null); }}
      className="relative isolate aspect-square w-full select-none rounded-[4px] overflow-hidden shadow-[0_6px_22px_rgba(0,0,0,0.45)]">
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {rows.map((r, visualRow) =>
          cols.map((c, visualCol) => {
            const cell = board[r][c];
            const sq = `${FILES[c]}${RANKS[r]}` as Square;
            const isLight = (r + c) % 2 === 0;
            const isLastFrom = lastMove?.from === sq;
            const isLastTo = lastMove?.to === sq;
            const isChecked = checkedKingSquare === sq;
            const isSelected = selectedSquare === sq;
            const isLegalTarget = legal.some(m => m.to === sq);

            let bg = isLight ? '#eeeed2' : '#769656';
            if (isLastFrom || isLastTo || isSelected) {
              bg = isLight ? '#f5f682' : '#b9ca43';
            }

            const showRankLabel = visualCol === 0;
            const showFileLabel = visualRow === 7;
            const coordColor = isLight ? '#769656' : '#eeeed2';

            const showBadgeHere = isLastTo && classification && !selectedSquare;

            return (
              <div
                key={sq}
                data-square={sq}
                className={`relative flex items-center justify-center cursor-pointer ${cell?.color === chess.turn() ? 'touch-none' : ''}`}
                style={{ backgroundColor: bg }}
                onPointerDown={e => begin(e, sq)}
                onClick={() => click(sq)}
              >
                {/* Subtle tint on classified destination square */}
                {isLastTo && classColor && (classification === 'brilliant' || classification === 'blunder' || classification === 'mistake' || classification === 'miss' || classification === 'great') && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundColor: classColor,
                      opacity: 0.24,
                    }}
                  />
                )}

                {/* King in check radial warning */}
                {isChecked && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,0,0,0.85) 0%, rgba(231,0,0,0.5) 45%, rgba(169,0,0,0) 78%)',
                    }}
                  />
                )}

                {/* Rank coordinate (left edge) */}
                {showRankLabel && (
                  <span
                    className="pointer-events-none absolute z-[3] left-[4%] top-[3%] text-[10px] sm:text-[11px] font-bold leading-none"
                    style={{ color: coordColor }}
                  >
                    {RANKS[r]}
                  </span>
                )}

                {/* File coordinate (bottom edge) */}
                {showFileLabel && (
                  <span
                    className="pointer-events-none absolute z-[3] right-[4%] bottom-[3%] text-[10px] sm:text-[11px] font-bold leading-none"
                    style={{ color: coordColor }}
                  >
                    {FILES[c]}
                  </span>
                )}

                {/* Legal destinations */}
                {isLegalTarget && !cell && (
                  <div className="pointer-events-none absolute h-[28%] w-[28%] rounded-full bg-black/22" />
                )}
                {isLegalTarget && cell && (
                  <div className="pointer-events-none absolute inset-[4%] rounded-full border-[5px] border-black/20" />
                )}

                {/* Chess piece */}
                {cell && drag?.from !== sq && (
                  <div className="relative z-[2] w-full h-full drop-shadow-[0_1px_0.5px_rgba(0,0,0,0.15)] flex items-center justify-center pointer-events-none">
                    <ChessPiece piece={`${cell.color}${cell.type}`} />
                  </div>
                )}

                {/* Move classification badge on top-right corner of destination square */}
                {showBadgeHere && (
                  <div
                    className={`pointer-events-none absolute z-[12] ${visualRow === 0 ? 'top-0' : '-top-[8%]'} ${visualCol === 7 ? 'right-0' : '-right-[8%]'}`}
                    style={{ width: '38%', height: '38%' }}
                  >
                    <div className="w-full h-full flex items-center justify-center">
                      <ClassificationBadge
                        classification={classification}
                        size="md"
                        className="w-full! h-full! [&>svg]:w-full [&>svg]:h-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {drag && held && (
        <div className="absolute z-20 pointer-events-none w-[12.5%] aspect-square -translate-1/2"
          style={{ left: drag.x, top: drag.y }}>
          <ChessPiece piece={held.color + held.type} />
        </div>
      )}
      {promotions.length > 0 && (
        <div role="dialog" aria-label="Promote pawn" className="absolute inset-0 z-20 bg-black/30 grid place-items-center">
          <div className="bg-[#eeeed2] rounded flex p-1">
            {promotions.map(move => (
              <button key={move.promotion} type="button" className="size-12 cursor-pointer hover:bg-[#b9ca43]"
                aria-label={move.san} onClick={() => { setPromotions([]); onMove(move); }}>
                <ChessPiece piece={move.color + move.promotion!} />
              </button>
            ))}
            <button className="size-12 text-[#262421] text-2xl" aria-label="Cancel promotion"
              onClick={() => setPromotions([])}>×</button>
          </div>
        </div>
      )}
      {/* SVG Arrow Overlay */}
      {!selectedSquare && arrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="pointer-events-none absolute inset-0 z-[8] w-full h-full"
          aria-hidden="true"
        >
          {arrows.map((arrow, idx) => {
            const from = squareToCoords(arrow.from, flipped);
            const to = squareToCoords(arrow.to, flipped);
            const points = buildArrowPolygon(from, to);
            if (!points) return null;
            return (
              <polygon
                key={`${arrow.from}-${arrow.to}-${idx}`}
                points={points}
                fill={arrow.color ?? 'rgba(129, 182, 76, 0.88)'}
                stroke="rgba(0,0,0,0.18)"
                strokeWidth="2"
              />
            );
          })}
        </svg>
      )}
    </div>
  );
};
