'use client';

const CHUNK_RETRY_DELAYS = [350, 900, 1800];

export function isChunkLoadError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { name?: string; message?: string };
  const name = String(anyErr?.name || '');
  const message = String(anyErr?.message || err || '');
  return (
    name === 'ChunkLoadError' ||
    message.includes('ChunkLoadError') ||
    message.includes('Loading chunk') ||
    message.includes('Loading CSS chunk') ||
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Importing a module script failed') ||
    message.includes('Invalid or unexpected token') ||
    message.includes('Unexpected token')
  );
}

export async function retryChunkImport<T>(loader: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= CHUNK_RETRY_DELAYS.length; attempt++) {
    try {
      return await loader();
    } catch (err) {
      lastError = err;
      if (!isChunkLoadError(err) || attempt === CHUNK_RETRY_DELAYS.length) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, CHUNK_RETRY_DELAYS[attempt]));
    }
  }
  throw lastError;
}
