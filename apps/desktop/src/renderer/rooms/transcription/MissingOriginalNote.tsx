import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Note, type NoteProps } from "../../ui/index.ts";

/** Properties of `MissingOriginalNote`. */
export interface MissingOriginalNoteProps {
  /** `bad` where nothing can be done without the file, `warn` where part of the work goes on. */
  tone: NoteProps["tone"];
  sessionId: string;
  /** The file whose original is missing. */
  sourceId: string;
  /** What is missing and what has to wait for it. */
  children: ReactNode;
}

/**
 * What the room says in place of a picture while the original of the open file is not at its place, with the way to the
 * file in the room “Material”.
 */
export function MissingOriginalNote(props: MissingOriginalNoteProps) {
  return (
    <Note
      tone={props.tone}
      actions={
        <Link
          to="/session/$sessionId/$room"
          params={{ sessionId: props.sessionId, room: "material" }}
          search={{ source: props.sourceId }}
        >
          <Trans comment="Link in the room “Transkription” when the original of the open recording or scan is missing: leads to the file in the room “Material”">
            Im Material zeigen
          </Trans>
        </Link>
      }
    >
      <p>{props.children}</p>
    </Note>
  );
}
