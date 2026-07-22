import type { LetterTile } from './types';
import { nextRng, randomId } from './rng';

const BAG = 'EEEEEEEEEEEEAAAAAAAAAIIIIIIIIIOOOOOOOONNNNNNRRRRRRTTTTTTLLLLSSSSUUUUDDDDGGGBBCCMMPPFFHHVVWWYYKJXQZ??';
export const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
export const HAND_LIMIT = 12;

export function drawLetters(hand: LetterTile[], count: number, rngState: number): { hand: LetterTile[]; drawn: LetterTile[]; overflow: LetterTile[]; rngState: number } {
  const nextHand = [...hand]; const drawn: LetterTile[] = []; const overflow: LetterTile[] = [];
  let rng = rngState;
  for (let i = 0; i < count; i += 1) {
    let letter: string;
    const needsVowel = !nextHand.some((tile) => VOWELS.has(tile.letter)) && !drawn.some((tile) => VOWELS.has(tile.letter));
    if (needsVowel) {
      const vowels = 'AAAAAEEEEEEEIIIIOOOUU';
      const [roll, next] = nextRng(rng); rng = next;
      letter = vowels[Math.floor(roll * vowels.length)]!;
    } else {
      const [roll, next] = nextRng(rng); rng = next;
      letter = BAG[Math.floor(roll * BAG.length)]!;
    }
    const tile: LetterTile = { id: randomId('l', rng + i), letter, wildcard: letter === '?' };
    if (nextHand.length < HAND_LIMIT) { nextHand.push(tile); drawn.push(tile); } else overflow.push(tile);
  }
  return { hand: nextHand, drawn, overflow, rngState: rng };
}

export function canSpell(word: string, hand: LetterTile[]): { valid: boolean; selectedIds: string[]; wildcardLetters: string[] } {
  const available = [...hand]; const selectedIds: string[] = []; const wildcardLetters: string[] = [];
  for (const letter of word.toUpperCase()) {
    let index = available.findIndex((tile) => tile.letter === letter);
    if (index < 0) index = available.findIndex((tile) => tile.wildcard);
    if (index < 0) return { valid: false, selectedIds: [], wildcardLetters: [] };
    const [tile] = available.splice(index, 1);
    selectedIds.push(tile!.id);
    if (tile!.wildcard) wildcardLetters.push(letter);
  }
  return { valid: true, selectedIds, wildcardLetters };
}

export function removeLetters(hand: LetterTile[], ids: string[]): { hand: LetterTile[]; removed: LetterTile[] } {
  const set = new Set(ids);
  return { hand: hand.filter((tile) => !set.has(tile.id)), removed: hand.filter((tile) => set.has(tile.id)) };
}
