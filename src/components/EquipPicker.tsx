import { ArrowDown, ArrowUp, Shield, Sword } from 'lucide-react';
import { Hero } from '../types';
import { useGame } from './GameContext';
import Modal from './ui/Modal';
import { ItemCard } from './SharedItemCard';
import { buttonClass } from './ui/styles';
import { itemPower } from '../game/rules';
import { cn } from '../lib/utils';

interface Props {
  hero: Hero;
  slot: 'weapon' | 'armor';
  onClose: () => void;
}

/** Výběr zbraně nebo zbroje z truhly pro jednoho hrdinu – hlavně pro dotykové ovládání. */
export default function EquipPicker({ hero, slot, onClose }: Props) {
  const { gameState, equipItem, unequipItem } = useGame();
  const current = hero.equipment[slot];
  const currentPower = current ? itemPower(current) : 0;
  const items = gameState.inventory
    .filter(i => i.type === slot)
    .sort((a, b) => itemPower(b) - itemPower(a));

  return (
    <Modal
      title={slot === 'weapon' ? 'Vybrat zbraň' : 'Vybrat zbroj'}
      subtitle={`${hero.name} · nyní ${current ? current.name : 'nic'}`}
      icon={slot === 'weapon' ? <Sword className="text-rose-300" /> : <Shield className="text-blue-300" />}
      onClose={onClose}
      footer={current ? (
        <button
          onClick={() => { unequipItem(hero.id, slot); onClose(); }}
          className={buttonClass('secondary', 'md', 'w-full')}
        >
          Sundat {current.name}
        </button>
      ) : undefined}
    >
      {items.length === 0 ? (
        <p className="text-sm text-slate-500 italic text-center py-6">
          V truhle není žádná {slot === 'weapon' ? 'zbraň' : 'zbroj'}. Vykovat ji jde v kovárně.
        </p>
      ) : (
        <div className="grid grid-cols-1 @md:grid-cols-2 gap-2">
          {items.map(item => {
            const delta = Math.round(itemPower(item) - currentPower);
            return (
              <ItemCard
                key={item.instanceId}
                item={item}
                onClick={() => { equipItem(hero.id, item.instanceId); onClose(); }}
                badge={
                  <span className={cn(
                    'absolute -top-2 -right-2 text-[10px] font-black px-1.5 py-0.5 rounded-full border flex items-center gap-0.5',
                    delta > 0 ? 'bg-emerald-950 border-emerald-500/60 text-emerald-300'
                      : delta < 0 ? 'bg-rose-950 border-rose-500/50 text-rose-300'
                      : 'bg-slate-900 border-slate-600 text-slate-400'
                  )}>
                    {delta > 0 ? <ArrowUp size={10} /> : delta < 0 ? <ArrowDown size={10} /> : null}
                    {delta > 0 ? `+${delta}` : delta}
                  </span>
                }
              />
            );
          })}
        </div>
      )}
    </Modal>
  );
}
