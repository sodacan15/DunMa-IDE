/**
 * Virtual file system for a DunMa project.
 * A project is a flat map of POSIX-style paths → file contents. Folders are
 * implied by paths. Everything persists to localStorage so the IDE works
 * offline in the browser and inside the Electron desktop shell.
 */
import { ASHEN_CRUCIBLE_PROGRAM, CINDER_BOSS_PROGRAM, CYCLE_DEMO_PROGRAM, SAMPLE_PROGRAM } from "../../core";

export type FileMap = Record<string, string>;

export interface TreeNode {
  name: string;
  path: string;
  type: "file" | "folder";
  children: TreeNode[];
}

export const PROJECT_CONFIG = "dunma.json";

// Intentionally broken programs: each one triggers a specific diagnostic family
// and is asserted by tests/errors.dtest.
const ERROR_LEX_PROGRAM = `unit Trap {
    stat hp = 10;
}

battle Probe {
    team A: Trap;
    team B: Trap;
    seed 1;
}

@
`;

const ERROR_SYNTAX_PROGRAM = `unit Broken {
    stat hp = ;
}
`;

const ERROR_SEMANTIC_PROGRAM = `engine { vital: hp; initiative: spd; attack: atk; }

unit Ghost {
    stat hp = 5;
    stat atk = 1;
    stat spd = 1;
}

battle Probe {
    team A: Ghost;
    team B: Phantom;
    seed 1;
}
`;

const ERROR_DUPLICATE_PROGRAM = `unit Twice {
    stat hp = 1;
    stat hp = 2;
}
`;

export function defaultProject(): FileMap {
  return {
    [PROJECT_CONFIG]: JSON.stringify(
      { name: "DunMaProject", version: "1.0.0", main: "src/skirmish.dunma", sourceDir: "src", testDir: "tests", outDir: "build" },
      null,
      2,
    ),
    "src/skirmish.dunma": SAMPLE_PROGRAM,
    "src/cycle_demo.dunma": CYCLE_DEMO_PROGRAM,
    "src/cinder_boss.dunma": CINDER_BOSS_PROGRAM,
    "src/ashen_crucible.dunma": ASHEN_CRUCIBLE_PROGRAM,
    "tests/skirmish.dtest": [
      "# DunMa test suite — one assertion per line",
      "use src/skirmish.dunma",
      "",
      "test valid",
      "test winner Skirmish B",
      "test fires Skirmish Thorns",
      "test rounds Skirmish <= 30",
      "test no-conflicts Skirmish",
      "test events Skirmish > 5",
      "test survivors Skirmish B >= 1",
      "test no-chain-limit Skirmish",
      "",
    ].join("\n"),
    "tests/errors.dtest": [
      "# Error cases: every fixture is intentionally broken.",
      "# Each suite asserts the exact diagnostic family it should report.",
      "",
      "use tests/fixtures/errors_lex.dunma",
      "test invalid",
      "test diagnostic LEX-001",
      "",
      "use tests/fixtures/errors_syntax.dunma",
      "test invalid",
      "test diagnostic PAR-001",
      "",
      "use tests/fixtures/errors_semantic.dunma",
      "test invalid",
      "test diagnostic SEM-008",
      "",
      "use tests/fixtures/errors_duplicate.dunma",
      "test invalid",
      "test diagnostic SEM-003",
      "",
      "# The bundled samples must stay clean.",
      "use src/skirmish.dunma",
      "test valid",
      "test no-diagnostic LEX-001",
      "test no-diagnostic PAR-001",
      "",
    ].join("\n"),
    "tests/bosses.dtest": [
      "# Cinderfall - three heroes versus the Ashen Tyrant and his wisp.",
      "use src/cinder_boss.dunma",
      "",
      "test valid",
      "test winner Cinderfall A",
      "test rounds Cinderfall <= 20",
      "test events Cinderfall > 50",
      "test survivors Cinderfall A >= 1",
      "test survivors Cinderfall B == 0",
      "test stat Cinderfall Cinder hp == 0",
      "test fires Cinderfall EmberRegrowth",
      "test fires Cinderfall MoltenRetort",
      "test fires Cinderfall AshenFury",
      "test fires Cinderfall Ashfall",
      "test fires Cinderfall Cinderstorm",
      "test fires Cinderfall LastStand",
      "test fires Cinderfall Backdraft",
      "test fires Cinderfall Fervor",
      "test fires Cinderfall EmberBurst",
      "test no-chain-limit Cinderfall",
      "",
      "# Ashen Crucible - three healers versus Pyraxis.",
      "use src/ashen_crucible.dunma",
      "",
      "test valid",
      "test winner AshenCrucible A",
      "test rounds AshenCrucible <= 20",
      "test events AshenCrucible > 100",
      "test survivors AshenCrucible A >= 1",
      "test survivors AshenCrucible B == 0",
      "test stat AshenCrucible Pyraxis hp == 0",
      "test fires AshenCrucible EmberCrown",
      "test fires AshenCrucible AshNova",
      "test fires AshenCrucible Benediction",
      "test fires AshenCrucible MoltenHeart",
      "test fires AshenCrucible AshenFury",
      "test fires AshenCrucible WrathOfAsh",
      "test fires AshenCrucible Pyre",
      "test fires AshenCrucible Cataclysm",
      "test fires AshenCrucible Overflow",
      "test fires AshenCrucible EmberSurge",
      "test fires AshenCrucible Resonance",
      "test fires AshenCrucible Purge",
      "test fires AshenCrucible Sanctum",
      "test fires AshenCrucible SkinShift",
      "test fires AshenCrucible Shed",
      "test fires AshenCrucible VenomSpit",
      "test no-chain-limit AshenCrucible",
      "",
    ].join("\n"),
    "tests/fixtures/errors_lex.dunma": ERROR_LEX_PROGRAM,
    "tests/fixtures/errors_syntax.dunma": ERROR_SYNTAX_PROGRAM,
    "tests/fixtures/errors_semantic.dunma": ERROR_SEMANTIC_PROGRAM,
    "tests/fixtures/errors_duplicate.dunma": ERROR_DUPLICATE_PROGRAM,
    "README.md": "# DunMaProject\n\nOpen `src/skirmish.dunma`, press F6 to run, Shift+F6 to run tests.\n",
  };
}

export function readConfig(files: FileMap) {
  try {
    return { name: "DunMaProject", main: "src/skirmish.dunma", sourceDir: "src", testDir: "tests", outDir: "build", ...JSON.parse(files[PROJECT_CONFIG] ?? "{}") };
  } catch {
    return { name: "DunMaProject", main: "src/skirmish.dunma", sourceDir: "src", testDir: "tests", outDir: "build" };
  }
}

export function buildTree(files: FileMap, rootName: string): TreeNode {
  const root: TreeNode = { name: rootName, path: "", type: "folder", children: [] };
  for (const path of Object.keys(files).sort()) {
    const parts = path.split("/");
    let node = root;
    parts.forEach((part, index) => {
      const subPath = parts.slice(0, index + 1).join("/");
      const isFile = index === parts.length - 1 && !path.endsWith("/");
      let child = node.children.find((c) => c.name === part);
      if (!child) {
        child = { name: part, path: subPath, type: isFile ? "file" : "folder", children: [] };
        node.children.push(child);
      }
      node = child;
    });
  }
  const sort = (n: TreeNode) => {
    n.children = n.children.filter((c) => c.name !== "");
    n.children.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "folder" ? -1 : 1));
    n.children.forEach(sort);
  };
  sort(root);
  return root;
}

export const isFolderMarker = (path: string) => path.endsWith("/.keep");
export const fileName = (path: string) => path.split("/").pop() ?? path;
export const extension = (path: string) => (fileName(path).includes(".") ? fileName(path).split(".").pop()! : "");
export const sourceFiles = (files: FileMap) => Object.keys(files).filter((p) => p.endsWith(".dunma")).sort();
export const testFiles = (files: FileMap) => Object.keys(files).filter((p) => p.endsWith(".dtest")).sort();

export function renamePath(files: FileMap, from: string, to: string): FileMap {
  const next: FileMap = {};
  for (const [path, content] of Object.entries(files)) {
    if (path === from) next[to] = content;
    else if (path.startsWith(from + "/")) next[to + path.slice(from.length)] = content;
    else next[path] = content;
  }
  return next;
}

export function deletePath(files: FileMap, target: string): FileMap {
  const next: FileMap = {};
  for (const [path, content] of Object.entries(files)) {
    if (path !== target && !path.startsWith(target + "/")) next[path] = content;
  }
  return next;
}
