import { useState } from 'react';
import { Dices, Plus, UserPlus } from 'lucide-react';
import { Gender, HeroClass } from '../types';
import { useGame } from './GameContext';
import { HERO_ICONS } from './icons';
import { buttonClass } from './ui/styles';
import { cn } from '../lib/utils';
import { HERO_NAMES } from '../data/constants';
import { classLabel, KIND_LABELS } from '../data/labels';
import { CLASS_PERKS } from '../game/rules';
import { formatNumber } from '../game/text';

const CLASSES: HeroClass[] = ['warrior', 'rogue', 'mage'];

const randomName = (gender: Gender, taken: string[]): string => {
  const free = HERO_NAMES[gender].filter(n => !taken.includes(n));
  const pool = free.length > 0 ? free : HERO_NAMES[gender];
  return pool[Math.floor(Math.random() * pool.length)];
};

/** Nábor nového hrdiny: jméno, rod, povolání a ikona. */
export default function RecruitPanel() {
  const { gameState, derived, recruitHero } = useGame();
  const [open, setOpen] = useState(false);
  const [gender, setGender] = useState<Gender>('f');
  const [name, setName] = useState('');
  const [nameIsRandom, setNameIsRandom] = useState(true);
  const [heroClass, setHeroClass] = useState<HeroClass>('rogue');
  const [icon, setIcon] = useState('ghost');

  const taken = gameState.heroes.map(h => h.name);
  const cost = derived.nextRecruitCost;
  const affordable = gameState.gold >= cost;

  const toggle = () => {
    if (!open) {
      setName(randomName(gender, taken));
      setNameIsRandom(true);
    }
    setOpen(!open);
  };

  const changeGender = (next: Gender) => {
    setGender(next);
    if (nameIsRandom) setName(randomName(next, taken));
  };

  const submit = () => {
    if (!name.trim() || !affordable) return;
    recruitHero({ name: name.trim(), heroClass, icon, gender });
    setOpen(false);
  };

  return (
    <div className="bg-slate-900/60 border border-slate-700/60 rounded-xl p-3 shrink-0 flex flex-col gap-2">
      <button onClick={toggle} className={buttonClass('primary', 'md', 'w-full font-gothic')} aria-expanded={open}>
        <Plus size={14} /> Najmout hrdinu ({formatNumber(cost)} g)
      </button>

      {open && (
        <form className="flex flex-col gap-3 pt-2 border-t border-slate-800" onSubmit={e => { e.preventDefault(); submit(); }}>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-black uppercase text-slate-400">Jméno</span>
            <div className="flex gap-1.5">
              <input
                value={name}
                onChange={e => { setName(e.target.value); setNameIsRandom(false); }}
                placeholder="Jméno…"
                maxLength={16}
                className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => { setName(randomName(gender, taken)); setNameIsRandom(true); }}
                className={buttonClass('secondary', 'sm')}
                title="Náhodné jméno"
                aria-label="Náhodné jméno"
              >
                <Dices size={14} />
              </button>
            </div>
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-black uppercase text-slate-400">Oslovení</span>
            <div className="grid grid-cols-2 gap-1">
              {(['f', 'm'] as Gender[]).map(g => (
                <button
                  key={g}
                  type="button"
                  onClick={() => changeGender(g)}
                  aria-pressed={gender === g}
                  className={cn(
                    'py-1.5 text-[11px] font-bold uppercase rounded-lg border cursor-pointer transition-all',
                    gender === g ? 'bg-amber-500/20 text-amber-200 border-amber-500/60' : 'bg-slate-950/40 text-slate-400 border-slate-800 hover:text-slate-200'
                  )}
                >
                  {g === 'f' ? 'Hrdinka' : 'Hrdina'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-black uppercase text-slate-400">Povolání</span>
            <div className="grid grid-cols-3 gap-1">
              {CLASSES.map(cls => {
                const kind = KIND_LABELS[CLASS_PERKS[cls].affinity];
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setHeroClass(cls)}
                    aria-pressed={heroClass === cls}
                    className={cn(
                      'py-1.5 px-1 rounded-lg border cursor-pointer transition-all flex flex-col items-center gap-0.5',
                      heroClass === cls ? 'bg-amber-500/20 text-amber-200 border-amber-500/60' : 'bg-slate-950/40 text-slate-400 border-slate-800 hover:text-slate-200'
                    )}
                  >
                    <span className="text-[11px] font-black uppercase">{classLabel(cls, gender)}</span>
                    <span className="text-[9px] font-semibold normal-case">{kind.icon} {kind.name}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-slate-500 leading-snug">
              {KIND_LABELS[CLASS_PERKS[heroClass].affinity].icon} Silnější na výpravách typu {KIND_LABELS[CLASS_PERKS[heroClass].affinity].name.toLowerCase()} (+25 %). {CLASS_PERKS[heroClass].perk}
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-black uppercase text-slate-400">Ikona</span>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(HERO_ICONS).map(([key, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setIcon(key)}
                  aria-pressed={icon === key}
                  aria-label={`Ikona ${key}`}
                  className={cn(
                    'w-9 h-9 rounded-lg border flex items-center justify-center transition-all cursor-pointer',
                    icon === key ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-950/40 text-slate-400 border-slate-700 hover:text-slate-200'
                  )}
                >
                  <Icon size={16} />
                </button>
              ))}
            </div>
          </div>

          <button type="submit" disabled={!name.trim() || !affordable} className={buttonClass('success', 'md', 'w-full')}>
            <UserPlus size={14} /> {affordable ? 'Najmout' : `Chybí ${formatNumber(cost - gameState.gold)} zlata`}
          </button>
        </form>
      )}
    </div>
  );
}
