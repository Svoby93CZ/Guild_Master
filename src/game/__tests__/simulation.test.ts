import { describe, it, expect } from 'vitest';
import { advanceTime, shiftTimeline } from '../simulation';
import { INVENTORY_LIMIT, REGEN_FULL_MS, effectiveQuestDuration, itemValue } from '../rules';
import { findQuest } from '../quests';
import { Hero } from '../../types';
import { hero, game, item, NOW, constant, seeded } from './fixtures';

const RATS = findQuest('quest_1')!; // 6 s, obtížnost 4
const FORT = findQuest('party_fort')!; // družina 2–3, 75 s

const questing = (over: Partial<Hero> = {}, startedAt = NOW): Hero =>
  hero({ status: 'questing', activeQuestId: RATS.id, questStartTime: startedAt, repeatQuestId: RATS.id, ...over });

describe('plynutí času', () => {
  it('dokončí výpravu, které vypršela doba', () => {
    const state = game({ heroes: [questing({}, NOW - 7000)] });
    const { state: next, events } = advanceTime(state, NOW - 1000, NOW, constant(0.5));
    expect(next.heroes[0].status).toBe('idle');
    expect(next.gold).toBe(state.gold + 12);
    expect(next.stats.questsCompleted).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'expedition', at: NOW - 1000, heroIds: ['h1'] });
  });

  it('z plné truhly se prodá nejlevnější předmět', () => {
    const full = Array.from({ length: INVENTORY_LIMIT }, (_, i) => item({ instanceId: `i${i}`, value: 10_000 }));
    const state = game({ heroes: [questing({}, NOW - 7000)], inventory: full });
    // 0.01: úspěch i kořist.
    const { state: next, events } = advanceTime(state, NOW - 1000, NOW, constant(0.01));
    const expedition = events.find(e => e.type === 'expedition');
    const loot = expedition?.type === 'expedition' ? expedition.outcome.loot : undefined;
    expect(loot).toBeDefined();
    expect(next.inventory).toHaveLength(INVENTORY_LIMIT);
    expect(next.inventory.some(i => i.instanceId === loot!.instanceId)).toBe(false);
    expect(events.find(e => e.type === 'autoSell')).toMatchObject({ type: 'autoSell', count: 1, gold: itemValue(loot!) });
  });

  it('když se nic neděje, vrátí stejný stav', () => {
    const state = game();
    expect(advanceTime(state, NOW, NOW + 10_000, constant(0.5)).state).toBe(state);
  });

  it('hrdina v gildě nabírá zdraví', () => {
    const state = game({ heroes: [hero({ currentHp: 25 })] });
    const { state: next } = advanceTime(state, NOW, NOW + REGEN_FULL_MS / 5, constant(0.5));
    expect(next.heroes[0].currentHp).toBeCloseTo(35);
    const { state: healed } = advanceTime(state, NOW, NOW + REGEN_FULL_MS * 2, constant(0.5));
    expect(healed.heroes[0].currentHp).toBe(50);
  });

  it('hrdina na výpravě zdraví nenabírá', () => {
    const state = game({ heroes: [questing({ currentHp: 25 })] });
    const { state: next } = advanceTime(state, NOW, NOW + 3000, constant(0.5));
    expect(next.heroes[0].currentHp).toBe(25);
  });

  it('hrdina s opakováním vyráží znovu hned po návratu', () => {
    const state = game({ heroes: [questing({ autoRepeat: true })] });
    const { state: next, events } = advanceTime(state, NOW, NOW + 60_000, constant(0.5));
    expect(events.filter(e => e.type === 'expedition')).toHaveLength(10);
    expect(next.heroes[0].status).toBe('questing');
    expect(next.heroes[0].questStartTime).toBe(NOW + 60_000);
    expect(next.stats.questsCompleted).toBe(10);
  });

  it('zraněný hrdina si nejdřív odpočine, aby neúspěch přežil', () => {
    const wounded = hero({ currentHp: 10, autoRepeat: true, repeatQuestId: RATS.id });
    const state = game({ heroes: [wounded], settings: { autoPotions: false } });
    const early = advanceTime(state, NOW, NOW + 10_000, constant(0.5)).state;
    expect(early.heroes[0].status).toBe('idle');
    // Válečník ztrácí 17 HP, potřebuje tedy 18: 8 HP odpočinku = 48 s.
    const later = advanceTime(state, NOW, NOW + 50_000, constant(0.5)).state;
    expect(later.heroes[0].status).toBe('questing');
    expect(later.heroes[0].questStartTime).toBe(NOW + 48_000);
  });

  it('se zapnutými lektvary si zraněný hrdina vezme lektvar a vyrazí hned', () => {
    const wounded = hero({ currentHp: 10, autoRepeat: true, repeatQuestId: RATS.id });
    const state = game({ heroes: [wounded], potions: { healing: 1, strength: 0 }, settings: { autoPotions: true } });
    const { state: next, events } = advanceTime(state, NOW, NOW + 1000, constant(0.5));
    expect(next.potions.healing).toBe(0);
    expect(next.heroes[0]).toMatchObject({ status: 'questing', questStartTime: NOW, currentHp: 50 });
    expect(events.some(e => e.type === 'potion')).toBe(true);
  });

  it('padlý hrdina výpravu neopakuje', () => {
    const state = game({ heroes: [hero({ status: 'dead', currentHp: 0, autoRepeat: true, repeatQuestId: RATS.id })] });
    expect(advanceTime(state, NOW, NOW + 60_000, constant(0.5)).state).toBe(state);
  });

  it('družina opakuje výpravu společně', () => {
    const party = ['h1', 'h2'];
    const members = [
      hero({ level: 3, baseAttack: 60, autoRepeat: true, status: 'questing', activeQuestId: FORT.id, questStartTime: NOW, partyIds: party, repeatQuestId: FORT.id, repeatPartyIds: party }),
      hero({ id: 'h2', name: 'Kira', gender: 'f', heroClass: 'rogue', level: 3, baseAttack: 60, autoRepeat: true, status: 'questing', activeQuestId: FORT.id, questStartTime: NOW, partyIds: party, repeatQuestId: FORT.id, repeatPartyIds: party })
    ];
    const state = game({ heroes: members });
    const duration = effectiveQuestDuration(FORT, state.upgrades);
    const { state: next, events } = advanceTime(state, NOW, NOW + duration, constant(0.5));
    const expeditions = events.filter(e => e.type === 'expedition');
    expect(expeditions).toHaveLength(1);
    expect(next.stats.partyQuestsCompleted).toBe(1);
    expect(next.heroes.every(h => h.status === 'questing' && h.questStartTime === NOW + duration)).toBe(true);
    expect(next.heroes.every(h => h.partyIds?.join() === 'h1,h2')).toBe(true);
    // Oba dostali XP, zlato jen jednou.
    expect(next.heroes.map(h => h.xp)).toEqual([FORT.rewards.xp, FORT.rewards.xp]);
  });

  it('družina bez opakování u všech členů znovu nevyrazí', () => {
    const party = ['h1', 'h2'];
    const members = [
      hero({ level: 3, autoRepeat: true, status: 'questing', activeQuestId: FORT.id, questStartTime: NOW, partyIds: party }),
      hero({ id: 'h2', level: 3, autoRepeat: false, status: 'questing', activeQuestId: FORT.id, questStartTime: NOW, partyIds: party })
    ];
    const state = game({ heroes: members });
    const { state: next } = advanceTime(state, NOW, NOW + 200_000, constant(0.5));
    expect(next.heroes.every(h => h.status === 'idle')).toBe(true);
  });

  it('splněnou denní smlouvu už hrdina neopakuje', () => {
    const base = game();
    const contract = base.daily!.quests[0];
    const state = {
      ...base,
      heroes: [hero({
        level: 50, baseAttack: 500, autoRepeat: true, status: 'questing' as const,
        activeQuestId: contract.id, questStartTime: NOW, repeatQuestId: contract.id
      })]
    };
    const { state: next } = advanceTime(state, NOW, NOW + contract.durationMs * 3, constant(0.5));
    expect(next.daily!.claimed).toEqual([contract.id]);
    expect(next.heroes[0].status).toBe('idle');
    expect(next.stats.dailyContractsCompleted).toBe(1);
  });

  it('pojistka omezí počet výprav jednoho hrdiny', () => {
    const state = game({ heroes: [questing({ autoRepeat: true })] });
    const { events } = advanceTime(state, NOW, NOW + 3_600_000, constant(0.5), { maxQuestsPerHero: 3 });
    expect(events.filter(e => e.type === 'expedition')).toHaveLength(3);
  });

  it('výprava, která ze hry zmizela, hrdinu uvolní', () => {
    const state = game({ heroes: [hero({ status: 'questing', activeQuestId: 'neexistuje', questStartTime: NOW })] });
    const { state: next, events } = advanceTime(state, NOW, NOW + 1000, constant(0.5));
    expect(next.heroes[0].status).toBe('idle');
    expect(events[0].type).toBe('questLost');
  });

  it('se stejnou náhodou dopadne vždy stejně', () => {
    const state = game({ heroes: [questing({ autoRepeat: true, baseAttack: 1 })] });
    const a = advanceTime(state, NOW, NOW + 600_000, seeded(7)).state;
    const b = advanceTime(state, NOW, NOW + 600_000, seeded(7)).state;
    expect(a.gold).toBe(b.gold);
    expect(a.heroes).toEqual(b.heroes);
  });

  it('posun časové osy posune jen rozběhnuté výpravy', () => {
    const state = game({ heroes: [questing({}, NOW), hero({ id: 'h2' })] });
    const shifted = shiftTimeline(state, 5000);
    expect(shifted.heroes[0].questStartTime).toBe(NOW + 5000);
    expect(shifted.heroes[1].questStartTime).toBeNull();
    expect(shiftTimeline(state, 0)).toBe(state);
  });
});
