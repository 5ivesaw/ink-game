import type { GameState, PlayerId } from './types';

export interface ThemeState {
  stage: 'early' | 'middle' | 'late' | 'threat';
  warmth: number;
  contrast: number;
  ambientParticles: number;
  musicIntensity: number;
  accentPlayerId?: PlayerId;
}

export function deriveThemeState(state: GameState): ThemeState {
  if (state.victoryThreat) return { stage: 'threat', warmth: 0.62, contrast: 1, ambientParticles: 0.9, musicIntensity: 1, accentPlayerId: state.victoryThreat.playerId };
  const claimed = Object.values(state.board.tiles).filter((tile) => tile.ownerId).length;
  const playable = Object.values(state.board.tiles).filter((tile) => tile.kind !== 'gap' && tile.kind !== 'wall').length;
  const pressure = Math.max((state.round - 1) / 17, claimed / Math.max(1, playable));
  if (pressure > 0.66) return { stage: 'late', warmth: 0.5, contrast: 0.9, ambientParticles: 0.78, musicIntensity: 0.82 };
  if (pressure > 0.28) return { stage: 'middle', warmth: 0.34, contrast: 0.72, ambientParticles: 0.55, musicIntensity: 0.56 };
  return { stage: 'early', warmth: 0.2, contrast: 0.58, ambientParticles: 0.35, musicIntensity: 0.28 };
}
