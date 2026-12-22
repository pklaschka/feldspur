import { useLingui } from "@lingui/react/macro";
import { useState, type MouseEvent, type ReactNode } from "react";
import { cx, IconButton, Lightbox } from "../../ui/index.ts";
import styles from "./EnlargeablePicture.module.css";

/** A control inside the picture that keeps its own click: the flag of a frame, “Erneut laden”, “Groß ansehen”. */
const OWN_CLICK_SELECTOR = "button";

/** Properties of `EnlargeablePicture`. */
export interface EnlargeablePictureProps {
  /** The picture as it stands in its sheet. */
  children: ReactNode;
  /** The picture as the lightbox shows it. */
  largePicture: ReactNode;
  /** Heading of the lightbox. */
  title: ReactNode;
  /** How far `largePicture` is turned, in degrees clockwise (`LightboxProps.rotationDegrees`). */
  rotationDegrees?: number;
  className?: string;
  /** The picture has no width of its own and takes the one it is given (a whole scan page), not that of its content. */
  isFillingWidth?: boolean;
}

/**
 * A picture in a sheet of the room with the way to see it large: a click on it, or the button “Groß ansehen” in its
 * corner for the keyboard. Large, it lies under the magnifier of the lightbox.
 */
export function EnlargeablePicture(props: EnlargeablePictureProps) {
  const { t } = useLingui();
  const [isLarge, setIsLarge] = useState(false);
  const showLargeOnPictureClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target as HTMLElement).closest(OWN_CLICK_SELECTOR)) setIsLarge(true);
  };
  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a shortcut for the pointer; the keyboard has the button “Groß ansehen” in the corner */}
      <div
        className={cx(styles.enlargeablePicture, props.className)}
        data-filling-width={props.isFillingWidth || undefined}
        onClick={showLargeOnPictureClick}
      >
        {props.children}
        <IconButton
          icon="enlarge"
          size="sm"
          className={styles.enlargeButton}
          label={t({
            comment:
              "Button in the corner of a picture (the scan of a diary entry, a file kept as context) in the room “Transkription”: shows it large",
            message: "Groß ansehen",
          })}
          aria-haspopup="dialog"
          onClick={() => setIsLarge(true)}
        />
      </div>
      {/* Beside the picture, not in it: a click in the lightbox is none on the picture. */}
      <Lightbox
        open={isLarge}
        onClose={() => setIsLarge(false)}
        isMagnifiable
        rotationDegrees={props.rotationDegrees}
        title={props.title}
      >
        {props.largePicture}
      </Lightbox>
    </>
  );
}
