/**
 * The menu of a file in the room “Material” (“⋯” at the end of its row). What needs a choice opens a dialog, which the
 * room draws once (`FileDialogs.tsx`); the row only says which one.
 */
import { contextKey } from "@feldspur/core/resolve";
import { useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { MenuButton, MenuItem, MenuSeparator } from "../../../ui/index.ts";
import {
  type FileDialogRequest,
  FILTERS,
  findLightboxDialogKey,
  getPages,
  getPhotosToStackOnto,
  getPredecessors,
  isImage,
  needsRelink,
} from "../model/index.ts";
import { material } from "../store.ts";
import { useRelink } from "./relink.ts";
import { ShowSourceInFolderMenuItem, useSessionChangeMutation } from "../../../files/index.ts";
import { acceptsTimeEvidence, getContextChoice, isRecording } from "../../../model/index.ts";

/** What each group of entries in a file's menu needs: the file, its session, and how an entry acts. */
interface FileMenuItemsProps {
  source: SourceView;
  sessionView: SessionView;
  /** Short label of the file this one continues or belongs to; empty when it hangs on none. */
  linkedFileLabel: string;
  /** Changes the session at once; a failure shows as a message. */
  onChange: (sessionChange: Parameters<ReturnType<typeof useSessionChangeMutation>["mutate"]>[0]) => void;
  /** Opens the dialog for this file, which the room draws once. */
  onOpenDialog: (kind: FileDialogRequest["kind"]) => void;
}

/**
 * The button “⋯” at the end of a file's row with its menu: open its picture or video in the lightbox, enter a time of day by
 * hand, see its details, show it in the file manager, put the file under another device, join an image to a page or detach it, treat an image as
 * diary page or photo, mark a recording as the continuation of another, keep the file as context or bring it back,
 * choose the file of an original that is not at its place, and take it out of the session. Which entries appear depends
 * on the kind of file. Entries that act at once do not ask first; taking out is followed by a message with
 * “Rückgängig”.
 *
 * @param props.linkedFileLabel Short label of the file this one continues or belongs to; empty when it hangs on none.
 */
export function FileMenu(props: { source: SourceView; sessionView: SessionView; linkedFileLabel: string }) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const { source, sessionView } = props;
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const itemsProps: FileMenuItemsProps = {
    ...props,
    onChange: (sessionChange) => sessionChangeMutation.mutate(sessionChange, { onError: showErrorToast }),
    onOpenDialog: (kind) => material.send({ type: "openFileDialog", dialog: { kind, sourceIds: [source.id] } }),
  };
  const fileLabel = source.label;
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
      <OpenLightboxMenuItem {...itemsProps} />
      {/* lingui-set comment="Entry in a file's menu in the room “Material”" */}
      {acceptsTimeEvidence(source) && (
        <MenuItem onSelect={() => itemsProps.onOpenDialog("timeEntryDialog")}>{t`Uhrzeit eintragen…`}</MenuItem>
      )}
      <MenuItem onSelect={() => itemsProps.onOpenDialog("fileDetailsDialog")}>{t`Details…`}</MenuItem>
      <ShowSourceInFolderMenuItem sessionId={sessionView.session.id} sourceId={source.id} />
      {!source.mainImageId && (
        <MenuItem onSelect={() => itemsProps.onOpenDialog("deviceMoveDialog")}>{t`Anderes Gerät…`}</MenuItem>
      )}
      {/* lingui-reset */}
      {isImage(source) && <ImageMenuItems {...itemsProps} />}
      {isRecording(source) && <RecordingMenuItems {...itemsProps} />}
      <ContextMenuItem {...itemsProps} />
      {needsRelink(source) && <OriginalMenuItems source={source} sessionId={sessionView.session.id} />}
      <MenuSeparator />
      {/* lingui-set comment="Entry in a file's menu in the room “Material”" */}
      {!source.mainImageId && (
        <MenuItem
          onSelect={() => itemsProps.onOpenDialog("sessionMoveDialog")}
        >{t`In anderen Einsatz legen…`}</MenuItem>
      )}
      <MenuItem
        onSelect={() => itemsProps.onChange((platform) => platform.removeSource(source.id))}
      >{t`Aus dem Einsatz nehmen`}</MenuItem>
      {/* lingui-reset */}
    </MenuButton>
  );
}

/**
 * The entry that opens the file in the lightbox, for a picture or video. It is offered for a missing original too: the lightbox
 * says so then and leads to where originals are looked for.
 */
function OpenLightboxMenuItem({ source, onOpenDialog }: FileMenuItemsProps) {
  const { t } = useLingui();
  const lightboxDialogKey = findLightboxDialogKey(source);
  if (!lightboxDialogKey) return null;
  return (
    <MenuItem onSelect={() => onOpenDialog(lightboxDialogKey)}>
      {t({ comment: "Entry in a file's menu in the room “Material”", message: "Groß ansehen" })}
    </MenuItem>
  );
}

/**
 * The entries for an image: detach it from its page or stack, or stack a photo onto another, join it to a page and
 * switch between diary page and photo.
 */
function ImageMenuItems({ source, sessionView, linkedFileLabel, onChange, onOpenDialog }: FileMenuItemsProps) {
  const { t } = useLingui();
  if (source.mainImageId) {
    return (
      <MenuItem onSelect={() => onChange((platform) => platform.setMainImage(source.id, null))}>
        {source.sourceKind === "photo"
          ? t({
              comment:
                "Entry in a photo's menu: it leaves the stack of photos that show the same; {linkedFileLabel}: the photo on top",
              message: `Aus dem Stapel von ${linkedFileLabel} lösen`,
            })
          : t({
              comment:
                "Entry in a file's menu: the image stops being a further image of a page; {linkedFileLabel}: the page",
              message: `Von Seite ${linkedFileLabel} lösen`,
            })}
      </MenuItem>
    );
  }
  const otherImageKind = source.sourceKind === "photo" ? "diary" : "photo";
  return (
    <>
      {/* lingui-set comment="Entry in a file's menu in the room “Material”" */}
      {source.sourceKind === "photo" && (
        <MenuItem
          disabled={getPhotosToStackOnto(source, sessionView).length === 0}
          onSelect={() => onOpenDialog("photoStackDialog")}
        >
          {t`Auf ein anderes Foto stapeln…`}
        </MenuItem>
      )}
      <MenuItem disabled={getPages(source, sessionView).length === 0} onSelect={() => onOpenDialog("pageImageDialog")}>
        {t`Als weiteres Bild zu einer Seite…`}
      </MenuItem>
      <MenuItem onSelect={() => onChange((platform) => platform.setSourceKind(source.id, otherImageKind))}>
        {source.sourceKind === "photo" ? t`Als Tagebuchseite führen` : t`Als Foto führen`}
      </MenuItem>
      {/* lingui-reset */}
    </>
  );
}

/** The entry for a recording: it stops continuing another, or it is marked as continuing one. */
function RecordingMenuItems({ source, sessionView, linkedFileLabel, onChange, onOpenDialog }: FileMenuItemsProps) {
  const { t } = useLingui();
  if (source.continuesSourceId) {
    return (
      <MenuItem onSelect={() => onChange((platform) => platform.setFollows(source.id, null))}>
        {t({
          comment:
            "Entry in a file's menu: the recording stops continuing another; {linkedFileLabel}: the other recording",
          message: `Nicht mehr Fortsetzung von ${linkedFileLabel}`,
        })}
      </MenuItem>
    );
  }
  return (
    <MenuItem
      disabled={getPredecessors(source, sessionView).length === 0}
      onSelect={() => onOpenDialog("continuationDialog")}
    >
      {t({ comment: "Entry in a file's menu in the room “Material”", message: "Setzt eine Aufnahme fort…" })}
    </MenuItem>
  );
}

/** The entry that keeps the file as context or brings it back into the chronology, where one of them is offered. */
function ContextMenuItem({ source, sessionView, onChange }: FileMenuItemsProps) {
  const { t } = useLingui();
  const contextChoice = getContextChoice(source, sessionView);
  const sourceContextKey = contextKey.source(source.id);
  if (contextChoice === "back") {
    return (
      <MenuItem onSelect={() => onChange((platform) => platform.setContext(sourceContextKey, false))}>
        {t({ comment: "Entry in a file's menu in the room “Material”", message: "Zurück in die Chronologie" })}
      </MenuItem>
    );
  }
  if (contextChoice !== "offer") return null;
  return (
    <MenuItem onSelect={() => onChange((platform) => platform.setContext(sourceContextKey, true))}>
      {source.sourceKind === "diary"
        ? t({ comment: "Entry in a file's menu in the room “Material”", message: "Seite als Kontext führen" })
        : t({ comment: "Entry in a file's menu in the room “Material”", message: "Als Kontext führen" })}
    </MenuItem>
  );
}

/** The entries for an original that is not at its place or has changed, set apart from those above. */
function OriginalMenuItems({ source, sessionId }: { source: SourceView; sessionId: string }) {
  const { t } = useLingui();
  const { relink, acceptNewVersion } = useRelink(sessionId);
  return (
    <>
      <MenuSeparator />
      {/* lingui-set comment="Entry in a file's menu in the room “Material”" */}
      <MenuItem onSelect={() => relink(source)}>{t`Originaldatei wählen…`}</MenuItem>
      {FILTERS.originalChanged(source) && (
        <MenuItem onSelect={() => acceptNewVersion(source)}>{t`Neue Fassung übernehmen`}</MenuItem>
      )}
      {/* lingui-reset */}
    </>
  );
}
