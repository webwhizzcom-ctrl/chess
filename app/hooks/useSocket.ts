'use client';

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3001';

export interface ServerToClientEvents {
  game_created: (data: { gameId: string; color: 'w' | 'b' }) => void;
  game_joined: (data: { gameId: string; color: 'w' | 'b'; fen: string }) => void;
  game_start: (data: { fen: string; players: string[]; colors: Record<string, string> }) => void;
  game_rejoined: (data: { fen: string; color: 'w' | 'b'; status: string }) => void;
  opponent_move: (data: { from: string; to: string; promotion?: string; fen: string; san: string; moveQuality: string }) => void;
  game_ended: (data: { reason: string; winner: string | null }) => void;
  opponent_disconnected: () => void;
  error: (data: { message: string }) => void;
}

export interface ClientToServerEvents {
  create_game: () => void;
  join_game: (data: { gameId: string }) => void;
  move: (data: { gameId: string; from: string; to: string; promotion?: string; fen: string; san: string; moveQuality: string }) => void;
  game_over: (data: { gameId: string; reason: string; winner: string | null }) => void;
  rejoin_game: (data: { gameId: string; color: 'w' | 'b' }) => void;
}

export function useSocket() {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const socket = io(SOCKET_URL, {
      transports: ['websocket'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    }) as Socket<ServerToClientEvents, ClientToServerEvents>;
    socketRef.current = socket;
    return () => { socket.disconnect(); };
  }, []);

  const emit = useCallback(<K extends keyof ClientToServerEvents>(
    event: K,
    ...args: Parameters<ClientToServerEvents[K]>
  ) => {
    socketRef.current?.emit(event, ...args);
  }, []);

  const on = useCallback(<K extends keyof ServerToClientEvents>(
    event: K,
    handler: ServerToClientEvents[K]
  ) => {
    socketRef.current?.on(event, handler as never);
    return () => { socketRef.current?.off(event, handler as never); };
  }, []);

  return { emit, on, socketRef };
}
