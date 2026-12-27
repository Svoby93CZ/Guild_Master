/**
 * Převod událostí ze simulace na záznamy v deníku a v knize výprav.
 * Herní logika vrací jen „co se stalo“, tady se z toho stávají české věty.
 */
import { CompletedQuest, GameState, Hero, LogEntry } from '../types';
import { POTIONS } from '../data/labels';
import { generateId } from '../lib/utils';
import { SimEvent } from './simulation';
import { BonusEvent } from './quests';
import { describeMaterials, formatNumber, inflect, listNames, plural, subject } from './text';
import { LOG_LIMIT, makeLog } from './state';

type Subject = { text: string; gender: Hero['gender'] };

export const describeBonusEvent = (subj: Subject, bonus: BonusEvent): string => {
  switch (bonus.kind) {
    case 'treasure':
      return inflect(subj.gender, `${subj.text} cestou zpět narazil(a) na zapomenutou skrýš: +${formatNumber(bonus.gold)} zlata.`);
    case 'scroll':
      return inflect(subj.gender, `${subj.text} našel(a) starý svitek s radami mistrů: +${formatNumber(bonus.xp)} XP.`);
    case 'cache':
      return inflect(subj.gender, `${subj.text} objevil(a) opuštěný sklad: +${formatNumber(bonus.materials)} surovin.`);
    case 'shrine':
      return inflect(subj.gender, `${subj.text} si odpočinul(a) u lesní svatyně a vrátil(a) se plně zdráv(a).`);
  }
};

const expeditionMessage = (event: Extract<SimEvent, { type: 'expedition' }>): { message: string; type: LogEntry['type'] } => {
  const { quest, before, outcome } = event;
  const subj = subject(before);
  const party = before.length > 1;
  const prefix = quest.daily ? '📅 ' : party ? '🤝 ' : '';

  if (!outcome.success) {
    let message = party
      ? inflect('f', `${prefix}${subj.text} neuspěla na výpravě ${quest.name}. Každý člen utržil zranění.`)
      : inflect(subj.gender, `${prefix}${subj.text} selhal(a) při plnění úkolu ${quest.name} a ztratil(a) ${formatNumber(outcome.hpLost[before[0].id] ?? 0)} HP.`);
    outcome.deaths.forEach(id => {
      const fallen = before.find(h => h.id === id);
      if (fallen) message += inflect(fallen.gender, ` ${fallen.name} padl(a)!`);
    });
    return { message, type: outcome.deaths.length > 0 ? 'error' : 'warning' };
  }

  const materials = describeMaterials(outcome.materials);
  const materialsText = materials ? ` a suroviny (${materials})` : '';
  // Název předmětu nejde spolehlivě skloňovat, proto „Kořist: …“ místo „našel …“.
  const lootText = outcome.loot
    ? `. Kořist: ${outcome.loot.name}${outcome.loot.itemLevel ? ` (úr. ${outcome.loot.itemLevel})` : ''}`
    : '';
  const xpText = party ? `každý člen ${formatNumber(outcome.xpEarned)} XP` : `${formatNumber(outcome.xpEarned)} XP`;
  let message = inflect(
    subj.gender,
    `${prefix}${subj.text} úspěšně dokončil(a) ${party ? 'výpravu' : 'úkol'} ${quest.name}! Získal(a) ${formatNumber(outcome.goldEarned)} zlata, ${xpText}${materialsText}${lootText}.`
  );
  outcome.heroes.forEach(h => {
    const gained = outcome.levelsGained[h.id] ?? 0;
    if (gained > 0) message += inflect(h.gender, ` ${h.name} dosáhl(a) úrovně ${h.level}!`);
  });
  if (outcome.bonus) message += ` ${describeBonusEvent(subj, outcome.bonus)}`;
  return { message, type: 'success' };
};

const expeditionRecord = (event: Extract<SimEvent, { type: 'expedition' }>): CompletedQuest => {
  const { quest, before, outcome, at } = event;
  return {
    id: generateId(),
    questId: quest.id,
    questName: quest.name,
    heroId: before[0]?.id ?? '',
    heroName: before.map(h => h.name).join(', '),
    heroIds: before.map(h => h.id),
    completedAt: at,
    success: outcome.success,
    xpEarned: outcome.xpEarned,
    goldEarned: outcome.goldEarned,
    materialsEarned: outcome.materialsEarned,
    manaCrystalsEarned: outcome.materials.manaCrystal,
    lootItem: outcome.loot,
    eventText: outcome.bonus ? describeBonusEvent(subject(before), outcome.bonus) : undefined,
    party: before.length > 1,
    daily: Boolean(quest.daily)
  };
};

/**
 * Zapíše události do knihy výprav a (pokud `withLogs`) i do deníku. Offline
 * dopočet deník vynechává – stovky řádků by ho zahltily, stačí souhrn.
 */
export const applyEventsToJournal = (state: GameState, events: SimEvent[], withLogs = true): GameState => {
  if (events.length === 0) return state;
  const logs: LogEntry[] = [];
  const records: CompletedQuest[] = [];
  const nameOf = (id: string) => state.heroes.find(h => h.id === id);

  events.forEach(event => {
    if (event.type === 'expedition') {
      records.push(expeditionRecord(event));
      if (withLogs) {
        const { message, type } = expeditionMessage(event);
        logs.push(makeLog(message, type, event.at));
      }
    } else if (event.type === 'potion' && withLogs) {
      const hero = nameOf(event.heroId);
      if (hero) {
        logs.push(makeLog(
          inflect(hero.gender, `${POTIONS[event.potion].icon} ${hero.name} si vzal(a) ${POTIONS[event.potion].name.toLowerCase()} a vyrazil(a) znovu na cestu.`),
          'info',
          event.at
        ));
      }
    } else if (event.type === 'questLost' && withLogs) {
      const names = event.heroIds.map(id => nameOf(id)?.name).filter(Boolean) as string[];
      logs.push(makeLog(`${listNames(names)}: výprava už ve hře neexistuje, návrat do gildy.`, 'warning', event.at));
    } else if (event.type === 'autoSell' && withLogs) {
      const sold = plural(event.count, 'nejlevnější předmět se prodal', 'nejlevnější předměty se prodaly', 'nejlevnějších předmětů se prodalo');
      logs.push(makeLog(`🎒 Truhla je plná: ${event.count} ${sold} za ${formatNumber(event.gold)} zlata.`, 'info', event.at));
    }
  });

  if (records.length === 0 && logs.length === 0) return state;
  // Nejnovější záznam patří nahoru.
  return {
    ...state,
    logs: [...logs.reverse(), ...state.logs].slice(0, LOG_LIMIT),
    completedQuests: [...records.reverse(), ...(state.completedQuests ?? [])].slice(0, LOG_LIMIT)
  };
};
