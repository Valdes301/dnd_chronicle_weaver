export type PlatformTarget = 'server' | 'web' | 'pwa' | 'mobile-native';
export type NativeDeviceOs = 'android' | 'ios' | 'web';

interface CapacitorWindowLike {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: Record<string, any>;
  };
}

function getCapacitorGlobal(): CapacitorWindowLike['Capacitor'] | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as CapacitorWindowLike).Capacitor;
}

export function isCapacitorNative(): boolean {
  const cap = getCapacitorGlobal();
  if (!cap) return false;
  try {
    if (typeof cap.isNativePlatform === 'function') {
      return Boolean(cap.isNativePlatform());
    }
    const p = cap.getPlatform?.();
    return p === 'android' || p === 'ios';
  } catch {
    return false;
  }
}

export function getNativePlatformName(): NativeDeviceOs {
  const cap = getCapacitorGlobal();
  const platform = cap?.getPlatform?.();
  if (platform === 'android' || platform === 'ios') {
    return platform;
  }
  return 'web';
}

export function isPwaStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const mediaStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches;
    const iosStandalone = Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    return Boolean(mediaStandalone || iosStandalone);
  } catch {
    return false;
  }
}

export function isStaticMobileBuild(): boolean {
  return process.env.NEXT_PUBLIC_BUILD_TARGET === 'mobile';
}

export function isStandaloneMobileRuntime(): boolean {
  return isCapacitorNative() || isStaticMobileBuild();
}

export function getPlatformTarget(): PlatformTarget {
  if (typeof window === 'undefined') return 'server';
  if (isCapacitorNative()) return 'mobile-native';
  if (isPwaStandalone()) return 'pwa';
  return 'web';
}

export function getCapacitorPlugin<T = any>(pluginName: string): T | null {
  const cap = getCapacitorGlobal();
  const plugin = cap?.Plugins?.[pluginName];
  return (plugin as T) || null;
}

/**
 * Normalizza gli URL degli asset (immagini) tra ambiente server (/api/assets/...)
 * e futuri percorsi locali su dispositivo mobile.
 */
export function resolvePlatformAssetUrl(rawUrl?: string | null): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return trimmed;
}
