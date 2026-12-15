/**
 * Embedded terminal command interpreter.
 * Commands operate on the in-memory project through the IdeShellContext the
 * App passes in, so the terminal and the GUI always see the same state.
 */
import { scanDunMa, categoryForToken } from "../../core";
import { checkFile, compileFile, out, runFile, type OutputLine } from "../compiler/compiler";
import { readConfig, sourceFiles, type FileMap } from "../explorer/vfs";
import * as git from "../vcs/git";
import { diffLines } from "../vcs/diff";

export interface IdeShellContext {
  files: FileMap;
  setFiles: (f: FileMap) => void;
  repo: git.Repo;
  setRepo: (r: git.Repo) => void;
  build: () => void;
  clean: () => void;
  packageProject: () => void;
  test: () => void;
  open: (path: string) => void;
}

const HELP = `Available commands
  help                         show this help
  ls [dir]                     list project files
  cat <file>                   print a file
  open <file>                  open a file in the editor
  touch <file> | rm <file>     create / delete a file
  lex <file>                   run the lexical analyzer and print tokens
  compile <file>               validate a DunMa program
  check <file> cycles|conflicts [battle]
  run [file] [battle]          simulate a battle (default: main file)
  build | clean | package      build lifecycle (see dunma.json)
  test                         run every .dtest suite
  git status|add|commit -m "msg"|log|branch [name]|checkout <b>|merge <b>|diff [file]|push|pull
  clear                        clear the terminal`;

function tokenize(input: string): string[] {
  return [...input.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
}

export function execute(input: string, ctx: IdeShellContext): OutputLine[] | "clear" {
  const [cmd, ...args] = tokenize(input.trim());
  if (!cmd) return [];
  const need = (path?: string) => {
    if (!path) throw new Error(`${cmd}: missing file operand`);
    if (!(path in ctx.files)) throw new Error(`${cmd}: ${path}: No such file`);
    return ctx.files[path];
  };
  try {
    switch (cmd) {
      case "help": return HELP.split("\n").map((l) => out(l, "muted"));
      case "clear": case "cls": return "clear";
      case "ls": {
        const dir = (args[0] ?? "").replace(/\/$/, "");
        const entries = new Set<string>();
        for (const p of Object.keys(ctx.files)) {
          if (dir && !p.startsWith(dir + "/")) continue;
          const rest = dir ? p.slice(dir.length + 1) : p;
          entries.add(rest.includes("/") ? rest.split("/")[0] + "/" : rest);
        }
        return [...entries].sort().map((e) => out(e, e.endsWith("/") ? "head" : "info"));
      }
      case "cat": return need(args[0]).split("\n").map((l) => out(l));
      case "open": need(args[0]); ctx.open(args[0]); return [out(`Opened ${args[0]}`, "muted")];
      case "touch": if (!args[0]) throw new Error("touch: missing file operand"); ctx.setFiles({ ...ctx.files, [args[0]]: ctx.files[args[0]] ?? "" }); return [];
      case "rm": { need(args[0]); const next = { ...ctx.files }; delete next[args[0]]; ctx.setFiles(next); return [out(`removed ${args[0]}`, "muted")]; }
      case "lex": {
        const { tokens, diagnostics } = scanDunMa(need(args[0]));
        return [
          ...tokens.map((t) => out(`${String(t.line).padStart(4)}:${String(t.column).padEnd(4)} ${categoryForToken(t).padEnd(22)} ${t.value}`, t.kind === "invalid" ? "error" : "info")),
          out(`${tokens.length} tokens, ${diagnostics.length} lexical error(s)`, diagnostics.length ? "error" : "success"),
        ];
      }
      case "compile": case "validate": return compileFile(args[0], need(args[0])).lines;
      case "check": {
        const kind = args[1] === "conflicts" ? "conflicts" : "cycles";
        return checkFile(args[0], need(args[0]), kind, args[2]).lines;
      }
      case "run": {
        const file = args[0] && args[0].endsWith(".dunma") ? args[0] : readConfig(ctx.files).main;
        const battle = args[0] && !args[0].endsWith(".dunma") ? args[0] : args[1];
        return runFile(file, need(file), battle).lines;
      }
      case "build": ctx.build(); return [out("Build started — see Output window.", "muted")];
      case "clean": ctx.clean(); return [out("Clean finished.", "muted")];
      case "package": ctx.packageProject(); return [out("Packaging — see Output window.", "muted")];
      case "test": ctx.test(); return [out("Running tests — see Test Results window.", "muted")];
      case "git": return gitCommand(args, ctx);
      case "sources": return sourceFiles(ctx.files).map((f) => out(f));
      default: return [out(`${cmd}: command not found (type “help”)`, "error")];
    }
  } catch (error) {
    return [out(error instanceof Error ? error.message : String(error), "error")];
  }
}

function gitCommand(args: string[], ctx: IdeShellContext): OutputLine[] {
  const [sub, ...rest] = args;
  switch (sub) {
    case "status": {
      const s = git.status(ctx.repo, ctx.files);
      const lines = [out(`On branch ${ctx.repo.head}`, "head")];
      if (!Object.keys(s).length) lines.push(out("nothing to commit, working tree clean", "success"));
      for (const [p, st] of Object.entries(s)) lines.push(out(`  ${st.padEnd(9)} ${p}`, st === "deleted" ? "error" : st === "added" ? "success" : "warn"));
      return lines;
    }
    case "add": return [out("All changes are staged automatically in DunMa IDE.", "muted")];
    case "commit": {
      const i = rest.indexOf("-m");
      const message = i >= 0 ? rest[i + 1] ?? "" : rest.join(" ");
      const next = git.commit(ctx.repo, ctx.files, message);
      ctx.setRepo(next);
      return [out(`[${next.head} ${next.branches[next.head]}] ${message}`, "success")];
    }
    case "log": return git.log(ctx.repo).map((c) => out(`${c.id}  ${new Date(c.time).toLocaleString()}  ${c.message}`, "info"));
    case "branch": {
      if (rest[0]) { ctx.setRepo(git.createBranch(ctx.repo, rest[0])); return [out(`Created branch ${rest[0]}`, "success")]; }
      return Object.keys(ctx.repo.branches).map((b) => out(`${b === ctx.repo.head ? "*" : " "} ${b}`, b === ctx.repo.head ? "success" : "info"));
    }
    case "checkout": {
      if (rest[0] === "-b" && rest[1]) { const r = git.createBranch(ctx.repo, rest[1]); ctx.setRepo({ ...r, head: rest[1] }); return [out(`Switched to a new branch '${rest[1]}'`, "success")]; }
      const r = git.checkout(ctx.repo, ctx.files, rest[0]);
      ctx.setRepo(r.repo); ctx.setFiles(r.files);
      return [out(`Switched to branch '${rest[0]}'`, "success")];
    }
    case "merge": {
      const r = git.merge(ctx.repo, ctx.files, rest[0]);
      ctx.setRepo(r.repo); ctx.setFiles(r.files);
      return r.conflicts.length ? [out(`CONFLICT in ${r.conflicts.join(", ")} — fix and commit.`, "error")] : [out(`Merged ${rest[0]} into ${ctx.repo.head}`, "success")];
    }
    case "diff": {
      const base = git.headCommit(ctx.repo)?.files ?? {};
      const paths = rest[0] ? [rest[0]] : Object.keys(git.status(ctx.repo, ctx.files));
      return paths.flatMap((p) => [out(`diff --git a/${p} b/${p}`, "head"), ...diffLines(base[p] ?? "", ctx.files[p] ?? "").filter((l) => l.type !== "same").map((l) => out(`${l.type === "add" ? "+" : "-"} ${l.text}`, l.type === "add" ? "success" : "error"))]);
    }
    case "push": ctx.setRepo(git.push(ctx.repo)); return [out(`To origin\n   ${ctx.repo.head} -> ${ctx.repo.head}`, "success")];
    case "pull": { const r = git.pull(ctx.repo, ctx.files); ctx.setRepo(r.repo); ctx.setFiles(r.files); return [out("Already up to date / fast-forwarded.", "success")]; }
    default: return [out(`git: '${sub ?? ""}' is not a git command. See “help”.`, "error")];
  }
}
