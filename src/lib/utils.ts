import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function normalizeCompendiumName(name?: string | null): string {
  if (!name) return '';
  return String(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractBaseName(name?: string | null): string {
  if (!name) return '';
  let base = normalizeCompendiumName(name);
  base = base
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s*[+-]\d+\s*$/g, '')
    .replace(/\b(semplice|base|comune|normale|standard|da mischia|da guerra|a distanza)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return base || normalizeCompendiumName(name);
}

export function safeJsonParse<T>(raw: any, fallback: T): T;
export function safeJsonParse<T = any>(raw: any): T | null;
export function safeJsonParse<T = any>(raw: any, fallback?: T): T | null {
  if (raw === null || raw === undefined) {
    return fallback !== undefined ? fallback : null;
  }
  if (typeof raw !== 'string') {
    return raw as T;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return fallback !== undefined ? fallback : null;
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback !== undefined ? fallback : null;
  }
}

export function scheduleScrollToTop(
  container?: HTMLElement | null,
  immediate = false
): () => void {
  if (typeof window === 'undefined') return () => {};
  const scrollNow = () => {
    try {
      if (container && typeof container.scrollTo === 'function') {
        container.scrollTo({ top: 0, behavior: immediate ? 'auto' : 'smooth' });
      } else {
        window.scrollTo({ top: 0, behavior: immediate ? 'auto' : 'smooth' });
      }
    } catch {
      if (container) container.scrollTop = 0;
    }
  };
  if (immediate) {
    scrollNow();
    return () => {};
  }
  const raf = window.requestAnimationFrame(scrollNow);
  const timer = window.setTimeout(scrollNow, 60);
  return () => {
    window.cancelAnimationFrame(raf);
    window.clearTimeout(timer);
  };
}

export type ActionResponsePayload<T = any> = {
  success: boolean;
  data: T | null;
  error: string | null;
};

export function actionResponse<T = any>(
  success: boolean,
  data: T | null,
  error?: string | null
): ActionResponsePayload<T>;
export function actionResponse<T = any>(
  data: T | null,
  error?: string | null
): ActionResponsePayload<T>;
export function actionResponse<T = any>(
  arg1: boolean | T | null,
  arg2?: T | string | null,
  arg3?: string | null
): ActionResponsePayload<T> {
  if (typeof arg1 === 'boolean') {
    return {
      success: arg1,
      data: (arg2 as T | null | undefined) ?? null,
      error: arg3 ?? null,
    };
  }
  if (arg2 !== undefined && arg2 !== null) {
    const errText = typeof arg2 === 'string' ? arg2 : String(arg2);
    return {
      success: false,
      data: (arg1 as T | null | undefined) ?? null,
      error: errText || 'Errore imprevisto.',
    };
  }
  return {
    success: true,
    data: (arg1 as T | null | undefined) ?? null,
    error: null,
  };
}
