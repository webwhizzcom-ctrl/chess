'use client';

import { MoveQuality } from '../hooks/useStockfish';

interface MoveEntry {
  san: string;
  quality?: MoveQuality;
  color: 'w' | 'b';
}

interface Props {
  moves: MoveEntry[];
}

const QUALITY_ICONS: Record<MoveQuality, string> = {
  blunder:   '❌',
  mistake:   '⚠️',
  good:      '👍',
  great:     '🔥',
  brilliant: '💎',
};

export default function MoveHistory({ moves }: Props) {
  // Pair moves into rows: [white, black]
  const rows: [MoveEntry, MoveEntry | undefined][] = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push([moves[i], moves[i + 1]]);
  }

  return (
    <div className="move-history">
      {rows.length === 0 && (
        <p style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: '16px 0' }}>
          No moves yet
        </p>
      )}
      {rows.map(([white, black], i) => (
        <div key={i} className="move-row">
          <span className="move-num">{i + 1}.</span>
          <MoveSan entry={white} />
          {black ? <MoveSan entry={black} /> : <span />}
        </div>
      ))}
    </div>
  );
}

function MoveSan({ entry }: { entry: MoveEntry }) {
  return (
    <span className="move-san" title={entry.quality}>
      {entry.san}
      {entry.quality && (
        <span style={{ marginLeft: 4, fontSize: 10 }}>
          {QUALITY_ICONS[entry.quality]}
        </span>
      )}
    </span>
  );
}
