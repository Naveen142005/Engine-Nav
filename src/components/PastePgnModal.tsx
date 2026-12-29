import React, { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Chess } from 'chess.js';

interface PastePgnModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (pgn: string) => void;
}

export const PastePgnModal: React.FC<PastePgnModalProps> = ({
  open,
  onClose,
  onImport,
}) => {
  const [pgn, setPgn] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleLoad = () => {
    const trimmed = pgn.trim();
    if (!trimmed) {
      setError('Please paste a PGN first.');
      return;
    }
    try {
      const test = new Chess();
      test.loadPgn(trimmed);
      if (test.history().length === 0) {
        setError('No moves found in that PGN.');
        return;
      }
      setError(null);
      setPgn('');
      onImport(trimmed);
      onClose();
    } catch {
      setError('Could not parse that PGN. Please check the formatting.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] rounded-[6px] bg-[#262421] border border-[#46433e] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#3a3733] bg-[#21201d]">
          <h2 className="text-[15px] font-bold text-white">Paste PGN</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8b8987] hover:text-white p-1 rounded-[4px] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          <textarea
            value={pgn}
            onChange={(e) => {
              setPgn(e.target.value);
              if (error) setError(null);
            }}
            placeholder={`[White "Player1"]\n[Black "Player2"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 ...`}
            rows={9}
            className="w-full rounded-[5px] bg-[#1e1d1a] border border-[#46433e] p-3 font-mono text-[12.5px] text-[#e8e6e3] placeholder-[#6b6761] focus:outline-none focus:border-[#81b64c] resize-none"
          />

          {error && (
            <div className="flex items-center gap-2 text-[12.5px] text-[#ff8980]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-chess-secondary px-4 py-2 rounded-[4px] text-[13px] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleLoad}
              className="btn-chess-primary px-5 py-2 rounded-[4px] text-[13px] font-bold cursor-pointer"
            >
              Review Game
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
