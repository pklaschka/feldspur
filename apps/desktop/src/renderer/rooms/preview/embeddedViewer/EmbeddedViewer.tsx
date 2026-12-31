/**
 * The embedded viewer: the `<iframe>` in which the room “Vorschau” shows the viewer itself, with the same skeleton and
 * script as the exported HTML file (`embedded-viewer.html`, `page/`). This file holds the frame and its connection.
 */
import { useLingui } from "@lingui/react/macro";
import { useRef } from "react";
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { SessionPreview, SessionView } from "../../../../shared/api/index.ts";
import { usePreviewViewerCommands } from "./usePreviewViewerCommands.ts";
import { useViewerTooltips } from "./useViewerTooltips.ts";
import { useEmbeddedViewerConnection } from "./useEmbeddedViewerConnection.ts";
import { useFocusReturnToFrame } from "./useFocusReturnToFrame.ts";
import styles from "./EmbeddedViewer.module.css";

/** Properties of `EmbeddedViewer`. */
export interface EmbeddedViewerProps {
  sessionView: SessionView;
  /**
   * The preview to show. `null` while there is none or it has nothing to show: the frame then stays mounted but
   * hidden, ready for the moment there is something.
   */
  sessionPreview: SessionPreview | null;
  /** The session time the address names (`?plainDateTimeMs=`); `undefined`: none, the remembered view counts. */
  arrivalPlainDateTimeMs: PlainDateTimeMs | undefined;
}

/** Address of the page inside the frame, beside the app's own page (second entry of the build). */
const EMBEDDED_VIEWER_PAGE_ADDRESS = "./embedded-viewer.html";

/**
 * The viewer inside the room “Vorschau”: video, playback bar, time line, session transcript and context, in a frame of
 * its own that fills the space it is given. It loads the session's preview into the frame, reloads it when its content
 * changed, remembers what is seen and attaches the room's commands that act inside the frame. Mount it once and keep
 * it mounted while the room is open, also behind a message that stands in its place (`sessionPreview: null`).
 * `data-loaded` on the frame says that it shows the preview (the gallery's check run waits for it).
 */
export function EmbeddedViewer(props: EmbeddedViewerProps) {
  const { t } = useLingui();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const tooltipByViewerAction = useViewerTooltips();
  const { isLoaded, sendToEmbeddedViewer } = useEmbeddedViewerConnection({
    frameRef,
    sessionView: props.sessionView,
    sessionPreview: props.sessionPreview,
    arrivalPlainDateTimeMs: props.arrivalPlainDateTimeMs,
    tooltipByViewerAction,
  });
  useFocusReturnToFrame(frameRef);
  usePreviewViewerCommands(sendToEmbeddedViewer, isLoaded && props.sessionPreview !== null);
  return (
    <iframe
      ref={frameRef}
      className={styles.embeddedViewer}
      src={EMBEDDED_VIEWER_PAGE_ADDRESS}
      title={t({
        comment:
          "Name of the frame in the room “Vorschau” that holds the viewer: the montage playing and the session transcript beside it",
        message: "Montage und Einsatztranskript",
      })}
      // Every origin, not only the page's own: the built app loads its pages as files, and each file has an origin of
      // its own that the default (the origin of `src`) never matches. Without it “Vollbild” is refused in the frame.
      allow="fullscreen *; autoplay *"
      hidden={props.sessionPreview === null}
      data-loaded={isLoaded || undefined}
    />
  );
}
