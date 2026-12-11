/**
 * IPC calls for the originals of the whole project (page “Originaldateien” in “Projekt und Datensatz”,
 * `apps/desktop/src/renderer/project/Originals.tsx`) and for taking a changed file as the new original. Checking,
 * searching and relinking within one session answer in `export.ts`. Relinking and taking a new version are steps of
 * the history (`../originals.ts` records them); checking only reads.
 */
import { dirname } from "node:path";
import { dialog } from "electron";
import { IPC } from "../../shared/api.ts";
import { acceptNewVersion, allSources, searchAmong } from "../originals.ts";
import { asOriginalsRun, cancelOriginalsRun } from "../originals-run.ts";
import { checkProjectOriginals, projectOriginals } from "../project-originals.ts";
import { parentWindow, requireStore, stillOpen, whileOpen } from "../state.ts";
import { buildSessionView } from "../view.ts";
import { handle } from "./handle.ts";

export function registerOriginalsIpc(): void {
  handle(IPC.projectOriginals, () => projectOriginals(requireStore()));

  handle(IPC.checkProjectOriginals, async () => {
    const store = requireStore();
    return asOriginalsRun({ sessionId: null, task: "check" }, async (progress, signal) => {
      const check = checkProjectOriginals(store, {
        signal,
        onProgress: (done, total, _sessionId, fileName) => progress({ phase: "check", done, total, fileName }),
      });
      try {
        return await whileOpen(store, check);
      } catch (error) {
        // Stopped with “Abbrechen”: what was read so far counts, the rest stays as it was.
        if (signal.aborted) return projectOriginals(stillOpen(store));
        throw error;
      }
    });
  });
  handle(IPC.cancelOriginalsRun, () => cancelOriginalsRun());

  handle(IPC.searchProjectOriginals, async (_event, dir?: string) => {
    const store = requireStore();
    const dialogResult = await dialog.showOpenDialog(parentWindow(), {
      title: "Ordner mit den Originalen wählen",
      buttonLabel: "Hier suchen",
      defaultPath: dir,
      properties: ["openDirectory"],
    });
    const chosen = dialogResult.filePaths[0];
    if (dialogResult.canceled || !chosen) return null;
    stillOpen(store);
    // From a row of the table only the originals stored in that folder are meant.
    const sources = allSources(store).filter((src) => dir === undefined || dirname(src.originalPath) === dir);
    const result = await asOriginalsRun({ sessionId: null, task: "search" }, (progress) =>
      whileOpen(
        store,
        searchAmong(store, sources, chosen, (done, phase, fileName) => progress({ phase, done, total: 0, fileName })),
      ),
    );
    return { originals: projectOriginals(store), result };
  });

  handle(IPC.acceptOriginalVersion, async (_event, sourceId: string) => {
    const store = requireStore();
    const sessionId = await whileOpen(store, acceptNewVersion(store, sourceId));
    return buildSessionView(stillOpen(store), sessionId);
  });
}
