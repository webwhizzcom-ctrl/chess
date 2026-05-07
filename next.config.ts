import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // No COOP/COEP needed for stockfish.js v10 (no SharedArrayBuffer required)
  // They would block CDN imports anyway
};

export default nextConfig;
