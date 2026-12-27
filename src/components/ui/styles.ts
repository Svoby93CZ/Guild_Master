/** Sdílené třídy tlačítek a štítků, ať všechna ovládání vypadají stejně. */
import { cn } from '../../lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'magic';
export type ButtonSize = 'xs' | 'sm' | 'md';

const BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-lg font-black uppercase tracking-wider transition-all ' +
  'cursor-pointer select-none disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 ' +
  'focus-visible:outline-offset-2 focus-visible:outline-amber-400';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_3px_0_#b45309] active:translate-y-[2px] ' +
    'active:shadow-none disabled:shadow-none disabled:active:translate-y-0 disabled:hover:bg-amber-500',
  secondary: 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 disabled:hover:bg-slate-800',
  danger: 'bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-500/40 disabled:hover:bg-rose-600/90',
  success: 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500/30 disabled:hover:bg-emerald-600',
  ghost: 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70',
  magic: 'bg-fuchsia-600/80 hover:bg-fuchsia-500 text-white border border-fuchsia-400/40 disabled:hover:bg-fuchsia-600/80'
};

const SIZES: Record<ButtonSize, string> = {
  xs: 'text-[10px] px-2 py-1 min-h-7',
  sm: 'text-[11px] px-3 py-1.5 min-h-8',
  md: 'text-xs px-4 py-2.5 min-h-10'
};

export const buttonClass = (variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra?: string) =>
  cn(BASE, VARIANTS[variant], SIZES[size], extra);

/** Přepínač v řadě (záložky, filtry). */
export const tabClass = (active: boolean, extra?: string) =>
  cn(
    'px-3 py-2 rounded-lg text-[11px] font-black uppercase tracking-widest transition-all cursor-pointer ' +
      'flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400',
    active ? 'bg-amber-500 text-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.35)]' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60',
    extra
  );

/** Barva podle šance na úspěch. */
export const chanceClass = (chance: number) =>
  chance >= 0.8 ? 'text-emerald-300' : chance >= 0.5 ? 'text-amber-300' : 'text-rose-300';

export const panelClass = 'gothic-panel rounded-xl border border-[#2a2420]';

export const sectionTitleClass = 'text-[11px] font-black uppercase text-slate-400 tracking-[0.2em]';
