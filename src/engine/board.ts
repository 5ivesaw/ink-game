import type { Board, Coord, Player, PlayerId, Tile, TileId } from './types';
import { hashSeed, nextRng } from './rng';

export const tileId = (x: number, y: number): TileId => `${x},${y}`;
export const parseTileId = (id: TileId): Coord => {
  const [x = 0, y = 0] = id.split(',').map(Number);
  return { x, y };
};

export function orthogonalIds(id: TileId): TileId[] {
  const { x, y } = parseTileId(id);
  return [tileId(x + 1, y), tileId(x - 1, y), tileId(x, y + 1), tileId(x, y - 1)];
}

export const edgeId = (a: TileId, b: TileId): string => [a, b].sort().join('|');
export const isPlayable = (tile: Tile | undefined): tile is Tile => Boolean(tile && tile.kind !== 'wall' && tile.kind !== 'gap');

function homeCoords(size: number, count: number): Coord[] {
  const center = (size - 1) / 2;
  const radius = center - 1;
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / count;
    return { x: Math.max(1, Math.min(size - 2, Math.round(center + Math.cos(angle) * radius))), y: Math.max(1, Math.min(size - 2, Math.round(center + Math.sin(angle) * radius))) };
  });
}

function runeCoords(size: number): Coord[] {
  const c = Math.floor(size / 2);
  const d = Math.max(2, Math.floor(size / 4));
  return [{ x: c, y: c }, { x: c - d, y: c }, { x: c + d, y: c }, { x: c, y: c - d }, { x: c, y: c + d }];
}

function distanceMap(board: Board, start: TileId): Map<TileId, number> {
  const out = new Map<TileId, number>([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const current = queue.shift()!;
    const distance = out.get(current)!;
    for (const next of orthogonalIds(current)) {
      if (!out.has(next) && isPlayable(board.tiles[next]) && !board.blockedEdges.includes(edgeId(current, next))) {
        out.set(next, distance + 1);
        queue.push(next);
      }
    }
  }
  return out;
}

export interface FairnessReport { valid: boolean; issues: string[]; objectiveDistances: Record<string, number[]> }

export function validateBoardFairness(board: Board, homes: TileId[]): FairnessReport {
  const issues: string[] = [];
  const objectiveDistances: Record<string, number[]> = {};
  for (const home of homes) {
    const exits = orthogonalIds(home).filter((id) => isPlayable(board.tiles[id]));
    if (exits.length < 2) issues.push(`${home} has fewer than two exits`);
    const distances = distanceMap(board, home);
    const objective = board.runeTileIds.map((id) => distances.get(id) ?? 999);
    objectiveDistances[home] = objective;
    if (objective.some((value) => value === 999)) issues.push(`${home} cannot reach every Rune Well`);
  }
  const centralDistances = homes.map((home) => objectiveDistances[home]?.[0] ?? 999);
  if (Math.max(...centralDistances) - Math.min(...centralDistances) > 4) issues.push('Central Rune Well access is unfair');
  const nearestDistances = homes.map((home) => Math.min(...(objectiveDistances[home] ?? [999])));
  if (Math.max(...nearestDistances) - Math.min(...nearestDistances) > 3) issues.push('Nearby objective access is unfair');
  const expansionSpace = homes.map((home) => {
    const origin = parseTileId(home);
    return Object.values(board.tiles).filter((tile) => isPlayable(tile) && Math.abs(tile.x - origin.x) + Math.abs(tile.y - origin.y) <= 3).length;
  });
  if (Math.max(...expansionSpace) - Math.min(...expansionSpace) > 6) issues.push('Nearby expansion space is unfair');
  return { valid: issues.length === 0, issues, objectiveDistances };
}

export function generateBoard(seed: string, players: Player[]): Board {
  const size = players.length === 2 ? 9 : players.length <= 4 ? 13 : 17;
  const homes = homeCoords(size, players.length);
  const wells = runeCoords(size);
  for (let attempt = 0; attempt < 80; attempt += 1) {
    let rng = hashSeed(`${seed}:${attempt}`);
    const tiles: Record<TileId, Tile> = {};
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const id = tileId(x, y);
        const [roll, next] = nextRng(rng); rng = next;
        const protectedSpace = [...homes, ...wells].some((c) => Math.abs(c.x - x) + Math.abs(c.y - y) <= 1);
        const kind: Tile['kind'] = !protectedSpace && roll < 0.035 ? 'gap' : !protectedSpace && roll < 0.09 ? 'wall' : 'land';
        const [unstableRoll, nextUnstable] = nextRng(rng); rng = nextUnstable;
        tiles[id] = { id, x, y, kind, fortified: false, fadedRounds: 0, unstable: !protectedSpace && kind === 'land' && unstableRoll < 0.035 };
      }
    }
    homes.forEach((coord, index) => {
      const player = players[index]!;
      const id = tileId(coord.x, coord.y);
      tiles[id] = { ...tiles[id]!, kind: 'home', ownerId: player.id, homeFor: player.id, unstable: false };
    });
    wells.forEach((coord, index) => {
      const id = tileId(coord.x, coord.y);
      tiles[id] = { ...tiles[id]!, kind: 'rune', runeId: `well-${index + 1}`, unstable: false };
    });
    const board: Board = { size, tiles, runeTileIds: wells.map((c) => tileId(c.x, c.y)), blockedEdges: [], generationAttempt: attempt };
    if (validateBoardFairness(board, homes.map((c) => tileId(c.x, c.y))).valid) return board;
  }
  throw new Error('Unable to generate a fair board for this seed');
}

export function activeBlockedTiles(board: Board, effects: { primitive: { type: string; targetTileIds: string[] } }[]): Set<TileId> {
  return new Set(effects.filter((effect) => effect.primitive.type === 'block').flatMap((effect) => effect.primitive.targetTileIds));
}

export function legalMoves(board: Board, players: Player[], playerId: PlayerId, effects: { primitive: { type: string; targetTileIds: string[] } }[] = []): TileId[] {
  const player = players.find((candidate) => candidate.id === playerId);
  if (!player) return [];
  const blocked = activeBlockedTiles(board, effects);
  const occupied = new Set(players.filter((candidate) => candidate.id !== playerId).map((candidate) => candidate.position));
  return orthogonalIds(player.position).filter((id) => {
    const tile = board.tiles[id];
    if (!isPlayable(tile) || blocked.has(id) || board.blockedEdges.includes(edgeId(player.position, id))) return false;
    if (tile.homeFor && tile.homeFor !== playerId) return false;
    return !occupied.has(id) || Boolean(tile.ownerId && tile.ownerId !== playerId);
  });
}

export function connectedOwnedTiles(board: Board, player: Player): Set<TileId> {
  const connected = new Set<TileId>();
  if (board.tiles[player.homeTileId]?.ownerId !== player.id) return connected;
  const queue = [player.homeTileId];
  connected.add(player.homeTileId);
  while (queue.length) {
    const current = queue.shift()!;
    for (const next of orthogonalIds(current)) {
      if (!connected.has(next) && board.tiles[next]?.ownerId === player.id && !board.blockedEdges.includes(edgeId(current, next))) {
        connected.add(next);
        queue.push(next);
      }
    }
  }
  return connected;
}

export function applyConnectivity(board: Board, players: Player[]): { board: Board; faded: number; neutralized: number; recovered: number } {
  const next: Board = { ...board, tiles: { ...board.tiles } };
  let faded = 0; let neutralized = 0; let recovered = 0;
  for (const player of players) {
    const connected = connectedOwnedTiles(next, player);
    for (const tile of Object.values(next.tiles).filter((candidate) => candidate.ownerId === player.id && !candidate.homeFor)) {
      const copy = { ...tile };
      if (connected.has(tile.id)) {
        if (copy.fadedRounds > 0) recovered += 1;
        copy.fadedRounds = 0;
      } else if (copy.fadedRounds === 0) {
        copy.fadedRounds = 1; copy.fortified = false; faded += 1;
      } else {
        delete copy.ownerId; copy.fadedRounds = 0; copy.fortified = false; neutralized += 1;
      }
      next.tiles[tile.id] = copy;
    }
  }
  return { board: next, faded, neutralized, recovered };
}

export function adjacentFriendlyCount(board: Board, tile: TileId, playerId: PlayerId): number {
  return Math.min(2, orthogonalIds(tile).filter((id) => board.tiles[id]?.ownerId === playerId && board.tiles[id]?.fadedRounds === 0).length);
}

export function nearestTargets(board: Board, origin: TileId, targets: TileId[]): TileId[] {
  const distances = distanceMap(board, origin);
  return [...targets].sort((a, b) => (distances.get(a) ?? 999) - (distances.get(b) ?? 999));
}
