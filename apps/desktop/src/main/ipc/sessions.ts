/**
 * IPC-Aufrufe zu Einsätzen (`FieldSession`): anlegen, ändern und löschen, Einsammeln, Quellen (`sources`) und Geräte
 * ordnen.
 *
 * Gegenstücke in der Oberfläche (`apps/desktop/src/renderer/`): Schritt „Einsammeln“ (`Collect.tsx`, `importState.ts`),
 * Einsatzdaten (`SessionDetails.tsx`), das Menü an einer Quelle (`SourceMenu.tsx`); fast alles läuft über
 * `app/SessionPane.tsx`. Die eigentliche Arbeit machen `scanPaths`/`applyImport` aus `packages/media` und
 * `../sources.ts`, `../session.ts`.
 */
import { dialog } from "electron";
import { applyImport, ScanCache, scanPaths, type ScanProgress } from "@feldspur/media";
import { handle } from "./handle.ts";
import { tallyRows } from "../import-tally.ts";
import { IPC, type ImportResult, type NewSessionInput, type SessionPatch } from "../../shared/api.ts";
import { exportingSession } from "../export.ts";
import { updateSessionDetails } from "../session.ts";
import {
  linkFollowUps,
  mergeDevices,
  moveSource,
  removeSource,
  setFollows,
  setPartOf,
  setSourceKind,
} from "../sources.ts";
import { buildSessionView } from "../view.ts";
import { relinkDuplicates } from "../originals.ts";
import { analyzing, currentStore, importing, parentWindow, projectInfo, requireStore } from "../state.ts";
import { undoable, undoableView } from "./undoable.ts";
import { busy, defineErrors, type ErrorsOf, type FeldspurError, outside, state, toWire } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/sessions", {
  importRunning: busy(),
  projectSwitchedDuringImport: state(),
  deleteWhileImport: busy(),
  deleteWhileExport: busy(),
  deleteWhileAnalysis: busy(),
  filesSkipped: outside<{ count: number; total: number }>(),
});
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type SessionsIpcErrors = ErrorsOf<typeof E>;

/** Schon vollständig gelesene Dateien: Ein zweiter Versuch nach einem Abbruch muss sie nicht erneut lesen. */
const scanCache = new ScanCache();

export function registerSessionsIpc(): void {
  undoable(IPC.createSession, "Einsatz angelegt", (_e, input: NewSessionInput) => {
    requireStore().addSession(input);
    return projectInfo();
  });

  handle(IPC.getSession, (_e, id: string) => buildSessionView(requireStore(), id));

  handle(IPC.pickFiles, async () => {
    const r = await dialog.showOpenDialog(parentWindow(), {
      title: "Quellen hinzufügen",
      properties: ["openFile", "openDirectory", "multiSelections"],
    });
    return r.canceled ? [] : r.filePaths;
  });

  handle(IPC.cancelImport, (_e, sessionId: string) => {
    importing.get(sessionId)?.abort();
  });
  // Einsammeln in zwei Teilen: erst lesen (Prüfsumme, Metadaten; dauert und lässt sich abbrechen), dann in einem Zug
  // übernehmen. Bewusst kein `undoable`: Einsammeln ist kein Schritt für Rückgängig und leert den Verlauf
  // (`packages/core/src/db/history.ts`); im Änderungsprotokoll steht es als „Dateien eingesammelt“.
  handle(IPC.importPaths, async (e, sessionId: string, paths: string[]): Promise<ImportResult> => {
    const s = requireStore();
    if (importing.has(sessionId)) throw E.importRunning();
    const timeZone = s.getSession(sessionId).timeZone;
    const ctrl = new AbortController();
    importing.set(sessionId, ctrl);
    const skipped: FeldspurError[] = [];
    let last: ScanProgress | null = null;
    let plan;
    try {
      plan = await scanPaths(paths, {
        timeZone,
        signal: ctrl.signal,
        cache: scanCache,
        onSkipped: (_path, error) => skipped.push(error),
        onProgress: (p) => {
          last = p;
          if (!e.sender.isDestroyed()) e.sender.send(IPC.importProgress, { sessionId, ...p });
        },
      });
    } catch (err) {
      // Abgebrochen: Es wurde nichts ins Projekt geschrieben; Gelesenes merkt sich scanCache für den nächsten Versuch.
      if (ctrl.signal.aborted) {
        const p = last as ScanProgress | null;
        return { cancelled: { read: p?.phase === "reading" ? p.done : 0, total: p?.total ?? 0 } };
      }
      throw err;
    } finally {
      importing.delete(sessionId);
    }
    if (currentStore() !== s) throw E.projectSwitchedDuringImport();
    const res = applyImport(s, sessionId, plan);
    linkFollowUps(s, sessionId);
    // Wer verschobene Originale erneut einsammelt, verknüpft sie damit neu (gleiche Prüfsumme = gleiche Datei).
    const relinked = relinkDuplicates(
      s,
      res.duplicates.map((d) => ({ path: d.candidate.path, existing: d.existing })),
    );
    const view = buildSessionView(s, sessionId);
    return {
      added: res.sources.length,
      // Für die Meldung danach (Issue #197) zählt nur, was neu in den Einsatz kam, mit der Lage, die es jetzt hat.
      found: tallyRows(view.rows, new Set(res.sources.map((x) => x.id))),
      duplicates: res.duplicates.length - relinked,
      relinked,
      warnings: plan.flatMap((c) => c.warnings.map((message) => ({ fileName: c.fileName, message }))),
      // Gezählt wird je Eintrag: Ein nicht lesbarer Ordner zählt als einer, gleich wie viel darin liegt.
      skipped: skipped.length
        ? toWire(E.filesSkipped({ count: skipped.length, total: plan.length + skipped.length }, { errors: skipped }))
        : null,
      view,
    };
  });

  undoableView(
    IPC.renameDevice,
    "Gerät umbenannt",
    (s, deviceId: string, label: string) =>
      s.updateDevice(deviceId, { label: label.trim() || s.getDevice(deviceId).label }).sessionId,
  );

  undoable(IPC.updateSession, "Einsatzdaten geändert", (_e, sessionId: string, patch: SessionPatch) => {
    const s = requireStore();
    updateSessionDetails(s, sessionId, patch);
    return { view: buildSessionView(s, sessionId), project: projectInfo()! };
  });
  undoable(IPC.deleteSession, "Einsatz gelöscht", (_e, sessionId: string) => {
    const s = requireStore();
    if (importing.has(sessionId)) throw E.deleteWhileImport();
    if (exportingSession() === sessionId) throw E.deleteWhileExport();
    if (analyzing.has(sessionId)) throw E.deleteWhileAnalysis();
    s.deleteSession(sessionId);
    return projectInfo()!;
  });
  // Quellen und Geräte ordnen (`../sources.ts`).
  undoableView(IPC.removeSource, "Quelle entfernt", (s, sourceId: string) => removeSource(s, sourceId));
  undoableView(IPC.moveSource, "Quelle verschoben", (s, sourceId: string, target: string | { newLabel: string }) =>
    moveSource(s, sourceId, target),
  );
  undoableView(IPC.mergeDevices, "Geräte zusammengeführt", (s, fromId: string, intoId: string) =>
    mergeDevices(s, fromId, intoId),
  );
  undoableView(IPC.setPartOf, "Seite zugeordnet", (s, sourceId: string, mainId: string | null) =>
    setPartOf(s, sourceId, mainId),
  );
  undoableView(IPC.setSourceKind, "Bildart geändert", (s, sourceId: string, kind: "diary" | "photo") =>
    setSourceKind(s, sourceId, kind),
  );
  undoableView(IPC.setFollows, "Folgeaufnahme gesetzt", (s, sourceId: string, prevId: string | null) =>
    setFollows(s, sourceId, prevId),
  );
}
