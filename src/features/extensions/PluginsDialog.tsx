/** Tools ▸ Plugins — enable/disable extensions. */
import { Dialog } from "../../shell/Chrome";
import { BUILTIN_EXTENSIONS } from "./registry";

export function PluginsDialog({ enabled, onChange, onClose }: { enabled: string[]; onChange: (ids: string[]) => void; onClose: () => void }) {
  const toggle = (id: string, theme: boolean) => {
    let next = enabled.includes(id) ? enabled.filter((e) => e !== id) : [...enabled, id];
    if (theme && !enabled.includes(id)) next = next.filter((e) => e === id || !BUILTIN_EXTENSIONS.find((x) => x.id === e)?.theme);
    onChange(next);
  };
  return (
    <Dialog title="Plugins" onClose={onClose} wide footer={<button className="nb-btn primary" onClick={onClose}>Close</button>}>
      <table className="nb-table">
        <thead><tr><th style={{ width: 60 }}>Active</th><th>Name</th><th>Category</th><th>Version</th><th>Description</th></tr></thead>
        <tbody>
          {BUILTIN_EXTENSIONS.map((ext) => (
            <tr key={ext.id}>
              <td><input type="checkbox" checked={enabled.includes(ext.id)} onChange={() => toggle(ext.id, !!ext.theme)} aria-label={`Enable ${ext.name}`} /></td>
              <td><b>{ext.name}</b><div className="nb-dim nb-mono">{ext.id}</div></td>
              <td>{ext.category}</td><td>{ext.version}</td><td>{ext.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
