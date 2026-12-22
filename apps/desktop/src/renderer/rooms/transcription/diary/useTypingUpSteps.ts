/**
 * Going from entry to entry in the typing-up sheet: “Nächster Eintrag”, “Voriger Eintrag”, “Fertig”, “Zum nächsten
 * ohne Text”, and the way to the time axis. Every step saves first and does not go on while saving fails.
 */
import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { announce, showToast } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import {
  getOpenTypingUpStops,
  getTypingUpNeighbors,
  getTypingUpOrder,
  isContextTextWithoutScan,
  type TypingUpNeighbors,
  type TypingUpStop,
} from "./typingUpOrder.ts";
import { useTypedUpTallyText } from "./TypedUpTally.tsx";
import type { DiaryEntryDraftHandle } from "./useDiaryEntryDraft.ts";

/** The room after “Transkription”, where a second “Fertig” leads. */
const ROOM_AFTER_TYPING_UP = "preview";

/** What `useTypingUpSteps` gives the sheet. */
export interface TypingUpSteps {
  typingUpOrder: TypingUpStop[];
  neighbors: TypingUpNeighbors;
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
  showNextOpenStop: (() => void) | null;
  /** “Auf der Zeitachse ändern”: saves and opens the entry in the task “Tagebuch”, which leads back here. */
  editOnTimeline: () => void;
  /** Saves and opens another entry (a flag on the whole scan page). */
  openDiaryEntry: (diaryEntryId: string) => void;
}

/** The ways out of the open entry, each saving the draft first and staying while saving fails. */
function useTypingUpNavigation(sessionId: string, diaryEntryId: string, draftHandle: DiaryEntryDraftHandle) {
  const navigate = useNavigate();
  const openDiaryEntry = (openedDiaryEntryId: string) =>
    void navigate({
      to: "/session/$sessionId/$room",
      params: { sessionId, room: "transcription" },
      search: { diaryEntry: openedDiaryEntryId },
    });
  return {
    /** Opens another entry without saving here (the caller has saved). */
    openDiaryEntry,
    openDiaryEntryAfterSaving: async (openedDiaryEntryId: string) => {
      if (await draftHandle.saveNow()) openDiaryEntry(openedDiaryEntryId);
    },
    showRoomAfterTypingUp: () =>
      void navigate({ to: "/session/$sessionId/$room", params: { sessionId, room: ROOM_AFTER_TYPING_UP } }),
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
function useShowWrappedToast(): (diaryEntryLabel: string) => void {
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

/**
 * The steps of the typing-up sheet for the open entry, and the commands `showNextDiaryEntry` and
 * `showPreviousDiaryEntry` bound to them. At the end of the order “Nächster Eintrag” leads to the first entry that is
 * not typed up and says so in a toast. When nothing else waits and this entry will be typed up once saved, the button
 * finishes instead: it saves, stays, shows and announces the tally; pressed again, it leads on to “Vorschau”.
 */
export function useTypingUpSteps(
  sessionView: SessionView,
  diaryEntry: DiaryEntryView,
  draftHandle: DiaryEntryDraftHandle,
): TypingUpSteps {
  const [hasPressedFinish, setHasPressedFinish] = useState(false);
  const typedUpTallyText = useTypedUpTallyText(sessionView);
  const showWrappedToast = useShowWrappedToast();
  const navigation = useTypingUpNavigation(sessionView.session.id, diaryEntry.id, draftHandle);
  const typingUpOrder = getTypingUpOrder(sessionView);
  const neighbors = getTypingUpNeighbors(typingUpOrder, diaryEntry.id);
  const otherOpenStops = getOpenTypingUpStops(typingUpOrder).filter((stop) => stop.diaryEntry.id !== diaryEntry.id);
  const hasStopsToTypeUp = typingUpOrder.some((stop) => !isContextTextWithoutScan(stop.diaryEntry));
  const isFinishing =
    hasStopsToTypeUp &&
    otherOpenStops.length === 0 &&
    (isContextTextWithoutScan(diaryEntry) || draftHandle.isTypedUpAfterSaving);
  const isDoneShown = isFinishing && hasPressedFinish;
  const { nextStop, previousStop } = neighbors;
  const showNext = async () => {
    if (isDoneShown) return navigation.showRoomAfterTypingUp();
    if (!(await draftHandle.saveAndConfirm())) return;
    if (isFinishing) {
      setHasPressedFinish(true);
      return announce(typedUpTallyText);
    }
    if (!nextStop) return;
    if (neighbors.isNextStopWrapped) showWrappedToast(nextStop.diaryEntry.label);
    navigation.openDiaryEntry(nextStop.diaryEntry.id);
  };
  const showPrevious = () => {
    if (previousStop) void navigation.openDiaryEntryAfterSaving(previousStop.diaryEntry.id);
  };
  const nextOpenStop = findNextOpenStop(typingUpOrder, otherOpenStops, diaryEntry.id);
  const canShowNext = isFinishing || nextStop !== null;
  useCommand(TRANSCRIPTION_COMMANDS.showNextDiaryEntry, () => void showNext(), canShowNext);
  useCommand(TRANSCRIPTION_COMMANDS.showPreviousDiaryEntry, showPrevious, previousStop !== null);
  return {
    typingUpOrder,
    neighbors,
    isFinishing,
    isDoneShown,
    canShowNext,
    showNext: () => void showNext(),
    showPrevious,
    showNextOpenStop:
      diaryEntry.isTypedUp && nextOpenStop
        ? () => void navigation.openDiaryEntryAfterSaving(nextOpenStop.diaryEntry.id)
        : null,
    editOnTimeline: () => void navigation.editOnTimeline(),
    openDiaryEntry: (diaryEntryId) => void navigation.openDiaryEntryAfterSaving(diaryEntryId),
  };
}

/** The first stop not typed up after the open entry in the order; none after it: the first one before it. */
function findNextOpenStop(
  typingUpOrder: readonly TypingUpStop[],
  otherOpenStops: readonly TypingUpStop[],
  diaryEntryId: string,
): TypingUpStop | null {
  const stopIndex = typingUpOrder.findIndex((stop) => stop.diaryEntry.id === diaryEntryId);
  return otherOpenStops.find((stop) => typingUpOrder.indexOf(stop) > stopIndex) ?? otherOpenStops[0] ?? null;
}
