/**
 * Room “Vorschau” (preview): here everything comes together. The montage plays from the originals as it will stand in
 * the montage video, with the session transcript and the context beside it, in the viewer itself: the same skeleton
 * and script as the exported HTML file, embedded in a frame (`embeddedViewer/`). This file fetches the data and puts
 * the lead and the frame together; the states that stand in the frame's place are files of their own.
 */
import { Trans } from "@lingui/react/macro";
import { useQuery, useSuspenseQuery, type UseQueryResult } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useId } from "react";
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { SessionPreview, SessionView } from "../../../shared/api.ts";
import { getSessionPreviewQuery, getSessionViewQuery, usePlatform } from "../../platform/index.ts";
import { EmbeddedViewer } from "./embeddedViewer/EmbeddedViewer.tsx";
import { OutdatedPreviewNote } from "./OutdatedPreviewNote.tsx";
import { PreviewError } from "./PreviewError.tsx";
import { PreviewLead } from "./PreviewLead.tsx";
import { NoMaterialMessage, NothingTimedMessage } from "./PreviewMessage.tsx";
import { PreviewSkeleton } from "./PreviewSkeleton.tsx";
import { preview } from "./store.ts";
import styles from "./Room.module.css";

/**
 * The room “Vorschau” of a session: at the top the lead (“Hier kommt alles zusammen.”, the note on uncertain files,
 * the switch “Zwischenzeiten überspringen”), below it the embedded viewer over the rest of the room. While the preview
 * is being built, could not be built, or has nothing to show, a placeholder or message stands in the viewer's place;
 * the lead stays. A preview that could not be built anew stays with a note above it. An address with
 * `?plainDateTimeMs=` opens at that session time, otherwise the room opens where it was last seen. Reads the session's
 * view itself; the route has loaded it.
 */
export function PreviewRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const { data: sessionView } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const headingId = useId();
  return (
    <section className={styles.room} aria-labelledby={headingId}>
      <PreviewLead sessionView={sessionView} headingId={headingId} />
      <EmbeddedViewerOrMessage sessionView={sessionView} />
    </section>
  );
}

/**
 * What stands below the lead: the embedded viewer, or what is said in its place. The frame stays mounted behind a
 * message, so it is ready the moment there is something to show.
 */
function EmbeddedViewerOrMessage({ sessionView }: { sessionView: SessionView }) {
  const platform = usePlatform();
  const sessionId = sessionView.session.id;
  const chosenMontageMode = preview.useValue((state) => state.montageMode);
  const montageMode = sessionView.session.episodes ? chosenMontageMode : "realtime";
  const arrival: { plainDateTimeMs?: PlainDateTimeMs } = useSearch({ strict: false });
  // Not through Suspense: the frame below must stay mounted while the preview is asked for (the first time, again
  // after a change of the session, and for the other cut), or its playback and view would start over each time. The
  // last answer stays while the next one is on its way, also across the switch “Zwischenzeiten überspringen”.
  const sessionPreviewQuery = useQuery(getSessionPreviewQuery(platform, sessionId, montageMode));
  const sessionPreview = sessionPreviewQuery.data ?? null;
  const hasMaterial = sessionView.sources.length > 0;
  const hasMontage = sessionPreview !== null && sessionPreview.montagePreview.durationMs > 0;
  return (
    <>
      <PreviewProgressStatus isBeingBuilt={hasMaterial && !sessionPreview && !sessionPreviewQuery.error} />
      {hasMaterial ? (
        <PreviewQueryMessage sessionId={sessionId} hasMontage={hasMontage} sessionPreviewQuery={sessionPreviewQuery} />
      ) : (
        <NoMaterialMessage sessionId={sessionId} />
      )}
      <EmbeddedViewer
        sessionView={sessionView}
        sessionPreview={hasMaterial && hasMontage ? sessionPreview : null}
        arrivalPlainDateTimeMs={arrival.plainDateTimeMs}
      />
    </>
  );
}

/** Says to screen readers that the preview is being built; the region stands all the time, only its text comes and goes. */
function PreviewProgressStatus({ isBeingBuilt }: { isBeingBuilt: boolean }) {
  return (
    <p role="status" data-visually-hidden>
      {isBeingBuilt && (
        <Trans comment="Room “Vorschau”, read out only, while the preview of the session is being built">
          Die Vorschau wird aufgebaut.
        </Trans>
      )}
    </p>
  );
}

/**
 * What is said while the preview of a session with material is asked for, could not be built, or has nothing to show;
 * nothing when all is well.
 */
function PreviewQueryMessage(props: {
  sessionId: string;
  hasMontage: boolean;
  sessionPreviewQuery: UseQueryResult<SessionPreview>;
}) {
  const { data: sessionPreview, error, refetch, isFetching } = props.sessionPreviewQuery;
  const retryProps = { onRetry: () => void refetch(), isRetrying: isFetching };
  if (!sessionPreview) return error ? <PreviewError error={error} {...retryProps} /> : <PreviewSkeleton />;
  return (
    <>
      {error && <OutdatedPreviewNote error={error} {...retryProps} />}
      {!props.hasMontage && <NothingTimedMessage sessionId={props.sessionId} />}
    </>
  );
}
