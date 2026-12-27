/**
 * Vyhodnocení výprav a generování nekonečné nabídky úkolů.
 *
 * Stejně jako `rules.ts` je tenhle modul bez Reactu a bez vedlejších účinků –
 * výsledek výpravy je jen popis toho, co se má se stavem stát. Díky tomu může
 * offline dopočet přehrát stovky výprav úplně stejnou logikou jako běžící hra.
 */
import { Hero, Quest, InventoryItem, MaterialsInventory, GuildUpgrades, QuestKind, ItemTemplate } from '../types';
import {
  ITEM_TEMPLATES, INITIAL_QUESTS, PARTY_QUESTS, LOOT_BY_KIND, LEGENDARY_LOOT_BY_KIND,
  ENDLESS_PLACES, ENDLESS_FOES
} from '../data/constants';
import {
  Rng,
  defaultRng,
  expeditionChance,
  failureDamage,
  rollRawMaterials,
  RawMaterialAward,
  goldMultiplier,
  materialMultiplier,
  yieldBonus,
  totalXpForLevel,
  itemScale,
  CLASS_PERKS,
  LEVEL_UP_GAINS
} from './rules';

export interface RewardContext {
  upgrades: GuildUpgrades;
  renown: number;
  /** Počet odemčených úspěchů – každý přidává k výnosům. */
  achievementCount?: number;
}

/** Náhodná příhoda cestou zpátky. */
export type BonusEventKind = 'treasure' | 'scroll' | 'cache' | 'shrine';

export interface BonusEvent {
  kind: BonusEventKind;
  gold: number;
  xp: number;
  materials: number;
}

/** Co se stalo na jedné výpravě (jednoho hrdiny nebo celé družiny). */
export interface ExpeditionOutcome {
  success: boolean;
  chance: number;
  /** Stav členů po výpravě (úroveň, HP, XP už započítané). */
  heroes: Hero[];
  goldEarned: number;
  /** XP pro každého člena. */
  xpEarned: number;
  materials: RawMaterialAward;
  materialsEarned: number;
  loot?: InventoryItem;
  hpLost: Record<string, number>;
  levelsGained: Record<string, number>;
  deaths: string[];
  bonus?: BonusEvent;
}

/** Šance na náhodnou událost po úspěšné výpravě. */
export const BONUS_EVENT_CHANCE = 0.12;

const makeItemId = (rng: Rng) => Math.floor(rng() * 1e12).toString(36) + Math.floor(rng() * 1e12).toString(36);

/** Vytvoří kus předmětu podle šablony. Úroveň nad 5 zvedne statistiky i cenu. */
export const createItem = (template: ItemTemplate, itemLevel: number | undefined, rng: Rng = defaultRng): InventoryItem => {
  const level = Math.max(1, Math.floor(itemLevel ?? 1));
  const scale = itemScale(level);
  const grow = (value: number) => (value > 0 ? Math.round(value * scale) : value);
  return {
    ...template,
    attack: grow(template.attack),
    defense: grow(template.defense),
    value: Math.round(template.value * scale),
    instanceId: makeItemId(rng),
    ...(level > 1 ? { itemLevel: level } : {})
  };
};

/**
 * Přidá hrdinovi XP a zvýší mu úroveň, dokud na to XP stačí.
 * Používá vzorec z `rules.ts`, takže hranice úrovní nikde nekončí.
 */
const applyXp = (hero: Hero, xp: number) => {
  let level = hero.level;
  let maxHp = hero.maxHp;
  let baseAttack = hero.baseAttack;
  let baseDefense = hero.baseDefense;
  const newXp = hero.xp + xp;

  while (newXp >= totalXpForLevel(level + 1)) {
    level++;
    maxHp += LEVEL_UP_GAINS.maxHp;
    baseAttack += LEVEL_UP_GAINS.baseAttack;
    baseDefense += LEVEL_UP_GAINS.baseDefense;
  }

  return { xp: newXp, level, maxHp, baseAttack, baseDefense, levelsGained: level - hero.level };
};

/** Hrdina po návratu: bez výpravy, bez elixíru, s pamětí, co má případně opakovat. */
const returned = (hero: Hero, quest: Quest, partyIds: string[] | null): Hero => ({
  ...hero,
  status: 'idle',
  activeQuestId: null,
  questStartTime: null,
  partyIds: null,
  elixir: false,
  repeatQuestId: quest.id,
  repeatPartyIds: partyIds
});

const rollBonusEvent = (rng: Rng, gold: number, xp: number, materials: number): BonusEvent | undefined => {
  if (rng() >= BONUS_EVENT_CHANCE) return undefined;
  const r = rng();
  if (r < 0.35) return { kind: 'treasure', gold: Math.max(1, Math.round(gold * 0.5)), xp: 0, materials: 0 };
  if (r < 0.6) return { kind: 'scroll', gold: 0, xp: Math.max(1, Math.round(xp * 0.5)), materials: 0 };
  if (r < 0.85) return { kind: 'cache', gold: 0, xp: 0, materials: Math.max(1, Math.round(materials * 0.5)) };
  return { kind: 'shrine', gold: 0, xp: 0, materials: 0 };
};

/**
 * Vyhodnotí jednu výpravu – hrdiny o samotě i celé družiny. Družina háže na
 * úspěch jednou se společnou silou, zlato, suroviny i kořist dostane jednou a
 * XP každý člen zvlášť. Při neúspěchu přijde o zdraví každý.
 */
export const resolveExpedition = (
  members: Hero[],
  quest: Quest,
  ctx: RewardContext,
  rng: Rng = defaultRng
): ExpeditionOutcome => {
  const chance = expeditionChance(members, quest);
  const success = rng() < chance;
  const partyIds = members.length > 1 ? members.map(h => h.id) : null;
  const hpLost: Record<string, number> = {};
  const levelsGained: Record<string, number> = {};

  if (!success) {
    const deaths: string[] = [];
    const heroes = members.map(hero => {
      const lost = failureDamage(hero);
      const currentHp = Math.max(0, hero.currentHp - lost);
      hpLost[hero.id] = Math.min(lost, hero.currentHp);
      levelsGained[hero.id] = 0;
      if (currentHp <= 0) deaths.push(hero.id);
      return { ...returned(hero, quest, partyIds), currentHp, status: currentHp <= 0 ? 'dead' as const : 'idle' as const };
    });
    return {
      success: false,
      chance,
      heroes,
      goldEarned: 0,
      xpEarned: 0,
      materials: { ironOre: 0, rawHide: 0, oakWood: 0, manaCrystal: 0 },
      materialsEarned: 0,
      hpLost,
      levelsGained,
      deaths
    };
  }

  const bonus = yieldBonus(ctx.renown, ctx.achievementCount ?? 0);
  const classGold = Math.max(0, ...members.map(h => CLASS_PERKS[h.heroClass]?.goldBonus ?? 0));
  const crystalChance = Math.max(0.1, ...members.map(h => CLASS_PERKS[h.heroClass]?.crystalChance ?? 0.1));

  let goldEarned = Math.round(quest.rewards.gold * goldMultiplier(ctx.upgrades, bonus) * (1 + classGold));
  let xpEarned = Math.round(quest.rewards.xp * (1 + bonus));
  let materialCount = Math.round(quest.rewards.materials * materialMultiplier(ctx.upgrades));
  let materials = rollRawMaterials(materialCount, rng, crystalChance);

  let loot: InventoryItem | undefined;
  if (rng() < quest.rewards.itemDropChance && quest.rewards.possibleLootIds.length > 0) {
    const lootId = quest.rewards.possibleLootIds[Math.floor(rng() * quest.rewards.possibleLootIds.length)];
    const template = ITEM_TEMPLATES[lootId];
    if (template) loot = createItem(template, quest.rewards.itemLevel, rng);
  }

  const event = rollBonusEvent(rng, goldEarned, xpEarned, materialCount);
  if (event) {
    goldEarned += event.gold;
    xpEarned += event.xp;
    if (event.materials > 0) {
      const extra = rollRawMaterials(event.materials, rng, crystalChance);
      materials = {
        ironOre: materials.ironOre + extra.ironOre,
        rawHide: materials.rawHide + extra.rawHide,
        oakWood: materials.oakWood + extra.oakWood,
        manaCrystal: materials.manaCrystal + extra.manaCrystal
      };
      materialCount += event.materials;
    }
  }

  const heroes = members.map(hero => {
    const progressed = applyXp(hero, xpEarned);
    levelsGained[hero.id] = progressed.levelsGained;
    hpLost[hero.id] = 0;
    // Po postupu na úroveň (nebo ve svatyni) se hrdina plně vyléčí, jinak si
    // spraví desetinu zdraví.
    const fullHeal = progressed.levelsGained > 0 || event?.kind === 'shrine';
    const currentHp = fullHeal
      ? progressed.maxHp
      : Math.min(progressed.maxHp, hero.currentHp + Math.floor(progressed.maxHp * 0.1));
    return {
      ...returned(hero, quest, partyIds),
      xp: progressed.xp,
      level: progressed.level,
      maxHp: progressed.maxHp,
      baseAttack: progressed.baseAttack,
      baseDefense: progressed.baseDefense,
      currentHp
    };
  });

  return {
    success: true,
    chance,
    heroes,
    goldEarned,
    xpEarned,
    materials,
    materialsEarned: materialCount,
    loot,
    hpLost,
    levelsGained,
    deaths: [],
    bonus: event
  };
};

/** Výprava jednoho hrdiny – zkratka nad `resolveExpedition`. */
export const resolveQuest = (hero: Hero, quest: Quest, ctx: RewardContext, rng: Rng = defaultRng) => {
  const outcome = resolveExpedition([hero], quest, ctx, rng);
  return {
    ...outcome,
    hero: outcome.heroes[0],
    hpLostTotal: outcome.hpLost[hero.id] ?? 0,
    levelsGainedTotal: outcome.levelsGained[hero.id] ?? 0
  };
};

/** Přičte získané suroviny do truhly. */
export const addMaterials = (inv: MaterialsInventory, award: RawMaterialAward): MaterialsInventory => ({
  ...inv,
  ironOre: inv.ironOre + award.ironOre,
  rawHide: inv.rawHide + award.rawHide,
  oakWood: inv.oakWood + award.oakWood,
  manaCrystal: inv.manaCrystal + award.manaCrystal
});

// ---------------------------------------------------------------------------
// Nekonečná nabídka úkolů
// ---------------------------------------------------------------------------

/** První úroveň, od které se smlouvy generují (navazují na ručně psané úkoly). */
export const FIRST_GENERATED_LEVEL = 6;

const KIND_CYCLE: QuestKind[] = ['combat', 'stealth', 'arcane'];

/** Typ generované smlouvy – střídá se po úrovních, aby se dostalo na všechna povolání. */
export const kindForLevel = (level: number): QuestKind => KIND_CYCLE[((level % 3) + 3) % 3];

/**
 * Základní parametry smlouvy na dané úrovni.
 *
 * Obtížnost roste lineárně, stejně jako síla hrdinů (úrovně a předměty, jejichž
 * statistiky rostou s úrovní). Dřív rostla exponenciálně a kolem desáté úrovně
 * se smlouvy staly nesplnitelnými. Zlato roste rychleji než doba výpravy, aby
 * stačilo i na drahá vylepšení gildy.
 */
export const contractStats = (level: number) => {
  const tier = Math.max(0, level - 5);
  return {
    difficulty: Math.round(85 * (1 + 0.21 * tier)),
    durationMs: Math.round(160000 * (1 + 0.08 * tier)),
    xp: Math.round(750 * (1 + 0.08 * tier)),
    gold: Math.round(550 * Math.pow(1.12, tier)),
    materials: Math.round(60 * (1 + 0.12 * tier))
  };
};

/**
 * Vyrobí smlouvu pro zadanou úroveň. Kořist má úroveň smlouvy, takže roste i
 * výbava – a s ní síla hrdinů.
 */
export const generateQuest = (level: number): Quest => {
  const tier = level - 5;
  const kind = kindForLevel(level);
  const place = ENDLESS_PLACES[tier % ENDLESS_PLACES.length];
  const foes = ENDLESS_FOES[kind];
  const foe = foes[Math.floor(tier / 3) % foes.length];
  const stats = contractStats(level);

  return {
    id: `endless_${level}`,
    name: `${place}: ${foe}`,
    description: `Gilda přijala smlouvu na úrovni ${level}. Lokalitu ${place.toLowerCase()} ovládli ${foe} a nikdo jiný si na ně netroufá.`,
    kind,
    generated: true,
    levelReq: level,
    durationMs: stats.durationMs,
    difficulty: stats.difficulty,
    rewards: {
      xp: stats.xp,
      gold: stats.gold,
      materials: stats.materials,
      itemDropChance: 0.5,
      possibleLootIds: LOOT_BY_KIND[kind],
      itemLevel: level
    }
  };
};

/** Každá třetí úroveň má i smlouvu pro družinu. */
export const isPartyContractLevel = (level: number): boolean =>
  level >= FIRST_GENERATED_LEVEL && level % 3 === 0;

/**
 * Smlouva pro družinu: zhruba dvojnásobná obtížnost i délka, ale trojnásobek
 * zlata a vždy legendární kořist o dvě úrovně vyšší.
 */
export const generatePartyQuest = (level: number): Quest => {
  const kind = kindForLevel(level + 1);
  const stats = contractStats(level);
  const place = ENDLESS_PLACES[(level * 7) % ENDLESS_PLACES.length];
  return {
    id: `partyc_${level}`,
    name: `Tažení družiny: ${place}`,
    description: `Spojené síly několika hrdinů mají vyčistit lokalitu ${place.toLowerCase()}. Jeden by tu neobstál.`,
    kind,
    generated: true,
    party: { min: 2, max: 3 },
    levelReq: level,
    durationMs: Math.round(stats.durationMs * 1.5),
    difficulty: Math.round(stats.difficulty * 2.2),
    rewards: {
      xp: Math.round(stats.xp * 1.3),
      gold: stats.gold * 3,
      materials: Math.round(stats.materials * 2.5),
      itemDropChance: 1,
      possibleLootIds: LEGENDARY_LOOT_BY_KIND[kind],
      itemLevel: level + 2
    }
  };
};

/** Nejvyšší úroveň mezi hrdiny gildy. */
export const highestLevel = (heroes: Pick<Hero, 'level'>[]): number =>
  heroes.reduce((max, h) => Math.max(max, h.level), 1);

const STATIC_QUESTS = new Map<string, Quest>([...INITIAL_QUESTS, ...PARTY_QUESTS].map(q => [q.id, q]));

/**
 * Najde úkol podle id – i ten, který na vývěsce zrovna není vidět (generované
 * smlouvy jdou dopočítat z id, denní smlouvy jsou uložené ve stavu).
 */
export const findQuest = (id: string | null | undefined, extra: Quest[] = []): Quest | undefined => {
  if (!id) return undefined;
  const fixed = STATIC_QUESTS.get(id);
  if (fixed) return fixed;
  const endless = /^endless_(\d+)$/.exec(id);
  if (endless) {
    const level = Number(endless[1]);
    return level >= FIRST_GENERATED_LEVEL ? generateQuest(level) : undefined;
  }
  const party = /^partyc_(\d+)$/.exec(id);
  if (party) {
    const level = Number(party[1]);
    return isPartyContractLevel(level) ? generatePartyQuest(level) : undefined;
  }
  return extra.find(q => q.id === id);
};

/**
 * Úrovně generovaných smluv, které má smysl ukazovat: pro každého hrdinu jeho
 * úroveň a tři pod ní, k tomu náhled dvou úrovní nad nejlepším hrdinou.
 * Vývěska tak zůstane přehledná i u gildy s hrdiny na stovce.
 */
export const boardLevels = (heroes: Pick<Hero, 'level'>[]): number[] => {
  const levels = new Set<number>();
  const top = highestLevel(heroes);
  heroes.forEach(h => {
    for (let l = h.level - 3; l <= h.level; l++) levels.add(l);
  });
  levels.add(top + 1);
  levels.add(top + 2);
  return [...levels].filter(l => l >= FIRST_GENERATED_LEVEL).sort((a, b) => a - b);
};

/**
 * Aktuální vývěska: ručně psané úkoly a výpravy družin, k tomu generované
 * smlouvy kolem úrovní hrdinů a navrch dnešní denní smlouvy.
 */
export const questBoard = (heroes: Pick<Hero, 'level'>[], daily: Quest[] = []): Quest[] => {
  const levels = boardLevels(heroes);
  const generated = levels.map(generateQuest);
  const partyContracts = levels.filter(isPartyContractLevel).map(generatePartyQuest);
  return [...daily, ...INITIAL_QUESTS, ...PARTY_QUESTS, ...generated, ...partyContracts];
};
