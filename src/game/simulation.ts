/**
 * Plynutí herního času – stejné pro běžící hru i pro dopočet nepřítomnosti.
 *
 * `advanceTime` posune stav z času `from` do času `to`: dokončí výpravy, kterým
 * vypršela doba, nechá hrdiny v gildě nabírat zdraví a hrdiny s opakováním
 * pošle znovu na cestu. Čas neposouvá po vteřinách, ale skáče rovnou na další
 * událost (konec výpravy, chvíle, kdy se zraněný hrdina zotaví), takže osm
 * hodin offline přepočítá stejně rychle a přesně jako jednu vteřinu hry.
 *
 * Hrdina s opakováním vyráží jen tehdy, když by případný neúspěch přežil.
 * Jinak si v gildě odpočine (nebo vypije léčivý lektvar, je-li v truhle a
 * hráč to dovolil) a vyrazí, jakmile je to bezpečné.
 */
import { GameState, Hero, Quest, PotionId, InventoryItem, LifetimeStats } from '../types';
import {
  Rng, defaultRng, effectiveQuestDuration, survivesFailure, msUntilSafe, regenPerMs, trimInventory, itemValue
} from './rules';
import { resolveExpedition, addMaterials, findQuest, ExpeditionOutcome } from './quests';
import { isQuestOpen } from './daily';
import { emptyStats, NO_POTIONS } from './state';

export type SimEvent =
  | {
      type: 'expedition';
      at: number;
      quest: Quest;
      heroIds: string[];
      /** Stav členů před výpravou (kvůli jménům a úrovním v deníku). */
      before: Hero[];
      outcome: ExpeditionOutcome;
    }
  | { type: 'departure'; at: number; quest: Quest; heroIds: string[] }
  | { type: 'potion'; at: number; heroId: string; potion: PotionId }
  | { type: 'questLost'; at: number; heroIds: string[] }
  /** Truhla přetekla a nejlevnější předměty se prodaly. */
  | { type: 'autoSell'; at: number; count: number; gold: number };

export interface AdvanceOptions {
  /** Kolik výprav smí jeden hrdina během jednoho posunu dokončit (pojistka offline). */
  maxQuestsPerHero?: number;
  /** Pojistka proti zacyklení. */
  maxSteps?: number;
}

export interface AdvanceResult {
  state: GameState;
  events: SimEvent[];
}

const sameMembers = (a: string[] | null | undefined, b: string[] | null | undefined): boolean => {
  if (!a || !b) return !a && !b;
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every(id => set.has(id));
};

/** Klíč výpravy – členové jedné družiny sdílí výpravu i čas odchodu. */
const expeditionKey = (hero: Hero): string =>
  hero.partyIds && hero.partyIds.length > 1
    ? `${hero.activeQuestId}|${hero.questStartTime}|${[...hero.partyIds].sort().join(',')}`
    : hero.id;

/** Hledá úkol v katalogu, mezi denními smlouvami i na aktuální vývěsce. */
export const lookupQuest = (state: Pick<GameState, 'daily' | 'availableQuests'>, id: string | null | undefined) =>
  findQuest(id, [...(state.daily?.quests ?? []), ...(state.availableQuests ?? [])]);

export const advanceTime = (
  state: GameState,
  from: number,
  to: number,
  rng: Rng = defaultRng,
  options: AdvanceOptions = {}
): AdvanceResult => {
  const maxSteps = options.maxSteps ?? 100_000;
  const maxPerHero = options.maxQuestsPerHero ?? Infinity;
  const events: SimEvent[] = [];
  const resolvedCount = new Map<string, number>();

  let changed = false;
  let heroes = state.heroes;
  let gold = state.gold;
  let materialsInventory = state.materialsInventory;
  let inventory = state.inventory;
  let potions = state.potions ?? NO_POTIONS;
  let stats = state.stats ?? emptyStats();
  let daily = state.daily;
  const loot: InventoryItem[] = [];

  const ctx = {
    upgrades: state.upgrades,
    renown: state.renown,
    achievementCount: Object.keys(state.achievements ?? {}).length
  };
  // Denní smlouvy se během posunu nemění (jen jejich splnění), takže jde
  // výsledky hledání bezpečně pamatovat.
  const questCache = new Map<string, Quest | undefined>();
  const questOf = (id: string | null | undefined) => {
    if (!id) return undefined;
    if (!questCache.has(id)) questCache.set(id, lookupQuest({ daily, availableQuests: state.availableQuests }, id));
    return questCache.get(id);
  };

  const replaceHeroes = (updated: Hero[]) => {
    const byId = new Map(updated.map(h => [h.id, h]));
    heroes = heroes.map(h => byId.get(h.id) ?? h);
    changed = true;
  };

  const bumpStats = (patch: Partial<LifetimeStats>) => {
    stats = { ...stats };
    changed = true;
    (Object.keys(patch) as Array<keyof LifetimeStats>).forEach(key => {
      stats[key] = key === 'highestHeroLevel' || key === 'highestEnhancement'
        ? Math.max(stats[key], patch[key] ?? 0)
        : stats[key] + (patch[key] ?? 0);
    });
  };

  /** Dokončí všechny výpravy, kterým do času `t` vypršela doba. */
  const resolveDue = (t: number) => {
    const groups = new Map<string, Hero[]>();
    heroes.forEach(h => {
      if (h.status !== 'questing' || h.questStartTime == null) return;
      const key = expeditionKey(h);
      groups.set(key, [...(groups.get(key) ?? []), h]);
    });

    const due: Array<{ members: Hero[]; quest: Quest | undefined; finishAt: number }> = [];
    groups.forEach(members => {
      const quest = questOf(members[0].activeQuestId);
      const start = members[0].questStartTime ?? t;
      const finishAt = quest ? start + effectiveQuestDuration(quest, state.upgrades) : t;
      if (finishAt <= t) due.push({ members, quest, finishAt });
    });
    due.sort((a, b) => a.finishAt - b.finishAt);

    for (const { members, quest, finishAt } of due) {
      if (!quest) {
        // Úkol ze hry zmizel – hrdinové se vrátí domů s prázdnou.
        replaceHeroes(members.map(h => ({
          ...h, status: 'idle', activeQuestId: null, questStartTime: null, partyIds: null, repeatQuestId: null, repeatPartyIds: null
        })));
        events.push({ type: 'questLost', at: t, heroIds: members.map(h => h.id) });
        continue;
      }

      const outcome = resolveExpedition(members, quest, ctx, rng);
      replaceHeroes(outcome.heroes);
      members.forEach(h => resolvedCount.set(h.id, (resolvedCount.get(h.id) ?? 0) + 1));

      changed = true;
      if (outcome.success) {
        gold += outcome.goldEarned;
        materialsInventory = addMaterials(materialsInventory, outcome.materials);
        if (outcome.loot) loot.push(outcome.loot);
        if (quest.daily && daily && !daily.claimed.includes(quest.id)) {
          daily = { ...daily, claimed: [...daily.claimed, quest.id] };
        }
      }

      bumpStats({
        questsCompleted: outcome.success ? 1 : 0,
        questsFailed: outcome.success ? 0 : 1,
        goldEarned: outcome.goldEarned,
        partyQuestsCompleted: outcome.success && members.length > 1 ? 1 : 0,
        dailyContractsCompleted: outcome.success && quest.daily ? 1 : 0,
        eventsFound: outcome.bonus ? 1 : 0,
        heroDeaths: outcome.deaths.length,
        highestHeroLevel: Math.max(...outcome.heroes.map(h => h.level))
      });

      events.push({ type: 'expedition', at: finishAt, quest, heroIds: members.map(h => h.id), before: members, outcome });
    }
  };

  /** Pošle na cestu hrdiny s opakováním, kteří jsou připravení. */
  const dispatchReady = (t: number) => {
    const handled = new Set<string>();
    for (const hero of heroes) {
      if (handled.has(hero.id)) continue;
      if (hero.status !== 'idle' || !hero.autoRepeat || !hero.repeatQuestId) continue;

      const quest = questOf(hero.repeatQuestId);
      if (!quest || !isQuestOpen({ daily }, quest)) continue;

      const memberIds = quest.party ? hero.repeatPartyIds : [hero.id];
      if (!memberIds || memberIds.length === 0) continue;
      memberIds.forEach(id => handled.add(id));
      if (quest.party && (memberIds.length < quest.party.min || memberIds.length > quest.party.max)) continue;

      const members = memberIds.map(id => heroes.find(h => h.id === id));
      if (members.some(m => !m)) continue;
      const party = members as Hero[];

      const ready = party.every(m =>
        m.status === 'idle' &&
        m.autoRepeat &&
        m.repeatQuestId === quest.id &&
        sameMembers(m.repeatPartyIds, quest.party ? memberIds : null) &&
        m.level >= quest.levelReq &&
        (resolvedCount.get(m.id) ?? 0) < maxPerHero
      );
      if (!ready) continue;

      const wounded = party.filter(m => !survivesFailure(m));
      if (wounded.length > 0) {
        if (!state.settings?.autoPotions || (potions.healing ?? 0) < wounded.length) continue;
        potions = { ...potions, healing: potions.healing - wounded.length };
        changed = true;
        wounded.forEach(m => events.push({ type: 'potion', at: t, heroId: m.id, potion: 'healing' }));
      }

      const woundedIds = new Set(wounded.map(m => m.id));
      replaceHeroes(party.map(m => ({
        ...m,
        currentHp: woundedIds.has(m.id) ? m.maxHp : m.currentHp,
        status: 'questing',
        activeQuestId: quest.id,
        questStartTime: t,
        partyIds: quest.party ? [...memberIds] : null
      })));
      events.push({ type: 'departure', at: t, quest, heroIds: [...memberIds] });
    }
  };

  /** Nejbližší budoucí událost: konec výpravy nebo zotavení zraněného hrdiny. */
  const nextEventAfter = (t: number): number => {
    let next = Infinity;
    heroes.forEach(h => {
      if (h.status === 'questing' && h.questStartTime != null) {
        const quest = questOf(h.activeQuestId);
        const finishAt = quest ? h.questStartTime + effectiveQuestDuration(quest, state.upgrades) : t + 1;
        if (finishAt > t) next = Math.min(next, finishAt);
      } else if (h.status === 'idle' && h.autoRepeat && h.repeatQuestId && !survivesFailure(h)) {
        next = Math.min(next, t + Math.max(1, msUntilSafe(h)));
      }
    });
    return next;
  };

  /** Hrdinové v gildě nabírají zdraví. */
  const regenerate = (dt: number) => {
    if (dt <= 0) return;
    if (!heroes.some(h => h.status === 'idle' && h.currentHp < h.maxHp)) return;
    heroes = heroes.map(h => {
      if (h.status !== 'idle' || h.currentHp >= h.maxHp) return h;
      return { ...h, currentHp: Math.min(h.maxHp, h.currentHp + regenPerMs(h) * dt) };
    });
    changed = true;
  };

  let t = from;
  for (let step = 0; step < maxSteps; step++) {
    resolveDue(t);
    dispatchReady(t);
    if (t >= to) break;
    const next = Math.min(to, nextEventAfter(t));
    regenerate(next - t);
    t = next;
  }

  if (loot.length > 0) {
    const trimmed = trimInventory([...inventory, ...loot]);
    inventory = trimmed.inventory;
    if (trimmed.sold.length > 0) {
      const value = trimmed.sold.reduce((sum, item) => sum + itemValue(item), 0);
      gold += value;
      events.push({ type: 'autoSell', at: to, count: trimmed.sold.length, gold: value });
    }
    changed = true;
  }
  if (!changed) return { state, events };

  return {
    state: { ...state, heroes, gold, materialsInventory, inventory, potions, stats, daily },
    events
  };
};

/**
 * Posune časové značky rozběhnutých výprav o `ms` dopředu. Používá se, když
 * nepřítomnost přesáhla strop – čas nad strop se tak nepočítá a výpravy
 * pokračují tam, kde dopočet skončil.
 */
export const shiftTimeline = (state: GameState, ms: number): GameState => {
  if (ms <= 0) return state;
  if (!state.heroes.some(h => h.questStartTime != null)) return state;
  return {
    ...state,
    heroes: state.heroes.map(h => (h.questStartTime != null ? { ...h, questStartTime: h.questStartTime + ms } : h))
  };
};
