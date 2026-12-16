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
const toOption = (row: SourceView) => ({ value: row.id, label: row.label, description: row.fileName });

/**
 * The dialogs a file's menu opens (`FileMenu`), for the file the room's store names: “Anderes Gerät”, “In anderen
 * Einsatz legen”, “Uhrzeit eintragen”, “Als weiteres Bild zu einer Seite” and “Setzt eine Aufnahme fort”. Place it
 * once in the room. Each dialog acts as one undo step and closes; an error stays inside it.
 */
// long-function: the dialogs of a file listed in one place, each only its texts and its call
export function FileDialogs(props: { view: SessionView }) {
  const { t } = useLingui();
  const { view } = props;
  const shownDialog = material.useValue((state) => state.shownFileDialog);
  const sessionChangeMutation = useSessionChangeMutation(view.session.id);
  // A file that is gone (undo in another window, a removed device) closes its dialog by not being found.
  const rows = view.sources.filter((candidate) => shownDialog?.sourceIds.includes(candidate.id));
  const row = rows[0];
  const dialogKind = row ? shownDialog?.kind : undefined;
  const fileLabel = row?.label ?? "";
  const closeDialog = () => {
    sessionChangeMutation.reset();
    material.send({ type: "closeFileDialog" });
  };
  const changeAndClose = (call: Parameters<typeof sessionChangeMutation.mutate>[0]) =>
    sessionChangeMutation.mutate(call, { onSuccess: closeDialog });
  return (
    <>
      <FileMove
        rows={dialogKind === "deviceMoveDialog" ? rows : []}
        startOnNewDevice={shownDialog?.startOnNew}
        view={view}
        onClose={closeDialog}
      />
      <SessionMove
        rows={dialogKind === "sessionMoveDialog" ? rows : []}
        startOnNewSession={shownDialog?.startOnNew}
        view={view}
        onClose={closeDialog}
      />
      <TimeEntry row={dialogKind === "timeEntryDialog" ? row : undefined} view={view} onClose={closeDialog} />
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
        options={row ? getPages(row, view).map(toOption) : []}
        confirm={<Trans comment="Button that makes the image a further image of the chosen page">Zuordnen</Trans>}
        missing={<Trans>Wähl das Bild, zu dessen Seite dieses gehört.</Trans>}
        error={sessionChangeMutation.error}
        onChoose={(mainId) => row && changeAndClose((platform) => platform.setPartOf(row.id, mainId))}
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
        options={row ? getPredecessors(row, view).map(toOption) : []}
        confirm={
          <Trans comment="Button that marks the recording as the continuation of the chosen one">Fortsetzen</Trans>
        }
        missing={<Trans>Wähl die Aufnahme, an die diese anschließt.</Trans>}
        error={sessionChangeMutation.error}
        onChoose={(prevId) => row && changeAndClose((platform) => platform.setFollows(row.id, prevId))}
      />
    </>
  );
}
