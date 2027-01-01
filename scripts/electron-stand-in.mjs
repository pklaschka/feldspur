/**
 * Lets a script load code of the main process without Electron: `electron` becomes a module of empty objects. For
 * scripts that only compute with it, such as `gallery-preview-fixture.ts`; whatever really calls Electron fails.
 *
 *   vpx --import ./scripts/electron-stand-in.mjs scripts/<name>.ts
 */
import { registerHooks } from "node:module";

const STAND_IN_URL = "stand-in:electron";

/** What the main process imports from Electron. A name missing here stops the script as it loads. */
const ELECTRON_EXPORTS = [
  "app",
  "BrowserWindow",
  "clipboard",
  "ClipboardItem",
  "crashReporter",
  "dialog",
  "ipcMain",
  "Menu",
  "nativeTheme",
  "net",
  "powerMonitor",
  "powerSaveBlocker",
  "protocol",
  "screen",
  "session",
  "shell",
];

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier !== "electron") return nextResolve(specifier, context);
    return { url: STAND_IN_URL, shortCircuit: true };
  },
  load(url, context, nextLoad) {
    if (url !== STAND_IN_URL) return nextLoad(url, context);
    const source = ELECTRON_EXPORTS.map((name) => `export const ${name} = {};`).join("\n");
    return { format: "module", source, shortCircuit: true };
  },
});
