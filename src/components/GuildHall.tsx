import React from 'react';
import { Coins, Crown, Info, Landmark, Medal, Sparkles, Swords, Warehouse } from 'lucide-react';
import { GuildUpgrades } from '../types';
import { useGame } from './GameContext';
import { useFeedback } from './ui/Feedback';
import { buttonClass, panelClass, sectionTitleClass } from './ui/styles';
import { cn } from '../lib/utils';
import { GUILD_UPGRADE_MAX_LEVEL, guildUpgradeCost, renownBonus } from '../game/rules';
import { ACHIEVEMENTS } from '../game/achievements';
import { formatNumber } from '../game/text';

interface UpgradeInfo {
  key: keyof GuildUpgrades;
  name: string;
  icon: React.ElementType;
  description: string;
  effect: (level: number) => string;
  accent: string;
}

const UPGRADES: UpgradeInfo[] = [
  {
    key: 'treasury',
    name: 'Pokladnice',
    icon: Landmark,
    description: 'Lepší účetnictví a vyjednané smlouvy zvyšují výnos zlata ze všech výprav.',
    effect: level => `+${(level + 1) * 15} % zlata`,
    accent: 'text-amber-400 border-amber-500/40 bg-amber-950/20'
  },
  {
    key: 'warehouse',
    name: 'Sklad',
    icon: Warehouse,
    description: 'Prostornější truhly znamenají, že se z výprav donese víc surovin.',
    effect: level => `+${(level + 1) * 15} % surovin`,
    accent: 'text-emerald-400 border-emerald-500/40 bg-emerald-950/20'
  },
  {
    key: 'trainingGround',
    name: 'Cvičiště',
    icon: Swords,
    description: 'Vycvičení hrdinové zvládnou výpravu rychleji. Nejvýš však o polovinu času.',
    effect: level => `−${Math.min(50, (level + 1) * 6)} % délky výprav`,
    accent: 'text-indigo-400 border-indigo-500/40 bg-indigo-950/20'
  }
];

export default function GuildHall() {
  const { gameState, derived, buyUpgrade, prestige } = useGame();
  const { confirm } = useFeedback();
  const { stats } = gameState;
  const pending = derived.pendingRenown;
  const nextBonus = Math.round(renownBonus(gameState.renown + pending) * 100);
  const unlocked = ACHIEVEMENTS.filter(a => gameState.achievements[a.id]);

  const askPrestige = async () => {
    const ok = await confirm({
      title: 'Rozpustit gildu?',
      message: (
        <>
          <p>Gilda odejde do historie a získá <b className="text-amber-300">{pending} slávy</b> – výnosy pak stoupnou na +{nextBonus} %.</p>
          <p className="mt-2 text-slate-400">Přijdete o hrdiny, výbavu, suroviny, lektvary i zlato. Vylepšení síně, sláva, úspěchy a statistiky zůstávají.</p>
        </>
      ),
      confirmLabel: 'Rozpustit',
      danger: true
    });
    if (ok) prestige();
  };

  const lifetime = [
    { label: 'Dokončené výpravy', value: stats.questsCompleted },
    { label: 'Neúspěchy', value: stats.questsFailed },
    { label: 'Vydělané zlato', value: stats.goldEarned },
    { label: 'Výpravy družin', value: stats.partyQuestsCompleted },
    { label: 'Denní smlouvy', value: stats.dailyContractsCompleted },
    { label: 'Příhody na cestách', value: stats.eventsFound },
    { label: 'Najatí hrdinové', value: stats.heroesRecruited },
    { label: 'Vykované předměty', value: stats.itemsCrafted },
    { label: 'Mistrovské kusy', value: stats.masterworksCrafted },
    { label: 'Vylepšení v kovárně', value: stats.itemsEnhanced },
    { label: 'Uvařené lektvary', value: stats.potionsBrewed },
    { label: 'Nejvyšší úroveň', value: stats.highestHeroLevel },
    { label: 'Padlí hrdinové', value: stats.heroDeaths }
  ];

  return (
    <section className={cn(panelClass, 'flex-1 flex flex-col min-h-0')}>
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 flex flex-col gap-6 min-h-0">
        <div>
          <h2 className={sectionTitleClass}>Síň gildy</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">Vylepšení, sláva i úspěchy zůstávají i po rozpuštění gildy.</p>
        </div>

        {/* Sláva */}
        <div className="bg-slate-900/60 border border-amber-500/30 rounded-xl p-4 flex flex-col @xl:flex-row gap-4 items-start @xl:items-center justify-between">
          <div className="flex gap-4 items-center">
            <div className="w-12 h-12 rounded-lg bg-amber-950/40 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Crown size={24} />
            </div>
            <div>
              <h3 className="font-gothic font-bold text-amber-100 text-lg tracking-wide">Sláva gildy</h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                {gameState.renown} slávy · výnosy +{derived.renownBonusPercent} %
                {derived.achievementBonusPercent > 0 && ` · úspěchy +${derived.achievementBonusPercent} %`}
                {gameState.prestigeCount > 0 && ` · ${gameState.prestigeCount + 1}. období`}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 w-full @xl:w-auto">
            <button onClick={askPrestige} disabled={pending <= 0} className={buttonClass('primary', 'md')} title={pending <= 0 ? 'Hrdinové musí nasbírat aspoň 1000 XP.' : undefined}>
              <Sparkles size={14} /> {pending > 0 ? `Rozpustit za ${pending} slávy` : 'Zatím není za co'}
            </button>
            {pending > 0 && <p className="text-[10px] text-slate-500 font-bold uppercase text-center">Výnosy by stouply na +{nextBonus} %</p>}
          </div>
        </div>

        {/* Vylepšení */}
        <div className="grid grid-cols-1 @xl:grid-cols-3 gap-3">
          {UPGRADES.map(({ key, name, icon: Icon, description, effect, accent }) => {
            const level = gameState.upgrades[key];
            const maxed = level >= GUILD_UPGRADE_MAX_LEVEL;
            const cost = guildUpgradeCost(level);
            const affordable = gameState.gold >= cost;
            return (
              <article key={key} className="gothic-card rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <div className={cn('w-10 h-10 rounded-lg border flex items-center justify-center shrink-0', accent)}><Icon size={20} /></div>
                  <div className="min-w-0">
                    <h4 className="font-black text-xs text-white uppercase truncate">{name}</h4>
                    <p className="text-[10px] font-bold text-slate-500 uppercase">Stupeň {level} / {GUILD_UPGRADE_MAX_LEVEL}</p>
                  </div>
                </div>
                <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-500/70" style={{ width: `${(level / GUILD_UPGRADE_MAX_LEVEL) * 100}%` }} />
                </div>
                <p className="text-[11px] text-slate-400 font-medium leading-relaxed flex-1">{description}</p>
                <div className="text-[11px] font-black uppercase text-slate-300">{maxed ? 'Plně vylepšeno' : `Další stupeň: ${effect(level)}`}</div>
                <button onClick={() => buyUpgrade(key)} disabled={maxed || !affordable} className={buttonClass('secondary', 'sm', 'w-full')}>
                  {maxed ? 'Hotovo' : <><Coins size={12} className={affordable ? 'text-amber-400' : 'text-slate-500'} /> {formatNumber(cost)} zlata</>}
                </button>
              </article>
            );
          })}
        </div>

        {/* Úspěchy */}
        <div>
          <div className="flex items-end justify-between gap-2 mb-2">
            <h3 className={cn(sectionTitleClass, 'flex items-center gap-1.5')}><Medal size={13} /> Úspěchy {unlocked.length}/{ACHIEVEMENTS.length}</h3>
            <span className="text-[10px] font-bold text-slate-500 uppercase">Každý trvale +2 % zlata a XP</span>
          </div>
          <div className="grid grid-cols-1 @lg:grid-cols-2 @4xl:grid-cols-3 gap-2">
            {ACHIEVEMENTS.map(a => {
              const done = Boolean(gameState.achievements[a.id]);
              const progress = Math.min(a.target, a.progress(gameState));
              return (
                <div key={a.id} className={cn('rounded-xl border p-2.5 flex gap-2.5 items-center', done ? 'bg-amber-950/25 border-amber-500/40' : 'bg-slate-950/40 border-slate-800')}>
                  <span className={cn('text-xl shrink-0', !done && 'grayscale opacity-50')}>{a.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className={cn('text-xs font-black truncate', done ? 'text-amber-200' : 'text-slate-300')}>{a.name}</div>
                    <div className="text-[10px] text-slate-500 leading-snug">{a.description}</div>
                    {!done && a.target > 1 && (
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-1 flex-1 bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-amber-500/60" style={{ width: `${(progress / a.target) * 100}%` }} />
                        </div>
                        <span className="text-[9px] font-mono text-slate-500">{formatNumber(progress)}/{formatNumber(a.target)}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Statistiky */}
        <div>
          <h3 className={cn(sectionTitleClass, 'mb-2')}>Kronika čísel</h3>
          <dl className="grid grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-4 gap-2">
            {lifetime.map(({ label, value }) => (
              <div key={label} className="bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                <dt className="text-[9px] uppercase font-black text-slate-500 tracking-wider">{label}</dt>
                <dd className="text-sm font-black font-mono text-white">{formatNumber(value)}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800 text-xs text-slate-400 leading-relaxed flex gap-3">
          <Info size={16} className="text-amber-500 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-white">Jak funguje rozpuštění gildy.</span> Sláva se počítá z celkových
            zkušeností všech hrdinů – čím dál gilda došla, tím víc slávy odejde do další. Přijdete o hrdiny, vybavení,
            suroviny i zlato, ale vylepšení síně, sláva a úspěchy zůstávají, takže další gilda roste znatelně rychleji.
          </div>
        </div>
      </div>
    </section>
  );
}
