/**
 * The key F in the room “Material”: shows the one chosen file large, or says in a message why nothing opens.
 */
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { MessageDescriptor } from "@lingui/core";
import type { SourceView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { showToast } from "../../ui/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { getLargeViewDialogKind } from "./fileTasks.ts";
import { material } from "./store.ts";

// lingui-set comment="Message in the room “Material” after the key F (“Gewählte Datei groß ansehen”) when nothing can be shown large: says why"
/** Why the chosen files cannot be shown large, each with the sentence that says so. */
const LARGE_VIEW_OBSTACLE_TEXTS = {
  /** More than one file is chosen; the large view shows one. */
  severalFilesChosen: msg`„Groß ansehen“ geht nur, wenn genau eine Datei gewählt ist.`,
  /** The one chosen file is a sound recording: there is nothing to look at. */
  soundRecording: msg`Tonaufnahmen lassen sich nicht groß ansehen.`,
  /** The one chosen file is of another kind without a picture, such as a note or a GPS track. */
  fileWithoutPicture: msg`Diese Datei lässt sich nicht groß ansehen.`,
  /** The original of the one chosen file is not at its place. */
  originalMissing: msg`Das Original fehlt. Groß ansehen geht erst wieder, wenn die Datei da ist.`,
  /** The original of the one chosen file is at its place, but Feldspur may not read it. */
  originalUnreadable: msg`Das Original ist nicht lesbar. Groß ansehen geht erst wieder, wenn Feldspur die Datei lesen kann.`,
} as const satisfies Record<string, MessageDescriptor>;
// lingui-reset

/** Why the chosen files cannot be shown large. */
type LargeViewObstacle = keyof typeof LARGE_VIEW_OBSTACLE_TEXTS;

/**
 * Attaches the key F of the room “Material” (command `showFileLarge`) while files are chosen: it shows the chosen
 * file large if exactly one with a picture or video is chosen and its original can be read. Otherwise nothing opens,
 * and a message says why (`LARGE_VIEW_OBSTACLE_TEXTS`); it takes no focus, goes by itself after a while, and goes at
 * once when other files are chosen. With no file chosen the command rests, and F does nothing.
 *
 * @param chosenFiles The files chosen in the list.
 */
export function useShowFileLargeCommand(chosenFiles: readonly SourceView[]): void {
  const { t } = useLingui();
  const dismissObstacleToast = useRef<(() => void) | null>(null);
  const showFileLargeOrSayWhyNot = () => {
    dismissObstacleToast.current?.();
    dismissObstacleToast.current = null;
    const largeViewObstacle = findLargeViewObstacle(chosenFiles);
    if (largeViewObstacle) {
      dismissObstacleToast.current = showToast({ tone: "info", text: t(LARGE_VIEW_OBSTACLE_TEXTS[largeViewObstacle]) });
      return;
    }
    const [chosenFile] = chosenFiles;
    const largeViewDialogKind = chosenFile && getLargeViewDialogKind(chosenFile);
    if (largeViewDialogKind)
      material.send({ type: "openFileDialog", dialog: { kind: largeViewDialogKind, sourceIds: [chosenFile.id] } });
  };
  useCommand(MATERIAL_COMMANDS.showFileLarge, showFileLargeOrSayWhyNot, chosenFiles.length > 0);
  const chosenFileIdsKey = chosenFiles.map((source) => source.id).join(" ");
  // Syncs the message that says why nothing opens (a toast, held outside React) with the selection it is about: it
  // goes when other files are chosen and when the room is left.
  useEffect(() => {
    return () => {
      dismissObstacleToast.current?.();
      dismissObstacleToast.current = null;
    };
  }, [chosenFileIdsKey]);
}

/**
 * What keeps the chosen files from being shown large.
 *
 * @returns `null` if exactly one file is chosen that has a large view and whose original can be read, and also if
 *   none is chosen.
 */
function findLargeViewObstacle(chosenFiles: readonly SourceView[]): LargeViewObstacle | null {
  const [chosenFile] = chosenFiles;
  if (!chosenFile) return null;
  if (chosenFiles.length > 1) return "severalFilesChosen";
  if (chosenFile.sourceKind === "audio") return "soundRecording";
  if (getLargeViewDialogKind(chosenFile) === null) return "fileWithoutPicture";
  if (chosenFile.file === "missing") return "originalMissing";
  return chosenFile.file === "unreadable" ? "originalUnreadable" : null;
}
