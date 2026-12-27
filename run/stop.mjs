// Stops a program this tool started, with everything that program started.
import { spawn } from "node:child_process";

export function stopTree(child) {
  if (!child?.pid) return;
  if (process.platform !== "win32") {
    child.kill();
    return;
  }
  // Windows ends only the one process, and the server under it would keep the port.
  spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
    stdio: "ignore",
    windowsHide: true,
  }).once("error", () => child.kill());
}
