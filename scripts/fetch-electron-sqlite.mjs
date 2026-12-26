/**
 * Copies the bundled better-sqlite3 library to
 * apps/desktop/native/<platform>-<arch>/.
 *
 * Since better-sqlite3 13 the library uses N-API: the same file runs in Node (tests)
 * and in Electron, no rebuild is needed. The bundled app finds it only via
 * `nativeBinding` (see ProjectStore, `packages/core/src/db/store.ts`).
 *
 * Call: `vp run @feldspur/desktop#native` (script `native` in apps/desktop/package.json). From there
 * `scripts/package-desktop.mjs` takes the file into the installer.
 */
import { cpSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const desktop = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "desktop");
const require = createRequire(join(desktop, "package.json"));
const sqliteFolder = dirname(require.resolve("better-sqlite3/package.json"));

const platform = process.env.npm_config_platform ?? process.platform;
const arch = process.env.npm_config_arch ?? process.arch;

const out = join(desktop, "native", `${platform}-${arch}`);
mkdirSync(out, { recursive: true });
cpSync(join(sqliteFolder, "prebuilds", `${platform}-${arch}.node`), join(out, "better_sqlite3.node"));
console.log(`better-sqlite3 (${platform}-${arch}) → ${out}`);
