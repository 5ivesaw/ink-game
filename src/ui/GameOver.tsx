import type { CSSProperties } from 'react';
import { ArrowLeft, RefreshCw, Trophy } from 'lucide-react';
import type { GameState } from '../engine';
import { controlledWells, dominionScores } from '../engine';
import { Logo } from './Screens';

export default function GameOver({ state, onRematch, onNewSeed, onExit }: { state: GameState; onRematch: () => void; onNewSeed: () => void; onExit: () => void }) {
  const winner = state.players.find((player) => player.id === state.result?.winnerId) ?? state.players[0]!;
  const scores = state.result?.scores ?? dominionScores(state);
  return <main className="gameover-screen">
    <header className="setup-header"><Logo compact /><span>THE ARCHIVE IS SEALED</span></header>
    <section className="gameover-layout">
      <div className="winner-card" style={{ '--winner': winner.color } as CSSProperties}>
        <Trophy size={34} /><p className="eyebrow">{state.result?.reason === 'rune-wells' ? 'Rune ascendant' : 'Dominion at Round 18'}</p>
        <h1>{winner.name}</h1><p>rewrote the realm.</p><div className="winner-score"><strong>{scores[winner.id]}</strong><span>Dominion<br />points</span></div>
      </div>
      <div className="final-ledger"><h2>Final ledger</h2>
        {[...state.players].sort((a, b) => scores[b.id]! - scores[a.id]!).map((player, index) => <div className="result-row" key={player.id}><span>{index + 1}</span><i style={{ background: player.color }}>{player.symbol}</i><div><strong>{player.name}</strong><small>{player.acceptedWords.length} words • longest {player.longestWord.toUpperCase() || '—'} • {controlledWells(state, player.id)} wells</small></div><b>{scores[player.id]}</b></div>)}
        <div className="match-highlights"><div><small>Most influential word</small><strong>{state.result?.mostInfluentialWord?.toUpperCase() || 'UNWRITTEN'}</strong></div><div><small>Largest connected empire</small><strong>{state.players.find((player) => player.id === state.result?.largestEmpireId)?.name ?? winner.name}</strong></div><div><small>Seed</small><strong>{state.seed}</strong></div></div>
        <div className="gameover-actions"><button className="primary" onClick={onRematch}><RefreshCw size={18} /> Same-seed rematch</button><button className="secondary" onClick={onNewSeed}>New realm</button><button className="text-button" onClick={onExit}><ArrowLeft size={17} /> Title</button></div>
      </div>
    </section>
  </main>;
}
