/**
 * Going from entry to entry in the diary transcription sheet: “Nächster Eintrag”, “Voriger Eintrag”, “Fertig”, “Zum
 * nächsten ohne Text”, and the way to the time axis. Every step saves first and does not go on while saving fails.
 */
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { getSessionViewQuery, usePlatform } from "../../../platform/index.ts";
import { announce, showToast } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { useShowSubjectFunction } from "../useShowSubjectFunction.ts";
import {
  getOpenDiaryTranscriptionItems,
  getDiaryTranscriptionNeighbors,
  getDiaryTranscriptionOrder,
  isContextTextWithoutScan,
  type DiaryTranscriptionNeighbors,
  type DiaryTranscriptionItem,
} from "./diaryTranscriptionOrder.ts";
import { useFormatDiaryTranscriptionTallyFunction } from "./DiaryTranscriptionTally.tsx";
import type { DiaryEntryDraftHandle } from "./useDiaryEntryDraft.ts";

/** The room after “Transkription”, where a second “Fertig” leads. */
const ROOM_AFTER_DIARY_TRANSCRIPTION = "preview";

/** What `useDiaryTranscriptionSteps` gives the sheet. */
export interface DiaryTranscriptionSteps {
  diaryTranscriptionOrder: DiaryTranscriptionItem[];
  neighbors: DiaryTranscriptionNeighbors;
  /** The main button reads “Fertig”: once this entry is saved, nothing waits to be typed up any more. */
  isFinishing: boolean;
  /** “Fertig” was pressed and still holds: the line “Danach:” gives way to “Das Tagebuch ist abgetippt.” */
  isDoneShown: boolean;
  /** The main button has something to do. */
  canShowNext: boolean;
  /** “Nächster Eintrag” or “Fertig”; also Mod + Enter. */
  showNext: () => void;
  /** “Voriger Eintrag”; also Mod + Shift + Enter. */
  showPrevious: () => void;
  /** “Zum nächsten ohne Text”; `null` while the open entry is not typed up or nothing else waits. */
  showNextOpenDiaryTranscriptionItem: (() => void) | null;
  /** “Auf der Zeitachse ändern”: saves and opens the entry in the task “Tagebuch”, which leads back here. */
  editOnTimeline: () => void;
  /** Saves and opens another entry (a flag on the whole scan page). */
  openDiaryEntry: (diaryEntryId: string) => void;
}

/** The ways out of the open entry, each saving the draft first and staying while saving fails. */
function useDiaryTranscriptionNavigation(sessionId: string, diaryEntryId: string, draftHandle: DiaryEntryDraftHandle) {
  const navigate = useNavigate();
  const showSubject = useShowSubjectFunction(sessionId);
  const openDiaryEntry = (openedDiaryEntryId: string) => showSubject({ diaryEntry: openedDiaryEntryId });
  return {
    /** Opens another entry without saving here (the caller has saved). */
    openDiaryEntry,
    openDiaryEntryAfterSaving: async (openedDiaryEntryId: string) => {
      if (await draftHandle.saveNow()) openDiaryEntry(openedDiaryEntryId);
    },
    showRoomAfterDiaryTranscription: () =>
      void navigate({ to: "/session/$sessionId/$room", params: { sessionId, room: ROOM_AFTER_DIARY_TRANSCRIPTION } }),
    editOnTimeline: async () => {
      if (!(await draftHandle.saveNow())) return;
      void navigate({
        to: "/session/$sessionId/timeline/diary",
        params: { sessionId },
        search: { diaryEntry: diaryEntryId, returnTo: "transcription" },
      });
    },
  };
}

/** Says in a toast that “Nächster Eintrag” led back from the end to the first entry that is not typed up. */
function useShowWrappedToastFunction(): (diaryEntryLabel: string) => void {
  const { t } = useLingui();
  return (diaryEntryLabel) =>
    showToast({
      text: t({
        comment:
          "Toast after “Nächster Eintrag” on the last diary entry while earlier ones are not typed up; {diaryEntryLabel}: short label of the entry it leads to, like T-01 · 4",
        message: `Weiter beim ersten Eintrag ohne Text: ${diaryEntryLabel}`,
      }),
    });
}

/** Gives the session's view as it is now, also in a handler that waited for a save and was made before it. */
function useGetLatestSessionViewFunction(renderedSessionView: SessionView): () => SessionView {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { queryKey } = getSessionViewQuery(platform, renderedSessionView.session.id);
  return () => queryClient.getQueryData(queryKey) ?? renderedSessionView;
}

/**
 * The steps of the diary transcription sheet for the open entry, and the commands `showNextDiaryEntry` and
 * `showPreviousDiaryEntry` bound to them. At the end of the order “Nächster Eintrag” leads to the first entry that is
 * not typed up and says so in a toast. When nothing else waits and this entry will be typed up once saved, the button
 * finishes instead: it saves, stays, shows and announces the tally; pressed again, it leads on to “Vorschau”.
 */
export function useDiaryTranscriptionSteps(
  sessionView: SessionView,
  diaryEntry: DiaryEntryView,
  draftHandle: DiaryEntryDraftHandle,
): DiaryTranscriptionSteps {
  const [hasPressedFinish, setHasPressedFinish] = useState(false);
  const formatDiaryTranscriptionTally = useFormatDiaryTranscriptionTallyFunction();
  const getLatestSessionView = useGetLatestSessionViewFunction(sessionView);
  const showWrappedToast = useShowWrappedToastFunction();
  const navigation = useDiaryTranscriptionNavigation(sessionView.session.id, diaryEntry.id, draftHandle);
  const diaryTranscriptionOrder = getDiaryTranscriptionOrder(sessionView);
  const neighbors = getDiaryTranscriptionNeighbors(diaryTranscriptionOrder, diaryEntry.id);
  const otherOpenDiaryTranscriptionItems = getOpenDiaryTranscriptionItems(diaryTranscriptionOrder).filter(
    (diaryTranscriptionItem) => diaryTranscriptionItem.diaryEntry.id !== diaryEntry.id,
  );
  const isFinishing =
    hasCountedDiaryTranscriptionItem(diaryTranscriptionOrder) &&
    otherOpenDiaryTranscriptionItems.length === 0 &&
    (isContextTextWithoutScan(diaryEntry) || draftHandle.isTranscribedAfterSaving);
  const isDoneShown = isFinishing && hasPressedFinish;
  const { nextDiaryTranscriptionItem, previousDiaryTranscriptionItem } = neighbors;
  const showNext = async () => {
    if (isDoneShown) return navigation.showRoomAfterDiaryTranscription();
    if (!(await draftHandle.saveAndConfirm())) return;
    if (isFinishing) {
      setHasPressedFinish(true);
      // Counted after the save, which may have given this entry its text.
      return announce(formatDiaryTranscriptionTally(getLatestSessionView()));
    }
    if (!nextDiaryTranscriptionItem) return;
    if (neighbors.isNextDiaryTranscriptionItemWrapped) showWrappedToast(nextDiaryTranscriptionItem.diaryEntry.label);
    navigation.openDiaryEntry(nextDiaryTranscriptionItem.diaryEntry.id);
  };
  const showPrevious = () => {
    if (previousDiaryTranscriptionItem)
      void navigation.openDiaryEntryAfterSaving(previousDiaryTranscriptionItem.diaryEntry.id);
  };
  const nextOpenDiaryTranscriptionItem = findNextOpenDiaryTranscriptionItem(
    diaryTranscriptionOrder,
    otherOpenDiaryTranscriptionItems,
    diaryEntry.id,
  );
  const canShowNext = isFinishing || nextDiaryTranscriptionItem !== null;
  useCommand(TRANSCRIPTION_COMMANDS.showNextDiaryEntry, () => void showNext(), canShowNext);
  useCommand(TRANSCRIPTION_COMMANDS.showPreviousDiaryEntry, showPrevious, previousDiaryTranscriptionItem !== null);
  return {
    diaryTranscriptionOrder,
    neighbors,
    isFinishing,
    isDoneShown,
    canShowNext,
    showNext: () => void showNext(),
    showPrevious,
    showNextOpenDiaryTranscriptionItem:
      diaryEntry.isTranscribed && nextOpenDiaryTranscriptionItem
        ? () => void navigation.openDiaryEntryAfterSaving(nextOpenDiaryTranscriptionItem.diaryEntry.id)
        : null,
    editOnTimeline: () => void navigation.editOnTimeline(),
    openDiaryEntry: (diaryEntryId) => void navigation.openDiaryEntryAfterSaving(diaryEntryId),
  };
}

/** Whether the tally counts anything at all; context texts without a scan do not count. */
function hasCountedDiaryTranscriptionItem(diaryTranscriptionOrder: readonly DiaryTranscriptionItem[]): boolean {
  return diaryTranscriptionOrder.some(
    (diaryTranscriptionItem) => !isContextTextWithoutScan(diaryTranscriptionItem.diaryEntry),
  );
}

/** The first item not typed up after the open entry in the order; none after it: the first one before it. */
function findNextOpenDiaryTranscriptionItem(
  diaryTranscriptionOrder: readonly DiaryTranscriptionItem[],
  otherOpenDiaryTranscriptionItems: readonly DiaryTranscriptionItem[],
  diaryEntryId: string,
): DiaryTranscriptionItem | null {
  const diaryTranscriptionItemIndex = diaryTranscriptionOrder.findIndex(
    (diaryTranscriptionItem) => diaryTranscriptionItem.diaryEntry.id === diaryEntryId,
  );
  return (
    otherOpenDiaryTranscriptionItems.find(
      (diaryTranscriptionItem) => diaryTranscriptionOrder.indexOf(diaryTranscriptionItem) > diaryTranscriptionItemIndex,
    ) ??
    otherOpenDiaryTranscriptionItems[0] ??
    null
  );
}
