/**
 * The sheet of a file kept as context in the room “Transkription”: a photo, a PDF or a scan that stands in the
 * session transcript without a time. The design shows no screen for it; it follows the diary transcription sheet.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ContextView, SessionView, SourceView } from "../../../../shared/api.ts";
import { ErrorNote, useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import { ScanPagePicture } from "../../../session/index.ts";
import { IconButton, Lightbox, SavedMark, Sheet } from "../../../ui/index.ts";
import { SheetBar } from "../diary/SheetBar.tsx";
import { MentionedBy } from "../diary/ReferenceLine.tsx";
import { getContextLabel } from "../list/items.ts";
import { ContextDetailField } from "./ContextDetailField.tsx";
import styles from "./ContextFileSheet.module.css";

/** Properties of `ContextFileSheet`: fixed for Stufe 6, the room hands exactly these. */
export interface ContextFileSheetProps {
  sessionView: SessionView;
  /** The open context item, which is a file (`sourceId` is set). */
  context: ContextView;
}

/**
 * The sheet of a file kept as context (a photo, a PDF, a scan) over the whole width right of the list. Above it the
 * bar (“K 3”, “Kontext”, “ohne Uhrzeit”); on the sheet the picture on the left (a click or “Groß ansehen” shows it
 * large) and on the right “Titel” and “Entstanden”, which save when they are left, the file's text where it has one
 * (read only: it is the content of the file), and “Erwähnt in” with the diary entries that refer to it. The room
 * gives it a `key` per item.
 */
export function ContextFileSheet({ sessionView, context }: ContextFileSheetProps): ReactNode {
  const { t } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const source = sessionView.sources.find((candidate) => candidate.id === context.sourceId);
  const showErrorAfterLeaving = useShowErrorAfterLeavingFunction();
  const saveDetails = async (details: { title?: string; made?: string }) => {
    try {
      await sessionChangeMutation.mutateAsync((platform) => platform.setContextDetails(context.key, details));
    } catch (error) {
      showErrorAfterLeaving(error);
      throw error;
    }
  };
  return (
    <div className={styles.contextFileSheet}>
      <SheetBar
        label={getContextLabel(context)}
        isContext
        title={t({ comment: "Bar above the sheet of a file kept as context: what is open", message: "Kontext" })}
        detail={
          <Trans comment="Bar above the sheet of a file kept as context: context items have no time">
            ohne Uhrzeit
          </Trans>
        }
      />
      <Sheet className={styles.sheet}>
        <div className={styles.picture}>{source && <ContextFilePicture source={source} />}</div>
        <div className={styles.details}>
          <ContextDetailField
            label={t({ comment: "Label of the title field of a context item in its sheet", message: "Titel" })}
            savedText={context.title}
            onSave={(title) => saveDetails({ title })}
          />
          <ContextDetailField
            label={t({
              comment:
                "Label of a field of a context item in its sheet: when or how the thing came about, in free words",
              message: "Entstanden",
            })}
            hint={t({
              comment: "Hint below the field “Entstanden” of a context item",
              message: "Wann oder wie es entstanden ist, in deinen Worten. Steht im Einsatztranskript beim Stück.",
            })}
            savedText={context.made}
            onSave={(made) => saveDetails({ made })}
          />
          {context.text !== "" && <p className={styles.text}>{context.text}</p>}
          <div className={styles.belowDetails}>
            <MentionedBy sessionView={sessionView} context={context} />
            <SavedMark savedAt={sessionChangeMutation.submittedAt} isShown={sessionChangeMutation.isSuccess} />
          </div>
          {sessionChangeMutation.error !== null && <ErrorNote error={sessionChangeMutation.error} />}
        </div>
      </Sheet>
    </div>
  );
}

/** Gives the function that says in a message why a save failed, once the sheet that would say it is gone. */
function useShowErrorAfterLeavingFunction(): (error: unknown) => void {
  const showErrorToast = useErrorToast();
  const isMountedRef = useRef(false);
  // Syncs the flag with the sheet being in the page: a save that fails later finds no `ErrorNote` to show it.
  useEffect(() => {
    isMountedRef.current = true;
    return () => void (isMountedRef.current = false);
  }, []);
  return (error) => {
    if (!isMountedRef.current) showErrorToast(error);
  };
}

/** How many device pixels wide the first page of a PDF is drawn: enough for the lightbox on a large screen. */
const PDF_RESOLUTION_WIDTH_PX = 1800;

/** The lightbox and the sheet read the picture's proportions from the picture itself. */
const ignoreMeasured = () => {};

/** Whether a file has a picture the sheet can show: an image, or the first page of a PDF scan. */
const hasPicture = (source: SourceView) => (source.isPDF ? source.kind === "diary" : source.previewable);

/**
 * The picture of the file (an image, or the first page of a PDF scan) with the way to see it large under the
 * magnifier; for a file without a picture, or whose original is missing, the sentence that says so.
 */
function ContextFilePicture({ source }: { source: SourceView }) {
  const { t } = useLingui();
  const [isLarge, setIsLarge] = useState(false);
  const fileName = source.fileName;
  if (source.file === "missing")
    return (
      <p className={styles.noPicture}>
        <Trans comment="In the place of the picture in the sheet of a file kept as context while its original cannot be found">
          Das Original fehlt.
        </Trans>
      </p>
    );
  if (!hasPicture(source))
    return (
      <p className={styles.noPicture}>
        <Trans comment="In the place of the picture in the sheet of a file kept as context that is no image; {fileName}: its file name">
          {fileName} hat kein Bild.
        </Trans>
      </p>
    );
  const picture = (
    <ScanPagePicture
      scan={source}
      scanPageIndex={0}
      resolutionWidthPx={PDF_RESOLUTION_WIDTH_PX}
      onMeasured={ignoreMeasured}
    />
  );
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a shortcut for the pointer; the keyboard has the button “Groß ansehen” in the corner
    <div className={styles.enlargeablePicture} onClick={() => setIsLarge(true)}>
      {picture}
      <IconButton
        icon="enlarge"
        size="sm"
        className={styles.enlargeButton}
        label={t({
          comment: "Button in the corner of the picture in the sheet of a file kept as context: shows it large",
          message: "Groß ansehen",
        })}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          setIsLarge(true);
        }}
      />
      <Lightbox open={isLarge} onClose={() => setIsLarge(false)} isMagnifiable title={fileName}>
        {picture}
      </Lightbox>
    </div>
  );
}
