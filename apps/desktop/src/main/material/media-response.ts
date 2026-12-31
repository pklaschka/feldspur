/**
 * Serve original files for preview and playback, with range requests so that audio and video can be seeked. Read-only.
 *
 * The UI must not access the disk itself. It loads originals via the address `feldspur-media://source/<source id>`
 * (`getMediaUrl` in `apps/desktop/src/shared/api/index.ts`); `main.ts` looks up the path in the open project and answers with
 * `createFileResponse`. Only the file types in `MIME_TYPE_BY_FILE_EXTENSION` are served.
 */
import { createReadStream, statSync } from "node:fs";
import { Readable } from "node:stream";

const MIME_TYPE_BY_FILE_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  m4a: "audio/mp4",
  aac: "audio/aac",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  flac: "audio/flac",
};

/**
 * Response with the file's content or the requested range (206). 415 for a file type that is not served, 416 for an
 * invalid range request. `fileName` only determines the type.
 */
export function createFileResponse(path: string, fileName: string, rangeHeader: string | null): Response {
  const type = guessMediaType(fileName);
  if (!type) return new Response("File type is not served", { status: 415 });
  const size = statSync(path).size;
  const range = parseRange(rangeHeader, size);
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const [start, end] = range ?? [0, size - 1];
  const body = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream<Uint8Array>;
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
    // The UI runs under file:// (origin "null"); pdf.js loads via XHR and needs CORS for that.
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Length, Content-Range",
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  return new Response(body, { status: range ? 206 : 200, headers });
}

/**
 * Answer to a request for an original that is not there or cannot be read: the request fails like one without a
 * network. Not a 404: under a scheme of its own Chromium does not look at the status when it loads audio or video. It
 * takes the text of the answer for the content of the file and keeps it for the address, so the file would stay
 * unplayable for minutes after it has come back, until the app is started again.
 */
export function createUnreadableOriginalResponse(): Response {
  return Response.error();
}

/** MIME type if the file may be served; otherwise null. */
export function guessMediaType(fileName: string): string | null {
  const extension = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase();
  return (extension && MIME_TYPE_BY_FILE_EXTENSION[extension]) ?? null;
}

/**
 * "bytes=100-199", "bytes=100-", "bytes=-500" → [start, end] (inclusive). null = no range request (whole file),
 * "invalid" = unreadable or outside the file.
 */
export function parseRange(header: string | null, size: number): [number, number] | null | "invalid" {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === "" && match[2] === "")) return "invalid";
  let start: number;
  let end: number;
  if (match[1] === "") {
    start = Math.max(0, size - Number(match[2]));
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start > end || start >= size) return "invalid";
  return [start, end];
}
