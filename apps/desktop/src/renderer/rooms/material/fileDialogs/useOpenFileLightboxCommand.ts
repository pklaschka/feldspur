/**
 * The key F in the room “Material”: opens the one chosen file in the lightbox, or says in a message why nothing opens.
 */
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { MessageDescriptor } from "@lingui/core";
import type { SourceView } from "../../../../shared/api/index.ts";
import { useCommand } from "../../../commands/index.ts";
import { showToast } from "../../../ui/index.ts";
import { MATERIAL_COMMANDS } from "../commands.ts";
import { material } from "../store.ts";
import { findLightboxDialogKey } from "../model/index.ts";

// lingui-set comment="Message in the room “Material” after the key F (“Gewählte Datei groß ansehen”) when nothing can be shown in the lightbox: says why"
/** Why the chosen files cannot be shown in the lightbox, each with the sentence that says so. */
const LIGHTBOX_ISSUE_TEXTS = {
  /** More than one file is chosen; the lightbox shows one. */
  severalFilesChosen: msg`„Groß ansehen“ geht nur, wenn genau eine Datei gewählt ist.`,
  /** The one chosen file is a sound recording: there is nothing to look at. */
  soundRecording: msg`Tonaufnahmen lassen sich nicht groß ansehen.`,
  /** The one chosen file is of another kind without a picture, such as a note or a GPS track. */
  fileWithoutPicture: msg`Diese Datei lässt sich nicht groß ansehen.`,
} as const satisfies Record<string, MessageDescriptor>;
// lingui-reset

/** Why the chosen files cannot be shown in the lightbox. */
type LightboxIssue = keyof typeof LIGHTBOX_ISSUE_TEXTS;

/**
 * Attaches the key F of the room “Material” (command `openFileLightbox`) while files are chosen: it opens the chosen
 * file in the lightbox if exactly one with a picture or video is chosen. Whether its original can be read plays no part: the
 * lightbox opens as in the room “Zeitachse” and says itself what is wrong, with “Erneut laden”. Otherwise nothing
 * opens, and a message says why (`LIGHTBOX_ISSUE_TEXTS`); it takes no focus, goes by itself after a while, and
 * goes at once when other files are chosen. With no file chosen the command rests, and F does nothing.
 *
 * @param chosenFiles The files chosen in the list.
 */
export function useOpenFileLightboxCommand(chosenFiles: readonly SourceView[]): void {
  const { t } = useLingui();
  const dismissIssueToast = useRef<(() => void) | null>(null);
  const openFileLightboxOrSayWhyNot = () => {
    dismissIssueToast.current?.();
    dismissIssueToast.current = null;
    const [chosenFile] = chosenFiles;
    if (!chosenFile) return;
    const lightboxDialogKey = chosenFiles.length === 1 ? findLightboxDialogKey(chosenFile) : null;
    if (lightboxDialogKey === null) {
      const lightboxIssue = getLightboxIssue(chosenFiles);
      dismissIssueToast.current = showToast({ tone: "info", text: t(LIGHTBOX_ISSUE_TEXTS[lightboxIssue]) });
      return;
    }
    material.send({ type: "openFileDialog", dialog: { kind: lightboxDialogKey, sourceIds: [chosenFile.id] } });
  };
  useCommand(MATERIAL_COMMANDS.openFileLightbox, openFileLightboxOrSayWhyNot, chosenFiles.length > 0);
  const chosenFileIdsKey = chosenFiles.map((source) => source.id).join(" ");
  // Syncs the message that says why nothing opens (a toast, held outside React) with the selection it is about: it
  // goes when other files are chosen and when the room is left.
  useEffect(() => {
    return () => {
      dismissIssueToast.current?.();
      dismissIssueToast.current = null;
    };
  }, [chosenFileIdsKey]);
}

/**
 * What keeps the chosen files from being in the lightbox, asked once it is known that nothing opens for them.
 *
 * @param chosenFiles At least one file; several, or one that has no lightbox.
 */
function getLightboxIssue(chosenFiles: readonly SourceView[]): LightboxIssue {
  if (chosenFiles.length > 1) return "severalFilesChosen";
  return chosenFiles[0]?.sourceKind === "audio" ? "soundRecording" : "fileWithoutPicture";
}
