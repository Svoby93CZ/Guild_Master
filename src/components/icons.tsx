import React from 'react';
import { Bird, Crown, Flame, Ghost, Moon, Shield, Skull, User } from 'lucide-react';
import { Hero } from '../types';
import { cn } from '../lib/utils';

export const HERO_ICONS: Record<string, React.ElementType> = {
  user: User,
  ghost: Ghost,
  skull: Skull,
  crown: Crown,
  flame: Flame,
  bird: Bird,
  moon: Moon,
  shield: Shield
};

export const heroIcon = (key?: string): React.ElementType => (key && HERO_ICONS[key]) || User;

const STATUS_STYLES: Record<Hero['status'], string> = {
  idle: 'border-emerald-500/50 text-emerald-300',
  questing: 'border-indigo-400 text-indigo-300',
  dead: 'border-rose-500/60 text-rose-400'
};

export function HeroAvatar({ hero, size = 'md' }: { hero: Pick<Hero, 'icon' | 'status'>; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = heroIcon(hero.icon);
  const box = size === 'lg' ? 'w-16 h-16' : size === 'sm' ? 'w-9 h-9' : 'w-12 h-12';
  const icon = size === 'lg' ? 30 : size === 'sm' ? 16 : 22;
  return (
    <div className={cn('bg-slate-800 rounded-xl border-2 flex items-center justify-center shrink-0', box, STATUS_STYLES[hero.status])}>
      <Icon size={icon} />
    </div>
  );
}
