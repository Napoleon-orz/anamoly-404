import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Station Home',
  description: 'A numbers station that reads dead links aloud.',
};

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#14110d',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
