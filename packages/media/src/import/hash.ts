/**
 * Checksum (SHA-256) of a file. It proves that a source is still the same original file.
 *
 * Context: computed when collecting (`packages/media/src/import/import.ts`), when checking and finding originals again
 * (`packages/media/src/import/integrity.ts`) and for the export's checksum list (`packages/media/src/export/export-checksums.ts`).
 */
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";

export interface HashOptions {
  /** Aborts reading (throws an AbortError); needed for videos several hours long. */
  abortSignal?: AbortSignal;
  /** Bytes read so far, for progress displays. */
  onBytes?: (bytes: number) => void;
}

/** SHA-256 of a file, streamed (also for videos several hours long). */
export async function computeFileSha256(path: string, options: HashOptions = {}): Promise<string> {
  const hash = createHash("sha256");
  let bytes = 0;
  options.abortSignal?.throwIfAborted();
  for await (const chunk of createReadStream(path, { highWaterMark: 1 << 20, signal: options.abortSignal })) {
    hash.update(chunk as Buffer);
    bytes += (chunk as Buffer).length;
    options.onBytes?.(bytes);
  }
  return hash.digest("hex");
}
