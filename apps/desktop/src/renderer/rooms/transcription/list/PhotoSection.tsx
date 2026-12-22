import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { toHourMinutePlainTimeString } from "../../../session/index.ts";
import { Icon } from "../../../ui/index.ts";
import { hasImageDescription } from "../photo/photoDescriptionOrder.ts";
import { transcription } from "../store.ts";
import { KindMark } from "./KindMark.tsx";
import { LIST_ROW_ATTRIBUTE, ListRowLink } from "./ListRowLink.tsx";
import { ListSectionHeader } from "./ListSectionHeader.tsx";
import { getPhotoListItems, type PhotoListItem } from "./transcriptionListItems.ts";
import styles from "./PhotoSection.module.css";

/**
 * The section “Fotos” of the list on the left of the room “Transkription”: one line that counts the session's photos
 * (“14 Fotos, 3 beschrieben”) and unfolds into a row per photo, since there can be hundreds. It unfolds by itself when
 * a photo is opened. Nothing for a session without photos.
 *
 * @param props.openPhotoId Id of the photo the room shows; `null` while it shows something else.
 */
export function PhotoSection(props: { sessionView: SessionView; openPhotoId: string | null }) {
  const { t } = useLingui();
  const headingId = useId();
  const rowsId = useId();
  const isExpanded = transcription.useValue((state) => state.isPhotoSectionExpanded);
  const photoListItems = getPhotoListItems(props.sessionView);
  if (photoListItems.length === 0) return null;
  const photoCount = photoListItems.length;
  const describedCount = photoListItems.filter((photoListItem) => hasImageDescription(photoListItem.photo)).length;
  const photoCountText = t({
    comment: "List of the room “Transkription”, section “Fotos”: how many photos the session has",
    message: plural(photoCount, { one: "# Foto", other: "# Fotos" }),
  });
  return (
    <section className={styles.photoSection} aria-labelledby={headingId}>
      <ListSectionHeader
        id={headingId}
        title={t({ comment: "Heading in the list of the room “Transkription”", message: "Fotos" })}
      />
      <button
        type="button"
        className={styles.photoTally}
        {...{ [LIST_ROW_ATTRIBUTE]: "" }}
        aria-expanded={isExpanded}
        aria-controls={isExpanded ? rowsId : undefined}
        onClick={() => transcription.send({ type: "togglePhotoSection" })}
      >
        <KindMark kind="photo" />
        <span>
          {describedCount === 0
            ? photoCountText
            : t({
                comment:
                  "List of the room “Transkription”, section “Fotos”; {photoCountText}: like “14 Fotos”, {describedCount}: how many of them have a description in words",
                message: `${photoCountText}, ${describedCount} beschrieben`,
              })}
        </span>
        <Icon name="chevron" className={styles.chevron} />
      </button>
      {isExpanded && (
        <div id={rowsId}>
          {photoListItems.map((photoListItem) => (
            <PhotoListRow
              key={photoListItem.photo.id}
              sessionId={props.sessionView.session.id}
              photoListItem={photoListItem}
              isOpen={photoListItem.photo.id === props.openPhotoId}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * One photo: its short label, when it was taken, for a stack how many images it has, and how its description begins; nothing in its place without one, as
 * describing is optional. The file name stands in the tooltip.
 */
function PhotoListRow(props: { sessionId: string; photoListItem: PhotoListItem; isOpen: boolean }) {
  const { isOpen } = props;
  const { photo, imageCount } = props.photoListItem;
  const rowRef = useRef<HTMLAnchorElement>(null);
  // Syncs the scroll position of the list (the page, outside React) with the photo that opens: stepping through many
  // photos, its row stays in sight.
  useEffect(() => {
    if (isOpen) rowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isOpen]);
  return (
    <ListRowLink
      ref={rowRef}
      to="/session/$sessionId/$room"
      params={{ sessionId: props.sessionId, room: "transcription" }}
      search={{ source: photo.id }}
      isOpen={isOpen}
      className={styles.photoRow}
      title={photo.fileName}
    >
      <b className={styles.label}>{photo.label}</b>
      <span className={styles.takenAt}>
        {photo.startPlainDateTimeMs === null ? (
          <Trans comment="Row of a photo in the list of the room “Transkription”: the photo has no time">
            ohne Uhrzeit
          </Trans>
        ) : (
          toHourMinutePlainTimeString(photo.startPlainDateTimeMs)
        )}
      </span>
      {imageCount > 1 && (
        <span className={styles.imageCount}>
          <Plural
            comment="Row of a stack of photos in the list of the room “Transkription”, after its time; #: how many images it has"
            value={imageCount}
            one="# Bild"
            other="# Bilder"
          />
        </span>
      )}
      <span className={styles.description}>{photo.imageDescription}</span>
    </ListRowLink>
  );
}
