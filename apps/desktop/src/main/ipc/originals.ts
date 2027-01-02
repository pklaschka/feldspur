/**
 * IPC calls for the originals: checking, searching and relinking within one session and for the whole project (page
 * “Originaldateien” in “Projekt und Datensatz”, `apps/desktop/src/renderer/project/originals/Originals.tsx`), and taking a
 * changed file as the new original. Relinking and taking a new version are steps of the history (`../originals/originals.ts`
 * records them); checking only reads.
 */
import { existsSync } from "node:fs";
import { dirname } from "node:path";
import { dialog } from "electron";
import { IPC, type ProjectOriginals } from "../../shared/api/index.ts";
import { allowShowingInFolder } from "../file-manager/index.ts";
import { cancelFileCheckRun, getCurrentFileCheckRun, trackFileCheckRun } from "../material/index.ts";
import { getSessionView } from "../view/index.ts";
import { getNativeText, getParentWindow } from "../window/index.ts";
import { handle } from "./handle.ts";
import {
  acceptNewVersion,
  checkOriginals,
  checkProjectOriginals,
  getAllSources,
  getProjectOriginals,
  relinkFile,
  searchOriginals,
  searchOriginalsAmong,
} from "../originals/index.ts";
import { requireStillOpen, requireStore, runWhileOpen } from "../open-project.ts";

/** Registers the calls for the originals: of one session, then of the whole project. */
export function registerOriginalsIpc(): void {
  registerSessionOriginalsIpc();
  registerProjectOriginalsIpc();
}

/** The originals of one session: check, search in a folder, relink one by one. */
function registerSessionOriginalsIpc(): void {
  handle(IPC.getFileCheckRun, () => getCurrentFileCheckRun());
  handle(IPC.checkOriginals, (_event, sessionId: string, video: boolean) =>
    trackFileCheckRun({ sessionId, task: "checking" }, (reportProgress) =>
      checkOriginals(requireStore(), sessionId, {
        video,
        onProgress: (done, total, fileName) => reportProgress({ phase: "checking", done, total, fileName }),
      }),
    ),
  );
  handle(IPC.searchOriginals, async (_event, sessionId: string) => {
    const store = requireStore();
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("chooseOriginalsFolder"),
      buttonLabel: getNativeText("searchHere"),
      properties: ["openDirectory"],
    });
    const searchFolder = dialogResult.filePaths[0];
    if (dialogResult.canceled || !searchFolder) return null;
    requireStillOpen(store);
    // The run starts once the folder is chosen: while the dialog is open, nothing runs yet.
    const originalsSearchResult = await trackFileCheckRun({ sessionId, task: "searching" }, (reportProgress) =>
      runWhileOpen(
        store,
        searchOriginals(store, sessionId, searchFolder, (done, phase, fileName) =>
          reportProgress({ phase, done, total: 0, fileName }),
        ),
      ),
    );
    return { sessionView: getSessionView(store, sessionId), originalsSearchResult };
  });
  handle(IPC.relinkOriginal, async (_event, sourceId: string) => {
    const store = requireStore();
    const source = store.getSource(sourceId);
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("chooseOriginalFile", { label: source.label, fileName: source.fileName }),
      defaultPath: existsSync(dirname(source.originalPath)) ? dirname(source.originalPath) : undefined,
      properties: ["openFile"],
    });
    const path = dialogResult.filePaths[0];
    if (dialogResult.canceled || !path) return null;
    const sessionId = await runWhileOpen(store, relinkFile(requireStillOpen(store), sourceId, path));
    return getSessionView(store, sessionId);
  });
}

/** The originals of the whole project, and a changed file taken as the new original. */
function registerProjectOriginalsIpc(): void {
  handle(IPC.getProjectOriginals, () => allowShowingOriginalsFolders(getProjectOriginals(requireStore())));

  handle(IPC.checkProjectOriginals, async () => {
    const store = requireStore();
    return trackFileCheckRun({ sessionId: null, task: "checking" }, async (reportProgress, abortSignal) => {
      const checkRun = checkProjectOriginals(store, {
        abortSignal,
        onProgress: (done, total, _sessionId, fileName) => reportProgress({ phase: "checking", done, total, fileName }),
      });
      try {
        return allowShowingOriginalsFolders(await runWhileOpen(store, checkRun));
      } catch (error) {
        // Stopped with “Abbrechen”: what was read so far counts, the rest stays as it was.
        if (abortSignal.aborted) return allowShowingOriginalsFolders(getProjectOriginals(requireStillOpen(store)));
        throw error;
      }
    });
  });
  handle(IPC.cancelFileCheckRun, () => cancelFileCheckRun());

  handle(IPC.searchProjectOriginals, async (_event, folder?: string) => {
    const store = requireStore();
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("chooseOriginalsFolder"),
      buttonLabel: getNativeText("searchHere"),
      defaultPath: folder,
      properties: ["openDirectory"],
    });
    const chosenFolder = dialogResult.filePaths[0];
    if (dialogResult.canceled || !chosenFolder) return null;
    requireStillOpen(store);
    // From a row of the table only the originals stored in that folder are meant.
    const sources = getAllSources(store).filter((src) => folder === undefined || dirname(src.originalPath) === folder);
    const originalsSearchResult = await trackFileCheckRun({ sessionId: null, task: "searching" }, (reportProgress) =>
      runWhileOpen(
        store,
        searchOriginalsAmong(store, sources, chosenFolder, (done, phase, fileName) =>
          reportProgress({ phase, done, total: 0, fileName }),
        ),
      ),
    );
    return { originals: allowShowingOriginalsFolders(getProjectOriginals(store)), originalsSearchResult };
  });

  handle(IPC.acceptOriginalVersion, async (_event, sourceId: string) => {
    const store = requireStore();
    const sessionId = await runWhileOpen(store, acceptNewVersion(store, sourceId));
    return getSessionView(requireStillOpen(store), sessionId);
  });
}

/** Allows the UI to show the folders of these originals in the file manager. Returns the originals unchanged. */
function allowShowingOriginalsFolders(projectOriginals: ProjectOriginals): ProjectOriginals {
  for (const folder of projectOriginals.folders) allowShowingInFolder(folder.path);
  return projectOriginals;
}
