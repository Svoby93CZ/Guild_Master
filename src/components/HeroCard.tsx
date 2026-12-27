import React, { useState } from 'react';
import { Check, Edit3, Eye, Heart, Repeat, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import { Hero } from '../types';
import { useGame } from './GameContext';
import { useFeedback } from './ui/Feedback';
import { HeroAvatar } from './icons';
import { ItemCard } from './SharedItemCard';
import QuestProgress from './QuestProgress';
import EquipPicker from './EquipPicker';
import { buttonClass } from './ui/styles';
import { cn } from '../lib/utils';
import { CLASS_PERKS, effectiveQuestDuration, healCost, heroPower, itemPower, levelProgressPercent, msUntilSafe, regenPerMs, survivesFailure, totalXpForLevel } from '../game/rules';
import { lookupQuest } from '../game/simulation';
import { isQuestOpen } from '../game/daily';
import { classLabel, KIND_LABELS, POTIONS } from '../data/labels';
import { formatDuration, formatNumber, heroWord, inflect, listNames } from '../game/text';
import { allowItemDrop, readItemDrag, startItemDrag } from '../hooks/useDragAndDrop';

interface Props {
  hero: Hero;
  onOpenDetail: (heroId: string) => void;
}

export default function HeroCard({ hero, onOpenDetail }: Props) {
  const game = useGame();
  const { gameState } = game;
  const { confirm } = useFeedback();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(hero.name);
  const [picker, setPicker] = useState<'weapon' | 'armor' | null>(null);

  const isQuesting = hero.status === 'questing';
  const isDead = hero.status === 'dead';
  const activeQuest = isQuesting ? lookupQuest(gameState, hero.activeQuestId) : undefined;
  const repeatQuest = lookupQuest(gameState, hero.repeatQuestId);
  const partners = (hero.partyIds ?? []).filter(id => id !== hero.id)
    .map(id => gameState.heroes.find(h => h.id === id)?.name)
    .filter(Boolean) as string[];

  const power = heroPower(hero);
  const perk = CLASS_PERKS[hero.heroClass];
  const affinity = KIND_LABELS[perk.affinity];
  const wounded = hero.currentHp < hero.maxHp;
  const hpPercent = Math.max(0, Math.min(100, (hero.currentHp / hero.maxHp) * 100));
  const safe = survivesFailure(hero);
  const restMs = msUntilSafe(hero);
  const fullMs = wounded ? (hero.maxHp - hero.currentHp) / regenPerMs(hero) : 0;
  const cost = healCost(hero);
  const healing = gameState.potions?.healing ?? 0;
  const strength = gameState.potions?.strength ?? 0;
  const repeatOpen = repeatQuest ? isQuestOpen(gameState, repeatQuest) : false;
  const canImprove = !isQuesting && gameState.inventory.some(item => {
    const current = hero.equipment[item.type];
    return !current || itemPower(item) > itemPower(current);
  });

  let status: { text: string; className: string };
  if (isDead) status = { text: inflect(hero.gender, 'Padl(a) na výpravě'), className: 'text-rose-300' };
  else if (isQuesting) status = { text: partners.length ? `Na výpravě s ${listNames(partners)}` : 'Na výpravě', className: 'text-indigo-300' };
  else if (hero.autoRepeat && repeatQuest && !repeatOpen) status = { text: 'Smlouva splněna – čeká na úkol', className: 'text-amber-300' };
  else if (hero.autoRepeat && repeatQuest && !safe) status = { text: `Odpočívá, vyrazí za ${formatDuration(restMs)}`, className: 'text-amber-300' };
  else if (wounded) status = { text: `Odpočívá · plné zdraví za ${formatDuration(fullMs)}`, className: 'text-emerald-300/80' };
  else status = { text: inflect(hero.gender, 'Připraven(a) v gildě'), className: 'text-emerald-300' };

  const cardClass = isDead ? 'bg-rose-950/30 border-rose-500/40'
    : isQuesting ? 'bg-indigo-950/40 border-indigo-500/60'
    : 'bg-emerald-950/20 border-emerald-600/30';

  const submitRename = () => {
    if (name.trim()) game.renameHero(hero.id, name.trim());
    setRenaming(false);
  };

  const dismiss = async () => {
    const ok = await confirm({
      title: hero.gender === 'f' ? 'Propustit hrdinku?' : 'Propustit hrdinu?',
      message: inflect(hero.gender, `${heroWord(hero.gender)} ${hero.name} (úroveň ${hero.level}) gildu opustí natrvalo. Výbava se vrátí do truhly.`),
      confirmLabel: 'Propustit',
      danger: true
    });
    if (ok) game.dismissHero(hero.id);
  };

  const onDropItem = (e: React.DragEvent, slot: 'weapon' | 'armor') => {
    e.preventDefault();
    const source = readItemDrag(e);
    if (source?.from !== 'inventory') return;
    const item = gameState.inventory.find(i => i.instanceId === source.itemId);
    if (item && item.type === slot) game.equipItem(hero.id, item.instanceId);
  };

  return (
    <article className={cn('border-2 p-3.5 rounded-xl relative shrink-0 flex flex-col gap-3', cardClass)}>
      {/* Hlavička */}
      <div className="flex items-center gap-3">
        <HeroAvatar hero={hero} />
        <div className="flex-1 min-w-0">
          {renaming ? (
            <form className="flex items-center gap-1" onSubmit={e => { e.preventDefault(); submitRename(); }}>
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') setRenaming(false); }}
                className="bg-slate-950 text-white border border-slate-700 rounded px-2 py-1 text-sm font-bold w-full min-w-0 focus:outline-none focus:border-amber-500"
                maxLength={16}
                autoFocus
                aria-label="Nové jméno"
              />
              <button type="submit" className="p-1.5 bg-emerald-600 hover:bg-emerald-500 rounded text-white cursor-pointer" aria-label="Uložit jméno"><Check size={12} /></button>
              <button type="button" onClick={() => setRenaming(false)} className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded text-slate-300 cursor-pointer" aria-label="Zrušit"><X size={12} /></button>
            </form>
          ) : (
            <div className="flex items-center gap-1 min-w-0">
              <button onClick={() => onOpenDetail(hero.id)} className="font-bold text-white truncate hover:text-amber-200 cursor-pointer text-left" title="Detail hrdiny">
                {hero.name}
              </button>
              {hero.elixir && <span title="Vypitý elixír síly: příští výprava +25 %">{POTIONS.strength.icon}</span>}
            </div>
          )}
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-0.5 truncate">
            {classLabel(hero.heroClass, hero.gender)} · Úroveň {hero.level}
            <span className={cn('ml-1.5 normal-case tracking-normal', affinity.className.split(' ')[0])} title={perk.perk}>
              {affinity.icon} {affinity.name} +25 %
            </span>
          </p>
        </div>
        <div className="flex items-center -mr-1">
          <button onClick={() => onOpenDetail(hero.id)} className="p-1.5 text-slate-400 hover:text-sky-300 cursor-pointer" title="Detail" aria-label="Detail hrdiny"><Eye size={14} /></button>
          <button onClick={() => { setName(hero.name); setRenaming(true); }} className="p-1.5 text-slate-400 hover:text-amber-300 cursor-pointer" title="Přejmenovat" aria-label="Přejmenovat"><Edit3 size={14} /></button>
          <button onClick={dismiss} disabled={isQuesting} className="p-1.5 text-slate-400 hover:text-rose-400 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer" title={isQuesting ? 'Hrdina na cestě odejít nemůže' : 'Propustit'} aria-label="Propustit"><Trash2 size={14} /></button>
        </div>
      </div>

      {/* Zdraví a zkušenosti */}
      <div className="flex flex-col gap-1.5">
        <div>
          <div className="flex justify-between text-[10px] font-bold uppercase mb-0.5">
            <span className="flex items-center gap-1 text-rose-300"><Heart size={10} /> {Math.floor(hero.currentHp)} / {hero.maxHp}</span>
            <span className="text-slate-400">⚔ {Math.round(power.attack)} · 🛡 {Math.round(power.defense)}</span>
          </div>
          <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-[width] duration-700', isDead ? 'bg-rose-900' : !safe ? 'bg-gradient-to-r from-rose-600 to-orange-500' : 'bg-gradient-to-r from-emerald-600 to-lime-400')}
              style={{ width: `${hpPercent}%` }}
            />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-[9px] uppercase font-bold mb-0.5 text-indigo-300/90">
            <span>XP {formatNumber(hero.xp)}</span>
            <span className="text-slate-500">{formatNumber(totalXpForLevel(hero.level + 1))}</span>
          </div>
          <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-400 rounded-full" style={{ width: `${levelProgressPercent(hero)}%` }} />
          </div>
        </div>
      </div>

      {/* Stav */}
      {activeQuest && hero.questStartTime != null ? (
        <QuestProgress
          startedAt={hero.questStartTime}
          durationMs={effectiveQuestDuration(activeQuest, gameState.upgrades)}
          label={activeQuest.name}
        />
      ) : (
        <p className={cn('text-[11px] font-semibold', status.className)}>{status.text}</p>
      )}
      {isQuesting && partners.length > 0 && <p className={cn('text-[10px] font-semibold -mt-2', status.className)}>{status.text}</p>}

      {/* Rychlé akce */}
      {!isQuesting && (wounded || isDead || canImprove || strength > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {(wounded || isDead) && (
            <button onClick={() => game.healHero(hero.id)} disabled={gameState.gold < cost} className={buttonClass('danger', 'xs')} title="Léčitel gildy vyléčí hrdinu do plna">
              {isDead ? 'Oživit' : 'Léčit'} {formatNumber(cost)} g
            </button>
          )}
          {wounded && !isDead && healing > 0 && (
            <button onClick={() => game.usePotion(hero.id, 'healing')} className={buttonClass('success', 'xs')} title={POTIONS.healing.description}>
              {POTIONS.healing.icon} Lektvar ({healing})
            </button>
          )}
          {!isDead && !hero.elixir && strength > 0 && (
            <button onClick={() => game.usePotion(hero.id, 'strength')} className={buttonClass('magic', 'xs')} title={POTIONS.strength.description}>
              {POTIONS.strength.icon} Elixír ({strength})
            </button>
          )}
          {canImprove && (
            <button onClick={() => game.equipBest(hero.id)} className={buttonClass('secondary', 'xs')} title="Nasadit nejsilnější zbraň a zbroj z truhly">
              <Wand2 size={11} /> Nejlepší výbava
            </button>
          )}
        </div>
      )}

      {/* Opakování */}
      <button
        onClick={() => game.toggleAutoRepeat(hero.id)}
        aria-pressed={hero.autoRepeat}
        title={hero.autoRepeat
          ? 'Po návratu se hrdina sám vydá na stejnou výpravu – jen když by případný neúspěch přežil.'
          : 'Zapnout automatické opakování poslední výpravy.'}
        className={cn(
          'w-full py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer flex items-center justify-center gap-1.5 min-h-8',
          hero.autoRepeat
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/50 hover:bg-emerald-500/25'
            : 'bg-slate-900/60 text-slate-500 border-slate-700 hover:text-slate-300 hover:border-slate-600'
        )}
      >
        <Repeat size={11} className="shrink-0" />
        <span className="truncate">
          {hero.autoRepeat ? (repeatQuest ? `Opakuje: ${repeatQuest.name}` : 'Opakuje příští výpravu') : 'Opakování vypnuto'}
        </span>
      </button>

      {/* Výbava */}
      <div className="grid grid-cols-2 gap-2">
        {(['weapon', 'armor'] as const).map(slot => {
          const item = hero.equipment[slot];
          return (
            <div
              key={slot}
              onDragOver={isQuesting ? undefined : allowItemDrop}
              onDrop={isQuesting ? undefined : e => onDropItem(e, slot)}
              className={cn('h-14 rounded-lg relative', isQuesting && 'opacity-60')}
            >
              {item ? (
                <>
                  <ItemCard
                    item={item}
                    draggable={!isQuesting}
                    onDragStart={e => startItemDrag(e, { from: 'hero', itemId: item.instanceId, heroId: hero.id, slot })}
                    onClick={isQuesting ? undefined : () => setPicker(slot)}
                  />
                  {!isQuesting && (
                    <button
                      onClick={() => game.unequipItem(hero.id, slot)}
                      className="absolute -top-1.5 -right-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-full p-1 shadow cursor-pointer"
                      title="Sundat do truhly"
                      aria-label={`Sundat ${item.name}`}
                    >
                      <X size={10} />
                    </button>
                  )}
                </>
              ) : (
                <button
                  onClick={() => setPicker(slot)}
                  disabled={isQuesting}
                  className="w-full h-full rounded-lg border-2 border-dashed border-slate-700 bg-slate-900/50 text-slate-500 hover:text-slate-300 hover:border-slate-500 text-[10px] uppercase tracking-widest font-black cursor-pointer disabled:cursor-default flex items-center justify-center gap-1"
                >
                  <Sparkles size={10} /> {slot === 'weapon' ? 'Zbraň' : 'Zbroj'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {picker && <EquipPicker hero={hero} slot={picker} onClose={() => setPicker(null)} />}
    </article>
  );
}
