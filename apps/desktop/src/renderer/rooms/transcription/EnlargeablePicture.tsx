import type { MouseEvent, ReactNode } from "react";
import { useCommand } from "../../commands/index.ts";
import { cx, EnlargeButton } from "../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "./commands.ts";
import { transcription, type TranscriptionLargePicture } from "./store.ts";
import styles from "./EnlargeablePicture.module.css";

/** Properties of `EnlargeablePicture`. */
export interface EnlargeablePictureProps {
  /** The picture as it stands in its sheet. */
  children: ReactNode;
  /** The file the picture is of, and which of its pages: where the large view opens. */
  largePicture: TranscriptionLargePicture;
  className?: string;
  /** The picture has no width of its own and takes the one it is given (a whole scan page), not that of its content. */
  isFillingWidth?: boolean;
}

/** A control inside the picture that keeps its own click: the flag of a frame, “Erneut laden”, “Groß ansehen”. */
const OWN_CLICK_SELECTOR = "button";

/**
 * A picture in a sheet of the room with the way to see it large: a click on it, the button “Groß ansehen” in its
 * corner, or the key F while the focus is in no text field. Large, it lies in the room's lightbox (`LargePictureLightbox` in `Room.tsx`), the same as
 * in “Zeitachse” and “Material”: under its magnifier (“Lupe”, key L), with the further photos of its stack or the
 * pages of its PDF scan to page through.
 */
export function EnlargeablePicture(props: EnlargeablePictureProps) {
  const showLarge = () => transcription.send({ type: "showLargePicture", largePicture: props.largePicture });
  useCommand(TRANSCRIPTION_COMMANDS.showPictureLarge, showLarge);
  const showLargeOnPictureClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target as HTMLElement).closest(OWN_CLICK_SELECTOR)) showLarge();
  };
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a shortcut for the pointer; the keyboard has the button “Groß ansehen” in the corner
    <div
      className={cx(styles.enlargeablePicture, props.className)}
      data-filling-width={props.isFillingWidth || undefined}
      onClick={showLargeOnPictureClick}
    >
      {props.children}
      <EnlargeButton command={TRANSCRIPTION_COMMANDS.showPictureLarge} />
    </div>
  );
}
