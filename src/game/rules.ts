/**
 * Herní pravidla jako čisté funkce.
 *
 * Všechno, co počítá čísla (postup úrovní, souboj, ceny, odměny), žije tady a
 * nesahá na React ani na `localStorage`. Díky tomu jde stejná logika použít
 * jak pro běžící hru, tak pro dopočet postupu, který proběhl mimo hru, a jde
 * ji testovat bez prohlížeče. Náhoda se předává jako parametr `rng`, takže
 * test může dosadit předvídatelný generátor.
 */
import {
  Hero, Quest, MaterialsInventory, GuildUpgrades, InventoryItem, HeroClass, QuestKind
} from '../types';
import { RARITY_WEIGHT } from '../data/labels';

/** Zdroj náhody. Výchozí je `Math.random`, test dosadí vlastní. */
export type Rng = () => number;

export const defaultRng: Rng = Math.random;

// ---------------------------------------------------------------------------
// Postup úrovní
// ---------------------------------------------------------------------------

/**
 * Celkové XP potřebné k dosažení dané úrovně.
 *
 * Vzorec 50*(n-1)*n dává přesně stejná čísla jako původní ručně psaná tabulka
 * (0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500), ale na rozdíl od ní
 * nikde nekončí. Rozehrané gildy tak žádné XP neztratí.
 */
export const totalXpForLevel = (level: number): number => {
  if (level <= 1) return 0;
  return 50 * (level - 1) * level;
};

/** XP potřebné na přechod z `level` na `level + 1`. */
export const xpForNextLevel = (level: number): number =>
  totalXpForLevel(level + 1) - totalXpForLevel(level);

/** Úroveň odpovídající danému množství nasbíraných XP. */
export const levelForXp = (xp: number): number => {
  let level = 1;
  while (xp >= totalXpForLevel(level + 1)) level++;
  return level;
};

/** Postup k další úrovni v procentech (0–100). */
export const levelProgressPercent = (hero: Pick<Hero, 'level' | 'xp'>): number => {
  const current = totalXpForLevel(hero.level);
  const next = totalXpForLevel(hero.level + 1);
  if (next <= current) return 100;
  return Math.min(100, Math.max(0, ((hero.xp - current) / (next - current)) * 100));
};

/** Přírůstky statistik za každou získanou úroveň. */
export const LEVEL_UP_GAINS = { maxHp: 10, baseAttack: 3, baseDefense: 2 } as const;

/** Počáteční statistiky podle povolání. */
export const CLASS_BASE_STATS: Record<HeroClass, { maxHp: number; baseAttack: number; baseDefense: number }> = {
  warrior: { maxHp: 50, baseAttack: 8, baseDefense: 5 },
  rogue: { maxHp: 40, baseAttack: 10, baseDefense: 3 },
  mage: { maxHp: 30, baseAttack: 12, baseDefense: 2 }
};

// ---------------------------------------------------------------------------
// Povolání
// ---------------------------------------------------------------------------

export interface ClassPerk {
  /** Typ výprav, ve kterém je povolání silnější. */
  affinity: QuestKind;
  /** Kolik maxima zdraví stojí neúspěch. */
  failureHpLoss: number;
  /** Bonus ke zlatu z výprav. */
  goldBonus: number;
  /** Podíl magických krystalů mezi nalezenými surovinami. */
  crystalChance: number;
  /** Popis pasivní schopnosti do rozhraní. */
  perk: string;
}

export const CLASS_PERKS: Record<HeroClass, ClassPerk> = {
  warrior: {
    affinity: 'combat',
    failureHpLoss: 0.35,
    goldBonus: 0,
    crystalChance: 0.1,
    perk: 'Neúspěch stojí jen 35 % zdraví místo 50 %.'
  },
  rogue: {
    affinity: 'stealth',
    failureHpLoss: 0.5,
    goldBonus: 0.2,
    crystalChance: 0.1,
    perk: 'Z výprav nosí o 20 % víc zlata.'
  },
  mage: {
    affinity: 'arcane',
    failureHpLoss: 0.5,
    goldBonus: 0,
    crystalChance: 0.2,
    perk: 'Magické krystaly nachází dvakrát častěji.'
  }
};

/** Bonus k síle na výpravě, která sedí povolání. */
export const AFFINITY_BONUS = 0.25;
/** Bonus k síle po vypití elixíru síly. */
export const ELIXIR_BONUS = 0.25;
/** Bonus družiny za každé další odlišné povolání. */
export const PARTY_VARIETY_BONUS = 0.1;

// ---------------------------------------------------------------------------
// Předměty
// ---------------------------------------------------------------------------

export const MAX_ENHANCEMENT = 10;

/** Násobič statistik předmětu podle jeho úrovně. Do úrovně 5 beze změny. */
export const itemScale = (itemLevel: number): number => 1 + 0.15 * Math.max(0, itemLevel - 5);

export const enhancementOf = (item: Pick<InventoryItem, 'enhancement'>): number =>
  Math.max(0, Math.min(MAX_ENHANCEMENT, item.enhancement ?? 0));

/**
 * Statistiky předmětu včetně vylepšení z kovárny. Každý stupeň přidá 10 %
 * základní hodnoty (hlavní vlastnost aspoň +1). Záporné hodnoty se nemění.
 */
export const itemStats = (item: InventoryItem): { attack: number; defense: number } => {
  const k = enhancementOf(item);
  const bump = (base: number, primary: boolean) => {
    if (base <= 0 || k === 0) return base;
    const step = primary ? Math.max(1, Math.round(base * 0.1)) : Math.round(base * 0.1);
    return base + step * k;
  };
  return {
    attack: bump(item.attack, item.type === 'weapon'),
    defense: bump(item.defense, item.type === 'armor')
  };
};

/** Prodejní cena včetně vylepšení (+10 % za stupeň). */
export const itemValue = (item: InventoryItem): number =>
  Math.round(item.value * (1 + 0.1 * enhancementOf(item)));

/** Bojový přínos předmětu – stejná váha jako u síly hrdiny. */
export const itemPower = (item: InventoryItem): number => {
  const { attack, defense } = itemStats(item);
  return attack + defense * 0.5;
};

/** Kolik předmětů se vejde do truhly. Přebytečná kořist se sama prodá. */
export const INVENTORY_LIMIT = 100;

/**
 * Udrží truhlu v limitu: prodá nejlevnější nevylepšené předměty (u stejné
 * ceny ty starší). Hrdina, který celou noc opakuje krátký úkol, by jinak
 * přinesl stovky bezcenných kousků a save by rostl donekonečna.
 * Vylepšené předměty se nikdy neprodávají samy.
 */
export const trimInventory = (
  inventory: InventoryItem[],
  limit = INVENTORY_LIMIT
): { inventory: InventoryItem[]; sold: InventoryItem[] } => {
  const excess = inventory.length - limit;
  if (excess <= 0) return { inventory, sold: [] };
  const sold = inventory
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => enhancementOf(item) === 0)
    .sort((a, b) => itemValue(a.item) - itemValue(b.item) || itemPower(a.item) - itemPower(b.item) || a.index - b.index)
    .slice(0, excess)
    .map(({ item }) => item);
  if (sold.length === 0) return { inventory, sold };
  const ids = new Set(sold.map(item => item.instanceId));
  return { inventory: inventory.filter(item => !ids.has(item.instanceId)), sold };
};

export interface EnhanceCost {
  gold: number;
  materials: Partial<MaterialsInventory>;
}

/**
 * Cena dalšího stupně vylepšení. Roste se stupněm, raritou i úrovní předmětu;
 * od stupně +6 chce kovárna i magické krystaly. Na maximu vrací null.
 */
export const enhancementCost = (item: InventoryItem): EnhanceCost | null => {
  const k = enhancementOf(item);
  if (k >= MAX_ENHANCEMENT) return null;
  const step = k + 1;
  const unit = Math.max(1, Math.ceil((RARITY_WEIGHT[item.rarity] * itemScale(item.itemLevel ?? 1)) / 2));
  const materials: Partial<MaterialsInventory> = item.type === 'weapon'
    ? { ironBar: unit * step, leatherStrap: Math.ceil((unit * step) / 2) }
    : { leatherStrap: unit * step, steelNail: unit * step * 2 };
  if (step >= 6) materials.manaCrystal = (step - 5) * Math.max(1, Math.ceil(unit / 2));
  return { gold: Math.max(5, Math.round(item.value * 0.3 * step)), materials };
};

// ---------------------------------------------------------------------------
// Souboj
// ---------------------------------------------------------------------------

/** Bojová síla hrdiny včetně vybavení a jeho vylepšení. */
export const heroPower = (hero: Hero) => {
  const weapon = hero.equipment.weapon ? itemStats(hero.equipment.weapon) : { attack: 0, defense: 0 };
  const armor = hero.equipment.armor ? itemStats(hero.equipment.armor) : { attack: 0, defense: 0 };
  const attack = hero.baseAttack + weapon.attack + armor.attack;
  const defense = hero.baseDefense + weapon.defense + armor.defense;
  return { attack, defense, combat: attack + defense * 0.5 };
};

/** Má hrdina na výpravě navrch díky svému povolání? */
export const hasAffinity = (hero: Pick<Hero, 'heroClass'>, quest: Pick<Quest, 'kind'>): boolean =>
  CLASS_PERKS[hero.heroClass]?.affinity === quest.kind;

/** Síla hrdiny na konkrétní výpravě – s bonusem za povolání a elixír. */
export const questPower = (hero: Hero, quest: Quest): number => {
  const bonus = 1 + (hasAffinity(hero, quest) ? AFFINITY_BONUS : 0) + (hero.elixir ? ELIXIR_BONUS : 0);
  return heroPower(hero).combat * bonus;
};

/** Bonus družiny za pestrost povolání (0 pro hrdinu o samotě). */
export const partyVarietyBonus = (heroes: Pick<Hero, 'heroClass'>[]): number => {
  if (heroes.length < 2) return 0;
  return PARTY_VARIETY_BONUS * (new Set(heroes.map(h => h.heroClass)).size - 1);
};

/** Společná síla výpravy (jeden hrdina nebo celá družina). */
export const expeditionPower = (heroes: Hero[], quest: Quest): number =>
  heroes.reduce((sum, h) => sum + questPower(h, quest), 0) * (1 + partyVarietyBonus(heroes));

export const MIN_SUCCESS_CHANCE = 0.1;
export const MAX_SUCCESS_CHANCE = 0.95;

/** Šance na úspěch výpravy, vždy v rozmezí 10–95 %. */
export const expeditionChance = (heroes: Hero[], quest: Quest): number => {
  if (heroes.length === 0 || quest.difficulty <= 0) return MAX_SUCCESS_CHANCE;
  return Math.min(MAX_SUCCESS_CHANCE, Math.max(MIN_SUCCESS_CHANCE, expeditionPower(heroes, quest) / quest.difficulty));
};

/** Šance na úspěch hrdiny, který jde sám. */
export const successChance = (hero: Hero, quest: Quest): number => expeditionChance([hero], quest);

/** Kolik zdraví hrdinu stojí neúspěch. */
export const failureDamage = (hero: Pick<Hero, 'maxHp' | 'heroClass'>): number =>
  Math.floor(hero.maxHp * (CLASS_PERKS[hero.heroClass]?.failureHpLoss ?? 0.5));

/** Přežil by hrdina případný neúspěch? */
export const survivesFailure = (hero: Pick<Hero, 'maxHp' | 'heroClass' | 'currentHp'>): boolean =>
  hero.currentHp - failureDamage(hero) >= 1 - 1e-9;

// ---------------------------------------------------------------------------
// Zdraví
// ---------------------------------------------------------------------------

/** Za jak dlouho se hrdina v gildě sám plně zotaví. */
export const REGEN_FULL_MS = 5 * 60_000;

/** Kolik zdraví hrdina v gildě nabere za milisekundu. */
export const regenPerMs = (hero: Pick<Hero, 'maxHp'>): number => hero.maxHp / REGEN_FULL_MS;

/** Za kolik milisekund odpočinku by hrdina neúspěch přežil (0 = už teď). */
export const msUntilSafe = (hero: Pick<Hero, 'maxHp' | 'heroClass' | 'currentHp'>): number => {
  const needed = failureDamage(hero) + 1 - hero.currentHp;
  if (needed <= 1e-9) return 0;
  return Math.ceil(needed / regenPerMs(hero));
};

// ---------------------------------------------------------------------------
// Ceny
// ---------------------------------------------------------------------------

/**
 * Cena náboru dalšího hrdiny. Roste geometricky s velikostí gildy – jinak by
 * stačilo jednou zbohatnout a nakoupit libovolný počet hrdinů, kteří by pak
 * zlato vydělávali bez omezení.
 */
export const recruitCost = (heroCount: number): number =>
  Math.round(50 * Math.pow(1.55, Math.max(0, heroCount)));

/**
 * Cena vyléčení. Škáluje s úrovní hrdiny i s tím, kolik zdraví mu chybí, aby
 * léčení zůstalo citelné i v pozdní hře.
 */
export const healCost = (hero: Pick<Hero, 'level' | 'maxHp' | 'currentHp' | 'status'>): number => {
  const missing = Math.max(0, hero.maxHp - hero.currentHp);
  if (missing === 0 && hero.status !== 'dead') return 0;
  const missingRatio = hero.maxHp > 0 ? missing / hero.maxHp : 1;
  const base = 10 + 8 * hero.level;
  const cost = base * Math.max(0.35, missingRatio);
  // Oživení padlého hrdiny stojí dvojnásobek.
  return Math.max(5, Math.round(cost * (hero.status === 'dead' ? 2 : 1)));
};

// ---------------------------------------------------------------------------
// Vylepšení gildy
// ---------------------------------------------------------------------------

export const GUILD_UPGRADE_MAX_LEVEL = 20;

/** Cena dalšího stupně vylepšení gildy. */
export const guildUpgradeCost = (level: number): number =>
  Math.round(200 * Math.pow(1.8, Math.max(0, level)));

/** Násobič výnosu zlata ze všech zdrojů. */
export const goldMultiplier = (upgrades: GuildUpgrades, bonus = 0): number =>
  (1 + 0.15 * upgrades.treasury) * (1 + bonus);

/** Násobič množství surovin z výprav. */
export const materialMultiplier = (upgrades: GuildUpgrades): number => 1 + 0.15 * upgrades.warehouse;

/**
 * Násobič doby trvání výpravy. Každý stupeň cvičiště zkracuje výpravy o 6 %,
 * nejvýš však na polovinu původní doby.
 */
export const questDurationMultiplier = (upgrades: GuildUpgrades): number =>
  Math.max(0.5, 1 - 0.06 * upgrades.trainingGround);

/** Doba trvání výpravy po započtení vylepšení gildy. */
export const effectiveQuestDuration = (quest: Quest, upgrades: GuildUpgrades): number =>
  Math.max(1000, Math.round(quest.durationMs * questDurationMultiplier(upgrades)));

// ---------------------------------------------------------------------------
// Sláva a úspěchy
// ---------------------------------------------------------------------------

/**
 * Sláva získaná za rozpuštění gildy. Odvozuje se z celkových XP všech hrdinů,
 * odmocnina drží křivku v rozumných mezích i po mnoha resetech.
 */
export const renownFromRun = (heroes: Hero[]): number => {
  const totalXp = heroes.reduce((acc, h) => acc + h.xp, 0);
  if (totalXp < 1000) return 0;
  return Math.floor(Math.sqrt(totalXp / 1000));
};

/** Trvalý bonus k výnosům za nasbíranou slávu (0.08 = +8 % za bod). */
export const renownBonus = (renown: number): number => 0.08 * Math.max(0, renown);

/** Trvalý bonus za každý odemčený úspěch. */
export const ACHIEVEMENT_BONUS = 0.02;

/** Celkový bonus ke zlatu a XP ze slávy a úspěchů. */
export const yieldBonus = (renown: number, achievementCount = 0): number =>
  renownBonus(renown) + ACHIEVEMENT_BONUS * Math.max(0, achievementCount);

// ---------------------------------------------------------------------------
// Odměny za výpravu
// ---------------------------------------------------------------------------

export type RawMaterialAward = Pick<MaterialsInventory, 'ironOre' | 'rawHide' | 'oakWood' | 'manaCrystal'>;

/**
 * Rozdělí daný počet surovin mezi čtyři základní druhy (35 % ruda, 30 % dřevo,
 * 25 % kůže, 10 % krystaly). Vyšší `crystalChance` přidá krystaly na úkor
 * ostatních ve stejném poměru.
 */
export const rollRawMaterials = (count: number, rng: Rng = defaultRng, crystalChance = 0.1): RawMaterialAward => {
  const awarded: RawMaterialAward = { ironOre: 0, rawHide: 0, oakWood: 0, manaCrystal: 0 };
  const k = (1 - crystalChance) / 0.9;
  for (let i = 0; i < count; i++) {
    const r = rng();
    if (r < 0.35 * k) awarded.ironOre++;
    else if (r < 0.65 * k) awarded.oakWood++;
    else if (r < 0.9 * k) awarded.rawHide++;
    else awarded.manaCrystal++;
  }
  return awarded;
};

/** Součet všech surovin v truhle – jediný zdroj pravdy pro celkový počet. */
export const totalMaterials = (inv: MaterialsInventory): number =>
  (Object.keys(inv) as Array<keyof MaterialsInventory>).reduce((acc, key) => acc + (inv[key] || 0), 0);
