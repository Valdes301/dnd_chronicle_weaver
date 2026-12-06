'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  CLASS_TEMPLATES,
  type ClassIconName,
  type ClassTemplate,
} from '@/lib/class-templates';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Eye,
  Flame,
  Heart,
  Leaf,
  Moon,
  Music,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Swords,
  User,
  Wand2,
  Wind,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function ClassTemplateIcon({
  iconName,
  className,
}: {
  iconName?: ClassIconName;
  className?: string;
}) {
  switch (iconName) {
    case 'flame':
      return <Flame className={cn('text-rose-400', className)} />;
    case 'music':
      return <Music className={cn('text-violet-400', className)} />;
    case 'sun':
      return <Sun className={cn('text-sky-400', className)} />;
    case 'leaf':
      return <Leaf className={cn('text-teal-400', className)} />;
    case 'swords':
      return <Swords className={cn('text-orange-400', className)} />;
    case 'eye':
      return <Eye className={cn('text-indigo-400', className)} />;
    case 'wand':
      return <Wand2 className={cn('text-blue-400', className)} />;
    case 'wind':
      return <Wind className={cn('text-cyan-400', className)} />;
    case 'sparkles':
      return <Sparkles className={cn('text-fuchsia-400', className)} />;
    case 'shield-check':
      return <ShieldCheck className={cn('text-yellow-400', className)} />;
    case 'moon':
      return <Moon className={cn('text-purple-400', className)} />;
    case 'shield':
      return <Shield className={cn('text-amber-400', className)} />;
    case 'compass':
    default:
      return <Compass className={cn('text-emerald-400', className)} />;
  }
}

const ACCENT_STYLES: Record<
  string,
  {
    cardSelected: string;
    cardHover: string;
    badge: string;
    iconBg: string;
    cta: string;
  }
> = {
  emerald: {
    cardSelected: 'border-emerald-500/80 bg-emerald-950/25 ring-2 ring-emerald-500/30',
    cardHover: 'hover:border-emerald-500/50',
    badge: 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300',
    iconBg: 'border-emerald-500/40 bg-emerald-950/50',
    cta: 'bg-emerald-600 hover:bg-emerald-500 text-white',
  },
  rose: {
    cardSelected: 'border-rose-500/80 bg-rose-950/25 ring-2 ring-rose-500/30',
    cardHover: 'hover:border-rose-500/50',
    badge: 'border-rose-500/40 bg-rose-950/60 text-rose-300',
    iconBg: 'border-rose-500/40 bg-rose-950/50',
    cta: 'bg-rose-600 hover:bg-rose-500 text-white',
  },
  amber: {
    cardSelected: 'border-amber-500/80 bg-amber-950/25 ring-2 ring-amber-500/30',
    cardHover: 'hover:border-amber-500/50',
    badge: 'border-amber-500/40 bg-amber-950/60 text-amber-300',
    iconBg: 'border-amber-500/40 bg-amber-950/50',
    cta: 'bg-amber-600 hover:bg-amber-500 text-white',
  },
  violet: {
    cardSelected: 'border-violet-500/80 bg-violet-950/25 ring-2 ring-violet-500/30',
    cardHover: 'hover:border-violet-500/50',
    badge: 'border-violet-500/40 bg-violet-950/60 text-violet-300',
    iconBg: 'border-violet-500/40 bg-violet-950/50',
    cta: 'bg-violet-600 hover:bg-violet-500 text-white',
  },
  sky: {
    cardSelected: 'border-sky-500/80 bg-sky-950/25 ring-2 ring-sky-500/30',
    cardHover: 'hover:border-sky-500/50',
    badge: 'border-sky-500/40 bg-sky-950/60 text-sky-300',
    iconBg: 'border-sky-500/40 bg-sky-950/50',
    cta: 'bg-sky-600 hover:bg-sky-500 text-white',
  },
  teal: {
    cardSelected: 'border-teal-500/80 bg-teal-950/25 ring-2 ring-teal-500/30',
    cardHover: 'hover:border-teal-500/50',
    badge: 'border-teal-500/40 bg-teal-950/60 text-teal-300',
    iconBg: 'border-teal-500/40 bg-teal-950/50',
    cta: 'bg-teal-600 hover:bg-teal-500 text-white',
  },
  orange: {
    cardSelected: 'border-orange-500/80 bg-orange-950/25 ring-2 ring-orange-500/30',
    cardHover: 'hover:border-orange-500/50',
    badge: 'border-orange-500/40 bg-orange-950/60 text-orange-300',
    iconBg: 'border-orange-500/40 bg-orange-950/50',
    cta: 'bg-orange-600 hover:bg-orange-500 text-white',
  },
  indigo: {
    cardSelected: 'border-indigo-500/80 bg-indigo-950/25 ring-2 ring-indigo-500/30',
    cardHover: 'hover:border-indigo-500/50',
    badge: 'border-indigo-500/40 bg-indigo-950/60 text-indigo-300',
    iconBg: 'border-indigo-500/40 bg-indigo-950/50',
    cta: 'bg-indigo-600 hover:bg-indigo-500 text-white',
  },
  blue: {
    cardSelected: 'border-blue-500/80 bg-blue-950/25 ring-2 ring-blue-500/30',
    cardHover: 'hover:border-blue-500/50',
    badge: 'border-blue-500/40 bg-blue-950/60 text-blue-300',
    iconBg: 'border-blue-500/40 bg-blue-950/50',
    cta: 'bg-blue-600 hover:bg-blue-500 text-white',
  },
  cyan: {
    cardSelected: 'border-cyan-500/80 bg-cyan-950/25 ring-2 ring-cyan-500/30',
    cardHover: 'hover:border-cyan-500/50',
    badge: 'border-cyan-500/40 bg-cyan-950/60 text-cyan-300',
    iconBg: 'border-cyan-500/40 bg-cyan-950/50',
    cta: 'bg-cyan-600 hover:bg-cyan-500 text-white',
  },
  yellow: {
    cardSelected: 'border-yellow-500/80 bg-yellow-950/25 ring-2 ring-yellow-500/30',
    cardHover: 'hover:border-yellow-500/50',
    badge: 'border-yellow-500/40 bg-yellow-950/60 text-yellow-300',
    iconBg: 'border-yellow-500/40 bg-yellow-950/50',
    cta: 'bg-yellow-600 hover:bg-yellow-500 text-slate-950',
  },
  fuchsia: {
    cardSelected: 'border-fuchsia-500/80 bg-fuchsia-950/25 ring-2 ring-fuchsia-500/30',
    cardHover: 'hover:border-fuchsia-500/50',
    badge: 'border-fuchsia-500/40 bg-fuchsia-950/60 text-fuchsia-300',
    iconBg: 'border-fuchsia-500/40 bg-fuchsia-950/50',
    cta: 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white',
  },
  purple: {
    cardSelected: 'border-purple-500/80 bg-purple-950/25 ring-2 ring-purple-500/30',
    cardHover: 'hover:border-purple-500/50',
    badge: 'border-purple-500/40 bg-purple-950/60 text-purple-300',
    iconBg: 'border-purple-500/40 bg-purple-950/50',
    cta: 'bg-purple-600 hover:bg-purple-500 text-white',
  },
};

export function ClassSelectionScreen({
  initialName = '',
  initialTemplateId,
  onSelectClass,
  onCancel,
}: {
  initialName?: string;
  initialTemplateId?: string;
  onSelectClass: (template: ClassTemplate, characterName: string) => void;
  onCancel?: () => void;
}) {
  const [characterName, setCharacterName] = useState(initialName);
  const [hoveredOrSelectedId, setHoveredOrSelectedId] = useState<string>(
    initialTemplateId || CLASS_TEMPLATES[0].id
  );

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4 sm:space-y-5" style={{ overflowAnchor: 'none' }}>
      <div className="rounded-xl border border-border/80 bg-card/85 backdrop-blur-md p-3.5 sm:p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Swords className="h-5 w-5 text-primary shrink-0" />
              <h2 className="font-headline text-lg sm:text-2xl font-bold text-foreground">
                Scegli la Classe del Personaggio
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Seleziona la classe per generare automaticamente la scheda con Dado Vita, Tiri Salvezza, competenze di classe e privilegi ufficiali collegati al manuale. L&apos;equipaggiamento parte vuoto alla prima apertura.
            </p>
          </div>
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancel}
              className="h-8 px-2.5 text-xs gap-1.5 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Indietro</span>
            </Button>
          )}
        </div>

        <div className="rounded-lg border border-primary/25 bg-background/60 p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-primary shrink-0">
            <User className="h-3.5 w-3.5" />
            <span>Nome Personaggio (opzionale ora):</span>
          </label>
          <input
            type="text"
            value={characterName}
            onChange={(e) => setCharacterName(e.target.value)}
            placeholder="Es. Kaelen, Thorin, Lyra..."
            className="flex-1 h-8 rounded-md border border-border bg-background/80 px-2.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 items-stretch">
        {CLASS_TEMPLATES.map((tpl) => {
          const styles = ACCENT_STYLES[tpl.accentColor] || ACCENT_STYLES.amber;
          const isSelected = hoveredOrSelectedId === tpl.id;
          return (
            <div
              key={tpl.id}
              onClick={() => setHoveredOrSelectedId(tpl.id)}
              className={cn(
                'rounded-xl border bg-card/80 backdrop-blur-md p-4 shadow-lg flex flex-col justify-between gap-3.5 transition-all cursor-pointer',
                isSelected ? styles.cardSelected : cn('border-border/80', styles.cardHover)
              )}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={cn(
                        'h-10 w-10 rounded-lg border flex items-center justify-center shrink-0',
                        styles.iconBg
                      )}
                    >
                      <ClassTemplateIcon iconName={tpl.iconName} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-headline text-base sm:text-lg font-bold text-foreground leading-tight truncate">
                        {tpl.label}
                      </h3>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Stat. chiave: <strong className="text-foreground">{tpl.primaryStats}</strong>
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-mono font-bold shrink-0',
                      styles.badge
                    )}
                  >
                    <Heart className="h-3 w-3" />
                    {tpl.hitDie}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  {tpl.description}
                </p>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="rounded-md border border-border/60 bg-background/50 px-2 py-1">
                    <span className="block text-[9px] uppercase text-muted-foreground font-semibold">
                      Tiri Salvezza
                    </span>
                    <span className="font-bold text-foreground">{tpl.savingThrowsLabel}</span>
                  </div>
                  <div className="rounded-md border border-border/60 bg-background/50 px-2 py-1">
                    <span className="block text-[9px] uppercase text-muted-foreground font-semibold">
                      Magia
                    </span>
                    <span className="font-bold text-foreground">
                      {tpl.isSpellcaster ? tpl.spellcastingAbility : 'Marziale'}
                    </span>
                  </div>
                  <div className="col-span-2 rounded-md border border-border/60 bg-background/50 px-2 py-1">
                    <span className="block text-[9px] uppercase text-muted-foreground font-semibold">
                      Armature & Scudi
                    </span>
                    <span className="font-medium text-foreground/90">{tpl.armorSummary}</span>
                  </div>
                </div>

                <ul className="space-y-1 text-[11px] text-foreground/90 pt-1 border-t border-border/50">
                  {tpl.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <Check className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectClass(tpl, characterName.trim());
                }}
                className={cn('w-full h-9 text-xs font-bold gap-1.5 shadow', styles.cta)}
              >
                <span>Apri Scheda {tpl.label}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
