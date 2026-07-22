import type { GameState, PlayerId } from './types';
import { controlledWells, dominionScores } from './game';

export const FORTUNE_OUTCOMES = [
  'Draw three letters and keep two.', 'Fortify one exposed border tile.', 'Recover one random spent letter.',
  'Take one additional non-attacking step.', 'Ignore the next hostile effect.', 'Choose the next draw family.',
] as const;
export const CALAMITY_OUTCOMES = [
  'Crack one border fortification.', 'Neutralize one isolated tile.', 'Discard one chosen letter.',
  'Reduce the next spell duration by one round.', 'Move one tile toward the center without claiming.', 'Pay two letters or grant last place Fortune.',
] as const;

export function fortuneEligibility(state: GameState, playerId: PlayerId): string[] {
  const reasons: string[] = []; const scores = dominionScores(state); const values = Object.values(scores);
  const player = state.players.find((candidate) => candidate.id === playerId); if (!player) return reasons;
  if (scores[playerId] === Math.min(...values) && player.stats.wellsCaptured > 0) reasons.push('Last-place player captured a Rune Well.');
  if (state.board.tiles[state.board.runeTileIds[0]!]?.ownerId === playerId) reasons.push('Captured the central Rune Well.');
  if (player.stats.fadedRecovered >= 5) reasons.push('Reconnected at least five Faded tiles.');
  if (state.victoryThreat && state.victoryThreat.playerId !== playerId && controlledWells(state, state.victoryThreat.playerId) < 3) reasons.push('Interrupted an imminent victory.');
  return reasons;
}

export function calamityEligibility(state: GameState, playerId: PlayerId): string[] {
  const reasons: string[] = []; const player = state.players.find((candidate) => candidate.id === playerId); if (!player) return reasons;
  if (state.board.tiles[player.position]?.unstable) reasons.push('Entered a visibly unstable tile.');
  const scores = dominionScores(state); const sorted = Object.values(scores).sort((a, b) => b - a);
  if (state.round >= 5 && scores[playerId]! >= (sorted[1] ?? 0) + 8) reasons.push('Maintained a large lead for several rounds.');
  return reasons;
}
