import type { MouseEvent, ReactNode } from "react";
import { useCommand } from "../../commands/index.ts";
import { cx, EnlargeButton } from "../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "./commands.ts";
import { transcription, type TranscriptionLightboxPicture } from "./store.ts";
import styles from "./EnlargeablePicture.module.css";

/** Properties of `EnlargeablePicture`. */
export interface EnlargeablePictureProps {
  /** The picture as it is shown in its sheet. */
  children: ReactNode;
  /** The file the picture is of, and which of its pages: where the lightbox opens. */
  lightboxPicture: TranscriptionLightboxPicture;
  className?: string;
  /** The picture has no width of its own and takes the one it is given (a whole scan page), not that of its content. */
  isFillingWidth?: boolean;
  /**
   * Whether the key F opens the lightbox too (the default). Only one picture per sheet can have the key, so set `false`
   * for a small one beside the main picture.
   */
  hasKeyboardShortcut?: boolean;
}

/** A control inside the picture that keeps its own click: the flag of a frame, “Erneut laden”, “Groß ansehen”. */
const OWN_CLICK_SELECTOR = "button";

/**
 * A picture in a sheet of the room that opens in the lightbox: by a click, the button “Groß ansehen” in its corner, or
 * the key F while the focus is not in a text field (unless `hasKeyboardShortcut` is `false`). The room has one lightbox
 * for all its pictures (`TranscriptionPictureLightbox` in `Room.tsx`). It offers the magnifier and the other photos of
 * the stack or pages of the PDF.
 */
export function EnlargeablePicture(props: EnlargeablePictureProps) {
  const hasKeyboardShortcut = props.hasKeyboardShortcut ?? true;
  const openLightbox = () =>
    transcription.send({ type: "openPictureLightbox", lightboxPicture: props.lightboxPicture });
  useCommand(TRANSCRIPTION_COMMANDS.openPictureLightbox, openLightbox, hasKeyboardShortcut);
  const openLightboxOnPictureClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target as HTMLElement).closest(OWN_CLICK_SELECTOR)) openLightbox();
  };
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a shortcut for the pointer; the keyboard has the button “Groß ansehen” in the corner
    <div
      className={cx(styles.enlargeablePicture, props.className)}
      data-filling-width={props.isFillingWidth || undefined}
      onClick={openLightboxOnPictureClick}
    >
      {props.children}
      {hasKeyboardShortcut ? (
        <EnlargeButton command={TRANSCRIPTION_COMMANDS.openPictureLightbox} />
      ) : (
        <EnlargeButton onClick={openLightbox} />
      )}
    </div>
  );
}
