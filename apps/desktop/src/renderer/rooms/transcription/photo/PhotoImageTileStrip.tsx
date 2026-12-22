/** The strip above the photo sheet for a photo of several images: one tile per image, to go straight to any of them. */
import { useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api.ts";
import styles from "./PhotoImageTileStrip.module.css";

/** Properties of `PhotoImageTileStrip`. */
export interface PhotoImageTileStripProps {
  /** The photo and its further images; the first lies on top. */
  images: readonly SourceView[];
  openImageId: string;
  /** Shows another image of the stack. */
  onOpenImage: (imageId: string) => void;
}

/** One tile per image of the stack, the one on top first; the open one has a strong edge. */
export function PhotoImageTileStrip(props: PhotoImageTileStripProps) {
  const { t } = useLingui();
  return (
    <nav
      aria-label={t({
        comment:
          "Name of the strip of tiles above the photo sheet, read out only: the images of a stack of photos that show the same",
        message: "Bilder dieses Stapels",
      })}
    >
      <ul className={styles.photoImageTileStrip}>
        {props.images.map((image, imageIndex) => {
          const isOpen = image.id === props.openImageId;
          const imageNumber = imageIndex + 1;
          const imageCount = props.images.length;
          const name =
            imageIndex === 0
              ? t({
                  comment:
                    "Name and tooltip of the first tile above the photo sheet: the image that lies on top of the stack; {imageCount}: how many images it has",
                  message: `Bild 1 von ${imageCount}, oberstes`,
                })
              : t({
                  comment: "Name and tooltip of a tile above the photo sheet: one image of a stack of photos",
                  message: `Bild ${imageNumber} von ${imageCount}`,
                });
          return (
            <li key={image.id}>
              <button
                type="button"
                className={styles.tile}
                aria-current={isOpen || undefined}
                aria-label={name}
                title={`${name}\n${image.label} ${image.fileName}`}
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
