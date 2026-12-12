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
import { getParentWindow, requireStore, requireStillOpen, runWhileOpen } from "../state.ts";
import { buildSessionView } from "../view.ts";
import { handle } from "./handle.ts";

export function registerOriginalsIpc(): void {
  handle(IPC.getProjectOriginals, () => buildProjectOriginals(requireStore()));

  handle(IPC.checkProjectOriginals, async () => {
    const store = requireStore();
    return trackFileCheckRun({ sessionId: null, task: "checking" }, async (reportProgress, signal) => {
      const checkRun = checkProjectOriginals(store, {
        signal,
        onProgress: (done, total, _sessionId, fileName) => reportProgress({ phase: "checking", done, total, fileName }),
      });
      try {
        return await runWhileOpen(store, checkRun);
      } catch (error) {
        // Stopped with “Abbrechen”: what was read so far counts, the rest stays as it was.
        if (signal.aborted) return buildProjectOriginals(requireStillOpen(store));
        throw error;
      }
    });
  });
  handle(IPC.cancelFileCheckRun, () => cancelFileCheckRun());

  handle(IPC.searchProjectOriginals, async (_event, dir?: string) => {
    const store = requireStore();
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: "Ordner mit den Originalen wählen",
      buttonLabel: "Hier suchen",
      defaultPath: dir,
      properties: ["openDirectory"],
    });
    const chosenDir = dialogResult.filePaths[0];
    if (dialogResult.canceled || !chosenDir) return null;
    requireStillOpen(store);
    // From a row of the table only the originals stored in that folder are meant.
    const sources = listAllSources(store).filter((src) => dir === undefined || dirname(src.originalPath) === dir);
    const result = await trackFileCheckRun({ sessionId: null, task: "searching" }, (reportProgress) =>
      runWhileOpen(
        store,
        searchOriginalsAmong(store, sources, chosenDir, (done, phase, fileName) =>
          reportProgress({ phase, done, total: 0, fileName }),
        ),
      ),
    );
    return { originals: buildProjectOriginals(store), result };
  });

  handle(IPC.acceptOriginalVersion, async (_event, sourceId: string) => {
    const store = requireStore();
    const sessionId = await runWhileOpen(store, acceptNewVersion(store, sourceId));
    return buildSessionView(requireStillOpen(store), sessionId);
  });
}
