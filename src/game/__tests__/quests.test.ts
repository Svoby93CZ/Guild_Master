import { describe, it, expect } from 'vitest';
import {
  resolveExpedition, resolveQuest, addMaterials, generateQuest, generatePartyQuest, questBoard, highestLevel,
  findQuest, boardLevels, contractStats, createItem, isPartyContractLevel, FIRST_GENERATED_LEVEL, kindForLevel
} from '../quests';
import { ITEM_TEMPLATES, INITIAL_QUESTS, PARTY_QUESTS } from '../../data/constants';
import {
  expeditionChance, heroPower, LEVEL_UP_GAINS, totalXpForLevel, itemStats, MAX_ENHANCEMENT
} from '../rules';
import { Hero, InventoryItem, MaterialsInventory, Quest } from '../../types';
import { hero, quest, upgrades, constant, sequence } from './fixtures';

const ctx = { upgrades: upgrades(), renown: 0 };

describe('vyhodnocení výpravy', () => {
  it('úspěch připíše zlato, XP i suroviny a vrátí hrdinu do gildy', () => {
    const outcome = resolveQuest(hero({ status: 'questing', activeQuestId: 'q1', questStartTime: 0 }), quest(), ctx, constant(0.5));
    expect(outcome.success).toBe(true);
    expect(outcome.goldEarned).toBe(12);
    expect(outcome.xpEarned).toBe(15);
    expect(outcome.materialsEarned).toBe(2);
    expect(outcome.hero.status).toBe('idle');
    expect(outcome.hero.activeQuestId).toBeNull();
    expect(outcome.hero.repeatQuestId).toBe('q1');
    expect(outcome.hero.xp).toBe(15);
  });

  it('neúspěch stojí válečníka 35 % a ostatní polovinu maxima zdraví', () => {
    const hard = quest({ difficulty: 100_000 });
    const warrior = resolveQuest(hero(), hard, ctx, constant(0.5));
    expect(warrior.success).toBe(false);
    expect(warrior.hero.currentHp).toBe(50 - 17);
    expect(warrior.goldEarned).toBe(0);
    const mage = resolveQuest(hero({ heroClass: 'mage', maxHp: 30, currentHp: 30 }), hard, ctx, constant(0.5));
    expect(mage.hero.currentHp).toBe(15);
  });

  it('hrdina padne, když mu zdraví klesne na nulu', () => {
    const outcome = resolveQuest(hero({ currentHp: 10 }), quest({ difficulty: 100_000 }), ctx, constant(0.5));
    expect(outcome.hero.status).toBe('dead');
    expect(outcome.hero.currentHp).toBe(0);
    expect(outcome.deaths).toEqual(['h1']);
  });

  it('postup na úroveň zvýší statistiky a plně vyléčí', () => {
    const outcome = resolveQuest(hero({ xp: 95, currentHp: 20 }), quest(), ctx, constant(0.5));
    expect(outcome.hero.level).toBe(2);
    expect(outcome.levelsGainedTotal).toBe(1);
    expect(outcome.hero.maxHp).toBe(50 + LEVEL_UP_GAINS.maxHp);
    expect(outcome.hero.currentHp).toBe(outcome.hero.maxHp);
    expect(outcome.hero.baseAttack).toBe(8 + LEVEL_UP_GAINS.baseAttack);
  });

  it('zvládne přeskočit víc úrovní najednou', () => {
    const outcome = resolveQuest(hero(), quest({ rewards: { ...quest().rewards, xp: totalXpForLevel(5) } }), ctx, constant(0.5));
    expect(outcome.hero.level).toBe(5);
    expect(outcome.levelsGainedTotal).toBe(4);
  });

  it('vylepšení gildy, sláva a úspěchy zvyšují odměny', () => {
    const rich = resolveQuest(hero(), quest({ rewards: { ...quest().rewards, gold: 100, xp: 100 } }),
      { upgrades: upgrades({ treasury: 2 }), renown: 5, achievementCount: 5 }, constant(0.5));
    // 100 × 1,3 (pokladnice) × 1,5 (sláva 40 % + úspěchy 10 %)
    expect(rich.goldEarned).toBe(195);
    expect(rich.xpEarned).toBe(150);
  });

  it('tulák nosí o pětinu víc zlata', () => {
    const q = quest({ rewards: { ...quest().rewards, gold: 100 } });
    expect(resolveQuest(hero({ heroClass: 'rogue' }), q, ctx, constant(0.5)).goldEarned).toBe(120);
  });

  it('kořist padne, jen když to hod dovolí, a má úroveň výpravy', () => {
    const lootQuest = quest({
      rewards: { ...quest().rewards, itemDropChance: 0.5, possibleLootIds: ['sword_4'], itemLevel: 15 }
    });
    expect(resolveQuest(hero(), lootQuest, ctx, constant(0.6)).loot).toBeUndefined();
    const lucky = resolveQuest(hero(), lootQuest, ctx, constant(0.1));
    expect(lucky.loot?.id).toBe('sword_4');
    expect(lucky.loot?.itemLevel).toBe(15);
    expect(lucky.loot!.attack).toBe(Math.round(ITEM_TEMPLATES.sword_4.attack * 2.5));
  });

  it('náhodná příhoda přidá odměnu navíc', () => {
    // úspěch, 2 suroviny, bez kořisti, příhoda ano, druh „poklad“
    const outcome = resolveQuest(hero(), quest({ rewards: { ...quest().rewards, gold: 100, itemDropChance: 0 } }), ctx,
      sequence(0.5, 0.5, 0.5, 0.99, 0.05, 0.1));
    expect(outcome.bonus?.kind).toBe('treasure');
    expect(outcome.goldEarned).toBe(150);
  });

  it('svatyně hrdinu vyléčí', () => {
    const outcome = resolveQuest(hero({ currentHp: 20 }), quest({ rewards: { ...quest().rewards, itemDropChance: 0 } }), ctx,
      sequence(0.5, 0.5, 0.5, 0.99, 0.05, 0.9));
    expect(outcome.bonus?.kind).toBe('shrine');
    expect(outcome.hero.currentHp).toBe(50);
  });

  it('družina hází jednou, odměnu dostane jednou a XP každý člen', () => {
    const members = [hero(), hero({ id: 'h2', name: 'Kira', heroClass: 'rogue', gender: 'f' })];
    const q = quest({ party: { min: 2, max: 3 }, rewards: { ...quest().rewards, gold: 100, xp: 40 } });
    const outcome = resolveExpedition(members, q, ctx, constant(0.5));
    expect(outcome.success).toBe(true);
    expect(outcome.chance).toBeCloseTo(expeditionChance(members, q));
    expect(outcome.goldEarned).toBe(120);
    expect(outcome.heroes.map(h => h.xp)).toEqual([40, 40]);
    expect(outcome.heroes.every(h => h.repeatPartyIds?.join() === 'h1,h2')).toBe(true);
  });

  it('neúspěch družiny zraní všechny členy', () => {
    const members = [hero(), hero({ id: 'h2', heroClass: 'mage', maxHp: 30, currentHp: 10 })];
    const outcome = resolveExpedition(members, quest({ difficulty: 1e9 }), ctx, constant(0.5));
    expect(outcome.success).toBe(false);
    expect(outcome.heroes[0].currentHp).toBe(33);
    expect(outcome.heroes[1].status).toBe('dead');
    expect(outcome.deaths).toEqual(['h2']);
  });

  it('elixír se na výpravě spotřebuje', () => {
    const outcome = resolveQuest(hero({ elixir: true }), quest(), ctx, constant(0.5));
    expect(outcome.hero.elixir).toBe(false);
  });
});

describe('předměty z kořisti', () => {
  it('předmět nízké úrovně má statistiky šablony', () => {
    const made = createItem(ITEM_TEMPLATES.sword_3, 3, constant(0.3));
    expect(made.attack).toBe(ITEM_TEMPLATES.sword_3.attack);
    expect(made.defense).toBe(-2);
    expect(made.itemLevel).toBe(3);
  });

  it('předmět bez úrovně ji nemá ani v datech', () => {
    expect(createItem(ITEM_TEMPLATES.sword_1, undefined, constant(0.3))).not.toHaveProperty('itemLevel');
  });
});

describe('truhla', () => {
  it('přičte suroviny a nechá zpracované beze změny', () => {
    const inv: MaterialsInventory = {
      ironOre: 1, rawHide: 1, oakWood: 1, manaCrystal: 1, ironBar: 3, leatherStrap: 3, steelNail: 3, processedPlank: 3
    };
    expect(addMaterials(inv, { ironOre: 2, rawHide: 0, oakWood: 5, manaCrystal: 1 })).toEqual({
      ...inv, ironOre: 3, oakWood: 6, manaCrystal: 2
    });
  });
});

describe('nekonečná nabídka úkolů', () => {
  it('generovaný úkol roste s úrovní a navazuje na ruční úkoly', () => {
    const a = generateQuest(10);
    const b = generateQuest(20);
    expect(b.difficulty).toBeGreaterThan(a.difficulty);
    expect(b.rewards.gold).toBeGreaterThan(a.rewards.gold);
    expect(a.rewards.itemLevel).toBe(10);
    expect(a.generated).toBe(true);
    const dragon = INITIAL_QUESTS.find(q => q.id === 'quest_dragon_lair')!;
    expect(generateQuest(FIRST_GENERATED_LEVEL).difficulty).toBeGreaterThanOrEqual(dragon.difficulty);
  });

  it('typy výprav se po úrovních střídají', () => {
    expect(new Set([6, 7, 8].map(kindForLevel)).size).toBe(3);
  });

  it('výprava družiny je těžší, ale bohatší a vždy s kořistí', () => {
    const solo = generateQuest(9);
    const party = generatePartyQuest(9);
    expect(isPartyContractLevel(9)).toBe(true);
    expect(isPartyContractLevel(10)).toBe(false);
    expect(party.party).toEqual({ min: 2, max: 3 });
    expect(party.difficulty).toBeGreaterThan(solo.difficulty * 2);
    expect(party.rewards.gold).toBe(solo.rewards.gold * 3);
    expect(party.rewards.itemDropChance).toBe(1);
    expect(party.rewards.itemLevel).toBe(11);
  });

  it('dohledá úkol podle id, i když na vývěsce není', () => {
    expect(findQuest('endless_42')?.difficulty).toBe(contractStats(42).difficulty);
    expect(findQuest('partyc_12')?.party).toBeDefined();
    expect(findQuest('partyc_13')).toBeUndefined();
    expect(findQuest('endless_3')).toBeUndefined();
    expect(findQuest('quest_1')?.name).toBe(INITIAL_QUESTS[0].name);
    expect(findQuest('party_fort')?.party).toBeDefined();
    const extra: Quest = quest({ id: 'daily_x' });
    expect(findQuest('daily_x', [extra])).toBe(extra);
    expect(findQuest(null)).toBeUndefined();
  });

  it('vývěska ukazuje smlouvy kolem úrovní hrdinů a náhled nad nejlepším', () => {
    const levels = boardLevels([hero({ level: 30 }), hero({ id: 'h2', level: 12 })]);
    expect(levels).toContain(30);
    expect(levels).toContain(27);
    expect(levels).toContain(12);
    expect(levels).toContain(32);
    expect(levels).not.toContain(20);
    const board = questBoard([hero({ level: 30 })]);
    expect(board.length).toBeLessThan(INITIAL_QUESTS.length + PARTY_QUESTS.length + 12);
  });

  it('vývěska nikdy nemá dvakrát stejné id', () => {
    const board = questBoard([hero({ level: 40 }), hero({ id: 'h2', level: 7 }), hero({ id: 'h3', level: 1 })]);
    expect(new Set(board.map(q => q.id)).size).toBe(board.length);
  });

  it('nejvyšší úroveň bere maximum z gildy', () => {
    expect(highestLevel([hero({ level: 3 }), hero({ id: 'h2', level: 9 })])).toBe(9);
    expect(highestLevel([])).toBe(1);
  });
});

/**
 * Hrdina daného povolání a úrovně s kořistí, jakou mu dávají smlouvy o dvě
 * úrovně níž (zbraň i zbroj z výprav jeho typu, bez vylepšení).
 */
const equippedHero = (level: number, heroClass: Hero['heroClass'], enhancement = 0): Hero => {
  const base = { warrior: [50, 8, 5], rogue: [40, 10, 3], mage: [30, 12, 2] }[heroClass];
  const kind = { warrior: 'combat', rogue: 'stealth', mage: 'arcane' }[heroClass] as Quest['kind'];
  const [weaponId, armorId] = { combat: ['sword_4', 'armor_4'], stealth: ['dagger_3', 'cloak_1'], arcane: ['staff_3', 'robe_3'] }[kind];
  const gear = (id: string): InventoryItem => ({ ...createItem(ITEM_TEMPLATES[id], level - 2, constant(0.3)), enhancement });
  return hero({
    heroClass,
    level,
    baseAttack: base[1] + 3 * (level - 1),
    baseDefense: base[2] + 2 * (level - 1),
    maxHp: base[0] + 10 * (level - 1),
    equipment: { weapon: gear(weaponId), armor: gear(armorId) }
  });
};

describe('vyváženost pozdní hry', () => {
  it('hrdina s výbavou ze smluv má na vlastní úrovni rozumnou šanci – bez zdi', () => {
    for (let level = FIRST_GENERATED_LEVEL; level <= 150; level += 3) {
      const q = generateQuest(level);
      const chance = expeditionChance([equippedHero(level, 'warrior')], { ...q, kind: 'arcane' });
      expect(chance, `úroveň ${level}`).toBeGreaterThanOrEqual(0.55);
    }
  });

  it('povolání ve svém typu a vylepšení výbavy šanci zvednou', () => {
    for (const level of [10, 30, 60, 100]) {
      const q = generateQuest(level);
      const plain = expeditionChance([equippedHero(level, 'mage')], { ...q, kind: 'combat' });
      const affinity = expeditionChance([equippedHero(level, 'mage')], { ...q, kind: 'arcane' });
      const enhanced = expeditionChance([equippedHero(level, 'mage', 5)], { ...q, kind: 'arcane' });
      expect(affinity).toBeGreaterThan(plain);
      expect(enhanced).toBeGreaterThanOrEqual(affinity);
      expect(enhanced, `úroveň ${level}`).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('smlouva vysoko nad úrovní hrdiny je pořád výzva', () => {
    const veteran = equippedHero(25, 'warrior');
    const own = expeditionChance([veteran], { ...generateQuest(25), kind: 'arcane' });
    const far = expeditionChance([veteran], { ...generateQuest(45), kind: 'arcane' });
    expect(far).toBeLessThan(own);
    expect(far).toBeLessThan(0.5);
  });

  it('pestrá družina zvládne výpravu družiny na své úrovni', () => {
    for (const level of [9, 30, 60]) {
      const party = [equippedHero(level, 'warrior'), equippedHero(level, 'rogue'), equippedHero(level, 'mage')];
      expect(expeditionChance(party, generatePartyQuest(level)), `úroveň ${level}`).toBeGreaterThanOrEqual(0.75);
      const duo = [equippedHero(level, 'warrior'), equippedHero(level, 'mage')];
      expect(expeditionChance(duo, generatePartyQuest(level))).toBeGreaterThan(0.4);
    }
  });

  it('plně vylepšená výbava je znát i na síle hrdiny', () => {
    const plain = equippedHero(30, 'warrior');
    const maxed = equippedHero(30, 'warrior', MAX_ENHANCEMENT);
    expect(heroPower(maxed).combat).toBeGreaterThan(heroPower(plain).combat * 1.4);
    const ratio = itemStats(maxed.equipment.weapon!).attack / plain.equipment.weapon!.attack;
    expect(ratio).toBeGreaterThan(1.9);
    expect(ratio).toBeLessThan(2.1);
  });
});
