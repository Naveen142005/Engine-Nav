export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'
  | 'forced';

export interface ClassificationMeta {
  key: MoveClassification;
  label: string;
  symbol: string;
  color: string;
  bgColor: string;
  textColor: string;
  order: number;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    key: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#1baca6',
    bgColor: '#1baca6',
    textColor: '#ffffff',
    order: 0,
  },
  great: {
    key: 'great',
    label: 'Great',
    symbol: '!',
    color: '#5c8bb0',
    bgColor: '#5c8bb0',
    textColor: '#ffffff',
    order: 1,
  },
  best: {
    key: 'best',
    label: 'Best',
    symbol: '★',
    color: '#81b64c',
    bgColor: '#81b64c',
    textColor: '#ffffff',
    order: 2,
  },
  excellent: {
    key: 'excellent',
    label: 'Excellent',
    symbol: '✓',
    color: '#96bc4b',
    bgColor: '#96bc4b',
    textColor: '#ffffff',
    order: 3,
  },
  good: {
    key: 'good',
    label: 'Good',
    symbol: '✓',
    color: '#96af8b',
    bgColor: '#96af8b',
    textColor: '#ffffff',
    order: 4,
  },
  book: {
    key: 'book',
    label: 'Book',
    symbol: '📖',
    color: '#a88865',
    bgColor: '#a88865',
    textColor: '#ffffff',
    order: 5,
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#f7c631',
    bgColor: '#f7c631',
    textColor: '#262421',
    order: 6,
  },
  mistake: {
    key: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#e6912c',
    bgColor: '#e6912c',
    textColor: '#ffffff',
    order: 7,
  },
  miss: {
    key: 'miss',
    label: 'Miss',
    symbol: '✕',
    color: '#ff7769',
    bgColor: '#ff7769',
    textColor: '#ffffff',
    order: 8,
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#ca3431',
    bgColor: '#ca3431',
    textColor: '#ffffff',
    order: 9,
  },
  forced: {
    key: 'forced',
    label: 'Forced',
    symbol: '→',
    color: '#8b8987',
    bgColor: '#6f6d6a',
    textColor: '#ffffff',
    order: 10,
  },
};

export interface ChessComPlayerSummary {
  username: string;
  avatar?: string;
  title?: string;
  country?: string;
  followers?: number;
  ratings: {
    rapid?: number;
    blitz?: number;
    bullet?: number;
    daily?: number;
  };
}

export interface ChessComGamePlayer {
  username: string;
  rating: number;
  result: string;
}

export interface ChessComGame {
  url: string;
  pgn?: string;
  time_control: string;
  end_time: number;
  rated: boolean;
  time_class: 'bullet' | 'blitz' | 'rapid' | 'daily';
  rules: string;
  white: ChessComGamePlayer;
  black: ChessComGamePlayer;
  accuracies?: {
    white: number;
    black: number;
  };
  eco?: string;
}

export interface EngineLine {
  multipv: number;
  scoreCp: number | null; // White perspective centipawns (null if mate)
  mate: number | null; // White perspective mate in N (positive = White mates)
  pv: string[]; // UCI moves
  depth: number;
}

export interface PositionEval {
  fen: string;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  scoreCp: number | null; // White perspective
  mate: number | null; // White perspective
  winPctWhite: number; // 0..100
  lines: EngineLine[];
  depth: number;
}

export interface AnalyzedMove {
  ply: number; // 1-indexed (1 = White's first move)
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  piece: string;
  captured?: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: PositionEval;
  evalAfter: PositionEval;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  bestPvSan: string[];
  winPctLoss: number; // 0..100 from mover's perspective
  accuracy: number; // 0..100
  classification: MoveClassification;
  comment: string;
  openingName?: string;
  clock?: string; // e.g., "09:45"
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface SideSummary {
  accuracy: number;
  counts: ClassificationCounts;
  estimatedElo: number;
}

export interface GameReviewResult {
  scoringVersion: number;
  gameId: string;
  depth: number;
  engineLabel: string;
  analyzedAt: number;
  openingName: string;
  openingEco: string;
  startEval: PositionEval;
  moves: AnalyzedMove[];
  white: SideSummary;
  black: SideSummary;
  totalPlies: number;
  complete: boolean;
}

export type DepthPreset = 'fast' | 'standard' | 'deep';

export const DEPTH_PRESETS: Record<
  DepthPreset,
  { label: string; depth: number; description: string }
> = {
  fast: { label: 'Fast', depth: 10, description: 'Depth 10 · Quick scan' },
  standard: { label: 'Standard', depth: 15, description: 'Depth 15 · Balanced' },
  deep: { label: 'Deep', depth: 17, description: 'Depth 17 · Strongest' },
};

export function createEmptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
    forced: 0,
  };
}
