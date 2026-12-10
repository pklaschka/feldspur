/**
 * Developing with one command (`vp run dev`): starts the Vite server for the UI, builds main and preload process and
 * opens Electron against the server. Changes to the UI appear at once; after changes to the main process, start
 * again. Closing the window (or Ctrl+C) ends the server too.
 *
 * In this mode the window has the React DevTools (`apps/desktop/src/main/react-devtools.ts`) and the TanStack
 * DevTools (`apps/desktop/src/renderer/shell/Devtools.tsx`). `vp run desktop` stays the way to check the real build.
 */
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "vite-plus";

// The configuration names its folders relative to the app (`root: "src/renderer"`).
process.chdir(fileURLToPath(new URL("../apps/desktop/", import.meta.url)));

// `shell`: on Windows `vp` is a .cmd file. The commands are fixed strings.
const packed = spawnSync("vp pack", { stdio: "inherit", shell: true });
if (packed.status !== 0) process.exit(packed.status ?? 1);

const server = await createServer();
await server.listen();
const url = server.resolvedUrls?.local[0];
if (!url) throw new TypeError("dev: the Vite server reports no local address");
server.printUrls();

const electron = spawn("vp run start", {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, FELDSPUR_DEV_URL: url },
});
electron.on("exit", (code) => {
  void server.close().then(() => process.exit(code ?? 0));
});
