'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Dices,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  Plus,
  Minus,
  Sparkles,
  Flame,
  ShieldAlert,
  History,
  Zap,
  ChevronRight,
  Copy,
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type StandardDie = 4 | 6 | 8 | 10 | 12 | 20 | 100;
type RollMode = 'normal' | 'advantage' | 'disadvantage';

interface RolledDie {
  id: string;
  sides: number;
  value: number;
  kept: boolean;
  isMax: boolean;
  isMin: boolean;
  termIndex: number;
  label?: string;
}

interface DiceTerm {
  count: number;
  sides: number;
  keep?: 'kh' | 'kl';
  keepCount?: number;
  sign: 1 | -1;
}

interface ParsedFormula {
  terms: DiceTerm[];
  modifier: number;
  normalized: string;
}

interface RollRecord {
  id: string;
  formula: string;
  label?: string;
  mode: RollMode;
  dice: RolledDie[];
  modifier: number;
  total: number;
  timestamp: number;
  critState: 'none' | 'nat20' | 'nat1';
}

interface DieMeta {
  sides: StandardDie;
  label: string;
  accentText: string;
  ringBorder: string;
  gradStart: string;
  gradEnd: string;
  stroke: string;
}

const STANDARD_DICE: DieMeta[] = [
  {
    sides: 4,
    label: 'd4',
    accentText: 'text-emerald-300',
    ringBorder: 'hover:border-emerald-400/60',
    gradStart: '#112a22',
    gradEnd: '#081512',
    stroke: '#34d399',
  },
  {
    sides: 6,
    label: 'd6',
    accentText: 'text-amber-300',
    ringBorder: 'hover:border-amber-400/60',
    gradStart: '#2d2010',
    gradEnd: '#140d07',
    stroke: '#f59e0b',
  },
  {
    sides: 8,
    label: 'd8',
    accentText: 'text-sky-300',
    ringBorder: 'hover:border-sky-400/60',
    gradStart: '#102433',
    gradEnd: '#08111a',
    stroke: '#38bdf8',
  },
  {
    sides: 10,
    label: 'd10',
    accentText: 'text-indigo-300',
    ringBorder: 'hover:border-indigo-400/60',
    gradStart: '#181b36',
    gradEnd: '#0b0c1c',
    stroke: '#818cf8',
  },
  {
    sides: 12,
    label: 'd12',
    accentText: 'text-violet-300',
    ringBorder: 'hover:border-violet-400/60',
    gradStart: '#261736',
    gradEnd: '#120a1b',
    stroke: '#c084fc',
  },
  {
    sides: 20,
    label: 'd20',
    accentText: 'text-primary',
    ringBorder: 'hover:border-primary/80',
    gradStart: '#38240c',
    gradEnd: '#180f05',
    stroke: '#f5b041',
  },
  {
    sides: 100,
    label: 'd100',
    accentText: 'text-rose-300',
    ringBorder: 'hover:border-rose-400/60',
    gradStart: '#33151b',
    gradEnd: '#17080c',
    stroke: '#fb7185',
  },
];

const DIE_META_MAP: Record<number, DieMeta> = Object.fromEntries(
  STANDARD_DICE.map((d) => [d.sides, d])
);

const FALLBACK_META: DieMeta = {
  sides: 20,
  label: 'd?',
  accentText: 'text-primary',
  ringBorder: 'hover:border-primary/60',
  gradStart: '#2c1e12',
  gradEnd: '#140d07',
  stroke: '#f5b041',
};

const QUICK_PRESETS: Array<{ label: string; formula: string; mode?: RollMode }> = [
  { label: 'Attacco d20', formula: '1d20' },
  { label: 'Con Vantaggio', formula: '1d20', mode: 'advantage' },
  { label: 'Iniziativa', formula: '1d20+2' },
  { label: 'Spada Lunga', formula: '1d8+3' },
  { label: 'Danno Furtivo', formula: '3d6' },
  { label: 'Palla di Fuoco', formula: '8d6' },
  { label: 'Cura Ferite', formula: '2d4+2' },
  { label: 'Caratteristica', formula: '4d6kh3' },
  { label: 'Tiro %', formula: '1d100' },
];

const HISTORY_STORAGE_KEY = 'dnd_dice_history_v1';
const SOUND_STORAGE_KEY = 'dnd_dice_sound_v1';
const MAX_HISTORY = 50;
const SPARK_ANGLES = Array.from({ length: 14 }, (_, i) => Math.round((360 / 14) * i));

function cryptoRoll(sides: number): number {
  const safeSides = Math.max(2, Math.floor(sides));
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    const maxRange = 0x100000000;
    const limit = Math.floor(maxRange / safeSides) * safeSides;
    let value = 0;
    do {
      window.crypto.getRandomValues(arr);
      value = arr[0];
    } while (value >= limit);
    return (value % safeSides) + 1;
  }
  return Math.floor(Math.random() * safeSides) + 1;
}

function formatPercentPair(val: number): string {
  if (val === 100) return '00 · 0';
  const tens = Math.floor(val / 10) * 10;
  const units = val % 10;
  return `${tens === 0 ? '00' : String(tens)} · ${units}`;
}

function parseFormula(rawInput: string): { parsed?: ParsedFormula; error?: string } {
  const cleaned = rawInput.replace(/\s+/g, '').toLowerCase();
  if (!cleaned) {
    return { error: 'Inserisci una formula o seleziona un dado.' };
  }

  const tokenRegex = /([+-]?)([^+-]+)/g;
  const terms: DiceTerm[] = [];
  let modifier = 0;
  let totalDice = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    const sign: 1 | -1 = match[1] === '-' ? -1 : 1;
    const body = match[2];
    if (!body) continue;

    if (/^\d+$/.test(body)) {
      const num = parseInt(body, 10);
      if (num > 9999) return { error: 'Modificatore troppo grande (max 9999).' };
      modifier += sign * num;
      continue;
    }

    const diceMatch = body.match(/^(\d*)d(\d+|%)(?:(kh|kl)(\d*))?$/);
    if (!diceMatch) {
      return { error: `Espressione non valida: "${body}". Usa es. 2d6+3 o 4d6kh3.` };
    }

    const count = diceMatch[1] ? parseInt(diceMatch[1], 10) : 1;
    const sides = diceMatch[2] === '%' ? 100 : parseInt(diceMatch[2], 10);
    const keep = diceMatch[3] as 'kh' | 'kl' | undefined;
    const keepCount = keep ? (diceMatch[4] ? parseInt(diceMatch[4], 10) : 1) : undefined;

    if (count < 1 || count > 50) return { error: 'Numero di dadi per gruppo consentito: 1–50.' };
    if (sides < 2 || sides > 1000) return { error: 'Facce consentite per dado: 2–1000.' };
    if (keep && (keepCount === undefined || keepCount < 1 || keepCount > count)) {
      return { error: `Valore "${keep}" fuori intervallo per ${count}d${sides}.` };
    }

    totalDice += count;
    if (totalDice > 100) return { error: 'Massimo 100 dadi per singolo lancio.' };

    terms.push({ count, sides, keep, keepCount, sign });
  }

  if (terms.length === 0) {
    return { error: 'Aggiungi almeno un dado alla formula (es. 1d20+5).' };
  }

  const normalizedParts = terms.map((t, i) => {
    const prefix = i === 0 ? (t.sign === -1 ? '-' : '') : t.sign === -1 ? '-' : '+';
    const keepSuffix = t.keep ? `${t.keep}${t.keepCount}` : '';
    return `${prefix}${t.count}d${t.sides}${keepSuffix}`;
  });
  const modPart = modifier === 0 ? '' : modifier > 0 ? `+${modifier}` : `${modifier}`;
  return {
    parsed: {
      terms,
      modifier,
      normalized: `${normalizedParts.join('')}${modPart}`,
    },
  };
}

function trayToFormula(tray: Record<number, number>, modifier: number): string {
  const parts: string[] = [];
  for (const d of STANDARD_DICE) {
    const c = tray[d.sides] || 0;
    if (c > 0) parts.push(`${c}d${d.sides}`);
  }
  if (parts.length === 0) return '';
  const modStr = modifier === 0 ? '' : modifier > 0 ? `+${modifier}` : `${modifier}`;
  return `${parts.join('+')}${modStr}`;
}

function DieShapeSvg({
  sides,
  value,
  size = 64,
  uid,
  className,
}: {
  sides: number;
  value: number | string;
  size?: number;
  uid: string;
  className?: string;
}) {
  const meta = DIE_META_MAP[sides] || FALLBACK_META;
  const gradId = `die-grad-${uid}`;
  const sheenId = `die-sheen-${uid}`;
  const displayText = String(value);
  const fontSize =
    displayText.length >= 3 ? 21 : displayText.length === 2 ? 27 : sides === 4 ? 26 : 31;
  const textY = sides === 4 ? 66 : sides === 8 ? 55 : sides === 10 ? 53 : 56;

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={cn('select-none shrink-0', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="15%" y1="10%" x2="85%" y2="95%">
          <stop offset="0%" stopColor={meta.gradStart} />
          <stop offset="100%" stopColor={meta.gradEnd} />
        </linearGradient>
        <linearGradient id={sheenId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {sides === 4 && (
        <g>
          <polygon
            points="50,9 93,86 7,86"
            fill={`url(#${gradId})`}
            stroke={meta.stroke}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <polygon points="50,9 93,86 50,62" fill="#000" fillOpacity="0.18" />
          <line x1="50" y1="9" x2="50" y2="62" stroke={meta.stroke} strokeOpacity="0.35" strokeWidth="1.5" />
          <line x1="7" y1="86" x2="50" y2="62" stroke={meta.stroke} strokeOpacity="0.35" strokeWidth="1.5" />
          <line x1="93" y1="86" x2="50" y2="62" stroke={meta.stroke} strokeOpacity="0.35" strokeWidth="1.5" />
          <polygon points="50,9 93,86 7,86" fill={`url(#${sheenId})`} />
        </g>
      )}

      {sides === 6 && (
        <g>
          <rect
            x="13"
            y="13"
            width="74"
            height="74"
            rx="15"
            fill={`url(#${gradId})`}
            stroke={meta.stroke}
            strokeWidth="3.2"
          />
          <rect
            x="21"
            y="21"
            width="58"
            height="58"
            rx="10"
            fill="none"
            stroke={meta.stroke}
            strokeOpacity="0.24"
            strokeWidth="1.5"
          />
          <rect x="13" y="13" width="74" height="74" rx="15" fill={`url(#${sheenId})`} />
        </g>
      )}

      {sides === 8 && (
        <g>
          <polygon
            points="50,6 92,50 50,94 8,50"
            fill={`url(#${gradId})`}
            stroke={meta.stroke}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <polygon points="50,6 92,50 50,64" fill="#000" fillOpacity="0.16" />
          <polygon points="50,24 72,50 50,76 28,50" fill="none" stroke={meta.stroke} strokeOpacity="0.3" strokeWidth="1.4" />
          <line x1="8" y1="50" x2="92" y2="50" stroke={meta.stroke} strokeOpacity="0.25" strokeWidth="1.3" />
          <polygon points="50,6 92,50 50,94 8,50" fill={`url(#${sheenId})`} />
        </g>
      )}

      {sides === 10 && (
        <g>
          <polygon
            points="50,6 91,42 74,77 50,94 26,77 9,42"
            fill={`url(#${gradId})`}
            stroke={meta.stroke}
            strokeWidth="3.1"
            strokeLinejoin="round"
          />
          <polyline
            points="9,42 50,58 91,42"
            fill="none"
            stroke={meta.stroke}
            strokeOpacity="0.35"
            strokeWidth="1.4"
          />
          <line x1="50" y1="6" x2="50" y2="58" stroke={meta.stroke} strokeOpacity="0.28" strokeWidth="1.4" />
          <line x1="50" y1="58" x2="50" y2="94" stroke={meta.stroke} strokeOpacity="0.32" strokeWidth="1.4" />
          <polygon points="50,6 91,42 74,77 50,94 26,77 9,42" fill={`url(#${sheenId})`} />
        </g>
      )}

      {sides === 12 && (
        <g>
          <polygon
            points="50,6 85,20 94,57 72,89 28,89 6,57 15,20"
            fill={`url(#${gradId})`}
            stroke={meta.stroke}
            strokeWidth="3.1"
            strokeLinejoin="round"
          />
          <polygon
            points="50,23 73,38 66,68 34,68 27,38"
            fill="none"
            stroke={meta.stroke}
            strokeOpacity="0.36"
            strokeWidth="1.5"
          />
          <line x1="50" y1="6" x2="50" y2="23" stroke={meta.stroke} strokeOpacity="0.3" strokeWidth="1.3" />
          <line x1="85" y1="20" x2="73" y2="38" stroke={meta.stroke} strokeOpacity="0.3" strokeWidth="1.3" />
          <line x1="94" y1="57" x2="66" y2="68" stroke={meta.stroke} strokeOpacity="0.3" strokeWidth="1.3" />
          <line x1="72" y1="89" x2="66" y2="68" stroke={meta.stroke} strokeOpacity="0.3" strokeWidth="1.3" />
          <line x1="28" y1="89" x2="34" y2="68" stroke={meta.stroke} strokeOpacity="0.3" strokeWidth="1.3" />
          <line x1="6" y1="57" x2="34" y2="68" stroke={meta.stroke} strokeOpacity="0.3" strokeWidth="1.3" />
          <line x1="15" y1="20" x2="27" y2="38" stroke={meta.stroke} strokeOpacity="0.3" strokeWidth="1.3" />
          <polygon points="50,6 85,20 94,57 72,89 28,89 6,57 15,20" fill={`url(#${sheenId})`} />
        </g>
      )}

      {sides === 20 && (
        <g>
          <polygon
            points="50,5 89,27 89,73 50,95 11,73 11,27"
            fill={`url(#${gradId})`}
            stroke={meta.stroke}
            strokeWidth="3.3"
            strokeLinejoin="round"
          />
          <polygon
            points="50,19 77,67 23,67"
            fill="none"
            stroke={meta.stroke}
            strokeOpacity="0.45"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <line x1="50" y1="5" x2="50" y2="19" stroke={meta.stroke} strokeOpacity="0.4" strokeWidth="1.3" />
          <line x1="89" y1="27" x2="50" y2="19" stroke={meta.stroke} strokeOpacity="0.32" strokeWidth="1.3" />
          <line x1="11" y1="27" x2="50" y2="19" stroke={meta.stroke} strokeOpacity="0.32" strokeWidth="1.3" />
          <line x1="89" y1="27" x2="77" y2="67" stroke={meta.stroke} strokeOpacity="0.32" strokeWidth="1.3" />
          <line x1="11" y1="27" x2="23" y2="67" stroke={meta.stroke} strokeOpacity="0.32" strokeWidth="1.3" />
          <line x1="89" y1="73" x2="77" y2="67" stroke={meta.stroke} strokeOpacity="0.35" strokeWidth="1.3" />
          <line x1="11" y1="73" x2="23" y2="67" stroke={meta.stroke} strokeOpacity="0.35" strokeWidth="1.3" />
          <line x1="50" y1="95" x2="77" y2="67" stroke={meta.stroke} strokeOpacity="0.38" strokeWidth="1.3" />
          <line x1="50" y1="95" x2="23" y2="67" stroke={meta.stroke} strokeOpacity="0.38" strokeWidth="1.3" />
          <polygon points="50,5 89,27 89,73 50,95 11,73 11,27" fill={`url(#${sheenId})`} />
        </g>
      )}

      {sides === 100 && (
        <g>
          <polygon
            points="50,5 82,18 95,50 82,82 50,95 18,82 5,50 18,18"
            fill={`url(#${gradId})`}
            stroke={meta.stroke}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <circle
            cx="50"
            cy="50"
            r="32"
            fill="none"
            stroke={meta.stroke}
            strokeOpacity="0.3"
            strokeWidth="1.4"
            strokeDasharray="6 4"
          />
          <polygon points="50,5 82,18 95,50 82,82 50,95 18,82 5,50 18,18" fill={`url(#${sheenId})`} />
        </g>
      )}

      {![4, 6, 8, 10, 12, 20, 100].includes(sides) && (
        <g>
          <polygon
            points="50,7 88,29 88,71 50,93 12,71 12,29"
            fill={`url(#${gradId})`}
            stroke={meta.stroke}
            strokeWidth="3.1"
            strokeLinejoin="round"
          />
          <polygon points="50,7 88,29 88,71 50,93 12,71 12,29" fill={`url(#${sheenId})`} />
        </g>
      )}

      <text
        x="50"
        y={textY}
        textAnchor="middle"
        dominantBaseline="middle"
        fill="#fef3dc"
        fontSize={fontSize}
        fontWeight="800"
        style={{
          fontVariantNumeric: 'tabular-nums',
          filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.9))',
        }}
      >
        {displayText}
      </text>
    </svg>
  );
}

/**
 * Procedural acoustic Web Audio foley engine (100% offline, zero external files):
 * - Wooden dice rolling across an oak table (dual-layer filtered noise clack + hollow wood knock + room IR)
 * - Natural 20 Critical Success: magical D&D harp/celesta spell chime + warm arcane swell + sparkling shimmer
 * - Natural 1 Critical Failure: clash of two steel blades (scraping draw + inharmonic beating sword partials + deflect clang)
 */
function useDiceAudio(enabled: boolean) {
  const engineRef = useRef<{
    ctx: AudioContext;
    master: DynamicsCompressorNode;
    noiseBuffer: AudioBuffer;
    woodReverb: ConvolverNode;
    hallReverb: ConvolverNode;
  } | null>(null);

  const ensureEngine = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!engineRef.current) {
      const ctx = new AudioCtx();

      const master = ctx.createDynamicsCompressor();
      master.threshold.setValueAtTime(-14, ctx.currentTime);
      master.knee.setValueAtTime(18, ctx.currentTime);
      master.ratio.setValueAtTime(5, ctx.currentTime);
      master.attack.setValueAtTime(0.004, ctx.currentTime);
      master.release.setValueAtTime(0.18, ctx.currentTime);
      master.connect(ctx.destination);

      // Cached white noise buffer (1.5s)
      const noiseLen = Math.floor(ctx.sampleRate * 1.5);
      const noiseBuffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const nData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        nData[i] = Math.random() * 2 - 1;
      }

      // Helper to synthesize stereo impulse responses
      const makeImpulse = (duration: number, decay: number, lowpassHz: number) => {
        const len = Math.floor(ctx.sampleRate * duration);
        const ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const data = ir.getChannelData(ch);
          let last = 0;
          const alpha = Math.min(1, (2 * Math.PI * lowpassHz) / ctx.sampleRate);
          for (let i = 0; i < len; i++) {
            const env = Math.pow(1 - i / len, decay);
            const raw = (Math.random() * 2 - 1) * env;
            last += alpha * (raw - last);
            data[i] = last;
          }
        }
        const conv = ctx.createConvolver();
        conv.buffer = ir;
        return conv;
      };

      const woodReverb = makeImpulse(0.48, 3.8, 1900);
      const woodWet = ctx.createGain();
      woodWet.gain.setValueAtTime(0.28, ctx.currentTime);
      woodReverb.connect(woodWet);
      woodWet.connect(master);

      const hallReverb = makeImpulse(2.1, 2.5, 4200);
      const hallWet = ctx.createGain();
      hallWet.gain.setValueAtTime(0.42, ctx.currentTime);
      hallReverb.connect(hallWet);
      hallWet.connect(master);

      engineRef.current = { ctx, master, noiseBuffer, woodReverb, hallReverb };
    }

    const eng = engineRef.current;
    if (eng.ctx.state === 'suspended') {
      eng.ctx.resume().catch(() => {});
    }
    return eng;
  }, []);

  /** Single realistic wooden-table die knock (sharp resin clack + hollow oak thump). */
  const triggerWoodTap = useCallback(
    (
      eng: NonNullable<ReturnType<typeof ensureEngine>>,
      when: number,
      intensity: number,
      brightnessOffset = 0
    ) => {
      const { ctx, master, noiseBuffer, woodReverb } = eng;
      const offset = Math.random() * 0.9;

      // 1) Sharp resin-edge clack on hardwood
      const clickSrc = ctx.createBufferSource();
      clickSrc.buffer = noiseBuffer;
      const clickBp = ctx.createBiquadFilter();
      clickBp.type = 'bandpass';
      clickBp.frequency.setValueAtTime(1250 + Math.random() * 950 + brightnessOffset, when);
      clickBp.Q.setValueAtTime(3.2 + Math.random() * 2.5, when);

      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.0001, when);
      clickGain.gain.linearRampToValueAtTime(0.32 * intensity, when + 0.0018);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.015 + Math.random() * 0.008);

      clickSrc.connect(clickBp);
      clickBp.connect(clickGain);
      clickGain.connect(master);
      clickGain.connect(woodReverb);
      clickSrc.start(when, offset, 0.045);

      // 2) Hollow oak table body resonance (bandpass noise burst)
      const bodySrc = ctx.createBufferSource();
      bodySrc.buffer = noiseBuffer;
      const bodyBp = ctx.createBiquadFilter();
      bodyBp.type = 'bandpass';
      const woodFreq = 210 + Math.random() * 140;
      bodyBp.frequency.setValueAtTime(woodFreq, when);
      bodyBp.Q.setValueAtTime(6.5 + Math.random() * 3.5, when);

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.0001, when);
      bodyGain.gain.linearRampToValueAtTime(0.55 * intensity, when + 0.0025);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.032 + Math.random() * 0.016);

      bodySrc.connect(bodyBp);
      bodyBp.connect(bodyGain);
      bodyGain.connect(master);
      bodyGain.connect(woodReverb);
      bodySrc.start(when, Math.min(1.2, offset + 0.15), 0.065);

      // 3) Subtle wooden cavity knock (heavily damped sine)
      const knockOsc = ctx.createOscillator();
      knockOsc.type = 'sine';
      const f0 = 185 + Math.random() * 115;
      knockOsc.frequency.setValueAtTime(f0, when);
      knockOsc.frequency.exponentialRampToValueAtTime(f0 * 0.58, when + 0.026);

      const knockGain = ctx.createGain();
      knockGain.gain.setValueAtTime(0.0001, when);
      knockGain.gain.linearRampToValueAtTime(0.24 * intensity, when + 0.0015);
      knockGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.032);

      knockOsc.connect(knockGain);
      knockGain.connect(master);
      knockOsc.start(when);
      knockOsc.stop(when + 0.038);
    },
    []
  );

  /** Rolling wooden dice cascade scaled to the number of dice being thrown. */
  const playClatter = useCallback(
    (diceCount = 1) => {
      if (!enabled) return;
      const eng = ensureEngine();
      if (!eng) return;

      const now = eng.ctx.currentTime + 0.005;
      const clampedDice = Math.max(1, Math.min(8, diceCount));

      // Natural accelerating-to-decelerating wooden table tumble schedule
      const basePattern = [0, 0.038, 0.088, 0.142, 0.205, 0.278, 0.362, 0.448, 0.525];
      basePattern.forEach((t, idx) => {
        const progress = idx / (basePattern.length - 1);
        const energy = 0.85 * (1 - progress * 0.58);
        const jitter = (Math.random() - 0.5) * 0.014;
        const when = Math.max(now, now + t + jitter);
        triggerWoodTap(eng, when, energy, (1 - progress) * 280);

        // Extra secondary taps when rolling multiple dice (clattering together on oak)
        const extraHits = clampedDice >= 5 && idx < 6 ? 2 : clampedDice >= 2 && idx < 5 ? 1 : 0;
        for (let e = 0; e < extraHits; e++) {
          const eWhen = when + 0.016 + Math.random() * 0.032;
          triggerWoodTap(eng, eWhen, energy * (0.55 + Math.random() * 0.25), 350);
        }
      });

      // Tiny rapid settling chatter right before landing
      triggerWoodTap(eng, now + 0.562, 0.32, 180);
    },
    [enabled, ensureEngine, triggerWoodTap]
  );

  const playLand = useCallback(
    (crit: 'none' | 'nat20' | 'nat1') => {
      if (!enabled) return;
      const eng = ensureEngine();
      if (!eng) return;
      const { ctx, master, noiseBuffer, hallReverb } = eng;
      const now = ctx.currentTime + 0.005;

      // Always conclude with a soft final wood settle tap
      triggerWoodTap(eng, now, crit === 'none' ? 0.92 : 0.45, -180);
      if (crit === 'none') {
        triggerWoodTap(eng, now + 0.042, 0.42, 120);
        return;
      }

      if (crit === 'nat20') {
        // === MAGICAL D&D SPELL / CRITICAL SUCCESS ===
        // A) Warm arcane pad swell (D major 9 heroic fantasy chord)
        const padFreqs = [146.83, 220.0, 293.66, 369.99];
        padFreqs.forEach((freq) => {
          [-5, 5].forEach((detune) => {
            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            osc.detune.setValueAtTime(detune, now);

            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(420, now);
            lp.frequency.exponentialRampToValueAtTime(1450, now + 0.35);
            lp.frequency.exponentialRampToValueAtTime(520, now + 2.0);

            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(0.036, now + 0.22);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 2.15);

            osc.connect(lp);
            lp.connect(g);
            g.connect(master);
            g.connect(hallReverb);
            osc.start(now);
            osc.stop(now + 2.25);
          });
        });

        // B) Ascending enchanted celesta / harp arpeggio (D Lydian shimmer)
        const arpNotes = [
          293.66, // D4
          369.99, // F#4
          440.0,  // A4
          554.37, // C#5
          659.25, // E5
          739.99, // F#5
          880.0,  // A5
          1174.66, // D6
        ];
        arpNotes.forEach((freq, i) => {
          const t = now + 0.03 + i * 0.058;
          const dur = 1.25 + i * 0.09;

          // Pure crystalline fundamental
          const f1 = ctx.createOscillator();
          f1.type = 'sine';
          f1.frequency.setValueAtTime(freq, t);
          const g1 = ctx.createGain();
          g1.gain.setValueAtTime(0.0001, t);
          g1.gain.linearRampToValueAtTime(0.115 - i * 0.005, t + 0.01);
          g1.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          f1.connect(g1);
          g1.connect(master);
          g1.connect(hallReverb);
          f1.start(t);
          f1.stop(t + dur + 0.05);

          // Bell/harp 2nd harmonic
          const f2 = ctx.createOscillator();
          f2.type = 'sine';
          f2.frequency.setValueAtTime(freq * 2, t);
          const g2 = ctx.createGain();
          g2.gain.setValueAtTime(0.0001, t);
          g2.gain.linearRampToValueAtTime(0.042, t + 0.008);
          g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.55);
          f2.connect(g2);
          g2.connect(hallReverb);
          f2.start(t);
          f2.stop(t + dur * 0.6);

          // Delicate magical 3rd harmonic sparkle
          const f3 = ctx.createOscillator();
          f3.type = 'sine';
          f3.frequency.setValueAtTime(freq * 3.004, t);
          const g3 = ctx.createGain();
          g3.gain.setValueAtTime(0.0001, t);
          g3.gain.linearRampToValueAtTime(0.02, t + 0.006);
          g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
          f3.connect(g3);
          g3.connect(hallReverb);
          f3.start(t);
          f3.stop(t + 0.38);
        });

        // C) Arcane stardust shimmer sweep
        const shimmerSrc = ctx.createBufferSource();
        shimmerSrc.buffer = noiseBuffer;
        const shimmerBp = ctx.createBiquadFilter();
        shimmerBp.type = 'bandpass';
        shimmerBp.Q.setValueAtTime(2.6, now + 0.14);
        shimmerBp.frequency.setValueAtTime(3200, now + 0.14);
        shimmerBp.frequency.exponentialRampToValueAtTime(7600, now + 0.88);
        const shimmerGain = ctx.createGain();
        shimmerGain.gain.setValueAtTime(0.0001, now + 0.14);
        shimmerGain.gain.linearRampToValueAtTime(0.048, now + 0.36);
        shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
        shimmerSrc.connect(shimmerBp);
        shimmerBp.connect(shimmerGain);
        shimmerGain.connect(hallReverb);
        shimmerSrc.start(now + 0.14, 0, 1.0);
        return;
      }

      // === CRITICAL FAILURE (1): CLASH OF TWO STEEL BLADES ===
      const playSteelBladeImpact = (startAt: number, pitchScale: number, volume: number) => {
        // 1) Sharp metallic transient crack (highpass noise burst)
        const crackSrc = ctx.createBufferSource();
        crackSrc.buffer = noiseBuffer;
        const crackHp = ctx.createBiquadFilter();
        crackHp.type = 'highpass';
        crackHp.frequency.setValueAtTime(2100 * pitchScale, startAt);
        const crackGain = ctx.createGain();
        crackGain.gain.setValueAtTime(0.0001, startAt);
        crackGain.gain.linearRampToValueAtTime(0.42 * volume, startAt + 0.0018);
        crackGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.045);
        crackSrc.connect(crackHp);
        crackHp.connect(crackGain);
        crackGain.connect(master);
        crackGain.connect(hallReverb);
        crackSrc.start(startAt, Math.random() * 0.4, 0.07);

        // 2) Beating inharmonic forged-steel partials (two swords colliding)
        const partials: Array<[number, number, number]> = [
          [645, 0.10, 0.95],
          [661, 0.07, 0.88],   // slight detune creates authentic two-blade shimmer beat
          [1128, 0.095, 0.82],
          [1152, 0.06, 0.72],
          [1670, 0.09, 0.65],
          [2240, 0.08, 0.56],
          [2890, 0.068, 0.44],
          [3690, 0.055, 0.34],
          [4620, 0.04, 0.25],
        ];
        partials.forEach(([baseHz, amp, dur], idx) => {
          const osc = ctx.createOscillator();
          osc.type = idx % 3 === 0 ? 'triangle' : 'sine';
          const freq = baseHz * pitchScale;
          osc.frequency.setValueAtTime(freq, startAt);
          // Tiny downward bend on impact
          osc.frequency.exponentialRampToValueAtTime(freq * 0.988, startAt + dur);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, startAt);
          g.gain.linearRampToValueAtTime(amp * volume, startAt + 0.0022);
          g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

          osc.connect(g);
          g.connect(master);
          g.connect(hallReverb);
          osc.start(startAt);
          osc.stop(startAt + dur + 0.04);
        });

        // 3) Brief low impact punch (hilt / kinetic stop)
        const thud = ctx.createOscillator();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(140 * pitchScale, startAt);
        thud.frequency.exponentialRampToValueAtTime(58, startAt + 0.09);
        const thudGain = ctx.createGain();
        thudGain.gain.setValueAtTime(0.0001, startAt);
        thudGain.gain.linearRampToValueAtTime(0.18 * volume, startAt + 0.003);
        thudGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.11);
        thud.connect(thudGain);
        thudGain.connect(master);
        thud.start(startAt);
        thud.stop(startAt + 0.12);
      };

      // A) Quick steel-on-steel draw scrape ("shing!") leading into the clash
      const scrapeSrc = ctx.createBufferSource();
      scrapeSrc.buffer = noiseBuffer;
      const scrapeBp = ctx.createBiquadFilter();
      scrapeBp.type = 'bandpass';
      scrapeBp.Q.setValueAtTime(9.5, now);
      scrapeBp.frequency.setValueAtTime(2200, now);
      scrapeBp.frequency.exponentialRampToValueAtTime(6400, now + 0.068);
      const scrapeGain = ctx.createGain();
      scrapeGain.gain.setValueAtTime(0.0001, now);
      scrapeGain.gain.linearRampToValueAtTime(0.16, now + 0.02);
      scrapeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      scrapeSrc.connect(scrapeBp);
      scrapeBp.connect(scrapeGain);
      scrapeGain.connect(master);
      scrapeGain.connect(hallReverb);
      scrapeSrc.start(now, 0.12, 0.09);

      // B) First heavy sword clash
      playSteelBladeImpact(now + 0.052, 1.0, 1.0);

      // C) Second sharp crossed-blade deflection clang ("ting-scrape!")
      playSteelBladeImpact(now + 0.175, 1.19, 0.62);

      const slideSrc = ctx.createBufferSource();
      slideSrc.buffer = noiseBuffer;
      const slideBp = ctx.createBiquadFilter();
      slideBp.type = 'bandpass';
      slideBp.Q.setValueAtTime(11, now + 0.18);
      slideBp.frequency.setValueAtTime(5200, now + 0.18);
      slideBp.frequency.exponentialRampToValueAtTime(2100, now + 0.34);
      const slideGain = ctx.createGain();
      slideGain.gain.setValueAtTime(0.0001, now + 0.18);
      slideGain.gain.linearRampToValueAtTime(0.09, now + 0.21);
      slideGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      slideSrc.connect(slideBp);
      slideBp.connect(slideGain);
      slideGain.connect(master);
      slideGain.connect(hallReverb);
      slideSrc.start(now + 0.18, 0.45, 0.2);
    },
    [enabled, ensureEngine, triggerWoodTap]
  );

  return { playClatter, playLand };
}

export function DiceRoller() {
  const [tray, setTray] = useState<Record<number, number>>({ 20: 1 });
  const [modifier, setModifier] = useState(0);
  const [formulaInput, setFormulaInput] = useState('1d20');
  const [formulaError, setFormulaError] = useState<string | null>(null);
  const [rollMode, setRollMode] = useState<RollMode>('normal');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isRolling, setIsRolling] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [displayDice, setDisplayDice] = useState<RolledDie[]>([]);
  const [displayTotal, setDisplayTotal] = useState<number | null>(null);
  const [activeRoll, setActiveRoll] = useState<RollRecord | null>(null);
  const [history, setHistory] = useState<RollRecord[]>([]);

  const timersRef = useRef<number[]>([]);
  const { playClatter, playLand } = useDiceAudio(soundEnabled);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedHist = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (savedHist) {
        const parsed = JSON.parse(savedHist);
        if (Array.isArray(parsed)) {
          setHistory(parsed.slice(0, MAX_HISTORY));
          if (parsed[0]) setActiveRoll(parsed[0]);
        }
      }
      const savedSound = localStorage.getItem(SOUND_STORAGE_KEY);
      if (savedSound !== null) {
        setSoundEnabled(savedSound === 'true');
      }
    } catch {}
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, String(next));
      } catch {}
      return next;
    });
  };

  const persistHistory = useCallback((nextHistory: RollRecord[]) => {
    setHistory(nextHistory);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(nextHistory));
    } catch {}
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const executeRoll = useCallback(
    (rawFormula: string, overrideMode?: RollMode, label?: string) => {
      const { parsed, error } = parseFormula(rawFormula);
      if (!parsed || error) {
        setFormulaError(error || 'Formula non valida.');
        return;
      }

      setFormulaError(null);
      setFormulaInput(parsed.normalized);
      clearTimers();

      const effectiveMode: RollMode = overrideMode ?? rollMode;
      const isSingleD20 =
        parsed.terms.length === 1 &&
        parsed.terms[0].count === 1 &&
        parsed.terms[0].sides === 20 &&
        !parsed.terms[0].keep &&
        parsed.terms[0].sign === 1;

      const diceResults: RolledDie[] = [];
      let sum = 0;

      if (isSingleD20 && effectiveMode !== 'normal') {
        const a = cryptoRoll(20);
        const b = cryptoRoll(20);
        const keepFirst = effectiveMode === 'advantage' ? a >= b : a <= b;
        const keptVal = keepFirst ? a : b;
        sum = keptVal;
        diceResults.push(
          {
            id: `r-0-${Date.now()}`,
            sides: 20,
            value: a,
            kept: keepFirst,
            isMax: a === 20,
            isMin: a === 1,
            termIndex: 0,
            label: effectiveMode === 'advantage' ? 'Vant.' : 'Svant.',
          },
          {
            id: `r-1-${Date.now()}`,
            sides: 20,
            value: b,
            kept: !keepFirst,
            isMax: b === 20,
            isMin: b === 1,
            termIndex: 0,
            label: effectiveMode === 'advantage' ? 'Vant.' : 'Svant.',
          }
        );
      } else {
        parsed.terms.forEach((term, tIdx) => {
          const rawVals: { value: number; idx: number }[] = [];
          for (let i = 0; i < term.count; i++) {
            rawVals.push({ value: cryptoRoll(term.sides), idx: i });
          }

          const keptIndices = new Set<number>(rawVals.map((v) => v.idx));
          if (term.keep && term.keepCount !== undefined) {
            const sorted = [...rawVals].sort((x, y) =>
              term.keep === 'kh' ? y.value - x.value : x.value - y.value
            );
            keptIndices.clear();
            for (let i = 0; i < term.keepCount; i++) {
              keptIndices.add(sorted[i].idx);
            }
          }

          rawVals.forEach((entry) => {
            const kept = keptIndices.has(entry.idx);
            if (kept) sum += term.sign * entry.value;
            diceResults.push({
              id: `r-${tIdx}-${entry.idx}-${Date.now()}`,
              sides: term.sides,
              value: entry.value,
              kept,
              isMax: entry.value === term.sides,
              isMin: entry.value === 1,
              termIndex: tIdx,
              label: term.sides === 100 ? formatPercentPair(entry.value) : undefined,
            });
          });
        });
      }

      const finalTotal = sum + parsed.modifier;
      const keptD20s = diceResults.filter((d) => d.sides === 20 && d.kept);
      let critState: 'none' | 'nat20' | 'nat1' = 'none';
      if (isSingleD20 && keptD20s.length > 0) {
        if (keptD20s[0].value === 20) critState = 'nat20';
        else if (keptD20s[0].value === 1) critState = 'nat1';
      } else if (keptD20s.some((d) => d.value === 20)) {
        critState = 'nat20';
      } else if (keptD20s.length > 0 && keptD20s.every((d) => d.value === 1)) {
        critState = 'nat1';
      }

      const record: RollRecord = {
        id: `roll-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        formula: parsed.normalized,
        label,
        mode: isSingleD20 ? effectiveMode : 'normal',
        dice: diceResults,
        modifier: parsed.modifier,
        total: finalTotal,
        timestamp: Date.now(),
        critState,
      };

      const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (reduceMotion) {
        setIsRolling(false);
        setDisplayDice(diceResults);
        setDisplayTotal(finalTotal);
        setActiveRoll(record);
        setBurstKey((k) => k + 1);
        setHistory((prev) => {
          const next = [record, ...prev].slice(0, MAX_HISTORY);
          try {
            localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });
        playLand(critState);
        return;
      }

      setIsRolling(true);
      setActiveRoll(null);
      playClatter(diceResults.length);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([16, 22, 10]);
      }

      const delays = [0, 55, 115, 185, 270, 365, 475, 595];
      delays.forEach((delay, stepIdx) => {
        const isLast = stepIdx === delays.length - 1;
        const tid = window.setTimeout(() => {
          if (isLast) {
            setIsRolling(false);
            setDisplayDice(diceResults);
            setDisplayTotal(finalTotal);
            setActiveRoll(record);
            setBurstKey((k) => k + 1);
            setHistory((prev) => {
              const next = [record, ...prev].slice(0, MAX_HISTORY);
              try {
                localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
              } catch {}
              return next;
            });
            playLand(critState);
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              if (critState === 'nat20') navigator.vibrate([30, 20, 55]);
              else if (critState === 'nat1') navigator.vibrate([70]);
            }
          } else {
            const fakeDice = diceResults.map((d) => ({
              ...d,
              value: cryptoRoll(d.sides),
            }));
            const fakeSum =
              fakeDice.reduce((acc, d) => acc + (d.kept ? d.value : 0), 0) + parsed.modifier;
            setDisplayDice(fakeDice);
            setDisplayTotal(fakeSum);
          }
        }, delay);
        timersRef.current.push(tid);
      });
    },
    [rollMode, playClatter, playLand]
  );

  const adjustTray = (sides: StandardDie, delta: number) => {
    setTray((prev) => {
      const nextCount = Math.max(0, Math.min(20, (prev[sides] || 0) + delta));
      const next = { ...prev, [sides]: nextCount };
      const formula = trayToFormula(next, modifier);
      if (formula) {
        setFormulaInput(formula);
        setFormulaError(null);
      } else {
        setFormulaInput('');
      }
      return next;
    });
  };

  const adjustModifier = (delta: number) => {
    setModifier((prev) => {
      const nextMod = Math.max(-99, Math.min(99, prev + delta));
      const formula = trayToFormula(tray, nextMod);
      if (formula) {
        setFormulaInput(formula);
      }
      return nextMod;
    });
  };

  const clearTray = () => {
    setTray({});
    setModifier(0);
    setFormulaInput('');
    setFormulaError(null);
  };

  const handleQuickDieRoll = (sides: StandardDie) => {
    const modStr = modifier === 0 ? '' : modifier > 0 ? `+${modifier}` : `${modifier}`;
    const formula = `1d${sides}${modStr}`;
    setTray({ [sides]: 1 });
    executeRoll(formula, sides === 20 ? rollMode : 'normal', `Lancio ${sides === 100 ? 'd%' : `d${sides}`}`);
  };

  const stats = useMemo(() => {
    if (history.length === 0) return null;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    let crits = 0;
    let fumbles = 0;
    for (const r of history) {
      sum += r.total;
      if (r.total < min) min = r.total;
      if (r.total > max) max = r.total;
      if (r.critState === 'nat20') crits++;
      if (r.critState === 'nat1') fumbles++;
    }
    return {
      count: history.length,
      avg: (sum / history.length).toFixed(1),
      min,
      max,
      crits,
      fumbles,
    };
  }, [history]);

  const handleCopyRoll = (r: RollRecord) => {
    const breakdown = r.dice.map((d) => (d.kept ? d.value : `~${d.value}~`)).join(' + ');
    const modText = r.modifier === 0 ? '' : r.modifier > 0 ? ` + ${r.modifier}` : ` - ${Math.abs(r.modifier)}`;
    const text = `[${r.formula}] ${breakdown}${modText} = ${r.total}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          setCopiedId(r.id);
          window.setTimeout(() => setCopiedId(null), 1500);
        })
        .catch(() => {});
    }
  };

  const shownDice = isRolling ? displayDice : activeRoll?.dice || displayDice;
  const shownTotal = isRolling ? displayTotal : activeRoll?.total ?? displayTotal;
  const critState = !isRolling && activeRoll ? activeRoll.critState : 'none';
  const totalInTray = Object.values(tray).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4 sm:space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/50 pb-3">
        <div className="space-y-0.5">
          <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary tracking-tight">
            Altare dei Dadi
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Tocca un dado per lanciarlo subito, oppure usa <span className="text-foreground font-medium">+</span> e la formula per combo personalizzate.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className="inline-flex rounded-lg border border-border/70 bg-background/60 p-0.5 text-xs"
            role="group"
            aria-label="Modalità tiro d20"
          >
            {(
              [
                { id: 'normal', label: 'Normale' },
                { id: 'advantage', label: 'Vantaggio' },
                { id: 'disadvantage', label: 'Svantaggio' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRollMode(opt.id)}
                className={cn(
                  'px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap touch-manipulation',
                  rollMode === opt.id
                    ? opt.id === 'advantage'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : opt.id === 'disadvantage'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleSound}
            className="h-9 w-9 border-border/70 bg-background/60 shrink-0"
            title={soundEnabled ? 'Disattiva audio (legno, magia 20, lame 1)' : 'Attiva audio (legno, magia 20, lame 1)'}
            aria-label={soundEnabled ? 'Disattiva audio dadi' : 'Attiva audio dadi'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          <div
            className={cn(
              'relative overflow-hidden rounded-2xl border bg-gradient-to-b from-[#1e150e]/95 via-[#140e0a]/95 to-[#0e0906]/95 p-5 sm:p-7 min-h-[250px] sm:min-h-[290px] flex flex-col justify-between transition-colors duration-300',
              critState === 'nat20'
                ? 'border-amber-400/70 shadow-[0_0_45px_rgba(245,176,65,0.28)]'
                : critState === 'nat1'
                  ? 'border-rose-500/70 shadow-[0_0_45px_rgba(244,63,94,0.26)]'
                  : 'border-primary/25 shadow-2xl'
            )}
          >
            <div
              className="pointer-events-none absolute inset-0 transition-opacity duration-500"
              style={{
                background:
                  critState === 'nat20'
                    ? 'radial-gradient(circle at 50% 42%, rgba(245, 176, 65, 0.24) 0%, rgba(245, 176, 65, 0.04) 42%, transparent 72%)'
                    : critState === 'nat1'
                      ? 'radial-gradient(circle at 50% 42%, rgba(244, 63, 94, 0.24) 0%, rgba(244, 63, 94, 0.04) 42%, transparent 72%)'
                      : 'radial-gradient(circle at 50% 40%, rgba(217, 155, 56, 0.13) 0%, transparent 65%)',
              }}
            />

            {burstKey > 0 && !isRolling && (
              <div
                key={`fx-${burstKey}`}
                className="pointer-events-none absolute inset-0 overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className={cn(
                    'animate-dice-ring absolute left-1/2 top-[44%] h-28 w-28 rounded-full border-2',
                    critState === 'nat20'
                      ? 'border-amber-300'
                      : critState === 'nat1'
                        ? 'border-rose-400'
                        : 'border-primary/70'
                  )}
                />
                {critState === 'nat20' &&
                  SPARK_ANGLES.map((angle, idx) => (
                    <span
                      key={idx}
                      className="animate-dice-spark absolute left-1/2 top-[44%] h-2.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_#fcd34d]"
                      style={{ '--spark-angle': `${angle}deg` } as React.CSSProperties}
                    />
                  ))}
              </div>
            )}

            <div className="relative z-10 flex items-center justify-between gap-2 text-xs text-muted-foreground min-h-[24px]">
              <div className="flex items-center gap-2 min-w-0">
                {activeRoll ? (
                  <span className="truncate font-mono text-foreground/85">
                    {activeRoll.formula}
                    {activeRoll.mode === 'advantage' ? ' · Vantaggio' : activeRoll.mode === 'disadvantage' ? ' · Svantaggio' : ''}
                    {activeRoll.label ? ` · ${activeRoll.label}` : ''}
                  </span>
                ) : isRolling ? (
                  <span className="font-medium text-primary animate-pulse">Lancio in corso...</span>
                ) : (
                  <span>Pronto al tavolo</span>
                )}
              </div>

              {activeRoll && !isRolling && (
                <button
                  type="button"
                  onClick={() => handleCopyRoll(activeRoll)}
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors shrink-0"
                  title="Copia risultato"
                >
                  {copiedId === activeRoll.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copiato</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copia</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="relative z-10 flex-1 flex flex-col items-center justify-center py-4 text-center">
              {shownTotal === null ? (
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => handleQuickDieRoll(20)}
                    className="group transition-transform duration-200 hover:scale-105 active:scale-95 focus:outline-none"
                    aria-label="Lancia 1d20"
                  >
                    <DieShapeSvg
                      sides={20}
                      value="20"
                      size={112}
                      uid="arena-idle"
                      className="drop-shadow-[0_12px_24px_rgba(245,176,65,0.28)] group-hover:drop-shadow-[0_16px_30px_rgba(245,176,65,0.45)]"
                    />
                  </button>
                  <p className="text-sm text-muted-foreground">
                    Tocca il d20 o scegli i dadi qui sotto per lanciare
                  </p>
                </div>
              ) : (
                <div
                  key={isRolling ? 'rolling-hero' : `hero-${burstKey}`}
                  className={cn(
                    'flex flex-col items-center gap-1',
                    !isRolling && critState === 'nat20' && 'animate-dice-crit',
                    !isRolling && critState === 'nat1' && 'animate-dice-fumble',
                    !isRolling && critState === 'none' && 'animate-dice-land'
                  )}
                >
                  {!isRolling && critState === 'nat20' && (
                    <div className="flex items-center gap-1.5 text-amber-300 text-xs sm:text-sm font-bold uppercase tracking-[0.18em]">
                      <Sparkles className="h-4 w-4" />
                      Critico Naturale 20
                      <Sparkles className="h-4 w-4" />
                    </div>
                  )}
                  {!isRolling && critState === 'nat1' && (
                    <div className="flex items-center gap-1.5 text-rose-400 text-xs sm:text-sm font-bold uppercase tracking-[0.18em]">
                      <ShieldAlert className="h-4 w-4" />
                      Fallimento Critico
                    </div>
                  )}

                  <div
                    className={cn(
                      'font-headline font-black leading-none tabular-nums select-none transition-colors',
                      isRolling
                        ? 'text-6xl sm:text-7xl text-primary/75 blur-[0.4px]'
                        : critState === 'nat20'
                          ? 'text-7xl sm:text-8xl text-amber-300 drop-shadow-[0_0_26px_rgba(252,211,77,0.6)]'
                          : critState === 'nat1'
                            ? 'text-7xl sm:text-8xl text-rose-400 drop-shadow-[0_0_26px_rgba(244,63,94,0.55)]'
                            : 'text-7xl sm:text-8xl text-foreground drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]'
                    )}
                  >
                    {shownTotal}
                  </div>
                </div>
              )}

              {shownDice.length > 0 && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 max-w-2xl">
                  {shownDice.map((d, idx) => {
                    const meta = DIE_META_MAP[d.sides] || FALLBACK_META;
                    return (
                      <div
                        key={isRolling ? `roll-die-${idx}` : d.id}
                        className={cn(
                          'flex flex-col items-center gap-0.5 transition-opacity',
                          !d.kept && 'opacity-35 grayscale',
                          isRolling && 'animate-dice-tumble',
                          !isRolling && 'animate-dice-land'
                        )}
                        style={{
                          animationDelay: isRolling ? `${(idx % 6) * 45}ms` : `${Math.min(idx * 30, 260)}ms`,
                        }}
                      >
                        <DieShapeSvg
                          sides={d.sides}
                          value={d.value}
                          size={shownDice.length > 10 ? 44 : shownDice.length > 4 ? 54 : 68}
                          uid={`stage-${idx}-${d.sides}`}
                          className={cn(
                            !isRolling && d.kept && d.isMax && d.sides >= 4 && 'drop-shadow-[0_0_12px_rgba(252,211,77,0.65)]',
                            !isRolling && d.kept && d.isMin && d.sides === 20 && 'drop-shadow-[0_0_12px_rgba(244,63,94,0.65)]'
                          )}
                        />
                        <span
                          className={cn(
                            'text-[10px] font-mono leading-none tabular-nums',
                            !d.kept ? 'line-through text-muted-foreground' : meta.accentText
                          )}
                        >
                          {d.label && !isRolling ? d.label : `d${d.sides}`}
                        </span>
                      </div>
                    );
                  })}

                  {activeRoll && !isRolling && activeRoll.modifier !== 0 && (
                    <div className="flex flex-col items-center justify-center pl-1">
                      <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-primary">
                        {activeRoll.modifier > 0 ? `+${activeRoll.modifier}` : activeRoll.modifier}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground uppercase">mod</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeRoll(formulaInput);
              }}
              className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 border-t border-border/35"
            >
              <div className="flex-1 flex items-center gap-2">
                <Input
                  value={formulaInput}
                  onChange={(e) => {
                    setFormulaInput(e.target.value);
                    setFormulaError(null);
                  }}
                  placeholder="Formula es. 2d6+3, 4d6kh3, 1d20+7"
                  className="font-mono text-sm h-11 bg-background/80 border-border/80 focus-visible:ring-primary"
                  aria-label="Formula di lancio dadi"
                />

                <div className="flex items-center rounded-lg border border-border/70 bg-background/80 h-11 shrink-0">
                  <button
                    type="button"
                    onClick={() => adjustModifier(-1)}
                    className="h-full px-2.5 text-muted-foreground hover:text-foreground transition-colors touch-manipulation"
                    aria-label="Diminuisci modificatore"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-9 text-center font-mono text-sm font-semibold tabular-nums text-foreground">
                    {modifier > 0 ? `+${modifier}` : modifier}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustModifier(1)}
                    className="h-full px-2.5 text-muted-foreground hover:text-foreground transition-colors touch-manipulation"
                    aria-label="Aumenta modificatore"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="submit"
                  disabled={isRolling}
                  className="flex-1 sm:flex-none h-11 px-6 bg-primary text-primary-foreground font-bold text-sm shadow-lg shadow-primary/20 hover:bg-primary/90 active:scale-[0.98] transition-all"
                >
                  <Dices className={cn('mr-2 h-4 w-4', isRolling && 'animate-spin')} />
                  Lancia
                </Button>
                {activeRoll && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={isRolling}
                    onClick={() => executeRoll(activeRoll.formula, activeRoll.mode, activeRoll.label)}
                    className="h-11 w-11 border-border/70 bg-background/70 shrink-0"
                    title="Rilancia l'ultimo tiro"
                    aria-label="Rilancia ultimo tiro"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                )}
                {(totalInTray > 0 || modifier !== 0 || formulaInput) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearTray}
                    className="h-11 px-3 text-xs text-muted-foreground hover:text-foreground shrink-0"
                  >
                    Svuota
                  </Button>
                )}
              </div>
            </form>

            {formulaError && (
              <p className="relative z-10 mt-2 text-xs text-rose-400 font-medium">{formulaError}</p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground px-0.5">
              <span className="font-semibold uppercase tracking-wider">Dadi Poliedrici D&amp;D</span>
              {totalInTray > 0 && (
                <span className="tabular-nums">
                  {totalInTray} {totalInTray === 1 ? 'dado' : 'dadi'} nel piatto
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
              {STANDARD_DICE.map((die) => {
                const count = tray[die.sides] || 0;
                return (
                  <div
                    key={die.sides}
                    className={cn(
                      'group relative flex flex-col items-center rounded-xl border bg-card/85 p-2.5 transition-all duration-150',
                      count > 0 ? 'border-primary/55 bg-primary/5' : 'border-border/60',
                      die.ringBorder
                    )}
                  >
                    <button
                      type="button"
                      disabled={isRolling}
                      onClick={() => handleQuickDieRoll(die.sides)}
                      className="flex flex-col items-center gap-1.5 w-full focus:outline-none transition-transform duration-150 active:scale-90 hover:scale-105 touch-manipulation"
                      title={`Lancia subito 1${die.label}`}
                    >
                      <DieShapeSvg
                        sides={die.sides}
                        value={die.sides === 100 ? '%' : die.sides}
                        size={54}
                        uid={`palette-${die.sides}`}
                      />
                      <span className={cn('text-xs font-bold font-mono', die.accentText)}>
                        {die.label}
                      </span>
                    </button>

                    <div className="mt-2 flex items-center justify-between w-full border-t border-border/40 pt-1.5">
                      <button
                        type="button"
                        onClick={() => adjustTray(die.sides, -1)}
                        disabled={count === 0}
                        className="h-6 w-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-25 transition-colors touch-manipulation"
                        aria-label={`Rimuovi ${die.label}`}
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span
                        className={cn(
                          'text-xs font-mono font-bold tabular-nums',
                          count > 0 ? 'text-foreground' : 'text-muted-foreground/50'
                        )}
                      >
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustTray(die.sides, 1)}
                        className="h-6 w-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors touch-manipulation"
                        aria-label={`Aggiungi ${die.label} al piatto`}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-semibold uppercase tracking-wider px-0.5">
              <Zap className="h-3.5 w-3.5 text-primary" />
              Lanci Rapidi
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isRolling}
                  onClick={() => {
                    if (preset.mode) setRollMode(preset.mode);
                    executeRoll(preset.formula, preset.mode ?? 'normal', preset.label);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-card/70 px-3 py-2 text-xs hover:border-primary/50 hover:bg-primary/10 transition-colors active:scale-95 touch-manipulation"
                >
                  <span className="font-medium text-foreground">{preset.label}</span>
                  <span className="font-mono text-muted-foreground">{preset.formula}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <aside className="xl:col-span-4 rounded-2xl border border-border/60 bg-card/80 overflow-hidden flex flex-col max-h-[620px]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-muted/20">
            <div className="flex items-center gap-2 min-w-0">
              <History className="h-4 w-4 text-primary shrink-0" />
              <h3 className="text-sm font-bold text-foreground truncate">Storico Lanci</h3>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  persistHistory([]);
                  setActiveRoll(null);
                  setDisplayDice([]);
                  setDisplayTotal(null);
                }}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive transition-colors shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Azzera
              </button>
            )}
          </div>

          {stats && (
            <div className="px-4 py-2.5 border-b border-border/40 text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums bg-background/30">
              <span>
                <strong className="text-foreground">{stats.count}</strong> lanci
              </span>
              <span>·</span>
              <span>
                Media <strong className="text-foreground">{stats.avg}</strong>
              </span>
              <span>·</span>
              <span>
                Min <strong className="text-foreground">{stats.min}</strong>
              </span>
              <span>·</span>
              <span>
                Max <strong className="text-foreground">{stats.max}</strong>
              </span>
              {stats.crits > 0 && (
                <>
                  <span>·</span>
                  <span className="text-amber-300 font-semibold">{stats.crits} crit</span>
                </>
              )}
              {stats.fumbles > 0 && (
                <>
                  <span>·</span>
                  <span className="text-rose-400 font-semibold">{stats.fumbles} nat 1</span>
                </>
              )}
            </div>
          )}

          {history.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground gap-2">
              <Flame className="h-7 w-7 text-primary/40" />
              <p className="text-sm font-medium text-foreground/80">Nessun lancio registrato</p>
              <p className="text-xs">I tuoi tiri compariranno qui e resteranno salvati in locale.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/40 overflow-y-auto flex-1 min-h-0">
              {history.map((item) => {
                const timeLabel = new Date(item.timestamp).toLocaleTimeString('it-IT', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const isSelected = activeRoll?.id === item.id;
                return (
                  <li
                    key={item.id}
                    className={cn(
                      'px-4 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-muted/25',
                      isSelected && 'bg-primary/5'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRoll(item);
                        setDisplayDice(item.dice);
                        setDisplayTotal(item.total);
                      }}
                      className="flex-1 min-w-0 text-left space-y-0.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground truncate">
                          {item.formula}
                        </span>
                        {item.mode !== 'normal' && (
                          <span className="text-[10px] text-muted-foreground">
                            {item.mode === 'advantage' ? 'Vant.' : 'Svant.'}
                          </span>
                        )}
                        <span className="text-[10px] text-muted-foreground ml-auto tabular-nums shrink-0">
                          {timeLabel}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground truncate tabular-nums">
                        {item.dice.map((d, i) => (
                          <React.Fragment key={d.id}>
                            {i > 0 && ', '}
                            <span
                              className={cn(
                                !d.kept && 'line-through opacity-50',
                                d.kept && d.isMax && d.sides === 20 && 'text-amber-300 font-bold',
                                d.kept && d.isMin && d.sides === 20 && 'text-rose-400 font-bold'
                              )}
                            >
                              {d.value}
                            </span>
                          </React.Fragment>
                        ))}
                        {item.modifier !== 0 && (
                          <span>
                            {item.modifier > 0 ? ` + ${item.modifier}` : ` − ${Math.abs(item.modifier)}`}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          'font-headline text-xl font-extrabold tabular-nums min-w-[2.2rem] text-right',
                          item.critState === 'nat20'
                            ? 'text-amber-300'
                            : item.critState === 'nat1'
                              ? 'text-rose-400'
                              : 'text-foreground'
                        )}
                      >
                        {item.total}
                      </span>
                      <button
                        type="button"
                        disabled={isRolling}
                        onClick={() => executeRoll(item.formula, item.mode, item.label)}
                        className="h-7 w-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                        title="Rilancia questa formula"
                        aria-label={`Rilancia ${item.formula}`}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
