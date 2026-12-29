interface PieceProps {
  piece: string;
  className?: string;
  compact?: boolean;
}

// Geometry in square-relative coordinates from the supplied 156px board tiles.
// Shading follows the contours, including the cutouts in the king and bishop.
const pieces: Record<string, { body: string; shade: string; glint: string }> = {
  p: {
    body: 'M68 88H58l-3-8 10-7a20 20 0 1 1 26 0l10 7-3 8H88',
    shade: 'M84 39c19 15 5 31-8 34h11l8 7-2 8h5l3-8-10-7c13-12 7-29-7-34Z',
    glint: 'M60 61q2-19 20-23-22 0-20 23Z',
  },
  r: {
    body: 'M47 119l5-56q-7-2-9-10l-2-19q7-4 15-4l3 14h8l2-16q9-2 18 0l2 16h8l3-14q8 0 15 4l-2 19q-2 8-9 10l5 56Z',
    shade: 'M111 33l-4 20q-2 7-11 8l-44 2c32 1 43 7 47 55h10l-5-55q8-2 9-10l2-19Z',
    glint: 'M43 35l2 19q1 5 6 7l-2-25 7-5Z',
  },
  n: {
    body: 'M49 119c4-21 34-24 29-48-6 8-14 13-25 13l-6 8q-3 4-17-4-7-4-3-11l13-19c5-10 3-16 14-23l4-13q2-6 7-2l10 9c36 4 51 35 45 68l-5 22Z',
    shade: 'M88 33c24 15 25 47 15 64l-14 20 26 2c23-64-17-83-27-86ZM42 92l7-13q2-5 8-2c9 7 23-11 25-20 5 12 1 21-5 25l1-11q-10 13-25 13l-6 8Z',
    glint: 'M27 81l17-22q3-4 6-15 2-4 12-9l2-14-5 1-4 14q-10 6-11 12l-4 10Z',
  },
  b: {
    body: 'M58 119C30 90 45 57 68 34a11 11 0 1 1 18-6C74 45 71 64 71 81h12q0-23 9-41c23 23 28 54 6 79Z',
    shade: 'M94 43q23 46-20 73l24 3q31-36-4-76ZM84 19Q60 50 66 76l5 5q0-32 15-53Z',
    glint: 'M47 97q-2-39 28-64-11-8 1-16-15 3-8 17-31 29-21 63Z',
  },
  q: {
    body: 'M48 118 28 68a12 12 0 1 1 12-9l15 16-3-33a12 12 0 1 1 11-2l15 39 15-39a12 12 0 1 1 11 2l-3 33 15-16a12 12 0 1 1 12 9l-20 50Z',
    shade: 'M134 46q4 14-11 18c-11 28-21 48-49 51l34 3 20-50c14-3 15-16 6-22ZM107 21q4 12-8 19l2 35 3-33q14-8 3-21ZM69 24q-1 13-10 15l19 40-15-39q11-6 6-16Z',
    glint: 'M23 65q-5-13 9-21-20 1-9 21ZM52 39q-3-16 9-20-18 0-9 20ZM95 38q-2-13 10-19-19 1-10 19Z',
  },
  k: {
    body: 'M47 119C40 105 19 96 19 76c0-24 20-37 48-27l3-10H60V25h10V14h16v11h10v14H86l3 10c28-10 48 3 48 27 0 20-21 29-28 43ZM66 95V73c-12-10-29-4-17 11l10 11ZM90 95V73c12-10 29-4 17 11L97 95Z',
    shade: 'M121 50q22 25-5 48l-20 19 13 2c10-19 49-40 12-69ZM49 84q-11-21 17-11-12-14-21-5-7 8 4 16ZM90 73q20-9 17 11 12-22-11-18Z',
    glint: 'M30 96q-17-37 18-50-42 6-18 50ZM63 28v10l4-7h8V18l-4-2v11Z',
  },
};

export function ChessPiece({ piece, className = 'w-full h-full', compact }: PieceProps) {
  const white = piece[0] === 'w';
  const type = piece[1];
  const shape = pieces[type];
  if (!shape) return null;
  const fill = white ? '#f9f9f9' : '#565352';
  const ink = white ? '#393837' : '#1f1f1f';
  const shade = white ? '#d0d0d2' : '#3e3b3a';
  const light = white ? '#ffffff' : '#827e7d';
  const outline = compact && !white ? '#aaa69e' : ink;

  function form(body: string, bevel: string, glint: string) {
    return (
      <g>
        <path d={body} fill={fill} fillRule="evenodd" />
        {!compact && <path d={bevel} fill={shade} />}
        {!compact && <path d={glint} fill={light} />}
        <path d={body} fill="none" stroke={outline} strokeWidth={compact ? 6 : 3.5} />
      </g>
    );
  }

  return (
    <svg viewBox={compact ? '8 6 140 140' : '0 0 156 156'} className={className}
      strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {type === 'p' && form(
        'M68 88q-2 18-17 27-13 8-13 25h80q0-17-13-25-15-9-17-27',
        'M68 88q13 21 37 27-15-11-17-27Z',
        'M41 136q4-9 18-15l10-7-1-23q-5 18-17 25Z'
      )}
      {form(shape.body, shape.shade, shape.glint)}
      {type === 'n' && <path fill={ink} d="M55 53q4-14 12-8 4 6-5 6Z" />}
      {type === 'r' && <path stroke={ink} strokeWidth="3.5" fill="none" d="M52 64q26-3 52 0" />}
      {type !== 'p' && form(
        'M34 140v-9c0-15 8-17 44-17s44 2 44 17v9Z',
        'M51 116q54 0 69 10-2-14-69-10Z',
        'M37 131q9-12 74-8-69-15-74 8Z'
      )}
    </svg>
  );
}
