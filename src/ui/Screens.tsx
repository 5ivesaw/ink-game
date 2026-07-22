import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Bot, ChevronRight, Copy, Globe2, GraduationCap, RefreshCw, Sparkles, Users, WandSparkles } from 'lucide-react';
import type { CharacterKind, Difficulty, HostMode, MatchConfig } from '../engine';
import { firebaseConfigured, FirebaseRoomService, type OnlineSession, type RoomSnapshot } from '../net/firebaseRoom';

export function TitleScreen({ onChoose, onRules }: { onChoose: (mode: 'solo' | 'pass' | 'online' | 'tutorial') => void; onRules: () => void }) {
  return <main className="title-screen">
    <div className="title-art" aria-hidden="true" />
    <div className="title-vignette" aria-hidden="true" />
    <header className="title-nav"><Logo /><button className="text-button" onClick={onRules}><BookOpen size={17} /> Codex</button></header>
    <section className="hero-copy">
      <p className="eyebrow"><span className="sigil">✦</span> Territory strategy, rewritten</p>
      <h1>Words become<br /><em>reality.</em></h1>
      <p className="hero-lede">Cross a living 3D manuscript. Claim its squares, fracture rival empires, and spell the impossible—then bargain with the Host to make it fair.</p>
      <div className="hero-actions">
        <button className="primary hero-primary" onClick={() => onChoose('solo')}><WandSparkles size={19} /> Enter the Inkdom <ChevronRight size={19} /></button>
        <button className="secondary" onClick={() => onChoose('tutorial')}><GraduationCap size={18} /> Interactive tutorial</button>
      </div>
      <div className="mode-shortcuts">
        <button onClick={() => onChoose('pass')}><Users size={18} /><span><strong>Pass & Play</strong><small>2–6 on one device</small></span></button>
        <button onClick={() => onChoose('online')}><Globe2 size={18} /><span><strong>Private Room</strong><small>Invite by room code</small></span></button>
      </div>
    </section>
    <footer className="title-footer"><span>ORBIT • PAN • ZOOM</span><span>OFFLINE REFEREE INCLUDED</span><span>2—6 PLAYERS</span></footer>
  </main>;
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return <div className={`logo ${compact ? 'compact' : ''}`}><span className="logo-mark">I</span><span>INKDOM</span></div>;
}

const CHARACTERS: { id: CharacterKind; label: string; glyph: string }[] = [
  { id: 'scribe', label: 'Quill', glyph: '⌁' }, { id: 'warden', label: 'Warden', glyph: '⬢' }, { id: 'oracle', label: 'Oracle', glyph: '◉' },
  { id: 'ranger', label: 'Ranger', glyph: '▲' }, { id: 'moth', label: 'Moth', glyph: '⌇' }, { id: 'crown', label: 'Crown', glyph: '♢' },
];

export function SetupScreen({ mode, onBack, onStart }: { mode: 'solo' | 'pass' | 'tutorial'; onBack: () => void; onStart: (config: MatchConfig) => void }) {
  const [players, setPlayers] = useState(mode === 'tutorial' ? 2 : 3);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [hostMode, setHostMode] = useState<HostMode>('fallback');
  const [seed, setSeed] = useState(() => mode === 'tutorial' ? 'FIRST-INK' : Math.random().toString(36).slice(2, 10).toUpperCase());
  const [character, setCharacter] = useState<CharacterKind>('scribe');
  const boardSize = players === 2 ? 9 : players <= 4 ? 13 : 17;
  return <main className="setup-screen">
    <header className="setup-header"><button className="text-button" onClick={onBack}><ArrowLeft size={18} /> Back</button><Logo compact /><button className="text-button" onClick={() => navigator.clipboard?.writeText(seed)}><Copy size={16} /> Copy seed</button></header>
    <section className="setup-layout">
      <div className="setup-intro">
        <p className="eyebrow">{mode === 'pass' ? 'Local ritual' : mode === 'tutorial' ? 'The first inscription' : 'Solo campaign'}</p>
        <h1>{mode === 'pass' ? 'Gather around the board.' : mode === 'tutorial' ? 'Learn by making your mark.' : 'Choose your rivals.'}</h1>
        <p>{mode === 'pass' ? 'Hands remain hidden behind a secure turn handoff.' : 'Every Archivist follows the same legal intent system and sees only public information.'}</p>
        <div className="character-stage" aria-label="Selected avatar preview"><div className={`avatar-preview ${character}`}><span>{CHARACTERS.find((item) => item.id === character)?.glyph}</span></div><div><strong>{CHARACTERS.find((item) => item.id === character)?.label}</strong><small>Your living-ink vessel</small></div></div>
      </div>
      <div className="setup-form">
        <div className="field-row"><div><label htmlFor="players">Participants</label><small>{mode === 'pass' ? 'All human' : 'You + Archivist bots'}</small></div><div className="stepper"><button onClick={() => setPlayers(Math.max(2, players - 1))} aria-label="Fewer players">−</button><strong id="players">{players}</strong><button onClick={() => setPlayers(Math.min(6, players + 1))} aria-label="More players">+</button></div></div>
        {mode !== 'pass' && <fieldset><legend>Archivist difficulty</legend><div className="segmented">{(['easy', 'normal', 'hard'] as Difficulty[]).map((item) => <button key={item} className={difficulty === item ? 'active' : ''} onClick={() => setDifficulty(item)}>{item}</button>)}</div></fieldset>}
        <fieldset><legend>Host</legend><div className="host-options">
          <button className={hostMode === 'fallback' ? 'active' : ''} onClick={() => setHostMode('fallback')}><Bot size={18} /><span><strong>Offline Referee</strong><small>Built-in word understanding • no key</small></span></button>
          <button className={hostMode === 'provider' ? 'active' : ''} onClick={() => setHostMode('provider')}><Sparkles size={18} /><span><strong>External AI</strong><small>Optional in-memory credential</small></span></button>
          <button className={hostMode === 'human' ? 'active' : ''} onClick={() => setHostMode('human')}><Users size={18} /><span><strong>Human Host</strong><small>Trust-based referee mode</small></span></button>
        </div><p className="host-mode-note">{hostMode === 'fallback' ? 'The built-in referee reads real dictionary words and your requested fantasy, then maps them to fair executable game effects. It works entirely offline.' : hostMode === 'provider' ? 'The deterministic referee stays authoritative; an optional external model enriches its language and visual recipe.' : 'A trusted person reviews and edits the supported effect, targets, duration, and counterplay.'}</p></fieldset>
        <fieldset><legend>Your vessel</legend><div className="character-grid">{CHARACTERS.map((item) => <button key={item.id} className={character === item.id ? 'active' : ''} onClick={() => setCharacter(item.id)} aria-label={item.label}><span>{item.glyph}</span><small>{item.label}</small></button>)}</div></fieldset>
        <div className="seed-field"><label htmlFor="seed">Visible map seed</label><div><input id="seed" value={seed} maxLength={24} onChange={(event) => setSeed(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} /><button className="icon-button" onClick={() => setSeed(Math.random().toString(36).slice(2, 10).toUpperCase())} aria-label="New random seed"><RefreshCw size={18} /></button></div><small>{boardSize}×{boardSize} board • five Rune Wells • fairness checked</small></div>
        <button className="primary start-match" onClick={() => onStart({ mode, playerCount: players, humanCount: mode === 'pass' ? players : 1, difficulty, hostMode, seed: seed || 'INKDOM', characters: [character] })}>{mode === 'tutorial' ? 'Begin training' : 'Generate the realm'} <ChevronRight size={19} /></button>
      </div>
    </section>
  </main>;
}

export function OnlineScreen({ onBack, onSession }: { onBack: () => void; onSession: (session: OnlineSession, room?: RoomSnapshot) => void }) {
  const configured = firebaseConfigured(); const service = useMemo(() => configured ? new FirebaseRoomService() : undefined, [configured]);
  const inviteCode = location.hash.match(/^#\/join\/([A-Z0-9]{4,8})$/i)?.[1]?.toUpperCase() ?? '';
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>(inviteCode ? 'join' : 'choose'); const [name, setName] = useState(''); const [code, setCode] = useState(inviteCode); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const act = async (kind: 'create' | 'join') => {
    if (!service || name.trim().length < 2) { setError('Enter a display name with at least two characters.'); return; }
    setBusy(true); setError('');
    try {
      const session = kind === 'create' ? await service.createRoom(name, 4, 'fallback') : await service.joinRoom(code, name);
      onSession(session);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not open the room.'); } finally { setBusy(false); }
  };
  return <main className="online-screen"><header className="setup-header"><button className="text-button" onClick={onBack}><ArrowLeft size={18} /> Back</button><Logo compact /><span /></header>
    <section className="online-card"><p className="eyebrow">Realtime private rooms</p><h1>Write together, from anywhere.</h1>
      {!configured ? <div className="configuration-note"><Globe2 size={28} /><h2>Firebase connection required</h2><p>The room client is included, but this deployment has no owner-supplied Firebase project. Add the five public <code>VITE_FIREBASE_*</code> values from <code>.env.example</code> and deploy the included database rules. Solo and pass-and-play need no configuration.</p><button className="secondary" onClick={onBack}>Play offline instead</button></div>
      : mode === 'choose' ? <div className="online-choice"><button onClick={() => setMode('create')}><WandSparkles /><strong>Create a room</strong><small>Host canonical state and invite friends</small></button><button onClick={() => setMode('join')}><Users /><strong>Join by code</strong><small>Reconnect with your anonymous identity</small></button></div>
      : <div className="online-form"><label>Display name<input value={name} maxLength={24} onChange={(event) => setName(event.target.value)} autoFocus /></label>{mode === 'join' && <label>Room code<input value={code} maxLength={6} onChange={(event) => setCode(event.target.value.toUpperCase())} /></label>}{error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><button className="secondary" onClick={() => setMode('choose')}>Back</button><button className="primary" disabled={busy} onClick={() => void act(mode)}>{busy ? 'Connecting…' : mode === 'create' ? 'Create room' : 'Join room'}</button></div></div>}
    </section>
  </main>;
}

export function LobbyScreen({ session, room, onBack, onStart }: { session: OnlineSession; room: RoomSnapshot; onBack: () => void; onStart: () => void }) {
  const members = Object.values(room.members ?? {}).sort((a, b) => a.seat - b.seat);
  return <main className="lobby-screen"><header className="setup-header"><button className="text-button" onClick={onBack}><ArrowLeft size={18} /> Leave</button><Logo compact /><span className="network-pill"><i /> Synchronized</span></header>
    <section className="lobby-card"><p className="eyebrow">Private archive</p><h1>Room <button onClick={() => navigator.clipboard?.writeText(room.code)}>{room.code} <Copy size={17} /></button></h1><p>Only people with this code can discover the lobby.</p><button className="text-button invite-copy" onClick={() => navigator.clipboard?.writeText(`${location.origin}${location.pathname}#/join/${room.code}`)}><Copy size={15} /> Copy invite link</button>
      <div className="seat-list">{Array.from({ length: room.maxPlayers }, (_, seat) => { const member = members.find((item) => item.seat === seat); return <div className={`seat ${member ? 'occupied' : ''}`} key={seat}><span>{seat + 1}</span>{member ? <><div><strong>{member.name}</strong><small>{member.uid === room.hostUid ? 'Host' : member.ready ? 'Ready' : 'Preparing'}</small></div><i className={member.connected ? 'online' : ''} /></> : <div><strong>Open seat</strong><small>Waiting for a scribe</small></div>}</div>; })}</div>
      {session.isHost ? <button className="primary start-match" disabled={members.length < 2} onClick={onStart}>Seal lobby & begin <ChevronRight size={19} /></button> : <button className="primary start-match" onClick={() => void session.service.setReady(session.code, session.uid, true)}>Mark ready</button>}
    </section>
  </main>;
}
