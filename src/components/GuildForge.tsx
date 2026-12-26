import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, FlaskConical, Hammer, Shield, Sparkles, Sword, TrendingUp, Wrench } from 'lucide-react';
import { InventoryItem, MaterialKey } from '../types';
import { useGame } from './GameContext';
import { useFeedback } from './ui/Feedback';
import { ItemCard, RarityText } from './SharedItemCard';
import { buttonClass, panelClass, sectionTitleClass, tabClass } from './ui/styles';
import { cn } from '../lib/utils';
import { EQUIPMENT_RECIPES, MATERIAL_RECIPES, MASTERWORK_CHANCE, POTION_RECIPES, EquipmentRecipe } from '../data/recipes';
import { MATERIALS, MATERIAL_KEYS, POTIONS, RARITY_LABELS } from '../data/labels';
import { Cost, maxAffordable, planCost } from '../game/crafting';
import { MAX_ENHANCEMENT, enhancementCost, enhancementOf, itemPower, itemStats } from '../game/rules';
import { formatNumber } from '../game/text';

export type ForgeTab = 'equipment' | 'materials' | 'alchemy' | 'enhance';

const TABS: Array<{ id: ForgeTab; label: string; icon: React.ElementType }> = [
  { id: 'equipment', label: 'Výroba', icon: Hammer },
  { id: 'materials', label: 'Zpracování', icon: Wrench },
  { id: 'alchemy', label: 'Alchymie', icon: FlaskConical },
  { id: 'enhance', label: 'Vylepšování', icon: TrendingUp }
];

function MaterialStock() {
  const { gameState } = useGame();
  return (
    <div className="grid grid-cols-4 @2xl:grid-cols-8 gap-1.5">
      {MATERIAL_KEYS.map(key => (
        <div key={key} className={cn('rounded-lg border px-1.5 py-1 text-center', MATERIALS[key].raw ? 'bg-slate-900/60 border-slate-800' : 'bg-amber-950/20 border-amber-900/40')} title={`${MATERIALS[key].name} – ${MATERIALS[key].description}`}>
          <div className="text-sm leading-none">{MATERIALS[key].icon}</div>
          <div className="text-xs font-black text-white font-mono mt-0.5">{formatNumber(gameState.materialsInventory[key])}</div>
          <div className="text-[8px] uppercase font-bold text-slate-500 truncate">{MATERIALS[key].short}</div>
        </div>
      ))}
    </div>
  );
}

/** Cena s tím, co je v truhle: zelená stačí, červená chybí. */
function CostList({ cost, gold }: { cost: Cost; gold: number }) {
  const { gameState } = useGame();
  const parts = (Object.entries(cost) as Array<[MaterialKey, number]>).filter(([, v]) => v > 0);
  return (
    <div className="flex flex-wrap gap-1">
      {parts.map(([key, need]) => {
        const have = gameState.materialsInventory[key];
        return (
          <span
            key={key}
            title={`${MATERIALS[key].name}: potřeba ${need}, v truhle ${have}`}
            className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded border font-mono', have >= need ? 'text-slate-200 border-slate-700 bg-slate-900/60' : 'text-rose-300 border-rose-500/40 bg-rose-950/30')}
          >
            {MATERIALS[key].icon} {formatNumber(have)}<span className="text-slate-500">/{need}</span>
          </span>
        );
      })}
      {gold > 0 && (
        <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded border font-mono', gameState.gold >= gold ? 'text-amber-300 border-amber-500/30 bg-amber-950/20' : 'text-rose-300 border-rose-500/40 bg-rose-950/30')}>
          🪙 {formatNumber(gold)}
        </span>
      )}
    </div>
  );
}

/** Tlačítko, které zaplatí rovnou, nebo nejdřív dodělá chybějící polotovary. */
function PayButton({ cost, gold, label, onPay }: { cost: Cost; gold: number; label: string; onPay: (quick: boolean) => void }) {
  const { gameState } = useGame();
  const plan = planCost(gameState, cost, gold);
  if (plan.affordable) {
    return <button onClick={() => onPay(false)} className={buttonClass('primary', 'sm', 'w-full')}>{label}</button>;
  }
  if (plan.quickPossible) {
    const steps = plan.steps.map(s => `${s.times}× ${s.recipe.name}`).join(', ');
    return (
      <button onClick={() => onPay(true)} className={buttonClass('secondary', 'sm', 'w-full text-amber-200 border-amber-500/40')} title={`Kovář nejdřív zpracuje: ${steps}`}>
        <Wrench size={12} /> {label} (+{formatNumber(plan.extraGold)} g zpracování)
      </button>
    );
  }
  return <button disabled className={buttonClass('secondary', 'sm', 'w-full')}>Chybí suroviny</button>;
}

function RecipeCard({ recipe }: { recipe: EquipmentRecipe }) {
  const { craftEquipment } = useGame();
  return (
    <article className="gothic-card rounded-xl p-3.5 flex flex-col gap-2.5">
      <div className="flex items-start gap-2">
        <div className={cn('w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 bg-slate-900', RarityText[recipe.rarity], 'border-current/40')}>
          {recipe.type === 'weapon' ? <Sword size={16} /> : <Shield size={16} />}
        </div>
        <div className="min-w-0 flex-1">
          <h4 className={cn('font-black text-sm truncate', RarityText[recipe.rarity])}>{recipe.name}</h4>
          <p className="text-[10px] uppercase font-bold text-slate-500">
            {RARITY_LABELS[recipe.rarity]} · {recipe.type === 'weapon' ? 'zbraň' : 'zbroj'}
          </p>
        </div>
        <div className="text-[11px] font-black text-right shrink-0">
          {recipe.attack !== 0 && <div className="text-rose-300">⚔ {recipe.attack}</div>}
          {recipe.defense !== 0 && <div className="text-sky-300">🛡 {recipe.defense}</div>}
        </div>
      </div>
      <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">{recipe.description}</p>
      <CostList cost={recipe.costMaterials} gold={recipe.costGold} />
      <PayButton cost={recipe.costMaterials} gold={recipe.costGold} label="Vykovat" onPay={quick => craftEquipment(recipe.id, quick)} />
    </article>
  );
}

function TimesButtons({ cost, gold, onRun }: { cost: Cost; gold: number; onRun: (times: number) => void }) {
  const { gameState } = useGame();
  const max = maxAffordable(gameState, cost, gold);
  return (
    <div className="grid grid-cols-3 gap-1.5">
      <button onClick={() => onRun(1)} disabled={max < 1} className={buttonClass('primary', 'sm')}>1×</button>
      <button onClick={() => onRun(5)} disabled={max < 5} className={buttonClass('secondary', 'sm')}>5×</button>
      <button onClick={() => onRun(max)} disabled={max < 1} className={buttonClass('secondary', 'sm')}>Max {max > 0 ? `(${formatNumber(max)})` : ''}</button>
    </div>
  );
}

function MaterialsTab() {
  const { processMaterial } = useGame();
  return (
    <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
      {MATERIAL_RECIPES.map(recipe => (
        <article key={recipe.id} className="gothic-card rounded-xl p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-lg">
              {(Object.keys(recipe.costRaw) as MaterialKey[]).map(k => <span key={k} title={MATERIALS[k].name}>{MATERIALS[k].icon}</span>)}
              <ArrowRight size={14} className="text-slate-500" />
              <span title={MATERIALS[recipe.key].name}>{recipe.icon}</span>
            </div>
            <div className="min-w-0">
              <h4 className="font-black text-sm text-white truncate">{recipe.name}{recipe.yieldCount > 1 ? ` ×${recipe.yieldCount}` : ''}</h4>
              <p className="text-[10px] text-slate-500 font-semibold line-clamp-1">{recipe.description}</p>
            </div>
          </div>
          <CostList cost={recipe.costRaw} gold={recipe.costGold} />
          <TimesButtons cost={recipe.costRaw} gold={recipe.costGold} onRun={times => processMaterial(recipe.id, times)} />
        </article>
      ))}
    </div>
  );
}

function AlchemyTab() {
  const { gameState, brewPotion, setSetting } = useGame();
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
        {POTION_RECIPES.map(recipe => {
          const info = POTIONS[recipe.potion];
          return (
            <article key={recipe.id} className="gothic-card rounded-xl p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <div className="text-3xl">{info.icon}</div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-black text-sm text-white">{info.name}</h4>
                  <p className="text-[11px] text-slate-400 leading-snug">{info.description}</p>
                </div>
                <div className="text-center shrink-0">
                  <div className="text-lg font-black font-mono text-emerald-300">{gameState.potions?.[recipe.potion] ?? 0}</div>
                  <div className="text-[9px] uppercase font-bold text-slate-500">v truhle</div>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 italic">{recipe.description}</p>
              <CostList cost={recipe.costMaterials} gold={recipe.costGold} />
              <TimesButtons cost={recipe.costMaterials} gold={recipe.costGold} onRun={times => brewPotion(recipe.id, times)} />
            </article>
          );
        })}
      </div>
      <label className="flex items-start gap-3 bg-slate-950/40 border border-slate-800 rounded-xl p-3 cursor-pointer">
        <input
          type="checkbox"
          checked={gameState.settings.autoPotions}
          onChange={e => setSetting('autoPotions', e.target.checked)}
          className="mt-0.5 w-4 h-4 accent-amber-500"
        />
        <span className="text-xs text-slate-300 leading-relaxed">
          <span className="font-bold text-white">Automatické léčivé lektvary.</span> Zraněný hrdina s opakováním si před
          další výpravou vezme lektvar z truhly, místo aby čekal, až se v gildě zotaví.
        </span>
      </label>
    </div>
  );
}

interface Located {
  item: InventoryItem;
  owner?: { id: string; name: string; busy: boolean };
}

function EnhanceTab({ focusItemId }: { focusItemId?: string | null }) {
  const { gameState, enhanceItem } = useGame();
  const [selectedId, setSelectedId] = useState<string | null>(focusItemId ?? null);
  useEffect(() => { if (focusItemId) setSelectedId(focusItemId); }, [focusItemId]);

  const items: Located[] = useMemo(() => {
    const equipped = gameState.heroes.flatMap(h =>
      (['weapon', 'armor'] as const)
        .map(slot => h.equipment[slot])
        .filter((i): i is InventoryItem => Boolean(i))
        .map(item => ({ item, owner: { id: h.id, name: h.name, busy: h.status === 'questing' } }))
    );
    const stored = gameState.inventory.map(item => ({ item }));
    return [...equipped, ...stored].sort((a, b) => itemPower(b.item) - itemPower(a.item));
  }, [gameState.heroes, gameState.inventory]);

  const selected = items.find(i => i.item.instanceId === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-3">
      {selected ? (() => {
        const { item, owner } = selected;
        const level = enhancementOf(item);
        const cost = enhancementCost(item);
        const now = itemStats(item);
        const next = cost ? itemStats({ ...item, enhancement: level + 1 }) : now;
        return (
          <div className="bg-slate-950/50 border border-amber-500/30 rounded-xl p-3.5 flex flex-col @xl:flex-row gap-4">
            <div className="@xl:w-56 shrink-0">
              <ItemCard item={item} />
              <p className="text-[10px] text-slate-500 font-semibold mt-1.5">
                {owner ? `Nosí ${owner.name}${owner.busy ? ' (na výpravě)' : ''}` : 'V truhle'} · stupeň {level}/{MAX_ENHANCEMENT}
              </p>
            </div>
            <div className="flex-1 flex flex-col gap-2.5">
              {cost ? (
                <>
                  <div className="flex items-center gap-3 text-sm font-black">
                    <span className="text-slate-300">+{level}</span>
                    <ArrowRight size={14} className="text-slate-500" />
                    <span className="text-amber-300">+{level + 1}</span>
                    <span className="ml-auto text-[11px] font-bold text-slate-300">
                      {next.attack !== now.attack && <span className="text-rose-300">⚔ {now.attack} → {next.attack} </span>}
                      {next.defense !== now.defense && <span className="text-sky-300">🛡 {now.defense} → {next.defense}</span>}
                    </span>
                  </div>
                  <CostList cost={cost.materials} gold={cost.gold} />
                  {owner?.busy ? (
                    <p className="text-[11px] text-amber-300 font-semibold">Na výbavu hrdiny na výpravě kovář nedosáhne – počkejte na návrat.</p>
                  ) : (
                    <PayButton cost={cost.materials} gold={cost.gold} label={`Vylepšit na +${level + 1}`} onPay={quick => enhanceItem(item.instanceId, quick)} />
                  )}
                </>
              ) : (
                <p className="text-sm font-black text-amber-300 flex items-center gap-2"><Sparkles size={16} /> Vylepšeno na maximum.</p>
              )}
            </div>
          </div>
        );
      })() : (
        <p className="text-xs text-slate-400 bg-slate-950/40 border border-slate-800 rounded-xl p-3">
          Vyberte předmět. Každý stupeň přidá 10 % základních vlastností, od +6 chce kovárna i magické krystaly.
        </p>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-slate-500 italic text-center py-6">Gilda zatím nemá žádné předměty.</p>
      ) : (
        <div className="grid grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-4 gap-2">
          {items.map(({ item, owner }) => (
            <ItemCard
              key={item.instanceId}
              item={item}
              selected={item.instanceId === selectedId}
              onClick={() => setSelectedId(item.instanceId)}
              badge={owner && (
                <span className="text-[9px] font-bold text-slate-400 truncate mt-0.5">🧍 {owner.name}</span>
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface Props {
  tab?: ForgeTab;
  focusItemId?: string | null;
  onTabChange?: (tab: ForgeTab) => void;
}

export default function GuildForge({ tab: controlledTab, focusItemId, onTabChange }: Props) {
  const { gameState } = useGame();
  const { notify } = useFeedback();
  const [ownTab, setOwnTab] = useState<ForgeTab>('equipment');
  const tab = controlledTab ?? ownTab;
  const setTab = (next: ForgeTab) => (onTabChange ? onTabChange(next) : setOwnTab(next));

  // Oznámení o vykovaném předmětu – hlavně kvůli mistrovským kusům.
  const crafted = gameState.stats.itemsCrafted;
  const seen = useRef(crafted);
  useEffect(() => {
    if (crafted > seen.current) {
      const item = gameState.inventory[gameState.inventory.length - 1];
      if (item) {
        const masterwork = item.name.startsWith('✨');
        notify(masterwork ? `Mistrovský kus! ${item.name.replace('✨ ', '')}` : `Vykováno: ${item.name}`, masterwork ? 'success' : 'info');
      }
    }
    seen.current = crafted;
  }, [crafted, gameState.inventory, notify]);

  return (
    <section className={cn(panelClass, 'flex-1 flex flex-col min-h-0')}>
      <div className="p-3 border-b border-slate-800/80 shrink-0 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className={sectionTitleClass}>Kovářská dílna</h2>
          {tab === 'equipment' && (
            <span className="text-[10px] font-bold text-amber-300/80 uppercase">✨ {Math.round(MASTERWORK_CHANCE * 100)} % šance na mistrovský kus</span>
          )}
        </div>
        <div className="flex gap-1 bg-slate-950/50 p-1 rounded-lg border border-slate-800 overflow-x-auto">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)} className={tabClass(tab === id, 'flex-1')} aria-pressed={tab === id}>
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
        <MaterialStock />
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 min-h-0">
        {tab === 'equipment' && (
          <div className="grid grid-cols-1 @xl:grid-cols-2 @6xl:grid-cols-3 gap-3">
            {EQUIPMENT_RECIPES.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} />)}
          </div>
        )}
        {tab === 'materials' && <MaterialsTab />}
        {tab === 'alchemy' && <AlchemyTab />}
        {tab === 'enhance' && <EnhanceTab focusItemId={focusItemId} />}
      </div>
    </section>
  );
}
