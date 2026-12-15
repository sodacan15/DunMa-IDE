/** Refactor ▸ Rename (with preview) and Refactor ▸ Extract Ability dialogs. */
import { useMemo, useState } from "react";
import { Dialog } from "../../shell/Chrome";
import type { FileMap } from "../explorer/vfs";
import { applyRename, extractAbility, findRenameEdits } from "./refactor";

export function RenameDialog({ files, initial, onApply, onClose }: { files: FileMap; initial: string; onApply: (f: FileMap, msg: string) => void; onClose: () => void }) {
  const [from, setFrom] = useState(initial);
  const [to, setTo] = useState(initial);
  const [error, setError] = useState("");
  const edits = useMemo(() => (from && to && from !== to ? findRenameEdits(files, from, to) : []), [files, from, to]);
  const apply = () => {
    try { onApply(applyRename(files, from, to), `Renamed ${from} → ${to} (${edits.length} occurrence(s))`); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <Dialog title="Rename Symbol" onClose={onClose} wide footer={<>
      <span className="nb-dim">{edits.length} occurrence(s) in {new Set(edits.map((e) => e.file)).size} file(s)</span>
      <button className="nb-btn" onClick={onClose}>Cancel</button>
      <button className="nb-btn primary" disabled={!edits.length} onClick={apply}>Refactor</button>
    </>}>
      <div className="nb-form">
        <label>Symbol <input className="nb-input" value={from} onChange={(e) => setFrom(e.target.value.trim())} autoFocus={!initial} /></label>
        <label>New name <input className="nb-input" value={to} onChange={(e) => { setTo(e.target.value.trim()); setError(""); }} autoFocus={!!initial} onKeyDown={(e) => e.key === "Enter" && apply()} /></label>
        {error && <div className="ic-error">{error}</div>}
      </div>
      <div className="nb-side-title">Preview</div>
      <div className="nb-console" style={{ maxHeight: 260 }}>
        {edits.map((e, i) => (
          <div key={i}>
            <div className="nb-out muted">{e.file}:{e.line}:{e.column}</div>
            <div className="nb-diff del"><span /><span /><span>- {e.before}</span></div>
            <div className="nb-diff add"><span /><span /><span>+ {e.after}</span></div>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

export function ExtractAbilityDialog({ source, fromLine, toLine, onApply, onClose }: { source: string; fromLine: number; toLine: number; onApply: (src: string) => void; onClose: () => void }) {
  const [name, setName] = useState("Extracted");
  const [error, setError] = useState("");
  const apply = () => {
    try { onApply(extractAbility(source, fromLine, toLine, name)); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <Dialog title="Extract Ability" onClose={onClose} footer={<><button className="nb-btn" onClick={onClose}>Cancel</button><button className="nb-btn primary" onClick={apply}>Refactor</button></>}>
      <div className="nb-form">
        <div className="nb-dim">Moves the selected effect statements (lines {fromLine}–{toLine}) into a new ability of the enclosing unit.</div>
        <label>Ability name <input className="nb-input" value={name} autoFocus onChange={(e) => { setName(e.target.value.trim()); setError(""); }} onKeyDown={(e) => e.key === "Enter" && apply()} /></label>
        {error && <div className="ic-error">{error}</div>}
      </div>
    </Dialog>
  );
}

export function PromptDialog({ title, label, initial, onSubmit, onClose }: { title: string; label: string; initial: string; onSubmit: (v: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const submit = () => { if (value.trim()) { onSubmit(value.trim()); onClose(); } };
  return (
    <Dialog title={title} onClose={onClose} footer={<><button className="nb-btn" onClick={onClose}>Cancel</button><button className="nb-btn primary" onClick={submit}>OK</button></>}>
      <div className="nb-form"><label>{label}<input className="nb-input" value={value} autoFocus onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} /></label></div>
    </Dialog>
  );
}
