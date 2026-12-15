import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Activity, ArrowUpRight, Bolt, Shield, Swords } from 'lucide-react';
import {
  parseDunMa,
  recipientText,
  type AbilityDecl,
  type Condition,
  type Effect,
  type Expr,
  type PassiveDecl,
  type UnitDecl,
} from '../../core';
import { entityRuleKey } from '../../core/ruleKeys';

type EntityProfile =
  | { id: string; kind: 'unit'; unit: UnitDecl }
  | { id: string; kind: 'passive'; unit: UnitDecl; mechanic: PassiveDecl }
  | { id: string; kind: 'ability'; unit: UnitDecl; mechanic: AbilityDecl };

const kindLabel: Record<EntityProfile['kind'], string> = {
  unit: 'Unit',
  passive: 'Passive',
  ability: 'Ability',
};

function createProfiles(source: string) {
  const program = parseDunMa(source);
  const profiles: EntityProfile[] = [];

  for (const unit of program.units) {
    const unitId = `${unit.name}:${unit.line}:${unit.column}`;
    profiles.push({ id: `unit:${unitId}`, kind: 'unit', unit });
    for (const passive of unit.passives) {
      profiles.push({
        id: `passive:${unitId}:${passive.name}:${passive.line}:${passive.column}`,
        kind: 'passive',
        unit,
        mechanic: passive,
      });
    }
    for (const ability of unit.abilities) {
      profiles.push({
        id: `ability:${unitId}:${ability.name}:${ability.line}:${ability.column}`,
        kind: 'ability',
        unit,
        mechanic: ability,
      });
    }
  }

  return { program, profiles };
}

function formatExpr(expr: Expr): string {
  switch (expr.type) {
    case 'number':
      return expr.raw;
    case 'reference':
      return `${expr.who}.${expr.stat}`;
    case 'unary':
      return `-${formatExpr(expr.value)}`;
    case 'binary':
      return `(${formatExpr(expr.left)} ${expr.operator} ${formatExpr(expr.right)})`;
  }
}

function formatCondition(condition: Condition): string {
  switch (condition.type) {
    case 'compare':
      return `${formatExpr(condition.left)} ${condition.operator} ${formatExpr(condition.right)}`;
    case 'not':
      return `not (${formatCondition(condition.value)})`;
    case 'logic':
      return `(${formatCondition(condition.left)} ${condition.operator} ${formatCondition(condition.right)})`;
  }
}

function formatEffect(effect: Effect): string {
  if (effect.kind === 'modify') {
    const sign = effect.amount > 0 ? '+' : '';
    return `modify ${effect.stat} ${sign}${effect.amount} to ${recipientText(effect.who)}`;
  }
  return `${effect.kind} ${formatExpr(effect.amount)} to ${recipientText(effect.who)}`;
}

export function EntityExplorer({
  source,
  onJump,
  disabledRules = [],
  onToggleRule,
}: {
  source: string;
  onJump?: (line: number, column: number) => void;
  disabledRules?: string[];
  onToggleRule?: (key: string) => void;
}) {
  const { program, profiles } = useMemo(() => createProfiles(source), [source]);
  const [selectedId, setSelectedId] = useState('');
  useEffect(() => {
    if (!profiles.some((profile) => profile.id === selectedId)) {
      setSelectedId(profiles[0]?.id ?? '');
    }
  }, [profiles, selectedId]);

  const selected = profiles.find((profile) => profile.id === selectedId) ?? profiles[0];
  const maxByStat = useMemo(() => {
    const maxima = new Map<string, number>();
    for (const unit of program.units) {
      for (const stat of unit.stats) maxima.set(stat.name, Math.max(maxima.get(stat.name) ?? 0, stat.value));
    }
    return maxima;
  }, [program.units]);

  return (
    <div className="entity-explorer" data-testid="panel-entities">
      <div className="entity-toolbar">
        <div>
          <span className="entity-eyebrow">Source model</span>
          <h2 className="entity-panel-title">Entity profiles</h2>
        </div>
        <label className="entity-select-label">
          <span>Profile</span>
          <select
            aria-label="Choose an entity profile"
            data-testid="select-entity-profile"
            value={selected?.id ?? ''}
            disabled={!profiles.length}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {!profiles.length && <option value="">No entities found</option>}
            {program.units.map((unit) => {
              const unitId = `${unit.name}:${unit.line}:${unit.column}`;
              const unitProfile = profiles.find((profile) => profile.id === `unit:${unitId}`);
              return (
                <optgroup label={`${unit.name} · ${unit.stats.length} stats`} key={unitId}>
                  {unitProfile && <option value={unitProfile.id}>UNIT · {unit.name}</option>}
                  {unit.passives.map((passive) => {
                    const profile = profiles.find((item) => item.kind === 'passive' && item.unit === unit && item.mechanic === passive);
                    return profile ? <option key={profile.id} value={profile.id}>PASSIVE · {passive.name}</option> : null;
                  })}
                  {unit.abilities.map((ability) => {
                    const profile = profiles.find((item) => item.kind === 'ability' && item.unit === unit && item.mechanic === ability);
                    return profile ? <option key={profile.id} value={profile.id}>ABILITY · {ability.name}</option> : null;
                  })}
                </optgroup>
              );
            })}
          </select>
        </label>
      </div>

      {selected ? (
        selected.kind === 'unit' ? (
          <UnitProfile
            profile={selected}
            profiles={profiles}
            maxByStat={maxByStat}
            onSelect={setSelectedId}
            onJump={onJump}
            disabledRules={disabledRules}
            onToggleRule={onToggleRule}
          />
        ) : (
          <MechanicProfile
            profile={selected}
            onJump={onJump}
            disabled={disabledRules.includes(entityRuleKey(selected.unit.name, selected.kind, selected.mechanic.name))}
            onToggleRule={onToggleRule}
          />
        )
      ) : (
        <div className="entity-empty" data-testid="state-empty-entities">
          <div className="entity-empty-icon"><Activity size={18} /></div>
          <strong>No unit definitions yet</strong>
          <span>Declare a unit to build its profile from source.</span>
        </div>
      )}
    </div>
  );
}

function UnitProfile({
  profile,
  profiles,
  maxByStat,
  onSelect,
  onJump,
  disabledRules,
  onToggleRule,
}: {
  profile: Extract<EntityProfile, { kind: 'unit' }>;
  profiles: EntityProfile[];
  maxByStat: Map<string, number>;
  onSelect: (id: string) => void;
  onJump?: (line: number, column: number) => void;
  disabledRules: string[];
  onToggleRule?: (key: string) => void;
}) {
  const passives = profiles.filter((item): item is Extract<EntityProfile, { kind: 'passive' }> => item.kind === 'passive' && item.unit === profile.unit);
  const abilities = profiles.filter((item): item is Extract<EntityProfile, { kind: 'ability' }> => item.kind === 'ability' && item.unit === profile.unit);
  const unit = profile.unit;

  return (
    <div className="entity-profile" data-testid="entity-profile-unit">
      <div className="entity-hero entity-hero-unit">
        <div className="entity-hero-main">
          <span className="entity-kind-chip unit"><Shield size={12} /> UNIT / COMBATANT</span>
          <h3>{unit.name}</h3>
          <p>Source-defined combat profile</p>
        </div>
        <button className="entity-source-link" onClick={() => onJump?.(unit.line, unit.column)} type="button">
          <span>DEFINITION</span>
          <b>Ln {unit.line}</b>
          <ArrowUpRight size={13} />
        </button>
        <div className="entity-orbit entity-orbit-one" />
        <div className="entity-orbit entity-orbit-two" />
      </div>

      <section className="entity-section">
        <div className="entity-section-heading">
          <div><span className="entity-section-kicker">01</span><h4>Combat stats</h4></div>
          <span className="entity-section-meta">{unit.stats.length} properties</span>
        </div>
        {unit.stats.length ? (
          <div className="entity-stats-grid">
            {unit.stats.map((stat, index) => {
              const maximum = Math.max(1, maxByStat.get(stat.name) ?? stat.value);
              const percent = Math.max(5, Math.min(100, (stat.value / maximum) * 100));
              const tone = stat.name === 'hp' ? 'mint' : stat.name === 'atk' ? 'coral' : stat.name === 'def' ? 'blue' : 'violet';
              return (
                <article className={`entity-stat-card ${tone}`} key={`${stat.name}-${index}`}>
                  <div className="entity-stat-top"><span>{stat.name}</span><b>{stat.value}</b></div>
                  <div className="entity-stat-track"><span style={{ '--stat-fill': `${percent}%` } as CSSProperties} /></div>
                  <div className="entity-stat-foot"><span>BASE VALUE</span><span>{Math.round(percent)}%</span></div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="entity-inline-empty">No stats declared in this unit.</div>
        )}
      </section>

      <div className="entity-mechanic-summary">
        <button type="button" onClick={() => passives[0] && onSelect(passives[0].id)} disabled={!passives.length} className="entity-count-card passive">
          <span><Activity size={14} /> PASSIVES</span><b>{passives.length}</b><small>event reactions</small>
        </button>
        <button type="button" onClick={() => abilities[0] && onSelect(abilities[0].id)} disabled={!abilities.length} className="entity-count-card ability">
          <span><Bolt size={14} /> ABILITIES</span><b>{abilities.length}</b><small>turn actions</small>
        </button>
      </div>

      <section className="entity-section">
        <div className="entity-section-heading">
          <div><span className="entity-section-kicker">02</span><h4>Mechanic loadout</h4></div>
          <span className="entity-section-meta">Select a card to inspect</span>
        </div>
        {passives.length || abilities.length ? (
          <div className="entity-mechanic-grid">
            {passives.map((item) => (
              <MechanicCard
                key={item.id}
                profile={item}
                onSelect={onSelect}
                disabled={disabledRules.includes(entityRuleKey(unit.name, 'passive', item.mechanic.name))}
                onToggleRule={onToggleRule}
              />
            ))}
            {abilities.map((item) => (
              <MechanicCard
                key={item.id}
                profile={item}
                onSelect={onSelect}
                disabled={disabledRules.includes(entityRuleKey(unit.name, 'ability', item.mechanic.name))}
                onToggleRule={onToggleRule}
              />
            ))}
          </div>
        ) : (
          <div className="entity-inline-empty">No passives or abilities are attached to this unit.</div>
        )}
      </section>
    </div>
  );
}

function MechanicCard({
  profile,
  onSelect,
  disabled,
  onToggleRule,
}: {
  profile: Extract<EntityProfile, { kind: 'passive' | 'ability' }>;
  onSelect: (id: string) => void;
  disabled: boolean;
  onToggleRule?: (key: string) => void;
}) {
  const mechanic = profile.mechanic;
  const passive = profile.kind === 'passive' ? profile.mechanic : undefined;
  const ability = profile.kind === 'ability' ? profile.mechanic : undefined;
  const key = entityRuleKey(profile.unit.name, profile.kind, mechanic.name);
  return (
    <article className={`entity-mechanic-card ${profile.kind} ${disabled ? 'disabled' : ''}`} data-testid={`entity-card-${profile.kind}-${mechanic.name}`}>
      <button className="entity-mechanic-open" type="button" onClick={() => onSelect(profile.id)}>
        <span className="entity-mechanic-type">{kindLabel[profile.kind]} <ArrowUpRight size={12} /></span>
        <strong>{mechanic.name}</strong>
        <span className="entity-mechanic-trigger">
          {passive ? `ON ${passive.event.toUpperCase()}` : ability?.unlock ? `UNLOCK ${formatCondition(ability.unlock)}` : 'ALWAYS AVAILABLE'}
        </span>
        <span className="entity-mechanic-footer">
          <span>PRIORITY {mechanic.priority}</span>
          {passive?.limit ? <span>LIMIT {passive.limit}/TURN</span> : null}
        </span>
      </button>
      <button
        className={`entity-rule-toggle ${disabled ? 'off' : 'on'}`}
        type="button"
        role="switch"
        aria-checked={!disabled}
        aria-label={`${disabled ? 'Enable' : 'Disable'} ${mechanic.name}`}
        onClick={() => onToggleRule?.(key)}
        data-testid={`toggle-rule-${profile.kind}-${mechanic.name}`}
      >
        <span className="entity-switch-track"><span /></span>
        <span>{disabled ? 'OFF' : 'ON'}</span>
      </button>
    </article>
  );
}

function MechanicProfile({
  profile,
  onJump,
  disabled,
  onToggleRule,
}: {
  profile: Extract<EntityProfile, { kind: 'passive' | 'ability' }>;
  onJump?: (line: number, column: number) => void;
  disabled: boolean;
  onToggleRule?: (key: string) => void;
}) {
  const mechanic = profile.mechanic;
  const isPassive = profile.kind === 'passive';
  const passive = isPassive ? profile.mechanic as PassiveDecl : undefined;
  const ability = isPassive ? undefined : profile.mechanic as AbilityDecl;
  const line = mechanic.line;
  const column = mechanic.column;
  return (
    <div className="entity-profile" data-testid={`entity-profile-${profile.kind}`}>
      <div className={`entity-hero entity-hero-${profile.kind}`}>
        <div className="entity-hero-main">
          <span className={`entity-kind-chip ${profile.kind}`}>{isPassive ? <Activity size={12} /> : <Bolt size={12} />}{profile.kind.toUpperCase()} / MECHANIC</span>
          <h3>{mechanic.name}</h3>
          <p>Attached to <strong>{profile.unit.name}</strong></p>
        </div>
        <button
          className={`entity-profile-toggle ${disabled ? 'off' : 'on'}`}
          type="button"
          role="switch"
          aria-checked={!disabled}
          onClick={() => onToggleRule?.(entityRuleKey(profile.unit.name, profile.kind, mechanic.name))}
        >
          <span className="entity-switch-track"><span /></span>
          <span>{disabled ? 'MECHANIC OFF' : 'MECHANIC ON'}</span>
        </button>
        <button className="entity-source-link" onClick={() => onJump?.(line, column)} type="button">
          <span>DEFINITION</span>
          <b>Ln {line}</b>
          <ArrowUpRight size={13} />
        </button>
        <div className="entity-orbit entity-orbit-one" />
        <div className="entity-orbit entity-orbit-two" />
      </div>

      <div className="entity-mechanic-meta">
        <div className="entity-meta-card">
          <span>{isPassive ? 'TRIGGER EVENT' : 'ACTIVATION'}</span>
          <b>{passive ? `ON ${passive.event.toUpperCase()}` : 'TURN ACTION'}</b>
        </div>
        <div className="entity-meta-card">
          <span>PRIORITY</span>
          <b className="priority-value">{mechanic.priority.toString().padStart(2, '0')}</b>
        </div>
        {passive?.limit ? (
          <div className="entity-meta-card">
            <span>CHAIN GUARD</span>
            <b>{passive.limit} / TURN</b>
          </div>
        ) : null}
      </div>

      {passive?.when ? (
        <section className="entity-code-condition">
          <div className="entity-condition-heading"><span className="entity-section-kicker">WHEN</span><span>CONDITION GATE</span></div>
          <code>{formatCondition(passive.when)}</code>
        </section>
      ) : null}
      {ability?.unlock ? (
        <section className="entity-code-condition">
          <div className="entity-condition-heading"><span className="entity-section-kicker">UNLOCK</span><span>AVAILABILITY GATE</span></div>
          <code>{formatCondition(ability.unlock)}</code>
        </section>
      ) : null}

      <section className="entity-section">
        <div className="entity-section-heading">
          <div><span className="entity-section-kicker">FX</span><h4>Effects</h4></div>
          <span className="entity-section-meta">{mechanic.effects.length} operations</span>
        </div>
        {mechanic.effects.length ? (
          <div className="entity-effect-list">
            {mechanic.effects.map((effect, index) => (
              <article className={`entity-effect-row ${effect.kind}`} key={`${effect.kind}-${index}`}>
                <span className="entity-effect-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="entity-effect-kind">{effect.kind}</span>
                <code>{formatEffect(effect)}</code>
              </article>
            ))}
          </div>
        ) : (
          <div className="entity-inline-empty">No effects declared.</div>
        )}
      </section>

      <div className="entity-source-note">
        <Swords size={14} />
        <span>This mechanic resolves during <b>{isPassive ? 'event processing' : 'initiative order'}</b> in the selected battle.</span>
        <button type="button" onClick={() => onJump?.(line, column)}>Open source <ArrowUpRight size={12} /></button>
      </div>
    </div>
  );
}
