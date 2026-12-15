/** Test Results window with pass/fail summary and rule coverage. */
import { useState } from "react";
import { CheckCircle2, XCircle, AlertOctagon, FlaskConical } from "lucide-react";
import type { TestReport } from "./testRunner";

export function TestResultsPanel({ report, onJump, onRun }: { report: TestReport | null; onJump: (file: string, line: number) => void; onRun: () => void }) {
  const [failuresOnly, setFailuresOnly] = useState(false);
  if (!report) return <div className="nb-empty">No tests run yet. <button className="nb-link" onClick={onRun}>Run all tests (Alt+F6)</button></div>;
  const pass = report.cases.filter((c) => c.status === "pass").length;
  const pct = report.cases.length ? Math.round((pass / report.cases.length) * 100) : 0;
  const cov = report.coverage.total ? Math.round((report.coverage.covered / report.coverage.total) * 100) : 0;
  const shown = failuresOnly ? report.cases.filter((c) => c.status !== "pass") : report.cases;
  const suites = new Map<string, typeof shown>();
  for (const testCase of shown) {
    const list = suites.get(testCase.suite) ?? [];
    list.push(testCase);
    suites.set(testCase.suite, list);
  }
  return (
    <div className="nb-split-h">
      <div className="nb-split-main">
        <div className="nb-subbar">
          <div className="nb-progress"><span style={{ width: `${pct}%` }} className={pass === report.cases.length ? "ok" : "bad"} /></div>
          <span>{pass}/{report.cases.length} tests passed ({pct}%)</span>
          <button className={`nb-problem-filter ${failuresOnly ? "active error" : ""}`} onClick={() => setFailuresOnly((value) => !value)}>Failures only</button>
          <button className="nb-btn" onClick={onRun}>Re-run</button>
        </div>
        {!shown.length ? <div className="nb-empty">All tests passed. ✔</div> : [...suites.entries()].map(([suite, list]) => (
          <section key={suite}>
            <div className="nb-problem-file"><FlaskConical size={13} />{suite}<span>{list.length}</span></div>
            {list.map((c, i) => (
              <div key={i} className="nb-kv clickable" onClick={() => onJump(c.suite, c.line)}>
                <span>{c.status === "pass" ? <CheckCircle2 size={13} className="ic-ok" /> : c.status === "fail" ? <XCircle size={13} className="ic-error" /> : <AlertOctagon size={13} className="ic-warn" />} <b>{c.name}</b> <span className="nb-dim">— {c.message}</span></span>
                <span className="nb-dim">line {c.line} · {c.ms} ms</span>
              </div>
            ))}
          </section>
        ))}
      </div>
      <div className="nb-split-side">
        <div className="nb-side-title">Rule coverage · {cov}%</div>
        <div className="nb-progress"><span style={{ width: `${cov}%` }} className="ok" /></div>
        {report.coverage.rules.map((r) => <div key={r.name} className="nb-kv"><span className="nb-mono">{r.name}</span><span className={r.hit ? "ic-ok" : "ic-error"}>{r.hit ? "covered" : "missed"}</span></div>)}
      </div>
    </div>
  );
}
