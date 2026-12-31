import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import type { SessionView } from "../../../../shared/api/index.ts";
import { transcription } from "../store.ts";
import {
  findDefaultSubjectSearch,
  getSubjectSearch,
  getTranscriptionSubject,
  type TranscriptionSubject,
  type TranscriptionSubjectSearch,
} from "../model/index.ts";

/**
 * What the room shows on the right, read from its address. An address that names nothing is replaced by the one of
 * what was open last, or of the first thing there is to do (`findDefaultSubjectSearch`); replaced, not pushed, so
 * “Zurück” does not land on the bare address and loop. Every subject shown is remembered in the room's store.
 *
 * @returns The subject, and `atMediaMs`: the point of the recording the address names, in ms from the start of the file
 *   (`undefined` for none). `{ kind: "none" }` only in a session that holds nothing to transcribe or type up (or for
 *   the moment before the address is replaced).
 */
export function useTranscriptionSubject(sessionView: SessionView): {
  subject: TranscriptionSubject;
  atMediaMs: number | undefined;
} {
  const navigate = useNavigate();
  const search: TranscriptionSubjectSearch = useSearch({ strict: false });
  const subject = getTranscriptionSubject(sessionView, { source: search.source, diaryEntry: search.diaryEntry });
  const subjectSearch = getSubjectSearch(subject);
  const subjectSourceId = subjectSearch?.source;
  const subjectDiaryEntryId = subjectSearch?.diaryEntry;
  const defaultSubjectSearch =
    subject.kind === "none" ? findDefaultSubjectSearch(sessionView, transcription.get().lastSubjectSearch) : null;
  const defaultSourceId = defaultSubjectSearch?.source;
  const defaultDiaryEntryId = defaultSubjectSearch?.diaryEntry;
  // Syncs the address (router, outside this component) with the subject the room falls back on while the address
  // names none; an effect, because navigating while rendering is not allowed.
  useEffect(() => {
    if (defaultSourceId === undefined && defaultDiaryEntryId === undefined) return;
    void navigate({
      to: ".",
      search: (previous) => ({ ...previous, source: defaultSourceId, diaryEntry: defaultDiaryEntryId }),
      replace: true,
    });
  }, [navigate, defaultSourceId, defaultDiaryEntryId]);
  // Syncs the room's store (outside React) with the subject shown, so the room opens it again later.
  useEffect(() => {
    if (subjectSourceId === undefined && subjectDiaryEntryId === undefined) return;
    transcription.send({
      type: "rememberSubject",
      subjectSearch: subjectSourceId === undefined ? { diaryEntry: subjectDiaryEntryId } : { source: subjectSourceId },
    });
  }, [subjectSourceId, subjectDiaryEntryId]);
  const isPhotoOpen = subject.kind === "photoSubject";
  // Syncs the list (its state is in the room's store) with a photo being opened: its row comes in sight. Only as the
  // first photo opens; closed again by hand, the list stays closed from photo to photo.
  useEffect(() => {
    if (isPhotoOpen) transcription.send({ type: "expandPhotoSection" });
  }, [isPhotoOpen]);
  return { subject, atMediaMs: search.at };
}
