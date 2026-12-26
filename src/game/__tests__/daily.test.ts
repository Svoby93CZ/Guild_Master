import { describe, it, expect } from 'vitest';
import {
  generateDailyContracts, ensureDailyContracts, isQuestOpen, todaysContracts, localDayKey, msUntilNextDay
} from '../daily';
import { hero, game, NOW, seeded, constant } from './fixtures';

const DAY = 24 * 3_600_000;

describe('denní smlouvy', () => {
  it('den se počítá podle místního času', () => {
    expect(localDayKey(NOW)).toBe('2025-03-01');
    expect(msUntilNextDay(NOW)).toBe(14 * 3_600_000);
  });

  it('každý den jsou tři smlouvy různých typů', () => {
    const contracts = generateDailyContracts('2025-03-01', 20, seeded(3));
    expect(contracts).toHaveLength(3);
    expect(new Set(contracts.map(q => q.kind)).size).toBe(3);
    expect(contracts.every(q => q.daily && q.id.startsWith('daily_2025-03-01_'))).toBe(true);
    // Rychlá zakázka je o dvě úrovně níž, výzva dne je nejtěžší a nejbohatší.
    expect(contracts[0].levelReq).toBe(18);
    expect(contracts[2].difficulty).toBeGreaterThan(contracts[1].difficulty);
    expect(contracts[2].rewards.gold).toBeGreaterThan(contracts[1].rewards.gold);
    expect(contracts[2].rewards.itemLevel).toBe(22);
  });

  it('se stejnou náhodou vyjdou stejné smlouvy', () => {
    expect(generateDailyContracts('2025-03-01', 9, seeded(5))).toEqual(generateDailyContracts('2025-03-01', 9, seeded(5)));
  });

  it('začínající gilda dostane smlouvy podle ručně psaných úkolů', () => {
    const contracts = generateDailyContracts('2025-03-01', 1, constant(0.5));
    expect(contracts.every(q => q.levelReq === 1)).toBe(true);
    expect(contracts.every(q => q.rewards.itemLevel === undefined)).toBe(true);
    expect(contracts[1].rewards.gold).toBeGreaterThan(12);
  });

  it('v rámci dne se smlouvy nemění, další den se vylosují nové', () => {
    const state = game();
    expect(ensureDailyContracts(state, NOW + 3_600_000)).toBe(state);
    const tomorrow = ensureDailyContracts({ ...state, daily: { ...state.daily!, claimed: [state.daily!.quests[0].id] } }, NOW + DAY, seeded(1));
    expect(tomorrow.daily!.day).toBe('2025-03-02');
    expect(tomorrow.daily!.claimed).toEqual([]);
    expect(todaysContracts(tomorrow)).toHaveLength(3);
  });

  it('včerejší smlouva, na které je někdo na cestě, zůstane do jejího konce', () => {
    const state = game();
    const running = state.daily!.quests[1];
    const busy = { ...state, heroes: [hero({ status: 'questing', activeQuestId: running.id, questStartTime: NOW })] };
    const tomorrow = ensureDailyContracts(busy, NOW + DAY, seeded(1));
    expect(tomorrow.daily!.quests.map(q => q.id)).toContain(running.id);
    expect(todaysContracts(tomorrow).map(q => q.id)).not.toContain(running.id);
    // Doběhnout ji jde, ale znovu vzít už ne.
    expect(isQuestOpen(tomorrow, running)).toBe(false);
  });

  it('splněnou smlouvu už nejde vzít, běžné úkoly ano', () => {
    const state = game();
    const contract = state.daily!.quests[0];
    expect(isQuestOpen(state, contract)).toBe(true);
    expect(isQuestOpen({ daily: { ...state.daily!, claimed: [contract.id] } }, contract)).toBe(false);
    expect(isQuestOpen({ daily: null }, state.availableQuests.find(q => !q.daily)!)).toBe(true);
  });

  it('dnešní smlouvy visí na vývěsce', () => {
    const state = game();
    expect(state.availableQuests.filter(q => q.daily)).toHaveLength(3);
  });
});
