import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Pause, Play, RotateCw } from 'lucide-react';

interface Props {
  ply: number;
  total: number;
  playing: boolean;
  onSelect: (ply: number) => void;
  onPlay: () => void;
  onFlip: () => void;
}

export function MoveControls({ ply, total, playing, onSelect, onPlay, onFlip }: Props) {
  const actions = [
    { label: 'First move', icon: ChevronsLeft, action: () => onSelect(0), disabled: !ply },
    { label: 'Previous move', icon: ChevronLeft, action: () => onSelect(ply - 1), disabled: !ply },
    { label: playing ? 'Pause' : 'Play', icon: playing ? Pause : Play, action: onPlay },
    { label: 'Next move', icon: ChevronRight, action: () => onSelect(ply + 1), disabled: ply >= total },
    { label: 'Last move', icon: ChevronsRight, action: () => onSelect(total), disabled: ply >= total },
    { label: 'Flip board', icon: RotateCw, action: onFlip },
  ];
  return (
    <nav className="grid grid-cols-6 gap-1.5" aria-label="Game playback">
      {actions.map(({ label, icon: Icon, action, disabled }) => (
        <button key={label} type="button" title={label} aria-label={label} disabled={disabled}
          onClick={action} className="h-11 rounded-[4px] btn-chess-secondary grid place-items-center cursor-pointer">
          <Icon className="size-5" />
        </button>
      ))}
    </nav>
  );
}
