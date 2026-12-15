/** Project / file explorer (NetBeans "Projects" window) + Navigator outline. */
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileCode2, FileJson, FileText, FlaskConical, Folder, FolderOpen, Box, Swords, Zap, Shield } from "lucide-react";
import { parseDunMa } from "../../core";
import { buildTree, extension, type FileMap, type TreeNode } from "./vfs";
import type { FileStatus } from "../vcs/git";

export interface ExplorerActions {
  open: (path: string) => void;
  newFile: (folder: string) => void;
  newFolder: (folder: string) => void;
  rename: (path: string) => void;
  remove: (path: string) => void;
}

const iconFor = (path: string) => {
  const ext = extension(path);
  if (ext === "dunma") return <FileCode2 size={14} className="ic-dunma" />;
  if (ext === "dtest") return <FlaskConical size={14} className="ic-test" />;
  if (ext === "json" || ext === "dmpkg") return <FileJson size={14} className="ic-json" />;
  return <FileText size={14} className="ic-text" />;
};

export function ProjectsPanel({ files, projectName, active, gitStatus, actions }: { files: FileMap; projectName: string; active: string; gitStatus: Record<string, FileStatus>; actions: ExplorerActions }) {
  const tree = useMemo(() => buildTree(files, projectName), [files, projectName]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<{ x: number; y: number; node: TreeNode } | null>(null);

  const render = (node: TreeNode, depth: number): React.ReactNode => {
    const isOpen = !collapsed[node.path];
    const st = gitStatus[node.path];
    if (node.name === ".keep") return null;
    return (
      <div key={node.path || "/"}>
        <div
          className={`nb-tree-row ${node.path === active ? "selected" : ""} ${st ? `git-${st}` : ""}`}
          style={{ paddingLeft: 6 + depth * 14 }}
          onClick={() => (node.type === "folder" ? setCollapsed((c) => ({ ...c, [node.path]: isOpen })) : actions.open(node.path))}
          onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, node }); }}
        >
          {node.type === "folder" ? (isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />) : <span style={{ width: 12 }} />}
          {node.type === "folder" ? (depth === 0 ? <Box size={14} className="ic-project" /> : isOpen ? <FolderOpen size={14} className="ic-folder" /> : <Folder size={14} className="ic-folder" />) : iconFor(node.path)}
          <span className="nb-tree-label">{node.name}</span>
        </div>
        {node.type === "folder" && isOpen && node.children.map((c) => render(c, depth + 1))}
      </div>
    );
  };

  const folderOf = (n: TreeNode) => (n.type === "folder" ? n.path : n.path.split("/").slice(0, -1).join("/"));

  return (
    <div className="nb-tree" onClick={() => setMenu(null)}>
      {render(tree, 0)}
      {menu && (
        <div className="nb-menu-pop nb-context" style={{ left: menu.x, top: menu.y }} onMouseLeave={() => setMenu(null)}>
          <button className="nb-menu-item" onClick={() => actions.newFile(folderOf(menu.node))}><span /> <span>New File…</span><kbd /></button>
          <button className="nb-menu-item" onClick={() => actions.newFolder(folderOf(menu.node))}><span /> <span>New Folder…</span><kbd /></button>
          {menu.node.path && <>
            <div className="nb-menu-sep" />
            <button className="nb-menu-item" onClick={() => actions.rename(menu.node.path)}><span /> <span>Rename…</span><kbd /></button>
            <button className="nb-menu-item" onClick={() => actions.remove(menu.node.path)}><span /> <span>Delete</span><kbd>Del</kbd></button>
          </>}
        </div>
      )}
    </div>
  );
}

/** Outline of the active DunMa file: units → stats/passives/abilities, battles. */
export function NavigatorPanel({ source, onJump }: { source: string | undefined; onJump: (line: number, col: number) => void }) {
  const program = useMemo(() => (source ? parseDunMa(source) : null), [source]);
  if (!program) return <div className="nb-empty">Open a .dunma file to see its structure.</div>;
  const Row = ({ icon, label, detail, line, col, depth }: { icon: React.ReactNode; label: string; detail?: string; line: number; col: number; depth: number }) => (
    <div className="nb-tree-row" style={{ paddingLeft: 8 + depth * 14 }} onClick={() => onJump(line, col)}>
      {icon}<span className="nb-tree-label">{label}</span>{detail && <span className="nb-dim">{detail}</span>}
    </div>
  );
  return (
    <div className="nb-tree">
      {program.units.map((u) => (
        <div key={u.name + u.line}>
          <Row icon={<Box size={13} className="ic-project" />} label={u.name} detail="unit" line={u.line} col={u.column} depth={0} />
          {u.stats.map((s) => <Row key={s.name} icon={<span className="nb-dot stat" />} label={s.name} detail={`= ${s.value}`} line={s.line} col={s.column} depth={1} />)}
          {u.passives.map((p) => <Row key={p.name} icon={<Shield size={12} className="ic-test" />} label={p.name} detail={`on ${p.event}`} line={p.line} col={p.column} depth={1} />)}
          {u.abilities.map((a) => <Row key={a.name} icon={<Zap size={12} className="ic-json" />} label={a.name} detail={`priority ${a.priority}`} line={a.line} col={a.column} depth={1} />)}
        </div>
      ))}
      {program.battles.map((b) => <Row key={b.name} icon={<Swords size={13} className="ic-dunma" />} label={b.name} detail={`seed ${b.seed}`} line={b.line} col={b.column} depth={0} />)}
    </div>
  );
}
