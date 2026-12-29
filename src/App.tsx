import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ListOrdered,
  BarChart2,
  FileText,
  Volume2,
  VolumeX,
  ArrowLeft,
  Cpu,
} from 'lucide-react';
import {
  DEPTH_PRESETS,
  type AnalyzedMove,
  type ChessComGame,
  type ChessComPlayerSummary,
  type DepthPreset,
  type GameReviewResult,
  type PositionEval,
} from './types/chess';
import {
  extractClocksFromPgn,
  extractPgnHeader,
  fetchArchiveGames,
  fetchArchiveUrls,
  fetchPlayerProfile,
  formatOpeningFromEcoUrl,
  getGameId,
  officialAccuracy,
  recentPlayers,
  saveRecentPlayers,
} from './lib/chesscom';
import { StockfishEngine } from './lib/engine';
import { classifyAndCommentMove, summarizeSide } from './lib/classifier';
import { lookupOpening } from './lib/openings';
import { SCORING_VERSION, getAllCachedSummaries, getCachedReview, saveCachedReview } from './lib/cache';
import { playMoveSound, prepareSounds, stopSounds } from './lib/sounds';
import { ChessBoard, type BoardArrow } from './components/ChessBoard';
import { useVariation } from './lib/useVariation';
import { MoveControls } from './components/MoveControls';
import { VariationControls } from './components/VariationControls';
import { EvalBar } from './components/EvalBar';
import { PlayerBar } from './components/PlayerBar';
import { ReviewPanel } from './components/ReviewPanel';
import { GamesBrowser } from './components/GamesBrowser';
import { PastePgnModal } from './components/PastePgnModal';

interface RawMove {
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
  legalMovesCount: number;
  clock?: string;
}

interface ActiveGame {
  fromChessCom: boolean;
  id: string;
  whiteName: string;
  blackName: string;
  whiteRating?: number;
  blackRating?: number;
  whiteResult?: string;
  blackResult?: string;
  official?: ChessComGame['accuracies'];
  openingHint?: string;
  finished: boolean;
  rawMoves: RawMove[];
  startFen: string;
}

function parsePgnToActiveGame(pgn: string, game?: ChessComGame): ActiveGame {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const verbose = chess.history({ verbose: true });
  const clocks = extractClocksFromPgn(pgn);

  if (!verbose.length) throw new Error('No moves found in this game.');
  const replay = new Chess(verbose[0].before);
  const startFen = replay.fen();
  const rawMoves: RawMove[] = [];

  for (let i = 0; i < verbose.length; i++) {
    const m = verbose[i];
    const fenBefore = replay.fen();
    const moveNumber = replay.moveNumber();
    const legalMovesCount = replay.moves().length;
    replay.move(m.san);
    const fenAfter = replay.fen();
    rawMoves.push({
      ply: i + 1,
      moveNumber,
      color: m.color,
      san: m.san,
      uci: `${m.from}${m.to}${m.promotion ?? ''}`,
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion,
      fenBefore,
      fenAfter,
      legalMovesCount,
      clock: clocks[i],
    });
  }

  const whiteName = game?.white.username ?? extractPgnHeader(pgn, 'White') ?? 'White';
  const blackName = game?.black.username ?? extractPgnHeader(pgn, 'Black') ?? 'Black';
  const whiteRating =
    game?.white.rating ?? (Number(extractPgnHeader(pgn, 'WhiteElo') || 0) || undefined);
  const blackRating =
    game?.black.rating ?? (Number(extractPgnHeader(pgn, 'BlackElo') || 0) || undefined);
  const ecoUrl = game?.eco ?? extractPgnHeader(pgn, 'ECOUrl');

  return {
    id: getGameId(game ?? { pgn }),
    fromChessCom: Boolean(game),
    whiteName,
    blackName,
    whiteRating,
    blackRating,
    whiteResult: game?.white.result,
    blackResult: game?.black.result,
    official: officialAccuracy(game),
    openingHint: formatOpeningFromEcoUrl(ecoUrl),
    finished: chess.isGameOver() || Boolean(game?.white.result) ||
      ['1-0', '0-1', '1/2-1/2'].includes(chess.getHeaders().Result),
    rawMoves,
    startFen,
  };
}

// Crisp geometric Engine NAV logo
const BrandLogo: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-8 h-8 shrink-0" aria-hidden="true">
    <rect width="64" height="64" rx="14" fill="#81b64c" />
    <rect x="3" y="3" width="58" height="58" rx="11" fill="#262421" />
    <rect x="8" y="8" width="10" height="10" rx="2" fill="#81b64c" fillOpacity="0.18" />
    <rect x="46" y="46" width="10" height="10" rx="2" fill="#81b64c" fillOpacity="0.18" />
    <path d="M18 15h6v5h5v-5h6v5h5v-5h6v10l-4 4H22l-4-4V15z" fill="#81b64c" />
    <path d="M22 33h20l2 14H20l2-14z" fill="#f4f3ef" />
    <path d="M26 44l6-8 6 8h-3.4l-2.6-3.7L29.4 44H26z" fill="#262421" />
    <rect x="17" y="49" width="30" height="5" rx="2.5" fill="#81b64c" />
  </svg>
);

export function App() {
  const [view, setView] = useState<'games' | 'review'>('games');
  const [pgnModalOpen, setPgnModalOpen] = useState(false);

  // Chess.com games browser state
  const [recent, setRecent] = useState(recentPlayers);
  const [username, setUsername] = useState(recent[0] ?? '');
  useEffect(() => saveRecentPlayers(recent), [recent]);
  const [player, setPlayer] = useState<ChessComPlayerSummary | null>(null);
  const [games, setGames] = useState<ChessComGame[]>([]);
  const [remainingArchives, setRemainingArchives] = useState<string[]>([]);
  const [loadingGames, setLoadingGames] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);
  const [cachedSummaries, setCachedSummaries] = useState<
    Record<string, { whiteAcc: number; blackAcc: number; depth: number }>
  >({});

  // Review state
  const [activeGame, setActiveGame] = useState<ActiveGame | null>(null);
  const [review, setReview] = useState<GameReviewResult | null>(null);
  const [currentPly, setCurrentPly] = useState(0);
  const [activeTab, setActiveTab] = useState<'review' | 'moves'>('review');
  const [flipped, setFlipped] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [depthPreset, setDepthPreset] = useState<DepthPreset>('standard');
  const [showBestArrow, setShowBestArrow] = useState(true);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);

  // Analysis worker state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [engineLabel, setEngineLabel] = useState('Stockfish 19');
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const followAnalysis = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const reviewPositions = useRef(new Map<string, PositionEval>());
  const variation = useVariation(DEPTH_PRESETS[depthPreset].depth, review);
  const { leave, waitForGame } = variation;

  // Load cached review summaries on mount
  useEffect(() => {
    getAllCachedSummaries().then(setCachedSummaries);
  }, []);

  // Stop active analysis if unmounting
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSounds();
    };
  }, []);

  const stopAnalysis = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsAnalyzing(false);
  }, []);

  const runAnalysis = useCallback(
    async (game: ActiveGame, preset: DepthPreset, force = false) => {
      stopAnalysis();

      const targetDepth = DEPTH_PRESETS[preset].depth;
      const controller = new AbortController();
      const { signal } = controller;
      abortRef.current = controller;
      followAnalysis.current = true;
      setAnalysisError(null);
      setIsPlaying(false);
      leave();
      setCurrentPly(0);
      setReview(null);
      setIsAnalyzing(true);
      const engine = new StockfishEngine(signal, reviewPositions.current);
      setEngineLabel(engine.engineLabel);

      try {
        if (!force) {
          const cached = await getCachedReview(game.id);
          if (signal.aborted) return;
          if (cached?.complete && cached.scoringVersion === SCORING_VERSION && cached.depth === targetDepth) {
            setReview(cached);
            setEngineLabel(cached.engineLabel);
            return;
          }
        }

        const sanHistory: string[] = [];
        const analyzedMoves: AnalyzedMove[] = [];

        await waitForGame(signal);
        const startEval = await engine.evaluate(game.startFen, targetDepth);
        let prevEval = startEval;

        let bestOpeningName = game.openingHint ?? '';
        let bestOpeningEco = '';

        for (let i = 0; i < game.rawMoves.length; i++) {
          if (signal.aborted) return;
          const rm = game.rawMoves[i];
          sanHistory.push(rm.san);

          const opening = lookupOpening(sanHistory);
          if (opening) {
            bestOpeningName = game.openingHint || opening.name;
            bestOpeningEco = opening.eco;
          }

          await waitForGame(signal);
          const nextEval = await engine.evaluate(rm.fenAfter, targetDepth);
          await waitForGame(signal);

          const prevClass = analyzedMoves[analyzedMoves.length - 1]?.classification;
          const classified = classifyAndCommentMove({
            ply: rm.ply,
            moveNumber: rm.moveNumber,
            color: rm.color,
            san: rm.san,
            uci: rm.uci,
            from: rm.from,
            to: rm.to,
            piece: rm.piece,
            captured: rm.captured,
            promotion: rm.promotion,
            fenBefore: rm.fenBefore,
            fenAfter: rm.fenAfter,
            evalBefore: prevEval,
            evalAfter: nextEval,
            prevMoveClassification: prevClass,
            sanHistory,
            openingHint: game.openingHint,
            legalMovesCount: rm.legalMovesCount,
            clock: rm.clock,
          });

          analyzedMoves.push(classified);
          prevEval = nextEval;

          const partial: GameReviewResult = {
            scoringVersion: SCORING_VERSION,
            gameId: game.id,
            depth: targetDepth,
            engineLabel: engine.engineLabel,
            analyzedAt: Date.now(),
            openingName: bestOpeningName,
            openingEco: bestOpeningEco,
            startEval,
            moves: [...analyzedMoves],
            white: summarizeSide(analyzedMoves, 'w', game.whiteRating),
            black: summarizeSide(analyzedMoves, 'b', game.blackRating),
            totalPlies: game.rawMoves.length,
            complete: i === game.rawMoves.length - 1,
          };

          setEngineLabel(engine.engineLabel);
          setReview(partial);
          if (followAnalysis.current) setCurrentPly(i + 1);

          if (partial.complete) {
            void saveCachedReview(partial);
            setCachedSummaries((prev) => ({
              ...prev,
              [game.id]: {
                whiteAcc: partial.white.accuracy,
                blackAcc: partial.black.accuracy,
                depth: partial.depth,
              },
            }));
          }
        }
      } catch (err) {
        if (!signal.aborted) {
          setAnalysisError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        engine.dispose();
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsAnalyzing(false);
        }
      }
    },
    [stopAnalysis, waitForGame, leave]
  );

  // Username search -> profile + newest monthly archive batch
  const handleSearchUser = useCallback(async (user: string) => {
    setUsername(user);
    setRecent(names => [user, ...names.filter(n => n.toLowerCase() !== user.toLowerCase())].slice(0, 8));
    setLoadingGames(true);
    setGamesError(null);
    setGames([]);
    setRemainingArchives([]);
    setPlayer(null);

    try {
      const [profile, archives] = await Promise.all([
        fetchPlayerProfile(user),
        fetchArchiveUrls(user),
      ]);
      setPlayer(profile);

      if (archives.length === 0) {
        setGames([]);
        setRemainingArchives([]);
        setGamesError('No public standard chess games found for this user.');
        return;
      }

      // Fetch newest archive with games (if current month is empty, peek next)
      let loaded: ChessComGame[] = [];
      let idx = 0;
      while (idx < archives.length && loaded.length === 0 && idx < 3) {
        const batch = await fetchArchiveGames(archives[idx]);
        loaded = loaded.concat(batch);
        idx += 1;
      }

      setGames(loaded);
      setRemainingArchives(archives.slice(idx));
    } catch (err) {
      setGamesError((err as Error).message || 'Failed to load Chess.com games.');
    } finally {
      setLoadingGames(false);
    }
  }, []);

  // Load next older monthly archive batch
  const handleLoadMore = useCallback(async () => {
    if (remainingArchives.length === 0 || loadingMore) return;
    setLoadingMore(true);
    setGamesError(null);
    try {
      const nextUrl = remainingArchives[0];
      const batch = await fetchArchiveGames(nextUrl);
      setGames((prev) => {
        const seen = new Set(prev.map((g) => g.url));
        const unique = batch.filter((g) => !seen.has(g.url));
        return [...prev, ...unique];
      });
      setRemainingArchives((prev) => prev.slice(1));
    } catch (err) {
      setGamesError((err as Error).message || 'Could not load older games.');
    } finally {
      setLoadingMore(false);
    }
  }, [remainingArchives, loadingMore]);

  const openGameForReview = useCallback(
    (pgn: string, gameMeta?: ChessComGame) => {
      try {
        const parsed = parsePgnToActiveGame(pgn, gameMeta);
        stopSounds();
        if (soundEnabled) prepareSounds();
        setActiveGame(parsed);
        setActiveTab('review');

        // Auto-flip to the searched user's side
        const activeUser = (player?.username || username).toLowerCase();
        if (activeUser && parsed.blackName.toLowerCase() === activeUser) {
          setFlipped(true);
        } else {
          setFlipped(false);
        }

        setView('review');

        void runAnalysis(parsed, depthPreset);
      } catch (err) {
        setGamesError((err as Error).message || 'Could not parse this game.');
      }
    },
    [player, username, depthPreset, runAnalysis, soundEnabled]
  );

  const handleSelectPly = useCallback(
    (ply: number) => {
      if (!activeGame) return;
      followAnalysis.current = false;
      const clamped = Math.max(0, Math.min(activeGame.rawMoves.length, ply));
      if (clamped !== currentPly && soundEnabled && clamped > 0) {
        const rm = activeGame.rawMoves[clamped - 1];
        void playMoveSound(rm, activeGame.finished && clamped === activeGame.rawMoves.length);
      }
      setCurrentPly(clamped);
      leave();
    },
    [activeGame, currentPly, soundEnabled, leave]
  );

  const showGames = () => {
    stopSounds();
    stopAnalysis();
    leave();
    setIsPlaying(false);
    setView('games');
  };

  const togglePlayback = useCallback(() => {
    followAnalysis.current = false;
    if (soundEnabled && !isPlaying) prepareSounds();
    if (!isPlaying && currentPly === activeGame?.rawMoves.length) handleSelectPly(0);
    setIsPlaying(!isPlaying);
  }, [activeGame, currentPly, handleSelectPly, isPlaying, soundEnabled]);

  // Auto-play timer
  useEffect(() => {
    if (!isPlaying || !activeGame) return;
    if (currentPly >= activeGame.rawMoves.length) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      handleSelectPly(currentPly + 1);
    }, 850);
    return () => clearTimeout(timer);
  }, [isPlaying, currentPly, activeGame, handleSelectPly]);

  // Keyboard shortcuts in Review view
  useEffect(() => {
    if (view !== 'review' || !activeGame || pgnModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.key === ' ' && e.target instanceof HTMLButtonElement)
      ) {
        return;
      }
      if (variation.branch) {
        if (e.key === 'Escape') leave();
        if (e.key.toLowerCase() === 'f') setFlipped(f => !f);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        handleSelectPly(currentPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        handleSelectPly(currentPly + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setIsPlaying(false);
        handleSelectPly(0);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIsPlaying(false);
        handleSelectPly(activeGame.rawMoves.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlayback();
      } else if (e.key.toLowerCase() === 'f') {
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, activeGame, currentPly, handleSelectPly, togglePlayback, pgnModalOpen, variation.branch, leave]);

  // Active move / eval / board state
  const currentRawMove =
    activeGame && currentPly > 0 ? activeGame.rawMoves[currentPly - 1] : null;
  const currentAnalyzedMove =
    review && currentPly > 0
      ? review.moves.find((m) => m.ply === currentPly) ?? null
      : null;

  const displayFen = variation.fen ?? currentRawMove?.fenAfter ?? activeGame?.startFen ?? new Chess().fen();
  const currentEval: PositionEval | null = variation.branch ? variation.evaluation
    : currentPly === 0 ? review?.startEval ?? null : currentAnalyzedMove?.evalAfter ?? null;

  // Compute last-seen clock for each player at currentPly
  const { whiteClock, blackClock } = useMemo(() => {
    let w: string | undefined;
    let b: string | undefined;
    if (activeGame) {
      for (let i = 0; i < currentPly; i++) {
        const m = activeGame.rawMoves[i];
        if (m.clock) {
          if (m.color === 'w') w = m.clock;
          else b = m.clock;
        }
      }
    }
    return { whiteClock: w, blackClock: b };
  }, [activeGame, currentPly]);

  const hideRetryHint = variation.branch?.retry && !variation.lastMove;
  const best = variation.branch ? !hideRetryHint && variation.evaluation?.bestMoveUci
    : showBestArrow && currentAnalyzedMove && currentAnalyzedMove.bestMoveUci !== currentAnalyzedMove.uci &&
      ['mistake', 'miss', 'blunder', 'inaccuracy'].includes(currentAnalyzedMove.classification)
      ? currentAnalyzedMove.bestMoveUci : null;
  const boardArrows: BoardArrow[] = best ? [{ from: best.slice(0, 2), to: best.slice(2, 4) }] : [];

  function pausePlayback() {
    followAnalysis.current = false;
    setIsPlaying(false);
  }

  const topColor: 'w' | 'b' = flipped ? 'w' : 'b';
  const bottomColor: 'w' | 'b' = flipped ? 'b' : 'w';

  return (
    <div className="min-h-dvh lg:h-dvh flex flex-col bg-[#302e2b] text-[#e8e6e3] overflow-x-hidden">
      {/* Clean Top Header Bar (no sidebar) */}
      <header className="flex items-center justify-between gap-2 bg-[#262421] border-b border-[#3a3733] px-3 sm:px-5 py-2 shrink-0">
        <button
          type="button"
          onClick={showGames}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <BrandLogo />
          <span className="text-[16px] font-extrabold tracking-tight text-white leading-none">
            Engine <span className="text-[#81b64c]">NAV</span>
          </span>
        </button>

        <nav className="flex items-center gap-1">
          <button
            aria-label="Games"
            type="button"
            onClick={showGames}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-[5px] text-[13px] font-semibold transition-colors cursor-pointer ${
              view === 'games'
                ? 'bg-[#36332f] text-white'
                : 'text-[#b5b2ad] hover:bg-[#302e2b] hover:text-white'
            }`}
          >
            <ListOrdered className="w-4 h-4 shrink-0 text-[#81b64c]" />
            <span className="hidden sm:inline">Games</span>
          </button>

          <button
            aria-label="Review"
            type="button"
            onClick={() => activeGame && setView('review')}
            disabled={!activeGame}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-[5px] text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              view === 'review'
                ? 'bg-[#36332f] text-white'
                : 'text-[#b5b2ad] hover:bg-[#302e2b] hover:text-white'
            }`}
          >
            <BarChart2 className="w-4 h-4 shrink-0 text-[#5c8bb0]" />
            <span className="hidden sm:inline">Review</span>
          </button>

          <button
            aria-label="Paste PGN"
            type="button"
            onClick={() => setPgnModalOpen(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-[5px] text-[13px] font-semibold text-[#b5b2ad] hover:bg-[#302e2b] hover:text-white transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4 shrink-0 text-[#a88865]" />
            <span className="hidden sm:inline">Paste PGN</span>
          </button>
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 lg:overflow-y-auto">
        {view === 'games' ? (
          <GamesBrowser
            username={username}
            recent={recent}
            onRemove={name => {
              const remaining = recent.filter(n => n !== name);
              setRecent(remaining);
              if (username === name) setUsername(remaining[0] ?? '');
            }}
            player={player}
            games={games}
            cachedSummaries={cachedSummaries}
            remainingArchives={remainingArchives}
            loading={loadingGames}
            loadingMore={loadingMore}
            error={gamesError}
            onSearch={handleSearchUser}
            onRefresh={() => {
              const target = (player?.username || username).trim();
              if (target) void handleSearchUser(target);
            }}
            onLoadMore={handleLoadMore}
            onSelectGame={(g) => g.pgn && openGameForReview(g.pgn, g)}
          />
        ) : activeGame ? (
          <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-2 lg:gap-5 px-2 sm:px-4 lg:py-4 max-w-[1260px] mx-auto">
            <div className="w-full min-w-0 max-w-[min(680px,max(280px,calc(100dvh-232px)))] lg:flex-1 lg:self-center">
              <PlayerBar
                fromChessCom={activeGame.fromChessCom}
                username={topColor === 'w' ? activeGame.whiteName : activeGame.blackName}
                rating={topColor === 'w' ? activeGame.whiteRating : activeGame.blackRating}
                color={topColor}
                fen={displayFen}
                clock={topColor === 'w' ? whiteClock : blackClock}
                result={topColor === 'w' ? activeGame.whiteResult : activeGame.blackResult}
              />

              <EvalBar evaluation={currentEval} flipped={flipped} />
              <ChessBoard
                key={displayFen + flipped + Boolean(variation.branch)}
                fen={displayFen}
                flipped={flipped}
                lastMove={variation.branch ? variation.lastMove : currentRawMove}
                classification={variation.branch ? null : currentAnalyzedMove?.classification}
                arrows={boardArrows}
                onInteract={pausePlayback}
                onMove={move => {
                  pausePlayback();
                  variation.play(move);
                  if (soundEnabled) void playMoveSound(move, new Chess(move.after).isGameOver());
                }}
              />

              <PlayerBar
                fromChessCom={activeGame.fromChessCom}
                username={bottomColor === 'w' ? activeGame.whiteName : activeGame.blackName}
                rating={bottomColor === 'w' ? activeGame.whiteRating : activeGame.blackRating}
                color={bottomColor}
                fen={displayFen}
                clock={bottomColor === 'w' ? whiteClock : blackClock}
                result={bottomColor === 'w' ? activeGame.whiteResult : activeGame.blackResult}
              />
              {variation.branch ? (
                <VariationControls variation={variation} original={currentAnalyzedMove} />
              ) : (
                <MoveControls ply={currentPly} total={activeGame.rawMoves.length} playing={isPlaying}
                  onPlay={togglePlayback} onFlip={() => setFlipped(f => !f)}
                  onSelect={ply => { setIsPlaying(false); handleSelectPly(ply); }} />
              )}
              <div className="flex flex-wrap items-center justify-between gap-1 mt-1 w-full">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={showGames}
                    className="btn-chess-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-[12px] font-semibold cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (soundEnabled) stopSounds();
                      else prepareSounds();
                      setSoundEnabled(!soundEnabled);
                    }}
                    className="btn-chess-secondary p-1.5 rounded-[4px] cursor-pointer"
                    title={soundEnabled ? 'Mute sounds' : 'Enable sounds'}
                    aria-label="Toggle sound"
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-[#8b8987]" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <label htmlFor="depth-select" className="hidden sm:inline text-[11.5px] font-medium text-[#9e9b97]">
                    Strength:
                  </label>
                  <select disabled={!!variation.branch}
                    id="depth-select"
                    value={depthPreset}
                    onChange={(e) => {
                      const next = e.target.value as DepthPreset;
                      setDepthPreset(next);
                      if (activeGame) {
                        void runAnalysis(activeGame, next, true);
                      }
                    }}
                    className="h-10 rounded-[4px] bg-[#262421] border border-[#46433e] px-2 text-[11.5px] font-semibold text-[#e8e6e3] focus:outline-none focus:border-[#81b64c] cursor-pointer"
                  >
                    {Object.entries(DEPTH_PRESETS).map(([key, info]) => (
                      <option key={key} value={key}>
                        {info.label} (d{info.depth})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Right Review Panel */}
            <div className="w-full max-w-[680px] lg:w-[390px] xl:w-[420px] min-w-0 shrink-0 lg:h-[calc(100dvh-32px)] flex flex-col">
              <ReviewPanel
                review={review}
                official={activeGame.official}
                exploring={!!variation.branch}
                rawMoves={activeGame.rawMoves}
                whiteName={activeGame.whiteName}
                blackName={activeGame.blackName}
                whiteRating={activeGame.whiteRating}
                blackRating={activeGame.blackRating}
                currentPly={currentPly}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                onSelectPly={ply => { pausePlayback(); handleSelectPly(ply); }}
                analysisError={analysisError}
                isAnalyzing={isAnalyzing}
                progressDone={review?.moves.length ?? 0}
                progressTotal={activeGame.rawMoves.length}
                engineLabel={engineLabel}
                onStopAnalysis={stopAnalysis}
                onStartAnalysis={() => runAnalysis(activeGame, depthPreset, true)}
                showBestArrow={showBestArrow}
                onToggleBestArrow={() => setShowBestArrow((s) => !s)}
                onRetry={() => {
                  if (!currentAnalyzedMove) return;
                  pausePlayback();
                  variation.startRetry(currentAnalyzedMove.fenBefore);
                }}
              />
            </div>
          </div>
        ) : null}
      </main>

      <PastePgnModal
        open={pgnModalOpen}
        onClose={() => setPgnModalOpen(false)}
        onImport={(pgn) => void openGameForReview(pgn)}
      />
    </div>
  );
}

export default App;
