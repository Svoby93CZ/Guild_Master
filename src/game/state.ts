/**
 * Výchozí hodnoty stavu, nová hra a pomocníci, které potřebuje víc modulů
 * (deník, vývěska).
 */
import {
  GameState, GuildUpgrades, LifetimeStats, LogEntry, MaterialsInventory, PotionId, GameSettings
} from '../types';
import { INITIAL_HEROES } from '../data/constants';
import { generateId } from '../lib/utils';
import { Rng, defaultRng } from './rules';
import { questBoard } from './quests';
import { ensureDailyContracts, todaysContracts } from './daily';

export const DEFAULT_MATERIALS_INVENTORY: MaterialsInventory = {
  ironOre: 8,
  rawHide: 6,
  oakWood: 10,
  manaCrystal: 3,
  ironBar: 2,
  leatherStrap: 2,
  steelNail: 4,
  processedPlank: 2
};

export const DEFAULT_UPGRADES: GuildUpgrades = { treasury: 0, warehouse: 0, trainingGround: 0 };

export const NO_POTIONS: Record<PotionId, number> = { healing: 0, strength: 0 };

/** Nová gilda dostane do začátku dva léčivé lektvary, ať je hned vidět, k čemu jsou. */
export const STARTING_POTIONS: Record<PotionId, number> = { healing: 2, strength: 0 };

export const DEFAULT_SETTINGS: GameSettings = { autoPotions: true };

export const emptyStats = (): LifetimeStats => ({
  questsCompleted: 0,
  questsFailed: 0,
  goldEarned: 0,
  partyQuestsCompleted: 0,
  dailyContractsCompleted: 0,
  eventsFound: 0,
  heroDeaths: 0,
  heroesRecruited: 0,
  itemsCrafted: 0,
  masterworksCrafted: 0,
  itemsEnhanced: 0,
  potionsBrewed: 0,
  highestHeroLevel: 1,
  highestEnhancement: 0
});

/** Nejvýš tolik záznamů drží deník a kniha výprav. */
export const LOG_LIMIT = 50;

export const makeLog = (message: string, type: LogEntry['type'] = 'info', timestamp = Date.now()): LogEntry => ({
  id: generateId(), message, timestamp, type
});

/** Zaloguje zprávu do deníku a ořízne historii na posledních 50 záznamů. */
export const withLog = (
  state: GameState,
  message: string,
  type: LogEntry['type'] = 'info',
  timestamp = Date.now()
): GameState => ({
  ...state,
  logs: [makeLog(message, type, timestamp), ...state.logs].slice(0, LOG_LIMIT)
});

/**
 * Sladí vývěsku s aktuálními úrovněmi hrdinů a denními smlouvami.
 *
 * Nabídka úkolů je odvozená od hrdinů, takže se musí přepočítat pokaždé, když
 * někdo povýší – ať už za běhu hry, nebo při offline dopočtu.
 */
export const withQuestBoard = (state: GameState): GameState => ({
  ...state,
  availableQuests: questBoard(state.heroes, todaysContracts(state))
});

export const createNewGame = (now = Date.now(), rng: Rng = defaultRng): GameState => {
  const heroes = INITIAL_HEROES.map(h => ({ ...h, equipment: { ...h.equipment } }));
  const base: GameState = {
    gold: 150,
    materialsInventory: { ...DEFAULT_MATERIALS_INVENTORY },
    potions: { ...STARTING_POTIONS },
    heroes,
    inventory: [],
    availableQuests: [],
    logs: [makeLog('Vítejte v Guild Master! Vaše gilda je otevřena. Kovářská dílna je připravena k práci!', 'info', now)],
    completedQuests: [],
    upgrades: { ...DEFAULT_UPGRADES },
    renown: 0,
    prestigeCount: 0,
    stats: emptyStats(),
    achievements: {},
    daily: null,
    settings: { ...DEFAULT_SETTINGS },
    offlineReport: null
  };
  return withQuestBoard(ensureDailyContracts(base, now, rng));
};
