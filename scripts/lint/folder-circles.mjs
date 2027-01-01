/**
 * Circles between neighbouring folders, for the rule `feldspur/no-folder-circles` (`feldspur.mjs`): folder A needs
 * folder B, and B needs A, directly or around several corners. Then neither can be read, tested or moved without the
 * other, and at least one file is usually in the wrong place: often a type or a pure function (the model) next to the
 * code that works with it (the controller) (#450).
 *
 * At every level of a source tree, a subfolder counts as one thing with everything in it, a file next to it as another.
 * What runs everywhere (`*.shared.ts`, with `index.shared.ts` as its door) counts apart from the rest of its folder:
 * once the code runs, it does not depend on it. That it may take types from there stays out of account. Circles among
 * the files of one folder are not meant here.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

/** `import … from "…"`, `export … from "…"` and `import "…"` at the start of a line, and `import("…")` anywhere. */
const IMPORT = /(?:^(?:import|export)\b[^;"']*?\bfrom\s+|^import\s+|\bimport\()"(\.[^"]+)"/gm;

/** How long the imports of a source tree are remembered: one run of the linter, but not a whole day in the editor. */
const MAX_AGE_MS = 10_000;

/** What the folders of each source tree need of each other, with the time it was read. */
const cachedNeeds = new Map();

/**
 * Finds the way back that makes an import part of a circle.
 *
 * @param tree The source tree with a “/” at the end, such as `…/packages/media/src/`.
 * @param file The importing file.
 * @param target The imported file.
 * @returns The names along the circle, the first one again at the end; null if there is none.
 */
export function findFolderCircle(tree, file, target) {
  const step = getStep(file.slice(tree.length), target.slice(tree.length));
  if (!step) return null;
  const needsByLevel = getNeedsByLevel(tree);
  return findCircle(needsByLevel.get(step.level), step);
}

/** Whether a file is written to run everywhere, or is the door for such files. */
export function isShared(path) {
  return /\.shared\.tsx?$/.test(path);
}

/** What each folder and file needs of its neighbours, by the folder in which they are side by side. */
function getNeedsByLevel(tree) {
  const cached = cachedNeeds.get(tree);
  if (cached && Date.now() - cached.readAt < MAX_AGE_MS) return cached.needsByLevel;
  const needsByLevel = new Map();
  for (const file of listCodeFiles(tree)) {
    for (const [, source] of readFileSync(join(tree, file), "utf8").matchAll(IMPORT)) {
      const step = getStep(file, posix.join(posix.dirname(file), source));
      if (!step) continue;
      if (!needsByLevel.has(step.level)) needsByLevel.set(step.level, new Map());
      const needs = needsByLevel.get(step.level);
      if (!needs.has(step.from)) needs.set(step.from, new Set());
      needs.get(step.from).add(step.to);
    }
  }
  cachedNeeds.set(tree, { needsByLevel, readAt: Date.now() });
  return needsByLevel;
}

/** The code files of a source tree, as paths within it. */
function listCodeFiles(tree) {
  return readdirSync(tree, { recursive: true })
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => /\.tsx?$/.test(path) && !path.endsWith(".d.ts"));
}

/**
 * An import as a step between two neighbours: the folder in which the two paths diverge, and what is there on either
 * side. Null for an import within one folder's own files or out of the source tree.
 */
function getStep(file, target) {
  if (target.startsWith("..")) return null;
  const fileParts = file.split("/");
  const targetParts = target.split("/");
  let depth = 0;
  while (fileParts[depth] === targetParts[depth] && depth < Math.min(fileParts.length, targetParts.length) - 1) depth++;
  const from = getNeighbour(fileParts, depth, file);
  const to = getNeighbour(targetParts, depth, target);
  return from === to ? null : { level: fileParts.slice(0, depth).join("/"), from, to };
}

/** What is at a depth of a path: a file with its name, a folder with a “/”, its shared part named separately. */
function getNeighbour(parts, depth, path) {
  if (depth === parts.length - 1) return parts[depth];
  return `${parts[depth]}/${isShared(path) ? "*.shared.ts" : ""}`;
}

/** The shortest way from where a step leads back to where it began; null without one or if only files are on it. */
function findCircle(needs, { from, to }) {
  const previous = new Map([[to, null]]);
  const queue = [to];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === from) break;
    for (const next of needs?.get(current) ?? []) {
      if (previous.has(next)) continue;
      previous.set(next, current);
      queue.push(next);
    }
  }
  if (!previous.has(from)) return null;
  const circle = [];
  for (let place = from; place !== null; place = previous.get(place)) circle.unshift(place);
  circle.unshift(from);
  return circle.some((place) => place.includes("/")) ? circle : null;
}
