/** Výbava, kterou hrdina nosí. Lektvary a suroviny se počítají zvlášť. */
export type ItemType = 'weapon' | 'armor';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface ItemTemplate {
  id: string;
  name: string;
  type: ItemType;
  rarity: ItemRarity;
  /** Základní útok – bez vylepšení z kovárny. */
  attack: number;
  /** Základní obrana – bez vylepšení z kovárny. */
  defense: number;
  /** Základní prodejní cena. */
  value: number;
}

export interface InventoryItem extends ItemTemplate {
  instanceId: string;
  /**
   * Úroveň předmětu. Kořist z generovaných smluv má úroveň smlouvy a podle ní
   * i vyšší statistiky (ty už jsou v `attack`/`defense` započítané).
   */
  itemLevel?: number;
  /** Stupeň vylepšení z kovárny (0–10). Bonus se počítá v `itemStats`. */
  enhancement?: number;
}

export type HeroClass = 'warrior' | 'rogue' | 'mage';
export type Gender = 'm' | 'f';

/** Typ výpravy. Každé povolání má jeden, ve kterém je silnější. */
export type QuestKind = 'combat' | 'stealth' | 'arcane';

export type PotionId = 'healing' | 'strength';

export interface Hero {
  id: string;
  name: string;
  heroClass: HeroClass;
  gender: Gender;
  icon?: string;
  level: number;
  xp: number;
  maxHp: number;
  /** Může být i desetinné – zdraví v gildě dorůstá plynule. */
  currentHp: number;
  baseAttack: number;
  baseDefense: number;
  equipment: {
    weapon: InventoryItem | null;
    armor: InventoryItem | null;
  };
  status: 'idle' | 'questing' | 'dead';
  activeQuestId: string | null;
  questStartTime: number | null;
  /** Celá družina právě probíhající výpravy (včetně hrdiny), u výpravy o samotě null. */
  partyIds: string[] | null;
  story?: string;
  /** Po návratu se hrdina sám vydá na poslední výpravu znovu. */
  autoRepeat: boolean;
  /** Poslední výprava hrdiny – tu opakuje, když má zapnuté opakování. */
  repeatQuestId: string | null;
  /** S kým výpravu opakuje (u výpravy družiny), jinak null. */
  repeatPartyIds: string[] | null;
  /** Vypitý elixír síly, který posílí příští výpravu. */
  elixir: boolean;
}

export interface QuestRewards {
  xp: number;
  gold: number;
  materials: number;
  itemDropChance: number;
  possibleLootIds: string[];
  /** Úroveň předmětů v kořisti. Bez údaje mají předměty základní statistiky. */
  itemLevel?: number;
}

export interface Quest {
  id: string;
  name: string;
  description: string;
  kind: QuestKind;
  /** Úkoly dopočítané podle úrovně gildy, ne ručně napsané v constants. */
  generated?: boolean;
  /** Výprava pro družinu – kolik hrdinů musí a může vyrazit. Bez údaje jde hrdina sám. */
  party?: { min: number; max: number };
  /** Denní smlouva – úspěšně jde splnit jen jednou. */
  daily?: boolean;
  levelReq: number;
  durationMs: number;
  difficulty: number;
  rewards: QuestRewards;
}

export interface LogEntry {
  id: string;
  message: string;
  timestamp: number;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface CompletedQuest {
  id: string;
  questId: string;
  questName: string;
  heroId: string;
  heroName: string;
  /** Všichni členové družiny (u výpravy o samotě jen hrdina). */
  heroIds?: string[];
  completedAt: number;
  success: boolean;
  xpEarned: number;
  goldEarned: number;
  materialsEarned: number;
  manaCrystalsEarned?: number;
  lootItem?: InventoryItem;
  /** Popis náhodné události, pokud se cestou nějaká stala. */
  eventText?: string;
  party?: boolean;
  daily?: boolean;
}

export interface MaterialsInventory {
  ironOre: number;
  rawHide: number;
  oakWood: number;
  manaCrystal: number;
  ironBar: number;
  leatherStrap: number;
  steelNail: number;
  processedPlank: number;
}

export type MaterialKey = keyof MaterialsInventory;

/** Trvalá vylepšení gildy kupovaná za zlato. */
export interface GuildUpgrades {
  /** Pokladnice – zvyšuje výnos zlata. */
  treasury: number;
  /** Sklad – zvyšuje množství surovin z výprav. */
  warehouse: number;
  /** Cvičiště – zkracuje dobu trvání výprav. */
  trainingGround: number;
}

/** Souhrn toho, co se ve hře stalo, když u ní hráč nebyl. */
export interface OfflineReport {
  elapsedMs: number;
  cappedMs: number;
  questsCompleted: number;
  questsFailed: number;
  goldEarned: number;
  xpEarned: number;
  materialsEarned: number;
  itemsFound: number;
  levelsGained?: number;
  potionsUsed?: number;
  eventsFound?: number;
  heroesDied?: number;
  /** Předměty, které se prodaly z přeplněné truhly, a zlato za ně. */
  itemsSold?: number;
  salesGold?: number;
}

/** Statistiky za celou dobu hraní – přežijí i rozpuštění gildy. */
export interface LifetimeStats {
  questsCompleted: number;
  questsFailed: number;
  goldEarned: number;
  partyQuestsCompleted: number;
  dailyContractsCompleted: number;
  eventsFound: number;
  heroDeaths: number;
  heroesRecruited: number;
  itemsCrafted: number;
  masterworksCrafted: number;
  itemsEnhanced: number;
  potionsBrewed: number;
  highestHeroLevel: number;
  highestEnhancement: number;
}

/** Denní smlouvy. Každý den se vylosují nové. */
export interface DailyContracts {
  /** Místní datum ve tvaru RRRR-MM-DD. */
  day: string;
  /** Dnešní smlouvy a případně včerejší, na kterých je ještě někdo na cestě. */
  quests: Quest[];
  /** Id smluv, které už byly splněny. */
  claimed: string[];
}

export interface GameSettings {
  /** Hrdinové s opakováním si při zranění sami vezmou léčivý lektvar. */
  autoPotions: boolean;
}

/**
 * Běhový stav hry.
 *
 * `availableQuests` je vývěska odvozená z katalogu a úrovní hrdinů – do savu
 * se neukládá, aby se nově přidané úkoly dostaly i k hráčům se starým
 * uloženým postupem. Celkový počet surovin se neukládá jako pole, ale počítá
 * se z `materialsInventory` (viz `totalMaterials`), aby nešly rozsynchronizovat.
 */
export interface GameState {
  gold: number;
  materialsInventory: MaterialsInventory;
  potions: Record<PotionId, number>;
  heroes: Hero[];
  inventory: InventoryItem[];
  availableQuests: Quest[];
  logs: LogEntry[];
  completedQuests: CompletedQuest[];
  upgrades: GuildUpgrades;
  /** Sláva nasbíraná předchozími gildami – trvalý bonus k výnosům. */
  renown: number;
  /** Kolikrát už hráč gildu rozpustil. */
  prestigeCount: number;
  stats: LifetimeStats;
  /** Odemčené úspěchy: id → čas odemčení. */
  achievements: Record<string, number>;
  daily: DailyContracts | null;
  settings: GameSettings;
  /** Souhrn posledního offline postupu, dokud ho hráč neodklikne. */
  offlineReport?: OfflineReport | null;
}

/** Podoba dat v localStorage. Odvozený obsah (vývěska) se sem záměrně neukládá. */
export interface SaveData extends Omit<GameState, 'availableQuests' | 'offlineReport'> {
  version: number;
  savedAt: number;
}
