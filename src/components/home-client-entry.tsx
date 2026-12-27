'use client';

import dynamic from 'next/dynamic';
import { retryChunkImport } from '@/lib/dynamic-with-retry';
import { ArcaneLoadingScreen } from '@/components/arcane-loading-screen';

function HomeLoadingFallback() {
  return (
    <ArcaneLoadingScreen
      title="Caricamento Cronache"
      subtitle="Risvegliando gli annali del Reame..."
      variant="fullscreen"
    />
  );
}

const BootstrapCampaignApp = dynamic(
  () =>
    retryChunkImport(() =>
      import('@/components/bootstrap-campaign-app').then((m) => m.BootstrapCampaignApp)
    ),
  {
    ssr: false,
    loading: () => <HomeLoadingFallback />,
  }
);

export function HomeClientEntry() {
  return <BootstrapCampaignApp />;
}
