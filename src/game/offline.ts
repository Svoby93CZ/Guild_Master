/**
 * Dopočet postupu, který proběhl, když hráč hru neměl otevřenou.
 *
 * Používá stejnou simulaci jako běžící hra (`advanceTime`), jen ji pustí přes
 * celou dobu nepřítomnosti najednou. Hrdina bez zapnutého opakování dokončí
 * nejvýš tu jednu výpravu, na které byl; hrdina s opakováním plní výpravy dál,
 * mezi nimi si v gildě odpočine, když je zraněný.
 */
import { GameState, OfflineReport } from '../types';
import { Rng, defaultRng, totalMaterials } from './rules';
import { advanceTime, shiftTimeline, SimEvent } from './simulation';
import { formatDuration, formatNumber } from './text';

/** Nejvíc 8 hodin – delší nepřítomnost se dál nesčítá. */
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000;

/** Kratší pauza (přepnutí záložky, reload) se nehlásí jako nepřítomnost. */
export const OFFLINE_REPORT_THRESHOLD_MS = 60_000;

/** Pojistka proti zacyklení u velmi krátkých výprav. */
export const MAX_QUESTS_PER_HERO = 2000;

export const emptyReport = (elapsedMs: number, cappedMs: number): OfflineReport => ({
  elapsedMs,
  cappedMs,
  questsCompleted: 0,
  questsFailed: 0,
  goldEarned: 0,
  xpEarned: 0,
  materialsEarned: 0,
  itemsFound: 0,
  levelsGained: 0,
  potionsUsed: 0,
  eventsFound: 0,
  heroesDied: 0,
  itemsSold: 0,
  salesGold: 0
});

/** Sečte události do přehledu nepřítomnosti. */
export const summarizeEvents = (events: SimEvent[], elapsedMs: number, cappedMs: number): OfflineReport => {
  const report = emptyReport(elapsedMs, cappedMs);
  events.forEach(event => {
    if (event.type === 'potion') {
      report.potionsUsed = (report.potionsUsed ?? 0) + 1;
      return;
    }
    if (event.type === 'autoSell') {
      report.itemsSold = (report.itemsSold ?? 0) + event.count;
      report.salesGold = (report.salesGold ?? 0) + event.gold;
      return;
    }
    if (event.type !== 'expedition') return;
    const { outcome } = event;
    if (outcome.success) report.questsCompleted++;
    else report.questsFailed++;
    report.goldEarned += outcome.goldEarned;
    report.xpEarned += outcome.xpEarned * event.heroIds.length;
    report.materialsEarned += outcome.materialsEarned;
    if (outcome.loot) report.itemsFound++;
    report.levelsGained = (report.levelsGained ?? 0) + Object.values(outcome.levelsGained).reduce((a, b) => a + b, 0);
    if (outcome.bonus) report.eventsFound = (report.eventsFound ?? 0) + 1;
    report.heroesDied = (report.heroesDied ?? 0) + outcome.deaths.length;
  });
  return report;
};

/** Spojí dva přehledy – když hráč předchozí ještě neodklikl. */
export const mergeReports = (a: OfflineReport | null | undefined, b: OfflineReport): OfflineReport => {
  if (!a) return b;
  const add = (x?: number, y?: number) => (x ?? 0) + (y ?? 0);
  return {
    elapsedMs: a.elapsedMs + b.elapsedMs,
    cappedMs: a.cappedMs + b.cappedMs,
    questsCompleted: a.questsCompleted + b.questsCompleted,
    questsFailed: a.questsFailed + b.questsFailed,
    goldEarned: a.goldEarned + b.goldEarned,
    xpEarned: a.xpEarned + b.xpEarned,
    materialsEarned: a.materialsEarned + b.materialsEarned,
    itemsFound: a.itemsFound + b.itemsFound,
    levelsGained: add(a.levelsGained, b.levelsGained),
    potionsUsed: add(a.potionsUsed, b.potionsUsed),
    eventsFound: add(a.eventsFound, b.eventsFound),
    heroesDied: add(a.heroesDied, b.heroesDied),
    itemsSold: add(a.itemsSold, b.itemsSold),
    salesGold: add(a.salesGold, b.salesGold)
  };
};

export interface OfflineResult {
  state: GameState;
  report: OfflineReport | null;
  events: SimEvent[];
}

/**
 * Posune stav hry o dobu strávenou mimo hru.
 *
 * @param state  stav načtený ze savu
 * @param now    současný čas
 * @param savedAt kdy byl save zapsán
 */
export const applyOfflineProgress = (
  state: GameState,
  now: number,
  savedAt: number,
  rng: Rng = defaultRng
): OfflineResult => {
  const elapsedMs = Math.max(0, now - savedAt);
  const cappedMs = Math.min(elapsedMs, OFFLINE_CAP_MS);
  const { state: advanced, events } = advanceTime(state, savedAt, savedAt + cappedMs, rng, {
    maxQuestsPerHero: MAX_QUESTS_PER_HERO
  });
  // Čas nad strop se přeskočí: rozběhnuté výpravy pokračují, jako by hra stála.
  const next = shiftTimeline(advanced, elapsedMs - cappedMs);

  if (elapsedMs < OFFLINE_REPORT_THRESHOLD_MS) return { state: next, report: null, events };
  const report = summarizeEvents(events, elapsedMs, cappedMs);
  const anything = report.questsCompleted > 0 || report.questsFailed > 0;
  // Přehled se ukazuje jen tehdy, když se opravdu odehrála nějaká výprava.
  return { state: next, report: anything ? report : null, events };
};

/** Souhrnná věta do deníku gildy. */
export const describeOfflineReport = (r: OfflineReport): string => {
  const parts = [`Během vaší nepřítomnosti (${formatDuration(r.cappedMs)}) gilda dokončila ${r.questsCompleted} výprav`];
  if (r.questsFailed > 0) parts.push(`${r.questsFailed} selhalo`);
  parts.push(`vyděláno ${formatNumber(r.goldEarned)} zlata`);
  if (r.materialsEarned > 0) parts.push(`nasbíráno ${formatNumber(r.materialsEarned)} surovin`);
  if (r.itemsFound > 0) parts.push(`nalezeno ${r.itemsFound} předmětů`);
  if ((r.itemsSold ?? 0) > 0) parts.push(`z plné truhly prodáno ${r.itemsSold} předmětů za ${formatNumber(r.salesGold ?? 0)} zlata`);
  if ((r.levelsGained ?? 0) > 0) parts.push(`získáno ${r.levelsGained} úrovní`);
  if ((r.potionsUsed ?? 0) > 0) parts.push(`spotřebováno ${r.potionsUsed} lektvarů`);
  return parts.join(', ') + '.';
};

export { totalMaterials };
