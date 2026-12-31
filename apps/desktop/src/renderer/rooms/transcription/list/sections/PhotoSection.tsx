import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { toHourMinutePlainTimeString } from "../../../../session/index.ts";
import { getDescriptionProps, getSharedTooltipProps, Icon } from "../../../../ui/index.ts";
import { hasImageDescription } from "../../photo/index.ts";
import { transcription } from "../../store.ts";
import { SourceKindMark } from "./SourceKindMark.tsx";
import { LIST_ROW_ATTRIBUTE, ListRowLink } from "../ListRowLink.tsx";
import { ListSectionHeader } from "./ListSectionHeader.tsx";
import { getPhotoSubjectListItems, type PhotoSubjectListItem } from "./transcriptionListItems.ts";
import styles from "./PhotoSection.module.css";

/**
 * The section “Fotos” of the list on the left of the room “Transkription”: one line that counts the session's photo
 * subjects (“14 Motive, 3 beschrieben”) and unfolds into a row per subject, since there can be hundreds. It unfolds by
 * itself when a photo is opened. Nothing for a session without photos.
 *
 * @param props.openPhotoSubjectId Id of the photo subject the room shows; `null` while it shows something else.
 */
export function PhotoSection(props: { sessionView: SessionView; openPhotoSubjectId: string | null }) {
  const { t } = useLingui();
  const headingId = useId();
  const rowsId = useId();
  const isExpanded = transcription.useValue((state) => state.isPhotoSectionExpanded);
  const photoSubjectListItems = getPhotoSubjectListItems(props.sessionView);
  if (photoSubjectListItems.length === 0) return null;
  const photoSubjectCount = photoSubjectListItems.length;
  const describedCount = photoSubjectListItems.filter((photoSubjectListItem) =>
    hasImageDescription(photoSubjectListItem.photoSubject),
  ).length;
  const photoSubjectCountText = t({
    comment:
      "List of the room “Transkription”, section “Fotos”: how many photo subjects the session has; a subject (= “Motiv”) is a single photo or a stack of photos that show the same",
    message: plural(photoSubjectCount, { one: "# Motiv", other: "# Motive" }),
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
        <SourceKindMark sourceKind="photo" />
        {describedCount === 0
          ? photoSubjectCountText
          : t({
              comment:
                "List of the room “Transkription”, section “Fotos”; {photoSubjectCountText}: like “14 Motive”, {describedCount}: how many of them have a description in words",
              message: `${photoSubjectCountText}, ${describedCount} beschrieben`,
            })}
        <Icon name="chevron" className={styles.chevron} />
      </button>
      {isExpanded && (
        <div id={rowsId}>
          {photoSubjectListItems.map((photoSubjectListItem) => (
            <PhotoListRow
              key={photoSubjectListItem.photoSubject.id}
              sessionId={props.sessionView.session.id}
              photoSubjectListItem={photoSubjectListItem}
              isOpen={photoSubjectListItem.photoSubject.id === props.openPhotoSubjectId}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * One photo subject: its short label, when it was taken, for a stack how many photos it has, and how its description
 * begins; nothing in its place without one, as describing is optional. The file name stands in the tooltip.
 */
function PhotoListRow(props: { sessionId: string; photoSubjectListItem: PhotoSubjectListItem; isOpen: boolean }) {
  const { isOpen } = props;
  const { photoSubject, photoCount } = props.photoSubjectListItem;
  const takenAtPlainTimeString =
    photoSubject.startPlainDateTimeMs === null ? null : toHourMinutePlainTimeString(photoSubject.startPlainDateTimeMs);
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
      search={{ source: photoSubject.id }}
      isOpen={isOpen}
      className={styles.photoRow}
      {...getDescriptionProps(photoSubject.fileName)}
      {...getSharedTooltipProps(photoSubject.fileName)}
    >
      <b className={styles.label}>{photoSubject.label}</b>
      <span className={styles.takenAt}>
        {takenAtPlainTimeString === null ? (
          <Trans comment="Row of a photo in the list of the room “Transkription”: the photo has no time">
            ohne Uhrzeit
          </Trans>
        ) : (
          <time dateTime={takenAtPlainTimeString}>{takenAtPlainTimeString}</time>
        )}
      </span>
      {photoCount > 1 && (
        <small className={styles.photoCount}>
          <Plural
            comment="Row of a stack of photos in the list of the room “Transkription”, after its time; #: how many photos it has"
            value={photoCount}
            one="# Foto"
            other="# Fotos"
          />
        </small>
      )}
      <span className={styles.description}>{photoSubject.imageDescription}</span>
    </ListRowLink>
  );
}
