import type { GameIntent, GameState, Player } from './types';
import { canSpell } from './letters';
import { nearestRunePathTarget } from './game';
import { suggestWords } from './words';

const uid = (state: GameState, suffix: string) => `bot_${state.revision}_${state.turnIndex}_${suffix}`;

function bot(state: GameState): Player | undefined {
  const player = state.players[state.turnIndex];
  return player?.kind === 'bot' ? player : undefined;
}

export function chooseBotIntent(state: GameState): GameIntent | undefined {
  const player = bot(state); if (!player) return undefined;
  if (state.phase === 'move') {
    const tileId = nearestRunePathTarget(state, player.id);
    if (tileId) return { id: uid(state, 'move'), revision: state.revision, playerId: player.id, type: 'move', tileId };
    const ids = player.hand.slice(-Math.min(2, player.hand.length)).map((letter) => letter.id);
    return ids.length ? { id: uid(state, 'focus'), revision: state.revision, playerId: player.id, type: 'focus', letterIds: ids } : undefined;
  }
  if (state.phase === 'word') {
    const chance = player.difficulty === 'easy' ? 0.35 : player.difficulty === 'normal' ? 0.65 : 0.9;
    const deterministicRoll = ((state.revision * 9301 + Number(player.id.slice(1)) * 49297) % 233280) / 233280;
    const word = suggestWords(state, player, 1)[0];
    if (word && deterministicRoll < chance) {
      const spelling = canSpell(word, player.hand);
      return { id: uid(state, 'word'), revision: state.revision, playerId: player.id, type: 'proposeWord', proposal: { word, pitch: `Make ${word} protect my route toward a Rune Well with clear counterplay.`, targetTileIds: [player.position], selectedLetterIds: spelling.selectedIds } };
    }
    return { id: uid(state, 'end'), revision: state.revision, playerId: player.id, type: 'endTurn' };
  }
  if (state.phase === 'contract') return { id: uid(state, 'accept'), revision: state.revision, playerId: player.id, type: 'acceptContract' };
  return undefined;
}
