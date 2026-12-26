/**
 * Denní smlouvy – každý den tři zakázky s vyšší odměnou, které jde splnit jen
 * jednou. Smlouvy se vylosují při prvním spuštění dne podle úrovně nejlepšího
 * hrdiny a uloží se, takže se během dne nemění.
 */
import { GameState, Quest, QuestKind } from '../types';
import {
  INITIAL_QUESTS, LOOT_BY_KIND, LEGENDARY_LOOT_BY_KIND, DAILY_PATRONS, DAILY_TASKS
} from '../data/constants';
import { Rng, defaultRng } from './rules';
import { contractStats, highestLevel, FIRST_GENERATED_LEVEL } from './quests';

/** Místní datum ve tvaru RRRR-MM-DD. */
export const localDayKey = (now: number): string => {
  const d = new Date(now);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

/** Kolik zbývá do místní půlnoci, kdy se smlouvy obnoví. */
export const msUntilNextDay = (now: number): number => {
  const d = new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return Math.max(0, next - now);
};

const dailyPrefix = (day: string) => `daily_${day}_`;

interface DailyTier {
  label: string;
  levelOffset: number;
  difficulty: number;
  duration: number;
  gold: number;
  xp: number;
  materials: number;
  drop: number;
  legendary: boolean;
  itemLevelOffset: number;
}

const DAILY_TIERS: DailyTier[] = [
  { label: 'Rychlá zakázka', levelOffset: -2, difficulty: 0.9, duration: 0.5, gold: 2, xp: 1.5, materials: 1.5, drop: 0.5, legendary: false, itemLevelOffset: 0 },
  { label: 'Cechovní zakázka', levelOffset: 0, difficulty: 1, duration: 1, gold: 3, xp: 2, materials: 2, drop: 1, legendary: false, itemLevelOffset: 1 },
  { label: 'Výzva dne', levelOffset: 0, difficulty: 1.35, duration: 1.5, gold: 5, xp: 3, materials: 3, drop: 1, legendary: true, itemLevelOffset: 2 }
];

/** Parametry běžného úkolu na dané úrovni – z nich se odvozují denní smlouvy. */
const baseForLevel = (level: number) => {
  if (level >= FIRST_GENERATED_LEVEL) return { ...contractStats(level), loot: null as string[] | null };
  const handWritten = INITIAL_QUESTS
    .filter(q => q.levelReq <= level)
    .sort((a, b) => b.difficulty - a.difficulty)[0];
  return {
    difficulty: handWritten.difficulty,
    durationMs: handWritten.durationMs,
    xp: handWritten.rewards.xp,
    gold: handWritten.rewards.gold,
    materials: handWritten.rewards.materials,
    loot: handWritten.rewards.possibleLootIds
  };
};

const pick = <T,>(list: T[], rng: Rng): T => list[Math.floor(rng() * list.length) % list.length];

/** Vylosuje tři denní smlouvy pro gildu, jejíž nejlepší hrdina má úroveň `top`. */
export const generateDailyContracts = (day: string, top: number, rng: Rng = defaultRng): Quest[] => {
  const kinds: QuestKind[] = ['combat', 'stealth', 'arcane'];
  // Zamíchat typy, aby každý den připadly zakázkám jinak.
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }

  return DAILY_TIERS.map((tier, index) => {
    const kind = kinds[index];
    const level = Math.max(1, top + tier.levelOffset);
    const base = baseForLevel(level);
    const task = pick(DAILY_TASKS[kind], rng);
    const patron = pick(DAILY_PATRONS, rng);
    const generatedLevel = level >= FIRST_GENERATED_LEVEL;
    const loot = generatedLevel
      ? (tier.legendary ? LEGENDARY_LOOT_BY_KIND[kind] : LOOT_BY_KIND[kind])
      : (tier.legendary ? LOOT_BY_KIND[kind] : base.loot ?? LOOT_BY_KIND[kind]);

    return {
      id: `${dailyPrefix(day)}${index}`,
      name: `${tier.label}: ${task}`,
      description: `${patron} nabízí gildě dobře placenou zakázku – ${task}. Nabídka platí jen dnes.`,
      kind,
      daily: true,
      levelReq: level,
      durationMs: Math.max(5000, Math.round(base.durationMs * tier.duration)),
      difficulty: Math.max(1, Math.round(base.difficulty * tier.difficulty)),
      rewards: {
        xp: Math.round(base.xp * tier.xp),
        gold: Math.round(base.gold * tier.gold),
        materials: Math.round(base.materials * tier.materials),
        itemDropChance: tier.drop,
        possibleLootIds: loot,
        ...(generatedLevel ? { itemLevel: level + tier.itemLevelOffset } : {})
      }
    };
  });
};

/**
 * Zajistí, že stav má smlouvy pro dnešek. Včerejší smlouvy zůstanou jen tehdy,
 * když je na nich ještě někdo na cestě – aby šly v klidu dokončit.
 */
export const ensureDailyContracts = (state: GameState, now: number, rng: Rng = defaultRng): GameState => {
  const day = localDayKey(now);
  if (state.daily && state.daily.day === day) return state;
  const onTheRoad = new Set(state.heroes.map(h => h.activeQuestId).filter(Boolean) as string[]);
  const carried = (state.daily?.quests ?? []).filter(q => onTheRoad.has(q.id));
  const fresh = generateDailyContracts(day, highestLevel(state.heroes), rng);
  return { ...state, daily: { day, quests: [...fresh, ...carried], claimed: [] } };
};

/** Dnešní smlouvy (bez dobíhajících včerejších). */
export const todaysContracts = (state: Pick<GameState, 'daily'>): Quest[] => {
  if (!state.daily) return [];
  const prefix = dailyPrefix(state.daily.day);
  return state.daily.quests.filter(q => q.id.startsWith(prefix));
};

/** Je denní smlouva ještě k mání? Běžné úkoly jsou k mání vždy. */
export const isQuestOpen = (state: Pick<GameState, 'daily'>, quest: Quest): boolean => {
  if (!quest.daily) return true;
  if (!state.daily) return false;
  return quest.id.startsWith(dailyPrefix(state.daily.day)) && !state.daily.claimed.includes(quest.id);
};
