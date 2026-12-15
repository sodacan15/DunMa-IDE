/** Reusable chrome pieces: toolbar buttons, dockable tab strips, dialogs, status bar. */
import type { ReactNode } from "react";
import { X } from "lucide-react";

export function ToolButton({ icon, title, onClick, disabled, tone }: { icon: ReactNode; title: string; onClick: () => void; disabled?: boolean; tone?: "run" | "debug" | "build" | "stop" }) {
  return (
    <button className={`nb-tool ${tone ?? ""}`} title={title} aria-label={title} onClick={onClick} disabled={disabled}>
      {icon}
    </button>
  );
}

export const ToolSep = () => <span className="nb-tool-sep" />;

export interface DockTab { id: string; label: string; icon?: ReactNode; badge?: string | number; closable?: boolean; dirty?: boolean }

export function TabStrip({ tabs, active, onSelect, onClose, variant = "dock", right }: { tabs: DockTab[]; active: string; onSelect: (id: string) => void; onClose?: (id: string) => void; variant?: "dock" | "editor"; right?: ReactNode }) {
  return (
    <div className={`nb-tabs nb-tabs-${variant}`} role="tablist">
      {tabs.map((t) => (
        <div key={t.id} role="tab" aria-selected={t.id === active} className={`nb-tab ${t.id === active ? "active" : ""}`}
          onMouseDown={(e) => { if (e.button === 1 && t.closable) { e.preventDefault(); onClose?.(t.id); } }}
          onClick={() => onSelect(t.id)} title={t.id}>
          {t.icon}
          <span>{t.dirty ? "*" : ""}{t.label}</span>
          {t.badge ? <span className="nb-badge">{t.badge}</span> : null}
          {t.closable && (
            <button className="nb-tab-close" aria-label={`Close ${t.label}`} onClick={(e) => { e.stopPropagation(); onClose?.(t.id); }}><X size={12} /></button>
          )}
        </div>
      ))}
      <div className="nb-tabs-fill" />
      {right}
    </div>
  );
}

export function Dialog({ title, children, onClose, footer, wide }: { title: string; children: ReactNode; onClose: () => void; footer?: ReactNode; wide?: boolean }) {
  return (
    <div className="nb-modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`nb-modal ${wide ? "wide" : ""}`} role="dialog" aria-label={title}>
        <div className="nb-modal-head"><strong>{title}</strong><button className="nb-tab-close" onClick={onClose} aria-label="Close"><X size={14} /></button></div>
        <div className="nb-modal-body">{children}</div>
        {footer && <div className="nb-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="nb-empty">{children}</div>;
}
