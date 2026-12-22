import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Note } from "../../../ui/index.ts";

/**
 * What the playback column says in place of picture and waveform while the original of the open recording is not at
 * its place: the lines can still be read and changed, playing waits for the file; with the way to the file in the
 * room “Material”.
 */
export function MissingOriginalNote(props: { sessionId: string; sourceId: string }) {
  return (
    <Note
      tone="warn"
      actions={
        <Link
          to="/session/$sessionId/$room"
          params={{ sessionId: props.sessionId, room: "material" }}
          search={{ source: props.sourceId }}
        >
          <Trans comment="Link in the playback column of the room “Transkription” when the original of the open recording is missing: leads to the file in the room “Material”">
            Im Material zeigen
          </Trans>
        </Link>
      }
    >
      <p>
        <Trans comment="Playback column of the room “Transkription”, in place of picture and waveform, when the original file of the open recording is missing">
          Das Original fehlt. Die Zeilen kannst du lesen und ändern, abspielen geht erst wieder, wenn die Datei da ist.
        </Trans>
      </p>
    </Note>
  );
}
