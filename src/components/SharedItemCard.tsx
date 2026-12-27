import React, { ReactNode } from 'react';
import { Shield, Sword } from 'lucide-react';
import { InventoryItem } from '../types';
import { cn } from '../lib/utils';
import { enhancementOf, itemStats, itemValue } from '../game/rules';
import { RARITY_LABELS } from '../data/labels';

export const RarityClasses: Record<InventoryItem['rarity'], string> = {
  common: 'bg-slate-800 border-2 border-slate-700 text-slate-300',
  uncommon: 'bg-slate-800 border-2 border-emerald-500/50 ring-2 ring-emerald-500/10 shadow-[inset_0_0_12px_rgba(16,185,129,0.1)] text-emerald-300',
  rare: 'bg-slate-800 border-2 border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.3)] text-blue-300',
  epic: 'bg-slate-800 border-2 border-purple-500/50 ring-2 ring-purple-500/10 shadow-[inset_0_0_12px_rgba(168,85,247,0.1)] text-purple-300',
  legendary: 'bg-slate-800 border-2 border-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.2)] text-amber-300'
};

export const RarityText: Record<InventoryItem['rarity'], string> = {
  common: 'text-slate-300',
  uncommon: 'text-emerald-300',
  rare: 'text-blue-300',
  epic: 'text-purple-300',
  legendary: 'text-amber-300'
};

/** Popisek předmětu do bublinky: statistiky včetně vylepšení. */
export const itemTooltip = (item: InventoryItem): string => {
  const { attack, defense } = itemStats(item);
  const parts = [
    item.name + (enhancementOf(item) > 0 ? ` +${enhancementOf(item)}` : ''),
    `${RARITY_LABELS[item.rarity]}${item.itemLevel ? ` · úroveň ${item.itemLevel}` : ''}`,
    `Útok: ${attack} · Obrana: ${defense}`,
    `Cena: ${itemValue(item)} zlata`
  ];
  return parts.join('\n');
};

interface Props {
  item: InventoryItem;
  onClick?: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  selected?: boolean;
  badge?: ReactNode;
  className?: string;
}

export function ItemCard({ item, onClick, draggable = false, onDragStart, selected, badge, className }: Props) {
  const { attack, defense } = itemStats(item);
  const enhancement = enhancementOf(item);
  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      className={cn(
        'p-2 rounded-lg flex flex-col justify-center select-none w-full h-full min-h-[3.5rem] transition-all relative',
        RarityClasses[item.rarity],
        onClick && 'cursor-pointer hover:brightness-125',
        draggable && 'cursor-grab active:cursor-grabbing',
        selected && 'outline-2 outline-amber-400 outline-offset-1',
        className
      )}
      title={itemTooltip(item)}
    >
      <div className="flex items-start gap-1 min-w-0">
        <span className="font-bold truncate text-[11px] uppercase tracking-wider flex-1 min-w-0">{item.name}</span>
        {enhancement > 0 && <span className="text-[10px] font-black text-amber-300 shrink-0">+{enhancement}</span>}
      </div>
      <div className="flex gap-2 mt-1 text-[10px] font-bold items-center">
        {attack !== 0 && <span className="flex items-center gap-0.5"><Sword size={10} /> {attack}</span>}
        {defense !== 0 && <span className="flex items-center gap-0.5"><Shield size={10} /> {defense}</span>}
        {item.itemLevel && <span className="ml-auto text-slate-400 font-mono">úr.{item.itemLevel}</span>}
      </div>
      {badge}
    </div>
  );
}

export default ItemCard;
