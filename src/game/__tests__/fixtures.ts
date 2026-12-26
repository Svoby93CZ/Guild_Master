/** Společné pomocníky testů: hrdina, úkol, stav hry a předvídatelná náhoda. */
import { GameState, GuildUpgrades, Hero, InventoryItem, Quest } from '../../types';
import { Rng } from '../rules';
import { createNewGame } from '../state';

export const hero = (over: Partial<Hero> = {}): Hero => ({
  id: 'h1',
  name: 'Grom',
  heroClass: 'warrior',
  gender: 'm',
  level: 1,
  xp: 0,
  maxHp: 50,
  currentHp: 50,
  baseAttack: 8,
  baseDefense: 5,
  equipment: { weapon: null, armor: null },
  status: 'idle',
  activeQuestId: null,
  questStartTime: null,
  partyIds: null,
  autoRepeat: false,
  repeatQuestId: null,
  repeatPartyIds: null,
  elixir: false,
  ...over
});

export const quest = (over: Partial<Quest> = {}): Quest => ({
  id: 'q1',
  name: 'Krysy',
  description: '',
  kind: 'combat',
  levelReq: 1,
  durationMs: 6000,
  difficulty: 20,
  rewards: { xp: 15, gold: 12, materials: 2, itemDropChance: 0.25, possibleLootIds: [] },
  ...over
});

export const item = (over: Partial<InventoryItem> = {}): InventoryItem => ({
  id: 'w',
  instanceId: 'w1',
  name: 'Meč',
  type: 'weapon',
  rarity: 'common',
  attack: 10,
  defense: 0,
  value: 10,
  ...over
});

export const upgrades = (over: Partial<GuildUpgrades> = {}): GuildUpgrades =>
  ({ treasury: 0, warehouse: 0, trainingGround: 0, ...over });

/** Pevný čas – 1. 3. 2025 10:00 místního času. */
export const NOW = new Date(2025, 2, 1, 10, 0, 0).getTime();

/** Generátor, který vždy vrací stejné číslo. 0.5 = úspěch, bez kořisti, bez příhody. */
export const constant = (value: number): Rng => () => value;

/** Generátor, který postupně vrací zadaná čísla a pak opakuje poslední. */
export const sequence = (...values: number[]): Rng => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};

/** Deterministický pseudonáhodný generátor (mulberry32). */
export const seeded = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Nová hra s pevným časem a náhodou, volitelně s upravenými hrdiny. */
export const game = (over: Partial<GameState> = {}): GameState => ({
  ...createNewGame(NOW, constant(0.5)),
  ...over
});
