'use client';

import { useState, useEffect, useRef } from 'react';
import type { MoveQuality } from '../hooks/useStockfish';

const QUALITY_CONFIG: Record<
  MoveQuality,
  { label: string; emoji: string; className: string }
> = {
  blunder:   { label: 'Blunder',   emoji: '❌', className: 'feedback-blunder' },
  mistake:   { label: 'Mistake',   emoji: '⚠️', className: 'feedback-mistake' },
  good:      { label: 'Good',      emoji: '👍', className: 'feedback-good' },
  great:     { label: 'Great',     emoji: '🔥', className: 'feedback-great' },
  brilliant: { label: 'Brilliant', emoji: '💎', className: 'feedback-brilliant' },
};

interface Props {
  quality: MoveQuality | null;
  san?: string;
}

export default function MoveFeedback({ quality, san }: Props) {
  const [visible, setVisible] = useState(false);
  const [fadeOut, setFadeOut] = useState(false);
  const [current, setCurrent] = useState<MoveQuality | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!quality) return;

    // Reset any ongoing animation
    if (timerRef.current) clearTimeout(timerRef.current);
    setFadeOut(false);
    setVisible(false);

    // Small delay to allow re-mount animation
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setCurrent(quality);
        setVisible(true);

        timerRef.current = setTimeout(() => {
          setFadeOut(true);
          timerRef.current = setTimeout(() => {
            setVisible(false);
            setFadeOut(false);
          }, 300);
        }, 2500);
      });
    });

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [quality]);

  if (!visible || !current) return null;

  const config = QUALITY_CONFIG[current];

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '48px',
      }}
    >
      <span
        className={`feedback-label ${config.className} ${fadeOut ? 'fade-out' : ''}`}
      >
        <span>{config.emoji}</span>
        <span>{config.label}</span>
        {san && (
          <span
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: '12px',
              opacity: 0.7,
              marginLeft: 4,
            }}
          >
            {san}
          </span>
        )}
      </span>
    </div>
  );
}
