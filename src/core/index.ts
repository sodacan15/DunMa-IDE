/**
 * DunMa language core — the public surface used by every IDE feature.
 *   lexer   → scanDunMa()     (characters → tokens)
 *   parser  → parseDunMa()    (tokens → AST)
 *   engine  → validate / check / simulate
 */
export * from "./types";
export * from "./lexer";
export * from "./parser";
export { validateProgram, checkProgram, simulateBattle } from "./engine/interpreter";
export type { ValidationResult } from "./engine/interpreter";
export { SAMPLE_PROGRAM, CYCLE_DEMO_PROGRAM, CINDER_BOSS_PROGRAM, ASHEN_CRUCIBLE_PROGRAM } from "./samples";
