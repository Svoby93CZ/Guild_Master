/**
 * Akce hráče jako čisté funkce `(stav, …) → nový stav`.
 *
 * Hook `useGameEngine` je jen napojí na React. Žádná akce neotevírá dialogy
 * ani nesahá na úložiště – potvrzení (třeba před rozpuštěním gildy) řeší
 * rozhraní předem. Neplatná akce (málo zlata, hrdina na cestě…) vrací stav
 * beze změny.
 */
import {
  GameState, Gender, GuildUpgrades, Hero, HeroClass, InventoryItem, PotionId, GameSettings
} from '../types';
import { POTIONS, classLabel } from '../data/labels';
import { generateId } from '../lib/utils';
import {
  CLASS_BASE_STATS, GUILD_UPGRADE_MAX_LEVEL, enhancementOf, guildUpgradeCost, healCost, itemPower, itemValue,
  recruitCost, renownBonus, renownFromRun
} from './rules';
import { generateDailyContracts, isQuestOpen } from './daily';
import { lookupQuest } from './simulation';
import { createNewGame, emptyStats, withLog, withQuestBoard } from './state';
import { heroWord, inflect, listNames, formatNumber } from './text';

const updateHero = (state: GameState, heroId: string, fn: (h: Hero) => Hero): GameState => ({
  ...state,
  heroes: state.heroes.map(h => (h.id === heroId ? fn(h) : h))
});

// ---------------------------------------------------------------------------
// Výbava
// ---------------------------------------------------------------------------

export const equipItem = (state: GameState, heroId: string, itemInstanceId: string, now = Date.now()): GameState => {
  const hero = state.heroes.find(h => h.id === heroId);
  const item = state.inventory.find(i => i.instanceId === itemInstanceId);
  if (!hero || !item || hero.status === 'questing') return state;
  const slot = item.type;
  const previous = hero.equipment[slot];
  const inventory = state.inventory.filter(i => i.instanceId !== itemInstanceId);
  if (previous) inventory.push(previous);
  return withLog(
    { ...updateHero(state, heroId, h => ({ ...h, equipment: { ...h.equipment, [slot]: item } })), inventory },
    inflect(hero.gender, `${hero.name} vybavil(a) ${item.name}.`),
    'info',
    now
  );
};

export const unequipItem = (state: GameState, heroId: string, slot: 'weapon' | 'armor', now = Date.now()): GameState => {
  const hero = state.heroes.find(h => h.id === heroId);
  const item = hero?.equipment[slot];
  if (!hero || !item || hero.status === 'questing') return state;
  return withLog(
    {
      ...updateHero(state, heroId, h => ({ ...h, equipment: { ...h.equipment, [slot]: null } })),
      inventory: [...state.inventory, item]
    },
    inflect(hero.gender, `${hero.name} sundal(a) ${item.name}.`),
    'info',
    now
  );
};

/** Nasadí hrdinovi nejsilnější zbraň a zbroj z truhly, pokud jsou lepší než ta jeho. */
export const equipBest = (state: GameState, heroId: string, now = Date.now()): GameState => {
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero || hero.status === 'questing') return state;
  let next = state;
  (['weapon', 'armor'] as const).forEach(slot => {
    const current = next.heroes.find(h => h.id === heroId)!.equipment[slot];
    const best = next.inventory
      .filter(i => i.type === slot)
      .reduce<InventoryItem | null>((top, i) => (!top || itemPower(i) > itemPower(top) ? i : top), null);
    if (best && (!current || itemPower(best) > itemPower(current))) {
      next = equipItem(next, heroId, best.instanceId, now);
    }
  });
  return next;
};

/** Pomohl by předmět aspoň jednomu hrdinovi (prázdný slot nebo slabší výbava)? */
export const isUpgradeForAnyone = (item: InventoryItem, heroes: Hero[]): boolean =>
  heroes.some(h => {
    const current = h.equipment[item.type];
    return !current || itemPower(item) > itemPower(current);
  });

/**
 * Předměty z truhly, které žádný hrdina nevyužije. Každý hrdina potřebuje
 * v každém slotu jen jeden kus: nejslaběji vybavený dostane nejlepší kousek,
 * další hrdina druhý nejlepší atd. Co nezbude na žádného hrdinu, je
 * nepotřebné. Vylepšené předměty se sem nikdy nepočítají.
 */
export const surplusItems = (inventory: InventoryItem[], heroes: Hero[]): InventoryItem[] => {
  const keep = new Set<string>();
  (['weapon', 'armor'] as const).forEach(slot => {
    const candidates = inventory
      .filter(i => i.type === slot)
      .sort((a, b) => itemPower(b) - itemPower(a));
    const current = heroes
      .map(h => (h.equipment[slot] ? itemPower(h.equipment[slot]!) : -Infinity))
      .sort((a, b) => a - b);
    let next = 0;
    for (const power of current) {
      const candidate = candidates[next];
      if (!candidate || itemPower(candidate) <= power) break;
      keep.add(candidate.instanceId);
      next++;
    }
  });
  return inventory.filter(i => !keep.has(i.instanceId) && enhancementOf(i) === 0);
};

export const sellItems = (state: GameState, instanceIds: string[], now = Date.now()): GameState => {
  const ids = new Set(instanceIds);
  const sold = state.inventory.filter(i => ids.has(i.instanceId));
  if (sold.length === 0) return state;
  const earned = sold.reduce((sum, i) => sum + itemValue(i), 0);
  const message = sold.length === 1
    ? `Předmět ${sold[0].name} byl prodán za ${formatNumber(earned)} zlata.`
    : `Prodáno ${sold.length} předmětů za ${formatNumber(earned)} zlata.`;
  return withLog(
    { ...state, gold: state.gold + earned, inventory: state.inventory.filter(i => !ids.has(i.instanceId)) },
    message,
    'info',
    now
  );
};

export const sellItem = (state: GameState, instanceId: string, now = Date.now()): GameState =>
  sellItems(state, [instanceId], now);

// ---------------------------------------------------------------------------
// Výpravy
// ---------------------------------------------------------------------------

export type StartCheck = { ok: true } | { ok: false; reason: string };

/** Ověří, jestli může zadaná skupina hrdinů vyrazit na úkol. */
export const canStartQuest = (state: GameState, heroIds: string[], questId: string): StartCheck => {
  const quest = lookupQuest(state, questId);
  if (!quest) return { ok: false, reason: 'Úkol už není k dispozici.' };
  if (!isQuestOpen(state, quest)) return { ok: false, reason: 'Smlouva už byla splněna.' };
  const unique = [...new Set(heroIds)];
  if (quest.party) {
    if (unique.length < quest.party.min) return { ok: false, reason: `Výprava chce aspoň ${quest.party.min} hrdiny.` };
    if (unique.length > quest.party.max) return { ok: false, reason: `Výprava pojme nejvýš ${quest.party.max} hrdiny.` };
  } else if (unique.length !== 1) {
    return { ok: false, reason: 'Na tenhle úkol jde jen jeden hrdina.' };
  }
  for (const id of unique) {
    const hero = state.heroes.find(h => h.id === id);
    if (!hero) return { ok: false, reason: 'Hrdina už v gildě není.' };
    if (hero.status !== 'idle') return { ok: false, reason: inflect(hero.gender, `${hero.name} teď nemůže vyrazit.`) };
    if (hero.level < quest.levelReq) return { ok: false, reason: `${hero.name} potřebuje úroveň ${quest.levelReq}.` };
  }
  return { ok: true };
};

/** Pošle hrdinu (nebo družinu) na výpravu. */
export const startQuest = (state: GameState, heroIds: string[], questId: string, now = Date.now()): GameState => {
  if (!canStartQuest(state, heroIds, questId).ok) return state;
  const quest = lookupQuest(state, questId)!;
  const ids = [...new Set(heroIds)];
  const partyIds = quest.party ? ids : null;
  const members = ids.map(id => state.heroes.find(h => h.id === id)!);
  const heroes = state.heroes.map(h => ids.includes(h.id)
    ? {
        ...h,
        status: 'questing' as const,
        activeQuestId: quest.id,
        questStartTime: now,
        partyIds,
        repeatQuestId: quest.id,
        repeatPartyIds: partyIds
      }
    : h);
  const message = members.length > 1
    ? `🤝 Družina (${listNames(members.map(m => m.name))}) vyrazila na výpravu: ${quest.name}.`
    : inflect(members[0].gender, `${members[0].name} vyrazil(a) na úkol: ${quest.name}.`);
  return withLog({ ...state, heroes }, message, 'info', now);
};

/** Zapne/vypne automatické opakování poslední výpravy. */
export const toggleAutoRepeat = (state: GameState, heroId: string, now = Date.now()): GameState => {
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero) return state;
  const enabled = !hero.autoRepeat;
  return withLog(
    updateHero(state, heroId, h => ({ ...h, autoRepeat: enabled })),
    enabled
      ? `${hero.name} bude výpravy opakovat automaticky.`
      : inflect(hero.gender, `${hero.name} se po návratu z výpravy ohlásí v gildě.`),
    'info',
    now
  );
};

// ---------------------------------------------------------------------------
// Léčení a lektvary
// ---------------------------------------------------------------------------

export const healHero = (state: GameState, heroId: string, now = Date.now()): GameState => {
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero || hero.status === 'questing') return state;
  if (hero.currentHp >= hero.maxHp && hero.status !== 'dead') return state;
  const cost = healCost(hero);
  if (state.gold < cost) return state;
  return withLog(
    {
      ...updateHero(state, heroId, h => ({ ...h, currentHp: h.maxHp, status: h.status === 'dead' ? 'idle' : h.status })),
      gold: state.gold - cost
    },
    hero.status === 'dead'
      ? inflect(hero.gender, `${hero.name} byl(a) přiveden(a) zpět mezi živé za ${formatNumber(cost)} zlata.`)
      : inflect(hero.gender, `${hero.name} byl(a) vyléčen(a) za ${formatNumber(cost)} zlata.`),
    'info',
    now
  );
};

/** Dá hrdinovi lektvar z truhly. Padlého hrdinu lektvar nevzkřísí. */
export const usePotion = (state: GameState, heroId: string, potion: PotionId, now = Date.now()): GameState => {
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero || hero.status !== 'idle' || (state.potions?.[potion] ?? 0) < 1) return state;
  if (potion === 'healing' && hero.currentHp >= hero.maxHp) return state;
  if (potion === 'strength' && hero.elixir) return state;
  const potions = { ...state.potions, [potion]: state.potions[potion] - 1 };
  const next = updateHero({ ...state, potions }, heroId, h =>
    potion === 'healing' ? { ...h, currentHp: h.maxHp } : { ...h, elixir: true }
  );
  return withLog(
    next,
    potion === 'healing'
      ? inflect(hero.gender, `${POTIONS.healing.icon} ${hero.name} vypil(a) léčivý lektvar a je zase v plné síle.`)
      : inflect(hero.gender, `${POTIONS.strength.icon} ${hero.name} vypil(a) elixír síly – příští výprava bude snazší.`),
    'info',
    now
  );
};

// ---------------------------------------------------------------------------
// Hrdinové
// ---------------------------------------------------------------------------

export interface RecruitOptions {
  name: string;
  heroClass: HeroClass;
  icon: string;
  gender: Gender;
}

export const recruitHero = (state: GameState, options: RecruitOptions, now = Date.now()): GameState => {
  const name = options.name.trim();
  const cost = recruitCost(state.heroes.length);
  if (!name || state.gold < cost) return state;
  const base = CLASS_BASE_STATS[options.heroClass] ?? CLASS_BASE_STATS.rogue;
  const hero: Hero = {
    id: generateId(),
    name,
    heroClass: options.heroClass,
    gender: options.gender,
    icon: options.icon,
    level: 1,
    xp: 0,
    maxHp: base.maxHp,
    currentHp: base.maxHp,
    baseAttack: base.baseAttack,
    baseDefense: base.baseDefense,
    equipment: { weapon: null, armor: null },
    status: 'idle',
    activeQuestId: null,
    questStartTime: null,
    partyIds: null,
    autoRepeat: false,
    repeatQuestId: null,
    repeatPartyIds: null,
    elixir: false
  };
  const stats = { ...(state.stats ?? emptyStats()) };
  stats.heroesRecruited += 1;
  const noun = options.gender === 'f' ? 'nová hrdinka' : 'nový hrdina';
  return withQuestBoard(withLog(
    { ...state, gold: state.gold - cost, heroes: [...state.heroes, hero], stats },
    inflect(options.gender, `Do gildy byl(a) najat(a) ${noun}: ${name} (${classLabel(options.heroClass, options.gender)}) za ${formatNumber(cost)} zlata.`),
    'success',
    now
  ));
};

/** Propustí hrdinu. Jeho výbava se vrátí do truhly. Hrdina na cestě odejít nemůže. */
export const dismissHero = (state: GameState, heroId: string, now = Date.now()): GameState => {
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero || hero.status === 'questing') return state;
  const returnedItems = [hero.equipment.weapon, hero.equipment.armor].filter(Boolean) as InventoryItem[];
  // Kdo s ním opakoval výpravu družiny, už ji neopakuje.
  const heroes = state.heroes
    .filter(h => h.id !== heroId)
    .map(h => (h.repeatPartyIds?.includes(heroId) ? { ...h, repeatPartyIds: null, repeatQuestId: null } : h));
  return withQuestBoard(withLog(
    { ...state, heroes, inventory: [...state.inventory, ...returnedItems] },
    inflect(hero.gender, `${heroWord(hero.gender)} ${hero.name} opustil(a) gildu.${returnedItems.length > 0 ? ' Výbava byla vrácena do truhly.' : ''}`),
    'warning',
    now
  ));
};

export const renameHero = (state: GameState, heroId: string, newName: string, now = Date.now()): GameState => {
  const hero = state.heroes.find(h => h.id === heroId);
  const name = newName.trim();
  if (!hero || !name || name === hero.name) return state;
  return withLog(
    updateHero(state, heroId, h => ({ ...h, name })),
    inflect(hero.gender, `${heroWord(hero.gender)} ${hero.name} byl(a) přejmenován(a) na ${name}.`),
    'info',
    now
  );
};

export const setHeroStory = (state: GameState, heroId: string, story: string): GameState =>
  updateHero(state, heroId, h => ({ ...h, story }));

export const setHeroGender = (state: GameState, heroId: string, gender: Gender): GameState =>
  updateHero(state, heroId, h => ({ ...h, gender }));

// ---------------------------------------------------------------------------
// Gilda
// ---------------------------------------------------------------------------

const UPGRADE_LABELS: Record<keyof GuildUpgrades, string> = {
  treasury: 'Pokladnice',
  warehouse: 'Sklad',
  trainingGround: 'Cvičiště'
};

/** Koupí další stupeň vylepšení gildy – hlavní odběr zlata v pozdní hře. */
export const buyUpgrade = (state: GameState, key: keyof GuildUpgrades, now = Date.now()): GameState => {
  const level = state.upgrades[key];
  if (level >= GUILD_UPGRADE_MAX_LEVEL) return state;
  const cost = guildUpgradeCost(level);
  if (state.gold < cost) return state;
  return withLog(
    { ...state, gold: state.gold - cost, upgrades: { ...state.upgrades, [key]: level + 1 } },
    `🏛️ ${UPGRADE_LABELS[key]} gildy povýšena na stupeň ${level + 1} za ${formatNumber(cost)} zlata.`,
    'success',
    now
  );
};

/**
 * Rozpustí gildu výměnou za slávu. Hrdinové, truhla, lektvary i zlato se
 * ztratí; vylepšení síně, sláva, úspěchy, statistiky a dnešní denní smlouvy
 * zůstávají. Potvrzení musí proběhnout předem v rozhraní.
 */
export const prestige = (state: GameState, now = Date.now()): GameState => {
  const gained = renownFromRun(state.heroes);
  if (gained <= 0) return state;
  const fresh = createNewGame(now);
  const renown = state.renown + gained;
  return withQuestBoard(withLog(
    {
      ...fresh,
      upgrades: state.upgrades,
      renown,
      prestigeCount: state.prestigeCount + 1,
      stats: state.stats,
      achievements: state.achievements,
      // Dnešní smlouvy se vylosují znovu pro začínající gildu; co už bylo
      // dnes splněno, zůstává splněné.
      daily: state.daily
        ? { day: state.daily.day, quests: generateDailyContracts(state.daily.day, 1), claimed: state.daily.claimed }
        : fresh.daily,
      settings: state.settings,
      logs: state.logs
    },
    `👑 Gilda byla rozpuštěna po ${state.prestigeCount + 1}. období. Získáno ${gained} slávy – nové výnosy +${Math.round(renownBonus(renown) * 100)} %.`,
    'success',
    now
  ));
};

export const setSetting = <K extends keyof GameSettings>(state: GameState, key: K, value: GameSettings[K]): GameState => ({
  ...state,
  settings: { ...state.settings, [key]: value }
});

export const dismissOfflineReport = (state: GameState): GameState =>
  state.offlineReport ? { ...state, offlineReport: null } : state;
