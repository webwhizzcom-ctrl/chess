'use client';

interface Props {
  color: 'w' | 'b';
  onSelect: (piece: 'q' | 'r' | 'b' | 'n') => void;
}

const PIECES: { piece: 'q' | 'r' | 'b' | 'n'; white: string; black: string; name: string }[] = [
  { piece: 'q', white: '♛', black: '♛', name: 'Queen' },
  { piece: 'r', white: '♜', black: '♜', name: 'Rook' },
  { piece: 'b', white: '♝', black: '♝', name: 'Bishop' },
  { piece: 'n', white: '♞', black: '♞', name: 'Knight' },
];

export default function PromotionModal({ color, onSelect }: Props) {
  return (
    <div className="modal-overlay">
      <div className="modal-box">
        <h3 style={{ color: 'var(--text-primary)', fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
          Pawn Promotion
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
          Choose a piece to promote to
        </p>
        <div className="promotion-pieces">
          {PIECES.map(({ piece, white, black, name }) => (
            <button
              key={piece}
              className="promotion-piece-btn"
              onClick={() => onSelect(piece)}
              title={name}
              style={{ color: color === 'w' ? '#f0f2f8' : '#1a1e2a', textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
            >
              {color === 'w' ? white : black}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
