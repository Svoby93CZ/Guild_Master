import { Suspense, lazy, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Coins, Gift, Lock, Skull, Sparkles, Star, Swords, Users } from 'lucide-react';
import { Hero, Quest, QuestKind } from '../types';
import { useGame } from './GameContext';
import { useFeedback } from './ui/Feedback';
import { buttonClass, chanceClass, panelClass, sectionTitleClass, tabClass } from './ui/styles';
import { cn } from '../lib/utils';
import { useNow } from '../hooks/useNow';
import {
  effectiveQuestDuration, goldMultiplier, hasAffinity, materialMultiplier, successChance, survivesFailure, yieldBonus
} from '../game/rules';
import { highestLevel } from '../game/quests';
import { isQuestOpen, msUntilNextDay } from '../game/daily';
import { achievementCount } from '../game/achievements';
import { KIND_LABELS } from '../data/labels';
import { formatDuration, formatNumber, inflect } from '../game/text';

const PartyPicker = lazy(() => import('./PartyPicker'));

type KindFilter = QuestKind | 'all';

function DailyCountdown() {
  const now = useNow(1000);
  return <span className="font-mono">{formatDuration(msUntilNextDay(now))}</span>;
}

function HeroButton({ hero, quest }: { hero: Hero; quest: Quest }) {
  const { startQuest } = useGame();
  const { confirm } = useFeedback();
  const chance = successChance(hero, quest);
  const affinity = hasAffinity(hero, quest);
  const deadly = !survivesFailure(hero);

  const send = async () => {
    if (deadly) {
      const ok = await confirm({
        title: 'Riskantní výprava',
        message: inflect(hero.gender, `${hero.name} má jen ${Math.floor(hero.currentHp)} HP. Když výprava selže (šance ${Math.round((1 - chance) * 100)} %), padne. Vyslat i tak?`),
        confirmLabel: 'Vyslat',
        danger: true
      });
      if (!ok) return;
    }
    startQuest([hero.id], quest.id);
  };

  return (
    <button
      onClick={send}
      className={cn(
        buttonClass('primary', 'sm', 'w-full justify-between normal-case tracking-normal text-[12px] px-2.5'),
        deadly && 'bg-rose-400 hover:bg-rose-300 shadow-[0_3px_0_#9f1239]'
      )}
      title={`${hero.name}: šance ${Math.round(chance * 100)} %${affinity ? ' · výprava sedí povolání (+25 %)' : ''}${deadly ? ' · při neúspěchu padne!' : ''}`}
    >
      <span className="flex items-center gap-1 min-w-0">
        <span className="truncate font-black">{hero.name}</span>
        {affinity && <Star size={11} className="shrink-0 fill-current" />}
        {deadly && <Skull size={11} className="shrink-0" />}
      </span>
      <span className={cn('font-mono font-black px-1.5 rounded bg-slate-950/80', chanceClass(chance))}>{Math.round(chance * 100)} %</span>
    </button>
  );
}

function QuestCard({ quest, onPickParty }: { quest: Quest; onPickParty: (quest: Quest) => void }) {
  const { gameState } = useGame();
  const top = highestLevel(gameState.heroes);
  const locked = top < quest.levelReq;
  const open = isQuestOpen(gameState, quest);
  const kind = KIND_LABELS[quest.kind];

  const bonus = yieldBonus(gameState.renown, achievementCount(gameState));
  const gold = Math.round(quest.rewards.gold * goldMultiplier(gameState.upgrades, bonus));
  const xp = Math.round(quest.rewards.xp * (1 + bonus));
  const materials = Math.round(quest.rewards.materials * materialMultiplier(gameState.upgrades));
  const duration = effectiveQuestDuration(quest, gameState.upgrades);

  const ready = gameState.heroes.filter(h => h.status === 'idle' && h.level >= quest.levelReq);
  const onTheWay = gameState.heroes.filter(h => h.status === 'questing' && h.activeQuestId === quest.id);

  return (
    <article className={cn(
      'gothic-card p-4 rounded-xl flex flex-col @2xl:flex-row gap-4 justify-between',
      quest.daily && open && 'border-amber-500/40',
      locked && 'opacity-60'
    )}>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
          <span className={cn('text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border', kind.className)}>
            {kind.icon} {kind.name}
          </span>
          <span className={cn(
            'text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border flex items-center gap-1',
            locked ? 'text-rose-300 border-rose-500/40 bg-rose-950/30' : 'text-amber-400 border-amber-500/30 bg-slate-800'
          )}>
            {locked && <Lock size={9} />} Úroveň {quest.levelReq}
          </span>
          {quest.party && (
            <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border text-sky-300 border-sky-500/40 bg-sky-950/30 flex items-center gap-1">
              <Users size={10} /> Družina {quest.party.min}–{quest.party.max}
            </span>
          )}
          {quest.daily && (
            <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border text-amber-200 border-amber-400/50 bg-amber-950/40">
              📅 Jen dnes
            </span>
          )}
        </div>
        <h3 className="font-gothic font-bold text-amber-100 text-lg tracking-wide leading-tight">{quest.name}</h3>
        <p className="text-slate-400 text-xs mt-1 font-medium line-clamp-2 @2xl:line-clamp-none">{quest.description}</p>

        <dl className="grid grid-cols-4 gap-1.5 mt-3">
          <div className="bg-slate-800/50 p-1.5 rounded-lg border border-slate-700/70 text-center">
            <dt className="text-[9px] uppercase font-black text-slate-500 flex items-center justify-center gap-0.5"><Swords size={9} /> Obtížnost</dt>
            <dd className="text-sm font-black text-rose-300">{formatNumber(quest.difficulty)}</dd>
          </div>
          <div className="bg-slate-800/50 p-1.5 rounded-lg border border-slate-700/70 text-center">
            <dt className="text-[9px] uppercase font-black text-slate-500 flex items-center justify-center gap-0.5"><Coins size={9} /> Zlato</dt>
            <dd className="text-sm font-black text-amber-300">{formatNumber(gold)}</dd>
          </div>
          <div className="bg-slate-800/50 p-1.5 rounded-lg border border-slate-700/70 text-center">
            <dt className="text-[9px] uppercase font-black text-slate-500 flex items-center justify-center gap-0.5"><Sparkles size={9} /> XP</dt>
            <dd className="text-sm font-black text-indigo-300">{formatNumber(xp)}</dd>
          </div>
          <div className="bg-slate-800/50 p-1.5 rounded-lg border border-slate-700/70 text-center">
            <dt className="text-[9px] uppercase font-black text-slate-500 flex items-center justify-center gap-0.5"><Clock size={9} /> Trvání</dt>
            <dd className="text-sm font-black text-sky-300 whitespace-nowrap">{formatDuration(duration)}</dd>
          </div>
        </dl>
        <p className="text-[10px] text-slate-500 font-semibold mt-1.5 flex flex-wrap gap-x-3">
          <span>⛏️ ~{formatNumber(materials)} surovin</span>
          {quest.rewards.itemDropChance > 0 && (
            <span className="flex items-center gap-1">
              <Gift size={10} /> kořist {Math.round(quest.rewards.itemDropChance * 100)} %
              {quest.rewards.itemLevel ? ` · úr. ${quest.rewards.itemLevel}` : ''}
            </span>
          )}
          {onTheWay.length > 0 && <span className="text-indigo-300">Na cestě: {onTheWay.map(h => h.name).join(', ')}</span>}
        </p>
      </div>

      <div className="flex flex-col gap-1.5 @2xl:w-52 shrink-0">
        {!open ? (
          <div className="flex items-center justify-center gap-1.5 text-xs font-black uppercase text-emerald-300 border border-emerald-500/40 bg-emerald-950/30 rounded-lg p-2.5">
            <CheckCircle2 size={14} /> Dnes splněno
          </div>
        ) : locked ? (
          <div className="text-[11px] text-slate-500 font-bold uppercase text-center border-2 border-dashed border-slate-700 p-2.5 rounded-lg">
            Potřeba úroveň {quest.levelReq}
          </div>
        ) : quest.party ? (
          <>
            <button
              onClick={() => onPickParty(quest)}
              disabled={ready.length < quest.party.min}
              className={buttonClass('primary', 'md', 'w-full')}
            >
              <Users size={14} /> Sestavit družinu
            </button>
            <p className="text-[10px] text-slate-500 text-center font-semibold">
              {ready.length < quest.party.min
                ? `Chce aspoň ${quest.party.min} volné hrdiny na úrovni ${quest.levelReq}+`
                : `Volní hrdinové: ${ready.length}`}
            </p>
          </>
        ) : ready.length > 0 ? (
          <>
            <p className="text-[10px] font-black uppercase text-slate-500 tracking-widest text-center @2xl:text-left">Vyslat · šance</p>
            {ready.map(hero => <HeroButton key={hero.id} hero={hero} quest={quest} />)}
          </>
        ) : (
          <div className="text-[11px] text-slate-600 font-bold uppercase text-center border-2 border-dashed border-slate-700 p-2.5 rounded-lg">
            Nikdo volný
          </div>
        )}
      </div>
    </article>
  );
}

/** Pořadí: dostupné od nejtěžších, za nimi zamčené od nejbližších. */
const sortQuests = (quests: Quest[], top: number) =>
  [...quests].sort((a, b) => {
    const lockedA = a.levelReq > top;
    const lockedB = b.levelReq > top;
    if (lockedA !== lockedB) return lockedA ? 1 : -1;
    return lockedA ? a.levelReq - b.levelReq || a.difficulty - b.difficulty : b.levelReq - a.levelReq || b.difficulty - a.difficulty;
  });

export default function QuestBoard() {
  const { gameState } = useGame();
  const [filter, setFilter] = useState<KindFilter>('all');
  const [showEasy, setShowEasy] = useState(false);
  const [partyQuest, setPartyQuest] = useState<Quest | null>(null);
  const top = highestLevel(gameState.heroes);
  // Úkol je „snadný“, až když je pod úrovní všech hrdinů – nováček v gildě
  // musí na vývěsce vidět, kam může vyrazit.
  const lowest = gameState.heroes.length > 0 ? Math.min(...gameState.heroes.map(h => h.level)) : 1;

  const { daily, party, solo, hiddenEasy } = useMemo(() => {
    const matches = (q: Quest) => filter === 'all' || q.kind === filter;
    const all = gameState.availableQuests.filter(matches);
    const busy = new Set(gameState.heroes.map(h => h.activeQuestId));
    const easy = (q: Quest) => !q.daily && q.levelReq < lowest - 6 && !busy.has(q.id);
    const visible = all.filter(q => showEasy || !easy(q));
    return {
      daily: visible.filter(q => q.daily),
      party: sortQuests(visible.filter(q => q.party && !q.daily), top),
      solo: sortQuests(visible.filter(q => !q.party && !q.daily), top),
      hiddenEasy: all.filter(easy).length
    };
  }, [gameState.availableQuests, gameState.heroes, filter, showEasy, top, lowest]);

  return (
    <section className={cn(panelClass, 'flex-1 flex flex-col min-h-0')}>
      <div className="flex flex-wrap items-center gap-2 p-3 border-b border-slate-800/80 shrink-0">
        <h2 className={cn(sectionTitleClass, 'mr-auto')}>Vývěska výprav</h2>
        <div className="flex gap-1 bg-slate-950/50 p-1 rounded-lg border border-slate-800 overflow-x-auto">
          <button onClick={() => setFilter('all')} className={tabClass(filter === 'all', 'py-1')}>Vše</button>
          {(Object.keys(KIND_LABELS) as QuestKind[]).map(kind => (
            <button key={kind} onClick={() => setFilter(kind)} className={tabClass(filter === kind, 'py-1')} title={KIND_LABELS[kind].name}>
              {KIND_LABELS[kind].icon}<span className="hidden @md:inline">{KIND_LABELS[kind].name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 flex flex-col gap-5 min-h-0">
        {daily.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className={cn(sectionTitleClass, 'text-amber-300 flex items-center gap-1.5')}><CalendarClock size={13} /> Denní smlouvy</h3>
              <span className="text-[10px] text-slate-500 font-bold uppercase">Nové za <DailyCountdown /></span>
            </div>
            {daily.map(q => <QuestCard key={q.id} quest={q} onPickParty={setPartyQuest} />)}
          </div>
        )}

        {party.length > 0 && (
          <div className="flex flex-col gap-3">
            <h3 className={cn(sectionTitleClass, 'text-sky-300 flex items-center gap-1.5')}><Users size={13} /> Výpravy družin</h3>
            {gameState.heroes.length < 2 && (
              <p className="text-xs text-slate-500">Na výpravu družiny jsou potřeba aspoň dva hrdinové – najmout je jde v seznamu hrdinů.</p>
            )}
            {party.map(q => <QuestCard key={q.id} quest={q} onPickParty={setPartyQuest} />)}
          </div>
        )}

        <div className="flex flex-col gap-3">
          <h3 className={sectionTitleClass}>Úkoly</h3>
          {solo.map(q => <QuestCard key={q.id} quest={q} onPickParty={setPartyQuest} />)}
          {solo.length === 0 && <p className="text-xs text-slate-500 italic">Žádné úkoly tohoto typu.</p>}
        </div>

        {hiddenEasy > 0 && (
          <button onClick={() => setShowEasy(true)} className={buttonClass('ghost', 'sm', 'self-center')}>
            Ukázat {hiddenEasy} snadných úkolů
          </button>
        )}
        {showEasy && (
          <button onClick={() => setShowEasy(false)} className={buttonClass('ghost', 'sm', 'self-center')}>
            Skrýt snadné úkoly
          </button>
        )}
      </div>

      {partyQuest && (
        <Suspense fallback={null}>
          <PartyPicker quest={partyQuest} onClose={() => setPartyQuest(null)} />
        </Suspense>
      )}
    </section>
  );
}
