/**
 * The dialogs about one file of the room “Material”: another device, another session, a time of day by hand, a page
 * for an image, a recording to continue.
 * Drawn once by the room; which one is open and for which file is in the room's store (`shownFileDialog`), set by the file's
 * menu. A list of several hundred files would otherwise carry three dialogs per row.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { ChoiceDialog } from "./ChoiceDialog.tsx";
import { FileMove } from "./FileMove.tsx";
import { getPages, getPredecessors } from "./fileTasks.ts";
import { SessionMove } from "./SessionMove.tsx";
import { material } from "./store.ts";
import { TimeEntry } from "./TimeEntry.tsx";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";

/** A file as a choice names it: short label and file name. */
const toOption = (source: SourceView) => ({ value: source.id, label: source.label, description: source.fileName });

/**
 * The dialogs a file's menu opens (`FileMenu`), for the file the room's store names: “Anderes Gerät”, “In anderen
 * Einsatz legen”, “Uhrzeit eintragen”, “Als weiteres Bild zu einer Seite” and “Setzt eine Aufnahme fort”. Place it
 * once in the room. Each dialog acts as one undo step and closes; an error stays inside it.
 */
// long-function: the dialogs of a file listed in one place, each only its texts and its call
export function FileDialogs(props: { sessionView: SessionView }) {
  const { t } = useLingui();
  const { sessionView } = props;
  const shownDialog = material.useValue((state) => state.shownFileDialog);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  // A file that is gone (undo in another window, a removed device) closes its dialog by not being found.
  const sources = sessionView.sources.filter((candidate) => shownDialog?.sourceIds.includes(candidate.id));
  const source = sources[0];
  const dialogKind = source ? shownDialog?.kind : undefined;
  const fileLabel = source?.label ?? "";
  const closeDialog = () => {
    sessionChangeMutation.reset();
    material.send({ type: "closeFileDialog" });
  };
  const changeAndClose = (call: Parameters<typeof sessionChangeMutation.mutate>[0]) =>
    sessionChangeMutation.mutate(call, { onSuccess: closeDialog });
  return (
    <>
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
      <ChoiceDialog
        open={dialogKind === "pageImageDialog"}
        onClose={closeDialog}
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
        options={source ? getPages(source, sessionView).map(toOption) : []}
        confirm={<Trans comment="Button that makes the image a further image of the chosen page">Zuordnen</Trans>}
        missing={<Trans>Wähl das Bild, zu dessen Seite dieses gehört.</Trans>}
        error={sessionChangeMutation.error}
        onChoose={(mainId) => source && changeAndClose((platform) => platform.setPartOf(source.id, mainId))}
      />
      <ChoiceDialog
        open={dialogKind === "continuationDialog"}
        onClose={closeDialog}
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
        options={source ? getPredecessors(source, sessionView).map(toOption) : []}
        confirm={
          <Trans comment="Button that marks the recording as the continuation of the chosen one">Fortsetzen</Trans>
        }
        missing={<Trans>Wähl die Aufnahme, an die diese anschließt.</Trans>}
        error={sessionChangeMutation.error}
        onChoose={(prevId) => source && changeAndClose((platform) => platform.setFollows(source.id, prevId))}
      />
    </>
  );
}
