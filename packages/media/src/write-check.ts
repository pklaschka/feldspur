/**
 * Schreiben für die Ausgabe: Vorabprüfung bestehender Zieldateien und verständliche Meldungen zu Schreibfehlern.
 *
 * Einordnung: Schritt „Ausgeben“, benutzt von `exportSession` (`packages/media/src/export.ts`). Der Fall, um den
 * es vor allem geht: Eine frühere Ausgabe im selben Ordner ist noch in Word, Excel oder MAXQDA geöffnet.
 */
import { open } from "node:fs/promises";
import { basename, dirname, resolve, sep } from "node:path";
import { defineErrors, type ErrorsOf, outside } from "@feldspur/core/errors";

const E = defineErrors("media/write-check", {
  fileOpenElsewhere: outside<{ file: string }>(),
  someFileOpenElsewhere: outside(),
  diskFull: outside(),
  noWriteAccess: outside<{ dir: string }>(),
  isFolder: outside<{ file: string }>(),
});
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type WriteCheckErrors = ErrorsOf<typeof E>;

/**
 * Macht aus den bekannten Schreibfehlern (EBUSY/EPERM, ENOSPC, EACCES) einen Fehler mit eigener Kennung, zu der die
 * Oberfläche einen verständlichen Text hat; die Ursache bleibt dran. Alles andere kommt unverändert zurück.
 * `fallbackDir` nennt den Ordner, falls der Fehler keinen Pfad trägt.
 */
export function friendlyWriteError(e: unknown, fallbackDir = ""): unknown {
  const err = e as NodeJS.ErrnoException;
  const path = typeof err?.path === "string" ? err.path : "";
  switch (err?.code) {
    case "EBUSY":
    case "EPERM":
      return path
        ? E.fileOpenElsewhere({ file: basename(path) }, { cause: e })
        : E.someFileOpenElsewhere({}, { cause: e });
    case "ENOSPC":
      return E.diskFull({}, { cause: e });
    case "EACCES":
      return E.noWriteAccess({ dir: path ? dirname(path) : fallbackDir }, { cause: e });
    default:
      return e;
  }
}

/**
 * Wie friendlyWriteError, aber nur für Fehler an Dateien unter `dir` (oder ohne Pfad); ein gesperrter
 * Zwischenspeicher oder Arbeitsordner ist kein Problem des Ausgabeordners. Ein voller Datenträger bleibt verständlich.
 */
export function friendlyWriteErrorIn(e: unknown, dir: string): unknown {
  const err = e as NodeJS.ErrnoException;
  if (typeof err?.path === "string" && err.code !== "ENOSPC") {
    const root = resolve(dir);
    const path = resolve(err.path);
    if (path !== root && !path.startsWith(root + sep)) return e;
  }
  return friendlyWriteError(e, dir);
}

/**
 * Prüft vor der langen Arbeit, ob bestehende Zieldateien beschreibbar sind (nicht gesperrt, nicht schreibgeschützt).
 * Dateien, die es noch nicht gibt, sind in Ordnung. Wirft bei der ersten Datei, die nicht geht.
 */
export async function ensureWritable(paths: string[]): Promise<void> {
  for (const path of paths) {
    let fh;
    try {
      fh = await open(path, "r+");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw friendlyWriteError(e);
    }
    // Unter Windows lässt sich auch ein Ordner so öffnen; einer am Platz der Zieldatei ist nie beschreibbar.
    const isDir = (await fh.stat()).isDirectory();
    await fh.close();
    if (isDir) throw E.isFolder({ file: basename(path) });
  }
}
