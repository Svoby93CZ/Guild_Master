import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Backpack, BookOpen, Coins, Crown, Hammer, Landmark, Map, Pickaxe, Settings, Tent, Users } from 'lucide-react';
import { useGame } from './GameContext';
import { useFeedback } from './ui/Feedback';
import HeroCard from './HeroCard';
import RecruitPanel from './RecruitPanel';
import QuestBoard from './QuestBoard';
import type { ForgeTab } from './GuildForge';
import { panelClass, sectionTitleClass } from './ui/styles';
import { cn } from '../lib/utils';
import { usePwa } from '../pwa';
import { ACHIEVEMENTS } from '../game/achievements';
import { SaveImportError, decodeSave } from '../game/save';
import { isQuestOpen } from '../game/daily';
import { formatNumber, inflect } from '../game/text';
import { POTIONS } from '../data/labels';

const GuildForge = lazy(() => import('./GuildForge'));
const GuildInventory = lazy(() => import('./GuildInventory'));
const GuildHall = lazy(() => import('./GuildHall'));
const Chronicle = lazy(() => import('./Chronicle'));
const HeroDetailModal = lazy(() => import('./HeroDetailModal'));
const SettingsModal = lazy(() => import('./SettingsModal'));
const OfflineReportModal = lazy(() => import('./OfflineReportModal'));

type Tab = 'heroes' | 'quests' | 'forge' | 'inventory' | 'guild' | 'chronicle';

const TABS: Array<{ id: Tab; label: string; icon: React.ElementType; mobileOnly?: boolean }> = [
  { id: 'heroes', label: 'Hrdinové', icon: Users, mobileOnly: true },
  { id: 'quests', label: 'Výpravy', icon: Map },
  { id: 'forge', label: 'Kovárna', icon: Hammer },
  { id: 'inventory', label: 'Sklad', icon: Backpack },
  { id: 'guild', label: 'Síň', icon: Landmark },
  { id: 'chronicle', label: 'Kronika', icon: BookOpen }
];

function Loading() {
  return <div className={cn(panelClass, 'flex-1 flex items-center justify-center text-slate-500 text-sm')}>Načítám…</div>;
}

function Resource({ icon: Icon, value, label, className, title }: { icon: React.ElementType; value: string; label: string; className: string; title?: string }) {
  return (
    <div className="flex items-center gap-1.5 bg-slate-800/50 px-2.5 @lg:px-3 py-1 rounded-full border border-slate-700 shrink-0" title={title ?? label}>
      <Icon size={13} className={className} />
      <span className={cn('font-black text-sm font-mono', className)}>{value}</span>
      <span className="hidden @3xl:inline text-[10px] uppercase text-slate-400 font-bold">{label}</span>
    </div>
  );
}

export default function GuildMaster() {
  const game = useGame();
  const { gameState, derived } = game;
  const { confirm, notify } = useFeedback();
  const pwa = usePwa();
  const [tab, setTab] = useState<Tab>('quests');
  const [forgeTab, setForgeTab] = useState<ForgeTab>('equipment');
  const [forgeFocus, setForgeFocus] = useState<string | null>(null);
  const [detailHeroId, setDetailHeroId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const centerTab = tab === 'heroes' ? 'quests' : tab;

  const knownAchievements = useRef<Set<string> | null>(null);
  const lastStatus = useRef<Record<string, string> | null>(null);

  // Nahraný postup z jiného zařízení: co v něm už bylo, se znovu neohlašuje.
  // (Efekt musí běžet před oběma následujícími.)
  useEffect(() => {
    knownAchievements.current = null;
    lastStatus.current = null;
  }, [game.generation]);

  // Oznámení o nových úspěších.
  useEffect(() => {
    const ids = Object.keys(gameState.achievements);
    if (!knownAchievements.current) {
      knownAchievements.current = new Set(ids);
      return;
    }
    ids.filter(id => !knownAchievements.current!.has(id)).forEach(id => {
      knownAchievements.current!.add(id);
      const achievement = ACHIEVEMENTS.find(a => a.id === id);
      if (achievement) notify(`${achievement.icon} Úspěch: ${achievement.name} – výnosy trvale +2 %`, 'success', { duration: 6000 });
    });
  }, [gameState.achievements, notify]);

  // Oznámení, když hrdina padne.
  useEffect(() => {
    const previous = lastStatus.current;
    if (previous) {
      gameState.heroes.forEach(hero => {
        if (hero.status === 'dead' && previous[hero.id] && previous[hero.id] !== 'dead') {
          notify(inflect(hero.gender, `💀 ${hero.name} padl(a) na výpravě. Oživit ${hero.gender === 'f' ? 'ji' : 'ho'} jde v kartě hrdiny.`), 'error', { duration: 8000 });
        }
      });
    }
    lastStatus.current = Object.fromEntries(gameState.heroes.map(h => [h.id, h.status]));
  }, [gameState.heroes, notify]);

  // Nová verze aplikace.
  useEffect(() => {
    if (!pwa.updateReady) return;
    notify('Je připravená nová verze hry.', 'info', {
      duration: 120_000,
      action: { label: 'Aktualizovat', onClick: () => { game.saveNow(); pwa.applyUpdate(); } }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pwa.updateReady]);

  // Odkaz s postupem z jiného zařízení (#import=…).
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#import=')) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    (async () => {
      try {
        const data = await decodeSave(hash);
        const ok = await confirm({
          title: 'Nahrát postup z odkazu?',
          message: `Odkaz obsahuje gildu s ${Array.isArray(data.heroes) ? data.heroes.length : 0} hrdiny a ${formatNumber(data.gold ?? 0)} zlata. Současný postup na tomhle zařízení se nahradí.`,
          confirmLabel: 'Nahrát',
          danger: true
        });
        if (ok) {
          game.importSave(data);
          notify('Postup byl nahrán.', 'success');
        }
      } catch (e) {
        notify(e instanceof SaveImportError ? e.message : 'Odkaz s postupem se nepodařilo přečíst.', 'error');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openEnhance = (itemId: string) => {
    setForgeFocus(itemId);
    setForgeTab('enhance');
    setTab('forge');
  };

  const openForge = (next: ForgeTab) => {
    setForgeTab(next);
    setTab('forge');
  };

  const idleHeroes = gameState.heroes.filter(h => h.status === 'idle' && !h.autoRepeat).length;
  const openDaily = gameState.availableQuests.filter(q => q.daily && isQuestOpen(gameState, q)).length;
  const badges: Partial<Record<Tab, number>> = { heroes: idleHeroes, quests: openDaily };

  let content: React.ReactNode;
  switch (centerTab) {
    case 'forge':
      content = <GuildForge tab={forgeTab} onTabChange={setForgeTab} focusItemId={forgeFocus} />;
      break;
    case 'inventory':
      content = <GuildInventory onEnhance={openEnhance} onOpenForge={openForge} />;
      break;
    case 'guild':
      content = <GuildHall />;
      break;
    case 'chronicle':
      content = <Chronicle />;
      break;
    default:
      content = <QuestBoard />;
  }

  return (
    <div className="h-full texture-stone text-slate-200 font-sans flex flex-col overflow-hidden">
      <header className="flex items-center gap-2 px-3 @3xl:px-6 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] gothic-panel texture-noise shrink-0 z-10">
        <div className="w-9 h-9 bg-amber-500 rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(245,158,11,0.4)] shrink-0">
          <Tent className="w-5 h-5 text-slate-900" />
        </div>
        <h1 className="hidden @lg:block text-xl font-black tracking-tighter uppercase text-amber-400 font-gothic">Guild Master</h1>
        <div className="ml-auto flex items-center gap-1.5 @lg:gap-2 min-w-0 overflow-x-auto no-scrollbar">
          <Resource icon={Coins} value={formatNumber(gameState.gold)} label="Zlato" className="text-amber-300" />
          <Resource icon={Pickaxe} value={formatNumber(derived.materialCount)} label="Suroviny" className="text-sky-300" />
          <div className="flex items-center gap-1.5 bg-slate-800/50 px-2.5 py-1 rounded-full border border-slate-700 shrink-0 text-sm font-black font-mono" title={`${POTIONS.healing.name}: ${gameState.potions.healing} · ${POTIONS.strength.name}: ${gameState.potions.strength}`}>
            <span>{POTIONS.healing.icon}</span><span className="text-emerald-300">{gameState.potions.healing}</span>
            <span>{POTIONS.strength.icon}</span><span className="text-fuchsia-300">{gameState.potions.strength}</span>
          </div>
          {gameState.renown > 0 && (
            <Resource icon={Crown} value={String(gameState.renown)} label="Sláva" className="text-amber-200" title={`Sláva: výnosy +${derived.renownBonusPercent} %`} />
          )}
        </div>
        <button
          onClick={() => setSettingsOpen(true)}
          className="p-2 rounded-full hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer shrink-0"
          title="Nastavení, ukládání a přenos postupu"
          aria-label="Nastavení"
        >
          <Settings size={18} />
        </button>
      </header>

      <div className="flex-1 min-h-0 flex gap-3 @4xl:gap-5 p-3 @4xl:p-5">
        <aside className={cn('w-full @4xl:w-[22rem] shrink-0 flex-col gap-3 min-h-0', tab === 'heroes' ? 'flex' : 'hidden', '@4xl:flex')}>
          <div className="flex justify-between items-end shrink-0">
            <h2 className={sectionTitleClass}>Hrdinové gildy</h2>
            <span className="text-xs text-amber-500 font-bold">{gameState.heroes.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-3 pr-1 pb-2 min-h-0">
            <RecruitPanel />
            {gameState.heroes.map(hero => <HeroCard key={hero.id} hero={hero} onOpenDetail={setDetailHeroId} />)}
          </div>
        </aside>

        <main className={cn('flex-1 min-w-0 min-h-0 flex-col gap-3', tab === 'heroes' ? 'hidden' : 'flex', '@4xl:flex')}>
          <nav className="hidden @4xl:flex gap-1 bg-slate-900/60 p-1.5 rounded-xl border border-slate-800/80 shrink-0" aria-label="Části gildy">
            {TABS.filter(t => !t.mobileOnly).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                aria-current={centerTab === id ? 'page' : undefined}
                className={cn(
                  'flex-1 py-2 px-3 rounded-lg font-gothic font-bold uppercase text-xs tracking-widest transition-all cursor-pointer flex items-center justify-center gap-2 relative',
                  centerTab === id ? 'bg-amber-500 text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.35)]' : 'text-slate-400 hover:text-slate-200'
                )}
              >
                <Icon size={14} /> {label}
                {(badges[id] ?? 0) > 0 && <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-amber-400" />}
              </button>
            ))}
          </nav>
          <Suspense fallback={<Loading />}>{content}</Suspense>
        </main>
      </div>

      <nav className="@4xl:hidden grid grid-cols-6 border-t border-slate-800 bg-[#0b0b0f] shrink-0 pb-[env(safe-area-inset-bottom)]" aria-label="Části gildy">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-current={tab === id ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 py-2 min-h-14 text-[10px] font-bold uppercase tracking-wide transition-colors cursor-pointer relative',
              tab === id ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
            )}
          >
            <Icon size={19} />
            <span className="truncate max-w-full px-0.5">{label}</span>
            {(badges[id] ?? 0) > 0 && (
              <span className="absolute top-1.5 left-1/2 ml-2 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center justify-center">
                {badges[id]}
              </span>
            )}
            {tab === id && <span className="absolute top-0 inset-x-3 h-0.5 bg-amber-400 rounded-b" />}
          </button>
        ))}
      </nav>

      <Suspense fallback={null}>
        {gameState.offlineReport && <OfflineReportModal report={gameState.offlineReport} onClose={game.dismissOfflineReport} />}
        {detailHeroId && <HeroDetailModal heroId={detailHeroId} onClose={() => setDetailHeroId(null)} />}
        {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      </Suspense>
    </div>
  );
}
