/**
 * Changing what a diary entry refers to (“Verweist auf” in the diary transcription sheet).
 */
import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { ContextView, DiaryEntryView } from "../../../../shared/api.ts";
import { usePlatform } from "../../../platform/index.ts";
import { showToast } from "../../../ui/index.ts";
import { getContextLabel, getContextSubjectSearch } from "../list/items.ts";
import type { SerialSaving } from "./useSerialSaving.ts";

/**
 * The changes to an entry's references, each through the sheet's queue of saves (a changed reference waits for the
 * text before it) and one step for “Rückgängig”.
 *
 * @returns `addRef` and `removeRef` for the key of a context item (`ContextView.key`), and `writeNewContext`: makes an
 *   empty context text, refers to it and, instead of leaving the entry, offers “Öffnen” in a toast.
 */
export function useDiaryEntryRefChanges(sessionId: string, diaryEntry: DiaryEntryView, saving: SerialSaving) {
  const { t } = useLingui();
  const platform = usePlatform();
  const navigate = useNavigate();
  const saveRefs = (refs: string[]) => void saving.run(() => platform.setDiaryEntryRefs(diaryEntry.id, refs));
  const showNewContextToast = (newContext: ContextView) => {
    const contextLabel = getContextLabel(newContext);
    showToast({
      tone: "good",
      text: t({
        comment:
          "Toast after “Neuen Kontext schreiben…” in the diary transcription sheet; {contextLabel}: the new context item's short label like K 3",
        message: `${contextLabel} ist angelegt und verwiesen.`,
      }),
      action: {
        label: t({ comment: "Action of the toast after a new context item was made: opens it", message: "Öffnen" }),
        run: () =>
          void navigate({
            to: "/session/$sessionId/$room",
            params: { sessionId, room: "transcription" },
            search: getContextSubjectSearch(newContext),
          }),
      },
    });
  };
  const writeNewContext = async () => {
    // Two saves, so the new item is in the cache even if referring to it fails.
    let newContextKey: string | null = null;
    await saving.run(async () => {
      const created = await platform.createContextText(sessionId, { title: "", text: "" });
      newContextKey = created.key;
      return created.sessionView;
    });
    if (newContextKey === null) return;
    const contextKey: string = newContextKey;
    await saving.run(async () => {
      const sessionViewWithRef = await platform.setDiaryEntryRefs(diaryEntry.id, [...diaryEntry.refs, contextKey]);
      const newContext = sessionViewWithRef.context.find((context) => context.key === contextKey);
      if (newContext) showNewContextToast(newContext);
      return sessionViewWithRef;
    });
  };
  return {
    addRef: (contextKey: string) => saveRefs([...diaryEntry.refs, contextKey]),
    removeRef: (contextKey: string) => saveRefs(diaryEntry.refs.filter((ref) => ref !== contextKey)),
    writeNewContext: () => void writeNewContext(),
  };
}
