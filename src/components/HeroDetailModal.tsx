import { useState } from 'react';
import { BookOpen, Check, Clock, Edit3, Heart, Shield, Sparkles, Sword, Wand2, X } from 'lucide-react';
import { Hero } from '../types';
import { useGame } from './GameContext';
import Modal from './ui/Modal';
import { HeroAvatar } from './icons';
import { ItemCard } from './SharedItemCard';
import { buttonClass, sectionTitleClass } from './ui/styles';
import { cn } from '../lib/utils';
import { CLASS_PERKS, heroPower, levelProgressPercent, totalXpForLevel } from '../game/rules';
import { classLabel, KIND_LABELS } from '../data/labels';
import { formatNumber, inflect } from '../game/text';

const STORIES: Record<Hero['heroClass'], string[]> = {
  warrior: [
    'Kdysi bojoval(a) za žold na východních pláních. Meč už prolil příliš mnoho nevinné krve – teď v gildě hledá vykoupení a chrání slabé.',
    'Přežil(a) pád elitní královské gardy a přísahal(a) pomstu temnému kultu, který ji vyvraždil.',
    'Zjizvená tvář, málo slov. Raději nechává mluvit zbraň a činy na bojišti.'
  ],
  mage: [
    'Z arkánní univerzity byl(a) vyloučen(a) kvůli nebezpečným pokusům s temnou magií. Teď hledá starobylé artefakty pro tajný výzkum.',
    'Sepsané svitky změnily chápání elementální magie, ale ultimátní pravda pořád uniká. V gildě hledá odpovědi, které v knihovnách nejsou.',
    'Mysl napojená na sféru duchů. Rozhovory s neviditelnými bytostmi ostatní v gildě znepokojují.'
  ],
  rogue: [
    'Vyrůstal(a) v sirotčinci ve stínech velkoměsta. Rychle se naučil(a), že přežije jen ten, kdo je rychlejší a chytřejší.',
    'Kdysi zabíjel(a) za peníze, ale vždy podle vlastního kodexu cti: nikdy nikoho, kdo si to nezaslouží.',
    'Na zámky a pasti nemá v gildě konkurenci. Prý by ukradl(a) i měsíc z oblohy, kdyby za to někdo dobře zaplatil.'
  ]
};

interface Props {
  heroId: string;
  onClose: () => void;
}

export default function HeroDetailModal({ heroId, onClose }: Props) {
  const { gameState, unequipItem, setHeroStory, setHeroGender } = useGame();
  const hero = gameState.heroes.find(h => h.id === heroId);
  const [editing, setEditing] = useState(false);
  const [story, setStory] = useState(hero?.story ?? '');
  if (!hero) return null;

  const power = heroPower(hero);
  const perk = CLASS_PERKS[hero.heroClass];
  const affinity = KIND_LABELS[perk.affinity];
  const history = (gameState.completedQuests ?? []).filter(q => (q.heroIds ?? [q.heroId]).includes(hero.id));
  const busy = hero.status === 'questing';

  const randomStory = () => {
    const options = STORIES[hero.heroClass] ?? STORIES.warrior;
    const text = inflect(hero.gender, options[Math.floor(Math.random() * options.length)]);
    setStory(text);
    setHeroStory(hero.id, text);
  };

  return (
    <Modal
      title={hero.name}
      subtitle={`${classLabel(hero.heroClass, hero.gender)} · úroveň ${hero.level}`}
      icon={<HeroAvatar hero={hero} />}
      onClose={onClose}
      size="xl"
    >
      <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div>
              <div className="flex justify-between text-[11px] font-black uppercase mb-1">
                <span className="text-rose-300 flex items-center gap-1"><Heart size={12} /> Zdraví</span>
                <span className="text-rose-200">{Math.floor(hero.currentHp)} / {hero.maxHp}</span>
              </div>
              <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-rose-600 to-emerald-500" style={{ width: `${(hero.currentHp / hero.maxHp) * 100}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[11px] font-black uppercase mb-1">
                <span className="text-indigo-300 flex items-center gap-1"><Sparkles size={12} /> Zkušenosti</span>
                <span className="text-indigo-200">{formatNumber(hero.xp)} / {formatNumber(totalXpForLevel(hero.level + 1))}</span>
              </div>
              <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-400" style={{ width: `${levelProgressPercent(hero)}%` }} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5 text-center">
              <Sword size={14} className="text-rose-300 mx-auto" />
              <div className="text-[9px] font-black uppercase text-slate-500 mt-1">Útok</div>
              <div className="text-lg font-black text-white">{Math.round(power.attack)}</div>
            </div>
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5 text-center">
              <Shield size={14} className="text-sky-300 mx-auto" />
              <div className="text-[9px] font-black uppercase text-slate-500 mt-1">Obrana</div>
              <div className="text-lg font-black text-white">{Math.round(power.defense)}</div>
            </div>
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5 text-center">
              <Wand2 size={14} className="text-amber-300 mx-auto" />
              <div className="text-[9px] font-black uppercase text-slate-500 mt-1">Síla</div>
              <div className="text-lg font-black text-white">{Math.round(power.combat)}</div>
            </div>
          </div>

          <div className={cn('rounded-xl border p-3 text-xs leading-relaxed', affinity.className)}>
            <div className="font-black uppercase text-[11px] mb-0.5">{affinity.icon} Výpravy typu {affinity.name.toLowerCase()}: +25 % síly</div>
            <div className="text-slate-300">{perk.perk}</div>
          </div>

          <div className="flex items-center justify-between gap-2 bg-slate-900/50 border border-slate-800 rounded-xl p-2.5">
            <span className="text-[11px] font-black uppercase text-slate-400">Oslovení v deníku</span>
            <div className="flex gap-1">
              {(['f', 'm'] as const).map(g => (
                <button
                  key={g}
                  onClick={() => setHeroGender(hero.id, g)}
                  aria-pressed={hero.gender === g}
                  className={cn('px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer', hero.gender === g ? 'bg-amber-500/20 border-amber-500/60 text-amber-200' : 'border-slate-700 text-slate-400 hover:text-slate-200')}
                >
                  {g === 'f' ? 'Hrdinka' : 'Hrdina'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className={cn(sectionTitleClass, 'flex items-center gap-1.5')}><BookOpen size={13} /> Příběh</h3>
              <div className="flex gap-1">
                {editing ? (
                  <>
                    <button onClick={() => { setHeroStory(hero.id, story.trim()); setEditing(false); }} className={buttonClass('success', 'xs')}><Check size={12} /> Uložit</button>
                    <button onClick={() => { setStory(hero.story ?? ''); setEditing(false); }} className={buttonClass('ghost', 'xs')}><X size={12} /></button>
                  </>
                ) : (
                  <>
                    <button onClick={randomStory} className={buttonClass('ghost', 'xs')} title="Vymyslet příběh"><Wand2 size={12} /> Vymyslet</button>
                    <button onClick={() => setEditing(true)} className={buttonClass('ghost', 'xs')} title="Upravit"><Edit3 size={12} /> Upravit</button>
                  </>
                )}
              </div>
            </div>
            {editing ? (
              <textarea
                value={story}
                onChange={e => setStory(e.target.value)}
                rows={5}
                maxLength={600}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm text-slate-200 focus:outline-none focus:border-amber-500 resize-y"
                placeholder="Odkud hrdina pochází, co ho žene dál…"
                autoFocus
              />
            ) : (
              <p className="text-sm text-slate-300 italic bg-slate-900/50 p-3 rounded-lg border border-slate-800 min-h-[4rem] leading-relaxed">
                {hero.story || <span className="text-slate-600">Příběh zatím nikdo nesepsal.</span>}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <h3 className={cn(sectionTitleClass, 'mb-2')}>Výbava</h3>
            <div className="grid grid-cols-2 gap-2">
              {(['weapon', 'armor'] as const).map(slot => {
                const item = hero.equipment[slot];
                return (
                  <div key={slot} className="flex flex-col gap-1.5">
                    <span className="text-[10px] uppercase font-black text-slate-500">{slot === 'weapon' ? 'Zbraň' : 'Zbroj'}</span>
                    {item ? (
                      <>
                        <ItemCard item={item} />
                        <button disabled={busy} onClick={() => unequipItem(hero.id, slot)} className={buttonClass('ghost', 'xs')}>Sundat do truhly</button>
                      </>
                    ) : (
                      <div className="h-14 rounded-lg border-2 border-dashed border-slate-700 flex items-center justify-center text-[10px] uppercase font-black text-slate-600">Prázdné</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-0">
            <h3 className={cn(sectionTitleClass, 'mb-2 flex items-center gap-1.5')}><Clock size={13} /> Poslední výpravy</h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-600 italic">Zatím žádné výpravy.</p>
            ) : (
              <ol className="flex flex-col gap-1.5 max-h-80 overflow-y-auto custom-scrollbar pr-1">
                {history.map(entry => (
                  <li key={entry.id} className={cn('text-[11px] p-2 rounded-lg border flex flex-col gap-0.5', entry.success ? 'border-emerald-900/40 bg-emerald-950/10' : 'border-rose-900/40 bg-rose-950/10')}>
                    <div className="flex justify-between gap-2 font-bold">
                      <span className="text-slate-200 truncate">{entry.success ? '✓' : '✗'} {entry.questName}</span>
                      <span className="text-slate-500 font-mono shrink-0">{new Date(entry.completedAt).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    {entry.success && (
                      <div className="text-slate-400 font-mono">
                        +{formatNumber(entry.xpEarned)} XP · +{formatNumber(entry.goldEarned)} g{entry.lootItem ? ` · ${entry.lootItem.name}` : ''}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
