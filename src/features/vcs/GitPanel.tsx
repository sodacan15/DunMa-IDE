/** Version control window: changes, commit, branches, history, diff viewer. */
import { useState } from "react";
import { GitBranch, GitCommit, UploadCloud, DownloadCloud, GitMerge } from "lucide-react";
import type { FileMap } from "../explorer/vfs";
import * as git from "./git";
import { diffLines, diffStats } from "./diff";

export function GitPanel({ repo, files, onRepo, onFiles, notify }: { repo: git.Repo; files: FileMap; onRepo: (r: git.Repo) => void; onFiles: (f: FileMap) => void; notify: (msg: string, error?: boolean) => void }) {
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [newBranch, setNewBranch] = useState("");
  const changes = git.status(repo, files);
  const base = git.headCommit(repo)?.files ?? {};
  const attempt = (fn: () => void) => { try { fn(); } catch (e) { notify(e instanceof Error ? e.message : String(e), true); } };
  const diff = selected ? diffLines(base[selected] ?? "", files[selected] ?? "") : [];

  return (
    <div className="nb-git">
      <section className="nb-git-col">
        <div className="nb-side-title"><GitBranch size={12} /> {repo.head} <span className="nb-dim">· {Object.keys(changes).length} change(s)</span></div>
        {Object.entries(changes).map(([p, st]) => {
          const s = diffStats(diffLines(base[p] ?? "", files[p] ?? ""));
          return (
            <div key={p} className={`nb-kv clickable git-${st} ${selected === p ? "current" : ""}`} onClick={() => setSelected(p)}>
              <span>{st[0].toUpperCase()} {p}</span><span><span className="ic-ok">+{s.added}</span> <span className="ic-error">-{s.removed}</span></span>
            </div>
          );
        })}
        {!Object.keys(changes).length && <div className="nb-empty sm">Working tree clean.</div>}
        <textarea className="nb-input nb-commit" placeholder="Commit message" value={message} onChange={(e) => setMessage(e.target.value)} />
        <div className="nb-row">
          <button className="nb-btn primary" onClick={() => attempt(() => { onRepo(git.commit(repo, files, message)); setMessage(""); notify("Committed."); })}><GitCommit size={13} /> Commit</button>
          <button className="nb-btn" onClick={() => attempt(() => { onRepo(git.push(repo)); notify(`Pushed ${repo.head} to origin.`); })}><UploadCloud size={13} /> Push</button>
          <button className="nb-btn" onClick={() => attempt(() => { const r = git.pull(repo, files); onRepo(r.repo); onFiles(r.files); notify("Pulled from origin."); })}><DownloadCloud size={13} /> Pull</button>
        </div>
      </section>
      <section className="nb-git-col">
        <div className="nb-side-title">Branches</div>
        {Object.keys(repo.branches).map((b) => (
          <div key={b} className={`nb-kv ${b === repo.head ? "current" : "clickable"}`}>
            <span onClick={() => b !== repo.head && attempt(() => { const r = git.checkout(repo, files, b); onRepo(r.repo); onFiles(r.files); notify(`Switched to ${b}.`); })}>{b === repo.head ? "● " : "○ "}{b}{repo.remote.branches[b] ? <span className="nb-dim"> ⇅ origin</span> : null}</span>
            {b !== repo.head && <button className="nb-link" onClick={() => attempt(() => { const r = git.merge(repo, files, b); onRepo(r.repo); onFiles(r.files); notify(r.conflicts.length ? `Conflicts in ${r.conflicts.join(", ")}` : `Merged ${b}.`, r.conflicts.length > 0); })}><GitMerge size={11} /> merge</button>}
          </div>
        ))}
        <div className="nb-row">
          <input className="nb-input" placeholder="new-branch" value={newBranch} onChange={(e) => setNewBranch(e.target.value)} />
          <button className="nb-btn" onClick={() => attempt(() => { onRepo(git.createBranch(repo, newBranch.trim())); setNewBranch(""); notify("Branch created."); })}>Create</button>
        </div>
        <div className="nb-side-title">History</div>
        {git.log(repo).map((c) => <div key={c.id} className="nb-kv"><span><span className="nb-mono ic-json">{c.id}</span> {c.message}</span><span className="nb-dim">{new Date(c.time).toLocaleString()}</span></div>)}
      </section>
      <section className="nb-git-diff">
        <div className="nb-side-title">Diff {selected && <span className="nb-dim">· {selected} (HEAD ↔ working)</span>}</div>
        {selected ? (
          <div className="nb-console">
            {diff.map((l, i) => <div key={i} className={`nb-diff ${l.type}`}><span className="nb-dim">{l.oldNo ?? ""}</span><span className="nb-dim">{l.newNo ?? ""}</span><span>{l.type === "add" ? "+" : l.type === "del" ? "-" : " "} {l.text}</span></div>)}
          </div>
        ) : <div className="nb-empty sm">Select a changed file.</div>}
      </section>
    </div>
  );
}
