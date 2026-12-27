import { useState, type MouseEvent, type ReactNode } from "react";
import { FileLightbox, type LightboxFile } from "../../session/index.ts";
import { cx, EnlargeButton, LightboxKeyHints } from "../../ui/index.ts";
import styles from "./EnlargeablePicture.module.css";

/** Properties of `EnlargeablePicture`. */
export interface EnlargeablePictureProps {
  /** The picture as it stands in its sheet. */
  children: ReactNode;
  /** The picture as the lightbox shows it. */
  largePicture: ReactNode;
  /** The file the picture is of: the top line of the lightbox names it, its device and its time. */
  source: LightboxFile;
  /** Heading of the lightbox in place of the file's short label and name (`FileLightboxProps.title`). */
  title?: ReactNode;
  /** How far `largePicture` is turned, in degrees clockwise (`LightboxProps.rotationDegrees`). */
  rotationDegrees?: number;
  className?: string;
  /** The picture has no width of its own and takes the one it is given (a whole scan page), not that of its content. */
  isFillingWidth?: boolean;
}

/** A control inside the picture that keeps its own click: the flag of a frame, “Erneut laden”, “Groß ansehen”. */
const OWN_CLICK_SELECTOR = "button";

/**
 * A picture in a sheet of the room with the way to see it large: a click on it, or the button “Groß ansehen” in its
 * corner for the keyboard. Large, it lies on the dark stage of the lightbox under its magnifier (“Lupe”, key L), with
 * the file named in the top line and the keys below.
 */
export function EnlargeablePicture(props: EnlargeablePictureProps) {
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
        <EnlargeButton onClick={() => setIsLarge(true)} />
      </div>
      {/* Beside the picture, not in it: a click in the lightbox is none on the picture. */}
      <FileLightbox
        open={isLarge}
        onClose={() => setIsLarge(false)}
        isMagnifiable
        rotationDegrees={props.rotationDegrees}
        source={props.source}
        title={props.title}
        footer={<LightboxKeyHints />}
      >
        {props.largePicture}
      </FileLightbox>
    </>
  );
}
