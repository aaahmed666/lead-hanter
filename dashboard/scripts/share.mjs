#!/usr/bin/env node
// Opens the running dashboard to the people added under "Who works with you", through a free Cloudflare link.
// The link lives as long as this command, and changes each time. Each person enters with their own link.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const PORT = 3010;
const team = new URL("../../data/team.json", import.meta.url);
const share = new URL("../../data/share.json", import.meta.url);
const members = existsSync(team) ? (JSON.parse(readFileSync(team, "utf8")).members ?? []) : [];
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
if (!members.length) fail(`أضف شخصًا أولًا من http://127.0.0.1:${PORT}/search`);
// A build from before the accounts would let anyone in, so make sure this one asks who is there.
const outside = await fetch(`http://127.0.0.1:${PORT}/api/leads`, { headers: { "cf-ray": "check" } }).catch(
  () => null,
);
if (!outside) fail("اللوحة لا تعمل. شغّل pnpm start أولًا.");
if (outside.status !== 401) fail("هذه النسخة قديمة وتفتح للجميع. شغّل pnpm build ثم pnpm start.");

const tunnel = ["cloudflared", "tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${PORT}`];
// caffeinate keeps a Mac from sleeping while the link is open.
const [command, ...args] = process.platform === "darwin" ? ["caffeinate", "-ims", ...tunnel] : tunnel;
const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
let shown = false;
child.stderr.setEncoding("utf8").on("data", (text) => {
  const link = !shown && text.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0];
  if (link) {
    shown = true;
    // The dashboard shows each person's own link while this file is there.
    writeFileSync(share, JSON.stringify({ url: link }));
    console.log(`
اللوحة مفتوحة. انسخ رابط كل شخص من http://127.0.0.1:${PORT}/search
يعمل ما دام هذا الأمر مفتوحًا، ويتغير كل مرة. أوقفه بـ Ctrl+C.`);
  }
  for (const line of text.split("\n")) if (/ ERR /.test(line)) console.error(line);
});
child.once("error", () =>
  fail("ثبّت cloudflared أولًا: brew install cloudflared، وعلى Windows: winget install Cloudflare.cloudflared"),
);
child.once("exit", (code) => process.exit(code ?? 0));
process.once("exit", () => rmSync(share, { force: true }));
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => child.kill(signal));
