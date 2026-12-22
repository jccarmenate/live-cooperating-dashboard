import type { Metadata, Viewport } from 'next';
import { Archivo_Black, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import { IosInputZoom } from '@/ui/IosInputZoom';
import './globals.css';

const display = Archivo_Black({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-archivo-black',
});
const sans = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono' });

const title = 'Relay';
const description = 'A live multiplayer whiteboard where cursors, shapes and edits sync instantly.';
// Vercel sets this to the production domain; social cards need absolute image URLs.
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(domain ? `https://${domain}` : 'http://localhost:4000'),
  title,
  description,
  openGraph: { title, description, type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Draw under notches; the board pads itself back with the `safe-area` utility.
  viewportFit: 'cover',
  // The on-screen keyboard shrinks the layout, so fixed bars and the sheet stay above it.
  interactiveWidget: 'resizes-content',
  themeColor: '#f4f1ea',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="bg-paper font-sans text-ink antialiased">
        <IosInputZoom />
        {children}
      </body>
    </html>
  );
}
