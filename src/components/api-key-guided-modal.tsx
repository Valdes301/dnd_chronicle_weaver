'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { KeyRound, Sparkles, ShieldCheck, ArrowRight, ArrowLeft, ExternalLink, CheckCircle2, Zap } from 'lucide-react';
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
      <DialogContent className="sm:max-w-[620px] w-[95vw] rounded-2xl border-primary/30 bg-card/95 backdrop-blur-xl p-0 overflow-hidden shadow-2xl">
        <DialogHeader className="p-4 sm:p-6 pb-3 border-b bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/20 text-primary shrink-0">
              <KeyRound className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="font-headline text-lg sm:text-xl truncate">Guida Guidata: Sistema API Key Gemini</DialogTitle>
              <DialogDescription className="text-xs">
                Passo {step} di 3 — Configura l'intelligenza artificiale per la tua campagna
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-4 sm:p-6 space-y-4 max-h-[65vh] overflow-y-auto text-sm">
          {step === 1 && (
            <div className="space-y-3">
              <h3 className="font-bold text-foreground flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-primary shrink-0" /> Cos'è e quale chiave serve per iniziare?
              </h3>
              <p className="text-muted-foreground leading-relaxed text-xs sm:text-sm">
                <strong>Tessitore di Cronache</strong> sfrutta i modelli avanzati di intelligenza artificiale Google Gemini per generare storie, mondi, PNG, botteghe e per estrarre dati dai manuali PDF.
              </p>
              <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 text-xs space-y-2 text-foreground/90">
                <div className="font-bold flex items-center gap-1.5 text-primary">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> La Chiave Globale (Base) è sufficiente
                </div>
                <p>
                  Ti basta creare e inserire <strong>una sola chiave base</strong> (la Chiave Globale) nella sezione <em>Sistema → IA & Chiavi API</em> per sbloccare immediatamente <strong>tutte</strong> le funzionalità dell'app.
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

        <DialogFooter className="p-3 sm:p-6 pt-3 border-t bg-muted/20 flex flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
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
