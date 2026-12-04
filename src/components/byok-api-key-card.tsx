'use client';

import { ApiKeysManager } from './api-keys-manager';

export function ByokApiKeyCard({ onKeysChanged }: { onKeysChanged?: () => void }) {
  return <ApiKeysManager onKeysChanged={onKeysChanged} />;
}
