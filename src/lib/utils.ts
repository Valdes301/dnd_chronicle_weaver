import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function actionResponse<T = any>(arg1: boolean | T | null, arg2?: any, arg3?: string | null) {
  if (typeof arg1 === 'boolean') {
    if (arg1 === false) {
      return { success: false, data: null, error: (typeof arg3 === 'string' ? arg3 : (typeof arg2 === 'string' ? arg2 : 'Errore operazione')) };
    }
    return { success: true, data: arg2 ?? null, error: null };
  }
  if (arg2 && typeof arg2 === 'string') {
    return { success: false, data: null, error: arg2 };
  }
  return { success: true, data: arg1, error: null };
}

export function safeJsonParse<T>(value: string | null | undefined, fallback: T): T {
  if (!value || typeof value !== 'string' || value.trim() === '') {
    return fallback;
  }
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

// --- HELPER COMPENDIO E NORMALIZZAZIONE ---

export function extractBaseName(name: string): string {
  if (!name) return '';
  // Rimuove prefissi del tipo "Demone: Mane" -> "Mane", "Spada: Spada di Fuoco" -> "Spada di Fuoco"
  const cleaned = name.replace(/^[^:]+:\s*/, '').trim();
  return cleaned || name.trim();
}

export function normalizeCompendiumName(name: string): string {
  if (!name) return '';
  let cleaned = extractBaseName(name);

  const knownFuzzyMap: Record<string, string> = {
    'herozu': 'hezrou',
    'herzrou': 'hezrou',
    'hezerou': 'hezrou',
    'vrock': 'vrock',
    'glabrezu': 'glabrezu',
    'marilith': 'marilith',
    'nalfeshnee': 'nalfeshnee',
    'goristro': 'goristro',
    'chasme': 'chasme',
    'dretch': 'dretch',
    'barlgura': 'barlgura',
    'shadow demon': 'demone delle ombre',
    'quasit': 'quasit',
    'succubus': 'succube',
    'incubus': 'incube'
  };

  const lower = cleaned.toLowerCase().trim();
  if (knownFuzzyMap[lower]) {
    cleaned = knownFuzzyMap[lower];
  }

  return cleaned
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ck/g, 'k')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

export function scrollViewportToTop(el?: HTMLElement | null, blurFocused = false) {
  if (typeof window === 'undefined') return;
  try {
    if (
      blurFocused &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body &&
      document.activeElement !== document.documentElement
    ) {
      document.activeElement.blur();
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    if (document.scrollingElement) {
      document.scrollingElement.scrollTop = 0;
      document.scrollingElement.scrollLeft = 0;
    }
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    let parent: HTMLElement | null = el?.parentElement || null;
    while (parent) {
      if (parent.scrollTop > 0) {
        parent.scrollTop = 0;
      }
      parent = parent.parentElement;
    }
  } catch {}
}

export function scheduleScrollToTop(el?: HTMLElement | null, blurFocused = false): () => void {
  if (typeof window === 'undefined') return () => {};
  scrollViewportToTop(el, blurFocused);
  let rafId = 0;
  let t1: ReturnType<typeof setTimeout> | null = null;
  let t2: ReturnType<typeof setTimeout> | null = null;

  rafId = window.requestAnimationFrame(() => {
    scrollViewportToTop(el, false);
  });
  t1 = setTimeout(() => scrollViewportToTop(el, false), 60);
  t2 = setTimeout(() => scrollViewportToTop(el, false), 180);

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    if (t1) clearTimeout(t1);
    if (t2) clearTimeout(t2);
  };
}

