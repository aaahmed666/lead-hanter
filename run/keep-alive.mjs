#!/usr/bin/env node
// Keeps the dashboard and its outside link working. Every minute it asks the pages a person opens, from this
// machine and through the link, starts again what stopped answering, and tells the owner on Telegram.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stopTree } from "./stop.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = process.env.PORT ?? "3010";
const PAGE = `http://127.0.0.1:${PORT}`;
const EVERY_MS = 60_000;
const ANSWER_MS = 20_000;
/** After a check that failed, look again soon. */
const RECHECK_MS = 10_000;
const FAILS = 3;
/** A new link ends the old ones, so a slow connection gets time to come back. */
const LINK_FAILS = 12;
/** The first start installs and builds. Cloudflare can take a quarter of an hour to publish a new address. */
const START_MS = 10 * 60_000;
const LINK_START_MS = 20 * 60_000;
/** Each start asks Cloudflare for a new address, and asking too often gets refused. */
const LINK_MAX_WAIT_MS = 60 * 60_000;
const SEARCH_STALE_MS = 3 * 3_600_000;
const ONLINE = "https://www.cloudflare.com/cdn-cgi/trace";
const SHARE = path.join(ROOT, "data", "share.json");
const TOLD = path.join(ROOT, "data", "told-link");
const isWindows = process.platform === "win32";
const python = path.join(
  ROOT,
  ".venv",
  ...(isWindows ? ["Scripts", "python.exe"] : ["bin", "python"])
);

const log = (text) => console.log(`${new Date().toISOString()} ${text}`);
const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const shareUrl = () => {
  try {
    return JSON.parse(read(SHARE)).url ?? null;
  } catch {
    return null;
  }
};
const statusOf = (url) =>
  fetch(url, {
    signal: AbortSignal.timeout(ANSWER_MS),
    redirect: "manual",
  }).then(
    async (response) => {
      await response.arrayBuffer();
      return response.status;
    },
    () => 0
  );
const ask = (route) =>
  fetch(`${PAGE}/api${route}`, { signal: AbortSignal.timeout(ANSWER_MS) }).then(
    (response) => (response.ok ? response.json() : null),
    () => null
  );

/** To the owner's own chat with the bot. True when it arrived. */
function tellOwner(text) {
  return new Promise((resolve) => {
    const child = spawn(python, ["main.py", "--telegram"], {
      cwd: ROOT,
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
    });
    let answer = "";
    child.stdout.on("data", (chunk) => (answer += chunk));
    child.stdin.on("error", () => undefined);
    child.once("error", () => resolve(false));
    child.once("close", () => resolve(answer.includes('"sent": true')));
    child.stdin.end(JSON.stringify({ step: "owner", text }));
  });
}

/** One program that is started, checked, and started again after some checks without an answer. */
function service(name, script, check, startMs, maxFails, maxWaitMs = 0) {
  let child = null;
  let startedAt = 0;
  let fails = 0;
  let wasDown = false;
  /** Answered since it was started, so it needs no more time to start. */
  let hasAnswered = false;
  /** Starts in a row that never answered. Each one doubles the wait before the next. */
  let badStarts = 0;
  const start = () => {
    badStarts = startedAt && !hasAnswered ? badStarts + 1 : 0;
    startedAt = Date.now();
    hasAnswered = false;
    log(`starting ${name}`);
    const one = spawn(process.execPath, [path.join(ROOT, script)], {
      cwd: path.join(ROOT, "dashboard"),
      stdio: ["ignore", "inherit", "inherit"],
      env: { ...process.env, CI: "1", PORT },
      windowsHide: true,
    });
    child = one;
    const gone = () => {
      if (child === one) child = null;
    };
    one.once("exit", gone).once("error", gone);
  };
  return {
    stop: () => stopTree(child),
    async tend() {
      if (await check()) {
        fails = 0;
        hasAnswered = true;
        if (wasDown) await tellOwner(`${name}: رجع يشتغل.`);
        wasDown = false;
        return true;
      }
      if (child && !hasAnswered && Date.now() - startedAt < startMs) return false;
      const wait = Math.min(maxWaitMs, startMs * 2 ** badStarts);
      if (startedAt && !hasAnswered && Date.now() - startedAt < wait) return false;
      if (child && ++fails < maxFails) return false;
      if (startedAt && !wasDown) {
        wasDown = true;
        await tellOwner(`${name}: وقف، وبشغّله تاني دلوقتي.`);
      }
      fails = 0;
      log(`${name} does not answer`);
      if (child) stopTree(child);
      else start();
      return false;
    },
  };
}

const dashboard = service(
  "اللوحة",
  "run/launch.mjs",
  async () =>
    (await statusOf(`${PAGE}/api/today`)) === 200 &&
    (await statusOf(`${PAGE}/today`)) === 200,
  START_MS,
  FAILS
);
// 401 is the right answer from outside: the page is there, and asks who is it.
const link = service(
  "لينك الموبايل",
  "dashboard/scripts/share.mjs",
  async () => {
    const url = shareUrl();
    if (url === null) return false;
    const status = await statusOf(`${url}/api/today`);
    // No answer at all while the internet is down says nothing about the link.
    return status === 401 || (status === 0 && !(await statusOf(ONLINE)));
  },
  LINK_START_MS,
  LINK_FAILS,
  LINK_MAX_WAIT_MS
);

/** The address changes at each start, so the old links end. */
async function sendNewLinks() {
  const url = shareUrl();
  if (!url || read(TOLD) === url) return;
  const members = (await ask("/team"))?.members.filter((one) => one.link) ?? [];
  if (!members.length) return;
  const lines = members.map(({ name, link }) => `${name}:\n${link}`);
  const text = `لينكات الموقع الجديدة، والقديمة وقفت. كل لينك لصاحبه بس:\n\n${lines.join("\n\n")}`;
  if (await tellOwner(text)) writeFileSync(TOLD, url, { mode: 0o600 });
}

let warned = false;
/** The page can answer while no search brings anything, so that is checked too. */
async function checkSearch() {
  const [settings, run] = await Promise.all([
    ask("/automation"),
    ask("/search-run"),
  ]);
  if (!settings?.auto_search || !run) return;
  const last = Date.parse(run.finished_at ?? run.started_at ?? "");
  const isStale =
    run.ok === false ||
    (!Number.isNaN(last) &&
      Date.now() - last > SEARCH_STALE_MS + settings.every_hours * 3_600_000);
  if (isStale && !warned)
    await tellOwner(
      "الموقع شغال، بس آخر بحث ماكملش. افتح صفحة البحث: ممكن يكون فيه CAPTCHA مستنياك."
    );
  warned = isStale;
}

let ending = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.once(signal, () => {
    ending = true;
    link.stop();
    dashboard.stop();
    setTimeout(() => process.exit(0), 3_000);
  });
while (!ending) {
  let isWell = await dashboard.tend();
  if (isWell && !ending) {
    await checkSearch();
    if ((await ask("/team"))?.members.length) {
      isWell = await link.tend();
      if (isWell) await sendNewLinks();
    }
  }
  await new Promise((resolve) => setTimeout(resolve, isWell ? EVERY_MS : RECHECK_MS));
}
