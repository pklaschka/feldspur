/**
 * Lists the new and changed functions that could be in a model but are not, for the review that reads them one by one
 * (AGENTS.md, “Funktions-Durchgang”).
 *
 *   vpx scripts/review/functions-for-review.ts <output folder> [base, default origin/main]
 *
 * The lint rule `feldspur/movable-function` finds them: functions that use nothing a model may not use. That rule is off
 * in `vite.config.ts`, because most of them are in the right place; only a reader can tell. Writes `functions.md`: each
 * function with its comment, its code and the functions elsewhere that resemble it most, which may do the same already.
 * Tests, the gallery and example data are left out.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "@babel/core";

/** A function at the top level of a file, with the lines it is on (counted from 1) and its comment. */
export interface CodeFunction {
  path: string;
  name: string;
  startLineNumber: number;
  endLineNumber: number;
  comment: string;
  code: string;
}

/** Another function and how much it resembles the one in question, from 0 to 1. */
export interface SimilarFunction {
  codeFunction: CodeFunction;
  similarity: number;
}

/** What `vp lint --format json` prints, as far as it is read here. */
interface LintReport {
  // retired: the field is called that in the output of Oxlint
  diagnostics: { code: string; filename: string; message: string; labels: { span: { line: number } }[] }[];
}

/** From this similarity on, two functions are worth a look side by side. */
const MIN_SIMILARITY = 0.3;
const MAX_SIMILAR_FUNCTIONS = 3;

/** The source that is reviewed, as folders in the repository. */
const SOURCE_FOLDERS = ["apps/desktop/src", "packages/core/src", "packages/media/src"];

const ROOT = join(fileURLToPath(import.meta.url), "../../..");

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));

/** Finds the functions at the top level of a file, exported or not. */
export function getFunctions(path: string, code: string): CodeFunction[] {
  const syntaxTree = parseSync(code, {
    filename: path,
    configFile: false,
    babelrc: false,
    parserOpts: { plugins: path.endsWith("x") ? ["typescript", "jsx"] : ["typescript"] },
  });
  if (!syntaxTree) throw new Error(`${path} could not be parsed`);
  return syntaxTree.program.body.flatMap((statement) => {
    const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
    if (declaration?.type !== "FunctionDeclaration" || !declaration.id) return [];
    const comment = statement.leadingComments?.at(-1);
    return {
      path,
      name: declaration.id.name,
      startLineNumber: declaration.loc!.start.line,
      endLineNumber: declaration.loc!.end.line,
      comment: comment ? code.slice(comment.start!, comment.end!) : "",
      code: code.slice(statement.start!, statement.end!),
    };
  });
}

/** Reads the numbers of the lines a diff without context (`git diff --unified=0`) adds or changes, by file. */
export function getChangedLineNumbers(diff: string): ReadonlyMap<string, ReadonlySet<number>> {
  const lineNumbersByPath = new Map<string, Set<number>>();
  let path = "";
  for (const diffLine of diff.split("\n")) {
    if (diffLine.startsWith("+++ b/")) path = diffLine.slice("+++ b/".length);
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(diffLine);
    if (!hunk) continue;
    const lineNumbers = lineNumbersByPath.get(path) ?? new Set();
    for (let offset = 0; offset < Number(hunk[2] ?? 1); offset++) lineNumbers.add(Number(hunk[1]) + offset);
    lineNumbersByPath.set(path, lineNumbers);
  }
  return lineNumbersByPath;
}

/**
 * Creates a search for the functions that resemble a given one: those that share the most words with it, in names and
 * texts alike. A word counts for more the fewer functions use it.
 */
export function createSimilarFunctionSearch(
  codeFunctions: readonly CodeFunction[],
): (codeFunction: CodeFunction) => SimilarFunction[] {
  const functionCountByWord = new Map<string, number>();
  const wordsByFunction = new Map(codeFunctions.map((codeFunction) => [codeFunction, getWords(codeFunction.code)]));
  for (const words of wordsByFunction.values())
    for (const word of words) functionCountByWord.set(word, (functionCountByWord.get(word) ?? 0) + 1);
  const getWeight = (words: Iterable<string>) =>
    [...words].reduce((sum, word) => sum + Math.log(codeFunctions.length / (functionCountByWord.get(word) ?? 1)), 0);
  return (codeFunction) => {
    const words = getWords(codeFunction.code);
    return codeFunctions
      .filter(({ path, name }) => path !== codeFunction.path || name !== codeFunction.name)
      .map((other) => {
        const otherWords = wordsByFunction.get(other)!;
        const sharedWords = [...words].filter((word) => otherWords.has(word));
        const similarity = getWeight(sharedWords) / getWeight(new Set([...words, ...otherWords]));
        return { codeFunction: other, similarity };
      })
      .filter(({ similarity }) => similarity >= MIN_SIMILARITY)
      .toSorted((a, b) => b.similarity - a.similarity)
      .slice(0, MAX_SIMILAR_FUNCTIONS);
  };
}

/** The words of a piece of code, taken apart at capitals: `fileLabels.at(-1)` has “file”, “labels” and “at”. */
function getWords(code: string): Set<string> {
  const names = code.match(/[\p{L}_$][\p{L}\d_$]*/gu) ?? [];
  return new Set(
    names.flatMap((name) =>
      name
        .replace(/([a-z\d])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .split(/[ _]+/),
    ),
  );
}

function main([outputFolder, base = "origin/main"]: string[]): void {
  if (!outputFolder)
    throw new Error("Needs the output folder: vpx scripts/review/functions-for-review.ts <folder> [base]");
  const runGit = (...gitArguments: string[]) =>
    execFileSync("git", gitArguments, { cwd: ROOT, encoding: "utf8", maxBuffer: 2 ** 28 });
  const mergeBase = runGit("merge-base", base, "HEAD").trim();
  const changedLineNumbers = getChangedLineNumbers(runGit("diff", "--unified=0", mergeBase, "--", ...SOURCE_FOLDERS));
  const allFunctions = runGit("ls-files", ...SOURCE_FOLDERS)
    .split("\n")
    .filter(belongsInFunctionReview)
    .flatMap((path) => getFunctions(path, readFileSync(join(ROOT, path), "utf8")));
  const functionsByPlace = new Map(
    allFunctions.map((codeFunction) => [`${codeFunction.path}:${codeFunction.startLineNumber}`, codeFunction]),
  );

  const changedPaths = [...changedLineNumbers.keys()].filter(belongsInFunctionReview);
  const functionsForReview = listMovablePlaces(changedPaths)
    .flatMap((place) => functionsByPlace.get(place) ?? [])
    .filter(({ path, startLineNumber, endLineNumber }) =>
      [...changedLineNumbers.get(path)!].some((line) => line >= startLineNumber && line <= endLineNumber),
    );
  const findSimilarFunctions = createSimilarFunctionSearch(allFunctions);
  const sections = functionsForReview.map((codeFunction) => {
    const similarLines = findSimilarFunctions(codeFunction).map(
      ({ codeFunction: { name, path, startLineNumber }, similarity }) =>
        `- ${name}: ${path}:${startLineNumber} (${Math.round(similarity * 100)} %)`,
    );
    const { name, path, startLineNumber, comment, code } = codeFunction;
    return [
      `## ${name}\n\n${path}:${startLineNumber}\n`,
      `\`\`\`ts\n${comment ? `${comment}\n` : ""}${code}\n\`\`\`\n`,
      similarLines.length > 0 ? `Resembles:\n\n${similarLines.join("\n")}\n` : "Resembles no other function.\n",
    ].join("\n");
  });

  const folder = resolve(outputFolder);
  mkdirSync(folder, { recursive: true });
  const file = join(folder, "functions.md");
  writeFileSync(file, `# Functions since ${base} that could be in a model\n\n${sections.join("\n")}`);
  console.log(`${functionsForReview.length} functions: ${file}`);
}

/** Runs the lint rule that is off otherwise, and returns where it finds a function: `<path>:<line>`. */
function listMovablePlaces(paths: readonly string[]): string[] {
  if (paths.length === 0) return [];
  const configFolder = mkdtempSync(join(tmpdir(), "feldspur-functions-"));
  try {
    const configFile = join(configFolder, "lint.json");
    const plugin = { name: "feldspur", specifier: join(ROOT, "scripts/lint/feldspur.mjs") };
    const rules = { "feldspur/movable-function": "warn" };
    writeFileSync(configFile, JSON.stringify({ jsPlugins: [plugin], categories: { correctness: "off" }, rules }));
    const lintArguments = ["lint", "--config", configFile, "--format", "json", ...paths];
    const lintRun = spawnSync(join(ROOT, "node_modules/.bin/vp"), lintArguments, {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 2 ** 28,
    });
    if (lintRun.status !== 0) throw new Error(`vp lint failed: ${lintRun.stdout}${lintRun.stderr}`);
    const { diagnostics } = JSON.parse(lintRun.stdout) as LintReport;
    return diagnostics.map(({ filename, labels }) => `${filename}:${labels[0]!.span.line}`).toSorted();
  } finally {
    rmSync(configFolder, { recursive: true, force: true });
  }
}

function belongsInFunctionReview(path: string) {
  return /\.tsx?$/.test(path) && !/\.d\.ts$|\.test\.tsx?$|\/(?:test|gallery|mocks)\//.test(path);
}
