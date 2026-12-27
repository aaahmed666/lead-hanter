#!/usr/bin/env node
// Checks the real tool on this system: starts it, saves an Arabic request through Python, moves the work away and back.
// Never on real data: it refuses a folder that already holds requests.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { stopTree } from "./stop.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = process.env.PORT ?? "3010";
const API = `http://127.0.0.1:${PORT}/api`;
const TEXT = "محتاج حد يساعدني في مشروع التخرج جامعة الملك سعود";
if (existsSync(path.join(ROOT, "data", "leads.db")))
  throw new Error("This folder holds real requests.");

const app = spawn(process.execPath, [path.join(ROOT, "run", "launch.mjs")], {
  stdio: "inherit",
  env: { ...process.env, CI: "1", PORT },
});
const check = (name, ok, detail = "") => {
  if (!ok) throw new Error(`${name} ${detail}`);
  console.log(`ok: ${name}`);
};
async function ask(route, method = "GET", body = undefined) {
  const isFile = body instanceof Blob;
  const response = await fetch(API + route, {
    method,
    headers: body && {
      "content-type": isFile ? "application/zip" : "application/json",
    },
    body: body && (isFile ? body : JSON.stringify(body)),
  });
  return {
    status: response.status,
    body: await response.json().catch(() => null),
  };
}

let failed = false;
try {
  const end = Date.now() + 8 * 60_000;
  while (
    !(await fetch(`${API}/automation`).then(
      (r) => r.ok,
      () => false
    ))
  ) {
    if (Date.now() > end) throw new Error("the dashboard did not start");
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  const request = { text: TEXT, url: "", platform: "whatsapp" };
  const added = await ask("/leads", "POST", request);
  check(
    "Arabic text goes through Python and back",
    added.body?.lead?.text === TEXT,
    JSON.stringify(added)
  );
  check(
    "the request is understood",
    added.body.lead.university === "جامعة الملك سعود"
  );
  check(
    "the alarm runs",
    (await ask("/alarm", "POST", {})).body?.played === true
  );
  check(
    "the work is given away",
    (await ask("/handoff", "POST", {})).body?.handed_over_at
  );
  check(
    "nothing is saved here meanwhile",
    (await ask("/leads", "POST", request)).body?.code === "handed_over"
  );
  check(
    "no search starts here meanwhile",
    (await ask("/search-run", "POST", {})).status === 409
  );
  const file = await (await fetch(`${API}/handoff/file`)).blob();
  check(
    "a wrong file is refused",
    (await ask("/handoff", "PUT", new Blob(["x"]))).body?.code ===
      "handoff_invalid"
  );
  const taken = await ask("/handoff", "PUT", file);
  check(
    "the work comes back from the file",
    taken.body?.handed_over_at === null,
    JSON.stringify(taken)
  );
  check(
    "a working machine is not overwritten",
    (await ask("/handoff", "PUT", file)).body?.code === "handoff_active"
  );
  check(
    "the request is still here",
    (await ask("/leads?view=all&kind=all&age=all")).status === 200
  );
} catch (error) {
  console.error(error);
  failed = true;
}
stopTree(app);
setTimeout(() => process.exit(failed ? 1 : 0), 2_000);
