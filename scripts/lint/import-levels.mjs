/**
 * What the lower levels of the code may import, for the rules `feldspur/shared-files` and `feldspur/model-files`
 * (`feldspur.mjs`). Both levels are used from everywhere, so they must not bring along what only one place can offer
 * (#450):
 *
 * - A shared file runs everywhere: in the main process, in the UI and in scripts. It loads only files that do so too.
 *   Types are gone once the code runs, so it may take them from anywhere. Its name says so (`*.shared.ts`), except in
 *   `apps/desktop/src/shared`, where the whole folder is shared.
 * - A model (a folder called `model`) holds the types and pure functions of its module. The code that shows and changes
 *   things works with the model, never the other way round, not even for a type.
 */
import { isShared } from "./folder-circles.mjs";

/** The folder whose files are all shared, whatever their names. */
const SHARED_TREE = /\/apps\/[^/]+\/src\/shared\//;

/** Packages that need neither Node nor Electron nor a browser; the core offers its files one by one for that. */
const SHARED_PACKAGE = /^@feldspur\/(?:core|media)\/[\w-]+$/;

/** What a model may use besides other models: the texts, the types shared with the main process, the core. */
const MODEL_FOLDER = /\/(?:model|i18n|shared)\//;
const MODEL_PACKAGE = /^@(?:feldspur|lingui)\//;

/** Names that exist only in Node or only in a browser. */
export const ENVIRONMENT_NAMES = new Set(
  [
    ["process", "Buffer", "require", "module", "__dirname", "__filename"],
    ["window", "document", "navigator", "location", "localStorage", "sessionStorage"],
  ].flat(),
);

/** Whether a file must run everywhere, by its name or by its folder. */
export function runsEverywhere(path) {
  return isShared(path) || SHARED_TREE.test(path);
}

/** Checks an import of a shared file, given the path it leads to; returns the message text, or null if it is fine. */
export function sharedImportProblem(source, target, { isTypeOnly }) {
  if (isTypeOnly || (source.startsWith(".") ? runsEverywhere(target) : SHARED_PACKAGE.test(source))) return null;
  return `A shared file (\`*.shared.ts\` or in \`apps/desktop/src/shared\`) runs everywhere, so it loads only shared files; \`${source}\` may need Node, Electron or a browser. Instead move what is needed into a \`.shared.ts\` file of its own, or import only its type (\`import type\`).`;
}

/** Checks an import of a model file, given the path it leads to; returns the message text, or null if it is fine. */
export function modelImportProblem(source, target) {
  if (source.startsWith(".") ? MODEL_FOLDER.test(target) || isShared(target) : MODEL_PACKAGE.test(source)) return null;
  return `A model holds types and pure functions and depends on nothing that shows or changes something; \`${source}\` is not part of a model. Instead move the type or function from there into the model, and let the code there import it (AGENTS.md, “Ordner hängen nicht im Kreis voneinander ab”).`;
}
