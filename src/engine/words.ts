import type { GameState, Player, WordTier } from './types';
import { canSpell } from './letters';

const REQUIRED_WORDS = [
  'wall', 'push', 'beacon', 'tunnel', 'volcano', 'hurricane', 'sanctuary', 'quarantine', 'reforestation',
  'ink', 'ward', 'grow', 'flame', 'storm', 'light', 'shield', 'portal', 'forest', 'river', 'ember', 'vines',
];
const DICTIONARY = new Set(REQUIRED_WORDS.map((word) => word.toLowerCase()));
let dictionaryReady = false;
let dictionaryPromise: Promise<void> | undefined;

export function loadDictionary(): Promise<void> {
  dictionaryPromise ??= import('an-array-of-english-words').then((module) => {
    module.default.forEach((word) => DICTIONARY.add(word.toLowerCase()));
    dictionaryReady = true;
  });
  return dictionaryPromise;
}

export function isDictionaryReady(): boolean { return dictionaryReady; }

export function normalizeWord(input: string): string {
  return input.trim().toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '');
}

export function wordTier(word: string): WordTier {
  const length = normalizeWord(word).length;
  return length >= 11 ? 'legend' : length >= 8 ? 'event' : length >= 5 ? 'spell' : 'trick';
}

export interface WordValidation {
  valid: boolean;
  normalized: string;
  errors: string[];
  selectedLetterIds: string[];
}

export function validateWord(state: GameState, player: Player, input: string): WordValidation {
  const normalized = normalizeWord(input);
  const errors: string[] = [];
  if (normalized.length < 3) errors.push('Words need at least three letters.');
  if (input.trim() !== normalized && input.trim().toLowerCase() !== normalized) errors.push('Use one word with letters only.');
  if (!DICTIONARY.has(normalized)) errors.push('That word is not in the offline English lexicon.');
  if (state.graveyard.includes(normalized)) errors.push('That word already rests in the Word Graveyard.');
  const spelling = canSpell(normalized, player.hand);
  if (!spelling.valid) errors.push('Your hand cannot form that word.');
  return { valid: errors.length === 0, normalized, errors, selectedLetterIds: spelling.selectedIds };
}

export const QUICK_WORDS = [
  'ink', 'air', 'arc', 'arm', 'ash', 'bat', 'beam', 'bind', 'bolt', 'bloom', 'burn', 'calm', 'cave', 'claim',
  'cloud', 'crack', 'dawn', 'drain', 'earth', 'ember', 'flare', 'flow', 'fog', 'force', 'fort', 'frost', 'gate',
  'glow', 'grow', 'guard', 'gust', 'heal', 'ice', 'jump', 'light', 'lock', 'mark', 'mist', 'moss', 'move', 'night',
  'nova', 'open', 'path', 'portal', 'pull', 'push', 'rain', 'rift', 'root', 'rune', 'seal', 'shield', 'spark', 'storm',
  'stone', 'thorn', 'tide', 'tunnel', 'vine', 'wall', 'ward', 'wave', 'wind', 'wing', 'wolf',
];
QUICK_WORDS.forEach((word) => DICTIONARY.add(word));

export function suggestWords(state: GameState, player: Player, limit = 5): string[] {
  return QUICK_WORDS
    .filter((word) => !state.graveyard.includes(word) && canSpell(word, player.hand).valid)
    .sort((a, b) => b.length - a.length || a.localeCompare(b))
    .slice(0, limit);
}
