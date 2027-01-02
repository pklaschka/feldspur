/**
 * The dialogs about one file of the room “Material”: its details, another device, another session, a time of day by
 * hand, a page for an image, a recording to continue. Drawn once by the room; which one is open and for which file is
 * in the room's store (`shownFileDialog`), set by the file's menu. A list of several hundred files would otherwise
 * carry three dialogs per row.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { ChoiceDialog } from "./ChoiceDialog.tsx";
import { FileDetails } from "./FileDetails.tsx";
import { FileMove } from "./FileMove.tsx";
import { MaterialVideoLightbox } from "./MaterialVideoLightbox.tsx";
import { SessionMove } from "./SessionMove.tsx";
import { material } from "../store.ts";

import { FilePictureLightbox } from "../../../session/index.ts";
import { TimeEntry, useSessionChangeMutation } from "../../../files/index.ts";
import { type FileDialogRequest, getPages, getPhotosToStackOnto, getPredecessors } from "../model/index.ts";

/** The call to the main process that changes the session. */
type SessionChange = Parameters<ReturnType<typeof useSessionChangeMutation>["mutate"]>[0];

/** What both choice dialogs about a file need. */
interface FileChoiceDialogProps {
  open: boolean;
  /** The file the dialog is about; `undefined` while none is named or the named one is gone. */
  source: SourceView | undefined;
  sessionView: SessionView;
  /** What went wrong with the last change, shown inside the dialog. */
  error: Error | null;
  onClose: () => void;
  /** Makes the change; the dialog closes once it is done. */
  onChange: (sessionChange: SessionChange) => void;
}

/**
 * The dialogs a file's menu opens (`FileMenu`), for the file the room's store names: “Details zu …”, “Anderes Gerät”,
 * “In anderen Einsatz legen”, “Uhrzeit eintragen”, “Als weiteres Bild zu einer Seite”, “Auf ein anderes Foto stapeln”,
 * “Setzt eine Aufnahme fort” and “Groß ansehen” (a picture, or a video with its playback). Place it once in the room.
 * Each dialog acts as one undo step and closes; an error stays inside it.
 */
export function FileDialogs(props: { sessionView: SessionView }) {
  const { sessionView } = props;
  const shownDialog = material.useValue((state) => state.shownFileDialog);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  // A file that is gone (undo in another window, a removed device) closes its dialog by not being found.
  const sources = sessionView.sources.filter((candidate) => shownDialog?.sourceIds.includes(candidate.id));
  const source = sources[0];
  const dialogKind = source ? shownDialog?.kind : undefined;
  const closeDialog = () => {
    sessionChangeMutation.reset();
    material.send({ type: "closeFileDialog" });
  };
  const choiceDialogProps = {
    source,
    sessionView,
    error: sessionChangeMutation.error,
    onClose: closeDialog,
    onChange: (sessionChange: SessionChange) => sessionChangeMutation.mutate(sessionChange, { onSuccess: closeDialog }),
  };
  return (
    <>
      <FileDetails
        source={dialogKind === "fileDetailsDialog" ? source : undefined}
        sessionView={sessionView}
        onClose={closeDialog}
      />
      <FileMove
        sources={dialogKind === "deviceMoveDialog" ? sources : []}
        startOnNewDevice={shownDialog?.startOnNew}
        sessionView={sessionView}
        onClose={closeDialog}
      />
      <SessionMove
        sources={dialogKind === "sessionMoveDialog" ? sources : []}
        startOnNewSession={shownDialog?.startOnNew}
        sessionView={sessionView}
        onClose={closeDialog}
      />
      <TimeEntry
        source={dialogKind === "timeEntryDialog" ? source : undefined}
        sessionView={sessionView}
        onClose={closeDialog}
      />
      <MaterialFileLightbox dialogKind={dialogKind} source={source} sessionView={sessionView} onClose={closeDialog} />
      <PageImageDialog {...choiceDialogProps} open={dialogKind === "pageImageDialog"} />
      <PhotoStackDialog {...choiceDialogProps} open={dialogKind === "photoStackDialog"} />
      <ContinuationDialog {...choiceDialogProps} open={dialogKind === "continuationDialog"} />
    </>
  );
}

/**
 * “Groß ansehen”: the picture of the file in the `FilePictureLightbox`, or a video with its playback
 * (`MaterialVideoLightbox`). Both lead from a missing original to the page “Originaldateien”.
 */
function MaterialFileLightbox(props: {
  dialogKind: FileDialogRequest["kind"] | undefined;
  source: SourceView | undefined;
  sessionView: SessionView;
  onClose: () => void;
}) {
  const { dialogKind, source, sessionView, onClose } = props;
  const navigate = useNavigate();
  const searchOriginals = () => {
    onClose();
    void navigate({ to: "/project/originals" });
  };
  return (
    <>
      <FilePictureLightbox
        open={dialogKind === "pictureLightboxDialog"}
        source={dialogKind === "pictureLightboxDialog" ? source : undefined}
        sessionView={sessionView}
        onClose={onClose}
        onSearchOriginals={searchOriginals}
      />
      {dialogKind === "videoLightboxDialog" && source && (
        <MaterialVideoLightbox
          source={source}
          sessionView={sessionView}
          onClose={onClose}
          onSearchOriginals={searchOriginals}
        />
      )}
    </>
  );
}

/** “Als weiteres Bild zu einer Seite”: the image becomes a further image of the chosen page. */
function PageImageDialog({ source, sessionView, onChange, ...dialogProps }: FileChoiceDialogProps) {
  const { t } = useLingui();
  const fileLabel = source?.label ?? "";
  return (
    <ChoiceDialog
      {...dialogProps}
      title={t({
        comment: "Heading of the dialog that makes an image a further image of a page",
        message: "Als weiteres Bild zu einer Seite",
      })}
      description={
        <Trans comment="Joining an image to a page: sentence below the heading; {fileLabel}: the image's short label">
          {fileLabel} zeigt dann dieselbe Seite wie das gewählte Bild und steht mit ihm an derselben Stelle.
        </Trans>
      }
      legend={t({ comment: "Joining an image to a page: name of the group of choices", message: "Seite" })}
      choices={source ? getPages(source, sessionView).map(toFileChoice) : []}
      confirmLabel={<Trans comment="Button that makes the image a further image of the chosen page">Zuordnen</Trans>}
      missingChoiceText={<Trans>Wähl das Bild, zu dessen Seite dieses gehört.</Trans>}
      onChoose={(pageSourceId) => source && onChange((platform) => platform.setMainImage(source.id, pageSourceId))}
    />
  );
}

/**
 * “Auf ein anderes Foto stapeln”: the photo goes below the chosen one, with which it then shares time and description.
 */
function PhotoStackDialog({ source, sessionView, onChange, ...dialogProps }: FileChoiceDialogProps) {
  const { t } = useLingui();
  const fileLabel = source?.label ?? "";
  return (
    <ChoiceDialog
      {...dialogProps}
      title={t({
        comment: "Heading of the dialog that stacks a photo onto another one that shows the same",
        message: "Auf ein anderes Foto stapeln",
      })}
      description={
        <Trans comment="Stacking a photo: sentence below the heading; {fileLabel}: the photo's short label">
          {fileLabel} zeigt dann dasselbe wie das gewählte Foto, steht an derselben Stelle und teilt seine Beschreibung.
        </Trans>
      }
      legend={t({ comment: "Stacking a photo: name of the group of choices", message: "Foto" })}
      choices={source ? getPhotosToStackOnto(source, sessionView).map(toFileChoice) : []}
      confirmLabel={<Trans comment="Button that stacks the photo onto the chosen one">Stapeln</Trans>}
      missingChoiceText={<Trans>Wähl das Foto, auf das dieses gestapelt wird.</Trans>}
      onChoose={(mainImageId) => source && onChange((platform) => platform.setMainImage(source.id, mainImageId))}
    />
  );
}

/** “Setzt eine Aufnahme fort”: the recording begins where the chosen one ends. */
function ContinuationDialog({ source, sessionView, onChange, ...dialogProps }: FileChoiceDialogProps) {
  const { t } = useLingui();
  const fileLabel = source?.label ?? "";
  return (
    <ChoiceDialog
      {...dialogProps}
      title={t({
        comment: "Heading of the dialog that marks a recording as the continuation of another",
        message: "Setzt eine Aufnahme fort",
      })}
      description={
        <Trans comment="Continuing a recording: sentence below the heading; {fileLabel}: the recording's short label">
          {fileLabel} beginnt dann genau dort, wo die gewählte Aufnahme endet. So teilen Rekorder und Kameras lange
          Aufnahmen.
        </Trans>
      }
      legend={t({ comment: "Continuing a recording: name of the group of choices", message: "Aufnahme davor" })}
      choices={source ? getPredecessors(source, sessionView).map(toFileChoice) : []}
      confirmLabel={
        <Trans comment="Button that marks the recording as the continuation of the chosen one">Fortsetzen</Trans>
      }
      missingChoiceText={<Trans>Wähl die Aufnahme, an die diese anschließt.</Trans>}
      onChoose={(previousSourceId) =>
        source && onChange((platform) => platform.setFollows(source.id, previousSourceId))
      }
    />
  );
}

// not-model: the fields of a `ChoiceDialog` choice, which only the dialogs here fill
/** A file as a choice names it: short label and file name. */
function toFileChoice(source: SourceView) {
  return { value: source.id, label: source.label, description: source.fileName };
}
