/**
 * Uložený postup: převod starších savů na aktuální podobu a export/import
 * postupu mezi zařízeními (kód, soubor, odkaz).
 */
import { GameState, Hero, Gender, SaveData, InventoryItem } from '../types';
import { HERO_NAMES } from '../data/constants';
import { Rng, defaultRng } from './rules';
import {
  createNewGame, DEFAULT_MATERIALS_INVENTORY, DEFAULT_SETTINGS, DEFAULT_UPGRADES, NO_POTIONS,
  STARTING_POTIONS, emptyStats, withQuestBoard
} from './state';
import { ensureDailyContracts } from './daily';

export const SAVE_KEY = 'guild_master_save';
export const SAVE_VERSION = 4;

/** Rod hrdiny ze starého savu – podle známých jmen, jinak podle koncovky. */
export const inferGender = (name: string): Gender => {
  const trimmed = (name || '').trim();
  if (HERO_NAMES.f.includes(trimmed)) return 'f';
  if (HERO_NAMES.m.includes(trimmed)) return 'm';
  return /[aeě]$/i.test(trimmed) ? 'f' : 'm';
};

const isItem = (item: unknown): item is InventoryItem =>
  Boolean(item) && typeof item === 'object' &&
  ((item as InventoryItem).type === 'weapon' || (item as InventoryItem).type === 'armor');

const migrateHero = (h: Partial<Hero>): Hero => ({
  ...(h as Hero),
  gender: h.gender === 'f' || h.gender === 'm' ? h.gender : inferGender(h.name ?? ''),
  autoRepeat: Boolean(h.autoRepeat),
  partyIds: Array.isArray(h.partyIds) ? h.partyIds : null,
  // Starší savy si poslední výpravu nepamatovaly – stačí ta rozběhnutá.
  repeatQuestId: h.repeatQuestId ?? (h.status === 'questing' ? h.activeQuestId ?? null : null),
  repeatPartyIds: Array.isArray(h.repeatPartyIds) ? h.repeatPartyIds : null,
  elixir: Boolean(h.elixir),
  equipment: {
    weapon: isItem(h.equipment?.weapon) ? h.equipment!.weapon : null,
    armor: isItem(h.equipment?.armor) ? h.equipment!.armor : null
  }
});

/**
 * Převede libovolný starší save na aktuální podobu. Každý krok migrace je
 * aditivní – chybějící pole se doplní z výchozích hodnot, neznámá se zahodí.
 * Díky tomu jde do hry přidávat obsah, aniž by se rozbil dosavadní postup.
 */
export const migrateSave = (raw: unknown, now = Date.now(), rng: Rng = defaultRng): GameState => {
  const fresh = createNewGame(now, rng);
  if (!raw || typeof raw !== 'object') return fresh;
  const parsed = raw as Partial<SaveData>;
  const version = typeof parsed.version === 'number' ? parsed.version : 1;

  // Elara (hero_2) byla z hry odebrána – vyřadit ji i ze starých savů.
  const heroes: Hero[] = Array.isArray(parsed.heroes)
    ? parsed.heroes.filter(h => h && typeof h === 'object' && h.id !== 'hero_2').map(migrateHero)
    : fresh.heroes;

  const completedQuests = Array.isArray(parsed.completedQuests) ? parsed.completedQuests : [];
  const stats = { ...emptyStats(), ...(parsed.stats || {}) };
  if (!parsed.stats) {
    // Starší savy statistiky nevedly – odhad z toho, co se v nich dochovalo.
    const won = completedQuests.filter(q => q.success);
    stats.questsCompleted = won.length;
    stats.questsFailed = completedQuests.length - won.length;
    stats.goldEarned = won.reduce((sum, q) => sum + (q.goldEarned || 0), 0);
  }
  stats.highestHeroLevel = Math.max(stats.highestHeroLevel, ...heroes.map(h => h.level || 1));

  const state: GameState = {
    gold: typeof parsed.gold === 'number' ? parsed.gold : fresh.gold,
    materialsInventory: { ...DEFAULT_MATERIALS_INVENTORY, ...(parsed.materialsInventory || {}) },
    // Gildy ze starší verze dostanou na uvítanou pár lektvarů.
    potions: { ...NO_POTIONS, ...(version < 4 ? STARTING_POTIONS : {}), ...(parsed.potions || {}) },
    heroes,
    inventory: Array.isArray(parsed.inventory) ? parsed.inventory.filter(isItem) : [],
    // Vývěska se záměrně nebere ze savu, ale skládá se z katalogu a úrovní
    // hrdinů, aby se nový obsah objevil i rozehraným gildám.
    availableQuests: [],
    logs: Array.isArray(parsed.logs) ? parsed.logs : fresh.logs,
    completedQuests,
    upgrades: { ...DEFAULT_UPGRADES, ...(parsed.upgrades || {}) },
    renown: typeof parsed.renown === 'number' ? parsed.renown : 0,
    prestigeCount: typeof parsed.prestigeCount === 'number' ? parsed.prestigeCount : 0,
    stats,
    achievements: parsed.achievements && typeof parsed.achievements === 'object' ? parsed.achievements : {},
    daily: parsed.daily && typeof parsed.daily === 'object' && Array.isArray(parsed.daily.quests) ? parsed.daily : null,
    settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
    offlineReport: null
  };
  return withQuestBoard(ensureDailyContracts(state, now, rng));
};

/** Podoba stavu, která se ukládá. Odvozené části (vývěska, přehled) vynechává. */
export const toSaveData = (state: GameState, now = Date.now()): SaveData => {
  const { availableQuests: _quests, offlineReport: _report, ...persisted } = state;
  return { ...persisted, version: SAVE_VERSION, savedAt: now };
};

export const serializeSave = (state: GameState, now = Date.now()): string => JSON.stringify(toSaveData(state, now));

/**
 * Zkrácený save pro kód a odkaz: bez deníku a jen s posledními výpravami,
 * aby se kód vešel do zprávy. Postup samotný je kompletní.
 */
export const serializeCompactSave = (state: GameState, now = Date.now()): string =>
  JSON.stringify({ ...toSaveData(state, now), logs: [], completedQuests: (state.completedQuests ?? []).slice(0, 10) });

// ---------------------------------------------------------------------------
// Přenos postupu
// ---------------------------------------------------------------------------

const CODE_GZIP = 'GM2.';
const CODE_PLAIN = 'GM1.';

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (text: string): Uint8Array => {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const pipe = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> => {
  const output = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(output).arrayBuffer());
};

/** Zabalí uložený postup do krátkého kódu, který jde poslat nebo vložit do odkazu. */
export const encodeSaveCode = async (json: string): Promise<string> => {
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream !== 'undefined') {
    return CODE_GZIP + toBase64Url(await pipe(bytes, new CompressionStream('gzip')));
  }
  return CODE_PLAIN + toBase64Url(bytes);
};

export class SaveImportError extends Error {}

/**
 * Přečte kód, odkaz s kódem nebo přímo JSON ze souboru a vrátí data savu.
 * Na nesmysl odpoví srozumitelnou chybou.
 */
export const decodeSave = async (input: string): Promise<SaveData> => {
  let text = (input || '').trim();
  const hashIndex = text.indexOf('#import=');
  if (hashIndex >= 0) text = decodeURIComponent(text.slice(hashIndex + '#import='.length));

  let json: string;
  try {
    if (text.startsWith('{')) json = text;
    else if (text.startsWith(CODE_GZIP)) {
      if (typeof DecompressionStream === 'undefined') {
        throw new SaveImportError('Tenhle prohlížeč neumí rozbalit komprimovaný kód. Zkuste přenos souborem.');
      }
      json = new TextDecoder().decode(await pipe(fromBase64Url(text.slice(CODE_GZIP.length)), new DecompressionStream('gzip')));
    } else if (text.startsWith(CODE_PLAIN)) {
      json = new TextDecoder().decode(fromBase64Url(text.slice(CODE_PLAIN.length)));
    } else {
      throw new SaveImportError('Tohle nevypadá jako kód postupu z Guild Master.');
    }
  } catch (e) {
    if (e instanceof SaveImportError) throw e;
    throw new SaveImportError('Kód postupu je poškozený nebo neúplný. Zkopírujte ho prosím celý znovu.');
  }

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new SaveImportError('Kód postupu je poškozený nebo neúplný. Zkopírujte ho prosím celý znovu.');
  }
  if (!data || typeof data !== 'object' || !Array.isArray((data as SaveData).heroes)) {
    throw new SaveImportError('Tohle nevypadá jako uložená hra Guild Master.');
  }
  return data as SaveData;
};
