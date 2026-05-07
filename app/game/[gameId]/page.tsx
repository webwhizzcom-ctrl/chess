'use client';

import { use, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSocket } from '../../hooks/useSocket';

// Dynamically import ChessGame to avoid SSR issues with chess.js / react-chessboard
const ChessGame = dynamic(() => import('../../components/ChessGame'), { ssr: false });

interface PageProps {
  params: Promise<{ gameId: string }>;
}

export default function GamePage({ params }: PageProps) {
  const { gameId } = use(params);
  const router = useRouter();
  const { emit, on } = useSocket();

  const [playerColor, setPlayerColor] = useState<'w' | 'b' | null>(null);
  const [initialFen, setInitialFen] = useState<string | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const [gameStatus, setGameStatus] = useState<'waiting' | 'active' | 'ended'>('waiting');

  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/game/${gameId}` : '';

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Retrieve stored color (set by lobby on create/join)
    const stored = sessionStorage.getItem(`chess_color_${gameId}`);
    const storedFen = sessionStorage.getItem(`chess_fen_${gameId}`);

    if (stored === 'w' || stored === 'b') {
      setPlayerColor(stored);
      if (storedFen) setInitialFen(storedFen);
    } else {
      // No color stored — try to join as second player automatically
      setPlayerColor(null);
    }
  }, [gameId]);

  useEffect(() => {
    const offStart = on('game_start', () => setGameStatus('active'));
    const offEnded = on('game_ended', () => setGameStatus('ended'));

    // If the user landed here fresh (no stored color), they might be trying to join
    const stored = sessionStorage.getItem(`chess_color_${gameId}`);
    if (!stored) {
      // Emit join_game and wait for response
      emit('join_game', { gameId });
    }

    return () => {
      offStart();
      offEnded();
    };
  }, [on, emit, gameId]);

  useEffect(() => {
    const offJoined = on('game_joined', ({ color, fen }) => {
      sessionStorage.setItem(`chess_color_${gameId}`, color);
      setPlayerColor(color);
      if (fen && fen !== 'start') setInitialFen(fen);
    });

    const offError = on('error', ({ message }) => {
      console.error('[GamePage]', message);
    });

    return () => {
      offJoined();
      offError();
    };
  }, [on, gameId]);

  const copyLink = useCallback(() => {
    navigator.clipboard.writeText(inviteUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [inviteUrl]);

  if (!playerColor) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg-primary)',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ fontSize: 40 }}>⏳</div>
        <p style={{ color: 'var(--text-secondary)', fontSize: 16 }}>Connecting to game…</p>
      </main>
    );
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: 'var(--bg-primary)',
        padding: '24px 16px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 24,
      }}
    >
      {/* Header */}
      <header
        style={{
          width: '100%',
          maxWidth: 900,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Link
          href="/"
          style={{
            textDecoration: 'none',
            color: 'var(--text-primary)',
            fontWeight: 700,
            fontSize: 20,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          ♟️ ChessNow
        </Link>

        {gameStatus === 'waiting' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              Share link:
            </span>
            <div className="copy-area">
              <span className="copy-link">{inviteUrl}</span>
              <button
                className="btn btn-ghost"
                onClick={copyLink}
                style={{ padding: '6px 14px', fontSize: 12 }}
                id="btn-copy-link"
              >
                {copied ? '✓ Copied!' : 'Copy'}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Game board + side panel */}
      <div style={{ width: '100%', maxWidth: 900 }}>
        <ChessGame
          gameId={gameId}
          playerColor={playerColor}
          initialFen={initialFen}
        />
      </div>
    </main>
  );
}
