'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { CampaignManager } from '@/components/campaign-manager';
import { BOOTSTRAP_RELOAD_EVENT, fetchBootstrapData, hydrateBootstrapPayload } from '@/lib/platform/actions-adapter';
import { Button } from '@/components/ui/button';
import dynamic from 'next/dynamic';
import { retryChunkImport } from '@/lib/dynamic-with-retry';
import { LiveSessionProvider, useLiveSession } from '@/lib/live-sync/live-session-context';
import { ArcaneLoadingScreen } from '@/components/arcane-loading-screen';

const JoinTableDialog = dynamic(
  () => retryChunkImport(() => import('@/components/join-table-dialog').then((m) => m.JoinTableDialog)),
  { ssr: false }
);
const MasterServerSyncDialog = dynamic(
  () => retryChunkImport(() => import('@/components/master-server-sync-dialog').then((m) => m.MasterServerSyncDialog)),
  { ssr: false }
);

function BootstrapFallback() {
  return (
    <ArcaneLoadingScreen
      title="Caricamento Cronache"
      subtitle="Risvegliando gli annali del Reame..."
      variant="fullscreen"
    />
  );
}

function BootstrapCampaignInner() {
  const searchParams = useSearchParams();
  const campaignId = searchParams?.get('campaignId') || undefined;
  const initialView = searchParams?.get('view') || undefined;

  const { isClientConnected, remoteSnapshot } = useLiveSession();

  const [payload, setPayload] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const hasFullCompendiaRef = useRef(false);
  const lastFullCampaignIdRef = useRef<string | undefined>(undefined);
  const requestSeqRef = useRef(0);

  const loadBootstrap = useCallback(async (options?: boolean | { forceFull?: boolean }) => {
    const isManualRetry = options === true;
    const forceFull = isManualRetry || (typeof options === 'object' && Boolean(options?.forceFull));
    const useLite =
      !forceFull &&
      hasFullCompendiaRef.current &&
      lastFullCampaignIdRef.current === campaignId;

    const reqSeq = ++requestSeqRef.current;
    if (!hasLoadedRef.current || isManualRetry) {
      setIsLoading(true);
      if (isManualRetry) setError(null);
    }

    let watchdog: ReturnType<typeof setTimeout> | null = null;
    if (!hasLoadedRef.current) {
      watchdog = setTimeout(() => {
        if (requestSeqRef.current === reqSeq && !hasLoadedRef.current) {
          setError('Il caricamento sta impiegando più del previsto. Riprova.');
          setIsLoading(false);
        }
      }, 50000);
    }

    try {
      let res = await fetchBootstrapData(campaignId, useLite ? { lite: true } : undefined);
      const retryDelays = [1000, 1800, 2800, 4000];
      for (let i = 0; i < retryDelays.length && (!res.success || !res.data) && !hasLoadedRef.current; i++) {
        await new Promise((r) => setTimeout(r, retryDelays[i]));
        if (requestSeqRef.current !== reqSeq) return;
        res = await fetchBootstrapData(campaignId, useLite ? { lite: true } : undefined);
      }

      if (requestSeqRef.current !== reqSeq) return;
      if (!res.success || !res.data) {
        throw new Error(res.error || 'Impossibile caricare i dati delle campagne.');
      }

      hasLoadedRef.current = true;
      if (!res.data.compendiaOmitted) {
        hasFullCompendiaRef.current = true;
        lastFullCampaignIdRef.current = campaignId;
        setPayload(res.data);
      } else {
        const nextData = { ...res.data };
        delete nextData.compendiaOmitted;
        setPayload((prev: any) => {
          if (!prev) return hydrateBootstrapPayload(nextData);
          const merged = {
            ...nextData,
            dbMagicItems: prev.dbMagicItems,
            dbMonsters: prev.dbMonsters,
            dbSpells: prev.dbSpells,
            allArmor: prev.allArmor,
            allWeapons: prev.allWeapons,
            magicArmor: prev.magicArmor,
            magicWeapons: prev.magicWeapons,
            skills: prev.skills,
            allItems: prev.allItems ?? prev.dbMagicItems,
          };
          return hydrateBootstrapPayload(merged);
        });
      }
      setError(null);
    } catch (err: any) {
      if (requestSeqRef.current !== reqSeq) return;
      setError(err?.message || 'Errore di caricamento iniziale.');
    } finally {
      if (watchdog) clearTimeout(watchdog);
      if (requestSeqRef.current === reqSeq) {
        setIsLoading(false);
      }
    }
  }, [campaignId]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const handleReload = (e: Event) => {
      const full = Boolean((e as CustomEvent)?.detail?.full);
      void loadBootstrap(full ? { forceFull: true } : undefined);
    };
    window.addEventListener(BOOTSTRAP_RELOAD_EVENT, handleReload);
    return () => {
      window.removeEventListener(BOOTSTRAP_RELOAD_EVENT, handleReload);
    };
  }, [loadBootstrap]);

  const effectivePayload = useMemo(() => {
    const raw = isClientConnected && remoteSnapshot ? remoteSnapshot : payload;
    return raw ? hydrateBootstrapPayload(raw) : null;
  }, [isClientConnected, remoteSnapshot, payload]);

  if (isLoading && !effectivePayload) {
    return <BootstrapFallback />;
  }

  if (error && !effectivePayload) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 p-6 text-center bg-background">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <div className="space-y-1 max-w-md">
          <h2 className="font-headline text-xl font-bold text-foreground">
            Errore caricamento archivio
          </h2>
          <p className="text-xs text-muted-foreground">{error}</p>
        </div>
        <Button onClick={() => void loadBootstrap(true)} variant="outline" className="gap-2 text-xs uppercase font-bold">
          <RefreshCw className="h-3.5 w-3.5" /> Riprova
        </Button>
      </div>
    );
  }

  return (
    <CampaignManager
      campaigns={effectivePayload?.campaigns || []}
      activeCampaign={effectivePayload?.activeCampaign || null}
      initialView={initialView}
      sessions={effectivePayload?.sessions || []}
      possessedItems={effectivePayload?.possessedItems || []}
      letterPresets={effectivePayload?.letterPresets || []}
      shops={effectivePayload?.shops || []}
      worldLocations={effectivePayload?.worldLocations || []}
      npcs={effectivePayload?.npcs || []}
      combats={effectivePayload?.combats || []}
      customSpells={effectivePayload?.customSpells || []}
      customSkills={effectivePayload?.customSkills || []}
      dbSettings={effectivePayload?.dbSettings || {}}
      dbMagicItems={effectivePayload?.dbMagicItems}
      dbMonsters={effectivePayload?.dbMonsters}
      dbSpells={effectivePayload?.dbSpells}
      allArmor={effectivePayload?.allArmor}
      allWeapons={effectivePayload?.allWeapons}
      magicArmor={effectivePayload?.magicArmor}
      magicWeapons={effectivePayload?.magicWeapons}
      skills={effectivePayload?.skills}
      allItems={effectivePayload?.allItems || effectivePayload?.dbMagicItems}
      onReloadData={loadBootstrap}
    />
  );
}

export function BootstrapCampaignApp() {
  return (
    <LiveSessionProvider>
      <Suspense fallback={<BootstrapFallback />}>
        <BootstrapCampaignInner />
      </Suspense>
      <JoinTableDialog />
      <MasterServerSyncDialog />
    </LiveSessionProvider>
  );
}
