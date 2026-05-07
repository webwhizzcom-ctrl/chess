// Stockfish WASM Worker
// Loads Stockfish via CDN and handles UCI protocol messaging

let stockfish = null;
let isReady = false;
let resolveReady = null;

// We'll dynamically import the Stockfish WASM module from CDN
importScripts('https://cdn.jsdelivr.net/npm/stockfish@16.0.0/src/stockfish-nnue-16-single.js');

// Stockfish module exposes a global `Stockfish` factory
(async () => {
  try {
    stockfish = await Stockfish();
    stockfish.addMessageListener((msg) => {
      // Forward all engine output to main thread
      self.postMessage({ type: 'uci_output', data: msg });

      if (msg === 'readyok') {
        isReady = true;
        if (resolveReady) resolveReady();
        self.postMessage({ type: 'ready' });
      }
    });

    // Initialize UCI
    stockfish.postMessage('uci');
    stockfish.postMessage('isready');
  } catch (err) {
    self.postMessage({ type: 'error', data: err.message });
  }
})();

self.onmessage = (e) => {
  const { type, data } = e.data;

  if (!stockfish) {
    self.postMessage({ type: 'error', data: 'Engine not initialized' });
    return;
  }

  if (type === 'evaluate') {
    const { fen, depth } = data;
    stockfish.postMessage('stop');
    stockfish.postMessage(`position fen ${fen}`);
    stockfish.postMessage(`go depth ${depth}`);
  } else if (type === 'stop') {
    stockfish.postMessage('stop');
  } else if (type === 'uci_command') {
    stockfish.postMessage(data);
  }
};
