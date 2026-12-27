import React, { useMemo, useState } from 'react';
import { ArrowUp, Backpack, Coins, FlaskConical, Hammer, PackageOpen, Shield, Sword, TrendingUp } from 'lucide-react';
import { InventoryItem, ItemRarity } from '../types';
import { useGame } from './GameContext';
import { useFeedback } from './ui/Feedback';
import Modal from './ui/Modal';
import { ItemCard, RarityText } from './SharedItemCard';
import { HeroAvatar } from './icons';
import { buttonClass, panelClass, sectionTitleClass, tabClass } from './ui/styles';
import { cn } from '../lib/utils';
import { allowItemDrop, readItemDrag, startItemDrag } from '../hooks/useDragAndDrop';
import { surplusItems } from '../game/actions';
import { INVENTORY_LIMIT, itemPower, itemValue, enhancementOf } from '../game/rules';
import { MATERIALS, MATERIAL_KEYS, POTIONS, RARITIES, RARITY_LABELS, RARITY_WEIGHT, classLabel } from '../data/labels';
import { formatNumber } from '../game/text';
import { PotionId } from '../types';

type TypeFilter = 'all' | 'weapon' | 'armor';
type SortKey = 'power' | 'value' | 'rarity' | 'newest';

const SORTS: Record<SortKey, { label: string; compare: (a: InventoryItem, b: InventoryItem) => number }> = {
  power: { label: 'Síla', compare: (a, b) => itemPower(b) - itemPower(a) },
  value: { label: 'Cena', compare: (a, b) => itemValue(b) - itemValue(a) },
  rarity: { label: 'Rarita', compare: (a, b) => RARITY_WEIGHT[b.rarity] - RARITY_WEIGHT[a.rarity] || itemPower(b) - itemPower(a) },
  newest: { label: 'Nové', compare: () => 0 }
};

function ItemActions({ item, onClose, onEnhance }: { item: InventoryItem; onClose: () => void; onEnhance: (itemId: string) => void }) {
  const { gameState, equipItem, sellItems } = useGame();
  const candidates = gameState.heroes
    .map(hero => {
      const current = hero.equipment[item.type];
      return { hero, current, delta: Math.round(itemPower(item) - (current ? itemPower(current) : 0)) };
    })
    .sort((a, b) => b.delta - a.delta);

  return (
    <Modal
      title={item.name + (enhancementOf(item) > 0 ? ` +${enhancementOf(item)}` : '')}
      subtitle={<span className={RarityText[item.rarity]}>{RARITY_LABELS[item.rarity]}{item.itemLevel ? ` · úroveň ${item.itemLevel}` : ''} · {item.type === 'weapon' ? 'zbraň' : 'zbroj'}</span>}
      icon={item.type === 'weapon' ? <Sword className="text-rose-300" /> : <Shield className="text-sky-300" />}
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => { onEnhance(item.instanceId); onClose(); }} className={buttonClass('secondary', 'md')}>
            <TrendingUp size={14} /> Vylepšit
          </button>
          <button onClick={() => { sellItems([item.instanceId]); onClose(); }} className={buttonClass('danger', 'md')}>
            <Coins size={14} /> Prodat za {formatNumber(itemValue(item))} g
          </button>
        </div>
      }
    >
      <div className="w-full max-w-xs mx-auto mb-4"><ItemCard item={item} /></div>
      <h3 className={cn(sectionTitleClass, 'mb-2')}>Nasadit hrdinovi</h3>
      <ul className="flex flex-col gap-2">
        {candidates.map(({ hero, current, delta }) => {
          const busy = hero.status === 'questing';
          return (
            <li key={hero.id}>
              <button
                disabled={busy}
                onClick={() => { equipItem(hero.id, item.instanceId); onClose(); }}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl border bg-slate-900/50 border-slate-800 hover:border-amber-500/50 text-left cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <HeroAvatar hero={hero} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-white truncate">{hero.name}</div>
                  <div className="text-[10px] uppercase font-bold text-slate-500 truncate">
                    {classLabel(hero.heroClass, hero.gender)} · nyní {current ? current.name : 'nic'}{busy ? ' · na výpravě' : ''}
                  </div>
                </div>
                <span className={cn('text-xs font-black font-mono', delta > 0 ? 'text-emerald-300' : delta < 0 ? 'text-rose-300' : 'text-slate-500')}>
                  {delta > 0 ? `+${delta}` : delta}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

function Equipment({ onEnhance }: { onEnhance: (itemId: string) => void }) {
  const { gameState, sellItems, unequipItem } = useGame();
  const { confirm } = useFeedback();
  const [type, setType] = useState<TypeFilter>('all');
  const [sort, setSort] = useState<SortKey>('power');
  const [rarity, setRarity] = useState<ItemRarity | 'all'>('all');
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);

  const items = useMemo(() => {
    const list = gameState.inventory.filter(i => (type === 'all' || i.type === type) && (rarity === 'all' || i.rarity === rarity));
    // Truhla je řazená od nejstarších, „nové“ tedy obráceně.
    return sort === 'newest' ? [...list].reverse() : [...list].sort(SORTS[sort].compare);
  }, [gameState.inventory, type, rarity, sort]);

  const useless = useMemo(() => surplusItems(gameState.inventory, gameState.heroes), [gameState.inventory, gameState.heroes]);
  const uselessValue = useless.reduce((sum, i) => sum + itemValue(i), 0);
  const openItem = gameState.inventory.find(i => i.instanceId === openItemId) ?? null;

  const sellUseless = async () => {
    const ok = await confirm({
      title: 'Prodat nepotřebné předměty?',
      message: `Prodá se ${useless.length} předmětů, na které už žádný hrdina nezbude – každý si nechá to nejlepší, co má nebo co leží v truhle. Vylepšené předměty zůstávají. Dostanete ${formatNumber(uselessValue)} zlata.`,
      confirmLabel: `Prodat (${formatNumber(uselessValue)} g)`
    });
    if (ok) sellItems(useless.map(i => i.instanceId));
  };

  const sellFiltered = async () => {
    const value = items.reduce((sum, i) => sum + itemValue(i), 0);
    const ok = await confirm({
      title: 'Prodat vyfiltrované předměty?',
      message: `Prodá se všech ${items.length} právě zobrazených předmětů za ${formatNumber(value)} zlata.`,
      confirmLabel: `Prodat (${formatNumber(value)} g)`,
      danger: true
    });
    if (ok) sellItems(items.map(i => i.instanceId));
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropActive(false);
    const source = readItemDrag(e);
    if (source?.from === 'hero') unequipItem(source.heroId, source.slot);
  };

  return (
    <div
      className={cn('flex flex-col gap-3 min-h-full rounded-xl transition-colors', dropActive && 'bg-emerald-950/20 outline-2 outline-dashed outline-emerald-500/50')}
      onDragOver={e => { allowItemDrop(e); setDropActive(true); }}
      onDragLeave={() => setDropActive(false)}
      onDrop={onDrop}
    >
      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex gap-1 bg-slate-950/50 p-1 rounded-lg border border-slate-800">
          <button onClick={() => setType('all')} className={tabClass(type === 'all', 'py-1')}>Vše</button>
          <button onClick={() => setType('weapon')} className={tabClass(type === 'weapon', 'py-1')}><Sword size={12} /> Zbraně</button>
          <button onClick={() => setType('armor')} className={tabClass(type === 'armor', 'py-1')}><Shield size={12} /> Zbroje</button>
        </div>
        <select
          value={rarity}
          onChange={e => setRarity(e.target.value as ItemRarity | 'all')}
          className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-200"
          aria-label="Rarita"
        >
          <option value="all">Všechny rarity</option>
          {RARITIES.map(r => <option key={r} value={r}>{RARITY_LABELS[r]}</option>)}
        </select>
        <select
          value={sort}
          onChange={e => setSort(e.target.value as SortKey)}
          className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-200"
          aria-label="Řazení"
        >
          {(Object.keys(SORTS) as SortKey[]).map(k => <option key={k} value={k}>Řadit: {SORTS[k].label}</option>)}
        </select>
      </div>

      {gameState.inventory.length >= INVENTORY_LIMIT && (
        <p className="text-[11px] text-amber-200 bg-amber-950/30 border border-amber-500/30 rounded-lg px-3 py-2">
          🎒 Truhla je plná ({INVENTORY_LIMIT} předmětů). Nová kořist teď vytlačí nejlevnější nevylepšený předmět – ten se sám prodá.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button onClick={sellUseless} disabled={useless.length === 0} className={buttonClass('secondary', 'sm')}>
          <Coins size={12} className="text-amber-300" /> Prodat nepotřebné ({useless.length})
        </button>
        {(type !== 'all' || rarity !== 'all') && items.length > 0 && (
          <button onClick={sellFiltered} className={buttonClass('ghost', 'sm')}>Prodat zobrazené ({items.length})</button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-500 py-12 text-center">
          <PackageOpen size={28} />
          <p className="text-sm">{gameState.inventory.length === 0 ? 'Truhla je prázdná. Kořist z výprav a výrobky kovárny se objeví tady.' : 'Filtru neodpovídá žádný předmět.'}</p>
          <p className="text-[11px]">Sem jde přetáhnout výbavu hrdiny a sundat ji.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-5 gap-2">
          {items.map(item => {
            const better = gameState.heroes.filter(h => {
              const current = h.equipment[item.type];
              return !current || itemPower(item) > itemPower(current);
            });
            return (
              <ItemCard
                key={item.instanceId}
                item={item}
                draggable
                onDragStart={e => startItemDrag(e, { from: 'inventory', itemId: item.instanceId })}
                onClick={() => setOpenItemId(item.instanceId)}
                badge={better.length > 0 ? (
                  <span className="text-[9px] font-black text-emerald-300 mt-0.5 flex items-center gap-0.5 truncate">
                    <ArrowUp size={9} /> {better.length === 1 ? better[0].name : `${better.length} hrdinové`}
                  </span>
                ) : undefined}
              />
            );
          })}
        </div>
      )}

      {openItem && <ItemActions item={openItem} onClose={() => setOpenItemId(null)} onEnhance={onEnhance} />}
    </div>
  );
}

function Supplies({ onOpenForge }: { onOpenForge: (tab: 'materials' | 'alchemy') => void }) {
  const { gameState } = useGame();
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className={cn(sectionTitleClass, 'mb-2')}>Lektvary</h3>
        <div className="grid grid-cols-1 @xl:grid-cols-2 gap-2">
          {(Object.keys(POTIONS) as PotionId[]).map(id => (
            <div key={id} className="gothic-card rounded-xl p-3 flex items-center gap-3">
              <span className="text-2xl">{POTIONS[id].icon}</span>
              <div className="flex-1 min-w-0">
                <div className="font-black text-sm text-white">{POTIONS[id].name}</div>
                <div className="text-[11px] text-slate-400 leading-snug">{POTIONS[id].description}</div>
              </div>
              <span className="text-xl font-black font-mono text-emerald-300">{gameState.potions?.[id] ?? 0}</span>
            </div>
          ))}
        </div>
        <button onClick={() => onOpenForge('alchemy')} className={buttonClass('ghost', 'sm', 'mt-2')}><FlaskConical size={12} /> Uvařit v alchymii</button>
      </div>
      <div>
        <h3 className={cn(sectionTitleClass, 'mb-2')}>Suroviny a polotovary</h3>
        <div className="grid grid-cols-1 @xl:grid-cols-2 gap-2">
          {MATERIAL_KEYS.map(key => (
            <div key={key} className="gothic-card rounded-xl p-3 flex items-center gap-3">
              <span className="text-2xl">{MATERIALS[key].icon}</span>
              <div className="flex-1 min-w-0">
                <div className="font-black text-sm text-white">{MATERIALS[key].name}</div>
                <div className="text-[11px] text-slate-400 leading-snug">{MATERIALS[key].description}</div>
              </div>
              <span className="text-xl font-black font-mono text-sky-300">{formatNumber(gameState.materialsInventory[key])}</span>
            </div>
          ))}
        </div>
        <button onClick={() => onOpenForge('materials')} className={buttonClass('ghost', 'sm', 'mt-2')}><Hammer size={12} /> Zpracovat v kovárně</button>
      </div>
    </div>
  );
}

interface Props {
  onEnhance: (itemId: string) => void;
  onOpenForge: (tab: 'materials' | 'alchemy') => void;
}

export default function GuildInventory({ onEnhance, onOpenForge }: Props) {
  const { gameState } = useGame();
  const [view, setView] = useState<'equipment' | 'supplies'>('equipment');
  return (
    <section className={cn(panelClass, 'flex-1 flex flex-col min-h-0')}>
      <div className="p-3 border-b border-slate-800/80 shrink-0 flex flex-wrap items-center gap-2">
        <h2 className={cn(sectionTitleClass, 'mr-auto flex items-center gap-1.5')}><Backpack size={13} /> Sklad gildy</h2>
        <div className="flex gap-1 bg-slate-950/50 p-1 rounded-lg border border-slate-800">
          <button onClick={() => setView('equipment')} className={tabClass(view === 'equipment', 'py-1')}>Výbava {gameState.inventory.length}/{INVENTORY_LIMIT}</button>
          <button onClick={() => setView('supplies')} className={tabClass(view === 'supplies', 'py-1')}>Zásoby</button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 min-h-0">
        {view === 'equipment' ? <Equipment onEnhance={onEnhance} /> : <Supplies onOpenForge={onOpenForge} />}
      </div>
    </section>
  );
}
