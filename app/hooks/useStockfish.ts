'use client';

import { useEffect, useRef, useCallback } from 'react';

export type MoveQuality = 'blunder' | 'mistake' | 'good' | 'great' | 'brilliant';

interface EvalResult {
  score: number; // centipawns from white's POV
}

type EvalCallback = (result: EvalResult) => void;

interface PendingEval {
  resolve: EvalCallback;
}

/**
 * Single persistent Stockfish worker hook using the nmrugg/stockfish.js CDN build.
 * This build is a pure Worker-compatible JS file that speaks UCI via postMessage/onmessage.
 */
export function useStockfish() {
  const workerRef = useRef<Worker | null>(null);
  const isReadyRef = useRef(false);
  const pendingRef = useRef<PendingEval | null>(null);
  const outputBufRef = useRef<string[]>([]);
  const evalTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Use nmrugg/stockfish.js lite – a self-contained Worker-compatible script
    // This version uses simple postMessage strings on both sides (pure UCI)
    const STOCKFISH_URL =
      'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js';

    let worker: Worker;
    try {
      worker = new Worker(STOCKFISH_URL);
    } catch {
      // Fallback: blob worker that just loads the script
      const blob = new Blob(
        [`importScripts(${JSON.stringify(STOCKFISH_URL)});`],
        { type: 'application/javascript' }
      );
      worker = new Worker(URL.createObjectURL(blob));
    }

    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent<string>) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);

      if (line === 'readyok') {
        isReadyRef.current = true;
        return;
      }

      if (line.startsWith('info') && line.includes('score')) {
        outputBufRef.current.push(line);
      }

      if (line.startsWith('bestmove') && pendingRef.current) {
        // Cancel fallback timeout
        if (evalTimeoutRef.current) clearTimeout(evalTimeoutRef.current);

        const lastInfo = outputBufRef.current[outputBufRef.current.length - 1] || '';
        const score = parseScore(lastInfo);
        outputBufRef.current = [];
        const cb = pendingRef.current;
        pendingRef.current = null;
        cb.resolve({ score });
      }
    };

    worker.onerror = (e) => {
      console.warn('[Stockfish] Worker error:', e.message);
    };

    // Init UCI
    worker.postMessage('uci');
    worker.postMessage('setoption name Hash value 16');
    worker.postMessage('isready');

    return () => {
      worker.terminate();
    };
  }, []);

  const send = useCallback((cmd: string) => {
    workerRef.current?.postMessage(cmd);
  }, []);

  const evaluate = useCallback(
    (fen: string, depth = 8): Promise<EvalResult> => {
      return new Promise((resolve) => {
        outputBufRef.current = [];
        pendingRef.current = { resolve };

        send('stop');
        send(`position fen ${fen}`);
        send(`go depth ${depth}`);

        // Fallback: resolve with 0 if engine doesn't respond in 3s
        if (evalTimeoutRef.current) clearTimeout(evalTimeoutRef.current);
        evalTimeoutRef.current = setTimeout(() => {
          if (pendingRef.current) {
            pendingRef.current = null;
            resolve({ score: 0 });
          }
        }, 3000);
      });
    },
    [send]
  );

  return { evaluate, isReady: isReadyRef };
}

function parseScore(line: string): number {
  const cpMatch = line.match(/score cp (-?\d+)/);
  if (cpMatch) return parseInt(cpMatch[1], 10);

  const mateMatch = line.match(/score mate (-?\d+)/);
  if (mateMatch) {
    const m = parseInt(mateMatch[1], 10);
    return m > 0 ? 10000 : -10000;
  }

  return 0;
}

export function classifyMove(
  beforeScore: number,
  afterScore: number,
  isWhite: boolean
): MoveQuality {
  // Scores are from white's POV. For the moving side: white gains if score goes up, black gains if score goes down.
  const delta = isWhite ? afterScore - beforeScore : beforeScore - afterScore;

  if (delta <= -300) return 'blunder';
  if (delta <= -100) return 'mistake';
  if (delta <= 50)   return 'good';
  if (delta <= 200)  return 'great';
  return 'brilliant';
}
