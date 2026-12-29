import React, { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Square,
  RefreshCw,
} from 'lucide-react';
import {
  CLASSIFICATION_META,
  type ChessComGame,
  type AnalyzedMove,
  type GameReviewResult,
  type MoveClassification,
  type PositionEval,
} from '../types/chess';
import { ClassificationBadge } from './ClassificationBadge';
import { EvalGraph } from './EvalGraph';
import { formatEvalDisplay } from '../lib/classifier';

interface ReviewPanelProps {
  review: GameReviewResult | null;
  official?: ChessComGame['accuracies'];
  exploring: boolean;
  rawMoves: { ply: number; moveNumber: number; color: 'w' | 'b'; san: string }[];
  whiteName: string;
  blackName: string;
  whiteRating?: number;
  blackRating?: number;
  currentPly: number;
  activeTab: 'review' | 'moves';
  onTabChange: (tab: 'review' | 'moves') => void;
  onSelectPly: (ply: number) => void;
  analysisError: string | null;
  isAnalyzing: boolean;
  progressDone: number;
  progressTotal: number;
  engineLabel: string;
  onStopAnalysis: () => void;
  onStartAnalysis: () => void;
  onRetry: () => void;
  showBestArrow: boolean;
  onToggleBestArrow: () => void;
}

const SUMMARY_ROWS: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

// Flat minimalist coach avatar (clean, understated, zero AI slop)
const CoachAvatar: React.FC = () => (
  <div className="w-11 h-11 rounded-[6px] bg-[#3c3a37] border border-[#4e4b47] shrink-0 flex items-center justify-center overflow-hidden">
    <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
      <circle cx="20" cy="14" r="6.5" fill="#d9c6a5" />
      <path d="M13.5 13c0-4 3-7 6.5-7s6.5 3 6.5 7c-2-1.5-4.3-2.2-6.5-2.2s-4.5.7-6.5 2.2z" fill="#4e4b47" />
      <rect x="17" y="13" width="2" height="1.8" rx="0.9" fill="#262421" />
      <rect x="21" y="13" width="2" height="1.8" rx="0.9" fill="#262421" />
      <path d="M17.2 17c1.6 1.2 4 1.2 5.6 0" fill="none" stroke="#6d5239" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M9 36c0-6.5 4.9-11 11-11s11 4.5 11 11" fill="#81b64c" />
      <path d="M17 25.3l3 4 3-4" fill="#e8e6e1" />
    </svg>
  </div>
);

export const ReviewPanel: React.FC<ReviewPanelProps> = ({
  review,
  official,
  exploring,
  rawMoves,
  whiteName,
  blackName,
  whiteRating,
  blackRating,
  currentPly,
  activeTab,
  onTabChange,
  onSelectPly,
  analysisError,
  isAnalyzing,
  progressDone,
  progressTotal,
  engineLabel,
  onStopAnalysis,
  onStartAnalysis,
  onRetry,
  showBestArrow,
  onToggleBestArrow,
}) => {
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeTab === 'moves' && activeMoveRef.current && window.innerWidth >= 1024) {
      activeMoveRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentPly, activeTab]);

  const analyzedMoves = review?.moves ?? [];
  const analyzedByPly = new Map<number, AnalyzedMove>();
  for (const m of analyzedMoves) analyzedByPly.set(m.ply, m);

  const currentMove = currentPly > 0 ? analyzedByPly.get(currentPly) ?? null : null;
  const currentEval: PositionEval | null =
    currentPly === 0
      ? review?.startEval ?? null
      : currentMove?.evalAfter ?? null;

  const canRetry =
    currentMove !== null &&
    (currentMove.classification === 'mistake' ||
      currentMove.classification === 'miss' ||
      currentMove.classification === 'blunder') &&
    currentMove.bestMoveUci !== null &&
    currentMove.bestMoveUci !== currentMove.uci;

  const pct = progressTotal > 0 ? Math.min(100, (progressDone / progressTotal) * 100) : 0;

  // Group moves into pairs (1. e4 e5)
  const movePairs: {
    moveNumber: number;
    white?: { ply: number; san: string; analyzed?: AnalyzedMove };
    black?: { ply: number; san: string; analyzed?: AnalyzedMove };
  }[] = [];

  for (const rm of rawMoves) {
    if (rm.color === 'w') {
      movePairs.push({
        moveNumber: rm.moveNumber,
        white: { ply: rm.ply, san: rm.san, analyzed: analyzedByPly.get(rm.ply) },
      });
    } else {
      const last = movePairs[movePairs.length - 1];
      if (last && last.moveNumber === rm.moveNumber && !last.black) {
        last.black = { ply: rm.ply, san: rm.san, analyzed: analyzedByPly.get(rm.ply) };
      } else {
        movePairs.push({
          moveNumber: rm.moveNumber,
          black: { ply: rm.ply, san: rm.san, analyzed: analyzedByPly.get(rm.ply) },
        });
      }
    }
  }

  return (
    <div className="flex flex-col lg:h-full min-h-0 bg-[#262421] rounded-[6px] border border-[#3a3733] overflow-hidden shadow-[0_6px_22px_rgba(0,0,0,0.35)]">
      {/* Header tabs */}
      <div className="flex items-stretch border-b border-[#3a3733] bg-[#21201d] shrink-0">
        <button
          type="button"
          onClick={() => onTabChange('review')}
          className={`flex-1 py-2.5 text-[13px] font-bold tracking-wide transition-colors cursor-pointer ${
            activeTab === 'review'
              ? 'text-white bg-[#262421] border-b-2 border-[#81b64c]'
              : 'text-[#9e9b97] hover:text-white'
          }`}
        >
          Review
        </button>
        <button
          type="button"
          onClick={() => onTabChange('moves')}
          className={`flex-1 py-2.5 text-[13px] font-bold tracking-wide transition-colors cursor-pointer ${
            activeTab === 'moves'
              ? 'text-white bg-[#262421] border-b-2 border-[#81b64c]'
              : 'text-[#9e9b97] hover:text-white'
          }`}
        >
          Moves ({rawMoves.length})
        </button>
      </div>

      {/* Slim analysis progress bar */}
      {isAnalyzing && (
        <div className="px-3.5 py-2.5 bg-[#21201d] border-b border-[#3a3733] shrink-0">
          <div className="flex items-center justify-between text-[12px] mb-1.5">
            <span className="text-[#c3c2c0] font-medium tabular-nums">
              {exploring ? 'Paused' : 'Analyzing'} {progressDone} / {progressTotal} · {engineLabel}
            </span>
            <button
              type="button"
              onClick={onStopAnalysis}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#e8e6e3] hover:text-white bg-[#3c3a37] hover:bg-[#4e4b47] px-2 py-0.5 rounded-[3px] cursor-pointer"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              Stop
            </button>
          </div>
          <div className="h-[5px] w-full rounded-full bg-[#3a3733] overflow-hidden">
            <div
              className="h-full bg-[#81b64c] transition-[width] duration-200 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {!exploring && !isAnalyzing && !review?.complete && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#21201d] text-xs">
          <span role={analysisError ? 'alert' : 'status'} className="break-words min-w-0">
            {analysisError || `Analysis stopped · ${progressDone} / ${progressTotal}`}
          </span>
          <button
            type="button"
            onClick={onStartAnalysis}
            className="btn-chess-primary shrink-0 rounded-[4px] px-3 py-1.5 font-bold cursor-pointer"
          >
            {analysisError ? 'Retry' : 'Start Review'}
          </button>
        </div>
      )}
      {review?.complete && (
        <div className="px-3.5 py-2 bg-[#21201d] text-xs text-[#c3c2c0] tabular-nums">
          Reviewed {progressDone} / {progressTotal} · {engineLabel}
        </div>
      )}

      {!exploring && (
        <div className="max-lg:order-first flex items-start gap-2.5 px-3 py-2 shrink-0">
          <CoachAvatar />
          <div className="relative flex-1 min-w-0 rounded-[8px] bg-[#f4f3ef] text-[#262421] px-3 py-2.5 shadow-sm">
            {/* Speech bubble triangle */}
            <div
              className="absolute -left-[6px] top-[14px] w-0 h-0"
              style={{
                borderTop: '6px solid transparent',
                borderBottom: '6px solid transparent',
                borderRight: '6px solid #f4f3ef',
              }}
            />

            {currentMove ? (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ClassificationBadge classification={currentMove.classification} size="sm" />
                    <span className="text-[14px] font-extrabold text-[#262421] truncate">
                      {currentMove.san}{' '}
                      <span
                        className="font-bold"
                        style={{
                          color:
                            currentMove.classification === 'inaccuracy'
                              ? '#a88100'
                              : CLASSIFICATION_META[currentMove.classification].color,
                        }}
                      >
                        is {CLASSIFICATION_META[currentMove.classification].label}
                      </span>
                    </span>
                  </div>
                  <span className="shrink-0 rounded-[3px] bg-[#262421] px-1.5 py-[2px] text-[11px] font-bold text-[#f4f3ef] tabular-nums">
                    {formatEvalDisplay(currentEval)}
                  </span>
                </div>

                <p className="text-[12.5px] leading-[1.4] text-[#45423d] font-medium">
                  {currentMove.comment}
                </p>

                {/* Action buttons on suboptimal moves */}
                {canRetry && (
                  <div className="flex items-center gap-1.5 mt-2">
                    <button
                      type="button"
                      onClick={onRetry}
                      className="inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11px] font-bold bg-[#81b64c] text-white cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={onToggleBestArrow}
                      className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        showBestArrow
                          ? 'bg-[#d7e8c4] text-[#2e571f]'
                          : 'bg-[#e2e0da] text-[#3a3733] hover:bg-[#d5d2ca]'
                      }`}
                    >
                      <ArrowRight className="w-3 h-3" />
                      Best: {currentMove.bestMoveSan}
                    </button>
                  </div>
                )}

                {/* Engine best line snippet */}
                {currentMove.bestPvSan.length > 0 && currentMove.classification !== 'book' && (
                  <div className="mt-1.5 pt-1.5 border-t border-[#e0ddd5] flex items-center gap-1 text-[11px] text-[#6b6761] truncate">
                    <span className="font-semibold text-[#45423d] shrink-0">Best line:</span>
                    <span className="font-mono truncate">
                      {currentMove.bestPvSan.join(' ')}
                    </span>
                  </div>
                )}
              </div>
            ) : currentPly === 0 ? (
              <div>
                <div className="text-[13.5px] font-bold text-[#262421] mb-0.5">
                  {review?.complete
                    ? 'Game review ready'
                    : isAnalyzing
                      ? 'Reviewing game with Stockfish 19...'
                      : analysisError ? 'Review interrupted' : 'Ready to analyze'}
                </div>
                <p className="text-[12.5px] text-[#4e4b47] leading-[1.4]">
                  {review?.complete
                    ? 'Use the arrow buttons or click any move to inspect each decision.'
                    : isAnalyzing
                      ? 'You can start stepping through moves as soon as they finish analyzing.'
                      : analysisError ? 'Retry to restart the review.' : 'Click Start Review to analyze every move.'}
                </p>
              </div>
            ) : (
              <div>
                <div className="text-[13px] font-bold text-[#262421]">
                  {rawMoves[currentPly - 1]?.san ?? 'Move'}
                </div>
                <p className="text-[12px] text-[#6b6761]">
                  {isAnalyzing
                    ? 'Waiting for Stockfish 19 to reach this move...'
                    : 'Not analyzed yet.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Body */}
      <div className="lg:flex-1 min-h-0 lg:overflow-y-auto px-3 py-2 flex flex-col gap-3 [&>*]:shrink-0">
        {activeTab === 'review' ? (
          <>
            {/* Opening line pill */}
            {review?.openingName && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] bg-[#21201d] border border-[#3a3733] text-[12px]">
                <span className="truncate font-medium text-[#d4d2ce]">
                  {review.openingName}
                </span>
                {review.openingEco && (
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[#8b8987]">
                    {review.openingEco}
                  </span>
                )}
              </div>
            )}

            {/* Evaluation graph */}
            <EvalGraph
              startEval={review?.startEval ?? null}
              moves={analyzedMoves}
              totalPlies={rawMoves.length}
              currentPly={currentPly}
              onSelectPly={onSelectPly}
            />

            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-center tabular-nums">
              <span className="text-xs truncate">{whiteName}</span>
              <strong className="text-[11px] uppercase text-[#aaa6a1]">Accuracy</strong>
              <span className="text-xs truncate">{blackName}</span>
              {official && (
                <>
                  <strong className="rounded bg-[#f4f3ef] py-1.5 text-[#262421] text-lg">{official.white.toFixed(1)}%</strong>
                  <span className="text-xs font-semibold">Chess.com</span>
                  <strong className="rounded bg-[#1a1917] py-1.5 text-lg">{official.black.toFixed(1)}%</strong>
                </>
              )}
              <strong className="rounded bg-[#f4f3ef] py-1.5 text-[#262421] text-lg">
                {review?.moves.some(m => m.color === 'w') ? review.white.accuracy.toFixed(1) + '%' : '—'}
              </strong>
              <span className="text-xs text-[#c3c2c0]">Stockfish 19<br />estimate</span>
              <strong className="rounded bg-[#1a1917] py-1.5 text-lg">
                {review?.moves.some(m => m.color === 'b') ? review.black.accuracy.toFixed(1) + '%' : '—'}
              </strong>
            </div>

            {/* Classification count table */}
            <div className="rounded-[5px] bg-[#21201d] border border-[#3a3733] overflow-hidden">
              {SUMMARY_ROWS.map((key, idx) => {
                const meta = CLASSIFICATION_META[key];
                const wCount = review?.white.counts[key] ?? 0;
                const bCount = review?.black.counts[key] ?? 0;
                const muted = wCount === 0 && bCount === 0;
                return (
                  <div
                    key={key}
                    className={`grid grid-cols-[1fr_140px_1fr] items-center px-3 py-[5.5px] text-[12.5px] ${
                      idx !== 0 ? 'border-t border-[#2d2b27]' : ''
                    } ${muted ? 'opacity-50' : ''}`}
                  >
                    <span
                      className="text-center font-bold tabular-nums"
                      style={{ color: wCount > 0 ? meta.color : '#8b8987' }}
                    >
                      {review ? wCount : '–'}
                    </span>

                    <div className="flex items-center justify-center gap-2">
                      <ClassificationBadge classification={key} size="xs" />
                      <span className="text-[12px] font-semibold text-[#c3c2c0] min-w-[68px]">
                        {meta.label}
                      </span>
                    </div>

                    <span
                      className="text-center font-bold tabular-nums"
                      style={{ color: bCount > 0 ? meta.color : '#8b8987' }}
                    >
                      {review ? bCount : '–'}
                    </span>
                  </div>
                );
              })}

              {/* Estimated game rating row */}
              <div className="grid grid-cols-[1fr_140px_1fr] items-center px-3 py-2 border-t border-[#3a3733] bg-[#1e1d1a] text-[12.5px]">
                <span className="text-center font-bold text-[#e8e6e3] tabular-nums">
                  {review ? review.white.estimatedElo : whiteRating ?? '–'}
                </span>
                <span className="text-center text-[11px] font-semibold text-[#8b8987] uppercase tracking-wider">
                  Game Rating
                </span>
                <span className="text-center font-bold text-[#e8e6e3] tabular-nums">
                  {review ? review.black.estimatedElo : blackRating ?? '–'}
                </span>
              </div>
            </div>
          </>
        ) : (
          /* Compact 2-column Move List (exact Chess.com layout) */
          <div className="lg:flex-1 min-h-0 lg:overflow-y-auto rounded-[5px] bg-[#21201d] border border-[#3a3733]">
            {movePairs.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[#8b8987]">
                No moves in this game.
              </div>
            ) : (
              <div className="divide-y divide-[#2a2824]">
                {movePairs.map((pair, idx) => (
                  <div
                    key={pair.moveNumber}
                    className={`grid grid-cols-[36px_1fr_1fr] items-center text-[13px] ${
                      idx % 2 === 1 ? 'bg-[#262421]' : 'bg-[#21201d]'
                    }`}
                  >
                    <span className="pl-2.5 text-[11.5px] font-semibold text-[#8b8987] tabular-nums">
                      {pair.moveNumber}.
                    </span>

                    {pair.white ? (
                      <button
                        ref={currentPly === pair.white.ply ? activeMoveRef : null}
                        type="button"
                        onClick={() => onSelectPly(pair.white!.ply)}
                        className={`flex items-center gap-1.5 px-2 py-1.5 text-left font-semibold transition-colors cursor-pointer ${
                          currentPly === pair.white.ply
                            ? 'bg-[#48453f] text-white'
                            : 'text-[#d8d6d2] hover:bg-[#33312d]'
                        }`}
                      >
                        {pair.white.analyzed && (
                          <ClassificationBadge
                            classification={pair.white.analyzed.classification}
                            size="xs"
                          />
                        )}
                        <span className="truncate">{pair.white.san}</span>
                      </button>
                    ) : (
                      <div />
                    )}

                    {pair.black ? (
                      <button
                        ref={currentPly === pair.black.ply ? activeMoveRef : null}
                        type="button"
                        onClick={() => onSelectPly(pair.black!.ply)}
                        className={`flex items-center gap-1.5 px-2 py-1.5 text-left font-semibold transition-colors cursor-pointer ${
                          currentPly === pair.black.ply
                            ? 'bg-[#48453f] text-white'
                            : 'text-[#d8d6d2] hover:bg-[#33312d]'
                        }`}
                      >
                        {pair.black.analyzed && (
                          <ClassificationBadge
                            classification={pair.black.analyzed.classification}
                            size="xs"
                          />
                        )}
                        <span className="truncate">{pair.black.san}</span>
                      </button>
                    ) : (
                      <div />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
};
