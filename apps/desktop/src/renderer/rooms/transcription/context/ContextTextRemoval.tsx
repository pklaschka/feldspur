/**
 * Getting rid of a context text without a scan from its sheet: the button “Text löschen…” with its question, and the
 * removal of a text that is left without a title and without a word.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { setSessionView, usePlatform } from "../../../platform/index.ts";
import { Button, Dialog } from "../../../ui/index.ts";
import { isContextTextWithoutScan } from "../diary/diaryTranscriptionOrder.ts";
import type { DiaryEntryDraftHandle } from "../diary/useDiaryEntryDraft.ts";
import { unopenedContextTexts } from "./unopenedContextTexts.ts";

/**
 * Removes a context text without a scan that is left with neither a title nor a text: “Kontext schreiben, ohne Scan”
 * makes an empty item at once, and one that stays empty would stand in the session transcript as “K 3” with nothing
 * to it. Does nothing for any other entry.
 *
 * @returns The function to call once the text was deleted by its button: leaving the sheet then removes nothing.
 */
export function useEmptyContextTextRemoval(
  sessionId: string,
  diaryEntry: DiaryEntryView,
  draftHandle: Pick<DiaryEntryDraftHandle, "getCurrentDraft" | "stopSaving">,
): () => void {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const isMountedRef = useRef(false);
  const isDeletedRef = useRef(false);
  const removeIfLeftEmpty = useEffectEvent(() => {
    if (isMountedRef.current || isDeletedRef.current || !isContextTextWithoutScan(diaryEntry)) return;
    const draft = draftHandle.getCurrentDraft();
    if (draft.title.trim() !== "" || draft.fullText.trim() !== "") return;
    draftHandle.stopSaving();
    platform.deleteDiaryEntry(diaryEntry.id).then(
      (sessionView) => setSessionView(queryClient, sessionId, sessionView),
      () => {
        // It is gone already (“Rückgängig” took the new text back): nothing left to remove.
      },
    );
  });
  // Syncs the project with the sheet being left: an empty context text is deleted on the way out. The check runs a
  // moment after the cleanup, because React's strict mode unmounts and mounts every component once right after its
  // first mount; a sheet that is mounted again by then was never left. And tells the store of the context texts
  // nobody opened yet that this one is open now.
  useEffect(() => {
    unopenedContextTexts.send({ type: "forgetContextText", diaryEntryId: diaryEntry.id });
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      queueMicrotask(removeIfLeftEmpty);
    };
  }, [diaryEntry.id]);
  return () => {
    isDeletedRef.current = true;
  };
}

/** Properties of `ContextTextDeleteButton`. */
export interface ContextTextDeleteButtonProps {
  sessionId: string;
  /** The entry of the context text. */
  diaryEntry: DiaryEntryView;
  draftHandle: Pick<DiaryEntryDraftHandle, "stopSaving">;
  /** Called once the text is deleted, before the room leaves the sheet. */
  onDeleted: () => void;
}

/**
 * “Text löschen…” in the sheet of a context text without a scan, the only place to get rid of it: asks first (the
 * focus starts on “Abbrechen”), deletes the item in one step for “Rückgängig”, and leaves the sheet for whatever the
 * room opens by default. An error stays in the question.
 */
export function ContextTextDeleteButton(props: ContextTextDeleteButtonProps) {
  const { t } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isAsking, setIsAsking] = useState(false);
  const deleteMutation = useMutation({
    mutationFn: () => platform.deleteDiaryEntry(props.diaryEntry.id),
    onSuccess: (sessionView) => {
      props.draftHandle.stopSaving();
      props.onDeleted();
      setSessionView(queryClient, props.sessionId, sessionView);
      void navigate({
        to: "/session/$sessionId/$room",
        params: { sessionId: props.sessionId, room: "transcription" },
        replace: true,
      });
    },
  });
  const contextLabel = props.diaryEntry.label;
  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => setIsAsking(true)}>
        <Trans comment="Button in the sheet of a context item that is only a text: asks, then deletes the item">
          Text löschen…
        </Trans>
      </Button>
      <Dialog
        open={isAsking}
        onClose={() => setIsAsking(false)}
        size="sm"
        title={t({
          comment: "Title of the question before a context text is deleted; {contextLabel}: its short label like K 1",
          message: `${contextLabel} löschen?`,
        })}
        description={t({
          comment: "Below the question before a context text is deleted",
          message: "Titel und Text verschwinden aus dem Kontext. Das lässt sich rückgängig machen.",
        })}
        actions={
          <>
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the question opens on the answer that deletes nothing */}
            <Button autoFocus onClick={() => setIsAsking(false)}>
              <Trans comment="Button of the question before a context text is deleted: keeps it">Abbrechen</Trans>
            </Button>
            <Button variant="primary" disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate()}>
              <Trans comment="Button of the question before a context text is deleted: deletes it">Löschen</Trans>
            </Button>
          </>
        }
      >
        {deleteMutation.error !== null && <ErrorNote error={deleteMutation.error} />}
      </Dialog>
    </>
  );
}
