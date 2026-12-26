/**
 * Napojení herní logiky na React.
 *
 * Všechna pravidla žijí v `src/game/` jako čisté funkce. Tenhle hook drží
 * stav, každou vteřinu posune čas, stav ukládá a akcím hráče předává
 * aktuální čas. Žádná akce tu neotvírá dialogy – potvrzení řeší rozhraní.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameSettings, GameState, Gender, GuildUpgrades, HeroClass, PotionId } from '../types';
import * as actions from '../game/actions';
import * as crafting from '../game/crafting';
import { createNewGame } from '../game/state';
import { SAVE_KEY, serializeSave } from '../game/save';
import { LONG_GAP_MS, loadFromSave, resume, tick } from '../game/engine';
import { recruitCost, renownBonus, renownFromRun, totalMaterials } from '../game/rules';
import { achievementBonusPercent } from '../game/achievements';

const TICK_MS = 1000;
/** Nejvýš jednou za tolik se stav zapisuje do úložiště (a vždy při skrytí stránky). */
const SAVE_THROTTLE_MS = 2000;

const readSave = (): GameState => {
  const now = Date.now();
  try {
    const saved = localStorage.getItem(SAVE_KEY);
    if (!saved) return createNewGame(now);
    return loadFromSave(JSON.parse(saved), now);
  } catch (e) {
    console.error('Uložený postup se nepodařilo načíst, začínáme znovu.', e);
    return createNewGame(now);
  }
};

const writeSave = (state: GameState): boolean => {
  try {
    localStorage.setItem(SAVE_KEY, serializeSave(state));
    return true;
  } catch (e) {
    console.error('Uložení postupu selhalo.', e);
    return false;
  }
};

export function useGameEngine() {
  const [gameState, setGameState] = useState<GameState>(readSave);
  const stateRef = useRef(gameState);
  stateRef.current = gameState;

  // -------------------------------------------------------------------------
  // Plynutí času
  // -------------------------------------------------------------------------

  /** Čas, do kterého je stav dopočítaný. */
  const simulatedAt = useRef(Date.now());

  const advance = useCallback(() => {
    const now = Date.now();
    const from = simulatedAt.current;
    if (now <= from) return;
    simulatedAt.current = now;
    // Uspaný telefon nebo záložka na pozadí: dlouhý výpadek se dopočítá jako
    // nepřítomnost i s přehledem, krátký jako obyčejný tik.
    setGameState(prev => (now - from >= LONG_GAP_MS ? resume(prev, from, now) : tick(prev, from, now)));
  }, []);

  useEffect(() => {
    const id = setInterval(advance, TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') advance();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', advance);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', advance);
    };
  }, [advance]);

  // -------------------------------------------------------------------------
  // Ukládání
  // -------------------------------------------------------------------------

  const lastSaved = useRef(0);
  const pendingSave = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Po smazání postupu se už nic neukládá, jinak by se starý stav zase zapsal. */
  const savingDisabled = useRef(false);

  const flushSave = useCallback(() => {
    if (pendingSave.current) {
      clearTimeout(pendingSave.current);
      pendingSave.current = null;
    }
    if (savingDisabled.current) return true;
    lastSaved.current = Date.now();
    return writeSave(stateRef.current);
  }, []);

  useEffect(() => {
    if (pendingSave.current) return;
    const wait = Math.max(0, SAVE_THROTTLE_MS - (Date.now() - lastSaved.current));
    pendingSave.current = setTimeout(() => {
      pendingSave.current = null;
      flushSave();
    }, wait);
  }, [gameState, flushSave]);

  useEffect(() => {
    // Mobilní prohlížeč může skrytou stránku kdykoli zavřít – uložit hned.
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushSave();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flushSave);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flushSave);
      flushSave();
    };
  }, [flushSave]);

  // -------------------------------------------------------------------------
  // Akce hráče
  // -------------------------------------------------------------------------

  /** Obalí čistou akci: dopočítá čas do teď a pak akci provede. */
  const act = useCallback(<A extends unknown[]>(fn: (state: GameState, ...args: A) => GameState) =>
    (...args: A) => {
      advance();
      setGameState(prev => fn(prev, ...args));
    }, [advance]);

  const api = useMemo(() => ({
    equipItem: act((s, heroId: string, itemId: string) => actions.equipItem(s, heroId, itemId)),
    unequipItem: act((s, heroId: string, slot: 'weapon' | 'armor') => actions.unequipItem(s, heroId, slot)),
    equipBest: act((s, heroId: string) => actions.equipBest(s, heroId)),
    sellItems: act((s, ids: string[]) => actions.sellItems(s, ids)),
    startQuest: act((s, heroIds: string[], questId: string) => actions.startQuest(s, heroIds, questId)),
    toggleAutoRepeat: act((s, heroId: string) => actions.toggleAutoRepeat(s, heroId)),
    healHero: act((s, heroId: string) => actions.healHero(s, heroId)),
    usePotion: act((s, heroId: string, potion: PotionId) => actions.usePotion(s, heroId, potion)),
    recruitHero: act((s, options: { name: string; heroClass: HeroClass; icon: string; gender: Gender }) => actions.recruitHero(s, options)),
    dismissHero: act((s, heroId: string) => actions.dismissHero(s, heroId)),
    renameHero: act((s, heroId: string, name: string) => actions.renameHero(s, heroId, name)),
    setHeroStory: act((s, heroId: string, story: string) => actions.setHeroStory(s, heroId, story)),
    setHeroGender: act((s, heroId: string, gender: Gender) => actions.setHeroGender(s, heroId, gender)),
    buyUpgrade: act((s, key: keyof GuildUpgrades) => actions.buyUpgrade(s, key)),
    prestige: act(s => actions.prestige(s)),
    setSetting: act(<K extends keyof GameSettings>(s: GameState, key: K, value: GameSettings[K]) => actions.setSetting(s, key, value)),
    dismissOfflineReport: act(s => actions.dismissOfflineReport(s)),
    craftEquipment: act((s, recipeId: string, quick?: boolean) => crafting.craftEquipment(s, recipeId, { quick }).state),
    processMaterial: act((s, recipeId: string, times?: number) => crafting.processMaterial(s, recipeId, times)),
    brewPotion: act((s, recipeId: string, times?: number) => crafting.brewPotion(s, recipeId, times)),
    enhanceItem: act((s, instanceId: string, quick?: boolean) => crafting.enhanceItem(s, instanceId, { quick }))
  }), [act]);

  /** Okamžité uložení. Vrací, jestli se zápis povedl. */
  const saveNow = useCallback(() => flushSave(), [flushSave]);

  /** Současný stav jako text savu (pro export). */
  const exportSave = useCallback(() => serializeSave(stateRef.current), []);

  /**
   * Pořadí načteného postupu. Zvýší se po nahrání postupu z jiného zařízení,
   * aby rozhraní znovu neohlašovalo úspěchy, které už v něm byly.
   */
  const [generation, setGeneration] = useState(0);

  /** Nahradí postup daty z jiného zařízení a dopočítá čas od jejich uložení. */
  const importSave = useCallback((data: unknown) => {
    const now = Date.now();
    simulatedAt.current = now;
    const next = loadFromSave(data, now);
    stateRef.current = next;
    setGameState(next);
    setGeneration(g => g + 1);
    writeSave(next);
  }, []);

  /** Smaže postup a začne znovu. Potvrzení musí proběhnout předem. */
  const resetGame = useCallback(() => {
    savingDisabled.current = true;
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Úložiště může být nedostupné – stránka se stejně načte znovu.
    }
    window.location.reload();
  }, []);

  /** Odvozené hodnoty, které potřebuje rozhraní na víc místech. */
  const derived = useMemo(() => ({
    materialCount: totalMaterials(gameState.materialsInventory),
    nextRecruitCost: recruitCost(gameState.heroes.length),
    renownBonusPercent: Math.round(renownBonus(gameState.renown) * 100),
    achievementBonusPercent: achievementBonusPercent(gameState),
    pendingRenown: renownFromRun(gameState.heroes)
  }), [gameState]);

  return { gameState, derived, generation, ...api, saveNow, exportSave, importSave, resetGame };
}

export type GameEngine = ReturnType<typeof useGameEngine>;
