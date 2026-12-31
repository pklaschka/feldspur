/**
 * Going from entry to entry in the diary transcription sheet: “Nächster Eintrag”, “Voriger Eintrag”, “Fertig”, “Zum
 * nächsten ohne Text”, and the way to the time axis. Every step saves first and does not go on while saving fails.
 */
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { DiaryEntryView, SessionView } from "../../../../../shared/api.ts";
import { useCommand } from "../../../../commands/index.ts";
import { getSessionViewQuery, usePlatform } from "../../../../platform/index.ts";
import { announce, showToast } from "../../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../../commands.ts";
import { useShowSubjectFunction } from "../../subject/useShowSubjectFunction.ts";
import {
  getUntranscribedDiaryEntries,
  getDiaryTranscriptionNeighbours,
  getDiaryTranscriptionOrder,
  isContextTextWithoutScan,
  type DiaryTranscriptionNeighbours,
} from "./diaryTranscriptionOrder.ts";
import { useFormatDiaryTranscriptionTallyFunction } from "./DiaryTranscriptionTally.tsx";
import type { DiaryEntryDraftHandle } from "../diaryEntryText/useDiaryEntryDraft.ts";

/** What `useDiaryTranscriptionSteps` gives the sheet. */
export interface DiaryTranscriptionSteps {
  diaryTranscriptionOrder: DiaryEntryView[];
  neighbours: DiaryTranscriptionNeighbours;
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
  showNextUntranscribedDiaryEntry: (() => void) | null;
  /** “Auf der Zeitachse ändern”: saves and opens the entry in the task “Tagebuch”, which leads back here. */
  editOnTimeline: () => void;
  /** Saves and opens another entry (a flag on the whole scan page). */
  openDiaryEntry: (diaryEntryId: string) => void;
}

/** The room after “Transkription”, where a second “Fertig” leads. */
const ROOM_AFTER_DIARY_TRANSCRIPTION = "preview";

/**
 * The steps of the diary transcription sheet for the open entry, and the commands `showNextDiaryEntry`,
 * `showPreviousDiaryEntry` and `showFollowingDiaryEntry` bound to them. At the end of the order “Nächster Eintrag”
 * leads to the first entry that is not typed up and says so in a toast. When nothing else waits and this entry will be
 * typed up once saved, the button finishes instead: it saves, stays, shows and announces the tally; pressed again, it
 * leads on to “Vorschau”.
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
  const neighbours = getDiaryTranscriptionNeighbours(diaryTranscriptionOrder, diaryEntry.id);
  const otherUntranscribedDiaryEntries = getUntranscribedDiaryEntries(diaryTranscriptionOrder).filter(
    (candidate) => candidate.id !== diaryEntry.id,
  );
  const isFinishing =
    hasCountedDiaryEntry(diaryTranscriptionOrder) &&
    otherUntranscribedDiaryEntries.length === 0 &&
    (isContextTextWithoutScan(diaryEntry) || draftHandle.isTranscribedAfterSaving);
  const isDoneShown = isFinishing && hasPressedFinish;
  const { nextDiaryEntry, previousDiaryEntry } = neighbours;
  const showNext = async () => {
    if (isDoneShown) return navigation.showRoomAfterDiaryTranscription();
    if (!(await draftHandle.saveAndConfirm())) return;
    if (isFinishing) {
      setHasPressedFinish(true);
      // Counted after the save, which may have given this entry its text.
      return announce(formatDiaryTranscriptionTally(getLatestSessionView()));
    }
    if (!nextDiaryEntry) return;
    if (neighbours.isNextDiaryEntryWrapped) showWrappedToast(nextDiaryEntry.label);
    navigation.openDiaryEntry(nextDiaryEntry.id);
  };
  const showPrevious = () => {
    if (previousDiaryEntry) void navigation.openDiaryEntryAfterSaving(previousDiaryEntry.id);
  };
  const nextUntranscribedDiaryEntry = findNextUntranscribedDiaryEntry(
    diaryTranscriptionOrder,
    otherUntranscribedDiaryEntries,
    diaryEntry.id,
  );
  const canShowNext = isFinishing || nextDiaryEntry !== null;
  useCommand(TRANSCRIPTION_COMMANDS.showNextDiaryEntry, () => void showNext(), canShowNext);
  useLeafingOn(neighbours.followingDiaryEntry, navigation.openDiaryEntryAfterSaving);
  useCommand(TRANSCRIPTION_COMMANDS.showPreviousDiaryEntry, showPrevious, previousDiaryEntry !== null);
  return {
    diaryTranscriptionOrder,
    neighbours,
    isFinishing,
    isDoneShown,
    canShowNext,
    showNext: () => void showNext(),
    showPrevious,
    showNextUntranscribedDiaryEntry:
      diaryEntry.isTranscribed && nextUntranscribedDiaryEntry
        ? () => void navigation.openDiaryEntryAfterSaving(nextUntranscribedDiaryEntry.id)
        : null,
    editOnTimeline: () => void navigation.editOnTimeline(),
    openDiaryEntry: (diaryEntryId) => void navigation.openDiaryEntryAfterSaving(diaryEntryId),
  };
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

/** Binds Page Down, which only saves and shows the entry after the open one; at the end it does nothing. */
function useLeafingOn(
  followingDiaryEntry: DiaryEntryView | null,
  openDiaryEntryAfterSaving: (diaryEntryId: string) => Promise<void>,
): void {
  useCommand(
    TRANSCRIPTION_COMMANDS.showFollowingDiaryEntry,
    () => {
      if (followingDiaryEntry) void openDiaryEntryAfterSaving(followingDiaryEntry.id);
    },
    followingDiaryEntry !== null,
  );
}

/** Gives the session's view as it is now, also in a handler that waited for a save and was made before it. */
function useGetLatestSessionViewFunction(renderedSessionView: SessionView): () => SessionView {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { queryKey } = getSessionViewQuery(platform, renderedSessionView.session.id);
  return () => queryClient.getQueryData(queryKey) ?? renderedSessionView;
}

/** Whether the tally counts anything at all; context texts without a scan do not count. */
function hasCountedDiaryEntry(diaryTranscriptionOrder: readonly DiaryEntryView[]): boolean {
  return diaryTranscriptionOrder.some((candidate) => !isContextTextWithoutScan(candidate));
}

/** The first item not typed up after the open entry in the order; none after it: the first one before it. */
function findNextUntranscribedDiaryEntry(
  diaryTranscriptionOrder: readonly DiaryEntryView[],
  otherUntranscribedDiaryEntries: readonly DiaryEntryView[],
  diaryEntryId: string,
): DiaryEntryView | null {
  const diaryEntryIndex = diaryTranscriptionOrder.findIndex((candidate) => candidate.id === diaryEntryId);
  return (
    otherUntranscribedDiaryEntries.find((candidate) => diaryTranscriptionOrder.indexOf(candidate) > diaryEntryIndex) ??
    otherUntranscribedDiaryEntries[0] ??
    null
  );
}
