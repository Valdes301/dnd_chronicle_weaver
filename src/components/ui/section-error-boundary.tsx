'use client';

import React, { Component, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
  sectionTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class SectionErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error(`[SectionErrorBoundary] Errore nella sezione "${this.props.sectionTitle || 'Sconosciuta'}":`, error, errorInfo);
  }

  private handleRetry = () => {
    const isChunkError = this.state.error?.name === 'ChunkLoadError' || 
                         this.state.error?.message?.includes('Loading chunk') || 
                         this.state.error?.message?.includes('ChunkLoadError') ||
                         this.state.error?.message?.includes('Unexpected token') ||
                         this.state.error?.message?.includes('Invalid or unexpected token');
    
    if (isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }

    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  public render() {
    if (this.state.hasError) {
      const isChunkError = this.state.error?.name === 'ChunkLoadError' || 
                           this.state.error?.message?.includes('Loading chunk') || 
                           this.state.error?.message?.includes('ChunkLoadError') ||
                           this.state.error?.message?.includes('Unexpected token') ||
                           this.state.error?.message?.includes('Invalid or unexpected token');

      return (
        <div className="flex flex-col items-center justify-center p-8 m-4 rounded-xl border border-amber-900/50 bg-stone-900/90 text-amber-100 shadow-2xl backdrop-blur-sm max-w-2xl mx-auto my-12">
          <div className="p-4 rounded-full bg-amber-950/80 border border-amber-800/60 mb-4 text-amber-400 animate-pulse">
            <AlertTriangle className="h-10 w-10" />
          </div>

          <h3 className="text-xl font-headline font-bold text-amber-200 mb-2 text-center">
            {isChunkError ? 'Aggiornamento Applicazione Disponibile' : `Qualcosa è andato storto nella sezione: ${this.props.sectionTitle || 'Attuale'}`}
          </h3>

          <p className="text-sm text-stone-300 text-center mb-4 max-w-md">
            {isChunkError 
              ? 'I moduli dell\'applicazione sono stati aggiornati sul server. Ricarica la pagina per sincronizzare l\'ultima versione.'
              : 'Si è verificato un errore imprevisto durante il rendering di questa sezione. Le altre funzionalità dell\'applicazione rimangono attive e sicure.'}
          </p>

          {this.state.error?.message && (
            <div className="w-full bg-black/40 p-3 rounded-lg border border-stone-800 text-xs font-mono text-red-300/90 mb-6 overflow-x-auto max-h-32">
              {this.state.error.message}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              onClick={this.handleRetry}
              variant="default"
              className="bg-amber-700 hover:bg-amber-600 text-stone-950 font-semibold gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              {isChunkError ? 'Ricarica Pagina (Sincronizza Moduli)' : 'Ricarica Sezione'}
            </Button>
            <Button
              onClick={() => {
                if (typeof window !== 'undefined') {
                  const url = new URL(window.location.href);
                  url.searchParams.set('view', 'dashboard');
                  window.location.href = url.toString();
                }
              }}
              variant="outline"
              className="border-amber-800/60 text-amber-200 hover:bg-amber-950/50 gap-2"
            >
              <LayoutDashboard className="h-4 w-4" />
              Torna alla Dashboard
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
