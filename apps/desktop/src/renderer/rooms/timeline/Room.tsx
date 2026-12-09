/**
 * Room “Zeitachse” (timeline): sync clocks, place the diary and resolve conflicts. Still empty; the room is built in
 * stages 4 and 5 of the implementation plan (#251). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Zeitachse” (timeline) of a session; still a placeholder. */
export function TimelineRoom(props: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder heading="h2" title={t`Zeitachse`}>
      <Trans>
        Hier entsteht: Uhren abgleichen, Tagebuch einordnen und Widersprüche entscheiden. Einsatz {props.sessionId}.
      </Trans>
    </Placeholder>
  );
}
