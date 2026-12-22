import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { TranscriptLineView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { setSessionView, usePlatform } from "../../../platform/index.ts";
import { announce, LinkButton } from "../../../ui/index.ts";
import { focusByAttribute, NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE } from "../focusTargets.ts";
import { transcription } from "../store.ts";
import { findNextUnreadImportTranscriptLine } from "./unreadImport.ts";
import styles from "./UnreadImportBar.module.css";

/** Properties of `UnreadImportBar`: fixed for Stufe 6, the lines of a recording set it above their list. */
export interface UnreadImportBarProps {
  /** All lines of the open recording in the order shown; the bar picks the unread imported ones itself. */
  transcriptLines: TranscriptLineView[];
  /** Shows a line and takes it up for editing (“Zur nächsten”). */
  onShowTranscriptLine: (transcriptLineId: string) => void;
}

/**
 * The bar above the lines of a recording while imported lines are unread: how many, “Zur nächsten”, which leads to
 * the next one after the line being edited, and “Alle als gelesen markieren”. Marking is work state, so it makes no
 * undo step. Draws nothing once every line is read.
 */
export function UnreadImportBar({ transcriptLines, onShowTranscriptLine }: UnreadImportBarProps): ReactNode {
  const { t } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const editedTranscriptLineId = transcription.useValue((state) => state.editedTranscriptLineId);
  const markAllReadMutation = useMutation({
    mutationFn: (transcriptLineIds: string[]) => platform.markTranscriptLinesRead(transcriptLineIds),
    onSuccess: (sessionView) => {
      setSessionView(queryClient, sessionView.session.id, sessionView);
      announce(
        t({
          comment: "Read out after “Alle als gelesen markieren” above the lines of a recording",
          message: "Alle importierten Zeilen als gelesen markiert.",
        }),
      );
      // The bar goes with the last mark, and the focus with it: it moves on to the row for new lines.
      focusByAttribute(NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE);
    },
  });
  const unreadTranscriptLineIds = transcriptLines
    .filter((transcriptLine) => transcriptLine.isUnreadImport)
    .map((transcriptLine) => transcriptLine.id);
  const unreadTranscriptLineCount = unreadTranscriptLineIds.length;
  const nextUnreadTranscriptLine = findNextUnreadImportTranscriptLine(transcriptLines, editedTranscriptLineId);
  if (unreadTranscriptLineCount === 0) return null;
  return (
    <div className={styles.unreadImportBar}>
      <div className={styles.row}>
        <p className={styles.count}>
          <Plural
            value={unreadTranscriptLineCount}
            one="# importierte Zeile noch nicht gelesen"
            other="# importierte Zeilen noch nicht gelesen"
          />
        </p>
        {nextUnreadTranscriptLine && (
          <LinkButton onClick={() => onShowTranscriptLine(nextUnreadTranscriptLine.id)}>
            <Trans comment="Link above the lines of a recording: leads to the next imported line that is not read yet and takes it up for editing">
              Zur nächsten
            </Trans>
          </LinkButton>
        )}
        <LinkButton
          disabled={markAllReadMutation.isPending}
          onClick={() => markAllReadMutation.mutate(unreadTranscriptLineIds)}
        >
          <Trans comment="Link above the lines of a recording: takes the mark “not read yet” off all imported lines">
            Alle als gelesen markieren
          </Trans>
        </LinkButton>
      </div>
      {markAllReadMutation.error && <ErrorNote error={markAllReadMutation.error} />}
    </div>
  );
}
