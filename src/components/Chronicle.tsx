import { useState } from 'react';
import { CheckCircle2, Coins, Gem, Pickaxe, Sparkles, Trophy, Users, XCircle } from 'lucide-react';
import { useGame } from './GameContext';
import { RarityText } from './SharedItemCard';
import { panelClass, tabClass } from './ui/styles';
import { cn } from '../lib/utils';
import { formatNumber } from '../game/text';

const time = (ts: number) => new Date(ts).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Deník gildy a kniha dokončených výprav. */
export default function Chronicle() {
  const { gameState } = useGame();
  const [tab, setTab] = useState<'journal' | 'quests'>('journal');
  const completed = gameState.completedQuests ?? [];
  const wins = completed.filter(q => q.success).length;

  return (
    <section className={cn(panelClass, 'flex-1 flex flex-col min-h-0')}>
      <div className="p-3 border-b border-slate-800/80 shrink-0 flex gap-1">
        <button onClick={() => setTab('journal')} className={tabClass(tab === 'journal', 'flex-1')}>Deník gildy</button>
        <button onClick={() => setTab('quests')} className={tabClass(tab === 'quests', 'flex-1')}>
          Kniha výprav
          {completed.length > 0 && <span className="text-[9px] px-1.5 rounded-full bg-slate-950/60 border border-current/30">{completed.length}</span>}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 min-h-0">
        {tab === 'journal' ? (
          gameState.logs.length === 0 ? (
            <p className="text-center text-slate-600 text-xs py-8 italic">Zatím žádné záznamy.</p>
          ) : (
            <ol className="flex flex-col gap-1.5">
              {gameState.logs.map(log => (
                <li key={log.id} className="text-xs font-medium bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/80 flex gap-3 items-start">
                  <span className="text-[10px] text-slate-500 font-mono mt-0.5 shrink-0">{time(log.timestamp)}</span>
                  <span className={cn(
                    'flex-1',
                    log.type === 'info' ? 'text-slate-300' : log.type === 'success' ? 'text-emerald-300' : log.type === 'warning' ? 'text-amber-300' : 'text-rose-300 font-bold'
                  )}>
                    {log.message}
                  </span>
                </li>
              ))}
            </ol>
          )
        ) : completed.length === 0 ? (
          <div className="text-center text-slate-600 text-xs py-12 italic flex flex-col items-center gap-2">
            <Trophy size={24} className="text-slate-700" />
            Zatím nebyly dokončeny žádné výpravy.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-2 bg-slate-950/40 p-2.5 rounded-xl border border-slate-800/80">
              <div className="text-center">
                <p className="text-[9px] uppercase font-black text-slate-500 tracking-wider">Posledních</p>
                <p className="text-sm font-black text-white">{completed.length}</p>
              </div>
              <div className="text-center">
                <p className="text-[9px] uppercase font-black text-slate-500 tracking-wider">Úspěšnost</p>
                <p className="text-sm font-black text-emerald-400">{Math.round((wins / completed.length) * 100)} %</p>
              </div>
              <div className="text-center">
                <p className="text-[9px] uppercase font-black text-slate-500 tracking-wider">Zlato</p>
                <p className="text-sm font-black text-amber-400">{formatNumber(completed.reduce((sum, q) => sum + q.goldEarned, 0))}</p>
              </div>
            </div>
            {completed.map(entry => (
              <article key={entry.id} className={cn(
                'p-3 rounded-xl border flex flex-col gap-1.5',
                entry.success ? 'bg-emerald-950/15 border-emerald-900/40' : 'bg-rose-950/15 border-rose-900/40'
              )}>
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <h4 className="font-black text-white text-xs uppercase tracking-tight flex items-center gap-1.5">
                      {entry.success ? <CheckCircle2 size={12} className="text-emerald-400 shrink-0" /> : <XCircle size={12} className="text-rose-400 shrink-0" />}
                      <span className="truncate">{entry.questName}</span>
                    </h4>
                    <p className="text-[10px] text-slate-400 font-medium mt-0.5 flex items-center gap-1">
                      {entry.party && <Users size={10} className="text-sky-300" />}
                      {entry.daily && <span>📅</span>}
                      <span className="text-slate-200 font-bold truncate">{entry.heroName}</span> · {time(entry.completedAt)}
                    </p>
                  </div>
                  <span className={cn('text-[9px] uppercase font-black px-1.5 py-0.5 rounded border shrink-0', entry.success ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-rose-500/10 text-rose-400 border-rose-500/30')}>
                    {entry.success ? 'Úspěch' : 'Neúspěch'}
                  </span>
                </div>
                {entry.success ? (
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-mono font-bold">
                    <span className="flex items-center gap-0.5 bg-slate-950/40 text-amber-400 px-1.5 py-0.5 rounded"><Coins size={10} /> +{formatNumber(entry.goldEarned)}</span>
                    <span className="flex items-center gap-0.5 bg-slate-950/40 text-indigo-300 px-1.5 py-0.5 rounded"><Sparkles size={10} /> +{formatNumber(entry.xpEarned)} XP</span>
                    {entry.materialsEarned > 0 && <span className="flex items-center gap-0.5 bg-slate-950/40 text-sky-300 px-1.5 py-0.5 rounded"><Pickaxe size={10} /> +{formatNumber(entry.materialsEarned)}</span>}
                    {(entry.manaCrystalsEarned ?? 0) > 0 && <span className="flex items-center gap-0.5 bg-fuchsia-950/40 text-fuchsia-300 px-1.5 py-0.5 rounded"><Gem size={10} /> +{entry.manaCrystalsEarned}</span>}
                    {entry.lootItem && <span className={cn('bg-slate-950/40 px-1.5 py-0.5 rounded', RarityText[entry.lootItem.rarity])}>🎁 {entry.lootItem.name}</span>}
                  </div>
                ) : (
                  <p className="text-[10px] text-rose-300/90 italic">Výprava selhala, hrdinové se vrátili zranění.</p>
                )}
                {entry.eventText && <p className="text-[10px] text-amber-200/90">🍀 {entry.eventText}</p>}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
