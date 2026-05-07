'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSocket } from './hooks/useSocket';

export default function Home() {
  const router = useRouter();
  const { emit, on } = useSocket();
  const [joinId, setJoinId] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const offCreated = on('game_created', ({ gameId, color }) => {
      // Store color in sessionStorage for the game page
      sessionStorage.setItem(`chess_color_${gameId}`, color);
      router.push(`/game/${gameId}`);
    });

    const offJoined = on('game_joined', ({ gameId, color, fen }) => {
      sessionStorage.setItem(`chess_color_${gameId}`, color);
      if (fen && fen !== 'start') {
        sessionStorage.setItem(`chess_fen_${gameId}`, fen);
      }
      router.push(`/game/${gameId}`);
    });

    const offError = on('error', ({ message }) => {
      setError(message);
      setCreating(false);
      setJoining(false);
    });

    return () => {
      offCreated();
      offJoined();
      offError();
    };
  }, [on, router]);

  const handleCreate = useCallback(() => {
    setCreating(true);
    setError('');
    emit('create_game');
  }, [emit]);

  const handleJoin = useCallback(() => {
    const id = joinId.trim();
    if (!id) { setError('Please enter a Game ID or paste the invite link.'); return; }
    // Support full URL or just the ID
    const gameId = id.includes('/game/') ? id.split('/game/')[1].split('?')[0] : id;
    setJoining(true);
    setError('');
    emit('join_game', { gameId });
  }, [emit, joinId]);

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        background: 'var(--bg-primary)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Background decorations */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'radial-gradient(ellipse 80% 60% at 50% -20%, rgba(108,99,255,0.18) 0%, transparent 60%)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '-10%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '120%',
          height: '40%',
          backgroundImage:
            'radial-gradient(ellipse 60% 60% at 50% 100%, rgba(34,212,122,0.06) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Logo / Hero */}
      <div style={{ textAlign: 'center', marginBottom: 48, position: 'relative', zIndex: 1 }}>
        <div style={{ fontSize: 72, lineHeight: 1, marginBottom: 16 }}>♟️</div>
        <h1
          style={{
            fontSize: 'clamp(36px, 7vw, 64px)',
            fontWeight: 800,
            letterSpacing: '-0.03em',
            background: 'linear-gradient(135deg, #f0f2f8 30%, #a78bfa 70%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            marginBottom: 12,
          }}
        >
          ChessNow
        </h1>
        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: 18,
            maxWidth: 420,
            lineHeight: 1.6,
          }}
        >
          Instant 1v1 chess with AI-powered move quality feedback.{' '}
          <span style={{ color: 'var(--text-muted)' }}>No signup required.</span>
        </p>
      </div>

      {/* Cards */}
      <div
        style={{
          display: 'flex',
          gap: 16,
          flexWrap: 'wrap',
          justifyContent: 'center',
          maxWidth: 640,
          width: '100%',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {/* Create */}
        <div
          className="card glow-border"
          style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div>
            <div style={{ fontSize: 28, marginBottom: 8 }}>🎮</div>
            <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Create Game</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.5 }}>
              Start a new game and share the link with your opponent.
            </p>
          </div>
          <button
            className="btn btn-primary"
            onClick={handleCreate}
            disabled={creating}
            id="btn-create-game"
            style={{ width: '100%' }}
          >
            {creating ? (
              <>
                <span
                  className="pulse-dot"
                  style={{ color: 'rgba(255,255,255,0.7)' }}
                />
                Creating…
              </>
            ) : (
              '+ Create Game'
            )}
          </button>
        </div>

        {/* Join */}
        <div className="card" style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ fontSize: 28, marginBottom: 8 }}>🔗</div>
            <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Join Game</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.5 }}>
              Paste an invite link or enter a Game ID to join.
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              className="input"
              id="input-join-id"
              placeholder="Game ID or invite link…"
              value={joinId}
              onChange={(e) => setJoinId(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
            />
            <button
              className="btn btn-secondary"
              onClick={handleJoin}
              disabled={joining}
              id="btn-join-game"
            >
              {joining ? (
                <>
                  <span className="pulse-dot" style={{ color: 'var(--text-secondary)' }} />
                  Joining…
                </>
              ) : (
                'Join Game →'
              )}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          style={{
            marginTop: 20,
            padding: '12px 20px',
            background: 'rgba(255,77,109,0.12)',
            border: '1px solid rgba(255,77,109,0.35)',
            borderRadius: 10,
            color: 'var(--red)',
            fontSize: 13,
            position: 'relative',
            zIndex: 1,
          }}
        >
          {error}
        </div>
      )}

      {/* Feature pills */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          justifyContent: 'center',
          marginTop: 48,
          position: 'relative',
          zIndex: 1,
        }}
      >
        {['Real-time sync', 'Move quality AI', 'No login needed', 'Instant share'].map((f) => (
          <span
            key={f}
            className="badge"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
            }}
          >
            {f}
          </span>
        ))}
      </div>
    </main>
  );
}
