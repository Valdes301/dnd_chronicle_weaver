'use client';

import React from 'react';
import { ToastAction } from '@/components/ui/toast';
import type { SavedExportResult } from './export-utils';

export function notifyExportSuccess(
  toastFn: (props: any) => any,
  result: SavedExportResult,
  customTitle = 'PDF salvato correttamente!'
) {
  const locationText = result.isNative
    ? `Salvato in: ${result.displayPath}`
    : `File scaricato nella cartella Download del browser: ${result.filename}`;

  toastFn({
    title: customTitle,
    description: locationText,
    duration: 9000,
    ...(result.openFile
      ? {
          action: (
            <ToastAction
              altText="Apri PDF"
              onClick={() => {
                void result.openFile?.().catch((err: any) => {
                  toastFn({
                    variant: 'destructive',
                    title: 'Impossibile aprire il file',
                    description: err?.message || `Cerca il file in ${result.displayPath}`,
                  });
                });
              }}
            >
              Apri PDF
            </ToastAction>
          ),
        }
      : {}),
  });
}
