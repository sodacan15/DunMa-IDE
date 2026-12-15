import { useEffect, useRef, useState } from "react";
import { DunmaLogo } from "./Logo";

export interface MenuItem {
  label?: string;
  shortcut?: string;
  action?: () => void;
  disabled?: boolean;
  checked?: boolean;
  separator?: boolean;
}
export interface Menu { label: string; items: MenuItem[] }

/** NetBeans-style application menu bar (File, Edit, View, …). */
export function MenuBar({ menus, title }: { menus: Menu[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, []);
  return (
    <div className="nb-menubar" ref={ref}>
      <span className="nb-logo" aria-hidden><DunmaLogo /></span>
      {menus.map((menu, i) => (
        <div key={menu.label} className="nb-menu">
          <button
            className={`nb-menu-btn ${open === i ? "open" : ""}`}
            onMouseDown={(e) => { e.preventDefault(); setOpen(open === i ? null : i); }}
            onMouseEnter={() => open !== null && setOpen(i)}
          >{menu.label}</button>
          {open === i && (
            <div className="nb-menu-pop" role="menu">
              {menu.items.map((item, j) =>
                item.separator ? <div key={j} className="nb-menu-sep" /> : (
                  <button key={j} role="menuitem" className="nb-menu-item" disabled={item.disabled}
                    onClick={() => { setOpen(null); item.action?.(); }}>
                    <span className="nb-menu-check">{item.checked ? "✓" : ""}</span>
                    <span>{item.label}</span>
                    <kbd>{item.shortcut}</kbd>
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
      <span className="nb-title">{title}</span>
    </div>
  );
}
