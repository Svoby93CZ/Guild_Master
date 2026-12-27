/**
 * Pomocníci pro české texty: skloňování podle rodu, výčty jmen a formát čísel
 * a časů. Používá je deník gildy i rozhraní.
 */
import { Gender, Hero } from '../types';
import { MATERIALS } from '../data/labels';
import { RawMaterialAward } from './rules';

/**
 * Doplní koncovky podle rodu: „vyrazil(a)“ → „vyrazil“ / „vyrazila“.
 * Tvar s „(a)“ je zároveň čitelný i bez úpravy.
 */
export const inflect = (gender: Gender | undefined, text: string): string =>
  text.replace(/\(a\)/g, gender === 'f' ? 'a' : '');

/** „Hrdina“ / „Hrdinka“. */
export const heroWord = (gender: Gender | undefined, capitalized = true): string => {
  const word = gender === 'f' ? 'hrdinka' : 'hrdina';
  return capitalized ? word[0].toUpperCase() + word.slice(1) : word;
};

/** Český plurál: plural(1, 'předmět', 'předměty', 'předmětů') → „předmět“. */
export const plural = (count: number, one: string, few: string, many: string): string => {
  const n = Math.abs(count);
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
};

/** Výčet jmen: „Grom“, „Grom a Kira“, „Grom, Kira a Astrid“. */
export const listNames = (names: string[]): string => {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} a ${names[names.length - 1]}`;
};

/**
 * Podmět věty pro jednoho hrdinu nebo družinu. Družina je v češtině rodu
 * ženského, takže se u ní dá skloňovat stejně jako u hrdinky.
 */
export const subject = (heroes: Pick<Hero, 'name' | 'gender'>[]): { text: string; gender: Gender } => {
  if (heroes.length === 1) return { text: heroes[0].name, gender: heroes[0].gender };
  return { text: `Družina (${listNames(heroes.map(h => h.name))})`, gender: 'f' };
};

const NUMBER_FORMAT = new Intl.NumberFormat('cs-CZ');

/** Číslo s mezerami po tisících, velká čísla zkráceně (1,2 mil.). */
export const formatNumber = (value: number): string => {
  const n = Math.round(value);
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} mld.`;
  if (abs >= 1e6) return `${(n / 1e6).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} mil.`;
  return NUMBER_FORMAT.format(n);
};

/** Doba trvání: „45 s“, „2 min 30 s“, „1 h 5 min“. */
export const formatDuration = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  if (minutes > 0) return seconds > 0 ? `${minutes} min ${seconds} s` : `${minutes} min`;
  return `${seconds} s`;
};

/** Výčet nalezených surovin do deníku. */
export const describeMaterials = (award: RawMaterialAward): string => {
  const parts: string[] = [];
  (['ironOre', 'rawHide', 'oakWood', 'manaCrystal'] as const).forEach(key => {
    if (award[key] > 0) parts.push(`${award[key]}x ${MATERIALS[key].name}`);
  });
  return parts.join(', ');
};
