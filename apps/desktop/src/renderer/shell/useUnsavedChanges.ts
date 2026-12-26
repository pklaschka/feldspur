/**
 * The band „Nicht gespeichert“ for the open project: holds the changes the project file did not take
 * (`unsavedChanges.ts`), words what the band says and tells screen readers about it.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { getShownError } from "../errors/index.ts";
import { useSaveBeforeWindowCloses } from "../platform/index.ts";
import { announce } from "../ui/index.ts";
import { createUnsavedChangesStore, type UnsavedChangesBand } from "./unsavedChanges.ts";

/** What the band says, worded: a bold first sentence and what follows from it. */
export interface UnsavedChangesBandTexts {
  lead: string;
  text: string;
}

/** The band for the frame: what it says and what its buttons do. */
export interface UnsavedChanges {
  /** What the band says for the open project; null while there is nothing to say. */
  band: UnsavedChangesBand | null;
  /** „Erneut versuchen“: runs the changes that were not saved again. */
  retryUnsavedChanges: () => void;
  /** The cross of the green band. */
  closeSavedAgainBand: () => void;
}

/** What the frame's `useUnsavedChanges` holds, for the band on each page (`AppPage`); null outside the frame. */
export const UnsavedChangesContext = createContext<UnsavedChanges | null>(null);

/**
 * Follows every change of the open project: one that the project file does not take appears in the band and is
 * announced at once. Call it once, in the frame; it keeps what it holds while pages change, and shows nothing for
 * another project file than `projectPath`.
 *
 * @param projectPath Path of the open project file.
 */
export function useUnsavedChanges(projectPath: string): UnsavedChanges {
  const { i18n, t } = useLingui();
  const queryClient = useQueryClient();
  const [store] = useState(createUnsavedChangesStore);
  const band = useSyncExternalStore(store.subscribe, store.getBand);
  const actionHint = t({
    comment: "Screen reader: appended to a message that offers a button, such as “Rückgängig”",
    message: "Aktion verfügbar",
  });
  // Reads out what the band says, in the language of the last rendering.
  const announceUnsavedChanges = useEffectEvent(() => {
    const heldBand = store.getBand();
    if (!heldBand) return;
    const { lead, text } = formatUnsavedChangesBandTexts(heldBand, i18n);
    announce(`${lead} ${text} ${actionHint}`, "high");
  });
  // Syncs the band with the changes on their way to the main process: one that fails shows and is read out.
  useEffect(() => store.followMutations(queryClient, () => announceUnsavedChanges()), [store, queryClient]);
  // What the band holds would go with the window: it is tried once more, and the person asked when that fails.
  useSaveBeforeWindowCloses(
    async () => (await store.retryUnsavedChanges(projectPath))?.kind !== "unsaved",
    "failedChanges",
  );
  return {
    band: band?.projectPath === projectPath ? band : null,
    retryUnsavedChanges: () =>
      void store.retryUnsavedChanges(projectPath).then((bandAfterRetry) => {
        if (bandAfterRetry?.kind !== "savedAgain") return;
        const { lead, text } = formatUnsavedChangesBandTexts(bandAfterRetry, i18n);
        announce(`${lead} ${text}`);
      }),
    closeSavedAgainBand: store.closeSavedAgainBand,
  };
}

/**
 * The sentences of the band: which changes were not saved and why, with what to do; or which are saved again.
 *
 * @param band What the band says; the reason of a red band is that of the newest change.
 */
export function formatUnsavedChangesBandTexts(band: UnsavedChangesBand, i18n: I18n): UnsavedChangesBandTexts {
  if (band.kind === "savedAgain") {
    const savedCount = band.savedSteps.length;
    const stepLabel = band.savedSteps[0]!;
    return {
      lead: i18n._(
        msg({ comment: "Bold start of the green band after changes were saved again", message: "Wieder gespeichert." }),
      ),
      text: i18n._(
        msg({
          comment:
            "Green band: which changes are saved now; {stepLabel}: name of the only change as the history names it, in German",
          message: plural(savedCount, {
            1: `Die Änderung „${stepLabel}“ steht jetzt in der Projektdatei.`,
            other: "# Änderungen stehen jetzt in der Projektdatei.",
          }),
        }),
      ),
    };
  }
  const unsavedCount = band.unsavedChanges.length;
  const stepLabel = band.unsavedChanges[0]!.changeNotSavedValues.stepLabel;
  const newestChange = band.unsavedChanges.at(-1)!;
  return {
    lead: i18n._(
      msg({
        comment:
          "Bold start of the band when changes could not be written into the project file; {stepLabel}: name of the only change as the history names it, in German",
        message: plural(unsavedCount, {
          1: `Die Änderung „${stepLabel}“ wurde nicht gespeichert.`,
          other: "# Änderungen wurden nicht gespeichert.",
        }),
      }),
    ),
    // Why the storage refused it and what to do: the hint of the error (`errors/texts/core.ts`).
    text: getShownError(newestChange.error, i18n).hint ?? "",
  };
}
