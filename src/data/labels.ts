/**
 * Názvy a popisky sdílené herní logikou i rozhraním, aby se nikde
 * nerozjížděly (dřív byly rozkopírované po několika komponentách).
 */
import { Gender, HeroClass, ItemRarity, MaterialKey, PotionId, QuestKind } from '../types';

export const RARITY_LABELS: Record<ItemRarity, string> = {
  common: 'Běžné',
  uncommon: 'Neobvyklé',
  rare: 'Vzácné',
  epic: 'Epické',
  legendary: 'Legendární'
};

/** Pořadí rarit – pro řazení a pro cenu vylepšení. */
export const RARITY_WEIGHT: Record<ItemRarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5
};

export const RARITIES: ItemRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export interface MaterialInfo {
  name: string;
  short: string;
  icon: string;
  description: string;
  /** Surovina z výprav, nebo polotovar z dílny. */
  raw: boolean;
}

export const MATERIALS: Record<MaterialKey, MaterialInfo> = {
  ironOre: { name: 'Železná ruda', short: 'Žel. ruda', icon: '⛏️', raw: true, description: 'Surovina kovářů pro tavbu prutů a hřebíků.' },
  rawHide: { name: 'Surová kůže', short: 'Sur. kůže', icon: '🐾', raw: true, description: 'Stažená kůže ze zvěře, základ pro řemení a pásky.' },
  oakWood: { name: 'Dubové dřevo', short: 'Dub. dřevo', icon: '🌲', raw: true, description: 'Tvrdé dřevo na násady, prkna i odvar z dubové kůry.' },
  manaCrystal: { name: 'Magický krystal', short: 'Krystal', icon: '🔮', raw: true, description: 'Koncentrovaná magie k očarování předmětů a elixírům.' },
  ironBar: { name: 'Železný prut', short: 'Žel. prut', icon: '🔩', raw: false, description: 'Tavený ingot – polotovar pro čepele a výztuhy.' },
  leatherStrap: { name: 'Kožený pásek', short: 'Kož. pásek', icon: '🎗️', raw: false, description: 'Zpracovaný pruh kůže na rukojeti a řemení.' },
  steelNail: { name: 'Ocelový hřebík', short: 'Hřebíky', icon: '📌', raw: false, description: 'Drobné spoje pro pláty, štíty a zbroje.' },
  processedPlank: { name: 'Zpracované prkno', short: 'Prkno', icon: '🪵', raw: false, description: 'Ohoblované dubové prkno pro štíty a násady.' }
};

export const MATERIAL_KEYS = Object.keys(MATERIALS) as MaterialKey[];
export const RAW_MATERIAL_KEYS = MATERIAL_KEYS.filter(k => MATERIALS[k].raw);

export const CLASS_LABELS: Record<HeroClass, Record<Gender, string>> = {
  warrior: { m: 'Válečník', f: 'Válečnice' },
  rogue: { m: 'Tulák', f: 'Tulačka' },
  mage: { m: 'Mág', f: 'Mágyně' }
};

export const classLabel = (heroClass: HeroClass, gender: Gender = 'm'): string =>
  CLASS_LABELS[heroClass]?.[gender] ?? heroClass;

export const KIND_LABELS: Record<QuestKind, { name: string; icon: string; className: string }> = {
  combat: { name: 'Boj', icon: '⚔️', className: 'text-rose-300 border-rose-500/40 bg-rose-950/30' },
  stealth: { name: 'Lest', icon: '🗡️', className: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/30' },
  arcane: { name: 'Magie', icon: '✨', className: 'text-fuchsia-300 border-fuchsia-500/40 bg-fuchsia-950/30' }
};

export const POTIONS: Record<PotionId, { name: string; icon: string; description: string }> = {
  healing: {
    name: 'Léčivý lektvar',
    icon: '🧪',
    description: 'Okamžitě doplní zdraví do plna. Hrdinové s opakováním si ho při zranění vezmou sami.'
  },
  strength: {
    name: 'Elixír síly',
    icon: '⚗️',
    description: 'Posílí bojovou sílu hrdiny o 25 % na příští výpravu.'
  }
};
