import type { ActiveEffect, CharacterKind, CombatResult, GameEvent, GameIntent, GameState, MatchConfig, MatchResult, Player, PlayerId, TileId, TransitionResult, VisualRecipe } from './types';
import { adjacentFriendlyCount, applyConnectivity, generateBoard, isPlayable, legalMoves, nearestTargets, parseTileId } from './board';
import { canSpell, drawLetters, removeLetters } from './letters';
import { hashSeed, randomId, randomInt } from './rng';
import { createFallbackContract, validateContract } from './contracts';
import { validateWord } from './words';

const PLAYER_STYLES = [
  { color: '#df664d', colorName: 'Ember', symbol: '△', pattern: 'lines' as const, character: 'scribe' as CharacterKind },
  { color: '#45bfa9', colorName: 'Verdigris', symbol: '○', pattern: 'dots' as const, character: 'warden' as CharacterKind },
  { color: '#8e78d8', colorName: 'Violet', symbol: '✦', pattern: 'cross' as const, character: 'oracle' as CharacterKind },
  { color: '#c7a849', colorName: 'Ochre', symbol: '◇', pattern: 'waves' as const, character: 'ranger' as CharacterKind },
  { color: '#df7aa9', colorName: 'Coral', symbol: '✣', pattern: 'diamonds' as const, character: 'moth' as CharacterKind },
  { color: '#6d9bd4', colorName: 'Aster', symbol: '⬡', pattern: 'rings' as const, character: 'crown' as CharacterKind },
];
const OPENING_WORDS = ['INK', 'AIR', 'ASH', 'FOG', 'ICE', 'WIND'] as const;

export function resolveCombatTotals(attackerRoll: number, defenderRoll: number, attackerBonus: number, defenderBonus: number): 'attacker' | 'defender' {
  return attackerRoll + Math.min(5, attackerBonus) > defenderRoll + Math.min(5, defenderBonus) ? 'attacker' : 'defender';
}

function event(state: GameState, kind: GameEvent['kind'], message: string, playerId?: PlayerId, tileIds?: TileId[]): GameEvent {
  const revision = state.revision + 1;
  return { id: `evt_${revision}_${state.events.length}`, revision, kind, message, playerId, tileIds, createdAt: revision };
}

function pushEvent(state: GameState, item: GameEvent): void {
  state.events = [...state.events, item].slice(-120);
}

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

function finish(state: GameState, intentId: string): TransitionResult {
  state.revision += 1;
  state.usedIntentIds = [...state.usedIntentIds, intentId].slice(-200);
  return { state };
}

export function createGame(config: MatchConfig): GameState {
  const count = Math.max(2, Math.min(6, config.playerCount));
  let rng = hashSeed(config.seed);
  const players: Player[] = Array.from({ length: count }, (_, index) => {
    const style = PLAYER_STYLES[index]!;
    return {
      id: `p${index + 1}`, name: config.names?.[index]?.slice(0, 24) || (index < config.humanCount ? `Player ${index + 1}` : `Archivist ${index}`),
      ...style, character: config.characters?.[index] ?? style.character,
      kind: index < config.humanCount ? 'human' : 'bot', difficulty: config.difficulty,
      position: '', homeTileId: '', hand: [], spentLetters: [], acceptedWords: [], longestWord: '',
      stats: { tilesClaimed: 0, combatsWon: 0, wellsCaptured: 0, wordsCast: 0, fadedRecovered: 0 },
    };
  });
  const board = generateBoard(config.seed, players);
  for (const player of players) {
    const home = Object.values(board.tiles).find((tile) => tile.homeFor === player.id)!;
    player.position = home.id; player.homeTileId = home.id;
    const drawn = drawLetters([], 7, rng); player.hand = drawn.hand; rng = drawn.rngState;
  }
  players.forEach((player, index) => {
    const opening = OPENING_WORDS[index]!;
    if (!canSpell(opening, player.hand).valid) {
      opening.split('').forEach((letter, letterIndex) => {
        player.hand[letterIndex] = { id: `opening-${player.id}-${letterIndex}`, letter };
      });
    }
  });
  if (config.mode === 'tutorial') {
    players[0]!.hand = ['W', 'A', 'R', 'D', 'E', 'O', '?'].map((letter, index) => ({ id: `tutorial-${index}`, letter, wildcard: letter === '?' }));
  }
  const state: GameState = {
    schemaVersion: 1, id: `match_${hashSeed(`${config.seed}:${count}`).toString(36)}`, mode: config.mode, hostMode: config.hostMode,
    seed: config.seed, rngState: rng, revision: 0, round: 1, turnIndex: 0, phase: 'move', players, board,
    graveyard: [], activeEffects: [], events: [], usedIntentIds: [],
  };
  state.events.push(event(state, 'system', `The archive opens on seed ${config.seed}. ${players[0]!.name} moves first.`));
  return state;
}

function activePlayer(state: GameState): Player { return state.players[state.turnIndex]!; }

function drawFor(state: GameState, player: Player, count: number): number {
  const result = drawLetters(player.hand, count, state.rngState);
  player.hand = result.hand; state.rngState = result.rngState;
  return result.drawn.length;
}

function combatBonus(state: GameState, playerId: PlayerId, tileId: TileId): number {
  const adjacency = adjacentFriendlyCount(state.board, tileId, playerId);
  const temporary = Math.min(3, state.activeEffects.filter((effect) => effect.ownerId === playerId && effect.primitive.type === 'combatBoost').reduce((sum, effect) => sum + effect.primitive.amount, 0));
  return adjacency + temporary;
}

function sacrifice(player: Player, letterId?: string): string | undefined {
  if (!letterId) return undefined;
  const tile = player.hand.find((letter) => letter.id === letterId);
  if (!tile) return undefined;
  player.hand = player.hand.filter((letter) => letter.id !== letterId);
  player.spentLetters.push(tile.letter);
  return tile.letter;
}

function resolveCombat(state: GameState, attacker: Player, defender: Player, tileId: TileId, sacrificeId?: string): CombatResult {
  const [attackerRoll, rngA] = randomInt(state.rngState, 1, 6); state.rngState = rngA;
  const [defenderRoll, rngD] = randomInt(state.rngState, 1, 6); state.rngState = rngD;
  const attackerSacrifice = sacrifice(attacker, sacrificeId);
  let defenderSacrifice: string | undefined;
  if (defender.kind === 'bot' && defender.hand.length > 5 && defenderRoll + combatBonus(state, defender.id, tileId) <= attackerRoll + combatBonus(state, attacker.id, tileId)) {
    defenderSacrifice = sacrifice(defender, defender.hand.at(-1)?.id);
  }
  const attackerBonus = combatBonus(state, attacker.id, tileId) + (attackerSacrifice ? 1 : 0);
  const defenderBonus = combatBonus(state, defender.id, tileId) + (defenderSacrifice ? 1 : 0);
  const attackerTotal = attackerRoll + attackerBonus; const defenderTotal = defenderRoll + defenderBonus;
  const tile = state.board.tiles[tileId]!;
  const attackerWon = resolveCombatTotals(attackerRoll, defenderRoll, attackerBonus, defenderBonus) === 'attacker';
  return { attackerId: attacker.id, defenderId: defender.id, tileId, attackerRoll, defenderRoll, attackerBonus, defenderBonus, attackerSacrifice, defenderSacrifice, attackerTotal, defenderTotal, outcome: attackerWon ? (tile.fortified ? 'shield-break' : 'attacker') : 'defender' };
}

function moveIntent(state: GameState, intent: Extract<GameIntent, { type: 'move' }>): TransitionResult {
  if (state.phase !== 'move') return { state, error: 'Movement is not the active phase.' };
  const player = activePlayer(state);
  if (!legalMoves(state.board, state.players, player.id, state.activeEffects).includes(intent.tileId)) return { state, error: 'That is not a legal orthogonal move.' };
  const next = cloneState(state); const mover = activePlayer(next); const tile = next.board.tiles[intent.tileId]!;
  const previousOwner = tile.ownerId;
  if (previousOwner && previousOwner !== mover.id) {
    const defender = next.players.find((candidate) => candidate.id === previousOwner)!;
    const result = resolveCombat(next, mover, defender, tile.id, intent.sacrificeLetterId);
    next.lastCombat = result;
    pushEvent(next, event(next, 'combat', `${mover.name} rolled ${result.attackerTotal}; ${defender.name} defended with ${result.defenderTotal}.`, mover.id, [tile.id]));
    if (result.outcome === 'shield-break') {
      tile.fortified = false; mover.stats.combatsWon += 1;
      pushEvent(next, event(next, 'combat', `${mover.name} shattered the shield, but the territory held.`, mover.id, [tile.id]));
    } else if (result.outcome === 'attacker') {
      tile.ownerId = mover.id; tile.fadedRounds = 0; mover.position = tile.id; mover.stats.combatsWon += 1; mover.stats.tilesClaimed += 1;
      if (defender.position === tile.id) defender.position = defender.homeTileId;
      drawFor(next, mover, 1);
      pushEvent(next, event(next, 'claim', `${mover.name} captured ${tile.runeId ? 'a Rune Well' : 'enemy territory'}.`, mover.id, [tile.id]));
    }
  } else {
    mover.position = tile.id;
    if (!tile.ownerId) {
      tile.ownerId = mover.id; tile.fadedRounds = 0; mover.stats.tilesClaimed += 1;
      const drawn = drawFor(next, mover, 1);
      pushEvent(next, event(next, 'claim', `${mover.name} claimed a tile and drew ${drawn} letter${drawn === 1 ? '' : 's'}.`, mover.id, [tile.id]));
    } else if (!tile.fortified && !tile.homeFor) {
      tile.fortified = true; const drawn = drawFor(next, mover, 2);
      pushEvent(next, event(next, 'fortify', `${mover.name} raised a shield and drew ${drawn} letters.`, mover.id, [tile.id]));
    } else pushEvent(next, event(next, 'move', `${mover.name} crossed friendly ground.`, mover.id, [tile.id]));
  }
  if (tile.runeId && tile.ownerId === mover.id && previousOwner !== mover.id) {
    mover.stats.wellsCaptured += 1;
    const bonus = drawFor(next, mover, 2);
    pushEvent(next, event(next, 'fate', `Fortune answered the Rune Well: ${mover.name} kept ${bonus} bonus letters.`, mover.id, [tile.id]));
  }
  if (tile.unstable) {
    tile.unstable = false;
    const lost = mover.hand.pop(); if (lost) mover.spentLetters.push(lost.letter);
    pushEvent(next, event(next, 'fate', `Calamity stirred: unstable ink consumed ${lost?.letter ?? 'nothing'}.`, mover.id, [tile.id]));
  }
  next.phase = 'word';
  return finish(next, intent.id);
}

function focusIntent(state: GameState, intent: Extract<GameIntent, { type: 'focus' }>): TransitionResult {
  if (state.phase !== 'move') return { state, error: 'Focus replaces movement and must be chosen first.' };
  if (intent.letterIds.length < 1 || intent.letterIds.length > 3 || new Set(intent.letterIds).size !== intent.letterIds.length) return { state, error: 'Focus exchanges one to three distinct letters.' };
  const player = activePlayer(state);
  if (intent.letterIds.some((id) => !player.hand.some((tile) => tile.id === id))) return { state, error: 'Focus referenced a letter outside the active hand.' };
  const next = cloneState(state); const focused = activePlayer(next); const removed = removeLetters(focused.hand, intent.letterIds);
  focused.hand = removed.hand; focused.spentLetters.push(...removed.removed.map((tile) => tile.letter));
  const drawn = drawFor(next, focused, removed.removed.length); next.phase = 'word';
  pushEvent(next, event(next, 'system', `${focused.name} focused, exchanging ${drawn} letters.`, focused.id));
  return finish(next, intent.id);
}

function proposeIntent(state: GameState, intent: Extract<GameIntent, { type: 'proposeWord' }>): TransitionResult {
  if (state.phase !== 'word') return { state, error: 'Finish movement or Focus before writing a word.' };
  const player = activePlayer(state); const checked = validateWord(state, player, intent.proposal.word);
  if (!checked.valid) return { state, error: checked.errors.join(' ') };
  if (intent.proposal.pitch.trim().length < 5) return { state, error: 'Describe the fantasy you want in at least a few words.' };
  if (intent.proposal.pitch.length > 280) return { state, error: 'Keep the desired effect under 280 characters.' };
  const next = cloneState(state);
  next.pendingProposal = { ...intent.proposal, word: checked.normalized, selectedLetterIds: checked.selectedLetterIds, revision: state.revision + 1 };
  next.pendingContract = createFallbackContract(next, activePlayer(next), next.pendingProposal);
  next.pendingContract.boardRevision = state.revision + 1;
  next.phase = 'contract';
  pushEvent(next, event(next, 'word', `${player.name} proposed ${checked.normalized.toUpperCase()}. The Host has written a contract.`, player.id, intent.proposal.targetTileIds));
  return finish(next, intent.id);
}

function addActiveEffect(state: GameState, primitive: WordContractPrimitive, word: string, visual: VisualRecipe): void {
  const owner = activePlayer(state);
  const effect: ActiveEffect = { id: randomId('fx', hashSeed(`${state.id}:${state.revision}:${word}:${primitive.type}`)), ownerId: owner.id, word, primitive, remainingRounds: Math.max(1, primitive.duration), visual };
  state.activeEffects.push(effect);
}
type WordContractPrimitive = NonNullable<GameState['pendingContract']>['primitives'][number];

function protectedByEffect(state: GameState, tileId: TileId): boolean {
  return state.activeEffects.some((effect) => effect.primitive.type === 'protect' && effect.primitive.targetTileIds.includes(tileId));
}

function executePrimitive(state: GameState, primitive: WordContractPrimitive, word: string, visual: NonNullable<GameState['pendingContract']>['visual']): void {
  const caster = activePlayer(state);
  if (primitive.delayed || ['block', 'protect', 'connect', 'combatBoost', 'spawn', 'mark'].includes(primitive.type)) {
    addActiveEffect(state, primitive, word, visual); return;
  }
  for (const id of primitive.targetTileIds) {
    const tile = state.board.tiles[id]; if (!isPlayable(tile) || tile.homeFor || protectedByEffect(state, id)) continue;
    if (primitive.type === 'claim' && !tile.ownerId) { tile.ownerId = caster.id; caster.stats.tilesClaimed += 1; }
    if (primitive.type === 'fortify' && tile.ownerId === caster.id) tile.fortified = true;
    if (primitive.type === 'crack') tile.fortified = false;
    if (primitive.type === 'hazard') { if (tile.fortified) tile.fortified = false; else delete tile.ownerId; }
  }
  if (primitive.type === 'draw') drawFor(state, caster, Math.min(2, primitive.amount));
  if (primitive.type === 'teleport') {
    const destination = primitive.targetTileIds[0]; if (destination && isPlayable(state.board.tiles[destination]) && !state.players.some((player) => player.id !== caster.id && player.position === destination)) caster.position = destination;
  }
  if (primitive.type === 'push') {
    const target = state.players.find((player) => player.id !== caster.id && primitive.targetTileIds.includes(player.position));
    if (target) {
      const from = parseTileId(caster.position); const current = parseTileId(target.position);
      const dx = Math.sign(current.x - from.x); const dy = dx === 0 ? Math.sign(current.y - from.y) : 0;
      const destination = `${current.x + dx},${current.y + dy}`;
      if (isPlayable(state.board.tiles[destination]) && !state.players.some((player) => player.position === destination)) target.position = destination;
    }
  }
}

function acceptContract(state: GameState, intent: Extract<GameIntent, { type: 'acceptContract' }>): TransitionResult {
  if (state.phase !== 'contract' || !state.pendingContract || !state.pendingProposal) return { state, error: 'There is no contract awaiting acceptance.' };
  const errors = validateContract(state.pendingContract, state);
  if (errors.length) return { state, error: errors.join(' ') };
  const player = activePlayer(state);
  if (state.pendingProposal.selectedLetterIds.some((id) => !player.hand.some((tile) => tile.id === id))) return { state, error: 'The selected letters are no longer available.' };
  const next = cloneState(state); const caster = activePlayer(next); const contract = next.pendingContract!; const proposal = next.pendingProposal!;
  const removed = removeLetters(caster.hand, proposal.selectedLetterIds); caster.hand = removed.hand; caster.spentLetters.push(...removed.removed.map((tile) => tile.letter));
  caster.acceptedWords.push(contract.normalizedWord); caster.stats.wordsCast += 1;
  if (contract.word.length > caster.longestWord.length) caster.longestWord = contract.word;
  next.graveyard.push(contract.normalizedWord);
  for (const primitive of contract.primitives) executePrimitive(next, primitive, contract.word, contract.visual);
  pushEvent(next, event(next, 'effect', `${contract.word.toUpperCase()} became real: ${contract.approvedEffect}`, caster.id, contract.targetTileIds));
  delete next.pendingContract; delete next.pendingProposal; next.phase = 'word';
  return finish(next, intent.id);
}

function resolveWorldPhase(state: GameState): void {
  pushEvent(state, event(state, 'world', `World Phase ${state.round}: structures, hazards, and supply lines resolve.`));
  for (const effect of state.activeEffects) {
    if (effect.primitive.delayed && effect.remainingRounds === effect.primitive.duration) {
      for (const id of effect.primitive.targetTileIds) {
        const tile = state.board.tiles[id];
        if (!isPlayable(tile) || tile.homeFor || protectedByEffect(state, id)) continue;
        if (effect.primitive.type === 'hazard') {
          if (tile.fortified) tile.fortified = false; else { delete tile.ownerId; tile.fadedRounds = 0; }
        } else if (effect.primitive.type === 'claim' && !tile.ownerId) tile.ownerId = effect.ownerId;
        else if (effect.primitive.type === 'crack') tile.fortified = false;
      }
      pushEvent(state, event(state, 'effect', `${effect.word.toUpperCase()} resolved during the World Phase.`, effect.ownerId, effect.primitive.targetTileIds));
    }
    effect.remainingRounds -= 1;
  }
  state.activeEffects = state.activeEffects.filter((effect) => effect.remainingRounds > 0);
  const connectivity = applyConnectivity(state.board, state.players); state.board = connectivity.board;
  if (connectivity.faded) pushEvent(state, event(state, 'world', `${connectivity.faded} disconnected tile${connectivity.faded === 1 ? '' : 's'} faded.`));
  if (connectivity.neutralized) pushEvent(state, event(state, 'world', `${connectivity.neutralized} unreconnected tile${connectivity.neutralized === 1 ? '' : 's'} returned to neutral.`));
  if (connectivity.recovered) pushEvent(state, event(state, 'world', `${connectivity.recovered} faded tile${connectivity.recovered === 1 ? '' : 's'} rejoined its supply line.`));
}

export function controlledWells(state: GameState, playerId: PlayerId): number {
  return state.board.runeTileIds.filter((id) => state.board.tiles[id]?.ownerId === playerId && state.board.tiles[id]?.fadedRounds === 0).length;
}

export function dominionScores(state: GameState): Record<PlayerId, number> {
  return Object.fromEntries(state.players.map((player) => {
    const territory = Object.values(state.board.tiles).filter((tile) => tile.ownerId === player.id && tile.fadedRounds === 0).length;
    return [player.id, territory + controlledWells(state, player.id) * 3];
  }));
}

function concludeDominion(state: GameState): MatchResult {
  const scores = dominionScores(state);
  const sorted = [...state.players].sort((a, b) => scores[b.id]! - scores[a.id]! || b.acceptedWords.length - a.acceptedWords.length || b.longestWord.length - a.longestWord.length || controlledWells(state, b.id) - controlledWells(state, a.id));
  const winner = sorted[0]!;
  const largestEmpire = [...state.players].sort((a, b) => Object.values(state.board.tiles).filter((t) => t.ownerId === b.id && t.fadedRounds === 0).length - Object.values(state.board.tiles).filter((t) => t.ownerId === a.id && t.fadedRounds === 0).length)[0];
  const allWords = state.players.flatMap((player) => player.acceptedWords);
  return { winnerId: winner.id, reason: 'dominion', scores, mostInfluentialWord: [...allWords].sort((a, b) => b.length - a.length)[0], largestEmpireId: largestEmpire?.id };
}

function advanceTurn(state: GameState): void {
  const endingPlayer = activePlayer(state);
  if (controlledWells(state, endingPlayer.id) >= 3) {
    if (!state.victoryThreat || state.victoryThreat.playerId !== endingPlayer.id) {
      state.victoryThreat = { playerId: endingPlayer.id, beganRound: state.round };
      pushEvent(state, event(state, 'threat', `${endingPlayer.name} controls three Rune Wells. Break the claim before their next turn!`, endingPlayer.id, state.board.runeTileIds.filter((id) => state.board.tiles[id]?.ownerId === endingPlayer.id)));
    }
  }
  state.turnIndex = (state.turnIndex + 1) % state.players.length;
  if (state.turnIndex === 0) { resolveWorldPhase(state); state.round += 1; }
  const nextPlayer = activePlayer(state);
  if (state.victoryThreat?.playerId === nextPlayer.id) {
    if (controlledWells(state, nextPlayer.id) >= 3) {
      state.result = { winnerId: nextPlayer.id, reason: 'rune-wells', scores: dominionScores(state), mostInfluentialWord: [...state.graveyard].sort((a, b) => b.length - a.length)[0], largestEmpireId: nextPlayer.id };
      state.phase = 'gameover'; pushEvent(state, event(state, 'victory', `${nextPlayer.name} held three Rune Wells and wins INKDOM.`, nextPlayer.id)); return;
    }
    delete state.victoryThreat;
  }
  if (state.round > 18) {
    state.result = concludeDominion(state); state.phase = 'gameover';
    pushEvent(state, event(state, 'victory', `${state.players.find((player) => player.id === state.result!.winnerId)!.name} wins by Dominion.`, state.result.winnerId)); return;
  }
  state.phase = 'move'; state.lastCombat = undefined;
  pushEvent(state, event(state, 'system', `${nextPlayer.name}'s turn begins. Move one tile or Focus.`, nextPlayer.id));
}

export function reduceGameIntent(state: GameState, intent: GameIntent): TransitionResult {
  if (state.phase === 'gameover') return { state, error: 'The match is complete.' };
  if (state.usedIntentIds.includes(intent.id)) return { state, error: 'Duplicate intent ignored.' };
  if (intent.revision !== state.revision) return { state, error: 'That action was based on stale game state.' };
  if (intent.playerId !== activePlayer(state).id) return { state, error: 'Only the active player may act.' };
  if (intent.type === 'move') return moveIntent(state, intent);
  if (intent.type === 'focus') return focusIntent(state, intent);
  if (intent.type === 'proposeWord') return proposeIntent(state, intent);
  if (intent.type === 'acceptContract') return acceptContract(state, intent);
  if (intent.type === 'withdrawContract') {
    if (state.phase !== 'contract') return { state, error: 'There is no contract to withdraw.' };
    const next = cloneState(state); delete next.pendingContract; delete next.pendingProposal; next.phase = 'word';
    pushEvent(next, event(next, 'word', `${activePlayer(next).name} withdrew the proposal; no letters were spent.`, activePlayer(next).id)); return finish(next, intent.id);
  }
  if (intent.type === 'skipWord' || intent.type === 'endTurn') {
    if (state.phase !== 'word') return { state, error: 'Resolve the current phase before ending the turn.' };
    const next = cloneState(state); advanceTurn(next); return finish(next, intent.id);
  }
  return { state, error: 'Unsupported intent.' };
}

export function legalTargetsForWord(state: GameState): TileId[] {
  const player = activePlayer(state);
  const origin = player.position;
  return Object.values(state.board.tiles).filter(isPlayable).sort((a, b) => {
    const da = Math.abs(a.x - parseTileId(origin).x) + Math.abs(a.y - parseTileId(origin).y);
    const db = Math.abs(b.x - parseTileId(origin).x) + Math.abs(b.y - parseTileId(origin).y);
    return da - db;
  }).map((tile) => tile.id);
}

export function nearestRunePathTarget(state: GameState, playerId: PlayerId): TileId | undefined {
  const player = state.players.find((candidate) => candidate.id === playerId); if (!player) return undefined;
  const neutralOrEnemy = state.board.runeTileIds.filter((id) => state.board.tiles[id]?.ownerId !== playerId);
  const target = nearestTargets(state.board, player.position, neutralOrEnemy)[0]; if (!target) return undefined;
  return legalMoves(state.board, state.players, playerId, state.activeEffects).sort((a, b) => {
    const ta = parseTileId(a); const tb = parseTileId(b); const goal = parseTileId(target);
    return (Math.abs(ta.x - goal.x) + Math.abs(ta.y - goal.y)) - (Math.abs(tb.x - goal.x) + Math.abs(tb.y - goal.y));
  })[0];
}

export function migrateGameState(value: unknown): GameState {
  const candidate = value as Partial<GameState>;
  if (candidate.schemaVersion === 1) return candidate as GameState;
  throw new Error('This match uses an unsupported state version.');
}
