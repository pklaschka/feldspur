import { Trans } from "@lingui/react/macro";
import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import type { DiaryTaskSearch } from "./diaryTaskSearch.ts";
import { useDiaryPlace } from "./useDiaryPlace.ts";

/**
 * The sentence of the task “Tagebuch” below the head of the task panel: for someone who came from typing up
 * (`?returnTo=transcription`), however far the task is, “Du kommst vom Abtippen. Rück den Rahmen von T-02 · 2 zurecht,
 * dein Text bleibt.”, otherwise “Dann das Tagebuch. …” while a scan page is open.
 *
 * @param props.doneSentence What the task panel says once the task is done; `null` while something of it is open.
 */
export function DiaryTaskLead(props: { sessionView: SessionView; doneSentence: ReactNode }) {
  const { sessionView, doneSentence } = props;
  const { returnTo }: DiaryTaskSearch = useSearch({ strict: false });
  const { selectedDiaryEntryId } = useDiaryPlace(sessionView);
  if (!returnTo) {
    return (
      doneSentence ?? (
        <Trans comment="Below the head of the task panel: what the task “Tagebuch” is about. The first sentence is set bold.">
          <b>Dann das Tagebuch.</b> Rahmen und Uhrzeit je Eintrag. Abgetippt wird später.
        </Trans>
      )
    );
  }
  const selectedDiaryEntryLabel =
    sessionView.diaryEntries.find((diaryEntry) => diaryEntry.id === selectedDiaryEntryId)?.label ?? null;
  return selectedDiaryEntryLabel === null ? (
    <Trans comment="Below the head of the task “Tagebuch” after coming from typing up a diary entry in the room “Transkription”. The first sentence is set bold.">
      <b>Du kommst vom Abtippen.</b> Rück den Rahmen zurecht, dein Text bleibt.
    </Trans>
  ) : (
    <Trans comment="Below the head of the task “Tagebuch” after coming from typing up a diary entry in the room “Transkription”; {selectedDiaryEntryLabel}: the entry's short label, such as T-02 · 2. The first sentence is set bold.">
      <b>Du kommst vom Abtippen.</b> Rück den Rahmen von {selectedDiaryEntryLabel} zurecht, dein Text bleibt.
    </Trans>
  );
}
