/** The strip above the photo sheet for a photo of several images: one tile per image, to go straight to any of them. */
import { useLingui } from "@lingui/react/macro";
import { hasImageDescription } from "./photoDescriptionOrder.ts";
import type { SourceView } from "../../../../shared/api.ts";
import styles from "./PhotoImageTileStrip.module.css";

/** Properties of `PhotoImageTileStrip`. */
export interface PhotoImageTileStripProps {
  /** The photo and its further images. */
  images: readonly SourceView[];
  openImageId: string;
  /** Saves the open image's text and opens another one. */
  onOpenImage: (imageId: string) => void;
}

/** One tile per image of the photo, filled once the image has a description; the open one has a strong edge. */
export function PhotoImageTileStrip(props: PhotoImageTileStripProps) {
  const { t } = useLingui();
  return (
    <nav
      aria-label={t({
        comment: "Name of the strip of tiles above the photo sheet, read out only: a photo and its further images",
        message: "Bilder dieses Fotos",
      })}
    >
      <ul className={styles.photoImageTileStrip}>
        {props.images.map((image, imageIndex) => {
          const isOpen = image.id === props.openImageId;
          const imageNumber = imageIndex + 1;
          const name = hasImageDescription(image)
            ? t({
                comment: "Name and tooltip of a tile above the photo sheet: an image that has a description in words",
                message: `Bild ${imageNumber}, beschrieben`,
              })
            : t({
                comment: "Name and tooltip of a tile above the photo sheet: an image without a description in words",
                message: `Bild ${imageNumber}, ohne Beschreibung`,
              });
          return (
            <li key={image.id}>
              <button
                type="button"
                className={styles.tile}
                data-described={hasImageDescription(image) || undefined}
                aria-current={isOpen || undefined}
                aria-label={name}
                title={`${name}\n${image.fileName}`}
                onClick={() => {
                  if (!isOpen) props.onOpenImage(image.id);
                }}
              >
                {imageNumber}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
