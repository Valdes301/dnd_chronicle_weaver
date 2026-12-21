'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { KeyRound, Sparkles, ShieldCheck, ArrowRight, ArrowLeft, ExternalLink, CheckCircle2, Zap, BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ApiKeyGuidedModalProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onNavigateToAiTab?: () => void;
}

export function ApiKeyGuidedModal({ open: externalOpen, onOpenChange, onNavigateToAiTab }: ApiKeyGuidedModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [step, setStep] = useState(1);

  const isControlled = externalOpen !== undefined;
  const isOpen = isControlled ? externalOpen : internalOpen;
  const setIsOpen = (val: boolean) => {
    if (isControlled) {
      onOpenChange?.(val);
    } else {
      setInternalOpen(val);
    }
  };

  useEffect(() => {
    if (!isControlled && typeof window !== 'undefined') {
      const shown = localStorage.getItem('dnd_api_key_tutorial_shown_v2');
      if (!shown) {
        setInternalOpen(true);
      }
    }
  }, [isControlled]);

  const handleClose = () => {
    setIsOpen(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('dnd_api_key_tutorial_shown_v2', 'true');
    }
  };

  const handleGoToSettings = () => {
    handleClose();
    onNavigateToAiTab?.();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dnd-navigate-view', { detail: { view: 'sistema' } }));
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(val) => { if (!val) handleClose(); else setIsOpen(true); }}>
      <DialogContent className="flex flex-col gap-0 max-h-[88dvh] sm:max-w-[640px] w-[95vw] rounded-2xl border-primary/30 bg-card/95 backdrop-blur-xl p-0 overflow-hidden shadow-2xl">
        <DialogHeader className="shrink-0 p-4 sm:p-6 pr-12 pb-3 border-b bg-muted/20 text-left">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/20 text-primary shrink-0">
              <KeyRound className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <DialogTitle className="font-headline text-base sm:text-xl leading-snug">Guida Guidata: IA &amp; Sistema API Key</DialogTitle>
              <DialogDescription className="text-xs leading-snug">
                Passo {step} di 3 — Usa l'app liberamente o attiva l'Intelligenza Artificiale
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4 text-sm">
          {step === 1 && (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs space-y-1.5 text-foreground/90">
                <div className="font-bold flex items-center gap-1.5 text-emerald-400 text-xs sm:text-sm">
                  <BookOpen className="h-4 w-4 shrink-0" /> L'Intelligenza Artificiale NON è necessaria
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  Non sei obbligato a usare l'IA per creare le tue storie o gestire la campagna: puoi <strong>scrivere e modificare tutto direttamente dentro l'app</strong> (storie, PG, PNG, oggetti, armi, armature, note e mappe disegnate a mano) oppure <strong>importare i tuoi file personali</strong> in qualsiasi momento, senza alcuna API Key.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-bold text-foreground flex items-center gap-2 text-sm sm:text-base">
                  <Sparkles className="h-4 w-4 text-primary shrink-0" /> Cosa sblocchi aggiungendo una Chiave API Gemini?
                </h3>
                <p className="text-muted-foreground leading-relaxed text-xs">
                  Se desideri un aiuto creativo e automatico al tavolo, collegando una chiave API gratuita di Google Gemini puoi:
                </p>
                <ul className="space-y-1.5 text-xs text-muted-foreground bg-background/50 p-3 rounded-xl border border-border/50">
                  <li>
                    • <strong className="text-foreground">Analizzare ed estrarre dati:</strong> leggi automaticamente PDF, testi o note delle tue storie per estrarre PNG, mostri, oggetti, armi, armature e incantesimi pronti da salvare.
                  </li>
                  <li>
                    • <strong className="text-foreground">Creare e proporre mappe:</strong> genera mappe tattiche o fai analizzare una storia all'IA per ricevere proposte di mappe adatte alle scene descritte.
                  </li>
                  <li>
                    • <strong className="text-foreground">Generare tesori, quest e mondi:</strong> crea bottini e tesori bilanciati, quest granulari, nuovi PNG completi di segreti, botteghe, luoghi, scontri, riassunti delle cronache e consulta l'<strong>Oracolo AI</strong>.
                  </li>
                </ul>
              </div>

              <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 text-xs space-y-1.5 text-foreground/90">
                <div className="font-bold flex items-center gap-1.5 text-primary">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> Basta una sola Chiave Globale (Base)
                </div>
                <p>
                  Ti basta creare e inserire <strong>una sola chiave gratuita</strong> nella sezione <em>Sistema → IA &amp; Chiavi API</em> per sbloccare tutte le funzioni IA. Se preferisci usare l'app solo in modalità manuale, puoi semplicemente chiudere questa guida.
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <h3 className="font-bold text-foreground flex items-center gap-2 text-base">
                <ExternalLink className="h-4 w-4 text-sky-400 shrink-0" /> Come creare la Chiave API (Gratis)
              </h3>
              <ol className="list-decimal list-inside space-y-2 text-muted-foreground leading-relaxed text-xs sm:text-sm">
                <li>
                  Apri il portale ufficiale gratuito di Google: <a href="https://aistudio.google.com/" target="_blank" rel="noopener noreferrer" className="text-primary underline font-medium inline-flex items-center gap-1">Google AI Studio <ExternalLink className="h-3 w-3" /></a>.
                </li>
                <li>
                  Accedi con il tuo account Google (è gratuito e non richiede alcuna carta di credito).
                </li>
                <li>
                  Clicca sul pulsante in alto a sinistra <strong>"Get API Key"</strong> (Ottieni chiave API) e conferma la generazione.
                </li>
                <li>
                  Copia la chiave generata (inizia con <code className="bg-background px-1.5 py-0.5 rounded text-xs font-mono text-foreground">AIzaSy...</code>) e incollala nel pannello dell'app.
                </li>
              </ol>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <h3 className="font-bold text-foreground flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" /> Altre Chiavi, Servizi Specifici e Account Multipli
              </h3>
              <p className="text-muted-foreground leading-relaxed text-xs sm:text-sm">
                L'app supporta chiavi dedicate per singoli moduli (Storia, Riassunti, Mondo, Empori, Importazione PDF).
              </p>
              <div className="space-y-2 text-xs text-muted-foreground bg-background/50 p-3 rounded-xl border border-border/50">
                <p>
                  <strong>Sistema di Fallback:</strong> Se non inserisci chiavi specifiche per i singoli moduli, l'app userà automaticamente la Chiave Globale per tutto.
                </p>
                <p>
                  <strong>Account Google Multipli (Opzionale):</strong> Se desideri suddividere i carichi di lavoro o superare i limiti di chiamata gratuiti di un singolo account, <strong>puoi creare ulteriori chiavi API utilizzando altri account Google</strong> e associarle ai singoli servizi di IA. È un'opzione avanzata e del tutto facoltativa.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200">
                🔒 Le chiavi sono salvate esclusivamente in locale sul tuo dispositivo o database sicuro.
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 p-3 sm:px-6 sm:py-4 border-t bg-muted/20 flex flex-row items-center justify-between sm:justify-between sm:space-x-0 gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            {[1, 2, 3].map((s) => (
              <span
                key={s}
                className={cn(
                  'h-2 rounded-full transition-all',
                  step === s ? 'w-5 sm:w-6 bg-primary' : 'w-2 bg-muted-foreground/30'
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <Button variant="outline" size="sm" onClick={() => setStep(step - 1)} className="text-xs sm:text-sm h-9 px-3">
                <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Indietro
              </Button>
            )}
            {step < 3 ? (
              <Button size="sm" onClick={() => setStep(step + 1)} className="text-xs sm:text-sm h-9 px-3">
                Avanti <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button size="sm" className="bg-primary text-primary-foreground font-semibold text-xs sm:text-sm h-9 px-3" onClick={handleGoToSettings}>
                <Zap className="mr-1 h-3.5 w-3.5" /> Configura Subito
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
