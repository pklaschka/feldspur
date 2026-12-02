/**
 * Standbilder für Einsatztranskript und Montage: Fotos verkleinert, Tagebuch-Rahmen ausgeschnitten.
 * Läuft über ffmpeg, die Originale bleiben unberührt.
 *
 * Einordnung: Schritt „Ausgeben“. Aufgerufen von `stillOf` in `packages/media/src/export.ts` für die Bilder im
 * Einsatztranskript. Für Formate, die ffmpeg nicht kann (PDF), bittet `stillOf` stattdessen die Oberfläche um ein
 * Bild.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Source } from "@feldspur/core";
import type { ImageRef } from "./session-transcript.ts";
import { runTool, STILL_TIMEOUT_MS } from "./process.ts";
import { defineErrors, type ErrorsOf, outside } from "@feldspur/core/errors";

const E = defineErrors("media/stills", {
  stillUnreadable: outside<{ fileName: string }>(),
});
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type StillsErrors = ErrorsOf<typeof E>;

/** Fertiges Standbild: JPEG-Daten und Größe in Pixeln. */
export interface Still {
  data: Buffer;
  width: number;
  height: number;
}

const RASTER = /\.(jpe?g|png|webp|tiff?|bmp|gif|heic|heif)$/i;

/** Lässt sich der Ausschnitt mit ffmpeg erzeugen? PDFs nicht (dafür bräuchte es einen PDF-Renderer). */
export function canRenderStill(src: Source): boolean {
  return RASTER.test(src.fileName);
}

/** Größe aus dem JPEG-Kopf (SOF-Marker). */
export function jpegSize(buf: Buffer): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1]!;
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

/**
 * Standbild als JPEG, höchstens maxWidth breit. Ein Rahmen (relative Koordinaten)
 * schneidet den Ausschnitt aus. Gibt null zurück, wenn die Datei kein Rasterbild ist.
 */
export async function renderStill(
  src: Source,
  ref: ImageRef,
  outDir: string,
  /** `name`: Dateiname ohne Endung in `outDir` (dem Arbeitsordner der Ausgabe). */
  opts: { maxWidth?: number; name: string; signal?: AbortSignal },
): Promise<Still | null> {
  if (!canRenderStill(src)) return null;
  const maxW = opts.maxWidth ?? 1000;
  const r = ref.region;
  const filters: string[] = [];
  // Ein Rahmen über (fast) das ganze Bild braucht keinen Zuschnitt.
  if (r && (r.w < 0.999 || r.h < 0.999)) {
    const f = (v: number) => v.toFixed(5);
    filters.push(`crop=iw*${f(r.w)}:ih*${f(r.h)}:iw*${f(r.x)}:ih*${f(r.y)}`);
  }
  // Nie vergrößern; gerade Maße für spätere Videonutzung.
  filters.push(`scale='min(${maxW},iw)':-2`);
  const out = join(outDir, `${opts.name}.jpg`);
  await runTool(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      src.originalPath,
      "-vf",
      filters.join(","),
      "-frames:v",
      "1",
      "-q:v",
      "3",
      out,
    ],
    { signal: opts.signal, timeoutMs: STILL_TIMEOUT_MS },
  );
  const data = await readFile(out);
  const size = jpegSize(data);
  if (!size) throw E.stillUnreadable({ fileName: src.fileName });
  return { data, ...size };
}
