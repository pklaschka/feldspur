/**
 * The sheet of a file kept as context in the room “Transkription”: a photo, a PDF or a scan that stands in the
 * session transcript without a time. The design shows no screen for it; it follows the diary transcription sheet.
 */
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { ContextView, SessionView, SourceView } from "../../../../shared/api.ts";
import { ErrorNote, useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import { ScanPagePicture } from "../../../session/index.ts";
import { countSearchedWordsSideBySide } from "../../../platform/index.ts";
import { SavedMark, Sheet } from "../../../ui/index.ts";
import { SheetBar } from "../diary/SheetBar.tsx";
import { EnlargeablePicture } from "../EnlargeablePicture.tsx";
import { useIsMountedRef } from "../leaving.ts";
import { TextFieldGroup } from "../textFields/TextFieldGroup.tsx";
import { MentionedBy } from "../diary/ReferenceLine.tsx";
import { ImageDescriptionField } from "../photo/ImageDescriptionField.tsx";
import { hasImageDescription } from "../photo/photoSubjectOrder.ts";
import { useImageDescriptionDraft } from "../photo/useImageDescriptionDraft.ts";
import { SearchedText, useIsPlaceHighlighted, useSearchQueryAt } from "../textFields/SearchedText.tsx";
import { getContextLabel } from "../subject/subject.ts";
import { ContextDetailField } from "./ContextDetailField.tsx";
import styles from "./ContextFileSheet.module.css";

/** Properties of `ContextFileSheet`. */
export interface ContextFileSheetProps {
  sessionView: SessionView;
  /** The open context item, which is a file (`sourceId` is set). */
  context: ContextView;
}

const CONTEXT_DETAILS_GROUP_LABEL = msg({
  comment:
    "Name of the right half of the sheet of a file kept as context, read out only: title, origin and description of the item",
  message: "Angaben zum Kontext",
});

/** How many device pixels wide the first page of a PDF is drawn: enough for the lightbox on a large screen. */
const PDF_RESOLUTION_WIDTH_PX = 1800;

/**
 * The sheet of a file kept as context (a photo, a PDF, a scan) over the whole width right of the list. Above it the
 * bar (“K 3”, “Kontext”, “ohne Uhrzeit”); on the sheet the picture on the left (a click or “Groß ansehen” shows it
 * large) and on the right “Titel” and “Entstanden”, which save when they are left, “Bildbeschreibung” for an image
 * or the text of a text file (read only: it is the content of the file), and “Erwähnt in” with the diary entries that
 * refer to it. The room gives it a `key` per item.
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
        labelColorSourceKind="other"
        plainTimeString={null}
        title={t({ comment: "Bar above the sheet of a file kept as context: what is open", message: "Kontext" })}
        detail={
          <Trans comment="Bar above the sheet of a file kept as context: context items have no time">
            ohne Uhrzeit
          </Trans>
        }
      />
      <Sheet className={styles.sheet}>
        <div className={styles.picture}>{source && <ContextFilePicture source={source} />}</div>
        <TextFieldGroup label={CONTEXT_DETAILS_GROUP_LABEL} className={styles.details}>
          <ContextTitleField context={context} onSave={(title) => saveDetails({ title })} />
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
          <ContextFileText sessionId={sessionView.session.id} source={source} context={context} />
          <div className={styles.belowDetails}>
            <MentionedBy sessionView={sessionView} context={context} />
            <SavedMark savedAt={sessionChangeMutation.submittedAt} isShown={sessionChangeMutation.isSuccess} />
          </div>
          {sessionChangeMutation.error !== null && <ErrorNote error={sessionChangeMutation.error} />}
        </TextFieldGroup>
      </Sheet>
    </div>
  );
}

/** “Titel”: after a search hit in it, the words found are selected and the field is tinted for a moment. */
function ContextTitleField({ context, onSave }: { context: ContextView; onSave: (title: string) => Promise<unknown> }) {
  const { t } = useLingui();
  const place = { kind: "context", contextKey: context.key } as const;
  const searchQuery = useSearchQueryAt(place);
  const isHighlighted = useIsPlaceHighlighted(place) && holdsSearchedWord(context.title, searchQuery);
  return (
    <ContextDetailField
      label={t({ comment: "Label of the title field of a context item in its sheet", message: "Titel" })}
      savedText={context.title}
      searchQuery={searchQuery}
      isHighlighted={isHighlighted}
      onSave={onSave}
    />
  );
}

/** What the file says in words: “Bildbeschreibung” for an image, for a text file its content (read only). */
function ContextFileText(props: { sessionId: string; source: SourceView | undefined; context: ContextView }) {
  const { source } = props;
  const { key: contextKey, text } = props.context;
  const searchQuery = useSearchQueryAt({ kind: "context", contextKey });
  if (source && isImage(source)) return <ContextImageDescription sessionId={props.sessionId} image={source} />;
  return text === "" ? null : (
    <p className={styles.text}>
      <SearchedText text={text} searchQuery={searchQuery} />
    </p>
  );
}

/** “Bildbeschreibung” of an image kept as context, as on the photo subject sheet; it saves by itself. */
function ContextImageDescription({ sessionId, image }: { sessionId: string; image: SourceView }) {
  return (
    <ImageDescriptionField
      draftHandle={useImageDescriptionDraft(sessionId, image)}
      imageSourceId={image.id}
      hasSavedDescription={hasImageDescription(image)}
      hint={
        <Trans comment="Hint below the field “Bildbeschreibung” of an image kept as context in the room “Transkription”">
          Was auf dem Bild zu sehen ist, in deinen Worten. Steht im Einsatztranskript beim Stück.
        </Trans>
      }
    />
  );
}

/**
 * The picture of the file (an image, or the first page of a PDF scan) with the way to see it large under the
 * magnifier; for a file without a picture, or whose original is missing, the sentence that says so.
 */
function ContextFilePicture({ source }: { source: SourceView }) {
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
  return (
    <EnlargeablePicture className={styles.framedPicture} largePicture={{ sourceId: source.id, scanPageIndex: 0 }}>
      <ScanPagePicture
        scan={source}
        scanPageIndex={0}
        resolutionWidthPx={PDF_RESOLUTION_WIDTH_PX}
        onMeasured={onMeasuredNoOp}
      />
    </EnlargeablePicture>
  );
}

/** Gives the function that says in a message why a save failed, once the sheet that would say it is gone. */
function useShowErrorAfterLeavingFunction(): (error: unknown) => void {
  const showErrorToast = useErrorToast();
  // A save that fails after the sheet was left finds no `ErrorNote` to show it.
  const isMountedRef = useIsMountedRef();
  return (error) => {
    if (!isMountedRef.current) showErrorToast(error);
  };
}

/** The lightbox and the sheet read the picture's proportions from the picture itself. */
function onMeasuredNoOp() {}

/** Whether the title is where the search found something; the words may stand only in the text the file holds. */
function holdsSearchedWord(title: string, searchQuery: string | null) {
  return searchQuery !== null && countSearchedWordsSideBySide(title, searchQuery) > 0;
}

/** Whether a file is an image that can be described in words; a PDF is a document. */
function isImage(source: SourceView) {
  return source.previewable && !source.isPDF;
}

/** Whether a file has a picture the sheet can show: an image, or the first page of a PDF scan. */
function hasPicture(source: SourceView) {
  return source.isPDF ? source.sourceKind === "diary" : source.previewable;
}
