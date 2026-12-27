/** The strip above the photo subject sheet for a stack of photos: one tile per photo, to go straight to any of them. */
import { useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api.ts";
import { getSharedTooltipProps } from "../../../ui/index.ts";
import styles from "./PhotoTileStrip.module.css";

/** Properties of `PhotoTileStrip`. */
export interface PhotoTileStripProps {
  /** The photos of the subject; the first lies on top. */
  photos: readonly SourceView[];
  openPhotoId: string;
  /** Shows another photo of the stack. */
  onOpenPhoto: (photoId: string) => void;
}

/** One tile per photo of the stack, the one on top first; the open one has a strong edge. */
export function PhotoTileStrip(props: PhotoTileStripProps) {
  const { t } = useLingui();
  return (
    <nav
      aria-label={t({
        comment:
          "Name of the strip of tiles above the photo subject sheet, read out only: the photos of a stack that show the same",
        message: "Fotos dieses Stapels",
      })}
    >
      <ul className={styles.photoTileStrip}>
        {props.photos.map((photo, photoIndex) => {
          const isOpen = photo.id === props.openPhotoId;
          const photoNumber = photoIndex + 1;
          const photoCount = props.photos.length;
          const name =
            photoIndex === 0
              ? t({
                  comment:
                    "Name and tooltip of the first tile above the photo subject sheet: the photo that lies on top of the stack; {photoCount}: how many photos it has",
                  message: `Foto 1 von ${photoCount}, oberstes`,
                })
              : t({
                  comment: "Name and tooltip of a tile above the photo subject sheet: one photo of a stack",
                  message: `Foto ${photoNumber} von ${photoCount}`,
                });
          return (
            <li key={photo.id}>
              <button
                type="button"
                className={styles.tile}
                aria-current={isOpen || undefined}
                aria-label={name}
                // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- a global attribute (ARIA 1.3), see `Switch.tsx`
                aria-description={`${photo.label} ${photo.fileName}`}
                {...getSharedTooltipProps(`${name}\n${photo.label} ${photo.fileName}`)}
                onClick={() => {
                  if (!isOpen) props.onOpenPhoto(photo.id);
                }}
              >
                {photoNumber}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
