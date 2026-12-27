#!/usr/bin/env node
// Installs what is missing, builds when the code changed, then keeps the dashboard running. Mac and Windows.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DASHBOARD = path.join(ROOT, "dashboard");
const PORT = process.env.PORT ?? "3010";
const PAGE = `http://127.0.0.1:${PORT}`;
const PNPM = "npx --yes pnpm@10.33.4";
const RESTART_MS = 5_000;
const KILL_MS = 5_000;
const isWindows = process.platform === "win32";
const venvPython = path.join(
  ROOT,
  ".venv",
  ...(isWindows ? ["Scripts", "python.exe"] : ["bin", "python"])
);

const stop = (message) => {
  console.error(`\n${message}`);
  process.exit(1);
};

/** Fixed commands only: Windows can start npx only through a shell. */
function run(command, cwd = ROOT) {
  console.log(`> ${command}`);
  if (spawnSync(command, { cwd, shell: true, stdio: "inherit" }).status !== 0)
    stop(`Failed: ${command}`);
}

function hashOf(...entries) {
  const hash = createHash("sha256");
  const add = (file) => {
    if (statSync(file).isDirectory())
      for (const name of readdirSync(file).sort()) add(path.join(file, name));
    else hash.update(path.relative(ROOT, file)).update(readFileSync(file));
  };
  entries.forEach(add);
  return hash.digest("hex");
}

/** Does the step only when its inputs changed since it last succeeded. */
function once(stamp, inputs, step) {
  const now = hashOf(...inputs);
  if (existsSync(stamp) && readFileSync(stamp, "utf8") === now) return;
  step();
  mkdirSync(path.dirname(stamp), { recursive: true });
  writeFileSync(stamp, now);
}

function findPython() {
  const names = isWindows
    ? [["py", "-3"], ["python"]]
    : [["python3.13"], ["python3.12"], ["python3.11"], ["python3"]];
  const isNew = "import sys; sys.exit(sys.version_info < (3, 11))";
  return names.find(
    ([name, ...args]) => spawnSync(name, [...args, "-c", isNew]).status === 0
  );
}

const isUp = () =>
  fetch(`${PAGE}/api/automation`).then(
    (response) => response.ok,
    () => false
  );

function openPage() {
  if (process.env.CI) return;
  const [command, ...args] = isWindows
    ? ["cmd", "/c", "start", "", `${PAGE}/today`]
    : ["open", `${PAGE}/today`];
  spawn(command, args, { stdio: "ignore" }).on("error", () => undefined);
}

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13))
  stop("Install Node.js 22 or newer: https://nodejs.org");
if (await isUp()) {
  console.log(`Already running: ${PAGE}`);
  openPage();
  process.exit(0);
}

if (!existsSync(venvPython)) {
  const python = findPython();
  if (!python)
    stop(
      "Install Python 3.12: https://www.python.org/downloads/ (on Windows, tick 'Add to PATH')"
    );
  const [name, ...args] = python;
  if (
    spawnSync(name, [...args, "-m", "venv", ".venv"], {
      cwd: ROOT,
      stdio: "inherit",
    }).status !== 0
  )
    stop("The Python environment was not created.");
}
const lock = path.join(ROOT, "requirements.lock");
once(path.join(ROOT, ".venv", "installed"), [lock], () => {
  const args = [
    "-m",
    "pip",
    "install",
    "--disable-pip-version-check",
    "-q",
    "-r",
    lock,
  ];
  if (spawnSync(venvPython, args, { cwd: ROOT, stdio: "inherit" }).status !== 0)
    stop(
      "The Python packages were not installed. Check the connection, then try again."
    );
});
const inDashboard = (...names) =>
  names.map((name) => path.join(DASHBOARD, name));
once(
  path.join(DASHBOARD, "node_modules", ".installed"),
  inDashboard("pnpm-lock.yaml", "package.json"),
  () => run(`${PNPM} install --frozen-lockfile`, DASHBOARD)
);
const sources = inDashboard(
  "src",
  "next.config.mjs",
  "postcss.config.mjs",
  "tsconfig.json",
  "pnpm-lock.yaml"
);
once(path.join(DASHBOARD, ".next", "built"), sources, () =>
  run(`${PNPM} build`, DASHBOARD)
);

let child;
let ending = false;
function serve() {
  const next = path.join(
    DASHBOARD,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next"
  );
  child = spawn(
    process.execPath,
    [next, "start", "-H", "127.0.0.1", "-p", PORT],
    {
      cwd: DASHBOARD,
      stdio: "inherit",
    }
  );
  child.once("exit", () => {
    if (ending) process.exit(0);
    console.log("The dashboard stopped. Starting it again in 5 seconds.");
    setTimeout(serve, RESTART_MS);
  });
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.once(signal, () => {
    ending = true;
    child?.kill();
    // A server that hangs does not hear the polite signal.
    setTimeout(() => child?.kill("SIGKILL"), KILL_MS);
  });
serve();
// The Mac does not fall asleep by itself while this runs. On Windows, turn sleep off in the settings.
if (process.platform === "darwin")
  spawn("caffeinate", ["-i", "-w", String(process.pid)], {
    stdio: "ignore",
  }).on("error", () => undefined);
for (let i = 0; i < 60 && !(await isUp()); i++)
  await new Promise((resolve) => setTimeout(resolve, 1_000));
console.log(
  `\nThe dashboard is open at ${PAGE}\nKeep this window open. Ctrl+C stops it.`
);
openPage();
