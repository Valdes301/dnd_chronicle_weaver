import type { Metadata } from 'next';
import { Belleza, Literata } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';

const belleza = Belleza({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-belleza',
});

const literata = Literata({
  subsets: ['latin'],
  variable: '--font-literata',
});

export const metadata: Metadata = {
  title: 'Tessitore di Cronache — D&D 5e',
  description: 'Gestione Campagna D&D 5e, Armeria, Oggetti, Scheda Personaggio, Pesi in Kg e Padronanze 5e.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it" className={`dark ${belleza.variable} ${literata.variable}`}>
      <body className="font-body bg-background text-foreground min-h-screen antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
