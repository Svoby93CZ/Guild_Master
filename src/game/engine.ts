/**
 * Kroky herní smyčky poskládané z čistých funkcí. Hook `useGameEngine` je
 * volá každou vteřinu a při návratu do hry; testy je volají přímo.
 */
import { GameState, SaveData } from '../types';
import { Rng, defaultRng } from './rules';
import { advanceTime } from './simulation';
import { applyEventsToJournal } from './journal';
import { applyOfflineProgress, describeOfflineReport, mergeReports } from './offline';
import { ensureDailyContracts, todaysContracts } from './daily';
import { questBoard } from './quests';
import { checkAchievements } from './achievements';
import { withLog } from './state';
import { migrateSave } from './save';

/** Delší výpadek časovače (uspaný telefon, záložka na pozadí) se dopočítá jako nepřítomnost. */
export const LONG_GAP_MS = 60_000;

/**
 * Přepočítá vývěsku, jen když se změnila – úrovně hrdinů nebo denní smlouvy.
 * Jinak vrátí stav beze změny, aby se rozhraní zbytečně nepřekreslovalo.
 */
export const syncQuestBoard = (state: GameState): GameState => {
  const board = questBoard(state.heroes, todaysContracts(state));
  const current = state.availableQuests ?? [];
  if (board.length === current.length && board.every((q, i) => q.id === current[i].id)) return state;
  return { ...state, availableQuests: board };
};

/** Údržba po každém posunu času: denní smlouvy, vývěska, úspěchy. */
const housekeeping = (state: GameState, now: number, rng: Rng): GameState =>
  checkAchievements(syncQuestBoard(ensureDailyContracts(state, now, rng)), now);

/** Běžný tik hry – posune čas z `from` do `to` a zapíše, co se stalo. */
export const tick = (state: GameState, from: number, to: number, rng: Rng = defaultRng): GameState => {
  const { state: advanced, events } = advanceTime(state, from, to, rng);
  return housekeeping(applyEventsToJournal(advanced, events), to, rng);
};

/**
 * Návrat do hry po nepřítomnosti (načtení savu nebo dlouhý výpadek časovače).
 * Výpravy se dopočítají najednou, do knihy výprav se zapíšou, ale deník
 * dostane jen jednu souhrnnou větu. Přehled se ukáže v okně „Vítejte zpět“.
 */
export const resume = (state: GameState, from: number, now: number, rng: Rng = defaultRng): GameState => {
  const { state: advanced, report, events } = applyOfflineProgress(state, now, from, rng);
  let next = applyEventsToJournal(advanced, events, false);
  if (report) {
    next = withLog({ ...next, offlineReport: mergeReports(state.offlineReport, report) }, describeOfflineReport(report), 'success', now);
  }
  return housekeeping(next, now, rng);
};

/** Načte stav ze savu (z úložiště nebo z importu) a dopočítá dobu od uložení. */
export const loadFromSave = (raw: unknown, now: number = Date.now(), rng: Rng = defaultRng): GameState => {
  const migrated = migrateSave(raw, now, rng);
  const savedAt = typeof (raw as SaveData | null)?.savedAt === 'number' ? (raw as SaveData).savedAt : now;
  return resume(migrated, Math.min(savedAt, now), now, rng);
};
