'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Check, Copy, Download, FileCode2, Terminal } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  DOCKER_COMPOSE_IMAGE,
  DOCKER_COMPOSE_UPDATE_CMD,
  DOCKER_COMPOSE_YAML,
} from '@/lib/docker-compose-template';

export function DockerComposeBackupCard() {
  const { toast } = useToast();
  const [copiedYaml, setCopiedYaml] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const copyText = async (text: string, kind: 'yaml' | 'cmd') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'yaml') {
        setCopiedYaml(true);
        setTimeout(() => setCopiedYaml(false), 2000);
        toast({
          title: 'Docker Compose copiato',
          description: 'Incollalo nel tuo file docker-compose.yml e inserisci la tua chiave in GEMINI_API_KEY_MASTER.',
        });
      } else {
        setCopiedCmd(true);
        setTimeout(() => setCopiedCmd(false), 2000);
        toast({
          title: 'Comando copiato',
          description: DOCKER_COMPOSE_UPDATE_CMD,
        });
      }
    } catch {
      toast({
        variant: 'destructive',
        title: 'Copia non riuscita',
        description: 'Seleziona il testo manualmente oppure usa il pulsante Scarica.',
      });
    }
  };

  const handleDownloadYaml = () => {
    try {
      const blob = new Blob([DOCKER_COMPOSE_YAML], { type: 'text/yaml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'docker-compose.yml';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: 'File scaricato',
        description: 'Salvato come docker-compose.yml. Ricorda di sostituire il segnaposto di GEMINI_API_KEY_MASTER.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Errore download',
        description: 'Impossibile scaricare docker-compose.yml su questo dispositivo.',
      });
    }
  };

  return (
    <Card className="bg-card/75 border-sky-500/30">
      <CardHeader className="p-4 sm:p-5 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-headline flex items-center gap-2 text-sky-200">
            <FileCode2 className="h-5 w-5 text-sky-400 shrink-0" />
            <span>Docker Compose (Backup YAML)</span>
          </CardTitle>
          <span className="text-[11px] font-mono text-sky-300/90 break-all">
            {DOCKER_COMPOSE_IMAGE}
          </span>
        </div>
        <CardDescription className="text-xs leading-relaxed">
          Copia di sicurezza sempre disponibile anche offline sull&apos;App Android: usa la chiave base <code className="text-sky-300 font-mono">GEMINI_API_KEY_MASTER</code> direttamente nell&apos;environment del container (senza file <code className="text-sky-300 font-mono">.env</code>). Per sicurezza lo YAML contiene solo un segnaposto al posto della tua chiave reale.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 pt-0 space-y-3">
        <pre className="w-full max-h-64 overflow-auto rounded-lg bg-stone-950/90 border border-stone-800 p-3 text-[11px] leading-relaxed font-mono text-stone-200 select-text whitespace-pre">
          {DOCKER_COMPOSE_YAML}
        </pre>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={() => void copyText(DOCKER_COMPOSE_YAML, 'yaml')}
            className="flex-1 min-w-[140px] h-9 text-xs font-semibold gap-1.5 bg-sky-600 hover:bg-sky-500 text-white"
          >
            {copiedYaml ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedYaml ? 'YAML Copiato' : 'Copia YAML'}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadYaml}
            className="flex-1 min-w-[160px] h-9 text-xs font-semibold gap-1.5"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            <span>Scarica docker-compose.yml</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-900/70 border border-stone-800 px-3 py-2 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="text-muted-foreground shrink-0">Installa / aggiorna:</span>
            <code className="font-mono text-amber-200 break-all">{DOCKER_COMPOSE_UPDATE_CMD}</code>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void copyText(DOCKER_COMPOSE_UPDATE_CMD, 'cmd')}
            className="h-7 px-2 text-[11px] gap-1 text-stone-300 hover:text-amber-200 shrink-0"
          >
            {copiedCmd ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            <span>{copiedCmd ? 'Copiato' : 'Copia'}</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
