import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Bot, Check, ChevronRight, Crosshair, Dices, Eye, Flag, Focus, Hand, HelpCircle, ListRestart, LocateFixed, LogOut, Menu, Minus, RotateCcw, ScrollText, Settings, Shield, SkipForward, Sparkles, Swords, Target, X } from 'lucide-react';
import type { GameIntent, GameState, LetterTile, Player, TileId, WordContract } from '../engine';
import { calculatePower, controlledWells, legalMoves, suggestWords, validateWord } from '../engine';
import BoardScene from '../three/BoardScene';
import type { Preferences } from '../preferences';
import Modal from './Modal';
import { Logo } from './Screens';

interface GameScreenProps {
  state: GameState;
  preferences: Preferences;
  dispatch: (intent: GameIntent) => void;
  onRules: () => void;
  onSettings: () => void;
  onGraveyard: () => void;
  onExit: () => void;
  onContractChange: (contract: WordContract) => void;
  onlineSeat?: number;
  networkLabel?: string;
}

const makeId = () => crypto.randomUUID();

function phaseLabel(state: GameState): string {
  return state.phase === 'move' ? 'Move or Focus' : state.phase === 'word' ? 'Write reality' : state.phase === 'contract' ? 'Contract awaiting' : 'Archive sealed';
}

function playerTerritory(state: GameState, player: Player): number {
  return Object.values(state.board.tiles).filter((tile) => tile.ownerId === player.id && tile.fadedRounds === 0).length;
}

export default function GameScreen(props: GameScreenProps) {
  const { state, dispatch } = props; const active = state.players[state.turnIndex]!;
  const [selected, setSelected] = useState<string[]>([]); const [pitch, setPitch] = useState(''); const [target, setTarget] = useState<TileId>(active.position);
  const [focusMode, setFocusMode] = useState(false); const [attackTile, setAttackTile] = useState<TileId>(); const [combatOpen, setCombatOpen] = useState(false);
  const [leftOpen, setLeftOpen] = useState(false); const [rightOpen, setRightOpen] = useState(false); const [cameraCommand, setCameraCommand] = useState<{ kind: 'reset' | 'focus'; nonce: number }>({ kind: 'reset', nonce: 0 });
  const [handoff, setHandoff] = useState(state.mode === 'pass'); const lastTurn = useRef(state.turnIndex);
  const [fateOpen, setFateOpen] = useState(false); const lastFate = useRef('');
  const [automaticQuality, setAutomaticQuality] = useState<'balanced' | 'performance'>(() => {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    return navigator.hardwareConcurrency <= 4 || memory <= 4 || window.devicePixelRatio > 2 ? 'performance' : 'balanced';
  });
  const previousPhase = useRef(state.phase);
  const hand = active.hand; const word = selected.map((id) => hand.find((letter) => letter.id === id)?.letter ?? '').join('').replace(/\?/g, 'A');
  const validation = word ? validateWord(state, active, word) : undefined; const suggestions = useMemo(() => suggestWords(state, active), [state, active]);
  const legal = useMemo(() => legalMoves(state.board, state.players, active.id, state.activeEffects), [state, active.id]);
  const canAct = props.onlineSeat == null || props.onlineSeat === state.turnIndex;

  useEffect(() => {
    if (lastTurn.current !== state.turnIndex) {
      lastTurn.current = state.turnIndex; setSelected([]); setPitch(''); setTarget(active.position); setFocusMode(false);
      if (state.mode === 'pass' && active.kind === 'human') setHandoff(true);
      setCameraCommand({ kind: 'focus', nonce: Date.now() });
    }
  }, [active.kind, active.position, state.mode, state.turnIndex]);

  useEffect(() => {
    if (previousPhase.current !== state.phase) {
      previousPhase.current = state.phase;
      if (state.phase === 'word') setTarget(active.position);
    }
  }, [active.position, state.phase]);

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (state.phase !== 'word' || (event.target instanceof HTMLElement && event.target.matches('input, textarea, select'))) return;
      if (event.key === 'Backspace') { event.preventDefault(); setSelected((ids) => ids.slice(0, -1)); return; }
      if (!/^[a-z]$/i.test(event.key)) return;
      const candidate = hand.find((letter) => !selected.includes(letter.id) && (letter.letter === event.key.toUpperCase() || letter.wildcard));
      if (candidate) setSelected((ids) => [...ids, candidate.id]);
    };
    window.addEventListener('keydown', keyboard); return () => window.removeEventListener('keydown', keyboard);
  }, [hand, selected, state.phase]);

  useEffect(() => {
    if (props.preferences.quality !== 'auto') return;
    let frames = 0; let animation = 0; const began = performance.now();
    const sample = (now: number) => {
      frames += 1;
      if (now - began >= 1800) {
        const fps = frames * 1000 / (now - began);
        const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
        setAutomaticQuality(fps < 48 || memory <= 4 ? 'performance' : 'balanced');
      } else animation = requestAnimationFrame(sample);
    };
    animation = requestAnimationFrame(sample); return () => cancelAnimationFrame(animation);
  }, [props.preferences.quality]);

  useEffect(() => {
    const fate = [...state.events].reverse().find((item) => item.kind === 'fate');
    if (fate && fate.id !== lastFate.current) { lastFate.current = fate.id; setFateOpen(true); }
  }, [state.events]);

  const intent = useCallback(<T extends GameIntent,>(value: Omit<T, 'id' | 'revision' | 'playerId'>) => {
    dispatch({ ...value, id: makeId(), revision: state.revision, playerId: active.id } as T);
  }, [active.id, dispatch, state.revision]);
  const toggleLetter = (letter: LetterTile) => {
    if (!canAct) return;
    if (focusMode) setSelected((ids) => ids.includes(letter.id) ? ids.filter((id) => id !== letter.id) : ids.length < 3 ? [...ids, letter.id] : ids);
    else setSelected((ids) => ids.includes(letter.id) ? ids.filter((id) => id !== letter.id) : [...ids, letter.id]);
  };
  const selectTile = useCallback((id: TileId) => {
    if (!canAct) return;
    if (state.phase === 'move' && legal.includes(id)) {
      const tile = state.board.tiles[id]!;
      if (tile.ownerId && tile.ownerId !== active.id) setAttackTile(id); else intent<Extract<GameIntent, { type: 'move' }>>({ type: 'move', tileId: id });
    } else if (state.phase === 'word') setTarget(id);
  }, [active.id, canAct, intent, legal, state.board.tiles, state.phase]);
  useEffect(() => {
    const moveWithKeyboard = (event: KeyboardEvent) => {
      if (!canAct || state.phase !== 'move' || (event.target instanceof HTMLElement && event.target.matches('input, textarea, select, button'))) return;
      const directions: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      const direction = directions[event.key];
      if (!direction) return;
      const [x, y] = active.position.split(',').map(Number);
      const destination = `${x! + direction[0]},${y! + direction[1]}` as TileId;
      if (legal.includes(destination)) { event.preventDefault(); selectTile(destination); }
    };
    window.addEventListener('keydown', moveWithKeyboard);
    return () => window.removeEventListener('keydown', moveWithKeyboard);
  }, [active.position, canAct, legal, selectTile, state.phase]);
  const applySuggestion = (suggestion: string) => {
    const ids: string[] = []; const available = [...hand];
    for (const char of suggestion.toUpperCase()) { const index = available.findIndex((letter) => letter.letter === char || letter.wildcard); if (index >= 0) ids.push(available.splice(index, 1)[0]!.id); }
    setSelected(ids); if (!pitch) setPitch(`Let ${suggestion.toUpperCase()} reshape this tile in a fair, tactical way.`);
  };
  const submitWord = () => {
    if (!validation?.valid) return;
    intent<Extract<GameIntent, { type: 'proposeWord' }>>({ type: 'proposeWord', proposal: { word, pitch, targetTileIds: [target], selectedLetterIds: selected } });
  };

  const latestEvent = state.events.at(-1);
  return <main className={`game-screen phase-${state.phase}`}>
    <BoardScene state={state} selectedTarget={state.phase === 'word' ? target : undefined} onTileSelect={selectTile} quality={props.preferences.quality === 'auto' ? automaticQuality : props.preferences.quality} reducedMotion={props.preferences.reducedMotion} reducedIntensity={props.preferences.reducedIntensity} cameraCommand={cameraCommand} />
    <header className="game-topbar">
      <Logo compact />
      <div className="turn-indicator"><i style={{ background: active.color }}>{active.symbol}</i><span><small>Round {state.round} • Turn {state.turnIndex + 1}/{state.players.length}</small><strong>{active.name} <em>{phaseLabel(state)}</em></strong></span></div>
      <div className="top-actions"><span className="network-pill"><i /> {props.networkLabel ?? 'Local authority'}</span><button className="icon-button" onClick={props.onRules} aria-label="Open rules"><BookOpen size={19} /></button><button className="icon-button" onClick={props.onSettings} aria-label="Open settings"><Settings size={19} /></button><button className="icon-button" onClick={props.onExit} aria-label="Leave match"><LogOut size={18} /></button><button className="icon-button mobile-only" onClick={() => setRightOpen(!rightOpen)} aria-label="Open game panels"><Menu size={20} /></button></div>
    </header>

    {state.victoryThreat && <div className="threat-banner" style={{ '--threat': state.players.find((player) => player.id === state.victoryThreat!.playerId)?.color } as React.CSSProperties}><Flag size={18} /><strong>{state.players.find((player) => player.id === state.victoryThreat!.playerId)?.name} will win at their next turn</strong><span>Break control of one Rune Well.</span></div>}

    <aside className={`standings-panel ${leftOpen ? 'open' : ''}`}><button className="panel-tab mobile-only" onClick={() => setLeftOpen(!leftOpen)}>Standings</button><div className="panel-heading"><span>Dominion</span><small>Connected ground + Wells</small></div>
      <div className="standings-list">{[...state.players].sort((a, b) => playerTerritory(state, b) - playerTerritory(state, a)).map((player) => <div className={`standing ${player.id === active.id ? 'active' : ''}`} key={player.id}><i style={{ background: player.color }}>{player.symbol}</i><div><strong>{player.name}</strong><small>{playerTerritory(state, player)} tiles • {controlledWells(state, player.id)} wells</small></div><span>{player.kind === 'bot' ? <Bot size={15} /> : <Hand size={15} />}</span></div>)}</div>
      <div className="well-meter"><small>Rune Wells</small><div>{state.board.runeTileIds.map((id, index) => { const owner = state.players.find((player) => player.id === state.board.tiles[id]?.ownerId); return <span key={id} style={{ '--well': owner?.color ?? '#67645e' } as React.CSSProperties} title={`Well ${index + 1}: ${owner?.name ?? 'Unclaimed'}`}>{index + 1}</span>; })}</div></div>
      <button className="panel-link" onClick={props.onGraveyard}><ScrollText size={17} /> Word Graveyard <b>{state.graveyard.length}</b></button>
    </aside>

    <aside className={`events-panel ${rightOpen ? 'open' : ''}`}><div className="panel-heading"><span>Living record</span><small>Revision {state.revision}</small></div><div className="event-list">{state.events.slice(-7).reverse().map((item) => <div className={`event ${item.kind}`} key={item.id}><i /> <p>{item.message}</p></div>)}</div>
      {state.activeEffects.length > 0 && <div className="active-contracts"><small>Active contracts</small>{state.activeEffects.map((effect) => <div key={effect.id}><Sparkles size={14} /><span><strong>{effect.word.toUpperCase()}</strong>{effect.primitive.type} • {effect.remainingRounds} round</span></div>)}</div>}
      <div className="mobile-panel-actions mobile-only"><button onClick={props.onRules}><BookOpen size={16} /> Rules Codex</button><button onClick={props.onSettings}><Settings size={16} /> Settings</button><button onClick={props.onExit}><LogOut size={16} /> Leave match</button></div>
    </aside>

    <div className="camera-controls" aria-label="Camera controls"><button onClick={() => setCameraCommand({ kind: 'focus', nonce: Date.now() })} title="Focus active player"><LocateFixed size={18} /></button><button onClick={() => setCameraCommand({ kind: 'reset', nonce: Date.now() })} title="Reset camera"><RotateCcw size={18} /></button><span>Drag orbit • right-drag pan • wheel zoom</span></div>

    <section className="action-dock" aria-label="Current turn actions">
      {!canAct ? <div className="waiting-turn"><Eye size={19} /><span><strong>Watching {active.name}</strong> Your hand remains private.</span></div> : state.phase === 'move' ? <div className="move-actions"><div className="phase-copy"><span className="phase-number">01</span><div><small>CHOOSE YOUR ACTION</small><strong>{focusMode ? 'Exchange up to three letters' : `${legal.length} legal moves illuminated`}</strong></div></div><div className="move-buttons"><button className={!focusMode ? 'active' : ''} onClick={() => { setFocusMode(false); setSelected([]); }}><Crosshair size={18} /> Move</button><button className={focusMode ? 'active' : ''} onClick={() => { setFocusMode(true); setSelected([]); }}><Focus size={18} /> Focus</button>{focusMode && <button className="primary compact-action" disabled={!selected.length} onClick={() => intent<Extract<GameIntent, { type: 'focus' }>>({ type: 'focus', letterIds: selected })}>Exchange {selected.length} <ChevronRight size={17} /></button>}</div></div>
      : state.phase === 'word' ? <div className="word-actions"><div className="word-builder"><div className={`word-line ${validation && !validation.valid ? 'invalid' : ''}`}><span>{word || 'SPELL A WORD'}</span><button onClick={() => setSelected([])} aria-label="Clear word"><X size={17} /></button></div><div className="suggestions">{suggestions.map((item) => <button key={item} onClick={() => applySuggestion(item)}>{item.toUpperCase()}</button>)}</div></div><label className="pitch-field"><span>“I want it to…”</span><input value={pitch} maxLength={280} onChange={(event) => setPitch(event.target.value)} placeholder="Describe a fair fantasy for the selected tile" /></label><div className="word-buttons"><div className="target-button" aria-label={`Selected target ${target}`}><Target size={17} /><span><small>Target</small>{target}</span></div><button className="primary" disabled={!validation?.valid || pitch.trim().length < 5} onClick={submitWord}>Ask the Host <Sparkles size={17} /></button><button className="icon-button" onClick={() => intent<Extract<GameIntent, { type: 'endTurn' }>>({ type: 'endTurn' })} title="End turn without casting"><SkipForward size={19} /></button></div>{validation && !validation.valid && <p className="word-error">{validation.errors[0]}</p>}</div> : <div className="waiting-turn"><ScrollText size={19} /><span><strong>The Host is writing terms.</strong> The board remains fully movable while you review.</span></div>}
      <div className="hand-strip" aria-label={`${active.name}'s private letter hand`}>{hand.map((letter) => <button key={letter.id} className={selected.includes(letter.id) ? 'selected' : ''} onClick={() => toggleLetter(letter)}><span>{letter.wildcard ? '✦' : letter.letter}</span><small>{letter.wildcard ? 'wild' : 'ink'}</small></button>)}<div className="hand-count"><strong>{hand.length}</strong><small>/ 12</small></div></div>
    </section>

    {attackTile && <Modal title="Prepare the clash" eyebrow="Secret sacrifice" onClose={() => setAttackTile(undefined)} className="combat-prep"><div className="combatants"><div><i style={{ background: active.color }}>{active.symbol}</i><strong>{active.name}</strong><small>Attacker</small></div><Swords size={27} /><div><i style={{ background: state.players.find((player) => player.id === state.board.tiles[attackTile]?.ownerId)?.color }}>{state.players.find((player) => player.id === state.board.tiles[attackTile]?.ownerId)?.symbol}</i><strong>{state.players.find((player) => player.id === state.board.tiles[attackTile]?.ownerId)?.name}</strong><small>Defender • ties win</small></div></div><p>Sacrifice one selected letter for +1, or roll without paying. Adjacency is capped at +2.</p><div className="sacrifice-row">{hand.map((letter) => <button key={letter.id} onClick={() => { intent<Extract<GameIntent, { type: 'move' }>>({ type: 'move', tileId: attackTile, sacrificeLetterId: letter.id }); setAttackTile(undefined); setCombatOpen(true); }}>{letter.letter}</button>)}</div><div className="dialog-actions"><button className="secondary" onClick={() => setAttackTile(undefined)}>Cancel</button><button className="primary" onClick={() => { intent<Extract<GameIntent, { type: 'move' }>>({ type: 'move', tileId: attackTile }); setAttackTile(undefined); setCombatOpen(true); }}><Dices size={18} /> Roll without sacrifice</button></div></Modal>}
    {combatOpen && state.lastCombat && <div className="combat-result" role="status"><button onClick={() => setCombatOpen(false)}><X size={17} /></button><div><span>{state.lastCombat.attackerRoll}<small>+{state.lastCombat.attackerBonus}</small></span><Swords /><span>{state.lastCombat.defenderRoll}<small>+{state.lastCombat.defenderBonus}</small></span></div><strong>{state.lastCombat.outcome === 'attacker' ? 'Territory captured' : state.lastCombat.outcome === 'shield-break' ? 'Shield shattered' : 'Defender holds'}</strong></div>}
    {state.pendingContract && <ContractPanel state={state} contract={state.pendingContract} onAccept={() => intent<Extract<GameIntent, { type: 'acceptContract' }>>({ type: 'acceptContract' })} onWithdraw={() => intent<Extract<GameIntent, { type: 'withdrawContract' }>>({ type: 'withdrawContract' })} onRules={props.onRules} onChange={props.onContractChange} />}
    {handoff && state.mode === 'pass' && <div className="handoff-screen"><div><i style={{ background: active.color }}>{active.symbol}</i><p className="eyebrow">Pass the device</p><h2>{active.name}, take the board.</h2><p>The previous hand is hidden. Confirm when only the active player can see the screen.</p><button className="primary" onClick={() => setHandoff(false)}><Eye size={18} /> Reveal my hand</button></div></div>}
    {fateOpen && <div className="fate-overlay"><div className="fate-wheel"><div>{state.events.at(-1)?.message.includes('Calamity') ? 'CALAMITY' : 'FORTUNE'}</div><span>✦</span></div><div><p className="eyebrow">The living wheel has spoken</p><h2>{[...state.events].reverse().find((item) => item.kind === 'fate')?.message}</h2><button className="primary" onClick={() => setFateOpen(false)}>Return to the board</button></div></div>}
    {state.mode === 'tutorial' && <TutorialGuide state={state} />}
    {latestEvent && <div className="sr-only" aria-live="polite">{latestEvent.message}</div>}
  </main>;
}

function ContractPanel({ state, contract, onAccept, onWithdraw, onRules, onChange }: { state: GameState; contract: WordContract; onAccept: () => void; onWithdraw: () => void; onRules: () => void; onChange: (contract: WordContract) => void }) {
  const active = state.players[state.turnIndex]!; const humanHost = state.hostMode === 'human';
  const adjust = (kind: 'shorter' | 'smaller') => {
    const primitives = contract.primitives.map((primitive) => kind === 'shorter' ? { ...primitive, duration: Math.max(1, primitive.duration - 1) } : { ...primitive, targetTileIds: primitive.targetTileIds.slice(0, Math.max(1, primitive.targetTileIds.length - 1)) });
    const power = calculatePower(primitives, contract.tier);
    onChange({ ...contract, primitives, targetTileIds: [...new Set(primitives.flatMap((primitive) => primitive.targetTileIds))], duration: Math.max(...primitives.map((primitive) => primitive.duration)), power, source: 'human', changes: [...contract.changes, kind === 'shorter' ? 'Human Host reduced the duration before acceptance.' : 'Human Host narrowed the target area before acceptance.'] });
  };
  return <div className="contract-sheet" role="dialog" aria-modal="true" aria-labelledby="contract-title"><header><div><p className="eyebrow">{contract.source === 'provider' ? 'External host • engine validated' : contract.source === 'human' ? 'Human host ruling' : 'Offline Referee • deterministic'}</p><h2 id="contract-title">The <em>{contract.word.toUpperCase()}</em> Contract</h2></div><span className={`tier ${contract.tier}`}>{contract.tier}</span></header><div className="contract-body"><section><small>ORIGINAL REQUEST</small><p>“{contract.originalRequest}”</p></section><section className="approved"><small>APPROVED VERSION</small><p>{contract.approvedEffect}</p><div className="target-coordinates"><Target size={15} /> {contract.targetTileIds.join(' · ')}</div></section><div className="contract-columns"><section><small>WHAT CHANGED</small><ul>{contract.changes.map((change) => <li key={change}>{change}</li>)}</ul></section><section><small>WHY</small><ul>{contract.why.map((why) => <li key={why}>{why}</li>)}</ul></section></div><section className="counterplay"><Shield size={16} /><span><strong>Counterplay</strong>{contract.counterplay.join(' ')}</span></section>{humanHost && <section className="host-tools"><small>HUMAN HOST TOOLS • TRUST MODE</small><div><button onClick={() => adjust('smaller')}><Minus size={15} /> Narrow area</button><button onClick={() => adjust('shorter')}><ListRestart size={15} /> Shorten</button></div></section>}</div><footer><button className="text-button" onClick={onRules}><HelpCircle size={16} /> View limiting rule</button><div><button className="secondary" onClick={onWithdraw}>Revise / withdraw</button><button className="primary" disabled={!contract.power.legal} onClick={onAccept}><Check size={18} /> Accept & cast</button></div></footer><div className="contract-seal" style={{ '--seal': active.color } as React.CSSProperties}>{active.symbol}</div></div>;
}

function TutorialGuide({ state }: { state: GameState }) {
  let step = 1; let title = 'Claim your first tile'; let body = 'Drag to orbit the board, then select any mint-lit orthogonal tile. Your spirit will land exactly at its center.';
  if (state.phase === 'word' && state.graveyard.length === 0) { step = 2; title = 'Write a word'; body = 'Tap letters or type. Choose a target, describe what the word should do, and ask the Host. You may skip if your hand needs time.'; }
  if (state.phase === 'contract') { step = 3; title = 'Read the bargain'; body = 'Compare your fantasy with the executable version. Every downgrade is explicit. Accept spends letters; revise does not.'; }
  if (state.graveyard.length > 0) { step = 4; title = 'The word is now law'; body = 'Inspect its exact marker on the 3D board, then end your turn. Three Rune Wells held until your next turn wins.'; }
  return <div className="tutorial-guide"><span>{step}/4</span><div><strong>{title}</strong><p>{body}</p></div></div>;
}
