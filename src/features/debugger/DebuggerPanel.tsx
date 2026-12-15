/** Debugger windows: Variables, Call Stack, Breakpoints, Event trace. */
import { Circle } from "lucide-react";
import type { DebugSession } from "./debugSession";

export function DebuggerPanel({ session, breakpoints, onJump, onRemoveBreakpoint }: { session: DebugSession | null; breakpoints: Record<string, number[]>; onJump: (file: string, line: number) => void; onRemoveBreakpoint: (file: string, line: number) => void }) {
  const step = session && session.index >= 0 ? session.steps[session.index] : null;
  const bpList = Object.entries(breakpoints).flatMap(([f, ls]) => ls.map((l) => ({ f, l })));
  return (
    <div className="nb-debug-grid">
      <section>
        <div className="nb-side-title">Variables {step && <span className="nb-dim">· round {step.event.round}, turn {step.event.turn}</span>}</div>
        {!step ? <div className="nb-empty sm">{session ? (session.error ?? "Session ready — press Step Over (F8) or Continue (F5).") : "Start a debug session (Ctrl+F5)."}</div> : (
          <table className="nb-table">
            <thead><tr><th>Name</th>{Object.keys(Object.values(step.vars)[0] ?? {}).map((k) => <th key={k}>{k}</th>)}</tr></thead>
            <tbody>
              {Object.entries(step.vars).map(([name, stats]) => (
                <tr key={name} className={step.event.target === name ? "row-hot" : ""}>
                  <td className="nb-mono">{name}</td>
                  {Object.entries(stats).map(([k, v]) => <td key={k} className={`nb-mono ${step.event.target === name && step.event.stat === k ? "changed" : ""}`}>{v}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section>
        <div className="nb-side-title">Call Stack</div>
        {step ? step.stack.map((f, i) => (
          <div key={i} className={`nb-kv clickable ${i === 0 ? "current" : ""}`} onClick={() => session && onJump(session.file, f.line)}>
            <span>{f.label}</span><span className="nb-dim">{session?.file.split("/").pop()}:{f.line}</span>
          </div>
        )) : <div className="nb-empty sm">—</div>}
        <div className="nb-side-title">Breakpoints</div>
        {bpList.length ? bpList.map(({ f, l }) => (
          <div key={f + l} className="nb-kv clickable" onClick={() => onJump(f, l)}>
            <span><Circle size={9} className="ic-error" fill="currentColor" /> {f}:{l}</span>
            <button className="nb-link" onClick={(e) => { e.stopPropagation(); onRemoveBreakpoint(f, l); }}>remove</button>
          </div>
        )) : <div className="nb-empty sm">Click the left gutter of a .dunma file to add one.</div>}
      </section>
      <section>
        <div className="nb-side-title">Events {session && <span className="nb-dim">· {session.battle} · {Math.max(0, session.index + 1)}/{session.steps.length}</span>}</div>
        <div className="nb-console">
          {session?.steps.slice(0, Math.max(0, session.index + 1)).map((s, i) => (
            <div key={i} className={`nb-out ${i === session.index ? "head" : s.event.kind === "passive" ? "muted" : "info"}`}>[R{s.event.round}T{s.event.turn}] {s.event.label} — {s.event.description}</div>
          ))}
          {session?.finished && <div className="nb-out success">Session finished · outcome {session.outcome}</div>}
        </div>
      </section>
    </div>
  );
}
