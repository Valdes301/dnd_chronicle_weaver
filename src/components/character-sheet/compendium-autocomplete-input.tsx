'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CompendiumSuggestionBadgeVariant, CompendiumSuggestionItem } from '@/lib/compendium-search';
import { cn } from '@/lib/utils';

const BADGE_CLASSES: Record<CompendiumSuggestionBadgeVariant, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  sky: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  purple: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  stone: 'bg-stone-500/15 text-stone-300 border-stone-500/30',
};

interface CompendiumAutocompleteInputProps<T> {
  value: string;
  onValueChange: (val: string) => void;
  getSuggestions: (query: string) => CompendiumSuggestionItem<T>[];
  onSelectSuggestion: (item: CompendiumSuggestionItem<T>) => void;
  placeholder?: string;
  className?: string;
  wrapperClassName?: string;
  inputTitle?: string;
  autoFocus?: boolean;
  inline?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

export function CompendiumAutocompleteInput<T>({
  value,
  onValueChange,
  getSuggestions,
  onSelectSuggestion,
  placeholder,
  className,
  wrapperClassName,
  inputTitle,
  autoFocus,
  inline = false,
  onKeyDown,
}: CompendiumAutocompleteInputProps<T>) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openAbove: boolean;
  } | null>(null);

  const suggestions = isOpen ? getSuggestions(value) : [];

  const updatePosition = useCallback(() => {
    if (inline) return;
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < 220 && rect.top > spaceBelow;
    const minWidth = Math.max(rect.width, 240);
    const maxAllowedWidth = Math.max(200, window.innerWidth - 16);
    const width = Math.min(minWidth, maxAllowedWidth);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    setCoords({
      top: openAbove ? rect.top - 4 : rect.bottom + 4,
      left,
      width,
      openAbove,
    });
  }, [inline]);

  useEffect(() => {
    if (!isOpen || inline) return;
    updatePosition();
    const handleReflow = () => updatePosition();
    window.addEventListener('scroll', handleReflow, true);
    window.addEventListener('resize', handleReflow);
    return () => {
      window.removeEventListener('scroll', handleReflow, true);
      window.removeEventListener('resize', handleReflow);
    };
  }, [isOpen, inline, updatePosition, value]);

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    };
  }, []);

  const handleSelect = (item: CompendiumSuggestionItem<T>) => {
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    onSelectSuggestion(item);
    setIsOpen(false);
    setActiveIndex(0);
  };

  const dropdownList = (
    <div
      style={
        inline
          ? { pointerEvents: 'auto' }
          : coords
            ? {
                position: 'fixed',
                left: coords.left,
                width: coords.width,
                top: coords.openAbove ? undefined : coords.top,
                bottom: coords.openAbove ? window.innerHeight - coords.top : undefined,
                zIndex: 1000050,
                pointerEvents: 'auto',
              }
            : undefined
      }
      className={cn(
        'rounded-lg border border-amber-500/45 bg-stone-950/95 backdrop-blur-md shadow-2xl max-h-56 overflow-y-auto divide-y divide-stone-800/70',
        inline && 'mt-1.5 w-full relative z-20'
      )}
    >
      {suggestions.map((sug, idx) => {
        const badgeClass = BADGE_CLASSES[sug.badgeVariant || 'emerald'];
        return (
          <button
            key={sug.id}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleSelect(sug);
            }}
            onMouseEnter={() => setActiveIndex(idx)}
            className={cn(
              'w-full text-left px-2.5 py-2 transition-colors flex items-center justify-between gap-2 text-xs cursor-pointer',
              idx === activeIndex ? 'bg-amber-500/20' : 'hover:bg-amber-500/15'
            )}
          >
            <div className="min-w-0">
              <div className="font-semibold text-stone-100 truncate">
                {sug.title}
              </div>
              {sug.subtitle && (
                <div className="text-[10px] text-stone-400 truncate">
                  {sug.subtitle}
                </div>
              )}
            </div>
            {sug.badge && (
              <span
                className={cn(
                  'text-[9px] uppercase px-1.5 py-0.5 rounded border shrink-0 font-medium',
                  badgeClass
                )}
              >
                {sug.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={cn('relative flex-1 min-w-0', wrapperClassName)}>
      <input
        ref={inputRef}
        value={value}
        autoFocus={autoFocus}
        title={inputTitle}
        placeholder={placeholder}
        className={className}
        onFocus={() => {
          if (blurTimerRef.current) {
            clearTimeout(blurTimerRef.current);
            blurTimerRef.current = null;
          }
          setIsOpen(true);
          setActiveIndex(0);
          updatePosition();
        }}
        onBlur={() => {
          blurTimerRef.current = setTimeout(() => {
            setIsOpen(false);
          }, 280);
        }}
        onChange={(e) => {
          onValueChange(e.target.value);
          setIsOpen(true);
          setActiveIndex(0);
          updatePosition();
        }}
        onKeyDown={(e) => {
          if (isOpen && suggestions.length > 0) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((i) => (i + 1) % suggestions.length);
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
              return;
            }
            if (e.key === 'Enter') {
              const target = suggestions[activeIndex] || suggestions[0];
              if (target) {
                e.preventDefault();
                handleSelect(target);
                return;
              }
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setIsOpen(false);
              return;
            }
          }
          onKeyDown?.(e);
        }}
      />

      {isOpen &&
        suggestions.length > 0 &&
        (inline
          ? dropdownList
          : typeof document !== 'undefined' && coords !== null
            ? createPortal(dropdownList, document.body)
            : null)}
    </div>
  );
}
