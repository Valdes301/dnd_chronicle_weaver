'use client';

import { useEffect, useState } from 'react';
import { Icons } from './icons';
import * as actions from '@/lib/platform/client-actions';

export type SidebarIconVariant = 'dice' | 'emblem';

export const SIDEBAR_ICON_STORAGE_KEY = 'dnd_sidebar_icon_type';
export const SIDEBAR_ICON_SETTING_KEY = 'sidebarIconType';

let syncedFromDb = false;

export function normalizeSidebarIconVariant(value?: string | null): SidebarIconVariant {
  return value === 'emblem' ? 'emblem' : 'dice';
}

export function SidebarTriggerIcon({ className }: { className?: string }) {
  const [variant, setVariant] = useState<SidebarIconVariant>('dice');

  useEffect(() => {
    try {
      const localVal = localStorage.getItem(SIDEBAR_ICON_STORAGE_KEY);
      if (localVal === 'dice' || localVal === 'emblem') {
        setVariant(localVal);
      }
    } catch {}

    if (!syncedFromDb) {
      syncedFromDb = true;
      actions
        .getAppSettingAction(SIDEBAR_ICON_SETTING_KEY, 'dice')
        .then((res) => {
          if (res && res.success && res.data) {
            const normalized = normalizeSidebarIconVariant(String(res.data));
            setVariant(normalized);
            try {
              localStorage.setItem(SIDEBAR_ICON_STORAGE_KEY, normalized);
            } catch {}
            window.dispatchEvent(
              new CustomEvent('dnd-setting-changed', {
                detail: { key: SIDEBAR_ICON_SETTING_KEY, value: normalized },
              })
            );
          }
        })
        .catch(() => {});
    }

    const handleSettingChange = (e: any) => {
      if (e?.detail?.key === SIDEBAR_ICON_SETTING_KEY) {
        const normalized = normalizeSidebarIconVariant(String(e?.detail?.value || 'dice'));
        setVariant(normalized);
      }
    };

    window.addEventListener('dnd-setting-changed', handleSettingChange);
    return () => {
      window.removeEventListener('dnd-setting-changed', handleSettingChange);
    };
  }, []);

  if (variant === 'emblem') {
    return <Icons.logo className={className} />;
  }
  return <Icons.dice className={className} />;
}
