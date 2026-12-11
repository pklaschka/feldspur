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
import { checkProjectOriginals, projectOriginals } from "../project-originals.ts";
import { parentWindow, requireStore, stillOpen, whileOpen } from "../state.ts";
import { buildSessionView } from "../view.ts";
import { handle } from "./handle.ts";

export function registerOriginalsIpc(): void {
  handle(IPC.projectOriginals, () => projectOriginals(requireStore()));

  handle(IPC.checkProjectOriginals, async (e) => {
    const s = requireStore();
    const check = checkProjectOriginals(s, {
      onProgress: (done, total, sessionId, fileName) => {
        if (!e.sender.isDestroyed())
          e.sender.send(IPC.originalsProgress, { sessionId, phase: "check", done, total, fileName });
      },
    });
    return whileOpen(s, check);
  });

  handle(IPC.searchProjectOriginals, async (e, dir?: string) => {
    const s = requireStore();
    const r = await dialog.showOpenDialog(parentWindow(), {
      title: "Ordner mit den Originalen wählen",
      buttonLabel: "Hier suchen",
      defaultPath: dir,
      properties: ["openDirectory"],
    });
    const chosen = r.filePaths[0];
    if (r.canceled || !chosen) return null;
    stillOpen(s);
    // From a row of the table only the originals stored in that folder are meant.
    const sources = allSources(s).filter((src) => dir === undefined || dirname(src.originalPath) === dir);
    const search = searchAmong(s, sources, chosen, (done, phase, fileName) => {
      if (!e.sender.isDestroyed())
        e.sender.send(IPC.originalsProgress, { sessionId: "", phase, done, total: 0, fileName });
    });
    const result = await whileOpen(s, search);
    return { originals: projectOriginals(s), result };
  });

  handle(IPC.acceptOriginalVersion, async (_e, sourceId: string) => {
    const s = requireStore();
    const sessionId = await whileOpen(s, acceptNewVersion(s, sourceId));
    return buildSessionView(stillOpen(s), sessionId);
  });
}
