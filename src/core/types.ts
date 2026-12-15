export type DiagnosticSeverity = "error" | "warning" | "info";

export interface DunMaDiagnostic {
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
}

export interface RuleFinding {
  title: string;
  detail: string;
  path?: string[];
  severity: "warning" | "info";
}

export interface ProgramSummary {
  units: number;
  battles: number;
  passives: number;
  abilities: number;
}

export interface TokenPreview {
  lexeme: string;
  category: string;
  line: number;
  column: number;
}

export interface ProgramCheck {
  ok: boolean;
  kind: "cycles" | "conflicts";
  diagnostics: DunMaDiagnostic[];
  findings: RuleFinding[];
  summary: ProgramSummary;
}

export interface CombatantState {
  id: string;
  name: string;
  team: string;
  stats: Record<string, number>;
  alive: boolean;
}

export interface BattleEvent {
  id: number;
  round: number;
  turn: number;
  kind: "action" | "passive" | "system";
  label: string;
  description: string;
  source?: string;
  target?: string;
  stat?: string;
  before?: number;
  after?: number;
  chainIndex?: number;
}

export interface BattleResult {
  battleName: string;
  seed: number;
  outcome: "team-a" | "team-b" | "draw" | "stalemate" | "runtime-error";
  winner: string;
  rounds: number;
  events: BattleEvent[];
  units: CombatantState[];
  chainLimitReached: boolean;
  runtimeError?: string;
}

export interface SimulationResult {
  ok: boolean;
  diagnostics: DunMaDiagnostic[];
  battle: BattleResult | null;
}
