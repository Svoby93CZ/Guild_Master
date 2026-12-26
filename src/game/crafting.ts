/**
 * Kovárna a alchymie jako čisté funkce: kování výbavy, zpracování surovin,
 * vaření lektvarů a vylepšování předmětů.
 *
 * Akce dostávají jen id receptu (nebo předmětu) – ceny i statistiky si berou
 * z dat, takže je rozhraní nemůže podstrčit jiné.
 */
import { GameState, InventoryItem, MaterialKey, MaterialsInventory } from '../types';
import {
  EQUIPMENT_RECIPES, MATERIAL_RECIPES, POTION_RECIPES, MASTERWORK_CHANCE,
  EquipmentRecipe, MaterialRecipe, PotionRecipe
} from '../data/recipes';
import { MATERIALS, POTIONS } from '../data/labels';
import { generateId } from '../lib/utils';
import { Rng, defaultRng, enhancementCost, enhancementOf, itemStats, MAX_ENHANCEMENT } from './rules';
import { withLog, emptyStats } from './state';

export type Cost = Partial<MaterialsInventory>;

const entries = (cost: Cost) =>
  (Object.entries(cost) as Array<[MaterialKey, number | undefined]>).filter(([, v]) => (v ?? 0) > 0) as Array<[MaterialKey, number]>;

/** Vynásobí cenu počtem opakování. */
export const scaleCost = (cost: Cost, times: number): Cost =>
  Object.fromEntries(entries(cost).map(([k, v]) => [k, v * times])) as Cost;

export const hasMaterials = (inv: MaterialsInventory, cost: Cost): boolean =>
  entries(cost).every(([k, v]) => (inv[k] ?? 0) >= v);

export const missingMaterials = (inv: MaterialsInventory, cost: Cost): Cost => {
  const missing: Cost = {};
  entries(cost).forEach(([k, v]) => {
    const have = inv[k] ?? 0;
    if (have < v) missing[k] = v - have;
  });
  return missing;
};

const subtract = (inv: MaterialsInventory, cost: Cost): MaterialsInventory => {
  const next = { ...inv };
  entries(cost).forEach(([k, v]) => { next[k] = (next[k] ?? 0) - v; });
  return next;
};

/** Kolikrát jde recept zaplatit z toho, co je v truhle. */
export const maxAffordable = (state: Pick<GameState, 'gold' | 'materialsInventory'>, cost: Cost, gold: number): number => {
  let times = gold > 0 ? Math.floor(state.gold / gold) : Infinity;
  entries(cost).forEach(([k, v]) => { times = Math.min(times, Math.floor((state.materialsInventory[k] ?? 0) / v)); });
  return Number.isFinite(times) ? Math.max(0, times) : 0;
};

export interface ProcessingStep {
  recipe: MaterialRecipe;
  times: number;
}

export interface CostPlan {
  /** Stačí, co je v truhle, bez dalšího zpracování. */
  affordable: boolean;
  /** Šlo by to s doděláním polotovarů ze surovin. */
  quickPossible: boolean;
  /** Které polotovary je potřeba dodělat a kolikrát. */
  steps: ProcessingStep[];
  /** Zlato navíc za zpracování. */
  extraGold: number;
}

/**
 * Plán zaplacení ceny. Když chybí polotovary (pruty, pásky…), spočítá, jestli
 * je jde dodělat ze surovin v truhle – takové „rychlé kování“ dělá kovárna
 * jedním tlačítkem.
 */
export const planCost = (state: Pick<GameState, 'gold' | 'materialsInventory'>, cost: Cost, gold: number): CostPlan => {
  const inv = state.materialsInventory;
  const affordable = state.gold >= gold && hasMaterials(inv, cost);
  if (affordable) return { affordable, quickPossible: true, steps: [], extraGold: 0 };

  const missing = missingMaterials(inv, cost);
  const steps: ProcessingStep[] = [];
  let extraGold = 0;
  let rawNeeded: Cost = {};
  let possible = true;

  entries(missing).forEach(([key, amount]) => {
    const recipe = MATERIAL_RECIPES.find(r => r.key === key);
    if (!recipe) { possible = false; return; }
    const times = Math.ceil(amount / recipe.yieldCount);
    steps.push({ recipe, times });
    extraGold += recipe.costGold * times;
    entries(scaleCost(recipe.costRaw, times)).forEach(([k, v]) => {
      rawNeeded = { ...rawNeeded, [k]: (rawNeeded[k] ?? 0) + v };
    });
  });

  if (possible) {
    // Suroviny potřebné přímo receptem (např. krystaly) a na zpracování se sčítají.
    const direct = Object.fromEntries(entries(cost).filter(([k]) => MATERIALS[k].raw)) as Cost;
    const combined: Cost = { ...rawNeeded };
    entries(direct).forEach(([k, v]) => { combined[k] = (combined[k] ?? 0) + v; });
    possible = hasMaterials(inv, combined) && state.gold >= gold + extraGold;
  }

  return { affordable: false, quickPossible: possible, steps, extraGold };
};

/** Provede kroky plánu – dodělá chybějící polotovary. */
const applySteps = (state: GameState, steps: ProcessingStep[]): GameState => {
  let inv = state.materialsInventory;
  let gold = state.gold;
  steps.forEach(({ recipe, times }) => {
    inv = subtract(inv, scaleCost(recipe.costRaw, times));
    inv = { ...inv, [recipe.key]: inv[recipe.key] + recipe.yieldCount * times };
    gold -= recipe.costGold * times;
  });
  return { ...state, materialsInventory: inv, gold };
};

/** Zaplatí cenu – případně s doděláním polotovarů. Vrací null, když to nejde. */
const pay = (state: GameState, cost: Cost, gold: number, quick: boolean): GameState | null => {
  const plan = planCost(state, cost, gold);
  if (!plan.affordable && !(quick && plan.quickPossible)) return null;
  const prepared = plan.affordable ? state : applySteps(state, plan.steps);
  if (prepared.gold < gold || !hasMaterials(prepared.materialsInventory, cost)) return null;
  return { ...prepared, gold: prepared.gold - gold, materialsInventory: subtract(prepared.materialsInventory, cost) };
};

const bumpStat = (state: GameState, key: keyof GameState['stats'], by = 1, max = false): GameState => {
  const stats = { ...(state.stats ?? emptyStats()) };
  stats[key] = max ? Math.max(stats[key], by) : stats[key] + by;
  return { ...state, stats };
};

export const findEquipmentRecipe = (id: string): EquipmentRecipe | undefined => EQUIPMENT_RECIPES.find(r => r.id === id);
export const findMaterialRecipe = (id: string): MaterialRecipe | undefined => MATERIAL_RECIPES.find(r => r.id === id);
export const findPotionRecipe = (id: string): PotionRecipe | undefined => POTION_RECIPES.find(r => r.id === id);

export interface CraftResult {
  state: GameState;
  item?: InventoryItem;
  masterwork?: boolean;
}

/** Vykove předmět podle receptu. S `quick` nejdřív dodělá chybějící polotovary. */
export const craftEquipment = (
  state: GameState,
  recipeId: string,
  options: { quick?: boolean; rng?: Rng; now?: number } = {}
): CraftResult => {
  const recipe = findEquipmentRecipe(recipeId);
  if (!recipe) return { state };
  const paid = pay(state, recipe.costMaterials, recipe.costGold, Boolean(options.quick));
  if (!paid) return { state };

  const rng = options.rng ?? defaultRng;
  const masterwork = rng() < MASTERWORK_CHANCE;
  const boost = (value: number) => value + Math.floor(value * 0.25) + 3;
  const item: InventoryItem = {
    id: recipe.id,
    instanceId: generateId(),
    name: masterwork ? `✨ Mistrovský: ${recipe.name}` : recipe.name,
    type: recipe.type,
    rarity: recipe.rarity,
    attack: masterwork && recipe.type === 'weapon' ? boost(recipe.attack) : recipe.attack,
    defense: masterwork && recipe.type === 'armor' ? boost(recipe.defense) : recipe.defense,
    value: masterwork ? recipe.value * 2 : recipe.value
  };

  let next: GameState = { ...paid, inventory: [...paid.inventory, item] };
  next = bumpStat(next, 'itemsCrafted');
  if (masterwork) next = bumpStat(next, 'masterworksCrafted');
  next = withLog(
    next,
    masterwork
      ? `✨ Kritický úspěch! Kovář vykoval '${item.name}' za ${recipe.costGold} zlata!`
      : `🔨 Kovář: Předmět '${recipe.name}' byl úspěšně vykován v dílně za ${recipe.costGold} zlata!`,
    'success',
    options.now
  );
  return { state: next, item, masterwork };
};

/** Zpracuje suroviny na polotovar (`times`× recept). */
export const processMaterial = (state: GameState, recipeId: string, times = 1, now?: number): GameState => {
  const recipe = findMaterialRecipe(recipeId);
  const count = Math.floor(times);
  if (!recipe || count < 1) return state;
  const cost = scaleCost(recipe.costRaw, count);
  const gold = recipe.costGold * count;
  if (state.gold < gold || !hasMaterials(state.materialsInventory, cost)) return state;
  const inv = subtract(state.materialsInventory, cost);
  const produced = recipe.yieldCount * count;
  return withLog(
    { ...state, gold: state.gold - gold, materialsInventory: { ...inv, [recipe.key]: inv[recipe.key] + produced } },
    `⚒️ Kovář zpracoval suroviny a vyrobil: ${produced}x ${MATERIALS[recipe.key].name}!`,
    'success',
    now
  );
};

/** Uvaří lektvar (`times`× recept). */
export const brewPotion = (state: GameState, recipeId: string, times = 1, now?: number): GameState => {
  const recipe = findPotionRecipe(recipeId);
  const count = Math.floor(times);
  if (!recipe || count < 1) return state;
  const cost = scaleCost(recipe.costMaterials, count);
  const gold = recipe.costGold * count;
  if (state.gold < gold || !hasMaterials(state.materialsInventory, cost)) return state;
  const produced = recipe.yieldCount * count;
  const potions = { ...state.potions, [recipe.potion]: (state.potions?.[recipe.potion] ?? 0) + produced };
  const next = bumpStat(
    { ...state, gold: state.gold - gold, materialsInventory: subtract(state.materialsInventory, cost), potions },
    'potionsBrewed',
    produced
  );
  return withLog(next, `🧪 Alchymista uvařil ${produced}x ${POTIONS[recipe.potion].name}.`, 'success', now);
};

/** Najde předmět v truhle nebo na hrdinovi, který je v gildě. */
export const locateItem = (state: GameState, instanceId: string):
  | { where: 'inventory'; item: InventoryItem }
  | { where: 'hero'; heroId: string; slot: 'weapon' | 'armor'; item: InventoryItem }
  | null => {
  const inInventory = state.inventory.find(i => i.instanceId === instanceId);
  if (inInventory) return { where: 'inventory', item: inInventory };
  for (const hero of state.heroes) {
    for (const slot of ['weapon', 'armor'] as const) {
      const item = hero.equipment[slot];
      if (item?.instanceId === instanceId) return { where: 'hero', heroId: hero.id, slot, item };
    }
  }
  return null;
};

/**
 * Vylepší předmět o jeden stupeň. Vybavení hrdiny na výpravě se upravit
 * nedá – kovář na něj nedosáhne.
 */
export const enhanceItem = (
  state: GameState,
  instanceId: string,
  options: { quick?: boolean; now?: number } = {}
): GameState => {
  const found = locateItem(state, instanceId);
  if (!found) return state;
  if (found.where === 'hero') {
    const owner = state.heroes.find(h => h.id === found.heroId);
    if (!owner || owner.status === 'questing') return state;
  }
  const cost = enhancementCost(found.item);
  if (!cost) return state;
  const paid = pay(state, cost.materials, cost.gold, Boolean(options.quick));
  if (!paid) return state;

  const level = enhancementOf(found.item) + 1;
  const upgraded: InventoryItem = { ...found.item, enhancement: Math.min(MAX_ENHANCEMENT, level) };
  let next: GameState = found.where === 'inventory'
    ? { ...paid, inventory: paid.inventory.map(i => (i.instanceId === instanceId ? upgraded : i)) }
    : {
        ...paid,
        heroes: paid.heroes.map(h =>
          h.id === found.heroId ? { ...h, equipment: { ...h.equipment, [found.slot]: upgraded } } : h
        )
      };
  next = bumpStat(next, 'itemsEnhanced');
  next = bumpStat(next, 'highestEnhancement', level, true);
  const stats = itemStats(upgraded);
  return withLog(
    next,
    `⚒️ Kovář vylepšil ${found.item.name} na +${level} (útok ${stats.attack}, obrana ${stats.defense}) za ${cost.gold} zlata.`,
    'success',
    options.now
  );
};
