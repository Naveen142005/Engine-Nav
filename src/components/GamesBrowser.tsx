import React, { useMemo, useState } from 'react';
import {
  Search,
  Zap,
  Flame,
  Timer,
  Sun,
  Loader2,
  Plus,
  Minus,
  Equal,
  ChevronDown,
  BarChart2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type { ChessComGame, ChessComPlayerSummary } from '../types/chess';
import {
  formatArchiveLabel,
  formatTimeControl,
  getGameId,
  getPlayerResult,
  officialAccuracy,
  relativeDateLabel,
} from '../lib/chesscom';

interface GamesBrowserProps {
  username: string;
  recent: string[];
  onRemove: (name: string) => void;
  player: ChessComPlayerSummary | null;
  games: ChessComGame[];
  cachedSummaries: Record<string, { whiteAcc: number; blackAcc: number; depth: number }>;
  remainingArchives: string[];
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  onSearch: (username: string) => void;
  onRefresh: () => void;
  onLoadMore: () => void;
  onSelectGame: (game: ChessComGame) => void;
}

const TIME_ICON = {
  bullet: { icon: Flame, color: '#e58f2a', label: 'Bullet' },
  blitz: { icon: Zap, color: '#f7c631', label: 'Blitz' },
  rapid: { icon: Timer, color: '#81b64c', label: 'Rapid' },
  daily: { icon: Sun, color: '#e6b85c', label: 'Daily' },
};

export const GamesBrowser: React.FC<GamesBrowserProps> = ({
  username,
  recent,
  onRemove,
  player,
  games,
  cachedSummaries,
  remainingArchives,
  loading,
  loadingMore,
  error,
  onSearch,
  onRefresh,
  onLoadMore,
  onSelectGame,
}) => {
  const [input, setInput] = useState(username);
  const [timeFilter, setTimeFilter] = useState<'all' | 'rapid' | 'blitz' | 'bullet' | 'daily'>('all');
  const [resultFilter, setResultFilter] = useState<'all' | 'win' | 'loss' | 'draw'>('all');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSearch(input.trim());
  };

  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      if (timeFilter !== 'all' && g.time_class !== timeFilter) return false;
      if (resultFilter !== 'all' && getPlayerResult(g, player?.username || username) !== resultFilter) {
        return false;
      }
      return true;
    });
  }, [games, timeFilter, resultFilter, player, username]);

  const activeUser = (player?.username || username).toLowerCase();

  return (
    <div className="w-full max-w-[1040px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Header + Username Search Bar */}
      <div className="mb-6">
        <h1 className="text-[22px] sm:text-[26px] font-extrabold text-white tracking-tight mb-4">
          Engine <span className="text-[#81b64c]">NAV</span>
        </h1>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5 max-w-[620px]">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b8987]" />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Chess.com username (e.g. Hikaru, GothamChess)"
              className="w-full h-11 pl-9 pr-3 rounded-[5px] bg-[#21201d] border border-[#46433e] text-[14px] text-white placeholder-[#7d7a76] focus:outline-none focus:border-[#81b64c] transition-colors"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="btn-chess-primary h-11 px-6 rounded-[5px] text-[14px] font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading...
              </>
            ) : (
              'Load Games'
            )}
          </button>
        </form>

        {recent.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3" aria-label="Recent players">
            {recent.map(name => (
              <div key={name} className="flex items-center max-w-full rounded-[5px] bg-[#262421] text-xs text-[#d4d2ce]">
                <button type="button" className="truncate h-10 pl-3 hover:text-white cursor-pointer"
                  disabled={loading} onClick={() => { setInput(name); onSearch(name); }}>
                  {name}
                </button>
                <button type="button" aria-label={`Remove ${name}`}
                  className="size-10 shrink-0 text-base text-[#ada9a4] hover:text-white cursor-pointer"
                  onClick={() => {
                    onRemove(name);
                    if (input.toLowerCase() === name.toLowerCase()) setInput(recent.find(n => n !== name) ?? '');
                  }}>×</button>
              </div>
            ))}
          </div>
        )}
        {/* Quick suggestions when empty */}
        {!recent.length && !player && !loading && games.length === 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-3 text-[12px] text-[#8b8987]">
            <span>Try:</span>
            {['Hikaru', 'MagnusCarlsen', 'GothamChess'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setInput(sample);
                  onSearch(sample);
                }}
                className="px-2.5 py-1 rounded-[4px] bg-[#262421] border border-[#3d3a37] text-[#c3c2c0] hover:text-white hover:border-[#5a5650] transition-colors cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mb-5 flex items-center gap-2.5 rounded-[5px] bg-[#3d2524] border border-[#7a3533] px-4 py-3 text-[13.5px] text-[#f4c7c5]">
          <AlertCircle className="w-4 h-4 shrink-0 text-[#ff7769]" />
          <span>{error}</span>
        </div>
      )}

      {/* Player Profile Bar */}
      {player && (
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[6px] bg-[#262421] border border-[#3a3733] p-4">
          <div className="flex items-center gap-3.5">
            {player.avatar ? (
              <img
                src={player.avatar}
                alt={player.username}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
                className="w-12 h-12 rounded-[5px] object-cover bg-[#3c3a37] border border-[#4e4b47]"
              />
            ) : (
              <div className="w-12 h-12 rounded-[5px] bg-[#3c3a37] border border-[#4e4b47] flex items-center justify-center text-[18px] font-bold text-[#c3c2c0]">
                {player.username[0]?.toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                {player.title && (
                  <span className="rounded-[3px] bg-[#b33430] px-1.5 py-[1px] text-[10.5px] font-extrabold text-white tracking-wide">
                    {player.title}
                  </span>
                )}
                <span className="text-[18px] font-extrabold text-white leading-tight">
                  {player.username}
                </span>
              </div>
              <div className="text-[12px] text-[#8b8987] mt-0.5 tabular-nums">
                {games.length} game{games.length !== 1 ? 's' : ''} loaded
                {remainingArchives.length > 0 && ` · ${remainingArchives.length} older month${remainingArchives.length !== 1 ? 's' : ''} available`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[12.5px]">
            {player.ratings.rapid !== undefined && (
              <div className="flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-[#81b64c]" />
                <span className="text-[#9e9b97]">Rapid</span>
                <span className="font-bold text-white tabular-nums">{player.ratings.rapid}</span>
              </div>
            )}
            {player.ratings.blitz !== undefined && (
              <div className="flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[#f7c631]" />
                <span className="text-[#9e9b97]">Blitz</span>
                <span className="font-bold text-white tabular-nums">{player.ratings.blitz}</span>
              </div>
            )}
            {player.ratings.bullet !== undefined && (
              <div className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#e58f2a]" />
                <span className="text-[#9e9b97]">Bullet</span>
                <span className="font-bold text-white tabular-nums">{player.ratings.bullet}</span>
              </div>
            )}
            {player.ratings.daily !== undefined && (
              <div className="flex items-center gap-1.5">
                <Sun className="w-4 h-4 text-[#e6b85c]" />
                <span className="text-[#9e9b97]">Daily</span>
                <span className="font-bold text-white tabular-nums">{player.ratings.daily}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      {(games.length > 0 || player) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {(['all', 'rapid', 'blitz', 'bullet', 'daily'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTimeFilter(t)}
                className={`px-3 py-1.5 rounded-[4px] text-[12px] font-semibold capitalize transition-colors cursor-pointer ${
                  timeFilter === t
                    ? 'bg-[#3d3a37] text-white'
                    : 'text-[#9e9b97] hover:text-white hover:bg-[#2a2825]'
                }`}
              >
                {t}
              </button>
            ))}

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Refresh games"
              aria-label="Refresh games"
              className="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-[#262421] border border-[#3d3a37] text-[12px] font-semibold text-[#c3c2c0] hover:text-white hover:bg-[#3d3a37] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            {(['all', 'win', 'loss', 'draw'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setResultFilter(r)}
                className={`px-2.5 py-1.5 rounded-[4px] text-[12px] font-semibold capitalize transition-colors cursor-pointer ${
                  resultFilter === r
                    ? 'bg-[#3d3a37] text-white'
                    : 'text-[#9e9b97] hover:text-white hover:bg-[#2a2825]'
                }`}
              >
                {r === 'all' ? 'All Results' : r}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Games Table */}
      {games.length > 0 && (
        <div className="rounded-[6px] bg-[#262421] border border-[#3a3733] overflow-hidden">
          <div className="hidden sm:grid grid-cols-[60px_minmax(0,1fr)_76px_68px_100px] gap-x-3 items-center px-4 py-2.5 bg-[#21201d] border-b border-[#3a3733] text-[11px] font-bold uppercase tracking-wider text-[#8b8987]">
            <span>Time</span>
            <span>Players</span>
            <span className="text-center">Accuracy</span>
            <span className="text-right">Date</span>
            <span className="text-right">Action</span>
          </div>

          <div className="divide-y divide-[#33302c]">
            {filteredGames.length === 0 ? (
              <div className="py-10 text-center text-[13.5px] text-[#8b8987]">
                No games match the current filters.
              </div>
            ) : (
              filteredGames.map((game) => {
                const gameId = getGameId(game);
                const cached = cachedSummaries[gameId];
                const meta = TIME_ICON[game.time_class] ?? TIME_ICON.rapid;
                const Icon = meta.icon;
                const res = getPlayerResult(game, activeUser);
                const isWhiteUser = game.white.username.toLowerCase() === activeUser;

                const official = officialAccuracy(game);
                const whiteAcc = official?.white ?? cached?.whiteAcc;
                const blackAcc = official?.black ?? cached?.blackAcc;
                const hasAcc = whiteAcc !== undefined && blackAcc !== undefined;

                const barColor =
                  res === 'win' ? '#81b64c' : res === 'loss' ? '#ca3431' : '#8b8987';

                return (
                  <div
                    key={gameId}
                    onClick={() => onSelectGame(game)}
                    className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[60px_minmax(0,1fr)_76px_68px_100px] items-center gap-x-3 gap-y-2 px-4 py-3 border-l-4 hover:bg-[#2f2d29] transition-colors cursor-pointer"
                    style={{ borderLeftColor: barColor }}
                    title={res === 'win' ? 'Win' : res === 'loss' ? 'Loss' : 'Draw'}
                  >
                    {/* Time class */}
                    <div className="hidden sm:flex items-center gap-2">
                      <Icon className="w-4 h-4 shrink-0" style={{ color: meta.color }} />
                      <span className="text-[12px] font-semibold text-[#c3c2c0] tabular-nums">
                        {formatTimeControl(game.time_control)}
                      </span>
                    </div>

                    {/* Players */}
                    <div className="min-w-0 flex flex-col gap-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#f0eee9] border border-black/30 shrink-0" />
                        <span
                          className={`truncate text-[13px] ${
                            isWhiteUser ? 'font-bold text-white' : 'font-medium text-[#d4d2ce]'
                          }`}
                        >
                          {game.white.username}
                        </span>
                        <span className="text-[12px] text-[#8b8987] tabular-nums shrink-0">
                          ({game.white.rating})
                        </span>
                      </div>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1a1917] border border-[#5e5a54] shrink-0" />
                        <span
                          className={`truncate text-[13px] ${
                            !isWhiteUser ? 'font-bold text-white' : 'font-medium text-[#d4d2ce]'
                          }`}
                        >
                          {game.black.username}
                        </span>
                        <span className="text-[12px] text-[#8b8987] tabular-nums shrink-0">
                          ({game.black.rating})
                        </span>
                      </div>
                    </div>

                    {hasAcc && (
                      <span className="sm:hidden col-start-1 row-start-2 text-[11px] text-[#c3c2c0]">
                        {official ? 'Chess.com' : 'Stockfish 19'} · {whiteAcc!.toFixed(1)}% / {blackAcc!.toFixed(1)}%
                      </span>
                    )}

                    {/* Accuracy */}
                    <div className="hidden sm:flex flex-col items-center justify-center text-[11.5px] font-semibold tabular-nums">
                      {hasAcc ? (
                        <>
                          <span className="text-[#e8e6e3] leading-tight">
                            {whiteAcc!.toFixed(1)}%
                          </span>
                          <span className="text-[#9e9b97] leading-tight">
                            {blackAcc!.toFixed(1)}%
                          </span>
                          <span className="text-[10px] text-[#9e9b97]">{official ? 'Chess.com' : 'Stockfish 19'}</span>
                        </>
                      ) : (
                        <span className="text-[#66635f]">—</span>
                      )}
                    </div>

                    {/* Date */}
                    <div className="hidden sm:block text-right text-[12px] text-[#8b8987] tabular-nums">
                      {relativeDateLabel(game.end_time)}
                    </div>

                    {/* Review button */}
                    <div className="flex justify-end max-sm:col-start-2 max-sm:row-start-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGame(game);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-bold cursor-pointer ${
                          cached
                            ? 'btn-chess-secondary text-[#c3c2c0]'
                            : 'btn-chess-primary'
                        }`}
                      >
                        <BarChart2 className="w-3.5 h-3.5" />
                        {cached ? 'Reviewed' : 'Review'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Batch load more button */}
      {remainingArchives.length > 0 && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="btn-chess-secondary h-10 px-5 rounded-[5px] text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            {loadingMore ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading {formatArchiveLabel(remainingArchives[0])}...
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                Load More Games ({formatArchiveLabel(remainingArchives[0])})
              </>
            )}
          </button>
        </div>
      )}

      {/* Clean Empty State */}
      {loading && games.length === 0 && (
        <div className="py-16 flex flex-col items-center gap-3 text-[#9e9b97]">
          <Loader2 className="w-7 h-7 animate-spin text-[#81b64c]" />
          <span className="text-[14px] font-medium">Fetching games from Chess.com...</span>
        </div>
      )}
    </div>
  );
};
