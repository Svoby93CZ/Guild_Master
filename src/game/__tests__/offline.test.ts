import { describe, it, expect } from 'vitest';
import {
  applyOfflineProgress, describeOfflineReport, OFFLINE_CAP_MS, MAX_QUESTS_PER_HERO, mergeReports, emptyReport
} from '../offline';
import { findQuest } from '../quests';
import { Hero } from '../../types';
import { hero, game, item, NOW, constant } from './fixtures';
import { INVENTORY_LIMIT } from '../rules';

const RATS = findQuest('quest_1')!;
const HOUR = 3_600_000;

const questing = (over: Partial<Hero> = {}, startedAt = NOW): Hero =>
  hero({ status: 'questing', activeQuestId: RATS.id, questStartTime: startedAt, repeatQuestId: RATS.id, ...over });

describe('offline postup', () => {
  it('krátká pauza se nehlásí', () => {
    const state = game({ heroes: [questing({}, NOW - 5000)] });
    const { report, state: next } = applyOfflineProgress(state, NOW + 30_000, NOW, constant(0.5));
    expect(report).toBeNull();
    // Výprava se ale i tak dokončí.
    expect(next.heroes[0].status).toBe('idle');
  });

  it('hrdina bez opakování dokončí jen rozdělanou výpravu', () => {
    const state = game({ heroes: [questing()] });
    const { report, state: next } = applyOfflineProgress(state, NOW + HOUR, NOW, constant(0.5));
    expect(report?.questsCompleted).toBe(1);
    expect(next.heroes[0].status).toBe('idle');
  });

  it('přehled započítá předměty prodané z plné truhly', () => {
    const full = Array.from({ length: INVENTORY_LIMIT }, (_, i) => item({ instanceId: `i${i}`, value: 10_000 }));
    const state = game({ heroes: [questing({ autoRepeat: true })], inventory: full });
    const { report, state: next } = applyOfflineProgress(state, NOW + 10 * 60_000, NOW, constant(0.01));
    expect(report?.itemsFound).toBe(100);
    expect(report?.itemsSold).toBe(100);
    expect(report?.salesGold).toBeGreaterThan(0);
    expect(next.inventory).toHaveLength(INVENTORY_LIMIT);
    expect(describeOfflineReport(report!)).toContain('z plné truhly prodáno 100 předmětů');
  });

  it('hrdina s opakováním plní výpravy po celou dobu nepřítomnosti', () => {
    const state = game({ heroes: [questing({ autoRepeat: true })] });
    const { report } = applyOfflineProgress(state, NOW + 10 * 60_000, NOW, constant(0.5));
    expect(report?.questsCompleted).toBe(100);
    expect(report?.goldEarned).toBeGreaterThan(1000);
  });

  it('delší nepřítomnost než strop se dál nesčítá a výpravy pokračují', () => {
    const state = game({ heroes: [questing({}, NOW - 1000), hero({ id: 'h2', status: 'questing', activeQuestId: 'quest_dragon_lair', questStartTime: NOW, level: 5 })] });
    const { report, state: next } = applyOfflineProgress(state, NOW + 10 * HOUR, NOW, constant(0.5));
    expect(report?.elapsedMs).toBe(10 * HOUR);
    expect(report?.cappedMs).toBe(OFFLINE_CAP_MS);
    // Drak trvá déle než 0 s, takže se dokončil; krysy taky. Nic neběží.
    expect(next.heroes.every(h => h.status === 'idle')).toBe(true);
  });

  it('rozběhnutá výprava se po stropu posune o nezapočítaný čas', () => {
    const dragon = { activeQuestId: 'quest_dragon_lair', repeatQuestId: 'quest_dragon_lair', level: 5, baseAttack: 200 };
    const state = game({ heroes: [questing({ autoRepeat: true, ...dragon }, NOW)] });
    const { state: next } = applyOfflineProgress(state, NOW + 10 * HOUR, NOW, constant(0.5));
    const hero = next.heroes[0];
    expect(hero.status).toBe('questing');
    // Poslední odchod proběhl nejpozději na konci započítaných 8 hodin, pak se přičetly 2 hodiny.
    expect(hero.questStartTime!).toBeGreaterThan(NOW + OFFLINE_CAP_MS);
    expect(hero.questStartTime!).toBeLessThanOrEqual(NOW + 10 * HOUR);
  });

  it('počet výprav jednoho hrdiny je omezený', () => {
    const state = game({ heroes: [questing({ autoRepeat: true })] });
    const { report } = applyOfflineProgress(state, NOW + 8 * HOUR, NOW, constant(0.5));
    expect(report?.questsCompleted).toBe(MAX_QUESTS_PER_HERO);
  });

  it('cvičiště zkrátí výpravy, takže jich offline proběhne víc', () => {
    const slow = applyOfflineProgress(game({ heroes: [questing({ autoRepeat: true })] }), NOW + 5 * 60_000, NOW, constant(0.5)).report!;
    const fast = applyOfflineProgress(
      game({ heroes: [questing({ autoRepeat: true })], upgrades: { treasury: 0, warehouse: 0, trainingGround: 10 } }),
      NOW + 5 * 60_000, NOW, constant(0.5)
    ).report!;
    expect(fast.questsCompleted).toBeGreaterThan(slow.questsCompleted);
  });

  it('nečinný hrdina se offline nehne a přehled se neukáže', () => {
    const state = game();
    const { report } = applyOfflineProgress(state, NOW + HOUR, NOW, constant(0.5));
    expect(report).toBeNull();
  });

  it('souhrn zmíní dobu i výdělek', () => {
    const report = { ...emptyReport(2 * HOUR, 2 * HOUR), questsCompleted: 12, goldEarned: 3400, potionsUsed: 2 };
    const text = describeOfflineReport(report);
    expect(text).toContain('2 h');
    expect(text).toContain('12 výprav');
    expect(text).toContain('3');
    expect(text).toContain('lektvar');
  });

  it('dva přehledy jdou sečíst', () => {
    const a = { ...emptyReport(1000, 1000), questsCompleted: 2, goldEarned: 10 };
    const b = { ...emptyReport(500, 500), questsCompleted: 1, goldEarned: 5, levelsGained: 1 };
    expect(mergeReports(a, b)).toMatchObject({ elapsedMs: 1500, questsCompleted: 3, goldEarned: 15, levelsGained: 1 });
    expect(mergeReports(null, b)).toBe(b);
  });
});
