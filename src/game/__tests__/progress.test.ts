/** Úspěchy, akce hráče a kroky herní smyčky. */
import { describe, it, expect } from 'vitest';
import { ACHIEVEMENTS, checkAchievements, achievementBonusPercent } from '../achievements';
import {
  startQuest, canStartQuest, equipItem, unequipItem, equipBest, sellItems, recruitHero, dismissHero,
  usePotion, healHero, prestige, buyUpgrade, toggleAutoRepeat, isUpgradeForAnyone, renameHero, surplusItems
} from '../actions';
import { tick, resume, loadFromSave, syncQuestBoard } from '../engine';
import { toSaveData } from '../save';
import { emptyStats } from '../state';
import { guildUpgradeCost, recruitCost } from '../rules';
import { findQuest } from '../quests';
import { hero, item, game, NOW, constant } from './fixtures';

describe('úspěchy', () => {
  it('odemkne splněný úspěch jen jednou a zapíše ho do deníku', () => {
    const state = game({ stats: { ...emptyStats(), questsCompleted: 1 } });
    const unlocked = checkAchievements(state, NOW);
    expect(unlocked.achievements.first_quest).toBe(NOW);
    expect(unlocked.logs[0].message).toContain('První krůčky');
    expect(checkAchievements(unlocked, NOW + 1)).toBe(unlocked);
    expect(achievementBonusPercent(unlocked)).toBe(2);
  });

  it('všechny úspěchy mají jedinečné id a kladný cíl', () => {
    expect(new Set(ACHIEVEMENTS.map(a => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.every(a => a.target > 0)).toBe(true);
  });

  it('nová hra nic zadarmo neodemkne', () => {
    expect(checkAchievements(game(), NOW).achievements).toEqual({});
  });
});

describe('vyslání na výpravu', () => {
  it('pošle hrdinu a zapamatuje si výpravu pro opakování', () => {
    const next = startQuest(game(), ['hero_1'], 'quest_1', NOW);
    expect(next.heroes[0]).toMatchObject({ status: 'questing', activeQuestId: 'quest_1', questStartTime: NOW, repeatQuestId: 'quest_1' });
    expect(next.logs[0].message).toBe('Grom vyrazil na úkol: Vyhubení krys v hostinci.');
  });

  it('hrdinka se v deníku skloňuje', () => {
    const state = game({ heroes: [hero({ id: 'k', name: 'Kira', gender: 'f' })] });
    expect(startQuest(state, ['k'], 'quest_1', NOW).logs[0].message).toContain('Kira vyrazila');
  });

  it('nepustí slabého ani zaneprázdněného hrdinu', () => {
    const state = game();
    expect(canStartQuest(state, ['hero_1'], 'quest_dragon_lair').ok).toBe(false);
    expect(startQuest(state, ['hero_1'], 'quest_dragon_lair', NOW)).toBe(state);
    const busy = startQuest(state, ['hero_1'], 'quest_1', NOW);
    expect(startQuest(busy, ['hero_1'], 'quest_1', NOW)).toBe(busy);
  });

  it('výprava družiny chce správný počet hrdinů', () => {
    const heroes = [hero({ level: 3 }), hero({ id: 'h2', level: 3 }), hero({ id: 'h3', level: 3 }), hero({ id: 'h4', level: 3 })];
    const state = game({ heroes });
    expect(canStartQuest(state, ['h1'], 'party_fort').ok).toBe(false);
    expect(canStartQuest(state, ['h1', 'h2', 'h3', 'h4'], 'party_fort').ok).toBe(false);
    expect(canStartQuest(state, ['h1', 'h2'], 'quest_1').ok).toBe(false);
    const next = startQuest(state, ['h1', 'h2'], 'party_fort', NOW);
    expect(next.heroes.slice(0, 2).every(h => h.partyIds?.join() === 'h1,h2' && h.repeatPartyIds?.join() === 'h1,h2')).toBe(true);
    expect(next.logs[0].message).toContain('Družina');
  });

  it('splněnou denní smlouvu nejde vzít znovu', () => {
    const state = game();
    const contract = state.daily!.quests[0];
    const claimed = { ...state, daily: { ...state.daily!, claimed: [contract.id] } };
    expect(canStartQuest(claimed, ['hero_1'], contract.id)).toEqual({ ok: false, reason: 'Smlouva už byla splněna.' });
  });

  it('přepne opakování', () => {
    expect(toggleAutoRepeat(game(), 'hero_1').heroes[0].autoRepeat).toBe(true);
  });
});

describe('výbava a truhla', () => {
  const sword = item({ instanceId: 's1', attack: 10 });
  const better = item({ instanceId: 's2', attack: 20, value: 30 });

  it('nasadí a sundá předmět', () => {
    const state = game({ inventory: [sword] });
    const equipped = equipItem(state, 'hero_1', 's1');
    expect(equipped.heroes[0].equipment.weapon?.instanceId).toBe('s1');
    expect(equipped.inventory).toHaveLength(0);
    const back = unequipItem(equipped, 'hero_1', 'weapon');
    expect(back.inventory.map(i => i.instanceId)).toEqual(['s1']);
  });

  it('nejlepší výbava vymění slabší předmět za silnější', () => {
    const state = game({ inventory: [sword, better] });
    const next = equipBest(equipItem(state, 'hero_1', 's1'), 'hero_1');
    expect(next.heroes[0].equipment.weapon?.instanceId).toBe('s2');
    expect(next.inventory.map(i => i.instanceId)).toEqual(['s1']);
  });

  it('pozná předmět, který by nikomu nepomohl', () => {
    const equipped = hero({ equipment: { weapon: better, armor: null } });
    expect(isUpgradeForAnyone(sword, [equipped])).toBe(false);
    expect(isUpgradeForAnyone(item({ type: 'armor', instanceId: 'a', defense: 1, attack: 0 }), [equipped])).toBe(true);
  });

  it('nepotřebné jsou kusy navíc, na které už žádný hrdina nezbude', () => {
    const swords = [1, 2, 3, 4, 5].map(n => item({ instanceId: `w${n}`, attack: n }));
    const heroes = [
      hero({ id: 'a', equipment: { weapon: null, armor: null } }),
      hero({ id: 'b', equipment: { weapon: item({ instanceId: 'e', attack: 4 }), armor: null } })
    ];
    // Hrdina bez zbraně dostane nejlepší (5), druhý už má 4 – meč 4 mu nepomůže.
    expect(surplusItems(swords, heroes).map(i => i.instanceId)).toEqual(['w1', 'w2', 'w3', 'w4']);
    // Vylepšený kus zůstává, i když by ho nikdo nepoužil.
    const enhanced = item({ instanceId: 'x', attack: 1, enhancement: 1 });
    expect(surplusItems([...swords, enhanced], heroes).map(i => i.instanceId)).not.toContain('x');
    // Zbroj se počítá zvlášť: pro oba hrdiny je to vylepšení.
    const armors = [item({ instanceId: 'a1', type: 'armor', attack: 0, defense: 3 }), item({ instanceId: 'a2', type: 'armor', attack: 0, defense: 2 })];
    expect(surplusItems(armors, heroes)).toEqual([]);
  });

  it('prodá víc předmětů najednou včetně příplatku za vylepšení', () => {
    const state = game({ gold: 0, inventory: [sword, item({ instanceId: 's3', value: 100, enhancement: 2 })] });
    const next = sellItems(state, ['s1', 's3']);
    expect(next.gold).toBe(10 + 120);
    expect(next.inventory).toHaveLength(0);
  });
});

describe('hrdinové', () => {
  it('najme hrdinku za zlato', () => {
    const state = game({ gold: 1000 });
    const next = recruitHero(state, { name: 'Kira', heroClass: 'rogue', icon: 'ghost', gender: 'f' }, NOW);
    expect(next.heroes).toHaveLength(2);
    expect(next.heroes[1]).toMatchObject({ name: 'Kira', gender: 'f', heroClass: 'rogue', maxHp: 40 });
    expect(next.gold).toBe(1000 - recruitCost(1));
    expect(next.stats.heroesRecruited).toBe(1);
    expect(next.logs[0].message).toContain('najata nová hrdinka: Kira (Tulačka)');
    expect(recruitHero(game({ gold: 0 }), { name: 'X', heroClass: 'mage', icon: 'user', gender: 'm' })).toMatchObject({ gold: 0 });
  });

  it('propuštěný hrdina vrátí výbavu a partneři přestanou opakovat výpravu družiny', () => {
    const party = ['h1', 'h2'];
    const state = game({
      heroes: [
        hero({ equipment: { weapon: item(), armor: null }, repeatQuestId: 'party_fort', repeatPartyIds: party }),
        hero({ id: 'h2', repeatQuestId: 'party_fort', repeatPartyIds: party })
      ]
    });
    const next = dismissHero(state, 'h1');
    expect(next.heroes.map(h => h.id)).toEqual(['h2']);
    expect(next.inventory).toHaveLength(1);
    expect(next.heroes[0].repeatPartyIds).toBeNull();
  });

  it('přejmenuje hrdinu', () => {
    expect(renameHero(game(), 'hero_1', '  Bivoj ').heroes[0].name).toBe('Bivoj');
  });

  it('lektvar vyléčí a elixír posílí příští výpravu', () => {
    const state = game({ heroes: [hero({ currentHp: 5 })], potions: { healing: 1, strength: 1 } });
    const healed = usePotion(state, 'h1', 'healing');
    expect(healed.heroes[0].currentHp).toBe(50);
    expect(healed.potions.healing).toBe(0);
    expect(usePotion(healed, 'h1', 'healing')).toBe(healed);
    const strong = usePotion(healed, 'h1', 'strength');
    expect(strong.heroes[0].elixir).toBe(true);
    expect(usePotion(strong, 'h1', 'strength')).toBe(strong);
  });

  it('padlého hrdinu jde oživit za zlato', () => {
    const state = game({ gold: 1000, heroes: [hero({ status: 'dead', currentHp: 0 })] });
    const next = healHero(state, 'h1');
    expect(next.heroes[0]).toMatchObject({ status: 'idle', currentHp: 50 });
    expect(next.gold).toBeLessThan(1000);
  });
});

describe('gilda', () => {
  it('koupí vylepšení', () => {
    const state = game({ gold: 1000 });
    const next = buyUpgrade(state, 'treasury');
    expect(next.upgrades.treasury).toBe(1);
    expect(next.gold).toBe(1000 - guildUpgradeCost(0));
  });

  it('rozpuštění gildy zachová slávu, vylepšení, úspěchy i statistiky', () => {
    const state = game({
      gold: 5000,
      renown: 2,
      upgrades: { treasury: 3, warehouse: 0, trainingGround: 1 },
      heroes: [hero({ xp: 9000, level: 10 })],
      achievements: { first_quest: NOW },
      stats: { ...emptyStats(), questsCompleted: 40 },
      potions: { healing: 5, strength: 2 },
      settings: { autoPotions: false }
    });
    const next = prestige(state, NOW);
    expect(next.renown).toBe(5);
    expect(next.prestigeCount).toBe(1);
    expect(next.upgrades.treasury).toBe(3);
    expect(next.achievements).toEqual({ first_quest: NOW });
    expect(next.stats.questsCompleted).toBe(40);
    expect(next.settings.autoPotions).toBe(false);
    expect(next.heroes).toHaveLength(1);
    expect(next.heroes[0].level).toBe(1);
    expect(next.gold).toBe(150);
    expect(next.daily!.quests.every(q => q.levelReq === 1)).toBe(true);
    expect(prestige(game(), NOW)).toMatchObject({ prestigeCount: 0 });
  });
});

describe('herní smyčka', () => {
  it('tik dokončí výpravu, zapíše ji do deníku i knihy a odemkne úspěch', () => {
    const started = startQuest(game(), ['hero_1'], 'quest_1', NOW);
    const next = tick(started, NOW, NOW + 6000, constant(0.5));
    expect(next.heroes[0].status).toBe('idle');
    expect(next.completedQuests).toHaveLength(1);
    expect(next.completedQuests[0]).toMatchObject({ questId: 'quest_1', heroName: 'Grom', success: true, heroIds: ['hero_1'] });
    expect(next.logs.some(l => l.message.startsWith('Grom úspěšně dokončil úkol'))).toBe(true);
    expect(next.achievements.first_quest).toBe(NOW + 6000);
  });

  it('tik bez událostí vrátí stejný stav', () => {
    const state = game();
    expect(tick(state, NOW, NOW + 1000, constant(0.5))).toBe(state);
  });

  it('návrat po nepřítomnosti ukáže přehled a do deníku dá jen souhrn', () => {
    const started = toggleAutoRepeat(startQuest(game(), ['hero_1'], 'quest_1', NOW), 'hero_1');
    const logsBefore = started.logs.length;
    const next = resume(started, NOW, NOW + 10 * 60_000, constant(0.5));
    expect(next.offlineReport?.questsCompleted).toBe(100);
    expect(next.completedQuests.length).toBe(50);
    expect(next.logs.length).toBeLessThanOrEqual(logsBefore + 1 + 10);
    expect(next.logs.some(l => l.message.startsWith('Během vaší nepřítomnosti'))).toBe(true);
  });

  it('načtení savu dopočítá dobu od uložení', () => {
    const started = toggleAutoRepeat(startQuest(game(), ['hero_1'], 'quest_1', NOW), 'hero_1');
    const saved = toSaveData(started, NOW);
    const loaded = loadFromSave(JSON.parse(JSON.stringify(saved)), NOW + 60 * 60_000, constant(0.5));
    expect(loaded.offlineReport?.questsCompleted).toBeGreaterThan(100);
    expect(loaded.heroes[0].level).toBeGreaterThan(1);
    expect(loaded.availableQuests.length).toBeGreaterThan(0);
  });

  it('vývěska se přepočítá až po změně úrovní', () => {
    const state = game();
    expect(syncQuestBoard(state)).toBe(state);
    const leveled = { ...state, heroes: [hero({ level: 12 })] };
    const synced = syncQuestBoard(leveled);
    expect(synced.availableQuests.some(q => q.id === 'endless_12')).toBe(true);
    expect(findQuest('endless_12')).toBeDefined();
  });
});
