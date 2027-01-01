/**
 * Lists the comments a branch writes or changes, for the review that reads comments only (AGENTS.md,
 * “Kommentar-Durchgang”).
 *
 *   vpx scripts/review/comments-for-review.ts <output folder> [base, default origin/main]
 *
 * Writes `comments.md`: each comment with its file and line, but without the code it explains. Whoever reads it has to
 * understand the comment on its own. A comment that only moved or was wrapped differently is left out.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "@babel/core";

/** The code of one file, with its path in the repository. */
export interface CommentedFile {
  path: string;
  code: string;
}

/** A comment and where it starts. */
export interface CommentForReview {
  path: string;
  /** Counted from 1. */
  lineNumber: number;
  /** Without delimiters and the `*` at the start of each line; line comments below each other are one comment. */
  commentText: string;
}

const COMMENTED_FILE = /\.(?:[cm]?[jt]sx?|css)$/;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));

/**
 * Finds the comments of the changed files whose text no file had before.
 *
 * @param baseFiles The changed files as the base has them.
 * @param changedFiles The changed files as they are now.
 */
export function getCommentsForReview(
  baseFiles: readonly CommentedFile[],
  changedFiles: readonly CommentedFile[],
): CommentForReview[] {
  const baseTexts = new Set(baseFiles.flatMap(getComments).map(({ commentText }) => joinLines(commentText)));
  return changedFiles.flatMap(getComments).filter(({ commentText }) => !baseTexts.has(joinLines(commentText)));
}

/**
 * Finds the comments of a TypeScript, JavaScript or CSS file.
 *
 * @example
 * // The code “// One\n// two.\nrun(); /* Three. *\/” has two comments:
 * // { lineNumber: 1, commentText: "One\ntwo." } and { lineNumber: 3, commentText: "Three." }
 */
export function getComments({ path, code }: CommentedFile): CommentForReview[] {
  const comments: (CommentForReview & { isLineComment: boolean; endLineNumber: number })[] = [];
  for (const { startIndex, endIndex, isLineComment } of findCommentRanges(path, code)) {
    const lineNumber = countLines(code.slice(0, startIndex));
    const comment = code.slice(startIndex, endIndex);
    const commentText = isLineComment ? comment.slice(2).trim() : getBlockCommentText(comment);
    const previousComment = comments.at(-1);
    if (isLineComment && previousComment?.isLineComment && previousComment.endLineNumber === lineNumber - 1) {
      previousComment.commentText += `\n${commentText}`;
      previousComment.endLineNumber = lineNumber;
    } else {
      comments.push({ path, lineNumber, commentText, isLineComment, endLineNumber: lineNumber });
    }
  }
  return comments.map(({ lineNumber, commentText }) => ({ path, lineNumber, commentText }));
}

function findCommentRanges(path: string, code: string) {
  if (path.endsWith(".css"))
    return [...code.matchAll(/\/\*[\s\S]*?\*\//g)].map(({ index, 0: comment }) => ({
      startIndex: index,
      endIndex: index + comment.length,
      isLineComment: false,
    }));
  const syntaxTree = parseSync(code, {
    filename: path,
    configFile: false,
    babelrc: false,
    parserOpts: { plugins: path.endsWith("x") ? ["typescript", "jsx"] : ["typescript"] },
  });
  if (!syntaxTree) throw new Error(`${path} could not be parsed`);
  return (syntaxTree.comments ?? []).map((comment) => ({
    startIndex: comment.start!,
    endIndex: comment.end!,
    isLineComment: comment.type === "CommentLine",
  }));
}

function getBlockCommentText(comment: string) {
  return comment
    .replace(/^\/\*+|\*+\/$/g, "")
    .replace(/^[ \t]*\* ?/gm, "")
    .trim();
}

function joinLines(text: string) {
  return text.replace(/\s+/g, " ");
}

function countLines(text: string) {
  return text.split("\n").length;
}

function main([outputFolder, base = "origin/main"]: string[]): void {
  if (!outputFolder)
    throw new Error("Needs the output folder: vpx scripts/review/comments-for-review.ts <folder> [base]");
  const root = join(fileURLToPath(import.meta.url), "../../..");
  const runGit = (...gitArguments: string[]) =>
    execFileSync("git", gitArguments, { cwd: root, encoding: "utf8", maxBuffer: 2 ** 28 });
  const mergeBase = runGit("merge-base", base, "HEAD").trim();
  const getChangedPaths = (changeTypes: string) =>
    runGit("diff", "--name-only", "--no-renames", `--diff-filter=${changeTypes}`, mergeBase)
      .split("\n")
      .filter((path) => COMMENTED_FILE.test(path));

  const comments = getCommentsForReview(
    getChangedPaths("MD").map((path) => ({ path, code: runGit("show", `${mergeBase}:${path}`) })),
    getChangedPaths("AM").map((path) => ({ path, code: readFileSync(join(root, path), "utf8") })),
  );

  const folder = resolve(outputFolder);
  mkdirSync(folder, { recursive: true });
  const sections = comments.map(({ path, lineNumber, commentText }) => `## ${path}:${lineNumber}\n\n${commentText}\n`);
  writeFileSync(join(folder, "comments.md"), `# New and changed comments since ${base}\n\n${sections.join("\n")}`);
  console.log(`${comments.length} new or changed comments: ${join(folder, "comments.md")}`);
}
