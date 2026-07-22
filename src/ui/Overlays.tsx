import { useState } from 'react';
import { BookOpen, Check, Eye, EyeOff, KeyRound, Search, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import type { GameState } from '../engine';
import type { Preferences } from '../preferences';
import Modal from './Modal';
import { forgetProviderCredential, hasProviderCredential, rememberProviderCredential, type ProviderConfiguration } from '../ai/credentials';
import { testProviderConnection } from '../ai/provider';

const RULES = [
  { title: 'Turn sequence', tags: 'phase move focus word end', body: 'Resolve start effects, choose one orthogonal Move or Focus, resolve the tile and any clash, optionally cast one word, accept or withdraw its exact contract, then end the turn. The active phase is always shown.' },
  { title: 'Movement', tags: 'move diagonal walls gaps', body: 'Normal movement is exactly one tile up, down, left, or right. Walls, gaps, sealed tiles, blocked edges, hostile Homes, and occupied invalid spaces cannot be entered.' },
  { title: 'Claim & fortify', tags: 'territory shield letters', body: 'Entering neutral ground claims it and draws one letter. Entering your own unfortified non-Home tile raises one shield and draws two. An already fortified tile grants no more letters.' },
  { title: 'Connected territory', tags: 'supply faded reconnect chokepoint', body: 'Owned territory must connect orthogonally to your protected Home. At each full-round World Phase, newly disconnected tiles Fade and lose shields. If still disconnected at the next check they become neutral; reconnecting restores them.' },
  { title: 'Clashes', tags: 'combat dice adjacency sacrifice tie defender', body: 'Both sides roll one d6. Friendly adjacency grants up to +2; contract bonuses grant up to +3. One secretly sacrificed letter may add +1. Ties favor the defender. A successful attack first cracks a shield; a later success captures.' },
  { title: 'Rune Well victory', tags: 'wells threat win objectives', body: 'Control at least three of the five Rune Wells to create a victory threat. Hold three until the beginning of your next turn to win, giving every rival one response.' },
  { title: 'Dominion', tags: 'round 18 score tie', body: 'After Round 18: one point per connected claimed tile and three per controlled Rune Well. Ties break by unique words, longest word, then influence around the central Well.' },
  { title: 'Letters & Focus', tags: 'hand draw vowel wildcard exchange', body: 'Hands begin with seven and cap at twelve. Normal draws guarantee a vowel if you have none. Focus exchanges one to three letters instead of moving, and cannot be repeated that turn.' },
  { title: 'Valid words', tags: 'dictionary graveyard repeated wildcard', body: 'Cast one recognized English word of at least three letters using your hand. Accepted words enter the public Graveyard and cannot be cast again in the match. Withdrawn proposals spend nothing.' },
  { title: 'Word power', tags: 'trick spell event legend area duration', body: 'Trick (3–4): one tile, one turn. Spell (5–7): up to three connected tiles, two turns. Event (8–10): up to six tiles or a 3×3 area. Legend (11+): up to ten tiles or one major temporary rule with clear counterplay.' },
  { title: 'Contracts', tags: 'original approved changes why downgrade host', body: 'The Host translates fantasy into supported primitives. The contract shows the exact original request, executable version, every change, and why. The deterministic power budget and game engine remain authoritative.' },
  { title: 'Fortune & Calamity', tags: 'wheel unstable comeback odds', body: 'Fortune rewards dramatic objective captures and comebacks with bounded help. Calamity follows visible unstable ink or chosen bargains. Outcomes never eliminate players, delete Homes, or steal full turns.' },
  { title: 'Safe AI hosting', tags: 'security injection code keys provider', body: 'Player pitches are untrusted data. AI may select only whitelisted prose and visual tokens. No AI output is executed as code. Provider credentials live only in host-browser memory and are cleared on page exit.' },
];

export function RulesCodex({ onClose, state }: { onClose: () => void; state?: GameState }) {
  const [search, setSearch] = useState(''); const normalized = search.toLowerCase();
  const visible = RULES.filter((rule) => `${rule.title} ${rule.tags} ${rule.body}`.toLowerCase().includes(normalized));
  return <Modal title="The Living Codex" eyebrow="Rules, always within reach" onClose={onClose} className="codex-modal">
    {state && <div className="codex-context"><BookOpen size={18} /><span><strong>Current phase: {state.phase}</strong> Round {state.round}, {state.players[state.turnIndex]?.name} acting.</span></div>}
    <label className="search-field"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search movement, combat, Word Power…" /></label>
    <div className="rules-list">{visible.map((rule) => <details key={rule.title} open={normalized.length > 1}><summary>{rule.title}</summary><p>{rule.body}</p></details>)}{!visible.length && <p className="empty-state">No rule matches “{search}”.</p>}</div>
  </Modal>;
}

export function SettingsPanel({ preferences, onChange, onClose }: { preferences: Preferences; onChange: (preferences: Preferences) => void; onClose: () => void }) {
  const [showKey, setShowKey] = useState(false); const [key, setKey] = useState(''); const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1'); const [model, setModel] = useState('gpt-4.1-mini');
  const [scheme, setScheme] = useState<ProviderConfiguration['authorizationScheme']>('Bearer'); const [status, setStatus] = useState(hasProviderCredential() ? 'Credential held in memory' : 'Fallback Host active'); const [testing, setTesting] = useState(false);
  const update = (patch: Partial<Preferences>) => onChange({ ...preferences, ...patch });
  const connect = async () => {
    if (!key.trim()) { setStatus('Enter a provider credential first.'); return; }
    rememberProviderCredential(key, { baseUrl, model, authorizationScheme: scheme }); setKey(''); setTesting(true); setStatus('Testing connection…');
    try { await testProviderConnection(); setStatus('Connected. Future contracts can use this provider.'); } catch (error) { forgetProviderCredential(); setStatus(error instanceof Error ? error.message : 'Connection failed; fallback remains active.'); } finally { setTesting(false); }
  };
  return <Modal title="Settings" eyebrow="Presentation & host" onClose={onClose} className="settings-modal">
    <section className="settings-section"><h3>Board quality</h3><div className="segmented">{(['auto', 'high', 'balanced', 'performance'] as const).map((quality) => <button key={quality} className={preferences.quality === quality ? 'active' : ''} onClick={() => update({ quality })}>{quality}</button>)}</div>
      <label className="toggle"><span><strong>Reduced motion</strong><small>Replaces hops and spectacle with precise fades.</small></span><input type="checkbox" checked={preferences.reducedMotion} onChange={(event) => update({ reducedMotion: event.target.checked })} /></label>
      <label className="toggle"><span><strong>High contrast</strong><small>Strengthens outlines and interface contrast.</small></span><input type="checkbox" checked={preferences.highContrast} onChange={(event) => update({ highContrast: event.target.checked })} /></label>
      <label className="toggle"><span><strong>Reduced visual intensity</strong><small>Calmer particles, pulses, and sound response.</small></span><input type="checkbox" checked={preferences.reducedIntensity} onChange={(event) => update({ reducedIntensity: event.target.checked, audio: { ...preferences.audio, reducedIntensity: event.target.checked } })} /></label>
    </section>
    <section className="settings-section"><div className="section-title"><h3>Audio</h3><button className="icon-button" onClick={() => update({ audio: { ...preferences.audio, muted: !preferences.audio.muted } })}>{preferences.audio.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button></div>
      {(['master', 'music', 'effects'] as const).map((keyName) => <label className="range-field" key={keyName}><span>{keyName}</span><input type="range" min="0" max="1" step="0.05" value={preferences.audio[keyName]} onChange={(event) => update({ audio: { ...preferences.audio, [keyName]: Number(event.target.value) } })} /></label>)}
    </section>
    <section className="settings-section provider-settings"><div className="section-title"><div><h3>External AI host</h3><small>Optional. The deterministic fallback already supports full play.</small></div><ShieldCheck size={21} /></div>
      <p className="security-copy">The credential is held only in this tab’s memory, never serialized or stored, and cleared on page exit. Your browser and chosen provider can still access it.</p>
      <div className="two-fields"><label>Base URL<input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} /></label><label>Model<input value={model} onChange={(event) => setModel(event.target.value)} /></label></div>
      <label>Authorization<select value={scheme} onChange={(event) => setScheme(event.target.value as typeof scheme)}><option value="Bearer">Bearer token</option><option value="x-api-key">x-api-key header</option></select></label>
      <label>Temporary credential<div className="key-input"><KeyRound size={17} /><input type={showKey ? 'text' : 'password'} value={key} autoComplete="off" onChange={(event) => setKey(event.target.value)} /><button onClick={() => setShowKey(!showKey)} aria-label={showKey ? 'Hide key' : 'Show key'}>{showKey ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
      <p className="provider-status" role="status">{status}</p><div className="dialog-actions"><button className="secondary" onClick={() => { forgetProviderCredential(); setStatus('Credential forgotten. Fallback Host active.'); }}>Forget key</button><button className="primary" disabled={testing} onClick={() => void connect()}>{testing ? 'Testing…' : 'Hold & test'}</button></div>
    </section>
  </Modal>;
}

export function GraveyardPanel({ state, onClose }: { state: GameState; onClose: () => void }) {
  return <Modal title="Word Graveyard" eyebrow={`${state.graveyard.length} accepted inscription${state.graveyard.length === 1 ? '' : 's'}`} onClose={onClose}>
    {state.graveyard.length ? <div className="graveyard-grid">{state.graveyard.map((word, index) => <span key={word}><small>{String(index + 1).padStart(2, '0')}</small>{word.toUpperCase()}</span>)}</div> : <p className="empty-state">No word has crossed into reality yet.</p>}
    <p className="graveyard-note"><Check size={16} /> Accepted words can never be cast again during this match.</p>
  </Modal>;
}
