import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameIntent, GameState, MatchConfig, WordContract } from './engine';
import { chooseBotIntent, createGame, loadDictionary, reduceGameIntent } from './engine';
import { audio } from './audio/audio';
import { enrichContractWithProvider } from './ai/provider';
import { forgetProviderCredential, hasProviderCredential } from './ai/credentials';
import { loadPreferences, savePreferences, type Preferences } from './preferences';
import type { OnlineSession, RoomSnapshot } from './net/firebaseRoom';
import { LobbyScreen, OnlineScreen, SetupScreen, TitleScreen } from './ui/Screens';
import GameScreen from './ui/GameScreen';
import GameOver from './ui/GameOver';
import { GraveyardPanel, RulesCodex, SettingsPanel } from './ui/Overlays';

type Screen = 'title' | 'setup-solo' | 'setup-pass' | 'setup-tutorial' | 'online' | 'lobby' | 'game';

const screenHash: Record<Screen, string> = { title: '#/', 'setup-solo': '#/solo', 'setup-pass': '#/pass', 'setup-tutorial': '#/tutorial', online: '#/online', lobby: '#/room', game: '#/game' };

export default function App() {
  const [screen, setScreenState] = useState<Screen>(() => location.hash.startsWith('#/online') || location.hash.startsWith('#/join/') ? 'online' : location.hash === '#/solo' ? 'setup-solo' : location.hash === '#/pass' ? 'setup-pass' : location.hash === '#/tutorial' ? 'setup-tutorial' : 'title');
  const [game, setGame] = useState<GameState>(); const gameRef = useRef<GameState>(); const [lastConfig, setLastConfig] = useState<MatchConfig>();
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences); const [overlay, setOverlay] = useState<'rules' | 'settings' | 'graveyard'>(); const [error, setError] = useState('');
  const [onlineSession, setOnlineSession] = useState<OnlineSession>(); const [room, setRoom] = useState<RoomSnapshot>();
  const roomRef = useRef<RoomSnapshot>();

  const setScreen = useCallback((next: Screen) => { setScreenState(next); history.replaceState(null, '', screenHash[next]); window.scrollTo(0, 0); }, []);
  useEffect(() => { gameRef.current = game; }, [game]);
  useEffect(() => {
    if (screen === 'title') return;
    const run = () => { void loadDictionary(); };
    const idleWindow = window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (idleWindow.requestIdleCallback) {
      const id = idleWindow.requestIdleCallback(run, { timeout: 1800 });
      return () => idleWindow.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(run, 350);
    return () => window.clearTimeout(id);
  }, [screen]);
  useEffect(() => { roomRef.current = room; }, [room]);
  useEffect(() => { savePreferences(preferences); audio.applyPreferences(preferences.audio); document.documentElement.dataset.contrast = preferences.highContrast ? 'high' : 'normal'; document.documentElement.dataset.motion = preferences.reducedMotion ? 'reduced' : 'full'; document.documentElement.dataset.intensity = preferences.reducedIntensity ? 'reduced' : 'full'; }, [preferences]);

  useEffect(() => {
    if (!game?.events.length) return;
    const item = game.events.at(-1)!;
    const sounds = { claim: 'claim', fortify: 'fortify', combat: 'combat', word: 'contract', effect: 'accept', world: 'world', fate: 'rune', threat: 'threat', victory: 'victory', move: 'select', system: 'select' } as const;
    audio.play(sounds[item.kind]); audio.setTension(game.victoryThreat ? 1 : Math.min(0.8, game.round / 18));
  }, [game?.events, game?.round, game?.victoryThreat]);

  const start = useCallback((config: MatchConfig) => {
    const next = createGame(config); setGame(next); setLastConfig(config); setScreen('game'); audio.init();
  }, [setScreen]);

  const commit = useCallback((next: GameState) => {
    setGame(next); gameRef.current = next;
    if (onlineSession?.isHost) void onlineSession.service.commitState(onlineSession, next).catch((reason) => setError(reason instanceof Error ? reason.message : 'Room synchronization failed.'));
  }, [onlineSession]);

  const dispatch = useCallback((intent: GameIntent) => {
    const current = gameRef.current; if (!current) return;
    if (onlineSession && !onlineSession.isHost) { void onlineSession.service.submitIntent(onlineSession, intent).catch((reason) => setError(reason instanceof Error ? reason.message : 'Intent submission failed.')); return; }
    const result = reduceGameIntent(current, intent);
    if (result.error) { setError(result.error); audio.play('invalid'); return; }
    commit(result.state);
  }, [commit, onlineSession]);

  useEffect(() => {
    if (!game || game.phase === 'gameover' || game.players[game.turnIndex]?.kind !== 'bot') return;
    if (onlineSession && !onlineSession.isHost) return;
    const timer = window.setTimeout(() => { const current = gameRef.current; if (!current) return; const intent = chooseBotIntent(current); if (intent) dispatch(intent); }, preferences.reducedMotion ? 180 : 620);
    return () => window.clearTimeout(timer);
  }, [dispatch, game, onlineSession, preferences.reducedMotion]);

  useEffect(() => {
    const contract = game?.pendingContract;
    if (!contract || contract.source !== 'fallback' || game?.hostMode !== 'provider' || !hasProviderCredential()) return;
    let cancelled = false;
    void enrichContractWithProvider(contract).then((enriched) => {
      if (cancelled) return;
      setGame((current) => current?.pendingContract?.contractId === enriched.contractId && current.revision === enriched.boardRevision ? { ...current, pendingContract: enriched } : current);
    }).catch(() => { /* The visible fallback contract remains authoritative. */ });
    return () => { cancelled = true; };
  }, [game?.hostMode, game?.pendingContract]);

  useEffect(() => {
    if (!onlineSession) return;
    const unsubscribe = onlineSession.service.listenRoom(onlineSession.code, (snapshot) => {
      if (!snapshot) { setError('The room ended or expired.'); setRoom(undefined); setOnlineSession(undefined); setScreen('online'); return; }
      setRoom(snapshot);
      if (snapshot.canonical && (!gameRef.current || snapshot.canonical.revision > gameRef.current.revision || !onlineSession.isHost)) {
        setGame(snapshot.canonical); gameRef.current = snapshot.canonical; setScreen('game');
      } else if (snapshot.status === 'lobby') setScreen('lobby');
    });
    return unsubscribe;
  }, [onlineSession, setScreen]);

  useEffect(() => {
    if (!onlineSession?.isHost) return;
    const unsubscribe = onlineSession.service.listenIntents(onlineSession, (intent, path) => {
      const current = gameRef.current; const liveRoom = roomRef.current; if (!current || !liveRoom) return;
      const uid = path.split('/')[0]!; const member = liveRoom.members[uid];
      if (!member || current.players[member.seat]?.id !== intent.playerId) { void onlineSession.service.acknowledgeIntent(onlineSession, path); return; }
      const result = reduceGameIntent(current, intent);
      if (!result.error) commit(result.state);
      void onlineSession.service.acknowledgeIntent(onlineSession, path);
    });
    return unsubscribe;
  }, [commit, onlineSession]);

  const handleOnlineSession = (session: OnlineSession) => { setOnlineSession(session); setScreen('lobby'); };
  const startOnline = async () => {
    if (!onlineSession || !room || !onlineSession.isHost) return;
    const members = Object.values(room.members).sort((a, b) => a.seat - b.seat);
    const config: MatchConfig = { mode: 'online', playerCount: members.length, humanCount: members.length, difficulty: 'normal', hostMode: room.hostMode, seed: Math.random().toString(36).slice(2, 10).toUpperCase(), names: members.map((member) => member.name) };
    const next = createGame(config); setLastConfig(config); setGame(next); gameRef.current = next;
    try { await onlineSession.service.startMatch(onlineSession, next); setScreen('game'); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not start the room.'); }
  };
  const exitToTitle = () => {
    if (onlineSession) { if (onlineSession.isHost) void onlineSession.service.endRoom(onlineSession); onlineSession.service.dispose(); }
    setOnlineSession(undefined); setRoom(undefined); setGame(undefined); forgetProviderCredential(); setScreen('title');
  };
  const changeContract = (contract: WordContract) => setGame((current) => current?.pendingContract?.contractId === contract.contractId ? { ...current, pendingContract: contract } : current);

  let content;
  if (screen === 'title') content = <TitleScreen onChoose={(mode) => setScreen(mode === 'solo' ? 'setup-solo' : mode === 'pass' ? 'setup-pass' : mode === 'tutorial' ? 'setup-tutorial' : 'online')} onRules={() => setOverlay('rules')} />;
  else if (screen.startsWith('setup-')) content = <SetupScreen mode={screen === 'setup-pass' ? 'pass' : screen === 'setup-tutorial' ? 'tutorial' : 'solo'} onBack={() => setScreen('title')} onStart={start} />;
  else if (screen === 'online') content = <OnlineScreen onBack={() => setScreen('title')} onSession={handleOnlineSession} />;
  else if (screen === 'lobby' && onlineSession && room) content = <LobbyScreen session={onlineSession} room={room} onBack={exitToTitle} onStart={() => void startOnline()} />;
  else if (game?.phase === 'gameover') content = <GameOver state={game} onRematch={() => lastConfig && start(lastConfig)} onNewSeed={() => lastConfig && start({ ...lastConfig, seed: Math.random().toString(36).slice(2, 10).toUpperCase() })} onExit={exitToTitle} />;
  else if (game) content = <GameScreen state={game} preferences={preferences} dispatch={dispatch} onRules={() => setOverlay('rules')} onSettings={() => setOverlay('settings')} onGraveyard={() => setOverlay('graveyard')} onExit={exitToTitle} onContractChange={changeContract} onlineSeat={onlineSession?.seat} networkLabel={onlineSession ? (onlineSession.isHost ? 'Authoritative host' : 'Room synchronized') : undefined} />;
  else content = <TitleScreen onChoose={() => setScreen('title')} onRules={() => setOverlay('rules')} />;

  return <>{content}{overlay === 'rules' && <RulesCodex onClose={() => setOverlay(undefined)} state={game} />}{overlay === 'settings' && <SettingsPanel preferences={preferences} onChange={setPreferences} onClose={() => setOverlay(undefined)} />}{overlay === 'graveyard' && game && <GraveyardPanel state={game} onClose={() => setOverlay(undefined)} />}{error && <div className="error-toast" role="alert"><span>{error}</span><button onClick={() => setError('')}>Dismiss</button></div>}</>;
}
