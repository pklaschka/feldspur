import { Trans } from "@lingui/react/macro";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { useDiaryEntryCreateMutation } from "../../../../files/index.ts";
import { Button } from "../../../../ui/index.ts";
import { timeline } from "../../store.ts";
import { type DiaryTaskSearch, getDiaryReturnRoom } from "../../model/index.ts";
import { useDiaryPlace } from "./useDiaryPlace.ts";
import styles from "./DiaryTaskTools.module.css";

/**
 * What the task “Tagebuch” puts into the head of the task panel: “+ Eintrag ohne Scan”, which creates an entry and
 * selects it, and, coming from typing up (`?returnTo=transcription`), “← Zurück zum Abtippen”. The card of the new
 * entry takes the focus (`TimelineState.freshDiaryEntryId`), and what goes wrong shows in the task (`DiaryTask`).
 */
export function DiaryTaskTools({ sessionView }: { sessionView: SessionView }) {
  const diaryPlace = useDiaryPlace(sessionView);
  const createMutation = useDiaryEntryCreateMutation(sessionView.session.id);
  const createDiaryEntryWithoutScan = () =>
    createMutation.mutate((platform) => platform.createDiaryEntryWithoutScan(sessionView.session.id), {
      onSuccess: ({ diaryEntryId }) => {
        timeline.send({ type: "setFreshDiaryEntry", diaryEntryId });
        diaryPlace.showDiaryEntryWithoutScan(diaryEntryId);
      },
    });
  return (
    <div className={styles.diaryTaskTools}>
      <ReturnToTypingButton />
      <Button size="sm" icon="plus" onClick={createDiaryEntryWithoutScan}>
        <Trans comment="Button in the head of the task “Tagebuch”: creates a diary entry that has no frame on a scan, to be typed up later">
          Eintrag ohne Scan
        </Trans>
      </Button>
    </div>
  );
}

/**
 * “← Zurück zum Abtippen”, the main button in the head for someone who came from typing up
 * (`?returnTo=transcription`): opens the room the address names at the selected entry. Nothing otherwise.
 */
function ReturnToTypingButton() {
  const navigate = useNavigate();
  const search: DiaryTaskSearch & { diaryEntry?: string } = useSearch({ strict: false });
  const sessionId = useParams({ strict: false }).sessionId ?? "";
  if (!search.returnTo) return null;
  const returnRoom = getDiaryReturnRoom(search.returnTo);
  const diaryEntry = search.diaryEntry;
  return (
    <Button
      size="sm"
      variant="primary"
      icon="back"
      onClick={() =>
        void navigate({
          to: "/session/$sessionId/$room",
          params: { sessionId, room: returnRoom },
          search: diaryEntry === undefined ? {} : { diaryEntry },
        })
      }
    >
      <Trans comment="Main button in the head of the task “Tagebuch” after coming from typing up: leads back to the room “Transkription”, to the entry being typed up">
        Zurück zum Abtippen
      </Trans>
    </Button>
  );
}
