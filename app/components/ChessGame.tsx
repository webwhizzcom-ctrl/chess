'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Chess, Move } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { useStockfish, classifyMove, MoveQuality } from '../hooks/useStockfish';
import { useSocket } from '../hooks/useSocket';
import MoveFeedback from './MoveFeedback';
import MoveHistory from './MoveHistory';
import PromotionModal from './PromotionModal';

interface MoveEntry {
  san: string;
  quality?: MoveQuality;
  color: 'w' | 'b';
}

interface Props {
  gameId: string;
  playerColor: 'w' | 'b';
  initialFen?: string;
}

type GameStatus = 'waiting' | 'active' | 'ended';

export default function ChessGame({ gameId, playerColor, initialFen }: Props) {
  const [chess] = useState(() => {
    const g = new Chess();
    if (initialFen && initialFen !== 'start') g.load(initialFen);
    return g;
  });
  const [fen, setFen] = useState(chess.fen());
  const [status, setStatus] = useState<GameStatus>('waiting');
  const [statusMsg, setStatusMsg] = useState('Waiting for opponent...');
  const [moveHistory, setMoveHistory] = useState<MoveEntry[]>([]);
  const [lastQuality, setLastQuality] = useState<MoveQuality | null>(null);
  const [lastSan, setLastSan] = useState<string>('');
  const [qualityKey, setQualityKey] = useState(0);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null);
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);
  const [gameResult, setGameResult] = useState<string | null>(null);
  const chessRef = useRef(chess);

  const { evaluate } = useStockfish();
  const { emit, on } = useSocket();

  const isMyTurn = useCallback(() => {
    return chessRef.current.turn() === playerColor && status === 'active';
  }, [playerColor, status]);

  const triggerFeedback = useCallback((quality: MoveQuality, san: string) => {
    setLastQuality(quality);
    setLastSan(san);
    setQualityKey((k) => k + 1);
  }, []);

  const checkGameOver = useCallback(() => {
    const g = chessRef.current;
    if (!g.isGameOver()) return;

    let reason = '';
    let winner: 'w' | 'b' | null = null;

    if (g.isCheckmate()) {
      winner = g.turn() === 'w' ? 'b' : 'w';
      reason = 'Checkmate';
    } else if (g.isStalemate()) {
      reason = 'Stalemate';
    } else if (g.isThreefoldRepetition()) {
      reason = 'Threefold repetition';
    } else if (g.isInsufficientMaterial()) {
      reason = 'Insufficient material';
    } else if (g.isDraw()) {
      reason = 'Draw';
    }

    emit('game_over', { gameId, reason, winner });
    const msg =
      winner === null
        ? `Draw — ${reason}`
        : winner === playerColor
        ? `You won! 🏆 ${reason}`
        : `You lost. ${reason}`;
    setGameResult(msg);
    setStatus('ended');
    setStatusMsg(msg);
  }, [gameId, playerColor, emit]);

  // Socket listeners
  useEffect(() => {
    const offStart = on('game_start', () => {
      setStatus('active');
      setStatusMsg('Your turn');
      setOpponentDisconnected(false);
    });

    const offOpponentMove = on('opponent_move', ({ from, to, promotion, fen: newFen, san, moveQuality }) => {
      chessRef.current.load(newFen);
      setFen(newFen);
      const opponentColor: 'w' | 'b' = playerColor === 'w' ? 'b' : 'w';
      setMoveHistory((h) => [...h, { san, quality: moveQuality as MoveQuality, color: opponentColor }]);
      triggerFeedback(moveQuality as MoveQuality, san);
      // Check game over after opponent moves
      if (chessRef.current.isGameOver()) {
        checkGameOver();
      } else {
        setStatusMsg('Your turn');
      }
    });

    const offGameEnded = on('game_ended', ({ reason, winner }) => {
      setStatus('ended');
      const msg =
        winner === null
          ? `Draw — ${reason}`
          : winner === playerColor
          ? `You won! 🏆 ${reason}`
          : `You lost. ${reason}`;
      setGameResult(msg);
      setStatusMsg(msg);
    });

    const offDisconnect = on('opponent_disconnected', () => {
      setOpponentDisconnected(true);
      setStatusMsg('Opponent disconnected...');
    });

    return () => {
      offStart();
      offOpponentMove();
      offGameEnded();
      offDisconnect();
    };
  }, [on, playerColor, triggerFeedback, checkGameOver]);

  const executeMove = useCallback(
    async (from: string, to: string, promotion?: string) => {
      if (!isMyTurn()) return false;

      const fenBefore = chessRef.current.fen();

      let move: Move | null = null;
      try {
        move = chessRef.current.move({
          from,
          to,
          promotion: promotion as 'q' | 'r' | 'b' | 'n' | undefined,
        });
      } catch {
        return false;
      }
      if (!move) return false;

      const fenAfter = chessRef.current.fen();
      setFen(fenAfter);
      setStatusMsg("Opponent's turn");

      // Non-blocking eval
      let quality: MoveQuality = 'good';
      try {
        const [evalBefore, evalAfter] = await Promise.all([
          evaluate(fenBefore, 8),
          evaluate(fenAfter, 8),
        ]);
        quality = classifyMove(evalBefore.score, evalAfter.score, playerColor === 'w');
      } catch {
        // Engine not ready — default to 'good'
      }

      setMoveHistory((h) => [...h, { san: move!.san, quality, color: playerColor }]);
      triggerFeedback(quality, move.san);

      emit('move', {
        gameId,
        from,
        to,
        promotion,
        fen: fenAfter,
        san: move.san,
        moveQuality: quality,
      });

      checkGameOver();
      return true;
    },
    [isMyTurn, evaluate, playerColor, emit, gameId, triggerFeedback, checkGameOver]
  );

  // react-chessboard v5: onPieceDrop receives { piece, sourceSquare, targetSquare }
  const onDrop = useCallback(
    ({ sourceSquare, targetSquare }: { sourceSquare: string; targetSquare: string | null; piece: unknown }) => {
      if (!isMyTurn() || !targetSquare) return false;

      const piece = chessRef.current.get(sourceSquare as Parameters<typeof chessRef.current.get>[0]);
      const isPromotion =
        piece?.type === 'p' &&
        ((piece.color === 'w' && targetSquare[1] === '8') ||
          (piece.color === 'b' && targetSquare[1] === '1'));

      if (isPromotion) {
        const legalMoves = chessRef.current.moves({
          square: sourceSquare as Parameters<typeof chessRef.current.moves>[0]['square'],
          verbose: true,
        });
        const isLegal = legalMoves.some((m) => m.to === targetSquare);
        if (!isLegal) return false;
        setPendingPromotion({ from: sourceSquare, to: targetSquare });
        return false;
      }

      executeMove(sourceSquare, targetSquare);
      return true;
    },
    [isMyTurn, executeMove]
  );

  const handlePromotion = useCallback(
    (piece: 'q' | 'r' | 'b' | 'n') => {
      if (!pendingPromotion) return;
      const { from, to } = pendingPromotion;
      setPendingPromotion(null);
      executeMove(from, to, piece);
    },
    [pendingPromotion, executeMove]
  );

  const boardOrientation: 'white' | 'black' = playerColor === 'w' ? 'white' : 'black';

  return (
    <div
      style={{
        display: 'flex',
        gap: 24,
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        justifyContent: 'center',
      }}
      className="game-layout"
    >
      {/* Board */}
      <div>
        <div className="board-wrapper" style={{ width: 'min(75vw, 560px)' }}>
          <Chessboard
            options={{
              position: fen,
              onPieceDrop: onDrop,
              boardOrientation,
              boardStyle: { borderRadius: '12px' },
              darkSquareStyle: { backgroundColor: '#2d4a6e' },
              lightSquareStyle: { backgroundColor: '#8fb5d8' },
              animationDurationInMs: 180,
              allowDrawingArrows: true,
            }}
          />
        </div>

        {/* Feedback below board */}
        <div style={{ marginTop: 16, minHeight: 48 }}>
          <MoveFeedback key={qualityKey} quality={lastQuality} san={lastSan} />
        </div>
      </div>

      {/* Side panel */}
      <div
        className="side-panel"
        style={{ width: 260, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {/* Status */}
        <div
          className={`status-bar ${
            status === 'waiting'
              ? 'status-waiting'
              : status === 'active'
              ? 'status-active'
              : 'status-ended'
          }`}
        >
          {status === 'waiting' && (
            <div className="pulse-dot" style={{ color: 'var(--accent)' }} />
          )}
          {status === 'active' && !gameResult && (
            <div
              className="turn-indicator"
              style={
                chessRef.current.turn() === 'w'
                  ? { background: '#f0f2f8' }
                  : { background: '#2a2a2a' }
              }
            />
          )}
          <span style={{ fontSize: 13, fontWeight: 600 }}>{statusMsg}</span>
        </div>

        {opponentDisconnected && !gameResult && (
          <div
            className="status-bar"
            style={{
              background: 'rgba(245,166,35,0.1)',
              border: '1px solid rgba(245,166,35,0.3)',
              color: 'var(--amber)',
            }}
          >
            <span>⚠️ Opponent disconnected</span>
          </div>
        )}

        {/* Player info */}
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: playerColor === 'w' ? '#f0f2f8' : '#1a1e2a',
                border: '2px solid var(--border-highlight)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
                flexShrink: 0,
              }}
            >
              {playerColor === 'w' ? '♔' : '♚'}
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                You ({playerColor === 'w' ? 'White' : 'Black'})
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: "'Space Mono', monospace" }}>
                {gameId.slice(0, 8)}…
              </div>
            </div>
          </div>
        </div>

        {/* Move history */}
        <div className="card" style={{ padding: 16 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--text-muted)',
              marginBottom: 10,
            }}
          >
            Move History
          </div>
          <MoveHistory moves={moveHistory} />
        </div>

        {/* Legend */}
        <div className="card" style={{ padding: 16 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--text-muted)',
              marginBottom: 10,
            }}
          >
            Move Quality
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[
              { q: 'Brilliant 💎', color: 'var(--brilliant)' },
              { q: 'Great 🔥',     color: 'var(--great)'     },
              { q: 'Good 👍',      color: 'var(--good)'      },
              { q: 'Mistake ⚠️',  color: 'var(--mistake)'   },
              { q: 'Blunder ❌',   color: 'var(--blunder)'   },
            ].map(({ q, color }) => (
              <div key={q} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{q}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {pendingPromotion && (
        <PromotionModal color={playerColor} onSelect={handlePromotion} />
      )}
    </div>
  );
}
