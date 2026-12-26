import { createContext, useContext } from 'react';
import type { GameEngine } from '../hooks/useGameEngine';

const GameContext = createContext<GameEngine | null>(null);

export const GameProvider = GameContext.Provider;

/** Stav hry a akce hráče pro libovolnou komponentu pod `GameProvider`. */
export const useGame = (): GameEngine => {
  const engine = useContext(GameContext);
  if (!engine) throw new Error('useGame se musí volat uvnitř GameProvider.');
  return engine;
};
