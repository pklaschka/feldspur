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
  const { t } = useLingui();
  const navigate = useNavigate();
  const sessionId = sessionView.session.id;
  const [hasPressedFinish, setHasPressedFinish] = useState(false);
  const typedUpTallyText = useTypedUpTallyText(sessionView);
  const typingUpOrder = getTypingUpOrder(sessionView);
  const neighbors = getTypingUpNeighbors(typingUpOrder, diaryEntry.id);
  const openStops = getOpenTypingUpStops(typingUpOrder);
  const otherOpenStops = openStops.filter((stop) => stop.diaryEntry.id !== diaryEntry.id);
  const hasStopsToTypeUp = typingUpOrder.some((stop) => !isContextTextWithoutScan(stop.diaryEntry));
  const isFinishing =
    hasStopsToTypeUp &&
    otherOpenStops.length === 0 &&
    (isContextTextWithoutScan(diaryEntry) || draftHandle.isTypedUpAfterSaving);
  const isDoneShown = isFinishing && hasPressedFinish;

  const openSubject = (search: { diaryEntry: string }) =>
    void navigate({ to: "/session/$sessionId/$room", params: { sessionId, room: "transcription" }, search });
  const openAfterSaving = async (diaryEntryId: string) => {
    if (await draftHandle.saveNow()) openSubject({ diaryEntry: diaryEntryId });
  };
  const showNext = async () => {
    if (isDoneShown)
      return void navigate({ to: "/session/$sessionId/$room", params: { sessionId, room: ROOM_AFTER_TYPING_UP } });
    if (!(await draftHandle.saveAndConfirm())) return;
    if (isFinishing) {
      setHasPressedFinish(true);
      announce(typedUpTallyText);
      return;
    }
    const nextStop = neighbors.nextStop;
    if (!nextStop) return;
    if (neighbors.isNextStopWrapped) {
      const diaryEntryLabel = nextStop.diaryEntry.label;
      showToast({
        text: t({
          comment:
            "Toast after “Nächster Eintrag” on the last diary entry while earlier ones are not typed up; {diaryEntryLabel}: short label of the entry it leads to, like T-01 · 4",
          message: `Weiter beim ersten Eintrag ohne Text: ${diaryEntryLabel}`,
        }),
      });
    }
    openSubject({ diaryEntry: nextStop.diaryEntry.id });
  };
  const previousStop = neighbors.previousStop;
  const showPrevious = () => {
    if (previousStop) void openAfterSaving(previousStop.diaryEntry.id);
  };
  const nextOpenStop = findNextOpenStop(typingUpOrder, otherOpenStops, diaryEntry.id);
  const editOnTimeline = async () => {
    if (!(await draftHandle.saveNow())) return;
    void navigate({
      to: "/session/$sessionId/timeline/diary",
      params: { sessionId },
      search: { diaryEntry: diaryEntry.id, returnTo: "transcription" },
    });
  };
  const canShowNext = isFinishing || neighbors.nextStop !== null;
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
      diaryEntry.isTypedUp && nextOpenStop ? () => void openAfterSaving(nextOpenStop.diaryEntry.id) : null,
    editOnTimeline: () => void editOnTimeline(),
    openDiaryEntry: (diaryEntryId) => void openAfterSaving(diaryEntryId),
  };
}

/** The first stop not typed up after the open entry in the order; none after it: the first one before it. */
function findNextOpenStop(
  typingUpOrder: readonly TypingUpStop[],
  otherOpenStops: readonly TypingUpStop[],
  diaryEntryId: string,
): TypingUpStop | null {
  const stopIndex = typingUpOrder.findIndex((stop) => stop.diaryEntry.id === diaryEntryId);
  return (
    otherOpenStops.find((stop) => typingUpOrder.indexOf(stop) > stopIndex) ?? otherOpenStops[0] ?? null
  );
}
