import type { AudioPreferences } from './audio/audio';

export interface Preferences {
  quality: 'auto' | 'high' | 'balanced' | 'performance';
  reducedMotion: boolean;
  highContrast: boolean;
  reducedIntensity: boolean;
  audio: AudioPreferences;
}

export const DEFAULT_PREFERENCES: Preferences = {
  quality: 'auto', reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  highContrast: false, reducedIntensity: false,
  audio: { master: 0.7, music: 0.34, effects: 0.72, muted: false, reducedIntensity: false },
};

export function loadPreferences(): Preferences {
  try {
    const raw = localStorage.getItem('inkdom-preferences');
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return { ...DEFAULT_PREFERENCES, ...parsed, audio: { ...DEFAULT_PREFERENCES.audio, ...parsed.audio } };
  } catch { return DEFAULT_PREFERENCES; }
}

export function savePreferences(preferences: Preferences): void {
  localStorage.setItem('inkdom-preferences', JSON.stringify(preferences));
}
