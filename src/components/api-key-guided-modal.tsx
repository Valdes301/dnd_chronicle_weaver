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
      const shown = localStorage.getItem('dnd_api_key_tutorial_shown_v1');
      if (!shown) {
        setInternalOpen(true);
      }
    }
  }, [isControlled]);

  const handleClose = () => {
    setIsOpen(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('dnd_api_key_tutorial_shown_v1', 'true');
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
      <DialogContent className="sm:max-w-[600px] w-[95vw] rounded-2xl border-primary/30 bg-card/95 backdrop-blur-xl p-0 overflow-hidden shadow-2xl">
        <DialogHeader className="p-6 pb-3 border-b bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/20 text-primary">
              <KeyRound className="h-6 w-6" />
            </div>
            <div>
              <DialogTitle className="font-headline text-xl">Guida Guidata: Sistema API Key Gemini</DialogTitle>
              <DialogDescription className="text-xs">
                Passo {step} di 3 — Configura l'intelligenza artificiale per la tua campagna
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {step === 1 && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" /> Cos'è e a cosa serve la Chiave API?
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                <strong>Tessitore di Cronache</strong> utilizza i modelli avanzati Google Gemini per generare storie, descrizioni di mondi, botteghe, PNG, riassunti di sessione e per estrarre mostri e incantesimi dai PDF dei manuali.
              </p>
              <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 text-xs space-y-2 text-foreground/90">
                <div className="font-bold flex items-center gap-1.5 text-primary">
                  <CheckCircle2 className="h-4 w-4" /> La Chiave Globale (Base)
                </div>
                <p>
                  Ti basta configurare <strong>una sola chiave base</strong> (la Chiave Globale) nella sezione <em>Sistema → IA & Chiavi API</em> per sbloccare istantaneamente tutte le funzionalità di intelligenza artificiale dell'app.
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <ExternalLink className="h-4 w-4 text-sky-400" /> Come creare una Chiave API gratuita in 10 secondi
              </h3>
              <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground leading-relaxed">
                <li>
                  Visita il portale gratuito <a href="https://aistudio.google.com/" target="_blank" rel="noopener noreferrer" className="text-primary underline font-medium">Google AI Studio</a>.
                </li>
                <li>
                  Accedi con il tuo account Google (è gratuito e non richiede carta di credito per i livelli standard).
                </li>
                <li>
                  Clicca sul pulsante <strong>"Get API Key"</strong> (Ottieni chiave API) in alto a sinistra.
                </li>
                <li>
                  Copia la chiave generata (inizia solitamente con <code className="bg-background px-1.5 py-0.5 rounded text-xs font-mono text-foreground">AIzaSy...</code>) e incollala nel pannello dell'app.
                </li>
              </ol>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" /> Sistema di Rotazione, Fallback & Servizi Specifici
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                L'applicazione è dotata di un motore intelligente di gestione chiavi:
              </p>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li className="flex items-start gap-2">
                  <span className="text-primary font-bold">•</span>
                  <span><strong>Fallback Automatico:</strong> Se non imposti chiavi specifiche per i singoli moduli (es. Botteghe o Import), l'app utilizzerà automaticamente la Chiave Globale.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-primary font-bold">•</span>
                  <span><strong>Chiavi per Servizio:</strong> Puoi assegnare chiavi dedicate a singoli moduli (Storia, Riassunti, Mondo, Empori, Importazione) per distribuire le chiamate su più account e ottimizzare le quote.</span>
                </li>
              </ul>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200">
                🔒 Le chiavi sono salvate in modo sicuro sul tuo dispositivo o database locale. Nessun server esterno intercetta le tue credenziali.
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="p-4 sm:p-6 pt-3 border-t bg-muted/20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((s) => (
              <span
                key={s}
                className={cn(
                  'h-2 rounded-full transition-all',
                  step === s ? 'w-6 bg-primary' : 'w-2 bg-muted-foreground/30'
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <Button variant="outline" size="sm" onClick={() => setStep(step - 1)}>
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Indietro
              </Button>
            )}
            {step < 3 ? (
              <Button size="sm" onClick={() => setStep(step + 1)}>
                Avanti <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button size="sm" className="bg-primary text-primary-foreground font-semibold" onClick={handleGoToSettings}>
                <Zap className="mr-1.5 h-3.5 w-3.5" /> Configura Subito la Chiave API
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
