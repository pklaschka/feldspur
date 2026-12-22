/**
 * Context texts made with “Neuen Kontext schreiben…” from a diary entry and not opened yet: they are empty until one
 * opens them, and are removed again when the room is left with them still empty.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { createRoomStore, getSessionViewQuery, setSessionView, usePlatform } from "../../../platform/index.ts";
import { isContextTextWithoutScan } from "../diary/diaryTranscriptionOrder.ts";

/** What can happen to the texts. */
type UnopenedContextTextsEvent =
  /** “Neuen Kontext schreiben…” made one. */
  | { type: "rememberContextText"; diaryEntryId: string }
  /** Its sheet opened: from now on the sheet looks after it (`useEmptyContextTextRemoval`). */
  | { type: "forgetContextText"; diaryEntryId: string };

/** The store of their diary entries' ids; cleared when the session switches. */
export const unopenedContextTexts = createRoomStore<{ diaryEntryIds: string[] }, UnopenedContextTextsEvent>(
  "transcription/unopenedContextTexts",
  { diaryEntryIds: [] },
  (state, event) => {
    if (event.type === "rememberContextText") state.diaryEntryIds.push(event.diaryEntryId);
    else state.diaryEntryIds = state.diaryEntryIds.filter((diaryEntryId) => diaryEntryId !== event.diaryEntryId);
  },
);

/** Whether an entry is a context text with neither a title nor a word in it. */
const isEmptyContextText = (diaryEntry: DiaryEntryView) =>
  isContextTextWithoutScan(diaryEntry) && diaryEntry.title.trim() === "" && diaryEntry.fullText.trim() === "";

/**
 * Removes the context texts nobody opened when the room is left, with the references to them; each is a step of the
 * history with a message, so it can be taken back. On the way to the time axis that leads back here
 * (`?returnTo=transcription`) they stay. Belongs in a part of the room that is there as long as the room is.
 */
export function useUnopenedContextTextRemoval(sessionId: string): void {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const router = useRouter();
  const diaryEntryIds = unopenedContextTexts.useValue((state) => state.diaryEntryIds);
  const isMountedRef = useRef(false);
  const removeUnopened = useEffectEvent(() => {
    const { returnTo } = router.state.location.search as { returnTo?: string };
    if (isMountedRef.current || returnTo === "transcription") return;
    const sessionView = queryClient.getQueryData(getSessionViewQuery(platform, sessionId).queryKey);
    for (const diaryEntryId of diaryEntryIds) {
      unopenedContextTexts.send({ type: "forgetContextText", diaryEntryId });
      const diaryEntry = sessionView?.diaryEntries.find((candidate) => candidate.id === diaryEntryId);
      if (!diaryEntry || !isEmptyContextText(diaryEntry)) continue;
      platform.deleteDiaryEntry(diaryEntryId).then(
        (sessionViewAfterwards) => setSessionView(queryClient, sessionId, sessionViewAfterwards),
        () => {
          // It is gone already, or the project was closed: nothing left to remove.
        },
      );
    }
  });
  // Syncs the project with the room being left. The check runs a moment after the cleanup, because React's strict mode
  // unmounts and mounts every component once right after its first mount.
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      queueMicrotask(removeUnopened);
    };
  }, []);
}
