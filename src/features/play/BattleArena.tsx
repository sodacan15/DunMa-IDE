import { Crosshair, Trophy } from 'lucide-react';
import type { BattleEvent } from '../../core';
import { PlayButton } from './PlayButton';

export type ArenaUnit = { id: string; name: string; label: string; team: string; teamIndex: 0 | 1; stats: Record<string, number>; startingVital: number; alive: boolean };

// Stylized stand-ins, not inferred language types: appearance never affects combat.
export function CombatSprite({ name }: { name: string }) {
  const caster = /mage|wizard|healer|cleric|shaman/i.test(name);
  const creature = /goblin|orc|slime|beast|wolf/i.test(name);
  return <svg className="combat-sprite" viewBox="0 0 80 92" aria-hidden="true">
    <ellipse className="sprite-shadow" cx="40" cy="85" rx="26" ry="5" />
    <path className="sprite-dark" d="M26 66h12v18H22v-7zm16 0h12l5 11v7H42z" />
    <path className="sprite-cloth" d={caster ? 'M27 39h26l9 35H18z' : 'M26 38h28l6 29H20z'} />
    <path className="sprite-trim" d="M26 56h28v7H26z" />
    <path className="sprite-skin" d={creature ? 'M23 17l-8-5 3 17 8 4h28l8-4 3-17-8 5z' : 'M25 15h30v21l-8 7H33l-8-7z'} />
    <path className="sprite-armor" d={caster ? 'M21 18L39 2l20 16z' : creature ? 'M25 15l7-8 20 2 6 10-13-5-12 7z' : 'M22 24V14l10-8h17l10 8v17h-8V19H30v12h-8z'} />
    <path className="sprite-dark" d="M31 25h5v5h-5zm14 0h5v5h-5z" />
    <path className="sprite-skin" d="M19 41h9v19h-9zm34 0h9v19h-9z" />
    {caster ? <><path className="sprite-dark" d="M65 23h4v54h-4z" /><path className="sprite-magic" d="m67 13 8 9-8 9-8-9z" /></> : <><path className="sprite-metal" d="m64 15 7 8-3 34h-6z" /><path className="sprite-trim" d="M57 52h16v5H57z" /><path className="sprite-dark" d="M63 57h5v12h-5z" /><path className="sprite-armor" d="m11 44 15 3v18l-8 7-8-7z" /></>}
  </svg>;
}

export function BattleArena({ units, vital, actorId, targetId, events, turn, finished, onTarget, canTarget }: {
  units: ArenaUnit[]; vital: string; actorId?: string; targetId: string; events: BattleEvent[]; turn: number; finished: string;
  onTarget: (id: string) => void; canTarget: boolean;
}) {
  const latest = events.filter(event => event.turn === turn);
  const move = latest.find(event => event.kind === 'action');
  return <section className="game-arena" aria-label="Battle arena">
    <div className="arena-caption"><span>{finished ? 'MATCH COMPLETE' : turn ? 'LIVE BATTLE' : 'BATTLE READY'}</span><span>TURN {String(turn).padStart(2, '0')}</span></div>
    <div className="arena-stage">
      {[0, 1].map(team => <div className={`arena-squad team-${team}`} key={team}>
        <h3>{units.find(unit => unit.teamIndex === team)?.team}</h3>
        <div className="arena-formation">{units.filter(unit => unit.teamIndex === team).map(unit => {
          const changes = latest.filter(event => event.target === unit.label && event.stat === vital && event.before !== undefined && event.after !== undefined);
          const netDelta = changes.reduce((total, event) => total + ((event.after ?? 0) - (event.before ?? 0)), 0);
          const healed = changes.reduce((total, event) => total + Math.max(0, (event.after ?? 0) - (event.before ?? 0)), 0);
          const damaged = changes.reduce((total, event) => total + Math.max(0, (event.before ?? 0) - (event.after ?? 0)), 0);
          const selectable = canTarget && team === 1 && unit.alive;
          return <PlayButton key={unit.id} className={`arena-fighter ${unit.alive ? '' : 'defeated'} ${unit.id === actorId ? 'acting' : ''} ${unit.id === targetId && canTarget ? 'selected' : ''}`}
            disabled={!selectable} onClick={() => onTarget(unit.id)} aria-pressed={selectable && unit.id === targetId} aria-label={`${unit.label}, ${unit.stats[vital]} ${vital}${selectable ? ', select arena target' : ''}`}>
            <span className="fighter-name">{unit.name}</span>
            <span className="fighter-health"><meter min={0} max={Math.max(unit.startingVital, unit.stats[vital] ?? 0, 1)} value={Math.max(0, unit.stats[vital] ?? 0)} />{unit.stats[vital]} {vital.toUpperCase()}</span>
            <span key={turn} className={`fighter-body ${move?.source === unit.label ? 'attacking' : ''} ${changes.some(event => (event.after ?? 0) < (event.before ?? 0)) ? 'hit' : ''}`}><CombatSprite name={unit.name} />
              <span className="damage-stack">{changes.length > 0 && (
                <span
                  key={`${turn}-${netDelta}-${changes.length}`}
                  className={`damage-number ${netDelta > 0 ? 'heal' : netDelta < 0 ? '' : 'neutral'}`}
                  title={`${changes.length} ${vital} change${changes.length === 1 ? '' : 's'} this turn: +${healed} healed, -${damaged} damaged`}
                >
                  {netDelta > 0 ? '+' : netDelta < 0 ? '-' : '\u00B1'}{Math.abs(netDelta)}
                  {changes.length > 1 && <small>&times;{changes.length}</small>}
                </span>
              )}</span>
            </span>
            <span className="fighter-state">{!unit.alive ? 'DEFEATED' : unit.id === targetId && canTarget ? <><Crosshair size={11} /> TARGET</> : unit.id === actorId ? 'ACTIVE TURN' : 'READY'}</span>
          </PlayButton>;
        })}</div>
      </div>)}
      <div className="arena-center"><span>VS</span></div>
      {finished && <div className="arena-victory" role="status"><Trophy size={25} /><strong>{finished}</strong></div>}
    </div>
    <div className="arena-announcement" key={events.length} aria-live="polite"><span>{move ? move.label : 'Combatants ready'}</span><small>{latest.filter(event => event.kind === 'passive').length ? `${latest.filter(event => event.kind === 'passive').length} passive events` : move?.description ?? 'Round 1'}</small></div>
  </section>;
}
