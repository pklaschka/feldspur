/**
 * Lets a script import a file as its text (`import … from "./app-icon.svg?raw"`), as Vite does by itself: `vpx` takes
 * every file for code. Needed by each script that runs the media package from its source, whose viewer carries a
 * drawing (`packages/media/src/viewer/app-icon.svg`):
 *
 *   vpx --import ./scripts/raw-imports.mjs scripts/<name>.ts
 */
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith("?raw")) return nextLoad(url, context);
    const text = readFileSync(fileURLToPath(url), "utf8");
    return { format: "module", source: `export default ${JSON.stringify(text)};`, shortCircuit: true };
  },
});
