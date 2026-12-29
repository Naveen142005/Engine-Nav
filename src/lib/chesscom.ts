import type { ChessComGame, ChessComPlayerSummary } from '../types/chess';

const BASE = 'https://api.chess.com/pub/player';

type PublicProfile = Omit<ChessComPlayerSummary, 'ratings'>;

// Share the in-flight request and its result between search and both player
// strips. A successful profile without a custom avatar is a cache hit too.
const profiles = new Map<string, Promise<PublicProfile>>();

function getPublicProfile(username: string): Promise<PublicProfile> {
  const key = username.trim().toLowerCase();
  const cached = profiles.get(key);
  if (cached) return cached;

  const request = fetch(`${BASE}/${encodeURIComponent(key)}`).then(async response => {
    if (response.status === 404) {
      throw new Error(`Player "${username.trim()}" was not found on Chess.com.`);
    }
    if (!response.ok) {
      throw new Error(`Chess.com API error (${response.status}). Please try again.`);
    }
    const profile = await response.json();
    return {
      username: profile.username ?? key,
      avatar: profile.avatar,
      title: profile.title,
      followers: profile.followers,
    };
  });
  profiles.set(key, request);
  return request;
}

export async function fetchPlayerAvatar(username: string): Promise<string | undefined> {
  try {
    return (await getPublicProfile(username)).avatar;
  } catch {
    return undefined;
  }
}

export async function fetchPlayerProfile(
  username: string
): Promise<ChessComPlayerSummary> {
  const clean = username.trim().toLowerCase();
  if (!clean) throw new Error('Please enter a Chess.com username.');

  const [profile, statsRes] = await Promise.all([
    getPublicProfile(username).catch(error => {
      // A failed explicit search can be retried.
      profiles.delete(clean);
      throw error;
    }),
    fetch(`${BASE}/${encodeURIComponent(clean)}/stats`).catch(() => null),
  ]);

  let ratings: ChessComPlayerSummary['ratings'] = {};

  if (statsRes && statsRes.ok) {
    const stats = await statsRes.json();
    ratings = {
      rapid: stats.chess_rapid?.last?.rating,
      blitz: stats.chess_blitz?.last?.rating,
      bullet: stats.chess_bullet?.last?.rating,
      daily: stats.chess_daily?.last?.rating,
    };
  }

  return { ...profile, ratings };
}

export async function fetchArchiveUrls(username: string): Promise<string[]> {
  const clean = username.trim().toLowerCase();
  const res = await fetch(`${BASE}/${encodeURIComponent(clean)}/games/archives`, {
    cache: 'no-store',
  });
  if (res.status === 404) {
    throw new Error(`No game archives found for "${username.trim()}".`);
  }
  if (!res.ok) {
    throw new Error(`Could not load game archives (${res.status}).`);
  }
  const data = await res.json();
  const urls: string[] = Array.isArray(data.archives) ? data.archives : [];
  // Newest first
  return [...urls].reverse();
}

export async function fetchArchiveGames(archiveUrl: string): Promise<ChessComGame[]> {
  const res = await fetch(archiveUrl, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Could not load archive games (${res.status}).`);
  }
  const data = await res.json();
  const games: ChessComGame[] = Array.isArray(data.games) ? data.games : [];
  // Keep standard chess games that have PGN, newest first
  return games
    .filter((g) => g.rules === 'chess' && Boolean(g.pgn))
    .sort((a, b) => b.end_time - a.end_time);
}

export function formatArchiveLabel(archiveUrl: string): string {
  const parts = archiveUrl.split('/');
  const year = parts[parts.length - 2];
  const month = Number(parts[parts.length - 1]);
  if (!year || !month) return '';
  const date = new Date(Number(year), month - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function formatTimeControl(tc: string): string {
  if (!tc) return '';
  if (tc.includes('/')) {
    const secs = Number(tc.split('/')[1]);
    if (!Number.isNaN(secs) && secs >= 86400) {
      return `${Math.round(secs / 86400)} day`;
    }
    return tc;
  }
  const [baseStr, incStr] = tc.split('+');
  const base = Number(baseStr);
  const inc = incStr ? Number(incStr) : 0;
  if (Number.isNaN(base)) return tc;
  const mins = base >= 60 ? Math.floor(base / 60) : null;
  if (mins !== null) {
    return inc > 0 ? `${mins}|${inc}` : `${mins} min`;
  }
  return inc > 0 ? `${base}s|${inc}` : `${base}s`;
}

export function getPlayerResult(
  game: ChessComGame,
  username: string
): 'win' | 'loss' | 'draw' {
  const lower = username.toLowerCase();
  const side =
    game.white.username.toLowerCase() === lower
      ? game.white
      : game.black.username.toLowerCase() === lower
        ? game.black
        : game.white;

  if (side.result === 'win') return 'win';
  const draws = new Set([
    'agreed',
    'repetition',
    'stalemate',
    'insufficient',
    '50move',
    'timevsinsufficient',
  ]);
  if (draws.has(side.result)) return 'draw';
  return 'loss';
}

export function formatResultReason(result: string): string {
  switch (result) {
    case 'win':
      return 'Won';
    case 'checkmated':
      return 'Checkmate';
    case 'resigned':
      return 'Resignation';
    case 'timeout':
      return 'Timeout';
    case 'abandoned':
      return 'Abandoned';
    case 'agreed':
      return 'Draw by agreement';
    case 'repetition':
      return 'Repetition';
    case 'stalemate':
      return 'Stalemate';
    case 'insufficient':
      return 'Insufficient material';
    case '50move':
      return '50-move rule';
    case 'timevsinsufficient':
      return 'Timeout vs insufficient';
    default:
      return result;
  }
}

export function extractClocksFromPgn(pgn: string): (string | undefined)[] {
  const clocks: (string | undefined)[] = [];
  // Match each move followed optionally by {[%clk H:MM:SS.d]}
  const body = pgn.replace(/^\[[^\]]*\]\s*/gm, '').trim();
  const regex =
    /\b([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|O-O-O|O-O)(?:\s*\{\[%clk\s+(\d+:\d+:\d+(?:\.\d+)?)\]\})?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    const rawClk = match[2];
    if (rawClk) {
      const noDec = rawClk.split('.')[0];
      const parts = noDec.split(':').map(Number);
      if (parts.length === 3) {
        const [h, m, s] = parts;
        if (h > 0) {
          clocks.push(`${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
        } else {
          clocks.push(`${m}:${String(s).padStart(2, '0')}`);
        }
      } else {
        clocks.push(noDec);
      }
    } else {
      clocks.push(undefined);
    }
  }
  return clocks;
}

export function extractPgnHeader(pgn: string, header: string): string | undefined {
  const re = new RegExp(`\\[${header}\\s+"([^"]*)"\\]`);
  const match = pgn.match(re);
  return match?.[1];
}

export function formatOpeningFromEcoUrl(ecoUrl?: string): string {
  if (!ecoUrl) return '';
  const slug = ecoUrl.split('/openings/')[1];
  if (!slug) return '';
  return slug
    .split('?')[0]
    .replace(/\.{2,}/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getGameId(game: { url?: string; pgn?: string }): string {
  if (game.url) return game.url;
  const raw = game.pgn ?? '';
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) | 0;
  }
  return `pgn-${Math.abs(hash)}`;
}

export function relativeDateLabel(unixSeconds: number): string {
  const diffMs = Date.now() - unixSeconds * 1000;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 60) return `${Math.max(1, diffMin)}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(unixSeconds * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function officialAccuracy(game?: ChessComGame) {
  const scores = game?.accuracies;
  if (!scores || ![scores.white, scores.black].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) {
    return undefined;
  }
  return scores;
}

const HISTORY_KEY = 'chess-review.recentPlayers';

export function recentPlayers(): string[] {
  try {
    const names: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(names) ? names.filter(name => typeof name === 'string' && name.trim()).slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function saveRecentPlayers(names: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(names));
  } catch {
    // Keep the in-memory list when the browser blocks persistence.
  }
}
