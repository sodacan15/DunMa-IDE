/**
 * Build automation for DunMa projects (Ant/Maven-style lifecycle).
 *   clean    → delete <outDir>/
 *   build    → compile every src/*.dunma into <outDir>/<name>.dmc.json
 *   package  → bundle compiled units into dist/<project>-<version>.dmpkg
 * Configuration lives in dunma.json at the project root.
 */
import { parseDunMa } from "../../core";
import { compileFile, out, type OutputLine } from "../compiler/compiler";
import { readConfig, sourceFiles, type FileMap } from "../explorer/vfs";

export interface BuildResult {
  files: FileMap;
  lines: OutputLine[];
  ok: boolean;
}

export function clean(files: FileMap): BuildResult {
  const { outDir } = readConfig(files);
  const next: FileMap = {};
  let removed = 0;
  for (const [p, c] of Object.entries(files)) {
    if (p.startsWith(outDir + "/") || p.startsWith("dist/")) removed++;
    else next[p] = c;
  }
  return { files: next, ok: true, lines: [out("clean:", "head"), out(`  Deleted ${removed} file(s) from ${outDir}/ and dist/`, "muted")] };
}

export function build(files: FileMap): BuildResult {
  const config = readConfig(files);
  const started = performance.now();
  const lines: OutputLine[] = [out(`ant -f ${config.name} build`, "muted"), out(`init:`, "head"), out(`  Created dir: ${config.outDir}/`, "muted")];
  const next: FileMap = { ...files };
  let ok = true;
  for (const file of sourceFiles(files)) {
    const { result, lines: l } = compileFile(file, files[file]);
    lines.push(...l);
    if (!result.ok) { ok = false; continue; }
    const program = parseDunMa(files[file]);
    const artifact = {
      format: "dunma-compiled/1",
      source: file,
      compiledAt: new Date().toISOString(),
      summary: result.summary,
      engine: program.engine ?? null,
      policies: program.policies.map((p) => p.order),
      units: program.units.map((u) => ({ name: u.name, stats: Object.fromEntries(u.stats.map((s) => [s.name, s.value])), passives: u.passives.map((p) => p.name), abilities: u.abilities.map((a) => a.name) })),
      battles: program.battles.map((b) => ({ name: b.name, seed: b.seed, teams: b.teams.map((t) => ({ name: t.name, units: t.units })) })),
    };
    const base = file.split("/").pop()!.replace(/\.dunma$/, "");
    next[`${config.outDir}/${base}.dmc.json`] = JSON.stringify(artifact, null, 2);
  }
  const secs = ((performance.now() - started) / 1000).toFixed(2);
  lines.push(ok ? out(`BUILD SUCCESSFUL (total time: ${secs} seconds)`, "success") : out(`BUILD FAILED (total time: ${secs} seconds)`, "error"));
  return { files: next, lines, ok };
}

export function packageProject(files: FileMap): BuildResult {
  const config = readConfig(files);
  const built = build(clean(files).files);
  if (!built.ok) return built;
  const artifacts = Object.keys(built.files).filter((p) => p.startsWith(config.outDir + "/"));
  const pkg = {
    name: config.name,
    version: config.version ?? "1.0.0",
    main: config.main,
    modules: Object.fromEntries(artifacts.map((p) => [p, JSON.parse(built.files[p])])),
    sources: Object.fromEntries(sourceFiles(files).map((p) => [p, files[p]])),
  };
  const target = `dist/${config.name}-${pkg.version}.dmpkg`;
  return {
    ok: true,
    files: { ...built.files, [target]: JSON.stringify(pkg, null, 2) },
    lines: [...built.lines, out("jar:", "head"), out(`  Building package: ${target} (${artifacts.length} module(s))`, "muted"), out("PACKAGE SUCCESSFUL", "success")],
  };
}
