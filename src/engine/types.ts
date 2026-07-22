export type PlayerId = string;
export type TileId = string;
export type GameMode = 'solo' | 'pass' | 'online' | 'tutorial';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type HostMode = 'fallback' | 'provider' | 'human';
export type CharacterKind = 'scribe' | 'warden' | 'moth' | 'oracle' | 'ranger' | 'crown';
export type TurnPhase = 'move' | 'word' | 'contract' | 'handoff' | 'gameover';
export type WordTier = 'trick' | 'spell' | 'event' | 'legend';
export type TileKind = 'land' | 'wall' | 'gap' | 'home' | 'rune';
export type EffectType =
  | 'claim'
  | 'fortify'
  | 'crack'
  | 'protect'
  | 'block'
  | 'hazard'
  | 'push'
  | 'teleport'
  | 'connect'
  | 'draw'
  | 'combatBoost'
  | 'mark'
  | 'spawn';

export interface Coord { x: number; y: number }

export interface LetterTile {
  id: string;
  letter: string;
  wildcard?: boolean;
}

export interface Player {
  id: PlayerId;
  name: string;
  color: string;
  colorName: string;
  symbol: string;
  pattern: 'lines' | 'dots' | 'cross' | 'waves' | 'diamonds' | 'rings';
  character: CharacterKind;
  kind: 'human' | 'bot';
  difficulty: Difficulty;
  position: TileId;
  homeTileId: TileId;
  hand: LetterTile[];
  spentLetters: string[];
  acceptedWords: string[];
  longestWord: string;
  stats: {
    tilesClaimed: number;
    combatsWon: number;
    wellsCaptured: number;
    wordsCast: number;
    fadedRecovered: number;
  };
}

export interface Tile {
  id: TileId;
  x: number;
  y: number;
  kind: TileKind;
  ownerId?: PlayerId;
  homeFor?: PlayerId;
  runeId?: string;
  fortified: boolean;
  fadedRounds: number;
  unstable: boolean;
}

export interface Board {
  size: number;
  tiles: Record<TileId, Tile>;
  runeTileIds: TileId[];
  blockedEdges: string[];
  generationAttempt: number;
}

export interface VisualRecipe {
  recipeVersion: 1;
  theme: 'ink' | 'stone' | 'growth' | 'fire' | 'storm' | 'light' | 'void' | 'frost';
  motif: 'aura' | 'barrier' | 'beacon' | 'crack' | 'vine' | 'flame' | 'gust' | 'portal' | 'rune';
  palette: 'caster' | 'gold' | 'ember' | 'verdant' | 'aether' | 'monochrome';
  intensity: number;
  scale: number;
  targetTileIds: TileId[];
  animation: 'pulse' | 'rise' | 'burst' | 'spiral' | 'flow' | 'fracture';
  particlePreset: 'none' | 'embers' | 'glyphs' | 'leaves' | 'dust' | 'sparks';
  durationMs: number;
  reducedMotionFallback: 'fade' | 'static-ring' | 'color-shift';
  accessibilityDescription: string;
  randomSeed: number;
}

export interface SoundRecipe {
  preset: 'ward' | 'impact' | 'growth' | 'flame' | 'wind' | 'portal' | 'rune' | 'ink';
  intensity: number;
}

export interface EffectPrimitive {
  type: EffectType;
  targetTileIds: TileId[];
  amount: number;
  duration: number;
  delayed: boolean;
  counterplay: string;
}

export interface WordContract {
  schemaVersion: 1;
  contractId: string;
  boardRevision: number;
  word: string;
  normalizedWord: string;
  casterId: PlayerId;
  tier: WordTier;
  originalRequest: string;
  approvedEffect: string;
  changes: string[];
  why: string[];
  semanticConnection: string;
  targetTileIds: TileId[];
  primitives: EffectPrimitive[];
  duration: number;
  timing: 'immediate' | 'world-phase' | 'start-next-turn';
  counterplay: string[];
  warnings: string[];
  visual: VisualRecipe;
  sound: SoundRecipe;
  power: { used: number; limit: number; legal: boolean };
  source: 'fallback' | 'provider' | 'human';
}

export interface WordProposal {
  word: string;
  pitch: string;
  targetTileIds: TileId[];
  selectedLetterIds: string[];
  revision: number;
}

export interface ActiveEffect {
  id: string;
  ownerId: PlayerId;
  word: string;
  primitive: EffectPrimitive;
  remainingRounds: number;
  visual: VisualRecipe;
}

export interface CombatResult {
  attackerId: PlayerId;
  defenderId: PlayerId;
  tileId: TileId;
  attackerRoll: number;
  defenderRoll: number;
  attackerBonus: number;
  defenderBonus: number;
  attackerSacrifice?: string;
  defenderSacrifice?: string;
  attackerTotal: number;
  defenderTotal: number;
  outcome: 'attacker' | 'defender' | 'shield-break';
}

export interface GameEvent {
  id: string;
  revision: number;
  kind: 'move' | 'claim' | 'fortify' | 'combat' | 'word' | 'effect' | 'world' | 'fate' | 'threat' | 'victory' | 'system';
  message: string;
  playerId?: PlayerId;
  tileIds?: TileId[];
  createdAt: number;
}

export interface VictoryThreat {
  playerId: PlayerId;
  beganRound: number;
}

export interface MatchResult {
  winnerId: PlayerId;
  reason: 'rune-wells' | 'dominion';
  scores: Record<PlayerId, number>;
  mostInfluentialWord?: string;
  largestEmpireId?: PlayerId;
}

export interface GameState {
  schemaVersion: 1;
  id: string;
  mode: GameMode;
  hostMode: HostMode;
  seed: string;
  rngState: number;
  revision: number;
  round: number;
  turnIndex: number;
  phase: TurnPhase;
  players: Player[];
  board: Board;
  graveyard: string[];
  activeEffects: ActiveEffect[];
  pendingProposal?: WordProposal;
  pendingContract?: WordContract;
  lastCombat?: CombatResult;
  victoryThreat?: VictoryThreat;
  result?: MatchResult;
  events: GameEvent[];
  usedIntentIds: string[];
}

export interface MatchConfig {
  mode: GameMode;
  playerCount: number;
  humanCount: number;
  difficulty: Difficulty;
  hostMode: HostMode;
  seed: string;
  names?: string[];
  characters?: CharacterKind[];
}

export type GameIntent =
  | { id: string; revision: number; playerId: PlayerId; type: 'move'; tileId: TileId; sacrificeLetterId?: string }
  | { id: string; revision: number; playerId: PlayerId; type: 'focus'; letterIds: string[] }
  | { id: string; revision: number; playerId: PlayerId; type: 'proposeWord'; proposal: Omit<WordProposal, 'revision'> }
  | { id: string; revision: number; playerId: PlayerId; type: 'acceptContract' }
  | { id: string; revision: number; playerId: PlayerId; type: 'withdrawContract' }
  | { id: string; revision: number; playerId: PlayerId; type: 'skipWord' }
  | { id: string; revision: number; playerId: PlayerId; type: 'endTurn' };

export interface TransitionResult { state: GameState; error?: string }
