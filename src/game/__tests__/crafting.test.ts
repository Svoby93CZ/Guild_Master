import { describe, it, expect } from 'vitest';
import {
  craftEquipment, processMaterial, brewPotion, enhanceItem, planCost, maxAffordable, scaleCost, missingMaterials
} from '../crafting';
import { EQUIPMENT_RECIPES, MATERIAL_RECIPES, POTION_RECIPES } from '../../data/recipes';
import { enhancementCost, itemStats } from '../rules';
import { MaterialsInventory } from '../../types';
import { hero, item, game, constant, NOW } from './fixtures';

const RICH: MaterialsInventory = {
  ironOre: 100, rawHide: 100, oakWood: 100, manaCrystal: 100, ironBar: 100, leatherStrap: 100, steelNail: 100, processedPlank: 100
};
const EMPTY: MaterialsInventory = {
  ironOre: 0, rawHide: 0, oakWood: 0, manaCrystal: 0, ironBar: 0, leatherStrap: 0, steelNail: 0, processedPlank: 0
};
const SWORD = EQUIPMENT_RECIPES.find(r => r.id === 'recipe_sword_1')!;

describe('kování', () => {
  it('zaplatí suroviny i zlato a vloží předmět do truhly', () => {
    const state = game({ gold: 100, materialsInventory: RICH });
    const { state: next, item: made, masterwork } = craftEquipment(state, SWORD.id, { rng: constant(0.5), now: NOW });
    expect(masterwork).toBe(false);
    expect(made).toMatchObject({ name: SWORD.name, attack: SWORD.attack, rarity: SWORD.rarity, type: 'weapon' });
    expect(next.gold).toBe(100 - SWORD.costGold);
    expect(next.materialsInventory.ironBar).toBe(100 - SWORD.costMaterials.ironBar!);
    expect(next.inventory[next.inventory.length - 1]).toBe(made);
    expect(next.stats.itemsCrafted).toBe(1);
  });

  it('občas vznikne mistrovský kus se silnější hlavní vlastností a dvojnásobnou cenou', () => {
    const state = game({ gold: 100, materialsInventory: RICH });
    const { item: made, state: next } = craftEquipment(state, SWORD.id, { rng: constant(0.1) });
    expect(made!.name).toContain('Mistrovský');
    expect(made!.attack).toBe(SWORD.attack + Math.floor(SWORD.attack * 0.25) + 3);
    expect(made!.value).toBe(SWORD.value * 2);
    expect(next.stats.masterworksCrafted).toBe(1);
  });

  it('bez surovin nebo zlata se nic nestane', () => {
    const poor = game({ gold: 0, materialsInventory: RICH });
    expect(craftEquipment(poor, SWORD.id).state).toBe(poor);
    const empty = game({ gold: 1000, materialsInventory: EMPTY });
    expect(craftEquipment(empty, SWORD.id).state).toBe(empty);
    expect(craftEquipment(empty, 'neexistuje').state).toBe(empty);
  });

  it('rychlé kování si chybějící polotovary dodělá ze surovin', () => {
    // Meč chce 3 pruty, 2 pásky a 2 hřebíky – máme jen rudu a kůži.
    const state = game({ gold: 100, materialsInventory: { ...EMPTY, ironOre: 10, rawHide: 4 } });
    const plan = planCost(state, SWORD.costMaterials, SWORD.costGold);
    expect(plan.affordable).toBe(false);
    expect(plan.quickPossible).toBe(true);
    expect(plan.extraGold).toBe(3 * 2 + 2 * 1 + 1 * 1);
    const { state: next, item: made } = craftEquipment(state, SWORD.id, { quick: true, rng: constant(0.5) });
    expect(made).toBeDefined();
    // 6 rudy na pruty, 1 na hřebíky (4 kusy, 2 zbydou), 4 kůže na pásky.
    expect(next.materialsInventory).toMatchObject({ ironOre: 3, rawHide: 0, ironBar: 0, leatherStrap: 0, steelNail: 2 });
    expect(next.gold).toBe(100 - SWORD.costGold - plan.extraGold);
  });

  it('rychlé kování nejde, když chybí i suroviny', () => {
    const state = game({ gold: 100, materialsInventory: { ...EMPTY, ironOre: 2 } });
    expect(planCost(state, SWORD.costMaterials, SWORD.costGold).quickPossible).toBe(false);
    expect(craftEquipment(state, SWORD.id, { quick: true }).state).toBe(state);
  });

  it('krystaly zpracováním nevzniknou', () => {
    const staff = EQUIPMENT_RECIPES.find(r => r.id === 'recipe_staff_1')!;
    const state = game({ gold: 1000, materialsInventory: { ...RICH, manaCrystal: 0 } });
    expect(planCost(state, staff.costMaterials, staff.costGold).quickPossible).toBe(false);
  });

  it('pomocníci s cenou počítají správně', () => {
    expect(scaleCost({ ironOre: 2, rawHide: 1 }, 3)).toEqual({ ironOre: 6, rawHide: 3 });
    expect(missingMaterials({ ...EMPTY, ironOre: 1 }, { ironOre: 3, oakWood: 1 })).toEqual({ ironOre: 2, oakWood: 1 });
    expect(maxAffordable({ gold: 10, materialsInventory: { ...EMPTY, ironOre: 7 } }, { ironOre: 2 }, 2)).toBe(3);
  });
});

describe('zpracování a alchymie', () => {
  it('zpracuje suroviny vícekrát najednou', () => {
    const bars = MATERIAL_RECIPES.find(r => r.key === 'ironBar')!;
    const state = game({ gold: 50, materialsInventory: { ...EMPTY, ironOre: 10 } });
    const next = processMaterial(state, bars.id, 4);
    expect(next.materialsInventory.ironOre).toBe(2);
    expect(next.materialsInventory.ironBar).toBe(4);
    expect(next.gold).toBe(50 - 4 * bars.costGold);
    expect(processMaterial(state, bars.id, 6)).toBe(state);
  });

  it('uvaří lektvary a započítá je do statistik', () => {
    const healing = POTION_RECIPES.find(r => r.potion === 'healing')!;
    const state = game({ gold: 100, materialsInventory: RICH, potions: { healing: 0, strength: 0 } });
    const next = brewPotion(state, healing.id, 3);
    expect(next.potions.healing).toBe(3);
    expect(next.gold).toBe(100 - 3 * healing.costGold);
    expect(next.stats.potionsBrewed).toBe(3);
  });
});

describe('vylepšování', () => {
  it('vylepší předmět v truhle a strhne cenu', () => {
    const sword = item({ rarity: 'rare', attack: 25, value: 100 });
    const state = game({ gold: 1000, materialsInventory: RICH, inventory: [sword] });
    const cost = enhancementCost(sword)!;
    const next = enhanceItem(state, sword.instanceId);
    expect(next.inventory[0].enhancement).toBe(1);
    expect(itemStats(next.inventory[0]).attack).toBe(28);
    expect(next.gold).toBe(1000 - cost.gold);
    expect(next.materialsInventory.ironBar).toBe(100 - cost.materials.ironBar!);
    expect(next.stats.itemsEnhanced).toBe(1);
    expect(next.stats.highestEnhancement).toBe(1);
  });

  it('vylepší i výbavu hrdiny, který je v gildě', () => {
    const armor = item({ instanceId: 'a1', type: 'armor', attack: 0, defense: 10 });
    const state = game({ gold: 1000, materialsInventory: RICH, heroes: [hero({ equipment: { weapon: null, armor } })] });
    expect(enhanceItem(state, 'a1').heroes[0].equipment.armor!.enhancement).toBe(1);
  });

  it('na výbavu hrdiny na cestě kovář nedosáhne', () => {
    const armor = item({ instanceId: 'a1', type: 'armor', attack: 0, defense: 10 });
    const state = game({
      gold: 1000, materialsInventory: RICH,
      heroes: [hero({ status: 'questing', activeQuestId: 'quest_1', questStartTime: NOW, equipment: { weapon: null, armor } })]
    });
    expect(enhanceItem(state, 'a1')).toBe(state);
  });

  it('nad maximum to nejde', () => {
    const maxed = item({ enhancement: 10 });
    const state = game({ gold: 1e9, materialsInventory: RICH, inventory: [maxed] });
    expect(enhanceItem(state, maxed.instanceId)).toBe(state);
  });
});
