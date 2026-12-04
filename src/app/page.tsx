import { Suspense } from 'react';
import { BootstrapCampaignApp } from '@/components/bootstrap-campaign-app';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <BootstrapCampaignApp />
    </Suspense>
  );
}

