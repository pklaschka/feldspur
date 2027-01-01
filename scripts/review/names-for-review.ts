/**
 * Lists the names a branch introduces, for the review that reads names only (AGENTS.md, “Namens-Durchgang”).
 *
 *   vpx scripts/review/names-for-review.ts <output folder> [base, default origin/main]
 *
 * A name is new in a file that did not declare it before, unless it only moved there from another file.
 *
 * Writes two files. `names.md` shows each new name at one place that uses it, without its definition or its comment:
 * whoever reads it writes down what they take the name to mean. `definitions.md` says where each name is defined, for
 * the comparison afterwards. The names of tests and of the gallery are left out.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync, traverse, types } from "@babel/core";

/** A name and the line that declares it. */
export interface NameDeclaration {
  name: string;
  /** Counted from 1. */
  lineNumber: number;
  /** A field is read beside its owner (`device.name`), everything else stands alone. */
  isField: boolean;
}

/** The code of one file, with its path in the repository. */
export interface CodeFile {
  path: string;
  code: string;
}

/** A name that is new in a file, with that file and one place that uses it. */
export interface NameForReview extends NameDeclaration {
  path: string;
  /** Null if nothing outside the declaration uses the name. */
  usage: { path: string; excerpt: string } | null;
}

/** Lines shown before and after the line that uses a name. */
const EXCERPT_MARGIN_LINE_COUNT = 2;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));

/**
 * Finds the names that are new in a changed file: the file did not declare the name before, and more changed files
 * declare it now than before. So a name that only moved to another file is not new, but a field renamed to a word that
 * another file uses already is. A name is listed once for every file in which it is new.
 *
 * @param baseFiles the changed files as the base has them
 * @param changedFiles the changed files as they are now
 * @param allFiles every file in which a name may be used, the changed ones included
 */
export function getNamesForReview(
  baseFiles: readonly CodeFile[],
  changedFiles: readonly CodeFile[],
  allFiles: readonly CodeFile[],
): NameForReview[] {
  const baseDeclarations = getDeclarationsWithPath(baseFiles);
  const declarations = getDeclarationsWithPath(changedFiles);
  const basePathsByName = getDeclaringPathsByName(baseDeclarations);
  const pathsByName = getDeclaringPathsByName(declarations);
  const isNew = ({ name, path }: { name: string; path: string }) => {
    const basePaths = basePathsByName.get(name) ?? new Set();
    return !basePaths.has(path) && pathsByName.get(name)!.size > basePaths.size;
  };
  const declarationKeys = new Set(declarations.map(({ path, lineNumber, name }) => `${path}:${lineNumber}:${name}`));
  const codeLinesByPath = new Map(allFiles.map(({ path, code }) => [path, hideCommentsAndImports(code).split("\n")]));
  const newDeclarations = new Map(
    declarations.filter(isNew).map((declaration) => [`${declaration.path}:${declaration.name}`, declaration]),
  );
  return [...newDeclarations.values()].map((declaration) => ({
    ...declaration,
    usage: findUsage(declaration, codeLinesByPath, declarationKeys, pathsByName.get(declaration.name)!.size > 1),
  }));
}

/** Finds the names a file gives: functions, constants and types at its top level, parameters, fields and methods. */
export function getNameDeclarations({ path, code }: CodeFile): NameDeclaration[] {
  const declarations = new Map<string, NameDeclaration>();
  const add = (node: types.Node | null | undefined, isField: boolean) => {
    if (!types.isIdentifier(node) || !node.loc) return;
    const key = `${isField ? "." : ""}${node.name}`;
    if (!declarations.has(key)) declarations.set(key, { name: node.name, lineNumber: node.loc.start.line, isField });
  };
  const syntaxTree = parseSync(code, {
    filename: path,
    configFile: false,
    babelrc: false,
    parserOpts: { plugins: path.endsWith("x") ? ["typescript", "jsx"] : ["typescript"] },
  });
  if (!syntaxTree) throw new Error(`${path} could not be parsed`);
  traverse(syntaxTree, {
    Declaration(declarationNodePath) {
      const { node, parentPath } = declarationNodePath;
      if (!parentPath?.isProgram() && !parentPath?.isExportNamedDeclaration()) return;
      if (types.isVariableDeclaration(node)) for (const declarator of node.declarations) add(declarator.id, false);
      else if ("id" in node) add(node.id as types.Node | null, false);
    },
    Function({ node }) {
      for (const parameter of node.params)
        add(types.isAssignmentPattern(parameter) ? parameter.left : parameter, false);
    },
    TSPropertySignature: ({ node }) => add(node.key, true),
    TSMethodSignature: ({ node }) => add(node.key, true),
    ClassProperty: ({ node }) => add(node.key, true),
    ClassMethod: ({ node }) => add(node.key, true),
  });
  return [...declarations.values()];
}

/** Blanks out comments and imports, which would give the meaning away or show nothing; the lines stay where they are. */
export function hideCommentsAndImports(code: string): string {
  const blank = (text: string) => text.replace(/[^\n]/g, "");
  return code
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|\s)\/\/.*$/gm, "$1")
    .replace(/^(?:import|export)\s[^;=()]*?from\s+"[^"]+";/gm, blank);
}

/**
 * Finds a place that uses the name, never a line that declares it: first in another file, or, if other changed files
 * declare the same name for something of their own, first in the file itself.
 */
function findUsage(
  declaration: NameDeclaration & { path: string },
  codeLinesByPath: ReadonlyMap<string, readonly string[]>,
  declarationKeys: ReadonlySet<string>,
  isDeclaredElsewhere: boolean,
): NameForReview["usage"] {
  const { name, isField, path: declaringPath } = declaration;
  // `$` can be part of a name, and `\b` does not know it.
  const word = name.replaceAll("$", "\\$");
  const usagePattern = new RegExp(isField ? `(?:\\.|\\b)${word}\\b` : `(?<![.\\w$])${word}\\b(?!\\??:)`);
  const otherPaths = [...codeLinesByPath.keys()].filter((path) => path !== declaringPath);
  for (const path of isDeclaredElsewhere ? [declaringPath, ...otherPaths] : [...otherPaths, declaringPath]) {
    const codeLines = codeLinesByPath.get(path) ?? [];
    const lineIndex = codeLines.findIndex(
      (codeLine, index) => usagePattern.test(codeLine) && !declarationKeys.has(`${path}:${index + 1}:${name}`),
    );
    if (lineIndex < 0) continue;
    const excerpt = codeLines
      .slice(Math.max(0, lineIndex - EXCERPT_MARGIN_LINE_COUNT), lineIndex + EXCERPT_MARGIN_LINE_COUNT + 1)
      .filter((codeLine) => codeLine.trim() !== "")
      .join("\n");
    return { path, excerpt };
  }
  return null;
}

function getDeclarationsWithPath(files: readonly CodeFile[]) {
  return files.flatMap((file) => getNameDeclarations(file).map((declaration) => ({ ...declaration, path: file.path })));
}

/** The files that declare each name. */
function getDeclaringPathsByName(
  declarations: readonly { name: string; path: string }[],
): ReadonlyMap<string, ReadonlySet<string>> {
  const pathsByName = new Map<string, Set<string>>();
  for (const { name, path } of declarations) pathsByName.set(name, (pathsByName.get(name) ?? new Set()).add(path));
  return pathsByName;
}

function main([outputFolder, base = "origin/main"]: string[]): void {
  if (!outputFolder) throw new Error("Needs the output folder: vpx scripts/review/names-for-review.ts <folder> [base]");
  const root = join(fileURLToPath(import.meta.url), "../../..");
  const runGit = (...gitArguments: string[]) =>
    execFileSync("git", gitArguments, { cwd: root, encoding: "utf8", maxBuffer: 2 ** 28 });
  const mergeBase = runGit("merge-base", base, "HEAD").trim();
  const getChangedPaths = (changeTypes: string) =>
    runGit("diff", "--name-only", "--no-renames", `--diff-filter=${changeTypes}`, mergeBase)
      .split("\n")
      .filter(belongsInNameReview);
  const readFile = (path: string): CodeFile => ({ path, code: readFileSync(join(root, path), "utf8") });

  const deletedPaths = new Set(getChangedPaths("D"));
  const names = getNamesForReview(
    getChangedPaths("MD").map((path) => ({ path, code: runGit("show", `${mergeBase}:${path}`) })),
    getChangedPaths("AM").map(readFile),
    runGit("ls-files", "--cached", "--others", "--exclude-standard", "--deduplicate")
      .split("\n")
      .filter((path) => belongsInNameReview(path) && !deletedPaths.has(path))
      .map(readFile),
  );

  const folder = resolve(outputFolder);
  mkdirSync(folder, { recursive: true });
  const nameSections = names.map(
    ({ name, usage }) =>
      `## ${name}\n\n${usage ? `${usage.path}\n\n\`\`\`tsx\n${usage.excerpt}\n\`\`\`` : "Used nowhere else."}\n`,
  );
  writeFileSync(join(folder, "names.md"), `# New names since ${base}\n\n${nameSections.join("\n")}`);
  const definitionLines = names.map(({ name, path, lineNumber }) => `- ${name}: ${path}:${lineNumber}`);
  writeFileSync(join(folder, "definitions.md"), `# Where they are defined\n\n${definitionLines.join("\n")}\n`);
  console.log(`${names.length} new names: ${join(folder, "names.md")}, ${join(folder, "definitions.md")}`);
}

function belongsInNameReview(path: string) {
  return /\.tsx?$/.test(path) && !/\.d\.ts$|\.test\.tsx?$|(?:^|\/)(?:test|gallery)\//.test(path);
}
