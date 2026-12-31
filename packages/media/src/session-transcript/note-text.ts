/**
 * Content of note files (.txt, .md), so they can appear as context in the session transcript. The original file is read
 * (originals are never changed); a small cache avoids reading again.
 *
 * Context: called by `packages/media/src/session-transcript/context.ts`, which assembles the context items. The text is not taken into the
 * project file: if the note file changes, the next session transcript changes with it.
 */
import { readFileSync, statSync } from "node:fs";
import type { Source } from "@feldspur/core";

/** Nothing larger is read in: a note for the context is a few pages of text, not a book. */
const MAX_BYTES = 512 * 1024;
/**
 * Per path the most recently read text; `stamp` (size and modification time) shows whether the file is still the same.
 */
const cache = new Map<string, { stamp: string; text: string | null }>();

/** Text of a note file; null if it is missing, too large or not plain text. */
export function getNoteText(source: Pick<Source, "sourceKind" | "fileName" | "originalPath">): string | null {
  if (!isPlainText(source)) return null;
  let stamp: string;
  try {
    const stats = statSync(source.originalPath);
    if (!stats.isFile() || stats.size > MAX_BYTES) return null;
    stamp = `${stats.size}:${stats.mtimeMs}`;
  } catch {
    return null;
  }
  const hit = cache.get(source.originalPath);
  if (hit?.stamp === stamp) return hit.text;
  let text: string | null;
  try {
    // Remove the BOM (e.g. from Windows editors) and normalize line endings to \n.
    text = readFileSync(source.originalPath, "utf8").replace(/^﻿/, "").replace(/\r\n?/g, "\n").trimEnd();
  } catch {
    text = null;
  }
  cache.set(source.originalPath, { stamp, text });
  return text;
}

/** Can the content of this source be read as text? */
export function isPlainText(source: Pick<Source, "sourceKind" | "fileName">): boolean {
  return source.sourceKind === "note" && /\.(txt|md|markdown)$/i.test(source.fileName);
}
