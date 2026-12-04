'use client';

import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { getNativePlatformName, isCapacitorNative } from '@/lib/platform/runtime';
import { createChunkedMessages, type LiveProtocolMessage } from './types';

export interface NearbyConnectionsPlugin {
  isSupported(): Promise<{ supported: boolean }>;
  requestPermissions(): Promise<{ granted: boolean }>;
  startAdvertising(options: { name: string; serviceId: string }): Promise<void>;
  stopAdvertising(): Promise<void>;
  startDiscovery(options: { serviceId: string }): Promise<void>;
  stopDiscovery(): Promise<void>;
  connectToEndpoint(options: { endpointId: string; name: string }): Promise<void>;
  disconnectFromEndpoint(options: { endpointId: string }): Promise<void>;
  stopAllEndpoints(): Promise<void>;
  sendPayload(options: { endpointId: string; data: string }): Promise<void>;
  addListener(
    eventName: 'endpointFound',
    listenerFunc: (data: { endpointId: string; endpointName: string; serviceId: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'endpointLost',
    listenerFunc: (data: { endpointId: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'connectionResult',
    listenerFunc: (data: { endpointId: string; endpointName?: string; connected: boolean; statusCode?: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'payloadReceived',
    listenerFunc: (data: { endpointId: string; data: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'endpointDisconnected',
    listenerFunc: (data: { endpointId: string }) => void
  ): Promise<PluginListenerHandle>;
}

const NEARBY_SERVICE_ID = 'it.tessitoredicronache.nearby';

const NearbyPlugin = registerPlugin<NearbyConnectionsPlugin>('NearbyConnections');

export function isAndroidNearbyAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  return isCapacitorNative() && getNativePlatformName() === 'android';
}

export async function checkNearbyCapabilities(): Promise<{
  available: boolean;
  reason?: string;
}> {
  if (!isAndroidNearbyAvailable()) {
    return {
      available: false,
      reason: 'Nearby Connections offline è disponibile sull’app Android nativa (APK).',
    };
  }
  try {
    const res = await NearbyPlugin.isSupported();
    return {
      available: Boolean(res?.supported),
      reason: res?.supported ? undefined : 'Plugin Nearby non attivo su questo dispositivo.',
    };
  } catch {
    return {
      available: false,
      reason: 'Plugin nativo Nearby non ancora sincronizzato nella build APK.',
    };
  }
}

export async function sendNearbyMessage(endpointId: string, msg: LiveProtocolMessage): Promise<void> {
  await NearbyPlugin.sendPayload({
    endpointId,
    data: JSON.stringify(msg),
  });
}

export async function sendNearbySnapshot(endpointId: string, snapshotJson: string): Promise<void> {
  const chunks = createChunkedMessages(snapshotJson);
  for (const chunk of chunks) {
    await NearbyPlugin.sendPayload({
      endpointId,
      data: JSON.stringify(chunk),
    });
    if (chunks.length > 6) {
      await new Promise((r) => setTimeout(r, 12));
    }
  }
}

export { NearbyPlugin, NEARBY_SERVICE_ID };
