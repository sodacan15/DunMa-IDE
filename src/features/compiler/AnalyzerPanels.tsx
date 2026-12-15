/** Syntax (AST) and Semantic analyzer visualizers for the bottom dock. */
import { useMemo, useState } from "react";
import { AlertCircle, AlertTriangle, ChevronDown, ChevronRight, Info } from "lucide-react";
import { parseDunMa, recipientText, validateProgram } from "../../core";
import type { Condition, Effect, Expr, UnitDecl } from "../../core";

type AstNode = {
  id: string;
  label: string;
  kind?: string;
  meta?: string;
  line?: number;
  column?: number;
  children?: AstNode[];
};

let nodeSeq = 0;
const node = (label: string, extra: Partial<AstNode> = {}, children?: AstNode[]): AstNode => ({ id: `n${nodeSeq++}`, label, ...extra, children });

const OP_LABEL: Record<string, string> = { "<": "<", "<=": "≤", ">": ">", ">=": "≥", "==": "=", "!=": "≠", and: "and", or: "or" };

function exprText(expr: Expr): string {
  switch (expr.type) {
    case "number": return expr.raw;
    case "reference": return `${expr.who}.${expr.stat}`;
    case "unary": return `-${exprText(expr.value)}`;
    case "binary": return `${exprText(expr.left)} ${expr.operator} ${exprText(expr.right)}`;
  }
}

function conditionText(condition: Condition): string {
  switch (condition.type) {
    case "compare": return `${exprText(condition.left)} ${OP_LABEL[condition.operator] ?? condition.operator} ${exprText(condition.right)}`;
    case "not": return `not ${conditionText(condition.value)}`;
    case "logic": return `${conditionText(condition.left)} ${condition.operator} ${conditionText(condition.right)}`;
  }
}

function effectText(effect: Effect): string {
  if (effect.kind === "modify") return `modify ${effect.stat} ${effect.amount > 0 ? "+" : ""}${effect.amount} to ${recipientText(effect.who)}`;
  return `${effect.kind} ${exprText(effect.amount)} to ${recipientText(effect.who)}`;
}

function exprNode(expr: Expr): AstNode {
  if (expr.type === "number") return node(expr.raw, { kind: expr.decimal ? "decimal" : "integer", meta: `${expr.line}:${expr.column}` });
  if (expr.type === "reference") return node(`${expr.who}.${expr.stat}`, { kind: "reference", meta: `${expr.line}:${expr.column}` });
  if (expr.type === "unary") return node(`unary ${expr.operator}`, { kind: "unary", meta: `${expr.line}:${expr.column}` }, [exprNode(expr.value)]);
  return node(`binary ${expr.operator}`, { kind: "binary", meta: `${expr.line}:${expr.column}` }, [exprNode(expr.left), exprNode(expr.right)]);
}

function conditionNode(condition: Condition): AstNode {
  switch (condition.type) {
    case "compare": return node(`compare ${OP_LABEL[condition.operator] ?? condition.operator}`, { kind: "condition", meta: `${condition.line}:${condition.column}` }, [exprNode(condition.left), exprNode(condition.right)]);
    case "not": return node("not", { kind: "condition", meta: `${condition.line}:${condition.column}` }, [conditionNode(condition.value)]);
    case "logic": return node(condition.operator, { kind: "condition", meta: `${condition.line}:${condition.column}` }, [conditionNode(condition.left), conditionNode(condition.right)]);
  }
}

function effectNode(effect: Effect, index: number): AstNode {
  return node(`#${index + 1} ${effectText(effect)}`, { kind: `effect ${effect.kind}`, meta: `${effect.line}:${effect.column}` });
}

function unitChildren(unit: UnitDecl): AstNode[] {
  const stats = unit.stats.map((stat) => node(`stat ${stat.name} = ${stat.value}`, { kind: "stat", meta: `${stat.line}:${stat.column}` }));
  const passives = unit.passives.map((passive) => node(`passive ${passive.name}`, { kind: `passive on ${passive.event}`, meta: `${passive.line}:${passive.column}` }, [
    node(`event ${passive.event}`, { kind: "event" }),
    ...(passive.when ? [node(`when ${conditionText(passive.when)}`, { kind: "when" }, [conditionNode(passive.when)])] : []),
    ...(passive.limit !== undefined ? [node(`limit ${passive.limit} per turn`, { kind: "limit" })] : []),
    ...(passive.priority ? [node(`priority ${passive.priority}`, { kind: "priority" })] : []),
    node("effects", { kind: "effects" }, passive.effects.map(effectNode)),
  ]));
  const abilities = unit.abilities.map((ability) => node(`ability ${ability.name}`, { kind: "ability", meta: `${ability.line}:${ability.column}` }, [
    ...(ability.unlock ? [node(`unlock when ${conditionText(ability.unlock)}`, { kind: "when" }, [conditionNode(ability.unlock)])] : []),
    ...(ability.priority ? [node(`priority ${ability.priority}`, { kind: "priority" })] : []),
    node("effects", { kind: "effects" }, ability.effects.map(effectNode)),
  ]));
  return [...stats, ...passives, ...abilities];
}

function buildAst(source: string) {
  nodeSeq = 0;
  const program = parseDunMa(source);
  const counts = { units: program.units.length, battles: program.battles.length, passives: 0, abilities: 0, queries: program.queries.length };
  const children: AstNode[] = [];
  if (program.engine) {
    children.push(node("engine", { kind: "engine", meta: `${program.engine.line}:${program.engine.column}` }, [
      ...(program.engine.vital ? [node(`vital → ${program.engine.vital}`, { kind: "role" })] : []),
      ...(program.engine.initiative ? [node(`initiative → ${program.engine.initiative}`, { kind: "role" })] : []),
      ...(program.engine.attack ? [node(`attack → ${program.engine.attack}`, { kind: "role" })] : []),
    ]));
  }
  program.policies.forEach((policy, index) => children.push(node(`policy #${index + 1}`, { kind: "policy", meta: `${policy.line}:${policy.column}` }, [node(`order: ${policy.order.join(", ")}`, { kind: "order" })])));
  for (const unit of program.units) {
    counts.passives += unit.passives.length;
    counts.abilities += unit.abilities.length;
    children.push(node(`unit ${unit.name}`, { kind: "unit", meta: `${unit.line}:${unit.column}` }, unitChildren(unit)));
  }
  for (const battle of program.battles) {
    children.push(node(`battle ${battle.name}`, { kind: "battle", meta: `${battle.line}:${battle.column} · seed ${battle.seed}` }, battle.teams.map((team, index) => node(`team ${team.name}`, { kind: `team team-${index}` }, team.units.map((name) => node(name, { kind: "unit-ref" }))))));
  }
  for (const query of program.queries) {
    children.push(node(query.kind === "run" ? `run ${query.battleName}` : `check ${query.battleName} ${query.checkKind}`, { kind: "query", meta: `${query.line}:${query.column}` }));
  }
  return { root: node("DunMaProgram", { kind: "program" }, children), counts, diagnostics: program.diagnostics };
}

function TreeNode({ item, depth, defaultOpen, onJump }: { item: AstNode; depth: number; defaultOpen: boolean; onJump: (line: number, col: number) => void }) {
  const [open, setOpen] = useState(defaultOpen);
  const hasChildren = Boolean(item.children?.length);
  const loc = item.meta?.match(/^(\d+):(\d+)/);
  return (
    <div className="ast-node">
      <div className="ast-row" style={{ paddingLeft: 8 + depth * 16 }} onClick={() => hasChildren && setOpen((value) => !value)}>
        <span className="ast-caret">{hasChildren ? (open ? <ChevronDown size={12} /> : <ChevronRight size={12} />) : <span className="ast-leaf" />}</span>
        <span className="ast-label">{item.label}</span>
        {item.kind && <span className={`ast-chip ast-chip-${item.kind.split(" ")[0]}`}>{item.kind}</span>}
        {item.meta && <span className="ast-meta">{item.meta}</span>}
        {loc && <button className="ast-jump" onClick={(event) => { event.stopPropagation(); onJump(Number(loc[1]), Number(loc[2])); }}>line {loc[1]}</button>}
      </div>
      {open && hasChildren && item.children!.map((child) => <TreeNode key={child.id} item={child} depth={depth + 1} defaultOpen={defaultOpen} onJump={onJump} />)}
    </div>
  );
}

/** Syntax Analyzer: the AST of the active file as a collapsible tree. */
export function SyntaxAnalyzerPanel({ file, source, onJump }: { file: string; source: string | undefined; onJump: (line: number, col: number) => void }) {
  const [openDefault, setOpenDefault] = useState(true);
  const [treeKey, setTreeKey] = useState(0);
  const built = useMemo(() => (source !== undefined ? buildAst(source) : null), [source]);
  if (!built) return <div className="nb-empty">Open a .dunma file to run the syntax analyzer.</div>;
  const errors = built.diagnostics.filter((item) => item.severity === "error").length;
  const setAll = (open: boolean) => { setOpenDefault(open); setTreeKey((value) => value + 1); };
  return (
    <div className="ast-panel">
      <div className="nb-subbar">
        <span>{file} · {errors ? `${errors} syntax error(s)` : "AST built"} · {built.counts.units} units · {built.counts.passives} passives · {built.counts.abilities} abilities · {built.counts.battles} battles</span>
        <span className="nb-tool-fill" />
        <button className="nb-link" onClick={() => setAll(true)}>Expand all</button>
        <button className="nb-link" onClick={() => setAll(false)}>Collapse all</button>
      </div>
      <div className="ast-tree" key={treeKey}>
        <TreeNode item={built.root} depth={0} defaultOpen={openDefault} onJump={onJump} />
      </div>
    </div>
  );
}

/* ── Semantic analyzer ─────────────────────────────────────── */

function exprRefs(expr: Expr, into: Set<string>) {
  if (expr.type === "reference") into.add(`${expr.who}.${expr.stat}`);
  else if (expr.type === "unary") exprRefs(expr.value, into);
  else if (expr.type === "binary") { exprRefs(expr.left, into); exprRefs(expr.right, into); }
}

function conditionRefs(condition: Condition, into: Set<string>) {
  if (condition.type === "compare") { exprRefs(condition.left, into); exprRefs(condition.right, into); }
  else if (condition.type === "not") conditionRefs(condition.value, into);
  else { conditionRefs(condition.left, into); conditionRefs(condition.right, into); }
}

function ruleRefs(effects: Effect[], condition?: Condition): string[] {
  const refs = new Set<string>();
  if (condition) conditionRefs(condition, refs);
  for (const effect of effects) {
    if (effect.kind === "modify") refs.add(`${recipientText(effect.who)}.${effect.stat}`);
    else exprRefs(effect.amount, refs);
  }
  return [...refs].sort();
}

function Diagnostics({ diagnostics, onJump }: { diagnostics: ReturnType<typeof validateProgram>["diagnostics"]; onJump: (line: number, col: number) => void }) {
  if (!diagnostics.length) return <div className="nb-empty sm">No problems. ✔</div>;
  return (
    <div className="nb-sem-diags">
      {diagnostics.map((item, index) => (
        <button key={index} className={`nb-sem-diag ${item.severity}`} onClick={() => onJump(item.line, item.column)}>
          {item.severity === "error" ? <AlertCircle size={13} /> : item.severity === "warning" ? <AlertTriangle size={13} /> : <Info size={13} />}
          <span className="nb-mono">{item.code}</span>
          <span>{item.message}</span>
          <span className="nb-dim">{item.line}:{item.column}</span>
        </button>
      ))}
    </div>
  );
}

/** Semantic Analyzer: symbol tables, references, engine mapping and diagnostics. */
export function SemanticAnalyzerPanel({ file, source, onJump }: { file: string; source: string | undefined; onJump: (line: number, col: number) => void }) {
  const parsed = useMemo(() => (source !== undefined ? parseDunMa(source) : null), [source]);
  const result = useMemo(() => (source !== undefined ? validateProgram(source) : null), [source]);
  if (!parsed || !result) return <div className="nb-empty">Open a .dunma file to run the semantic analyzer.</div>;
  const errors = result.diagnostics.filter((item) => item.severity === "error").length;
  const warnings = result.diagnostics.filter((item) => item.severity === "warning").length;
  const engine = parsed.engine;
  const roles: [string, string | undefined][] = [["vital", engine?.vital], ["initiative", engine?.initiative], ["attack", engine?.attack]];
  return (
    <div className="nb-sem">
      <div className="nb-subbar">
        <span>{file} · {result.ok ? "semantically valid" : `${errors} error(s)`} · {warnings} warning(s)</span>
        <span className="nb-dim">{result.summary.units} units · {result.summary.passives} passives · {result.summary.abilities} abilities · {result.summary.battles} battles</span>
      </div>
      <div className="nb-sem-grid">
        <section className="nb-sem-card">
          <h4>Engine roles</h4>
          <div className="nb-sem-roles">
            {roles.map(([role, stat]) => <span key={role} className={`nb-sem-role ${stat ? "" : "missing"}`}><b>{role}</b>{stat ?? "undeclared"}</span>)}
          </div>
        </section>
        <section className="nb-sem-card">
          <h4>Policy order</h4>
          {parsed.policies.length ? parsed.policies.map((policy, index) => (
            <div key={index} className="nb-sem-policy">{policy.order.map((strategy, order) => <span key={strategy}><b>{order + 1}</b>{strategy}</span>)}</div>
          )) : <span className="nb-dim">No policy block · default order</span>}
        </section>
        {parsed.units.map((unit) => (
          <section className="nb-sem-card wide" key={unit.name}>
            <h4>Unit <b>{unit.name}</b><span className="nb-dim">{unit.stats.length} stats · {unit.passives.length} passives · {unit.abilities.length} abilities</span></h4>
            <div className="nb-sem-stats">{unit.stats.map((stat) => <span key={stat.name}><b>{stat.name}</b>{stat.value}</span>)}</div>
            <div className="nb-sem-rules">
              {[...unit.passives.map((rule) => ({ kind: "passive" as const, name: rule.name, meta: `on ${rule.event}${rule.limit ? ` · limit ${rule.limit}/turn` : ""}`, refs: ruleRefs(rule.effects, rule.when) })),
                ...unit.abilities.map((rule) => ({ kind: "ability" as const, name: rule.name, meta: `priority ${rule.priority}`, refs: ruleRefs(rule.effects, rule.unlock) }))].map((rule) => (
                <div className={`nb-sem-rule ${rule.kind}`} key={`${rule.kind}-${rule.name}`}>
                  <span className="nb-sem-rule-kind">{rule.kind}</span>
                  <b>{rule.name}</b>
                  <span className="nb-dim">{rule.meta}</span>
                  <span className="nb-sem-refs">{rule.refs.length ? rule.refs.map((ref) => <span key={ref}>{ref}</span>) : <i>no references</i>}</span>
                </div>
              ))}
            </div>
          </section>
        ))}
        <section className="nb-sem-card wide">
          <h4>Battle compositions</h4>
          {parsed.battles.length ? parsed.battles.map((battle) => (
            <div className="nb-sem-battle" key={battle.name}>
              <b>{battle.name}</b><span className="nb-dim">seed {battle.seed}</span>
              {battle.teams.map((team, index) => <span key={index} className={`nb-sem-team team-${index}`}><b>{team.name}</b>{team.units.join(", ")}</span>)}
            </div>
          )) : <span className="nb-dim">No battles declared</span>}
        </section>
        <section className="nb-sem-card wide">
          <h4>Diagnostics</h4>
          <Diagnostics diagnostics={result.diagnostics} onJump={onJump} />
        </section>
      </div>
    </div>
  );
}
