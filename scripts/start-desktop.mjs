// Starts the built, unpackaged app in Electron (`vp run start` in `apps/desktop`, called by `vp run desktop` and
// `vp run dev`): like `electron .`, on macOS with the app's language (`mac-language.mjs`), which there comes from
// Electron's own bundle otherwise. Further arguments go on to the app.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { getMacLanguageArguments } from "./mac-language.mjs";

const desktopFolder = fileURLToPath(new URL("../apps/desktop/", import.meta.url));
// In plain Node the package `electron` is the path of its program.
const electronPath = createRequire(new URL("../apps/desktop/package.json", import.meta.url))("electron");

const electron = spawn(
  electronPath,
  [desktopFolder, ...getMacLanguageArguments(process.platform), ...process.argv.slice(2)],
  {
    stdio: "inherit",
  },
);
// Ctrl+C reaches both processes; this one waits, so the app can still save and close.
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => electron.kill(signal));
electron.on("exit", (code) => process.exit(code ?? 1));
