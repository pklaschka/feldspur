/**
 * The menu of a file in the room “Material” (“⋯” at the end of its row). What needs a choice opens a dialog, which the
 * room draws once (`FileDialogs.tsx`); the row only says which one.
 */
import { contextKey } from "@feldspur/core/resolve";
import { useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { MenuButton, MenuItem, MenuSeparator } from "../../ui/index.ts";
import { FILTERS } from "./filter.ts";
import { getContextChoice, isImage, isRecording, getPages, getPredecessors, acceptsTimeEvidence } from "./fileTasks.ts";
import { material, type FileDialogRequest } from "./store.ts";
import { needsRelink, useRelink } from "./relink.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";

/**
 * The button “⋯” at the end of a file's row with its menu: enter a time of day by hand, put the file under another
 * device, join an image to a page or detach it, treat an image as diary page or photo, mark a recording as the
 * continuation of another, keep the file as context or bring it back, choose the file of an original that is not at its
 * place, and take it out of the session. Which entries appear depends on the kind of
 * file. Entries that act at once do not ask first; taking out is followed by a message with “Rückgängig”.
 *
 * @param props.linkedFileLabel Short label of the file this one continues or belongs to; empty when it hangs on none.
 */
// long-function: one menu whose entries read best in the order they are shown
export function FileMenu(props: { source: SourceView; sessionView: SessionView; linkedFileLabel: string }) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const { source, sessionView, linkedFileLabel } = props;
  const { id, label: fileLabel } = source;
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const { relink, acceptNewVersion } = useRelink(sessionView.session.id);
  const runChange = (call: Parameters<typeof sessionChangeMutation.mutate>[0]) =>
    sessionChangeMutation.mutate(call, {
      onError: showErrorToast,
    });
  const openDialog = (kind: FileDialogRequest["kind"]) =>
    material.send({ type: "openFileDialog", dialog: { kind, sourceIds: [id] } });
  const context = getContextChoice(source, sessionView);
  const key = contextKey.source(id);
  return (
    <MenuButton
      iconOnly
      variant="ghost"
      size="sm"
      align="end"
      label={t({
        comment: "Name of the button with three dots at the end of a file's row; {fileLabel}: the file's short label",
        message: `Mehr zu ${fileLabel}`,
      })}
    >
      {/* lingui-set comment="Entry in a file's menu in the room “Material”" */}
      {acceptsTimeEvidence(source) && (
        <MenuItem onSelect={() => openDialog("timeEntryDialog")}>{t`Uhrzeit eintragen…`}</MenuItem>
      )}
      {!source.partOf && <MenuItem onSelect={() => openDialog("deviceMoveDialog")}>{t`Anderes Gerät…`}</MenuItem>}
      {isImage(source) && source.partOf && (
        <MenuItem onSelect={() => runChange((platform) => platform.setPartOf(id, null))}>
          {t({
            comment:
              "Entry in a file's menu: the image stops being a further image of a page; {linkedFileLabel}: the page",
            message: `Von Seite ${linkedFileLabel} lösen`,
          })}
        </MenuItem>
      )}
      {isImage(source) && !source.partOf && (
        <MenuItem disabled={getPages(source, sessionView).length === 0} onSelect={() => openDialog("pageImageDialog")}>
          {t`Als weiteres Bild zu einer Seite…`}
        </MenuItem>
      )}
      {isImage(source) && !source.partOf && (
        <MenuItem
          onSelect={() =>
            runChange((platform) => platform.setSourceKind(id, source.kind === "photo" ? "diary" : "photo"))
          }
        >
          {source.kind === "photo" ? t`Als Tagebuchseite führen` : t`Als Foto führen`}
        </MenuItem>
      )}
      {isRecording(source) && source.continuesSourceId && (
        <MenuItem onSelect={() => runChange((platform) => platform.setFollows(id, null))}>
          {t({
            comment:
              "Entry in a file's menu: the recording stops continuing another; {linkedFileLabel}: the other recording",
            message: `Nicht mehr Fortsetzung von ${linkedFileLabel}`,
          })}
        </MenuItem>
      )}
      {isRecording(source) && !source.continuesSourceId && (
        <MenuItem
          disabled={getPredecessors(source, sessionView).length === 0}
          onSelect={() => openDialog("continuationDialog")}
        >
          {t`Setzt eine Aufnahme fort…`}
        </MenuItem>
      )}
      {context === "back" && (
        <MenuItem onSelect={() => runChange((platform) => platform.setContext(key, false))}>
          {t`Zurück in die Chronologie`}
        </MenuItem>
      )}
      {context === "offer" && (
        <MenuItem onSelect={() => runChange((platform) => platform.setContext(key, true))}>
          {source.kind === "diary" ? t`Seite als Kontext führen` : t`Als Kontext führen`}
        </MenuItem>
      )}
      {needsRelink(source) && (
        <>
          <MenuSeparator />
          <MenuItem onSelect={() => relink(source)}>{t`Originaldatei wählen…`}</MenuItem>
          {FILTERS.originalChanged(source) && (
            <MenuItem onSelect={() => acceptNewVersion(source)}>{t`Neue Fassung übernehmen`}</MenuItem>
          )}
        </>
      )}
      <MenuSeparator />
      {!source.partOf && (
        <MenuItem onSelect={() => openDialog("sessionMoveDialog")}>{t`In anderen Einsatz legen…`}</MenuItem>
      )}
      <MenuItem
        onSelect={() => runChange((platform) => platform.removeSource(id))}
      >{t`Aus dem Einsatz nehmen`}</MenuItem>
      {/* lingui-reset */}
    </MenuButton>
  );
}
