import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#090b10',
};

export const metadata: Metadata = {
  title: 'Tessitore di Cronache - Archivio e Compendio D&D',
  description: 'Tessitore di Cronache - Assistente e Compendio per D&D con importatore PDF e catalogazione intelligente del Bestiario.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/favicon-32x32.png'],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Tessitore',
  },
  openGraph: {
    title: 'Tessitore di Cronache - Archivio e Compendio D&D',
    description: 'Tessitore di Cronache - Assistente e Compendio per D&D con importatore PDF e catalogazione intelligente del Bestiario.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it" className="dark">
      <body className="font-body antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
