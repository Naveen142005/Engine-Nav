import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { Clock } from 'lucide-react';
import { fetchPlayerAvatar } from '../lib/chesscom';
import { ChessPiece } from './ChessPieces';

interface PlayerBarProps {
  username: string;
  fromChessCom: boolean;
  rating?: number;
  color: 'w' | 'b';
  fen: string;
  clock?: string;
  result?: string;
}

function PlayerAvatar({ username, color }: { username?: string; color: 'w' | 'b' }) {
  const [src, setSrc] = useState<string>();

  useEffect(() => {
    if (!username) return;
    let active = true;
    void fetchPlayerAvatar(username).then(url => {
      if (active) setSrc(url);
    });
    return () => { active = false; };
  }, [username]);

  return (
    <div className="size-8 shrink-0 overflow-hidden rounded-[4px] flex items-center justify-center border border-black/25"
      style={{ backgroundColor: color === 'w' ? '#e8e6e1' : '#262421' }}>
      {src ? (
        <img src={src} alt="" draggable={false} className="size-full object-cover"
          onError={() => setSrc(undefined)} />
      ) : (
        <ChessPiece piece={`${color}p`} className="size-6" />
      )}
    </div>
  );
}

const START_COUNTS: Record<string, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
};

const VAL: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

export const PlayerBar: React.FC<PlayerBarProps> = ({
  username,
  fromChessCom,
  rating,
  color,
  fen,
  clock,
  result,
}) => {
  const { captured, advantage } = useMemo(() => {
    try {
      const chess = new Chess(fen);
      const myCounts: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
      const oppCounts: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
      const oppColor = color === 'w' ? 'b' : 'w';

      for (const row of chess.board()) {
        for (const sq of row) {
          if (!sq || sq.type === 'k') continue;
          if (sq.color === color) myCounts[sq.type] += 1;
          else oppCounts[sq.type] += 1;
        }
      }

      const myCaptured: string[] = [];
      for (const t of ['p', 'n', 'b', 'r', 'q']) {
        const missing = Math.max(0, START_COUNTS[t] - oppCounts[t]);
        for (let i = 0; i < missing; i++) myCaptured.push(`${oppColor}${t}`);
      }

      let myVal = 0;
      let oppVal = 0;
      for (const t of ['p', 'n', 'b', 'r', 'q']) {
        myVal += myCounts[t] * VAL[t];
        oppVal += oppCounts[t] * VAL[t];
      }

      return { captured: myCaptured, advantage: myVal - oppVal };
    } catch {
      return { captured: [], advantage: 0 };
    }
  }, [fen, color]);

  return (
    <div className="flex items-center justify-between gap-2 py-1.5 px-0.5 min-h-[42px]">
      <div className="flex items-center gap-2.5 min-w-0">
        <PlayerAvatar
          key={fromChessCom ? username : undefined}
          username={fromChessCom ? username : undefined}
          color={color}
        />

        <div className="min-w-0 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 leading-tight">
            <span className="truncate text-[13.5px] font-bold text-[#e8e6e3]">
              {username}
            </span>
            {rating !== undefined && rating > 0 && (
              <span className="text-[12.5px] font-medium text-[#9e9b97] tabular-nums">
                ({rating})
              </span>
            )}
            {result === 'win' && (
              <span className="ml-1 rounded-[2px] bg-[#81b64c] px-1.5 py-[1px] text-[10px] font-bold text-white uppercase tracking-wide">
                Win
              </span>
            )}
          </div>

          {/* Captured pieces & material advantage */}
          <div className="flex items-center h-4 mt-0.5">
            {captured.map((p, idx) => (
              <div key={`${p}-${idx}`} className="size-4 shrink-0 -ml-[6px] first:ml-0 sm:-ml-1">
                <ChessPiece piece={p} compact />
              </div>
            ))}
            {advantage > 0 && (
              <span className="ml-1 text-[11px] font-semibold text-[#bababa] tabular-nums">
                +{advantage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Clock pill */}
      {clock && (
        <div
          className="flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[13px] font-bold tabular-nums shrink-0 border border-black/20"
          style={{
            backgroundColor: color === 'w' ? '#e8e6e1' : '#262421',
            color: color === 'w' ? '#262421' : '#e8e6e1',
          }}
        >
          <Clock className="w-3.5 h-3.5 opacity-70" />
          <span>{clock}</span>
        </div>
      )}
    </div>
  );
};
