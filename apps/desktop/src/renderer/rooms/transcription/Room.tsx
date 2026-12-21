/**
 * Room “Transkription” (transcription): recordings are transcribed, the diary is typed up, transcripts are imported
 * and notes are taken. The frame of the room: the day strip from edge to edge, the list on the left, and on the right
 * whatever the address names (`subject.ts`). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { useSuspenseQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import type { SessionView } from "../../../shared/api.ts";
import { getSessionViewQuery, usePlatform } from "../../platform/index.ts";
import { ContextFileSheet } from "./context/ContextFileSheet.tsx";
import { DiaryTypingUpSheet } from "./diary/DiaryTypingUpSheet.tsx";
import { TranscriptImportDialog } from "./import/TranscriptImportDialog.tsx";
import { RecordingPane } from "./recording/RecordingPane.tsx";
import { useRecordingPlayer } from "./recording/useRecordingPlayer.ts";
import { transcription } from "./store.ts";
import { getTranscriptionSubject, type TranscriptionSubject, type TranscriptionSubjectSearch } from "./subject.ts";
import { RecordingTranscript } from "./transcript/RecordingTranscript.tsx";
import styles from "./Room.module.css";

/**
 * The room “Transkription” of a session: at the top the day strip with the whole session, below it the list of
 * recordings, diary, context and photos on the left, and on the right the subject the address names: a recording with
 * its playback column and its lines, a diary entry in the typing-up sheet, or a file kept as context. Reads the
 * session's view itself; the route has loaded it.
 */
export function TranscriptionRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const { data: sessionView } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const search: TranscriptionSubjectSearch = useSearch({ strict: false });
  const subject = getTranscriptionSubject(sessionView, search);
  return (
    <div className={styles.room}>
      <div className={styles.body}>
        <SubjectArea sessionView={sessionView} subject={subject} />
      </div>
      <ImportDialog sessionView={sessionView} />
    </div>
  );
}

/** The right part of the room: what the address names, in the building block made for it. */
function SubjectArea(props: { sessionView: SessionView; subject: TranscriptionSubject }) {
  const { sessionView, subject } = props;
  const player = useRecordingPlayer(sessionView, subject.kind === "recording" ? subject.source : null);
  if (subject.kind === "recording" && player)
    return (
      <div className={styles.recording}>
        <RecordingPane sessionView={sessionView} source={subject.source} player={player} />
        <RecordingTranscript sessionView={sessionView} source={subject.source} player={player} />
      </div>
    );
  if (subject.kind === "diaryEntry")
    return <DiaryTypingUpSheet key={subject.diaryEntry.id} sessionView={sessionView} diaryEntry={subject.diaryEntry} />;
  if (subject.kind === "contextFile")
    return <ContextFileSheet key={subject.context.key} sessionView={sessionView} context={subject.context} />;
  return null;
}

/** The dialog “Transkript importieren”, while the room's store names the recording it is for. */
function ImportDialog(props: { sessionView: SessionView }) {
  const importSourceId = transcription.useValue((state) => state.transcriptImportSourceId);
  const importSource = props.sessionView.sources.find((source) => source.id === importSourceId);
  if (!importSource) return null;
  return (
    <TranscriptImportDialog
      sessionView={props.sessionView}
      source={importSource}
      onClose={() => transcription.send({ type: "closeTranscriptImport" })}
    />
  );
}
