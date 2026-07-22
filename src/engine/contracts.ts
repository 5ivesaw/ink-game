import { z } from 'zod';
import { orthogonalIds, isPlayable } from './board';
import { hashSeed } from './rng';
import { wordTier } from './words';
import type { EffectPrimitive, GameState, Player, TileId, VisualRecipe, WordContract, WordProposal, WordTier } from './types';

const LIMITS: Record<WordTier, { budget: number; tiles: number; duration: number }> = {
  trick: { budget: 6, tiles: 1, duration: 1 },
  spell: { budget: 12, tiles: 3, duration: 2 },
  event: { budget: 21, tiles: 6, duration: 2 },
  legend: { budget: 32, tiles: 10, duration: 3 },
};

const COST: Record<EffectPrimitive['type'], number> = {
  claim: 4, fortify: 3, crack: 4, protect: 4, block: 4, hazard: 5, push: 4,
  teleport: 6, connect: 5, draw: 5, combatBoost: 3, mark: 1, spawn: 7,
};

const VisualRecipeSchema = z.object({
  recipeVersion: z.literal(1),
  theme: z.enum(['ink', 'stone', 'growth', 'fire', 'storm', 'light', 'void', 'frost']),
  motif: z.enum(['aura', 'barrier', 'beacon', 'crack', 'vine', 'flame', 'gust', 'portal', 'rune']),
  palette: z.enum(['caster', 'gold', 'ember', 'verdant', 'aether', 'monochrome']),
  intensity: z.number().min(0).max(1), scale: z.number().min(0.25).max(2),
  targetTileIds: z.array(z.string()).max(10),
  animation: z.enum(['pulse', 'rise', 'burst', 'spiral', 'flow', 'fracture']),
  particlePreset: z.enum(['none', 'embers', 'glyphs', 'leaves', 'dust', 'sparks']),
  durationMs: z.number().int().min(150).max(8000),
  reducedMotionFallback: z.enum(['fade', 'static-ring', 'color-shift']),
  accessibilityDescription: z.string().max(180), randomSeed: z.number().int(),
});

export function calculatePower(primitives: EffectPrimitive[], tier: WordTier): { used: number; limit: number; legal: boolean } {
  let used = 0;
  for (const primitive of primitives) {
    const targetCount = Math.max(1, primitive.targetTileIds.length);
    used += COST[primitive.type] + Math.max(0, targetCount - 1) * Math.ceil(COST[primitive.type] * 0.55);
    used += Math.max(0, primitive.duration - 1) * 2;
    if (!primitive.delayed && ['hazard', 'block', 'teleport'].includes(primitive.type)) used += 2;
    if (primitive.delayed) used -= 1;
    if (primitive.counterplay.length > 12) used -= 1;
  }
  used = Math.max(1, used);
  return { used, limit: LIMITS[tier].budget, legal: used <= LIMITS[tier].budget };
}

function areaFrom(board: GameState['board'], anchor: TileId, limit: number): TileId[] {
  const result: TileId[] = []; const queue = [anchor]; const seen = new Set<TileId>();
  while (queue.length && result.length < limit) {
    const current = queue.shift()!;
    if (seen.has(current)) continue;
    seen.add(current);
    if (isPlayable(board.tiles[current])) result.push(current);
    for (const id of orthogonalIds(current)) if (!seen.has(id)) queue.push(id);
  }
  return result;
}

type Semantic = 'defense' | 'force' | 'growth' | 'fire' | 'storm' | 'movement' | 'vision' | 'resource' | 'void' | 'frost' | 'default';
const SEMANTICS: Record<Exclude<Semantic, 'default'>, string[]> = {
  defense: ['wall', 'ward', 'shield', 'armor', 'fort', 'sanctuary', 'safe', 'guard', 'castle', 'protect', 'heal', 'restore', 'shelter'],
  force: ['push', 'pull', 'blast', 'force', 'repel', 'strike', 'hammer', 'kick', 'attract', 'magnet', 'sound', 'echo'],
  growth: ['grow', 'vine', 'root', 'forest', 'tree', 'bloom', 'moss', 'nature', 'reforest', 'seed', 'animal', 'beast', 'wolf', 'swarm'],
  fire: ['fire', 'flame', 'burn', 'ember', 'lava', 'volcano', 'heat', 'erupt', 'inferno'],
  storm: ['storm', 'wind', 'gust', 'rain', 'hurricane', 'tornado', 'thunder', 'lightning', 'cloud', 'water', 'river', 'tide', 'ocean', 'flood'],
  movement: ['move', 'jump', 'tunnel', 'portal', 'gate', 'path', 'bridge', 'teleport', 'wing', 'speed'],
  vision: ['see', 'eye', 'light', 'beacon', 'reveal', 'vision', 'glow', 'dawn', 'mark'],
  resource: ['letter', 'draw', 'ink', 'quill', 'word', 'recover', 'gift'],
  void: ['void', 'night', 'shadow', 'dark', 'rift', 'quarantine', 'seal', 'lock'],
  frost: ['ice', 'frost', 'freeze', 'snow', 'winter', 'cold'],
};

function semanticFor(word: string, pitch: string): Semantic {
  const haystack = `${word} ${pitch}`.toLowerCase();
  let best: Semantic = 'default'; let score = 0;
  for (const [semantic, tokens] of Object.entries(SEMANTICS) as [Exclude<Semantic, 'default'>, string[]][]) {
    const matches = tokens.filter((token) => haystack.includes(token)).length;
    if (matches > score) { score = matches; best = semantic; }
  }
  return best;
}

function targetsFor(state: GameState, proposal: WordProposal, tier: WordTier): TileId[] {
  const anchor = proposal.targetTileIds.find((id) => isPlayable(state.board.tiles[id])) ?? state.players[state.turnIndex]!.position;
  const wantsGlobal = /whole|entire|all tiles|half of the map|everywhere|permanent/i.test(proposal.pitch);
  const cap = LIMITS[tier].tiles;
  return areaFrom(state.board, anchor, wantsGlobal ? cap : Math.min(cap, Math.max(1, proposal.targetTileIds.length || 1)));
}

function primitiveFor(semantic: Semantic, targets: TileId[], tier: WordTier, pitch: string): EffectPrimitive {
  const duration = Math.min(LIMITS[tier].duration, /permanent|forever|many turns/i.test(pitch) ? LIMITS[tier].duration : 1);
  const common = { targetTileIds: targets, amount: 1, duration, delayed: false, counterplay: 'Contest the marked tiles or wait for the short duration to expire.' };
  switch (semantic) {
    case 'defense': return { ...common, type: /wall|block|barrier/i.test(pitch) ? 'block' : 'protect', counterplay: 'Route around it; the ward expires on schedule.' };
    case 'force': return { ...common, type: 'push', counterplay: 'The pushed entity moves only if the destination is legal.' };
    case 'growth': return { ...common, type: 'claim', delayed: tier === 'trick' ? false : true, counterplay: 'Claim the neutral growth sites before the World Phase.' };
    case 'fire': return { ...common, type: 'hazard', delayed: true, counterplay: 'The eruption zone is warned before the World Phase.' };
    case 'storm': return { ...common, type: 'crack', delayed: tier !== 'trick', counterplay: 'Fortifications absorb the first break; ownership remains.' };
    case 'movement': return { ...common, type: targets.length > 1 ? 'connect' : 'teleport', counterplay: 'The route is single-use and cannot claim crossed territory.' };
    case 'vision': return { ...common, type: 'mark', counterplay: 'The public mark reveals no private hand information.' };
    case 'resource': return { ...common, type: 'draw', targetTileIds: targets.slice(0, 1), amount: 1, counterplay: 'The draw respects the twelve-letter hand limit.' };
    case 'void': return { ...common, type: 'block', delayed: tier === 'event' || tier === 'legend', counterplay: 'A visible boundary warns every player before sealing.' };
    case 'frost': return { ...common, type: 'block', counterplay: 'Ice is temporary and its exact blocked tiles remain visible.' };
    default: return { ...common, type: 'combatBoost', targetTileIds: targets.slice(0, 1), counterplay: 'The bonus is capped and expires after one round.' };
  }
}

function visualFor(semantic: Semantic, word: string, targets: TileId[]): VisualRecipe {
  const map: Record<Semantic, Pick<VisualRecipe, 'theme' | 'motif' | 'palette' | 'animation' | 'particlePreset'>> = {
    defense: { theme: 'stone', motif: 'barrier', palette: 'gold', animation: 'rise', particlePreset: 'dust' },
    force: { theme: 'storm', motif: 'gust', palette: 'aether', animation: 'burst', particlePreset: 'sparks' },
    growth: { theme: 'growth', motif: 'vine', palette: 'verdant', animation: 'flow', particlePreset: 'leaves' },
    fire: { theme: 'fire', motif: 'flame', palette: 'ember', animation: 'burst', particlePreset: 'embers' },
    storm: { theme: 'storm', motif: 'gust', palette: 'aether', animation: 'spiral', particlePreset: 'sparks' },
    movement: { theme: 'void', motif: 'portal', palette: 'aether', animation: 'spiral', particlePreset: 'glyphs' },
    vision: { theme: 'light', motif: 'beacon', palette: 'gold', animation: 'pulse', particlePreset: 'glyphs' },
    resource: { theme: 'ink', motif: 'rune', palette: 'caster', animation: 'flow', particlePreset: 'glyphs' },
    void: { theme: 'void', motif: 'barrier', palette: 'monochrome', animation: 'rise', particlePreset: 'dust' },
    frost: { theme: 'frost', motif: 'crack', palette: 'aether', animation: 'fracture', particlePreset: 'sparks' },
    default: { theme: 'ink', motif: 'aura', palette: 'caster', animation: 'pulse', particlePreset: 'glyphs' },
  };
  return { recipeVersion: 1, ...map[semantic], intensity: 0.72, scale: Math.min(1.6, 0.8 + targets.length * 0.08), targetTileIds: targets, durationMs: 1350, reducedMotionFallback: 'static-ring', accessibilityDescription: `${word.toUpperCase()} marks ${targets.length} board tile${targets.length === 1 ? '' : 's'}.`, randomSeed: hashSeed(`${word}:${targets.join('|')}`) };
}

export function createFallbackContract(state: GameState, player: Player, proposal: WordProposal): WordContract {
  const word = proposal.word.toLowerCase(); const tier = wordTier(word); const limits = LIMITS[tier];
  const semantic = semanticFor(word, proposal.pitch); const targets = targetsFor(state, proposal, tier);
  let primitive = primitiveFor(semantic, targets, tier, proposal.pitch);
  let power = calculatePower([primitive], tier);
  while (!power.legal && primitive.targetTileIds.length > 1) {
    primitive = { ...primitive, targetTileIds: primitive.targetTileIds.slice(0, -1) };
    power = calculatePower([primitive], tier);
  }
  if (!power.legal) { primitive = { ...primitive, type: 'mark', duration: 1, delayed: false }; power = calculatePower([primitive], tier); }
  const overpowered = /whole|entire|all tiles|half of the map|permanent|forever|indestructible|instant win|unlimited|invincible/i.test(proposal.pitch);
  const changes = [
    ...(overpowered ? [`Scope limited to ${primitive.targetTileIds.length} tile${primitive.targetTileIds.length === 1 ? '' : 's'} and ${primitive.duration} round${primitive.duration === 1 ? '' : 's'}.`] : []),
    ...(primitive.delayed ? ['Added a visible World Phase warning so opponents can respond.'] : []),
    ...(/destroy|delete|erase/i.test(proposal.pitch) ? ['Destruction becomes shield cracking or temporary terrain pressure; Homes and permanent map geometry are protected.'] : []),
  ];
  if (!changes.length) changes.push('Your request fit the word tier; only executable wording was clarified.');
  const visual = visualFor(semantic, word, primitive.targetTileIds);
  return {
    schemaVersion: 1, contractId: `contract_${hashSeed(`${state.id}:${state.revision}:${word}:${proposal.pitch}`).toString(36)}`,
    boardRevision: state.revision, word, normalizedWord: word, casterId: player.id, tier,
    originalRequest: proposal.pitch.slice(0, 240),
    approvedEffect: describePrimitive(primitive, word), changes,
    why: [`${word.length}-letter ${tier} words support up to ${limits.tiles} target tiles and ${limits.duration} rounds.`, 'The deterministic rules engine—not the referee text—has final authority.', `The ${semantic === 'default' ? 'metaphorical ink' : semantic} interpretation preserves a recognizable link to ${word.toUpperCase()}.`],
    semanticConnection: `${word.toUpperCase()} is interpreted through ${semantic === 'default' ? 'a conservative ink-rune metaphor' : `${semantic} imagery`}.`,
    targetTileIds: primitive.targetTileIds, primitives: [primitive], duration: primitive.duration,
    timing: primitive.delayed ? 'world-phase' : 'immediate', counterplay: [primitive.counterplay], warnings: primitive.delayed ? ['The marked area resolves during the next World Phase.'] : [],
    visual, sound: { preset: semantic === 'fire' ? 'flame' : semantic === 'growth' ? 'growth' : semantic === 'movement' ? 'portal' : semantic === 'storm' ? 'wind' : semantic === 'defense' ? 'ward' : 'ink', intensity: 0.7 },
    power, source: 'fallback',
  };
}

function describePrimitive(primitive: EffectPrimitive, word: string): string {
  const count = primitive.targetTileIds.length;
  const timing = primitive.delayed ? 'At the next World Phase, ' : '';
  const phrases: Record<EffectPrimitive['type'], string> = {
    claim: `claim up to ${count} neutral growth site${count === 1 ? '' : 's'}`,
    fortify: `fortify ${count} owned tile${count === 1 ? '' : 's'}`,
    crack: `crack shields on ${count} marked tile${count === 1 ? '' : 's'}`,
    protect: `protect ${count} owned tile${count === 1 ? '' : 's'} from one hostile action`,
    block: `block entry to ${count} exact tile${count === 1 ? '' : 's'}`,
    hazard: `erupt across ${count} warned tile${count === 1 ? '' : 's'}, cracking shields and neutralizing unfortified non-Home territory`,
    push: 'push one entity on the target tile exactly one legal space away', teleport: 'move the caster to the marked legal tile without claiming intervening territory',
    connect: `create one temporary single-use route between the marked tiles`, draw: 'draw one letter, respecting the hand limit',
    combatBoost: 'gain +1 in the next clash this round', mark: `reveal and mark ${count} exact tile${count === 1 ? '' : 's'}`,
    spawn: 'raise one fragile structure with a one-round lifespan',
  };
  return `${timing}${word.toUpperCase()} will ${phrases[primitive.type]}.`;
}

export function validateVisualRecipe(recipe: unknown, state: GameState): { valid: boolean; recipe: VisualRecipe; errors: string[] } {
  const parsed = VisualRecipeSchema.safeParse(recipe);
  const fallback = visualFor('default', 'fallback', [state.players[state.turnIndex]!.position]);
  if (!parsed.success) return { valid: false, recipe: fallback, errors: ['Visual recipe did not match the safe schema.'] };
  const invalidTargets = parsed.data.targetTileIds.filter((id) => !isPlayable(state.board.tiles[id]));
  if (invalidTargets.length) return { valid: false, recipe: { ...fallback, targetTileIds: parsed.data.targetTileIds.filter((id) => isPlayable(state.board.tiles[id])) }, errors: ['Visual recipe referenced invalid board coordinates.'] };
  return { valid: true, recipe: parsed.data, errors: [] };
}

export function validateContract(contract: WordContract, state: GameState): string[] {
  const errors: string[] = [];
  if (contract.boardRevision !== state.revision) errors.push('This contract was written for an older board revision.');
  if (contract.casterId !== state.players[state.turnIndex]?.id) errors.push('Contract caster is not the active player.');
  if (!contract.power.legal || !calculatePower(contract.primitives, contract.tier).legal) errors.push('Contract exceeds its deterministic power budget.');
  if (contract.primitives.some((p) => p.targetTileIds.some((id) => !isPlayable(state.board.tiles[id])))) errors.push('Contract contains an invalid target.');
  const visual = validateVisualRecipe(contract.visual, state);
  if (!visual.valid) errors.push(...visual.errors);
  return errors;
}
