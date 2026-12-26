import { describe, it, expect } from 'vitest';
import {
  totalXpForLevel, xpForNextLevel, levelForXp, levelProgressPercent,
  successChance, heroPower, recruitCost, healCost, guildUpgradeCost,
  goldMultiplier, materialMultiplier, questDurationMultiplier, effectiveQuestDuration,
  renownFromRun, renownBonus, rollRawMaterials, totalMaterials, itemStats, itemValue,
  enhancementCost, expeditionChance, questPower, partyVarietyBonus, failureDamage,
  survivesFailure, msUntilSafe, regenPerMs, REGEN_FULL_MS, itemScale, yieldBonus, MAX_ENHANCEMENT, trimInventory
} from '../rules';
import { MaterialsInventory } from '../../types';
import { hero, quest, item, upgrades, seeded } from './fixtures';

/** Původní ručně psaná tabulka – vzorec ji musí přesně reprodukovat. */
const LEGACY_XP_TABLE = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500];

describe('postup úrovní', () => {
  it('vzorec dává stejná čísla jako původní tabulka', () => {
    LEGACY_XP_TABLE.forEach((xp, index) => {
      expect(totalXpForLevel(index + 1)).toBe(xp);
    });
  });

  it('pokračuje i za hranicí původní tabulky', () => {
    expect(totalXpForLevel(11)).toBeGreaterThan(LEGACY_XP_TABLE[9]);
    expect(totalXpForLevel(50)).toBe(50 * 49 * 50);
    expect(xpForNextLevel(30)).toBeGreaterThan(xpForNextLevel(10));
  });

  it('levelForXp je inverzní k totalXpForLevel', () => {
    for (const level of [1, 2, 5, 10, 25, 100]) {
      expect(levelForXp(totalXpForLevel(level))).toBe(level);
      expect(levelForXp(totalXpForLevel(level) - 1)).toBe(level - 1 || 1);
    }
  });

  it('postup k další úrovni zůstává v rozmezí 0–100 %', () => {
    expect(levelProgressPercent({ level: 1, xp: 0 })).toBe(0);
    expect(levelProgressPercent({ level: 1, xp: 50 })).toBe(50);
    expect(levelProgressPercent({ level: 99, xp: 0 })).toBe(0);
  });
});

describe('předměty', () => {
  it('úroveň předmětu do pětky statistiky nemění, pak je zvedá o 15 % za úroveň', () => {
    expect(itemScale(1)).toBe(1);
    expect(itemScale(5)).toBe(1);
    expect(itemScale(15)).toBeCloseTo(2.5);
  });

  it('vylepšení přidá 10 % základu za stupeň, hlavní vlastnost aspoň +1', () => {
    expect(itemStats(item({ attack: 40, enhancement: 3 }))).toEqual({ attack: 52, defense: 0 });
    expect(itemStats(item({ attack: 4, enhancement: 2 }))).toEqual({ attack: 6, defense: 0 });
    // Záporná vedlejší vlastnost se vylepšením nezhorší ani nezlepší.
    expect(itemStats(item({ attack: 30, defense: -2, enhancement: 5 })).defense).toBe(-2);
    // Zbroj vylepšuje hlavně obranu.
    expect(itemStats(item({ type: 'armor', attack: 0, defense: 20, enhancement: 1 }))).toEqual({ attack: 0, defense: 22 });
  });

  it('vylepšený předmět má vyšší cenu', () => {
    expect(itemValue(item({ value: 100, enhancement: 5 }))).toBe(150);
    expect(itemValue(item({ value: 100 }))).toBe(100);
  });

  it('cena vylepšení roste se stupněm a od +6 chce krystaly', () => {
    const first = enhancementCost(item({ rarity: 'epic', value: 300 }))!;
    const sixth = enhancementCost(item({ rarity: 'epic', value: 300, enhancement: 5 }))!;
    expect(first.materials.manaCrystal).toBeUndefined();
    expect(sixth.materials.manaCrystal).toBeGreaterThan(0);
    expect(sixth.gold).toBeGreaterThan(first.gold);
    expect(sixth.materials.ironBar!).toBeGreaterThan(first.materials.ironBar!);
    expect(enhancementCost(item({ enhancement: MAX_ENHANCEMENT }))).toBeNull();
  });

  it('zbraň chce na vylepšení pruty, zbroj pásky a hřebíky', () => {
    expect(enhancementCost(item())!.materials).toHaveProperty('ironBar');
    const armor = enhancementCost(item({ type: 'armor', defense: 10, attack: 0 }))!;
    expect(armor.materials).toHaveProperty('steelNail');
    expect(armor.materials).not.toHaveProperty('ironBar');
  });
});

describe('souboj', () => {
  it('bojová síla počítá se zbraní i zbrojí včetně vylepšení', () => {
    const armed = hero({
      equipment: {
        weapon: item({ attack: 10, enhancement: 1 }),
        armor: item({ instanceId: 'a1', type: 'armor', attack: 0, defense: 6 })
      }
    });
    expect(heroPower(armed)).toEqual({ attack: 8 + 11, defense: 5 + 6, combat: 19 + 11 * 0.5 });
  });

  it('šance na úspěch nikdy neopustí rozmezí 10–95 %', () => {
    expect(successChance(hero(), quest({ difficulty: 1 }))).toBe(0.95);
    expect(successChance(hero(), quest({ difficulty: 1_000_000 }))).toBe(0.1);
  });

  it('povolání má navrch ve svém typu výprav', () => {
    const warrior = hero();
    expect(questPower(warrior, quest({ kind: 'combat' }))).toBeCloseTo(heroPower(warrior).combat * 1.25);
    expect(questPower(warrior, quest({ kind: 'arcane' }))).toBeCloseTo(heroPower(warrior).combat);
  });

  it('elixír síly přidá čtvrtinu síly', () => {
    const q = quest({ kind: 'arcane' });
    expect(questPower(hero({ elixir: true }), q)).toBeCloseTo(questPower(hero(), q) * 1.25);
  });

  it('družina sčítá síly a pestrá družina dostane bonus', () => {
    const a = hero();
    const b = hero({ id: 'h2', heroClass: 'mage' });
    const c = hero({ id: 'h3', heroClass: 'rogue' });
    expect(partyVarietyBonus([a])).toBe(0);
    expect(partyVarietyBonus([a, hero({ id: 'x' })])).toBe(0);
    expect(partyVarietyBonus([a, b, c])).toBeCloseTo(0.2);
    const q = quest({ kind: 'stealth', difficulty: 100 });
    expect(expeditionChance([a, b, c], q)).toBeGreaterThan(expeditionChance([a, b], q));
  });
});

describe('zdraví', () => {
  it('válečník ztrácí při neúspěchu 35 %, ostatní polovinu', () => {
    expect(failureDamage(hero({ maxHp: 100 }))).toBe(35);
    expect(failureDamage(hero({ maxHp: 100, heroClass: 'mage' }))).toBe(50);
  });

  it('pozná, jestli by hrdina neúspěch přežil', () => {
    expect(survivesFailure(hero({ maxHp: 100, currentHp: 36 }))).toBe(true);
    expect(survivesFailure(hero({ maxHp: 100, currentHp: 35 }))).toBe(false);
    expect(survivesFailure(hero({ maxHp: 100, currentHp: 50, heroClass: 'rogue' }))).toBe(false);
  });

  it('spočítá, za jak dlouho bude odpočinek stačit', () => {
    const wounded = hero({ maxHp: 100, currentHp: 10 });
    expect(msUntilSafe(hero({ maxHp: 100, currentHp: 100 }))).toBe(0);
    const wait = msUntilSafe(wounded);
    expect(survivesFailure({ ...wounded, currentHp: 10 + regenPerMs(wounded) * wait })).toBe(true);
    expect(wait).toBeLessThan(REGEN_FULL_MS);
  });
});

describe('ceny', () => {
  it('nábor zdraží s každým dalším hrdinou', () => {
    expect(recruitCost(1)).toBeGreaterThan(50);
    expect(recruitCost(5)).toBeGreaterThan(recruitCost(4));
  });

  it('léčení roste s úrovní a chybějícím zdravím', () => {
    const low = healCost(hero({ level: 1, currentHp: 10 }));
    const high = healCost(hero({ level: 10, currentHp: 10 }));
    expect(high).toBeGreaterThan(low);
    expect(healCost(hero({ currentHp: 45 }))).toBeLessThan(healCost(hero({ currentHp: 5 })));
  });

  it('zdravý hrdina se neléčí, oživení padlého stojí dvojnásobek', () => {
    expect(healCost(hero())).toBe(0);
    const wounded = healCost(hero({ currentHp: 0 }));
    expect(healCost(hero({ currentHp: 0, status: 'dead' }))).toBe(wounded * 2);
  });

  it('vylepšení gildy zdražuje geometricky', () => {
    expect(guildUpgradeCost(0)).toBe(200);
    expect(guildUpgradeCost(2)).toBe(Math.round(200 * 1.8 * 1.8));
  });
});

describe('vylepšení, sláva a úspěchy', () => {
  it('pokladnice a sklad zvyšují výnosy', () => {
    expect(goldMultiplier(upgrades({ treasury: 2 }))).toBeCloseTo(1.3);
    expect(goldMultiplier(upgrades(), 0.5)).toBeCloseTo(1.5);
    expect(materialMultiplier(upgrades({ warehouse: 4 }))).toBeCloseTo(1.6);
  });

  it('cvičiště zkracuje výpravy nejvýš na polovinu', () => {
    expect(questDurationMultiplier(upgrades({ trainingGround: 5 }))).toBeCloseTo(0.7);
    expect(questDurationMultiplier(upgrades({ trainingGround: 20 }))).toBe(0.5);
    expect(effectiveQuestDuration(quest({ durationMs: 10_000 }), upgrades({ trainingGround: 20 }))).toBe(5000);
  });

  it('sláva se počítá až od tisíce XP a roste odmocninou', () => {
    expect(renownFromRun([hero({ xp: 999 })])).toBe(0);
    expect(renownFromRun([hero({ xp: 4000 })])).toBe(2);
    expect(renownBonus(5)).toBeCloseTo(0.4);
  });

  it('sláva sčítá XP napříč hrdiny', () => {
    expect(renownFromRun([hero({ xp: 2000 }), hero({ id: 'h2', xp: 2000 })])).toBe(2);
  });

  it('každý úspěch přidá k výnosům 2 %', () => {
    expect(yieldBonus(0, 5)).toBeCloseTo(0.1);
    expect(yieldBonus(1, 5)).toBeCloseTo(0.18);
  });
});

describe('suroviny', () => {
  it('rozdělí přesně zadaný počet surovin', () => {
    const award = rollRawMaterials(100, seeded(1));
    expect(award.ironOre + award.rawHide + award.oakWood + award.manaCrystal).toBe(100);
  });

  it('vyšší šance na krystaly jich dá víc', () => {
    const normal = rollRawMaterials(5000, seeded(2), 0.1).manaCrystal;
    const mage = rollRawMaterials(5000, seeded(2), 0.2).manaCrystal;
    expect(normal).toBeGreaterThan(350);
    expect(normal).toBeLessThan(650);
    expect(mage).toBeGreaterThan(normal * 1.6);
  });

  it('celkový počet je součtem všech druhů', () => {
    const inv: MaterialsInventory = {
      ironOre: 1, rawHide: 2, oakWood: 3, manaCrystal: 4, ironBar: 5, leatherStrap: 6, steelNail: 7, processedPlank: 8
    };
    expect(totalMaterials(inv)).toBe(36);
  });
});

describe('truhla', () => {
  it('pod limitem nic neprodá', () => {
    const inventory = [item({ instanceId: 'a' }), item({ instanceId: 'b' })];
    const result = trimInventory(inventory, 2);
    expect(result.inventory).toBe(inventory);
    expect(result.sold).toEqual([]);
  });

  it('prodá nejlevnější nevylepšené předměty, u stejné ceny ty starší', () => {
    const inventory = [
      item({ instanceId: 'old-cheap', value: 5 }),
      item({ instanceId: 'pricey', value: 50 }),
      item({ instanceId: 'enhanced', value: 1, enhancement: 2 }),
      item({ instanceId: 'new-cheap', value: 5 }),
      item({ instanceId: 'newest-cheap', value: 5 })
    ];
    const result = trimInventory(inventory, 3);
    expect(result.sold.map(i => i.instanceId)).toEqual(['old-cheap', 'new-cheap']);
    expect(result.inventory.map(i => i.instanceId)).toEqual(['pricey', 'enhanced', 'newest-cheap']);
  });

  it('vylepšené předměty sám nikdy neprodá', () => {
    const inventory = [item({ instanceId: 'a', enhancement: 1 }), item({ instanceId: 'b', enhancement: 3 })];
    const result = trimInventory(inventory, 1);
    expect(result.sold).toEqual([]);
    expect(result.inventory).toBe(inventory);
  });
});
