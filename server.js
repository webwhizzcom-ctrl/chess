const { createServer } = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');

const httpServer = createServer((req, res) => {
  // Basic health-check endpoint for Railway/Render
  if (req.url === '/' || req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'chessnow-socket' }));
  }
});

// Allow multiple origins: local dev + any Netlify deploy URL
const allowedOrigins = [
  'http://localhost:3000',
  process.env.NEXT_PUBLIC_APP_URL,
  // Netlify deploy previews follow this pattern:
  /https:\/\/.*\.netlify\.app$/,
].filter(Boolean);

const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true); // allow server-to-server
      const allowed = allowedOrigins.some((o) =>
        typeof o === 'string' ? o === origin : o instanceof RegExp ? o.test(origin) : false
      );
      if (allowed) return callback(null, true);
      console.warn(`[CORS] Blocked origin: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
});

// In-memory game store
// gameId → { fen, players: [socketId], colors: {socketId: 'w'|'b'}, status }
const games = new Map();

io.on('connection', (socket) => {
  console.log(`[connect] ${socket.id}`);

  socket.on('create_game', () => {
    const gameId = uuidv4();
    games.set(gameId, {
      fen: 'start',
      players: [socket.id],
      colors: { [socket.id]: 'w' },
      status: 'waiting',
    });
    socket.join(gameId);
    socket.emit('game_created', { gameId, color: 'w' });
    console.log(`[create] ${gameId}`);
  });

  socket.on('join_game', ({ gameId }) => {
    const game = games.get(gameId);
    if (!game) {
      socket.emit('error', { message: 'Game not found.' });
      return;
    }
    if (game.status !== 'waiting') {
      socket.emit('error', { message: 'Game is already full or has ended.' });
      return;
    }
    game.players.push(socket.id);
    game.colors[socket.id] = 'b';
    game.status = 'active';
    socket.join(gameId);
    socket.emit('game_joined', { gameId, color: 'b', fen: game.fen });
    io.to(gameId).emit('game_start', { fen: game.fen, players: game.players, colors: game.colors });
    console.log(`[join] ${gameId}`);
  });

  socket.on('move', ({ gameId, from, to, promotion, fen, san, moveQuality }) => {
    const game = games.get(gameId);
    if (!game) return;
    game.fen = fen;
    socket.to(gameId).emit('opponent_move', { from, to, promotion, fen, san, moveQuality });
    console.log(`[move] ${gameId} | ${san} | ${moveQuality}`);
  });

  socket.on('game_over', ({ gameId, reason, winner }) => {
    const game = games.get(gameId);
    if (!game) return;
    game.status = 'ended';
    io.to(gameId).emit('game_ended', { reason, winner });
    console.log(`[game_over] ${gameId} | ${reason} | winner:${winner}`);
    // Clean up game after a delay
    setTimeout(() => games.delete(gameId), 60_000);
  });

  socket.on('rejoin_game', ({ gameId, color }) => {
    const game = games.get(gameId);
    if (!game) {
      socket.emit('error', { message: 'Game no longer exists.' });
      return;
    }
    socket.join(gameId);
    const oldId = Object.keys(game.colors).find((id) => game.colors[id] === color);
    if (oldId) {
      delete game.colors[oldId];
      game.colors[socket.id] = color;
      const idx = game.players.indexOf(oldId);
      if (idx !== -1) game.players[idx] = socket.id;
    }
    socket.emit('game_rejoined', { fen: game.fen, color, status: game.status });
    console.log(`[rejoin] ${gameId} color:${color}`);
  });

  socket.on('disconnect', () => {
    console.log(`[disconnect] ${socket.id}`);
    for (const [gameId, game] of games.entries()) {
      if (game.players.includes(socket.id) && game.status === 'active') {
        socket.to(gameId).emit('opponent_disconnected');
      }
    }
  });
});

const PORT = process.env.PORT || process.env.SOCKET_PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`✅ Socket.io server running on port ${PORT}`);
});
