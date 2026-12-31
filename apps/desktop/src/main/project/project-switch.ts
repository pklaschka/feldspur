/**
 * Leaving the open project for another one: first what is typed goes into the project that is open, as when the window
 * closes (`window-closing.ts`). Every way to another project comes through here: the file dialogs and the recent list
 * (`ipc/project.ts`), a copy of a backup (`ipc/backups.ts`), and a project file opened from outside the UI.
 */
import { existsSync } from "node:fs";
import { isExportRunning } from "../export/export-run.ts";
import { replaceOutdatedWindowPage } from "../window/outdated-window-page.ts";
import { getCurrentStore, getMainWindow, openStore, reportExternalOpenError } from "../state.ts";
import type { SaveBeforeLeaving } from "../window/window-closing.ts";

/** The saving of the window and its question; `null` before `main.ts` has created the window. */
let projectSaving: { saveBeforeLeaving: SaveBeforeLeaving; mayLoseUnsaved: () => boolean } | null = null;

/**
 * Takes the window's saving once the window is there.
 *
 * @param mayLoseUnsaved Asks the person whether another project opens although not everything typed is saved.
 */
export function setProjectSaving(saveBeforeLeaving: SaveBeforeLeaving, mayLoseUnsaved: () => boolean): void {
  projectSaving = { saveBeforeLeaving, mayLoseUnsaved };
}

/**
 * Saves what is typed into the open project and then opens another one.
 *
 * @param openOther Opens the other project. If it throws, the page stays as it is, with everything typed in it.
 * @returns What `openOther` returned; `null` when the person stays with the open project.
 */
export async function switchProject<T>(openOther: () => T): Promise<T | null> {
  let isTextGivenUp = false;
  if (projectSaving && getCurrentStore()) {
    const { saveBeforeLeaving, mayLoseUnsaved } = projectSaving;
    const goesOn = await saveBeforeLeaving(() => (isTextGivenUp = mayLoseUnsaved()));
    if (!goesOn) return null;
  }
  const otherProject = openOther();
  // The page would go on trying to save what was given up, now into the other project: it starts afresh.
  if (isTextGivenUp) reloadPage();
  return otherProject;
}

/** Opens a project file given from outside the UI (double click, “Open with”, the Dock) in the running window. */
export async function openProjectFromOutside(path: string): Promise<void> {
  // Do not switch the project under a running export.
  if (!path.endsWith(".feldspur") || !existsSync(path) || isExportRunning()) return;
  try {
    await switchProject(() => {
      openStore(path, { create: false });
      reloadPage();
    });
  } catch (error) {
    reportExternalOpenError(error);
  }
}

/** Loads the page anew, with the project that is open now. */
function reloadPage(): void {
  const window = getMainWindow();
  if (window && !window.isDestroyed()) replaceOutdatedWindowPage(window);
}
