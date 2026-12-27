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
const StartupAiModelUpdateWatcher = dynamic(
  () => retryChunkImport(() => import('@/components/ai-model-updates-dialog').then((m) => m.StartupAiModelUpdateWatcher)),
  { ssr: false }
);

function BootstrapFallback({
  showRecovery = false,
  onRetry,
}: {
  showRecovery?: boolean;
  onRetry?: () => void;
}) {
  return (
    <ArcaneLoadingScreen
      title="Caricamento Cronache"
      subtitle="Risvegliando gli annali del Reame..."
      variant="fullscreen"
    >
      {showRecovery && (
        <div className="w-full rounded-xl border border-amber-500/25 bg-stone-950/90 px-4 py-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex flex-col items-center gap-3 text-center">
          <p className="text-xs sm:text-sm text-stone-200/95 leading-relaxed">
            Il caricamento sta richiedendo più tempo del solito.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            {onRetry && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetry}
                className="h-10 px-4 gap-2 border-amber-500/40 bg-stone-900/90 text-amber-200 hover:bg-amber-950/60 text-xs font-medium"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Riprova
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.reload();
              }}
              className="h-10 px-4 text-xs bg-amber-600/95 hover:bg-amber-500 text-stone-950 font-semibold"
            >
              Ricarica pagina
            </Button>
          </div>
        </div>
      )}
    </ArcaneLoadingScreen>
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
  const [showSlowRecovery, setShowSlowRecovery] = useState(false);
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
      setShowSlowRecovery(false);
      if (isManualRetry) setError(null);
    }

    let slowTimer: ReturnType<typeof setTimeout> | null = null;
    let watchdog: ReturnType<typeof setTimeout> | null = null;
    if (!hasLoadedRef.current) {
      slowTimer = setTimeout(() => {
        if (requestSeqRef.current === reqSeq && !hasLoadedRef.current) {
          setShowSlowRecovery(true);
        }
      }, 10000);
      watchdog = setTimeout(() => {
        if (requestSeqRef.current === reqSeq && !hasLoadedRef.current) {
          setError('Il caricamento sta impiegando più del previsto. Riprova o ricarica la pagina.');
          setIsLoading(false);
        }
      }, 30000);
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
      if (slowTimer) clearTimeout(slowTimer);
      if (watchdog) clearTimeout(watchdog);
      if (requestSeqRef.current === reqSeq) {
        setShowSlowRecovery(false);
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
    return (
      <BootstrapFallback
        showRecovery={showSlowRecovery}
        onRetry={() => void loadBootstrap(true)}
      />
    );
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
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button onClick={() => void loadBootstrap(true)} variant="outline" className="gap-2 text-xs uppercase font-bold">
            <RefreshCw className="h-3.5 w-3.5" /> Riprova
          </Button>
          <Button
            onClick={() => {
              if (typeof window !== 'undefined') window.location.reload();
            }}
            className="gap-2 text-xs uppercase font-bold"
          >
            Ricarica pagina
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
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
      <StartupAiModelUpdateWatcher ready={!isLoading && Boolean(effectivePayload) && !isClientConnected} />
    </>
  );
}

export function BootstrapCampaignApp() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const maybeReloadOnStaleChunk = (message: string, source?: string) => {
      const msg = String(message || '');
      const src = String(source || '');
      const isChunkIssue =
        msg.includes('ChunkLoadError') ||
        msg.includes('Loading chunk') ||
        msg.includes('Loading CSS chunk') ||
        msg.includes('Failed to fetch dynamically imported module') ||
        ((msg.includes('Invalid or unexpected token') || msg.includes('Unexpected token')) &&
          (!src || src.includes('/_next/')));
      if (!isChunkIssue) return;
      try {
        const lastReload = sessionStorage.getItem('last_chunk_reload');
        const now = Date.now();
        if (!lastReload || now - parseInt(lastReload, 10) > 6000) {
          sessionStorage.setItem('last_chunk_reload', now.toString());
          window.location.reload();
        }
      } catch {
        // Ignore storage restrictions
      }
    };

    const handleWindowError = (event: ErrorEvent) => {
      maybeReloadOnStaleChunk(event?.message || event?.error?.message || '', event?.filename);
    };
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event?.reason;
      const msg = typeof reason === 'string' ? reason : reason?.message || '';
      maybeReloadOnStaleChunk(msg);
    };

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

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
