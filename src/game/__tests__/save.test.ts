import { describe, it, expect } from 'vitest';
import {
  migrateSave, toSaveData, inferGender, encodeSaveCode, decodeSave, SaveImportError, SAVE_VERSION
} from '../save';
import { game, NOW, constant } from './fixtures';

/** Save ve tvaru, v jakém ho ukládala předchozí verze hry (verze 3). */
const legacySave = () => ({
  version: 3,
  savedAt: NOW - 1000,
  gold: 420,
  materialsInventory: { ironOre: 3, rawHide: 1, oakWood: 0, manaCrystal: 2, ironBar: 0, leatherStrap: 0, steelNail: 0, processedPlank: 0 },
  heroes: [
    {
      id: 'hero_1', name: 'Grom', heroClass: 'warrior', icon: 'flame', level: 4, xp: 700, maxHp: 80, currentHp: 80,
      baseAttack: 17, baseDefense: 11, equipment: { weapon: null, armor: null },
      status: 'questing', activeQuestId: 'quest_2', questStartTime: NOW - 500, autoRepeat: true
    },
    {
      id: 'hero_2', name: 'Elara', heroClass: 'mage', level: 1, xp: 0, maxHp: 30, currentHp: 30, baseAttack: 12, baseDefense: 2,
      equipment: { weapon: null, armor: null }, status: 'idle', activeQuestId: null, questStartTime: null
    },
    {
      id: 'x', name: 'Kira', heroClass: 'rogue', level: 2, xp: 120, maxHp: 50, currentHp: 12, baseAttack: 13, baseDefense: 5,
      equipment: { weapon: { id: 'potion', instanceId: 'p', name: 'Lektvar', type: 'consumable', rarity: 'common', attack: 0, defense: 0, value: 1 }, armor: null },
      status: 'idle', activeQuestId: null, questStartTime: null
    }
  ],
  inventory: [
    { id: 'sword_1', instanceId: 'i1', name: 'Rezavý meč', type: 'weapon', rarity: 'common', attack: 5, defense: 0, value: 10 },
    { id: 'ore', instanceId: 'i2', name: 'Ruda', type: 'material', rarity: 'common', attack: 0, defense: 0, value: 1 }
  ],
  logs: [],
  completedQuests: [
    { id: 'c1', questId: 'quest_1', questName: 'Krysy', heroId: 'hero_1', heroName: 'Grom', completedAt: NOW - 9000, success: true, xpEarned: 15, goldEarned: 12, materialsEarned: 2 },
    { id: 'c2', questId: 'quest_1', questName: 'Krysy', heroId: 'hero_1', heroName: 'Grom', completedAt: NOW - 8000, success: false, xpEarned: 0, goldEarned: 0, materialsEarned: 0 }
  ],
  upgrades: { treasury: 1, warehouse: 0, trainingGround: 0 },
  renown: 1,
  prestigeCount: 1
});

describe('převod starých savů', () => {
  it('doplní nová pole a zachová postup', () => {
    const state = migrateSave(legacySave(), NOW, constant(0.5));
    expect(state.gold).toBe(420);
    expect(state.renown).toBe(1);
    expect(state.heroes.map(h => h.name)).toEqual(['Grom', 'Kira']);
    expect(state.heroes[0]).toMatchObject({ gender: 'm', autoRepeat: true, repeatQuestId: 'quest_2', partyIds: null, elixir: false });
    expect(state.heroes[1].gender).toBe('f');
    // Neplatný předmět ve slotu i v truhle se zahodí.
    expect(state.heroes[1].equipment.weapon).toBeNull();
    expect(state.inventory.map(i => i.instanceId)).toEqual(['i1']);
    expect(state.potions).toEqual({ healing: 2, strength: 0 });
    expect(state.stats).toMatchObject({ questsCompleted: 1, questsFailed: 1, goldEarned: 12, highestHeroLevel: 4 });
    expect(state.daily?.quests).toHaveLength(3);
    expect(state.availableQuests.length).toBeGreaterThan(0);
    expect(state.settings.autoPotions).toBe(true);
  });

  it('save aktuální verze zůstane, jak byl', () => {
    const current = toSaveData({ ...game(), potions: { healing: 0, strength: 4 } }, NOW);
    const state = migrateSave(JSON.parse(JSON.stringify(current)), NOW, constant(0.5));
    expect(state.potions).toEqual({ healing: 0, strength: 4 });
    expect(state.daily).toEqual(current.daily);
  });

  it('z nesmyslu udělá novou hru', () => {
    expect(migrateSave(null, NOW).heroes[0].name).toBe('Grom');
    expect(migrateSave('abc', NOW).gold).toBe(150);
  });

  it('rod odhadne podle jména', () => {
    expect(inferGender('Libuše')).toBe('f');
    expect(inferGender('Zora')).toBe('f');
    expect(inferGender('Bivoj')).toBe('m');
    expect(inferGender('Přemysl')).toBe('m');
    expect(inferGender('Radka')).toBe('f');
    expect(inferGender('Thorin')).toBe('m');
  });

  it('do savu nejdou odvozené části stavu', () => {
    const data = toSaveData({ ...game(), offlineReport: null }, NOW);
    expect(data).not.toHaveProperty('availableQuests');
    expect(data).not.toHaveProperty('offlineReport');
    expect(data.version).toBe(SAVE_VERSION);
    expect(data.savedAt).toBe(NOW);
  });
});

describe('přenos postupu', () => {
  const json = JSON.stringify(toSaveData(game(), NOW));

  it('kód jde zase přečíst', async () => {
    const code = await encodeSaveCode(json);
    expect(code.startsWith('GM2.')).toBe(true);
    expect(code.length).toBeLessThan(json.length);
    const decoded = await decodeSave(code);
    expect(decoded.gold).toBe(150);
  });

  it('přečte i odkaz s kódem, nekomprimovaný kód a samotný JSON', async () => {
    const code = await encodeSaveCode(json);
    expect((await decodeSave(`https://example.com/hra/#import=${encodeURIComponent(code)}`)).gold).toBe(150);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    bytes.forEach(b => { binary += String.fromCharCode(b); });
    const plain = 'GM1.' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect((await decodeSave(plain)).gold).toBe(150);
    expect((await decodeSave(json)).gold).toBe(150);
  });

  it('na nesmysl odpoví srozumitelnou chybou', async () => {
    await expect(decodeSave('ahoj')).rejects.toBeInstanceOf(SaveImportError);
    await expect(decodeSave('GM2.ahoj')).rejects.toBeInstanceOf(SaveImportError);
    await expect(decodeSave('{"gold": 1}')).rejects.toBeInstanceOf(SaveImportError);
    const code = await encodeSaveCode(json);
    await expect(decodeSave(code.slice(0, code.length / 2))).rejects.toBeInstanceOf(SaveImportError);
  });
});
