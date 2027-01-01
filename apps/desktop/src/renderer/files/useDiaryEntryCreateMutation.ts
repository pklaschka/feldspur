import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import type { SessionView } from "../../shared/api/index.ts";
import { setSessionView, usePlatform, type Platform } from "../platform/index.ts";

/** A call that creates a diary entry: it answers with the session's new view and the id of the new entry. */
export type DiaryEntryCreation = (platform: Platform) => Promise<{ sessionView: SessionView; diaryEntryId: string }>;

/**
 * The mutation for creating a diary entry, by a frame drawn on a scan page (`platform.createDiaryEntry`) or without a
 * scan (`platform.createDiaryEntryWithoutScan`). The session's new view goes straight into the cache; the caller reads
 * the new entry's id from the reply (`onSuccess` of `mutate`) to select the entry. Each creation is a step of the
 * project's history. Every other change of the diary answers with the view alone and goes through
 * `useSessionChangeMutation`. Its failure can be shown elsewhere than where the entry was asked for
 * (`useDiaryEntryCreateError`).
 *
 * @param sessionId The session whose view the replies replace.
 */
export function useDiaryEntryCreateMutation(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  return useMutation({
    mutationKey: getDiaryEntryCreateMutationKey(sessionId),
    // Kept only as long as the place that asked for the entry is there: its failure is not told on coming back.
    gcTime: 0,
    mutationFn: (createDiaryEntry: DiaryEntryCreation) => createDiaryEntry(platform),
    onSuccess: ({ sessionView }) => setSessionView(client, sessionId, sessionView),
  });
}

/**
 * What went wrong when a diary entry of the session was last created, whichever component asked for it
 * (`useDiaryEntryCreateMutation`), as long as that component is there.
 *
 * @returns `null` when nothing did, and as soon as the next entry is being created.
 */
export function useDiaryEntryCreateError(sessionId: string): Error | null {
  const createErrors = useMutationState({
    filters: { mutationKey: getDiaryEntryCreateMutationKey(sessionId) },
    select: ({ state }) => state.error as Error | null,
  });
  return createErrors.at(-1) ?? null;
}

/** Names the creations of a session's diary entries in the cache. */
function getDiaryEntryCreateMutationKey(sessionId: string) {
  return ["files", "createDiaryEntry", sessionId] as const;
}
