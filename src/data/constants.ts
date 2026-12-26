import { ItemTemplate, Quest, Hero, QuestKind, Gender } from '../types';

export const ITEM_TEMPLATES: Record<string, ItemTemplate> = {
  'sword_1': { id: 'sword_1', name: 'Rezavý meč', type: 'weapon', rarity: 'common', attack: 5, defense: 0, value: 10 },
  'sword_2': { id: 'sword_2', name: 'Železný dlouhý meč', type: 'weapon', rarity: 'uncommon', attack: 12, defense: 0, value: 35 },
  'sword_3': { id: 'sword_3', name: 'Ocelový obouruční meč', type: 'weapon', rarity: 'rare', attack: 25, defense: -2, value: 100 },
  'sword_4': { id: 'sword_4', name: 'Královský drahokamový meč', type: 'weapon', rarity: 'epic', attack: 42, defense: 3, value: 320 },
  'sword_5': { id: 'sword_5', name: 'Čepel úsvitu', type: 'weapon', rarity: 'legendary', attack: 58, defense: 6, value: 600 },
  'dagger_1': { id: 'dagger_1', name: 'Oštípaná dýka', type: 'weapon', rarity: 'common', attack: 3, defense: 0, value: 8 },
  'dagger_2': { id: 'dagger_2', name: 'Čepel vraha', type: 'weapon', rarity: 'rare', attack: 18, defense: 0, value: 120 },
  'dagger_3': { id: 'dagger_3', name: 'Dýka nočního stínu', type: 'weapon', rarity: 'epic', attack: 36, defense: 2, value: 330 },
  'staff_1': { id: 'staff_1', name: 'Dřevěná hůl', type: 'weapon', rarity: 'common', attack: 4, defense: 1, value: 12 },
  'staff_2': { id: 'staff_2', name: 'Hůlka učedníka', type: 'weapon', rarity: 'uncommon', attack: 10, defense: 0, value: 40 },
  'staff_3': { id: 'staff_3', name: 'Arcimágova křišťálová hůl', type: 'weapon', rarity: 'epic', attack: 38, defense: 4, value: 350 },
  'staff_4': { id: 'staff_4', name: 'Hůl věčného plamene', type: 'weapon', rarity: 'legendary', attack: 54, defense: 8, value: 640 },
  'armor_1': { id: 'armor_1', name: 'Roztrhaná tunika', type: 'armor', rarity: 'common', attack: 0, defense: 2, value: 5 },
  'armor_2': { id: 'armor_2', name: 'Kožená vesta', type: 'armor', rarity: 'uncommon', attack: 0, defense: 8, value: 30 },
  'armor_3': { id: 'armor_3', name: 'Železný kyrys', type: 'armor', rarity: 'rare', attack: 0, defense: 15, value: 150 },
  'armor_4': { id: 'armor_4', name: 'Dračí šupinové pláty', type: 'armor', rarity: 'epic', attack: 4, defense: 32, value: 420 },
  'armor_5': { id: 'armor_5', name: 'Pláty věčné stráže', type: 'armor', rarity: 'legendary', attack: 6, defense: 48, value: 620 },
  'cloak_1': { id: 'cloak_1', name: 'Plášť nočního lovce', type: 'armor', rarity: 'epic', attack: 8, defense: 24, value: 340 },
  'robe_1': { id: 'robe_1', name: 'Róba nováčka', type: 'armor', rarity: 'common', attack: 1, defense: 3, value: 15 },
  'robe_2': { id: 'robe_2', name: 'Magické hedvábí', type: 'armor', rarity: 'uncommon', attack: 3, defense: 6, value: 50 },
  'robe_3': { id: 'robe_3', name: 'Róba hvězdného mága', type: 'armor', rarity: 'epic', attack: 10, defense: 22, value: 360 },
};

/** Kořist generovaných smluv podle typu výpravy. */
export const LOOT_BY_KIND: Record<QuestKind, string[]> = {
  combat: ['sword_4', 'armor_4'],
  stealth: ['dagger_3', 'cloak_1'],
  arcane: ['staff_3', 'robe_3']
};

/** Legendární kořist z výprav družin a denních výzev. */
export const LEGENDARY_LOOT_BY_KIND: Record<QuestKind, string[]> = {
  combat: ['sword_5', 'armor_5'],
  stealth: ['sword_5', 'cloak_1'],
  arcane: ['staff_4', 'robe_3']
};

export const INITIAL_QUESTS: Quest[] = [
  {
    id: 'quest_1',
    name: 'Vyhubení krys v hostinci',
    description: 'Sklep místního hostince "U Spícího Draka" je zamořen agresivními obřími krysami.',
    kind: 'combat',
    levelReq: 1,
    durationMs: 6000,
    difficulty: 4,
    rewards: {
      xp: 15,
      gold: 12,
      materials: 2,
      itemDropChance: 0.25,
      possibleLootIds: ['sword_1', 'dagger_1', 'armor_1']
    }
  },
  {
    id: 'quest_harvest',
    name: 'Sběr léčivých hub v mlžném lese',
    description: 'Bylinkářka z trhu potřebuje vzácné svítící houby pro přípravu lektvarů zdraví.',
    kind: 'arcane',
    levelReq: 1,
    durationMs: 12000,
    difficulty: 6,
    rewards: {
      xp: 25,
      gold: 24,
      materials: 5,
      itemDropChance: 0.15,
      possibleLootIds: ['robe_1', 'staff_1']
    }
  },
  {
    id: 'quest_2',
    name: 'Přepadení gobliních nájezdníků',
    description: 'Banda zákeřných goblinů přepadává obchodní karavany na západní obchodní stezce.',
    kind: 'stealth',
    levelReq: 2,
    durationMs: 20000,
    difficulty: 16,
    rewards: {
      xp: 60,
      gold: 45,
      materials: 7,
      itemDropChance: 0.45,
      possibleLootIds: ['sword_2', 'armor_2', 'staff_2']
    }
  },
  {
    id: 'quest_save_smith',
    name: 'Záchrana uneseného kováře',
    description: 'Loupežníci ze stínových skal zajali královského kovářského učně. Dostaň ho ven!',
    kind: 'stealth',
    levelReq: 2,
    durationMs: 35000,
    difficulty: 22,
    rewards: {
      xp: 90,
      gold: 70,
      materials: 12,
      itemDropChance: 0.6,
      possibleLootIds: ['sword_2', 'armor_2', 'dagger_2']
    }
  },
  {
    id: 'quest_3',
    name: 'Temná krypta nemrtvých',
    description: 'Ze starého zapomenutého hřbitova uniká černá magie a kostlivci povstávají z hrobů.',
    kind: 'arcane',
    levelReq: 3,
    durationMs: 45000,
    difficulty: 32,
    rewards: {
      xp: 140,
      gold: 110,
      materials: 15,
      itemDropChance: 0.75,
      possibleLootIds: ['sword_3', 'dagger_2', 'armor_3', 'robe_2']
    }
  },
  {
    id: 'quest_boar_hunt',
    name: 'Lov na divočáka zhouby',
    description: 'Obří zmutovaný divočák s kamennou kůží pustoší úrodu v jižním údolí.',
    kind: 'combat',
    levelReq: 3,
    durationMs: 60000,
    difficulty: 42,
    rewards: {
      xp: 200,
      gold: 160,
      materials: 22,
      itemDropChance: 0.5,
      possibleLootIds: ['armor_3', 'sword_3']
    }
  },
  {
    id: 'quest_bandits',
    name: 'Vyčištění tábora banditů',
    description: 'Bandité si postavili opevněnou palisádu v průsmyku a vydírají celé široké okolí.',
    kind: 'stealth',
    levelReq: 4,
    durationMs: 90000,
    difficulty: 54,
    rewards: {
      xp: 320,
      gold: 240,
      materials: 30,
      itemDropChance: 0.85,
      possibleLootIds: ['sword_4', 'armor_4', 'staff_3']
    }
  },
  {
    id: 'quest_dragon_lair',
    name: 'Legendární bitva: Dračí hnízdo',
    description: 'Starobylý rudý drak ohrožuje celé království. Pouze ti nejstatečnější hrdinové mají šanci přežít.',
    kind: 'combat',
    levelReq: 5,
    durationMs: 160000,
    difficulty: 85,
    rewards: {
      xp: 750,
      gold: 550,
      materials: 60,
      itemDropChance: 1.0,
      possibleLootIds: ['sword_4', 'armor_4', 'staff_3']
    }
  }
];

/** Ručně psané výpravy pro družinu (2–3 hrdinové). */
export const PARTY_QUESTS: Quest[] = [
  {
    id: 'party_fort',
    name: 'Obléhání Krkavčí tvrze',
    description: 'Žoldáci zabrali pohraniční tvrz a vybírají mýto. Na hradby nestačí jeden meč – je potřeba družina.',
    kind: 'combat',
    party: { min: 2, max: 3 },
    levelReq: 3,
    durationMs: 75000,
    difficulty: 90,
    rewards: {
      xp: 220,
      gold: 380,
      materials: 35,
      itemDropChance: 1.0,
      possibleLootIds: ['sword_3', 'armor_3', 'dagger_2', 'robe_2']
    }
  },
  {
    id: 'party_library',
    name: 'Prokletá knihovna arcimága',
    description: 'Svitky v zapečetěné knihovně ožily a strážní přízraky nepustí dovnitř nikoho, kdo jde sám.',
    kind: 'arcane',
    party: { min: 2, max: 3 },
    levelReq: 5,
    durationMs: 150000,
    difficulty: 200,
    rewards: {
      xp: 900,
      gold: 1400,
      materials: 80,
      itemDropChance: 1.0,
      possibleLootIds: ['staff_3', 'robe_3', 'staff_4']
    }
  }
];

export const INITIAL_HEROES: Hero[] = [
  {
    id: 'hero_1',
    name: 'Grom',
    heroClass: 'warrior',
    gender: 'm',
    icon: 'flame',
    level: 1,
    xp: 0,
    maxHp: 50,
    currentHp: 50,
    baseAttack: 8,
    baseDefense: 5,
    equipment: { weapon: null, armor: null },
    status: 'idle',
    activeQuestId: null,
    questStartTime: null,
    partyIds: null,
    autoRepeat: false,
    repeatQuestId: null,
    repeatPartyIds: null,
    elixir: false
  }
];

/** Jména pro náhodný nábor, rozdělená podle rodu kvůli správnému skloňování. */
export const HERO_NAMES: Record<Gender, string[]> = {
  m: [
    'Bivoj', 'Přemysl', 'Neklan', 'Mnata', 'Vojen', 'Hostivít', 'Lumír', 'Radovan', 'Svatopluk',
    'Bořivoj', 'Spytihněv', 'Vratislav', 'Václav', 'Boleslav', 'Soběslav', 'Vladislav', 'Otakar',
    'Zikmund', 'Arnošt', 'Zdeněk', 'Jáchym', 'Valdemar', 'Eldar', 'Thoralf', 'Grom', 'Dobromil'
  ],
  f: [
    'Kazi', 'Teta', 'Libuše', 'Milada', 'Ludmila', 'Daria', 'Kira', 'Astrid', 'Freya', 'Drahomíra',
    'Šárka', 'Vlasta', 'Božena', 'Dobroslava', 'Zora', 'Jarmila', 'Svatava', 'Ingrid', 'Morana', 'Vesna'
  ]
};

// ---------------------------------------------------------------------------
// Texty pro generované smlouvy
// ---------------------------------------------------------------------------

export const ENDLESS_PLACES = [
  'Zmrzlé pláně', 'Propadlé doly', 'Šeptající bažina', 'Rozvaliny Kar Tharu', 'Obsidiánová věž',
  'Sluneční katakomby', 'Soutěska nářků', 'Zrádné mělčiny', 'Popelavý hvozd', 'Spáry podsvětí'
];

export const ENDLESS_FOES: Record<QuestKind, string[]> = {
  combat: ['ledoví obři', 'kamenní golemové', 'mořští hadi', 'démoničtí lovci', 'stínoví draci'],
  stealth: ['kultisté zapomnění', 'harpyje', 'pašeráci duší', 'zrádní strážci', 'noční zloději'],
  arcane: ['bahenní přízraky', 'nemrtví strážci', 'ohniví elementálové', 'bludné duše', 'prokletí mágové']
};

/** Zadavatelé a úkoly pro denní smlouvy. */
export const DAILY_PATRONS = [
  'Purkmistr Vranova', 'Královský posel', 'Kupecký cech', 'Velekněžka Lada', 'Starosta Mlýnské Lhoty',
  'Mistr kovářského cechu', 'Hraběnka z Orlí skály', 'Převor kláštera', 'Kapitán městské stráže'
];

export const DAILY_TASKS: Record<QuestKind, string[]> = {
  combat: ['ochrana karavany', 'vyčištění hradní cesty', 'zahnání vlčí smečky', 'souboj se žoldnéřským rytířem'],
  stealth: ['vyzvědění plánů lapků', 'vrácení ukradené pečeti', 'stopa za falešným kupcem', 'tichý průnik do pevnosti'],
  arcane: ['zapečetění trhliny', 'očištění prokleté studny', 'zkrocení bludičky', 'rozluštění zakázaného svitku']
};
