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
  title: 'Tessitore di Cronache - Archivio e Compendio D&D 5e',
  description: 'Tessitore di Cronache - Assistente e Compendio per D&D 5e con importatore PDF e catalogazione intelligente del Bestiario.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Tessitore 5e',
  },
  openGraph: {
    title: 'Tessitore di Cronache - Archivio e Compendio D&D 5e',
    description: 'Tessitore di Cronache - Assistente e Compendio per D&D 5e con importatore PDF e catalogazione intelligente del Bestiario.',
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
