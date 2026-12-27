/**
 * Recepty kovárny a alchymistické dílny. Dřív byly natvrdo v komponentě
 * kovárny – tady je najde i herní logika (výroba podle id receptu) a testy.
 */
import { ItemRarity, ItemType, MaterialKey, MaterialsInventory, PotionId } from '../types';

export interface EquipmentRecipe {
  id: string;
  name: string;
  type: ItemType;
  rarity: ItemRarity;
  attack: number;
  defense: number;
  value: number;
  costMaterials: Partial<MaterialsInventory>;
  costGold: number;
  description: string;
}

export interface MaterialRecipe {
  id: string;
  name: string;
  key: MaterialKey;
  costRaw: Partial<MaterialsInventory>;
  costGold: number;
  yieldCount: number;
  icon: string;
  description: string;
}

export interface PotionRecipe {
  id: string;
  potion: PotionId;
  costMaterials: Partial<MaterialsInventory>;
  costGold: number;
  yieldCount: number;
  description: string;
}

/** Šance, že kovář vykove mistrovský kus. */
export const MASTERWORK_CHANCE = 0.15;

export const MATERIAL_RECIPES: MaterialRecipe[] = [
  {
    id: 'mat_iron_bar',
    name: 'Železný prut',
    key: 'ironBar',
    costRaw: { ironOre: 2 },
    costGold: 2,
    yieldCount: 1,
    icon: '🔩',
    description: 'Tavený kovový ingot vhodný k tvoření čepelí a pevné výztuhy.'
  },
  {
    id: 'mat_leather_strap',
    name: 'Kožený pásek',
    key: 'leatherStrap',
    costRaw: { rawHide: 2 },
    costGold: 1,
    yieldCount: 1,
    icon: '🎗️',
    description: 'Pevně stažený pruh kůže pro rukojeti zbraní a řemení zbrojí.'
  },
  {
    id: 'mat_steel_nails',
    name: 'Ocelové hřebíky',
    key: 'steelNail',
    costRaw: { ironOre: 1 },
    costGold: 1,
    yieldCount: 4,
    icon: '📌',
    description: 'Sada drobných ocelových hřebíků k upevňování plátů k dřevu či kůži.'
  },
  {
    id: 'mat_processed_plank',
    name: 'Zpracované prkno',
    key: 'processedPlank',
    costRaw: { oakWood: 2 },
    costGold: 1,
    yieldCount: 1,
    icon: '🪵',
    description: 'Ohoblované a zpevněné dubové prkno pro štíty a pevné násady.'
  }
];

export const EQUIPMENT_RECIPES: EquipmentRecipe[] = [
  {
    id: 'recipe_shield_1',
    name: 'Dubový pukléř',
    type: 'armor',
    rarity: 'common',
    attack: 0,
    defense: 4,
    value: 15,
    costMaterials: { processedPlank: 2, steelNail: 4, leatherStrap: 1 },
    costGold: 10,
    description: 'Jednoduchý, ale pevný dřevěný štít pobitý surovým železem.'
  },
  {
    id: 'recipe_sword_1',
    name: 'Lovecký ocelový tesák',
    type: 'weapon',
    rarity: 'uncommon',
    attack: 10,
    defense: 0,
    value: 40,
    costMaterials: { ironBar: 3, leatherStrap: 2, steelNail: 2 },
    costGold: 20,
    description: 'Pevná jednoruční čepel vhodná pro přežití v divočině.'
  },
  {
    id: 'recipe_armor_1',
    name: 'Zpevněná kožená vesta',
    type: 'armor',
    rarity: 'uncommon',
    attack: 0,
    defense: 10,
    value: 45,
    costMaterials: { leatherStrap: 6, ironBar: 1, steelNail: 8 },
    costGold: 25,
    description: 'Lehká kožená zbroj vyztužená kovovými pláty v klíčových místech.'
  },
  {
    id: 'recipe_staff_1',
    name: 'Hůl blesků',
    type: 'weapon',
    rarity: 'rare',
    attack: 22,
    defense: 1,
    value: 110,
    costMaterials: { processedPlank: 3, manaCrystal: 5, leatherStrap: 2 },
    costGold: 60,
    description: 'Jasanová hůl zakončená rezonujícím elementálním krystalem.'
  },
  {
    id: 'recipe_armor_2',
    name: 'Kroužková košile',
    type: 'armor',
    rarity: 'rare',
    attack: 0,
    defense: 18,
    value: 140,
    costMaterials: { ironBar: 10, steelNail: 16, leatherStrap: 4 },
    costGold: 80,
    description: 'Tisíce ručně nýtovaných ocelových kroužků chránících tělo před seky.'
  },
  {
    id: 'recipe_sword_2',
    name: 'Zubatá čepel stínů',
    type: 'weapon',
    rarity: 'epic',
    attack: 34,
    defense: -1,
    value: 220,
    costMaterials: { ironBar: 12, manaCrystal: 6, leatherStrap: 4 },
    costGold: 140,
    description: 'Temná čepel vykovaná z meteorické rudy obdařená dravou magií.'
  },
  {
    id: 'recipe_armor_3',
    name: 'Plátový krunýř paladina',
    type: 'armor',
    rarity: 'epic',
    attack: 2,
    defense: 28,
    value: 260,
    costMaterials: { ironBar: 15, steelNail: 12, processedPlank: 2, manaCrystal: 3 },
    costGold: 170,
    description: 'Těžký leštěný krunýř, který odráží sluneční svit i nejtvrdší rány.'
  },
  {
    id: 'recipe_sword_3',
    name: 'Sluneční meč krále',
    type: 'weapon',
    rarity: 'legendary',
    attack: 60,
    defense: 5,
    value: 500,
    costMaterials: { ironBar: 20, manaCrystal: 12, leatherStrap: 6, steelNail: 10 },
    costGold: 300,
    description: 'Legendární zbraň nesoucí plameny dávného fénixe. Vůle králů.'
  },
  {
    id: 'recipe_armor_4',
    name: 'Aegis padlých bohů',
    type: 'armor',
    rarity: 'legendary',
    attack: 5,
    defense: 45,
    value: 550,
    costMaterials: { ironBar: 22, manaCrystal: 15, leatherStrap: 8, steelNail: 20 },
    costGold: 350,
    description: 'Štít vykovaný ze zbytků nebeské brány. Chrání nositele před osudem.'
  }
];

export const POTION_RECIPES: PotionRecipe[] = [
  {
    id: 'potion_healing',
    potion: 'healing',
    costMaterials: { oakWood: 2, rawHide: 1 },
    costGold: 10,
    yieldCount: 1,
    description: 'Hustý odvar z dubové kůry v koženém měchu. Zacelí rány během chvilky.'
  },
  {
    id: 'potion_strength',
    potion: 'strength',
    costMaterials: { manaCrystal: 2, ironOre: 2 },
    costGold: 25,
    yieldCount: 1,
    description: 'Železitý nápoj prosycený magií krystalů. Na jednu výpravu dodá síly navíc.'
  }
];
