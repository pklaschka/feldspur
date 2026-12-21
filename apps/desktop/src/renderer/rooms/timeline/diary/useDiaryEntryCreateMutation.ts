import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SessionView } from "../../../../shared/api.ts";
import { setSessionView, usePlatform, type Platform } from "../../../platform/index.ts";

/** A call that creates a diary entry: it answers with the session's new view and the id of the new entry. */
export type DiaryEntryCreation = (platform: Platform) => Promise<{ sessionView: SessionView; diaryEntryId: string }>;

/**
 * The mutation for creating a diary entry, by a frame drawn on a scan page (`platform.createDiaryEntry`) or without a
 * scan (`platform.createDiaryEntryWithoutScan`). The session's new view goes straight into the cache; the caller reads
 * the new entry's id from the reply (`onSuccess` of `mutate`) to select the entry. Each creation is a step of the
 * project's history. Every other change of the diary answers with the view alone and goes through
 * `useSessionChangeMutation`.
 *
 * @param sessionId The session whose view the replies replace.
 */
export function useDiaryEntryCreateMutation(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (createDiaryEntry: DiaryEntryCreation) => createDiaryEntry(platform),
    onSuccess: ({ sessionView }) => setSessionView(client, sessionId, sessionView),
  });
}
