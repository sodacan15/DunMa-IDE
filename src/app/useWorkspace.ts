/**
 * Central workspace state: project files, open tabs, breakpoints, VCS repo,
 * enabled extensions and layout. Persisted to localStorage.
 */
import { useEffect, useState } from "react";
import { defaultProject, readConfig, type FileMap } from "../features/explorer/vfs";
import { initRepo, type Repo } from "../features/vcs/git";
import { defaultEnabledExtensions } from "../features/extensions/registry";

const KEY = "dunma-ide-workspace-v2";

export type SpecialTab = "@entities" | "@play";

export type ThemeMode = "dark" | "light";
export type DensityMode = "comfortable" | "compact";

export interface WorkspaceState {
  files: FileMap;
  saved: FileMap; // last saved contents (for dirty markers)
  openTabs: string[];
  activeTab: string;
  breakpoints: Record<string, number[]>;
  repo: Repo;
  extensions: string[];
  layout: { left: boolean; bottom: boolean; leftWidth: number; bottomHeight: number; leftSplit: number };
  theme: ThemeMode;
  skin: string;
  density: DensityMode;
}

function initial(): WorkspaceState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { theme: "dark", skin: "default", density: "comfortable", ...(JSON.parse(raw) as Partial<WorkspaceState>) } as WorkspaceState;
  } catch { /* fall through */ }
  const files = defaultProject();
  const main = readConfig(files).main;
  return {
    files,
    saved: { ...files },
    openTabs: [main],
    activeTab: main,
    breakpoints: {},
    repo: initRepo(files),
    extensions: defaultEnabledExtensions(),
    layout: { left: true, bottom: true, leftWidth: 260, bottomHeight: 250, leftSplit: 0.6 },
    theme: "dark",
    skin: "default",
    density: "comfortable",
  };
}

export function useWorkspace() {
  const [state, setState] = useState<WorkspaceState>(initial);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
    }, 300);
    return () => window.clearTimeout(t);
  }, [state]);

  const update = (patch: Partial<WorkspaceState> | ((s: WorkspaceState) => Partial<WorkspaceState>)) =>
    setState((s) => ({ ...s, ...(typeof patch === "function" ? patch(s) : patch) }));

  return { state, update, reset: () => { localStorage.removeItem(KEY); setState(initial()); } };
}
