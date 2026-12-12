/**
 * IPC calls for the originals of the whole project (page “Originaldateien” in “Projekt und Datensatz”,
 * `apps/desktop/src/renderer/project/Originals.tsx`) and for taking a changed file as the new original. Checking,
 * searching and relinking within one session answer in `export.ts`. Relinking and taking a new version are steps of
 * the history (`../originals.ts` records them); checking only reads.
 */
import { dirname } from "node:path";
import { dialog } from "electron";
import { IPC } from "../../shared/api.ts";
import { acceptNewVersion, listAllSources, searchOriginalsAmong } from "../originals.ts";
import { trackFileCheckRun, cancelFileCheckRun } from "../file-check-run.ts";
import { buildProjectOriginals, checkProjectOriginals } from "../project-originals.ts";
import { parentWindow, requireStore, stillOpen, whileOpen } from "../state.ts";
import { buildSessionView } from "../view.ts";
import { handle } from "./handle.ts";

export function registerOriginalsIpc(): void {
  handle(IPC.getProjectOriginals, () => buildProjectOriginals(requireStore()));

  handle(IPC.checkProjectOriginals, async () => {
    const s = requireStore();
    return trackFileCheckRun({ sessionId: null, task: "checking" }, async (reportProgress, signal) => {
      const checkRun = checkProjectOriginals(s, {
        signal,
        onProgress: (done, total, _sessionId, fileName) => reportProgress({ phase: "checking", done, total, fileName }),
      });
      try {
        return await whileOpen(s, checkRun);
      } catch (err) {
        // Stopped with “Abbrechen”: what was read so far counts, the rest stays as it was.
        if (signal.aborted) return buildProjectOriginals(stillOpen(s));
        throw err;
      }
    });
  });
  handle(IPC.cancelFileCheckRun, () => cancelFileCheckRun());

  handle(IPC.searchProjectOriginals, async (_e, dir?: string) => {
    const s = requireStore();
    const r = await dialog.showOpenDialog(parentWindow(), {
      title: "Ordner mit den Originalen wählen",
      buttonLabel: "Hier suchen",
      defaultPath: dir,
      properties: ["openDirectory"],
    });
    const chosenDir = r.filePaths[0];
    if (r.canceled || !chosenDir) return null;
    stillOpen(s);
    // From a row of the table only the originals stored in that folder are meant.
    const sources = listAllSources(s).filter((src) => dir === undefined || dirname(src.originalPath) === dir);
    const result = await trackFileCheckRun({ sessionId: null, task: "searching" }, (reportProgress) =>
      whileOpen(
        s,
        searchOriginalsAmong(s, sources, chosenDir, (done, phase, fileName) =>
          reportProgress({ phase, done, total: 0, fileName }),
        ),
      ),
    );
    return { originals: buildProjectOriginals(s), result };
  });

  handle(IPC.acceptOriginalVersion, async (_e, sourceId: string) => {
    const s = requireStore();
    const sessionId = await whileOpen(s, acceptNewVersion(s, sourceId));
    return buildSessionView(stillOpen(s), sessionId);
  });
}
