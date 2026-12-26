/**
 * Úspěchy – dlouhodobé cíle. Každý odemčený úspěch trvale přidá 2 % ke zlatu
 * i XP a zůstává i po rozpuštění gildy.
 */
import { GameState } from '../types';
import { GUILD_UPGRADE_MAX_LEVEL, ACHIEVEMENT_BONUS } from './rules';
import { emptyStats, withLog } from './state';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  target: number;
  /** Aktuální postup k cíli. */
  progress: (state: GameState) => number;
}

const stats = (s: GameState) => s.stats ?? emptyStats();

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_quest', icon: '🥾', name: 'První krůčky', description: 'Úspěšně dokonči první výpravu.', target: 1, progress: s => stats(s).questsCompleted },
  { id: 'quests_100', icon: '📜', name: 'Ostřílená gilda', description: 'Dokonči 100 výprav.', target: 100, progress: s => stats(s).questsCompleted },
  { id: 'quests_1000', icon: '🏆', name: 'Legenda vývěsky', description: 'Dokonči 1 000 výprav.', target: 1000, progress: s => stats(s).questsCompleted },
  { id: 'gold_10k', icon: '💰', name: 'Plná pokladnice', description: 'Vydělej na výpravách celkem 10 000 zlata.', target: 10_000, progress: s => stats(s).goldEarned },
  { id: 'gold_1m', icon: '👑', name: 'Zlatý důl', description: 'Vydělej na výpravách celkem milion zlata.', target: 1_000_000, progress: s => stats(s).goldEarned },
  { id: 'level_10', icon: '⭐', name: 'Zkušený dobrodruh', description: 'Dostaň hrdinu na 10. úroveň.', target: 10, progress: s => stats(s).highestHeroLevel },
  { id: 'level_25', icon: '🌟', name: 'Hrdina pověstí', description: 'Dostaň hrdinu na 25. úroveň.', target: 25, progress: s => stats(s).highestHeroLevel },
  { id: 'level_50', icon: '💫', name: 'Živoucí legenda', description: 'Dostaň hrdinu na 50. úroveň.', target: 50, progress: s => stats(s).highestHeroLevel },
  { id: 'guild_3', icon: '🛡️', name: 'Gilda roste', description: 'Měj v gildě najednou tři hrdiny.', target: 3, progress: s => s.heroes.length },
  { id: 'guild_6', icon: '🏰', name: 'Silná gilda', description: 'Měj v gildě najednou šest hrdinů.', target: 6, progress: s => s.heroes.length },
  { id: 'all_classes', icon: '🎭', name: 'Pestrá sestava', description: 'Měj v gildě válečníka, tuláka i mága.', target: 3, progress: s => new Set(s.heroes.map(h => h.heroClass)).size },
  { id: 'craft_first', icon: '🔨', name: 'Kovářský učeň', description: 'Vykov první předmět.', target: 1, progress: s => stats(s).itemsCrafted },
  { id: 'masterwork', icon: '✨', name: 'Mistrovské dílo', description: 'Vykov mistrovský předmět.', target: 1, progress: s => stats(s).masterworksCrafted },
  { id: 'enhance_5', icon: '⚒️', name: 'Brusič', description: 'Vylepši předmět na +5.', target: 5, progress: s => stats(s).highestEnhancement },
  { id: 'enhance_10', icon: '💎', name: 'Dokonalost', description: 'Vylepši předmět na +10.', target: 10, progress: s => stats(s).highestEnhancement },
  { id: 'potions_20', icon: '🧪', name: 'Alchymista', description: 'Uvař 20 lektvarů.', target: 20, progress: s => stats(s).potionsBrewed },
  { id: 'party_first', icon: '🤝', name: 'Síla v jednotě', description: 'Dokonči výpravu družiny.', target: 1, progress: s => stats(s).partyQuestsCompleted },
  { id: 'party_25', icon: '⚔️', name: 'Bratrstvo meče', description: 'Dokonči 25 výprav družiny.', target: 25, progress: s => stats(s).partyQuestsCompleted },
  { id: 'daily_first', icon: '📅', name: 'Spolehlivý partner', description: 'Splň denní smlouvu.', target: 1, progress: s => stats(s).dailyContractsCompleted },
  { id: 'daily_25', icon: '🗓️', name: 'Stálý dodavatel', description: 'Splň 25 denních smluv.', target: 25, progress: s => stats(s).dailyContractsCompleted },
  { id: 'events_10', icon: '🍀', name: 'Šťastlivec', description: 'Zažij cestou 10 náhodných příhod.', target: 10, progress: s => stats(s).eventsFound },
  {
    id: 'upgrade_max', icon: '🏛️', name: 'Mistr stavitel', description: 'Vylepši budovu gildy na nejvyšší stupeň.', target: GUILD_UPGRADE_MAX_LEVEL,
    progress: s => Math.max(s.upgrades.treasury, s.upgrades.warehouse, s.upgrades.trainingGround)
  },
  { id: 'prestige_1', icon: '🔄', name: 'Nový začátek', description: 'Rozpusť gildu výměnou za slávu.', target: 1, progress: s => s.prestigeCount },
  { id: 'prestige_5', icon: '🏵️', name: 'Dynastie', description: 'Rozpusť gildu pětkrát.', target: 5, progress: s => s.prestigeCount },
  { id: 'fallen', icon: '🕯️', name: 'Draze vykoupené', description: 'Přijdi na výpravě o hrdinu.', target: 1, progress: s => stats(s).heroDeaths }
];

export const achievementCount = (state: Pick<GameState, 'achievements'>): number =>
  Object.keys(state.achievements ?? {}).length;

/** Bonus ke zlatu a XP z úspěchů v procentech. */
export const achievementBonusPercent = (state: Pick<GameState, 'achievements'>): number =>
  Math.round(achievementCount(state) * ACHIEVEMENT_BONUS * 100);

/**
 * Odemkne úspěchy, jejichž cíl je splněný, a zapíše je do deníku. Vrací stav
 * beze změny, když se nic nového neodemklo.
 */
export const checkAchievements = (state: GameState, now = Date.now()): GameState => {
  const unlocked = ACHIEVEMENTS.filter(a => !state.achievements?.[a.id] && a.progress(state) >= a.target);
  if (unlocked.length === 0) return state;
  let next: GameState = {
    ...state,
    achievements: { ...(state.achievements ?? {}), ...Object.fromEntries(unlocked.map(a => [a.id, now])) }
  };
  unlocked.forEach(a => {
    next = withLog(next, `🏅 Úspěch odemčen: ${a.name} – ${a.description} Výnosy trvale +2 %.`, 'success', now);
  });
  return next;
};
