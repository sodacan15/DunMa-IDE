/**
 * Embedded version control ("mini-git").
 * Snapshots the whole project per commit, supports branches, checkout,
 * three-way-ish merge, and push/pull against a local "origin" remote.
 * Pure functions: every operation takes a repo and returns a new one.
 */
import type { FileMap } from "../explorer/vfs";

export interface Commit {
  id: string;
  message: string;
  author: string;
  time: number;
  parent: string | null;
  files: FileMap;
}

export interface Repo {
  commits: Record<string, Commit>;
  branches: Record<string, string | null>;
  head: string; // branch name
  remote: { branches: Record<string, string | null>; commits: Record<string, Commit> };
}

export type FileStatus = "added" | "modified" | "deleted";

const shortId = () => Math.random().toString(16).slice(2, 9);

export function initRepo(files: FileMap): Repo {
  const first: Commit = { id: shortId(), message: "Initial commit", author: "DunMa IDE", time: Date.now(), parent: null, files: { ...files } };
  return { commits: { [first.id]: first }, branches: { main: first.id }, head: "main", remote: { branches: {}, commits: {} } };
}

export const headCommit = (repo: Repo): Commit | null => {
  const id = repo.branches[repo.head];
  return id ? repo.commits[id] ?? null : null;
};

export function status(repo: Repo, files: FileMap): Record<string, FileStatus> {
  const base = headCommit(repo)?.files ?? {};
  const out: Record<string, FileStatus> = {};
  for (const path of Object.keys(files)) {
    if (!(path in base)) out[path] = "added";
    else if (base[path] !== files[path]) out[path] = "modified";
  }
  for (const path of Object.keys(base)) if (!(path in files)) out[path] = "deleted";
  return out;
}

export function commit(repo: Repo, files: FileMap, message: string, author = "developer"): Repo {
  if (!message.trim()) throw new Error("Commit message is required.");
  if (!Object.keys(status(repo, files)).length) throw new Error("Nothing to commit, working tree clean.");
  const c: Commit = { id: shortId(), message: message.trim(), author, time: Date.now(), parent: repo.branches[repo.head] ?? null, files: { ...files } };
  return { ...repo, commits: { ...repo.commits, [c.id]: c }, branches: { ...repo.branches, [repo.head]: c.id } };
}

export function log(repo: Repo, branch = repo.head): Commit[] {
  const out: Commit[] = [];
  let id = repo.branches[branch] ?? null;
  while (id && repo.commits[id]) {
    out.push(repo.commits[id]);
    id = repo.commits[id].parent;
  }
  return out;
}

export function createBranch(repo: Repo, name: string): Repo {
  if (!/^[\w.-]+$/.test(name)) throw new Error(`Invalid branch name “${name}”.`);
  if (name in repo.branches) throw new Error(`Branch “${name}” already exists.`);
  return { ...repo, branches: { ...repo.branches, [name]: repo.branches[repo.head] ?? null } };
}

export function checkout(repo: Repo, files: FileMap, name: string): { repo: Repo; files: FileMap } {
  if (!(name in repo.branches)) throw new Error(`Branch “${name}” not found.`);
  if (Object.keys(status(repo, files)).length) throw new Error("Commit your changes before switching branches.");
  const id = repo.branches[name];
  return { repo: { ...repo, head: name }, files: id ? { ...repo.commits[id].files } : {} };
}

function ancestors(repo: Repo, id: string | null) {
  const set = new Set<string>();
  while (id && repo.commits[id]) {
    set.add(id);
    id = repo.commits[id].parent;
  }
  return set;
}

/** Merge `other` into the current branch. Conflicting files get conflict markers. */
export function merge(repo: Repo, files: FileMap, other: string): { repo: Repo; files: FileMap; conflicts: string[] } {
  if (!(other in repo.branches)) throw new Error(`Branch “${other}” not found.`);
  const ours = headCommit(repo);
  const theirsId = repo.branches[other];
  if (!theirsId || !ours) throw new Error("Nothing to merge.");
  const theirs = repo.commits[theirsId];
  const ourAnc = ancestors(repo, ours.id);
  if (ourAnc.has(theirsId)) return { repo, files, conflicts: [] }; // already merged
  let baseId: string | null = theirsId;
  while (baseId && !ourAnc.has(baseId)) baseId = repo.commits[baseId].parent;
  const base = baseId ? repo.commits[baseId].files : {};
  const merged: FileMap = {};
  const conflicts: string[] = [];
  const paths = new Set([...Object.keys(ours.files), ...Object.keys(theirs.files)]);
  for (const p of paths) {
    const o = ours.files[p];
    const t = theirs.files[p];
    const b = base[p];
    if (o === t) { if (o !== undefined) merged[p] = o; }
    else if (o === b) { if (t !== undefined) merged[p] = t; }
    else if (t === b) { if (o !== undefined) merged[p] = o; }
    else {
      conflicts.push(p);
      merged[p] = `<<<<<<< ${repo.head}\n${o ?? ""}\n=======\n${t ?? ""}\n>>>>>>> ${other}\n`;
    }
  }
  if (conflicts.length) return { repo, files: merged, conflicts };
  const c: Commit = { id: shortId(), message: `Merge branch '${other}' into ${repo.head}`, author: "DunMa IDE", time: Date.now(), parent: ours.id, files: merged };
  return { repo: { ...repo, commits: { ...repo.commits, [c.id]: c }, branches: { ...repo.branches, [repo.head]: c.id } }, files: merged, conflicts };
}

export function push(repo: Repo): Repo {
  const commits = { ...repo.remote.commits };
  for (const c of log(repo)) commits[c.id] = c;
  return { ...repo, remote: { commits, branches: { ...repo.remote.branches, [repo.head]: repo.branches[repo.head] } } };
}

export function pull(repo: Repo, files: FileMap): { repo: Repo; files: FileMap } {
  const remoteHead = repo.remote.branches[repo.head];
  if (!remoteHead) throw new Error(`origin/${repo.head} does not exist. Push first.`);
  if (Object.keys(status(repo, files)).length) throw new Error("Commit your changes before pulling.");
  const next = { ...repo, commits: { ...repo.commits, ...repo.remote.commits }, branches: { ...repo.branches, [repo.head]: remoteHead } };
  return { repo: next, files: { ...next.commits[remoteHead].files } };
}
