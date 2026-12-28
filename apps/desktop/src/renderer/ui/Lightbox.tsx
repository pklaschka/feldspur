/**
 * Lightbox (= „Groß ansehen“): one picture or video as large as the window allows, above everything else. Built on the
 * platform like `Dialog` (Modern Web Guidance, “dialog”): a native `<dialog>` opened with `showModal()`, so the page
 * behind is inert, Esc closes it and the focus goes back to where it was. What it shows comes as `children`: a picture
 * the lightbox can lay its magnifier over (`isMagnifiable`), or a video the caller keeps in step with the playhead.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { getDialogCommandsProps, type Command } from "../commands/index.ts";
import { toCSSVars } from "./cssVars.ts";
import { Button, IconButton } from "./Button.tsx";
import { Kbd } from "./Kbd.tsx";
import { hasModifierKey } from "./modifierKey.ts";
import { Magnifier } from "./Magnifier.tsx";
import styles from "./Lightbox.module.css";

/** Properties of `Lightbox`. */
export interface LightboxProps {
  /** Whether it is shown. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  /** Called when it was left: Esc, a click beside the picture, the cross. */
  onClose: () => void;
  /** What is shown, such as the file's short label and name; the heading and the name for screen readers. */
  title: ReactNode;
  /**
   * Whether “Lupe” (key L) is offered: a lens that shows the spot under the pointer twice as large (`Magnifier`). Only
   * for a single `<img>` or `<canvas role="img">` (a drawn PDF page) in `children`, which it magnifies.
   */
  isMagnifiable?: boolean;
  /**
   * How far the caller has turned the picture in `children`, in degrees clockwise: 0 (default), 90, 180 or 270. The
   * lightbox gives it room in the proportions of the turned picture, and the lens shows it turned as well.
   */
  rotationDegrees?: number;
  /** Controls for what is shown, in the heading before “Lupe” and the cross: such as the button that plays a video. */
  controls?: ReactNode;
  /**
   * Commands of the room whose keys apply although the lightbox is open: those that play the video shown and move in
   * it. All other commands' keys wait (`getDialogCommandsProps`).
   */
  commandsInLightbox?: readonly Command[];
  /**
   * Keys pressed anywhere within the lightbox, for a key of its content that is no command: ← and → between pictures.
   */
  onKeyDown?: (event: KeyboardEvent<HTMLDialogElement>) => void;
  /** The picture or video, which fills the room below the heading and keeps its proportions. */
  children: ReactNode;
}

/**
 * The key that switches the magnifier, by position like the command “Lupe” in the task “Tagebuch” (`[KeyL]`). Within
 * the lightbox the commands' keys wait (an open dialog holds them, `commands/binding.ts`), so it listens itself.
 */
const MAGNIFIER_KEY_CODE = "KeyL";
/** The key as printed, for the tooltip of “Lupe”. */
const MAGNIFIER_KEY_LABEL = "L";
/** Where the lens stands while the pointer is not over the picture: its middle, so the keyboard alone sees it too. */
const PICTURE_MIDDLE = { x: 0.5, y: 0.5 };

/**
 * The picture the magnifier copies from: a photo or image scan, or a PDF page drawn into a canvas, which has a name.
 * The lens is a canvas without one: where there is no picture (it could not be loaded), it must not find itself.
 */
const MAGNIFIED_PICTURE_SELECTOR = 'img, canvas[role="img"]';

/**
 * A picture or video shown large above the page (“Groß ansehen”): a heading with the cross, below it the content as
 * large as the window allows. Esc, a click beside it and the cross close it; the focus then goes back to the control
 * that opened it. The focus starts at the heading, and returns there if the control that has it goes (“Erneut laden” in
 * the place of a picture). With `isMagnifiable`, “Lupe” in the heading (or the key L) lays a lens over the picture;
 * without a pointer it stands in the middle. What a video needs (a button that plays, the keys for it) the caller gives
 * as `controls` and `commandsInLightbox`.
 */
export function Lightbox(props: LightboxProps) {
  const { open, onClose, isMagnifiable } = props;
  const { t } = useLingui();
  const lightbox = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [isMagnifierOn, setMagnifierOn] = useState(false);
  const toggleMagnifierByKey = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (!isMagnifiable || hasModifierKey(event) || event.code !== MAGNIFIER_KEY_CODE) return;
    event.preventDefault();
    setMagnifierOn(!isMagnifierOn);
  };
  useShownAsModal(open, lightbox);
  useFocusKeptInLightbox(open, lightbox, heading);
  return (
    <dialog
      ref={lightbox}
      {...getDialogCommandsProps(props.commandsInLightbox ?? [])}
      closedby="any"
      aria-labelledby={titleId}
      className={styles.lightbox}
      // Also fires when the caller closes it; only a lightbox left by the person is reported.
      onClose={() => open && onClose()}
      onKeyDown={(event) => {
        toggleMagnifierByKey(event);
        props.onKeyDown?.(event);
      }}
    >
      <div className={styles.header}>
        {/* Where the focus starts: not the cross, whose tooltip would then stand open. */}
        <h1 ref={heading} id={titleId} tabIndex={-1} autoFocus className={styles.title}>
          {props.title}
        </h1>
        {props.controls}
        {isMagnifiable && (
          <MagnifierButton isMagnifierOn={isMagnifierOn} onToggle={() => setMagnifierOn(!isMagnifierOn)} />
        )}
        <IconButton
          icon="close"
          size="sm"
          label={t({ comment: "Button with a cross in the corner of a picture shown large", message: "Schließen" })}
          onClick={() => lightbox.current?.requestClose()}
        />
      </div>
      {open && (
        <div className={styles.content}>
          {isMagnifiable ? (
            <MagnifiedArea isMagnifierOn={isMagnifierOn} rotationDegrees={props.rotationDegrees ?? 0}>
              {props.children}
            </MagnifiedArea>
          ) : (
            props.children
          )}
        </div>
      )}
    </dialog>
  );
}

/**
 * The picture under the magnifier, as large as the room allows in its own proportions: the area is exactly the
 * picture, so the lens lies over the picture and maps the pointer to the right spot of it (`Magnifier` relies on it).
 * The proportions are read from the picture once it has loaded (an image) or been drawn (a canvas).
 */
function MagnifiedArea(props: { isMagnifierOn: boolean; rotationDegrees: number; children: ReactNode }) {
  const magnifiedArea = useRef<HTMLDivElement>(null);
  const [pictureAspectRatio, setPictureAspectRatio] = useState<number | null>(null);
  const isSideways = props.rotationDegrees % 180 !== 0;
  const shownAspectRatio = pictureAspectRatio !== null && isSideways ? 1 / pictureAspectRatio : pictureAspectRatio;
  const getMagnifiedPicture = () =>
    magnifiedArea.current?.querySelector<HTMLImageElement | HTMLCanvasElement>(MAGNIFIED_PICTURE_SELECTOR) ?? null;
  // Syncs the area's proportions with the picture in it: measured now, again when an image loads or a canvas gets
  // its size.
  useEffect(() => {
    const area = magnifiedArea.current;
    if (!area) return;
    const measure = () => {
      const picture = getMagnifiedPicture();
      const [pictureWidth, pictureHeight] =
        picture instanceof HTMLImageElement
          ? [picture.naturalWidth, picture.naturalHeight]
          : [picture?.width ?? 0, picture?.height ?? 0];
      if (pictureWidth > 0 && pictureHeight > 0) setPictureAspectRatio(pictureWidth / pictureHeight);
    };
    measure();
    // An image says when it has loaded; a canvas gets its size when its page has been drawn into it.
    area.addEventListener("load", measure, { capture: true });
    const canvasSizeObserver = new MutationObserver(measure);
    canvasSizeObserver.observe(area, { subtree: true, attributeFilter: ["width", "height"] });
    return () => {
      area.removeEventListener("load", measure, { capture: true });
      canvasSizeObserver.disconnect();
    };
  }, []);
  return (
    <div
      ref={magnifiedArea}
      className={styles.magnifiedArea}
      style={toCSSVars({
        "picture-aspect-ratio": shownAspectRatio === null ? undefined : String(shownAspectRatio),
      })}
    >
      {props.children}
      {props.isMagnifierOn && (
        <Magnifier
          getMagnifiedElement={getMagnifiedPicture}
          restingPoint={PICTURE_MIDDLE}
          rotationDegrees={props.rotationDegrees}
        />
      )}
    </div>
  );
}

/** “Lupe” in the heading of the lightbox, pressed while the magnifier is on; its tooltip shows the key. */
function MagnifierButton(props: { isMagnifierOn: boolean; onToggle: () => void }) {
  return (
    <Button
      size="sm"
      icon="zoom"
      pressed={props.isMagnifierOn}
      aria-keyshortcuts={MAGNIFIER_KEY_LABEL}
      onClick={props.onToggle}
      tooltip={<Kbd keys={[MAGNIFIER_KEY_LABEL]} />}
    >
      <Trans comment="Button above a picture shown large: switches a magnifier on that shows the spot under the pointer twice as large">
        Lupe
      </Trans>
    </Button>
  );
}

/** Shows the lightbox above the page while `open`, and closes it otherwise. */
function useShownAsModal(open: boolean, lightbox: RefObject<HTMLDialogElement | null>): void {
  // Syncs the dialog element with the prop `open`: shows it as a modal or closes it.
  useEffect(() => {
    const element = lightbox.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    else if (!open && element.open) element.close();
  }, [open, lightbox]);
}

/**
 * Keeps the keyboard within the lightbox when the control with the focus goes, such as “Erneut laden” once it was
 * pressed or another picture came: the focus moves to the heading. Otherwise it would lie on the page behind, and the
 * lightbox would no longer hear its keys.
 */
function useFocusKeptInLightbox(
  open: boolean,
  lightbox: RefObject<HTMLDialogElement | null>,
  heading: RefObject<HTMLHeadingElement | null>,
): void {
  // Syncs the keyboard focus with the elements in the open lightbox, watched for one that goes with the focus on it.
  useEffect(() => {
    const element = lightbox.current;
    if (!open || !element) return;
    const removalObserver = new MutationObserver(() => {
      if (element.open && document.activeElement === document.body) heading.current?.focus();
    });
    removalObserver.observe(element, { childList: true, subtree: true });
    return () => removalObserver.disconnect();
  }, [open, lightbox, heading]);
}
