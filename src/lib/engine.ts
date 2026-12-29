import { Chess } from 'chess.js';
import type { EngineLine, PositionEval } from '../types/chess';

export function cpToWinPct(cp: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function mateToWinPct(mateWhite: number): number {
  if (mateWhite > 0) return 100 - Math.min(2, mateWhite * 0.1);
  if (mateWhite < 0) return Math.min(2, Math.abs(mateWhite) * 0.1);
  return 50;
}

export function evalToWinPctWhite(
  scoreCp: number | null,
  mate: number | null
): number {
  if (mate !== null) return mateToWinPct(mate);
  if (scoreCp !== null) return cpToWinPct(scoreCp);
  return 50;
}

export function uciToSan(fen: string, uci: string): string | null {
  if (!uci || uci.length < 4) return null;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    return move ? move.san : null;
  } catch {
    return null;
  }
}

export function makeTerminalEval(fen: string): PositionEval | null {
  const chess = new Chess(fen);
  if (!chess.isGameOver()) return null;
  if (chess.isCheckmate()) {
    // Side to move is checkmated
    const whiteWon = chess.turn() === 'b';
    return {
      fen,
      bestMoveUci: null,
      bestMoveSan: null,
      scoreCp: null,
      mate: whiteWon ? 0 : -0, // handled below with winPctWhite
      winPctWhite: whiteWon ? 100 : 0,
      lines: [],
      depth: 0,
    };
  }
  return {
    fen,
    bestMoveUci: null,
    bestMoveSan: null,
    scoreCp: 0,
    mate: null,
    winPctWhite: 50,
    lines: [],
    depth: 0,
  };
}

function parseInfoLine(
  line: string,
  turn: 'w' | 'b'
): EngineLine | null {
  if (!line.startsWith('info ')) return null;
  if (!line.includes(' pv ') || !line.includes(' score ')) return null;

  const depthMatch = line.match(/\bdepth (\d+)/);
  const multipvMatch = line.match(/\bmultipv (\d+)/);
  const cpMatch = line.match(/\bscore cp (-?\d+)/);
  const mateMatch = line.match(/\bscore mate (-?\d+)/);
  const pvMatch = line.match(/\bpv (.+)$/);

  if (!depthMatch || !pvMatch || (!cpMatch && !mateMatch)) return null;
  // Skip upperbound/lowerbound partial Aspiration lines
  if (line.includes(' upperbound ') || line.includes(' lowerbound ')) return null;

  const sign = turn === 'w' ? 1 : -1;
  const scoreCp = cpMatch ? Number(cpMatch[1]) * sign : null;
  const mate = mateMatch ? Number(mateMatch[1]) * sign : null;

  return {
    depth: Number(depthMatch[1]),
    multipv: multipvMatch ? Number(multipvMatch[1]) : 1,
    scoreCp,
    mate,
    pv: pvMatch[1].trim().split(/\s+/),
  };
}

// One engine per review. Only one UCI response can be outstanding at a time.
export class StockfishEngine {
  private worker: Worker | null = null;
  private threaded = globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer !== 'undefined';

  private readonly signal: AbortSignal;

  private readonly cache: Map<string, PositionEval>;

  constructor(signal: AbortSignal, cache = new Map<string, PositionEval>()) {
    this.signal = signal;
    this.cache = cache;
  }

  get engineLabel(): string {
    return this.threaded ? 'Stockfish 19 NNUE (Multi-Thread)' : 'Stockfish 19 NNUE';
  }

  private request(
    commands: string[],
    reply: 'uciok' | 'readyok' | 'bestmove',
    onInfo?: (line: string) => void
  ): Promise<string> {
    this.signal.throwIfAborted();
    const worker = this.worker!;
    return new Promise((resolve, reject) => {
      const timeout = () => finish(new Error(`${this.engineLabel} timed out waiting for ${reply}.`));
      const deadline = setTimeout(timeout, reply === 'bestmove' ? 60000 : 10000);
      const idleMs = this.threaded ? 4000 : 10000;
      let idle = setTimeout(timeout, idleMs);
      const abort = () => finish(this.signal.reason);

      const finish = (result: string | Error) => {
        clearTimeout(idle);
        clearTimeout(deadline);
        this.signal.removeEventListener('abort', abort);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if (typeof result === 'string') resolve(result);
        else reject(result);
      };

      this.signal.addEventListener('abort', abort, { once: true });
      worker.onerror = (event) => {
        event.preventDefault();
        finish(new Error(event.message || `Failed to run ${this.engineLabel} worker.`));
      };
      worker.onmessageerror = () => finish(new Error('Could not read Stockfish worker output.'));
      worker.onmessage = ({ data }) => {
        for (const line of String(data).trim().split(/\r?\n/)) {
          if (line === reply || line.startsWith(reply + ' ')) {
            finish(line);
            return;
          }
          if (line.startsWith('info ')) {
            clearTimeout(idle);
            idle = setTimeout(timeout, idleMs);
            onInfo?.(line);
          }
        }
      };
      try {
        for (const command of commands) worker.postMessage(command);
      } catch (error) {
        finish(error as Error);
      }
    });
  }

  private async boot() {
    const suffix = this.threaded ? '' : '-single';
    this.worker = new Worker(`/stockfish/stockfish-19-lite${suffix}.js`);
    await this.request(['uci'], 'uciok');
    const options = ['setoption name Hash value 32', 'setoption name MultiPV value 2'];
    if (this.threaded) {
      const threads = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
      options.unshift(`setoption name Threads value ${threads}`);
    }
    await this.request([...options, 'isready'], 'readyok');
    await this.request(['ucinewgame', 'isready'], 'readyok');
  }

  async evaluate(fen: string, depth: number, preview?: (value: PositionEval) => void): Promise<PositionEval> {
    this.signal.throwIfAborted();
    const key = depth + ':' + fen;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const terminal = makeTerminalEval(fen);
    if (terminal) return terminal;

    try {
      if (!this.worker) await this.boot();
      const result = await this.search(fen, depth, preview);
      if (this.cache.size >= 256) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(key, result);
      return result;
    } catch (error) {
      this.dispose();
      this.signal.throwIfAborted();
      if (!this.threaded) throw error;
      // Retry this same position once, keeping all completed moves.
      this.threaded = false;
      return this.evaluate(fen, depth, preview);
    }
  }

  private async search(fen: string, depth: number, preview?: (value: PositionEval) => void): Promise<PositionEval> {
    const turn = new Chess(fen).turn();
    const variations = new Map<number, EngineLine>();
    const position = (line: EngineLine, lines: EngineLine[]): PositionEval => ({
      fen,
      bestMoveUci: line.pv[0],
      bestMoveSan: uciToSan(fen, line.pv[0]),
      scoreCp: line.scoreCp,
      mate: line.mate,
      winPctWhite: evalToWinPctWhite(line.scoreCp, line.mate),
      lines,
      depth: line.depth,
    });
    const response = await this.request(
      [`position fen ${fen}`, `go depth ${depth}`],
      'bestmove',
      (line) => {
        const info = parseInfoLine(line, turn);
        if (info && info.depth >= (variations.get(info.multipv)?.depth ?? 0)) {
          variations.set(info.multipv, info);
          if (preview && info.multipv === 1 && info.depth >= 8) preview(position(info, [info]));
        }
      }
    );
    const top = variations.get(1);
    const bestMoveUci = response.split(/\s+/)[1];
    if (!top || top.pv[0] !== bestMoveUci || top.depth < depth) {
      throw new Error(`Incomplete Stockfish result at depth ${top?.depth ?? 0}: ${response}`);
    }
    const result = position(top, [...variations.values()]
      .filter(line => line.depth === top.depth)
      .sort((a, b) => a.multipv - b.multipv));
    if (!result.bestMoveSan) throw new Error(`Invalid Stockfish response: ${response}`);
    return result;
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
  }
}
