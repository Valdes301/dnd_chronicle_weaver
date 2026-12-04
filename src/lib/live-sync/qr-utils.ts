'use client';

import QRCode from 'qrcode';
import jsQR from 'jsqr';

export async function generateQrDataUrl(text: string): Promise<string> {
  if (!text) return '';
  return QRCode.toDataURL(text, {
    width: 420,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1c1917',
      light: '#fef3c7',
    },
  });
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Impossibile leggere il file immagine.'));
      image.src = objectUrl;
    });

    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const code = jsQR(imageData.data, width, height, {
      inversionAttempts: 'attemptBoth',
    });
    return code?.data?.trim() || null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function decodeQrFromVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): string | null {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return null;
  }
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const code = jsQR(imageData.data, width, height, {
    inversionAttempts: 'dontInvert',
  });
  return code?.data?.trim() || null;
}
