import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ChessNow – Real-Time 1v1 Chess',
  description:
    'Play instant 1v1 chess with friends. No signup needed. Get AI-powered move quality feedback after every move.',
  keywords: ['chess', 'multiplayer', 'real-time', 'online chess', '1v1'],
  openGraph: {
    title: 'ChessNow – Real-Time 1v1 Chess',
    description: 'Instant 1v1 chess. No signup. Move quality feedback.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
