import { useMemo, useState } from 'react';
import { Check, Skull, Star, Users } from 'lucide-react';
import { Hero, Quest } from '../types';
import { useGame } from './GameContext';
import { useFeedback } from './ui/Feedback';
import Modal from './ui/Modal';
import { HeroAvatar } from './icons';
import { buttonClass, chanceClass } from './ui/styles';
import { cn } from '../lib/utils';
import { expeditionChance, hasAffinity, partyVarietyBonus, questPower, survivesFailure } from '../game/rules';
import { classLabel } from '../data/labels';
import { inflect, listNames } from '../game/text';

interface Props {
  quest: Quest;
  onClose: () => void;
}

/** Sestavení družiny na výpravu pro víc hrdinů se společnou šancí na úspěch. */
export default function PartyPicker({ quest, onClose }: Props) {
  const { gameState, startQuest } = useGame();
  const { confirm } = useFeedback();
  const limits = quest.party ?? { min: 1, max: 1 };

  const eligible = (h: Hero) => h.status === 'idle' && h.level >= quest.levelReq;
  const candidates = gameState.heroes.filter(eligible);

  const [selected, setSelected] = useState<string[]>(() => {
    // Naposledy použitá družina na tuhle výpravu, jinak nejsilnější volní hrdinové.
    const previous = gameState.heroes.find(h => h.repeatQuestId === quest.id && h.repeatPartyIds)?.repeatPartyIds ?? [];
    const stillFree = previous.filter(id => candidates.some(c => c.id === id));
    if (stillFree.length >= limits.min) return stillFree.slice(0, limits.max);
    return [...candidates]
      .sort((a, b) => questPower(b, quest) - questPower(a, quest))
      .slice(0, limits.max)
      .map(h => h.id);
  });

  const members = selected.map(id => gameState.heroes.find(h => h.id === id)).filter(Boolean) as Hero[];
  const chance = members.length > 0 ? expeditionChance(members, quest) : 0;
  const variety = partyVarietyBonus(members);
  const endangered = members.filter(m => !survivesFailure(m));
  const sizeOk = members.length >= limits.min && members.length <= limits.max;

  const toggle = (id: string) =>
    setSelected(list => list.includes(id) ? list.filter(x => x !== id) : list.length >= limits.max ? list : [...list, id]);

  const sorted = useMemo(
    () => [...gameState.heroes].sort((a, b) => Number(eligible(b)) - Number(eligible(a)) || questPower(b, quest) - questPower(a, quest)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameState.heroes, quest]
  );

  const send = async () => {
    if (!sizeOk) return;
    if (endangered.length > 0) {
      const ok = await confirm({
        title: 'Riskantní výprava',
        message: `${listNames(endangered.map(h => h.name))} ${endangered.length > 1 ? 'mají' : 'má'} tak málo zdraví, že by při neúspěchu ${endangered.length > 1 ? 'padli' : inflect(endangered[0].gender, 'padl(a)')}. Vyslat družinu i tak?`,
        confirmLabel: 'Vyslat',
        danger: true
      });
      if (!ok) return;
    }
    startQuest(selected, quest.id);
    onClose();
  };

  return (
    <Modal
      title={quest.name}
      subtitle={`Družina ${limits.min}–${limits.max} hrdinů · úroveň ${quest.levelReq}+`}
      icon={<div className="w-10 h-10 rounded-xl bg-indigo-950/60 border border-indigo-500/40 text-indigo-300 flex items-center justify-center"><Users size={20} /></div>}
      onClose={onClose}
      size="md"
      footer={
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-[10px] uppercase font-black text-slate-500">Společná šance</div>
            <div className={cn('text-2xl font-black font-mono', members.length ? chanceClass(chance) : 'text-slate-600')}>
              {members.length ? `${Math.round(chance * 100)} %` : '–'}
            </div>
            {variety > 0 && <div className="text-[10px] text-emerald-300 font-semibold">Pestrá družina +{Math.round(variety * 100)} %</div>}
          </div>
          <button onClick={send} disabled={!sizeOk} className={buttonClass('primary', 'md')}>
            Vyslat družinu ({members.length})
          </button>
        </div>
      }
    >
      <p className="text-xs text-slate-400 mb-3 leading-relaxed">{quest.description}</p>
      {candidates.length < limits.min && (
        <p className="text-xs font-semibold text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-lg p-2.5 mb-3">
          Volných hrdinů na úrovni {quest.levelReq}+ je jen {candidates.length}. Výprava jich chce aspoň {limits.min}.
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {sorted.map(hero => {
          const ok = eligible(hero);
          const active = selected.includes(hero.id);
          const reason = hero.status === 'questing' ? 'na výpravě' : hero.status === 'dead' ? inflect(hero.gender, 'padl(a)') : hero.level < quest.levelReq ? `úroveň ${hero.level}` : '';
          return (
            <li key={hero.id}>
              <button
                onClick={() => ok && toggle(hero.id)}
                disabled={!ok || (!active && selected.length >= limits.max)}
                aria-pressed={active}
                className={cn(
                  'w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:cursor-not-allowed',
                  active ? 'bg-amber-500/10 border-amber-500/60' : 'bg-slate-900/50 border-slate-800 hover:border-slate-600',
                  !ok && 'opacity-45'
                )}
              >
                <HeroAvatar hero={hero} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-white truncate flex items-center gap-1">
                    {hero.name}
                    {hasAffinity(hero, quest) && <Star size={12} className="text-amber-300 shrink-0" aria-label="Výprava sedí povolání" />}
                    {ok && !survivesFailure(hero) && <Skull size={12} className="text-rose-400 shrink-0" aria-label="Při neúspěchu padne" />}
                  </div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">
                    {classLabel(hero.heroClass, hero.gender)} · úr. {hero.level} · síla {Math.round(questPower(hero, quest))}
                    {reason && <span className="text-rose-300 normal-case"> · {reason}</span>}
                  </div>
                </div>
                <div className={cn('w-6 h-6 rounded-md border flex items-center justify-center shrink-0', active ? 'bg-amber-500 border-amber-400 text-slate-950' : 'border-slate-600')}>
                  {active && <Check size={14} />}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
