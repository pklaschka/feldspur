/**
 * Room “Transkription” (transcription): recordings are transcribed, the diary is typed up, transcripts are imported
 * and notes are taken. The frame of the room: the minimap from edge to edge, the list on the left, and on the right
 * whatever the address names (`subject.ts`). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { useLingui } from "@lingui/react/macro";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useRef } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { getSessionViewQuery, usePlatform } from "../../platform/index.ts";
import { FilePictureLightbox } from "../../session/index.ts";
import { TRANSCRIPTION_COMMANDS } from "./commands.ts";
import { ContextFileSheet } from "./context/ContextFileSheet.tsx";
import { DiaryTranscriptionSheet } from "./diary/DiaryTranscriptionSheet.tsx";
import { EmptyRoomMessage } from "./EmptyRoomMessage.tsx";
import { RecordingTranscriptImportDialog } from "./import/RecordingTranscriptImportDialog.tsx";
import { getContextLabel } from "./subject.ts";
import { TranscriptionList } from "./list/TranscriptionList.tsx";
import { MissingSubjectMessage } from "./MissingSubjectMessage.tsx";
import { useTypingIntoNewTranscriptLine } from "./newTranscriptLineTyping.ts";
import { PhotoSubjectSheet } from "./photo/PhotoSubjectSheet.tsx";
import { RecordingPane } from "./recording/RecordingPane.tsx";
import type { RecordingPlayer } from "./recording/recordingPlayer.ts";
import { useRecordingPlayer } from "./recording/useRecordingPlayer.ts";
import { transcription } from "./store.ts";
import type { TranscriptionSubject } from "./subject.ts";
import { RecordingTranscriptPane } from "./recordingTranscript/RecordingTranscriptPane.tsx";
import { TranscriptionMinimap } from "./TranscriptionMinimap.tsx";
import { useArrival, useHighlightEnd, useSearchMarkEnd } from "./useArrival.ts";
import { useTranscriptionSubject } from "./useTranscriptionSubject.ts";
import styles from "./Room.module.css";

/**
 * The room “Transkription” of a session: at the top the minimap with the whole session, below it the list of
 * recordings, diary, context and photos on the left, and on the right the subject the address names: a recording with
 * its playback column and its lines, a diary entry in the diary transcription sheet, a photo to describe, or a file
 * kept as context. An address without a subject opens what was open last. Reads the session's view itself; the route
 * has loaded it.
 */
export function TranscriptionRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const { data: sessionView } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const { subject, atMediaMs } = useTranscriptionSubject(sessionView);
  const player = useRecordingPlayer(sessionView, subject.kind === "recording" ? subject.source : null);
  useArrival(player, atMediaMs);
  useHighlightEnd();
  useSearchMarkEnd();
  useCommand(
    TRANSCRIPTION_COMMANDS.importRecordingTranscript,
    () => {
      if (subject.kind === "recording")
        transcription.send({ type: "openRecordingTranscriptImport", sourceId: subject.source.id });
    },
    subject.kind === "recording",
  );
  const roomRef = useRef<HTMLDivElement>(null);
  useTypingIntoNewTranscriptLine(roomRef, subject.kind === "recording");
  const headingId = useId();
  return (
    <div ref={roomRef} className={styles.room}>
      <TranscriptionMinimap sessionView={sessionView} subject={subject} player={player} />
      <div className={styles.body}>
        <TranscriptionList sessionView={sessionView} subject={subject} />
        <section className={styles.subject} aria-labelledby={headingId}>
          <h2 id={headingId} data-visually-hidden>
            <SubjectHeading subject={subject} />
          </h2>
          <SubjectContent sessionView={sessionView} subject={subject} player={player} />
        </section>
      </div>
      <ImportDialog sessionView={sessionView} />
      <TranscriptionPictureLightbox sessionView={sessionView} />
    </div>
  );
}

/**
 * The heading of the right part, for screen readers (the design shows none): what is open and what one does with it,
 * such as “V-02 C0002.MP4 mitschreiben” or “T-02 · 2 abtippen”.
 */
function SubjectHeading({ subject }: { subject: TranscriptionSubject }) {
  const { t } = useLingui();
  if (subject.kind === "recording") {
    const { label, fileName } = subject.source;
    return t({
      comment:
        "Heading of the right part of the room “Transkription”, read out only: a recording is open to be transcribed; {label}: its short label like V-02, {fileName}: its file",
      message: `${label} ${fileName} mitschreiben`,
    });
  }
  if (subject.kind === "diaryEntry") {
    const diaryEntryLabel = subject.diaryEntry.label;
    return t({
      comment:
        "Heading of the right part of the room “Transkription”, read out only: a diary entry is open to be typed up; {diaryEntryLabel}: its short label like T-02 · 2",
      message: `${diaryEntryLabel} abtippen`,
    });
  }
  if (subject.kind === "contextFile") {
    const contextLabel = getContextLabel(subject.context);
    return t({
      comment:
        "Heading of the right part of the room “Transkription”, read out only: a file kept as context is open; {contextLabel}: its short label like K 2",
      message: `Kontext ${contextLabel}`,
    });
  }
  if (subject.kind === "photoSubject") {
    const photoLabel = subject.shownPhotoSource.label;
    return t({
      comment:
        "Heading of the right part of the room “Transkription”, read out only: a photo is open to be described in words; {photoLabel}: its short label like F-003",
      message: `${photoLabel} beschreiben`,
    });
  }
  return t({
    comment: "Heading of the right part of the room “Transkription” while nothing is open",
    message: "Transkription",
  });
}

/** The right part of the room: what the address names, in the building block made for it, or the message why not. */
function SubjectContent(props: {
  sessionView: SessionView;
  subject: TranscriptionSubject;
  player: RecordingPlayer | null;
}) {
  const { sessionView, subject, player } = props;
  if (subject.kind === "recording")
    return (
      player && (
        <div className={styles.recording}>
          <RecordingPane sessionView={sessionView} source={subject.source} player={player} />
          <RecordingTranscriptPane sessionView={sessionView} source={subject.source} player={player} />
        </div>
      )
    );
  if (subject.kind === "diaryEntry")
    return (
      <DiaryTranscriptionSheet key={subject.diaryEntry.id} sessionView={sessionView} diaryEntry={subject.diaryEntry} />
    );
  if (subject.kind === "contextFile")
    return <ContextFileSheet key={subject.context.key} sessionView={sessionView} context={subject.context} />;
  if (subject.kind === "photoSubject")
    return (
      <PhotoSubjectSheet
        key={subject.source.id}
        sessionView={sessionView}
        shownPhotoSource={subject.shownPhotoSource}
      />
    );
  if (subject.kind === "missing") return <MissingSubjectMessage />;
  return <EmptyRoomMessage sessionId={sessionView.session.id} />;
}

/** The dialog “Transkript importieren”, while the room's store names the recording it is for. */
function ImportDialog(props: { sessionView: SessionView }) {
  const importSourceId = transcription.useValue((state) => state.recordingTranscriptImportSourceId);
  const importSource = props.sessionView.sources.find((source) => source.id === importSourceId);
  if (!importSource) return null;
  return (
    <RecordingTranscriptImportDialog
      sessionView={props.sessionView}
      source={importSource}
      onClose={() => transcription.send({ type: "closeRecordingTranscriptImport" })}
    />
  );
}

/**
 * The picture of a sheet in the lightbox (“Groß ansehen”), while the room's store names it: the same lightbox as in
 * “Zeitachse” and “Material”, with the further photos of a stack or the pages of a PDF scan to page through, the
 * description and, for a missing original, the way to “Originaldateien”. It lies in the room, not in the sheet, and so
 * stays open when the sheet shows a note in the picture's place; it ends with the room, and when its file leaves the
 * session.
 */
function TranscriptionPictureLightbox(props: { sessionView: SessionView }) {
  const lightboxPicture = transcription.useValue((state) => state.lightboxPicture);
  const navigate = useNavigate();
  // Syncs the room's store, which outlives the room, with the room being left (“Originale suchen…”, the application
  // menu): the picture is not in the lightbox any more when someone comes back.
  useEffect(() => () => transcription.send({ type: "closePictureLightbox" }), []);
  const source = props.sessionView.sources.find((otherSource) => otherSource.id === lightboxPicture?.sourceId);
  const isLightboxPictureFileGone = lightboxPicture !== null && source === undefined;
  // Syncs the room's store with the session as the main process last read it: a lightbox picture whose file left the
  // session is forgotten there, so it does not open by itself when the file comes back (“Rückgängig”).
  useEffect(() => {
    if (isLightboxPictureFileGone) transcription.send({ type: "closePictureLightbox" });
  }, [isLightboxPictureFileGone]);
  return (
    <FilePictureLightbox
      open={source !== undefined}
      onClose={() => transcription.send({ type: "closePictureLightbox" })}
      source={source}
      openedScanPageIndex={lightboxPicture?.scanPageIndex}
      sessionView={props.sessionView}
      onSearchOriginals={() => void navigate({ to: "/project/originals" })}
    />
  );
}
