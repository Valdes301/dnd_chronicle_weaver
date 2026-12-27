'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

type ArcaneLoadingVariant = 'fullscreen' | 'section' | 'overlay';

interface ArcaneLoadingScreenProps {
  title?: string;
  subtitle?: string;
  variant?: ArcaneLoadingVariant;
  className?: string;
  children?: React.ReactNode;
}

const ARCANE_WHISPERS = [
  'Risvegliando gli annali del Reame...',
  'Allineando le rune del destino...',
  'Consultando il grimorio del Master...',
  'Intrecciando mappe, eroi e leggende...',
];

const RUNE_GLYPHS = [
  { glyph: 'ᚠ', x: 120, y: 34 },
  { glyph: 'ᚢ', x: 163, y: 45.5 },
  { glyph: 'ᚦ', x: 194.5, y: 77 },
  { glyph: 'ᚨ', x: 206, y: 120 },
  { glyph: 'ᚱ', x: 194.5, y: 163 },
  { glyph: 'ᚲ', x: 163, y: 194.5 },
  { glyph: 'ᚷ', x: 120, y: 206 },
  { glyph: 'ᚹ', x: 77, y: 194.5 },
  { glyph: 'ᚺ', x: 45.5, y: 163 },
  { glyph: 'ᛁ', x: 34, y: 120 },
  { glyph: 'ᛃ', x: 45.5, y: 77 },
  { glyph: 'ᛇ', x: 77, y: 45.5 },
] as const;

export function ArcaneLoadingScreen({
  title = 'Caricamento Cronache',
  subtitle = 'Risvegliando gli annali del Reame...',
  variant = 'fullscreen',
  className,
  children,
}: ArcaneLoadingScreenProps) {
  const coreGradId = `arcane-core-${variant}`;
  const goldGradId = `arcane-gold-${variant}`;
  const arcGradId = `arcane-arc-${variant}`;
  const [whisperIndex, setWhisperIndex] = useState<number>(-1);

  useEffect(() => {
    const timer = setInterval(() => {
      setWhisperIndex((prev) => (prev < 0 ? 1 : (prev + 1) % ARCANE_WHISPERS.length));
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  const displaySubtitle =
    whisperIndex >= 0 ? ARCANE_WHISPERS[whisperIndex] : subtitle;

  const isOverlay = variant === 'overlay';
  const isSection = variant === 'section';

  const containerClasses = cn(
    'relative flex flex-col items-center justify-center text-center select-none overflow-hidden px-6',
    variant === 'fullscreen' && 'min-h-[100dvh] w-full py-10 bg-[#090807] text-amber-100',
    isSection && 'flex-1 w-full min-h-[58vh] py-14 rounded-2xl text-amber-100',
    isOverlay && 'fixed inset-0 z-[99998] bg-stone-950/90 backdrop-blur-md text-amber-100',
    className
  );

  const ringSizeClass = isSection
    ? 'w-32 h-32 sm:w-36 sm:h-36 mb-5'
    : 'w-44 h-44 sm:w-52 sm:h-52 mb-6';

  return (
    <div role="status" aria-live="polite" className={containerClasses}>
      {/* Sfondo radiale caldo in stile grimorio */}
      {!isSection && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(217,119,6,0.14)_0%,rgba(17,13,10,0.92)_58%,#070605_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20 bg-[radial-gradient(#f59e0b_1px,transparent_1px)] [background-size:28px_28px]"
          />
        </>
      )}

      {/* Cerchio Arcano + D20 al centro */}
      <div className={cn('relative flex items-center justify-center', ringSizeClass)}>
        <div
          aria-hidden="true"
          className="arcane-aura absolute inset-3 rounded-full bg-amber-500/20 blur-2xl pointer-events-none"
        />

        <svg
          viewBox="0 0 240 240"
          className="w-full h-full drop-shadow-[0_0_22px_rgba(245,158,11,0.35)]"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={coreGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.32" />
              <stop offset="55%" stopColor="#d97706" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id={arcGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
              <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#92400e" stopOpacity="0" />
            </linearGradient>
          </defs>

          <circle cx="120" cy="120" r="105" fill={`url(#${coreGradId})`} />

          {/* Anello esterno con tacche astrolabio e rune */}
          <g
            className="arcane-spin-slow animate-[spin_26s_linear_infinite]"
            style={{ transformOrigin: '120px 120px' }}
          >
            <circle
              cx="120"
              cy="120"
              r="108"
              fill="none"
              stroke="#78350f"
              strokeWidth="1.25"
              strokeDasharray="3 5"
            />
            <circle
              cx="120"
              cy="120"
              r="98"
              fill="none"
              stroke={`url(#${goldGradId})`}
              strokeWidth="1.4"
              strokeOpacity="0.65"
            />
            <path
              d="M 120 22 A 98 98 0 0 1 218 120"
              fill="none"
              stroke={`url(#${arcGradId})`}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            {RUNE_GLYPHS.map((item, idx) => (
              <text
                key={item.glyph + idx}
                x={item.x}
                y={item.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#fbbf24"
                fillOpacity="0.72"
                fontSize="9"
                fontFamily="serif"
              >
                {item.glyph}
              </text>
            ))}
          </g>

          {/* Anello interno contro-rotante con ottagramma arcano */}
          <g
            className="arcane-spin-reverse animate-[spin_16s_linear_infinite_reverse]"
            style={{ transformOrigin: '120px 120px' }}
          >
            <circle
              cx="120"
              cy="120"
              r="72"
              fill="none"
              stroke="#d97706"
              strokeWidth="1.2"
              strokeOpacity="0.55"
              strokeDasharray="10 6"
            />
            <polygon
              points="120,52 168,120 120,188 72,120"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="1"
              strokeOpacity="0.38"
            />
            <polygon
              points="72,72 168,72 168,168 72,168"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="1"
              strokeOpacity="0.28"
            />
            <circle cx="120" cy="48" r="2.6" fill="#fef08a" />
            <circle cx="120" cy="192" r="2.2" fill="#f59e0b" />
          </g>

          {/* Dado D20 centrale fluttuante */}
          <g className="arcane-float" style={{ transformOrigin: '120px 120px' }}>
            <polygon
              points="120,76 158,98 158,142 120,164 82,142 82,98"
              fill="#1c140d"
              fillOpacity="0.92"
              stroke={`url(#${goldGradId})`}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Facce interne dell'icosaedro D20 */}
            <polygon
              points="120,90 146,133 94,133"
              fill="#451a03"
              fillOpacity="0.55"
              stroke="#fbbf24"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <g stroke="#d97706" strokeWidth="1.1" strokeOpacity="0.82" fill="none">
              <line x1="120" y1="76" x2="120" y2="90" />
              <line x1="120" y1="76" x2="94" y2="133" />
              <line x1="120" y1="76" x2="146" y2="133" />
              <line x1="82" y1="98" x2="120" y2="90" />
              <line x1="158" y1="98" x2="120" y2="90" />
              <line x1="82" y1="98" x2="94" y2="133" />
              <line x1="158" y1="98" x2="146" y2="133" />
              <line x1="82" y1="142" x2="94" y2="133" />
              <line x1="158" y1="142" x2="146" y2="133" />
              <line x1="120" y1="164" x2="94" y2="133" />
              <line x1="120" y1="164" x2="146" y2="133" />
            </g>
            <text
              x="120"
              y="121"
              textAnchor="middle"
              dominantBaseline="central"
              fill="#fef08a"
              fontSize="13"
              fontWeight="700"
              fontFamily="var(--font-belleza), serif"
            >
              20
            </text>
          </g>
        </svg>
      </div>

      {/* Testo & Divisore Ornamentale */}
      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-3">
        <h2
          className={cn(
            'font-headline font-bold tracking-[0.12em] uppercase bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent text-balance drop-shadow-[0_2px_10px_rgba(245,158,11,0.22)]',
            isSection ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'
          )}
        >
          {title}
        </h2>

        <div className="flex items-center gap-3 w-44" aria-hidden="true">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-500/60" />
          <span className="h-1.5 w-1.5 rotate-45 bg-amber-300/90 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-500/60" />
        </div>

        <p className="font-body italic text-xs sm:text-sm text-stone-300/90 leading-relaxed min-h-[1.5rem] px-2 transition-opacity duration-300">
          {displaySubtitle}
        </p>

        {/* Scia di mana scorrevole */}
        <div
          aria-hidden="true"
          className="relative h-[3px] w-48 overflow-hidden rounded-full bg-amber-950/75 border border-amber-500/15"
        >
          <div className="arcane-shimmer absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
        </div>

        {children && (
          <div className="relative z-10 mt-3 pt-1 w-full flex flex-col items-center">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
