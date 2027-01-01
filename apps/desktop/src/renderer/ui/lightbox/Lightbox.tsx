/**
 * Lightbox (= „Groß ansehen“): one picture or video as large as the window allows, on the dark picture ground that
 * fills the window in either color scheme (`data-picture-stage`, `styles/tokens.css`). Built on the platform like
 * `Dialog` (Modern Web Guidance, “dialog”): a native `<dialog>` opened with `showModal()`, so the page behind is inert,
 * Esc closes it and the focus goes back to where it was. What it shows comes as `children`: a picture the lightbox can
 * put its magnifier over (`isMagnifiable`), or a video the caller keeps in step with its playback. What belongs below
 * it (the thumbnail pager, the controls of a video, the line of keys) comes as `footer`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { getDialogCommandsProps, useKeyLabelParts, type Command } from "../../commands/index.ts";
import { toCSSVars } from "../cssVars.ts";
import { Button, IconButton } from "../buttons/index.ts";
import { cx } from "../cx.ts";
import { Kbd } from "../textParts/index.ts";
import { IsLightboxMagnifierOnContext } from "./lightboxMagnifier.ts";
import { hasModifierKey } from "./modifierKey.ts";
import { Magnifier } from "./Magnifier.tsx";
import { notePictureStageShown } from "./pictureStage.ts";
import styles from "./Lightbox.module.css";

/** Properties of `Lightbox`. */
export interface LightboxProps {
  /** Whether it is shown. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  /** Called when it was left: Esc or the cross. */
  onClose: () => void;
  /** An icon in front of the heading that says what kind of file is shown; only for the eye. */
  sourceKindIcon?: ReactNode;
  /** What is shown, such as the file's short label and name; the heading and the name for screen readers. */
  title: ReactNode;
  /** Where and when the file is from, in one quiet line after the heading; cut off at its end where room is short. */
  facts?: ReactNode;
  /** A button of the caller in the top line, between “Lupe” and the cross, such as the one that shows the file's folder. */
  headerAction?: ReactNode;
  /**
   * A message between the top line and the stage, such as why `headerAction` failed: the app's short messages wait while
   * the lightbox is open. The place is a live region (`role="status"`) and takes no room while it is empty.
   */
  message?: ReactNode;
  /**
   * Whether “Lupe” (key L) is offered: a lens that shows the spot under the pointer twice as large (`Magnifier`). Only
   * for a single `<img>` or `<canvas role="img">` (a drawn PDF page) in `children`, which it magnifies.
   */
  isMagnifiable?: boolean;
  /**
   * Whether “Lupe” rests for the moment, because the picture cannot be shown: the button stays in its place, greyed
   * (`aria-disabled`), so the top line keeps its layout from picture to picture, and no lens is laid over the stage.
   * A lens that was on comes back with the next picture that can be shown.
   */
  isMagnifierResting?: boolean;
  /**
   * How far the caller has turned the picture in `children`, in degrees clockwise: 0 (default), 90, 180 or 270. The
   * lightbox gives it room in the proportions of the turned picture, and the lens shows it turned as well.
   */
  rotationDegrees?: number;
  /**
   * What is shown below the picture or video: the thumbnail pager, the controls of a video. It ends with
   * `LightboxKeyHints`, which names the keys and knows what Esc does at the moment.
   */
  footer?: ReactNode;
  /**
   * Commands of the room whose keys apply although the lightbox is open: those that play the video shown and move in
   * it. All other commands' keys wait (`getDialogCommandsProps`).
   */
  commandsInLightbox?: readonly Command[];
  /**
   * Keys pressed anywhere within the lightbox, for a key of its content that is no command: ← and → between pictures.
   * An Esc that ended the magnifier arrives with its default prevented.
   */
  onKeyDown?: (event: KeyboardEvent<HTMLDialogElement>) => void;
  /**
   * Class for the `<dialog>` itself: the one named after the caller's file, as with `Dialog`. The caller's own parts
   * in the top line and the footer are styled below it.
   */
  className?: string;
  /** The picture or video, which fills the room between heading and footer and keeps its proportions. */
  children: ReactNode;
}

/**
 * The key that switches the magnifier, by position like the command “Lupe” in the task “Tagebuch” (`[KeyL]`). Within
 * the lightbox the commands' keys wait (an open dialog holds them, `commands/binding.ts`), so it listens itself.
 */
const MAGNIFIER_KEY_CODE = "KeyL";
/**
 * The same key as a command would register it: the button “Lupe” shows the character printed on this key on the
 * person's keyboard.
 */
const MAGNIFIER_KEY = `[${MAGNIFIER_KEY_CODE}]`;
/** The key that ends the magnifier first and closes the lightbox after that. */
const ESCAPE_KEY = "Escape";

/**
 * The picture the magnifier copies from: a photo or image scan, or a PDF page drawn into a canvas, which has a name.
 * The lens is a canvas without one: where there is no picture (it could not be loaded), it must not find itself.
 */
const MAGNIFIED_PICTURE_SELECTOR = 'img, canvas[role="img"]';

/**
 * A picture or video in the lightbox (“Groß ansehen”) on the dark picture ground, which fills the window: a top line with
 * icon, heading and facts of the file and the cross, below it the content as large as the room allows, then `footer`.
 * Esc and the cross close it; the focus then goes back to the control that opened it. The focus starts at the heading,
 * and returns there if the control that has it goes (“Erneut laden” in the place of a picture). With `isMagnifiable`,
 * “Lupe” in the top line (or the key L) lays a lens over the picture where the pointer is; while the pointer is not
 * over the picture there is no lens. While the magnifier is on, Esc ends the lens first, and only the next Esc closes.
 * While the picture cannot be shown (`isMagnifierResting`), “Lupe” stays in its place and rests. What a video needs
 * (buttons that play and seek, the keys for them) the caller gives as `footer` and `commandsInLightbox`.
 */
export function Lightbox(props: LightboxProps) {
  const { open, onClose, isMagnifiable } = props;
  const lightbox = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const canMagnify = isMagnifiable === true && props.isMagnifierResting !== true;
  const { isMagnifierOn, isMagnifierShown, setMagnifierOn, driveMagnifierOnKeyDown } = useLightboxMagnifier(canMagnify);
  useShownAsModal(open, lightbox);
  useFocusKeptInLightbox(open, lightbox, heading);
  return (
    <dialog
      ref={lightbox}
      {...getDialogCommandsProps(props.commandsInLightbox ?? [])}
      closedby="any"
      aria-labelledby={titleId}
      className={cx(styles.lightbox, props.className)}
      data-picture-stage
      // A close request that did not come from the key (the system's gesture for “back”) ends the lens first as well.
      onCancel={(event) => {
        if (!isMagnifierShown) return;
        event.preventDefault();
        setMagnifierOn(false);
      }}
      // Also fires when the caller closes it; only a lightbox left by the person is reported. The next picture opens
      // without the lens.
      onClose={() => {
        setMagnifierOn(false);
        if (open) onClose();
      }}
      onKeyDown={(event) => {
        driveMagnifierOnKeyDown(event);
        props.onKeyDown?.(event);
      }}
    >
      <header className={styles.header}>
        {props.sourceKindIcon}
        {/* plain: heading and facts as one line of text, so the smaller facts share the heading's baseline */}
        <div className={styles.nameLine}>
          {/* Where the focus starts: not the cross, whose tooltip would then be open. */}
          <h1 ref={heading} id={titleId} tabIndex={-1} autoFocus className={styles.title}>
            {props.title}
          </h1>
          {props.facts !== undefined && <p className={styles.facts}>{props.facts}</p>}
        </div>
        <LightboxTools
          isMagnifiable={isMagnifiable === true}
          isMagnifierResting={!canMagnify}
          isMagnifierOn={isMagnifierShown}
          headerAction={props.headerAction}
          onToggleMagnifier={() => setMagnifierOn(!isMagnifierOn)}
          onRequestClose={() => lightbox.current?.requestClose()}
        />
      </header>
      <LightboxMessage>{open && props.message}</LightboxMessage>
      {open && (
        <div className={styles.content}>
          <LightboxPicture {...props} isMagnifierOn={isMagnifierShown} />
        </div>
      )}
      {open && props.footer !== undefined && (
        <LightboxFooter isMagnifierOn={isMagnifierShown}>{props.footer}</LightboxFooter>
      )}
    </dialog>
  );
}

/** The place of the caller's message above the stage: a live region that stays, empty while there is none. */
function LightboxMessage({ children }: { children: ReactNode }) {
  return (
    // plain: holds the caller's message, which brings its own elements
    <div role="status" className={styles.message}>
      {children}
    </div>
  );
}

/** The footer with what the caller shows there, which knows from the context whether the magnifier is on. */
function LightboxFooter(props: { isMagnifierOn: boolean; children: ReactNode }) {
  return (
    <IsLightboxMagnifierOnContext value={props.isMagnifierOn}>
      <footer className={styles.footer}>{props.children}</footer>
    </IsLightboxMagnifierOnContext>
  );
}

/** What the lightbox shows: a picture under the magnifier (`isMagnifiable`), or the content as it is. */
function LightboxPicture(
  props: Pick<LightboxProps, "isMagnifiable" | "isMagnifierResting" | "rotationDegrees" | "children"> & {
    isMagnifierOn: boolean;
  },
) {
  if (props.isMagnifiable !== true) return props.children;
  return (
    <MagnifiedArea
      isResting={props.isMagnifierResting === true}
      isMagnifierOn={props.isMagnifierOn}
      rotationDegrees={props.rotationDegrees ?? 0}
    >
      {props.children}
    </MagnifiedArea>
  );
}

/** The end of the top line: “Lupe” for a picture (resting while it cannot be shown), the caller's button, and the cross. */
function LightboxTools(props: {
  isMagnifiable: boolean;
  isMagnifierResting: boolean;
  isMagnifierOn: boolean;
  headerAction: ReactNode;
  onToggleMagnifier: () => void;
  onRequestClose: () => void;
}) {
  const { t } = useLingui();
  return (
    // plain: the buttons side by side
    <div className={styles.tools}>
      {props.isMagnifiable && (
        <MagnifierButton
          isMagnifierOn={props.isMagnifierOn}
          isResting={props.isMagnifierResting}
          onToggle={props.onToggleMagnifier}
        />
      )}
      {props.headerAction}
      <IconButton
        icon="close"
        variant="ghost"
        label={t({ comment: "Button with a cross in the corner of the lightbox", message: "Schließen" })}
        onClick={props.onRequestClose}
      />
    </div>
  );
}

/**
 * The picture under the magnifier, as large as the room allows in its own proportions: the area is exactly the
 * picture, so the lens is over the picture and maps the pointer to the right spot of it (`Magnifier` relies on it). The
 * proportions are read from the picture once it has loaded (an image) or been drawn (a canvas). While the picture
 * cannot be shown (`isResting`) the area stays in the page but lays nothing out: were it taken away and put back, a
 * picture that has just been loaded once more would be remounted and loaded a second time.
 */
function MagnifiedArea(props: {
  isResting: boolean;
  isMagnifierOn: boolean;
  rotationDegrees: number;
  children: ReactNode;
}) {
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
      data-resting={props.isResting || undefined}
      style={toCSSVars({
        "picture-aspect-ratio": shownAspectRatio === null ? undefined : String(shownAspectRatio),
      })}
    >
      {props.children}
      {props.isMagnifierOn && (
        <Magnifier getMagnifiedElement={getMagnifiedPicture} rotationDegrees={props.rotationDegrees} />
      )}
    </div>
  );
}

/**
 * “Lupe” in the top line of the lightbox, pressed while the magnifier is on; it names its key on itself (L, or what
 * the person's keyboard prints at that place). While it
 * rests it keeps its place and the focus (`aria-disabled`) and does nothing.
 */
function MagnifierButton(props: { isMagnifierOn: boolean; isResting: boolean; onToggle: () => void }) {
  const magnifierKeyLabelParts = useKeyLabelParts(MAGNIFIER_KEY);
  return (
    <Button
      icon="zoom"
      pressed={props.isMagnifierOn}
      aria-disabled={props.isResting || undefined}
      aria-keyshortcuts={magnifierKeyLabelParts.join("+")}
      onClick={props.isResting ? undefined : props.onToggle}
    >
      <Trans comment="Button above a picture in the lightbox: switches a magnifier on that shows the spot under the pointer twice as large">
        Lupe
      </Trans>
      <Kbd keys={magnifierKeyLabelParts} />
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
  // Syncs what the app knows about the stage (`useIsPictureStageShown`) with it filling the window.
  useEffect(() => (open ? notePictureStageShown() : undefined), [open]);
}

/**
 * Whether the magnifier is on, and the keys that drive it: L turns it on and off, Esc ends it. The lens is shown only
 * over a picture that can be magnified at the moment (`canMagnify`); switched on, it waits through a picture that
 * cannot.
 */
function useLightboxMagnifier(canMagnify: boolean) {
  const [isMagnifierOn, setMagnifierOn] = useState(false);
  const isMagnifierShown = canMagnify && isMagnifierOn;
  const driveMagnifierOnKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (canMagnify && !hasModifierKey(event) && event.code === MAGNIFIER_KEY_CODE) {
      event.preventDefault();
      // Held down, it switches once.
      if (!event.repeat) setMagnifierOn(!isMagnifierOn);
      return;
    }
    // A prevented keydown of Esc is no close request for the browser, so the lightbox stays open.
    if (!isMagnifierShown || event.key !== ESCAPE_KEY || event.defaultPrevented) return;
    event.preventDefault();
    setMagnifierOn(false);
  };
  return { isMagnifierOn, isMagnifierShown, setMagnifierOn, driveMagnifierOnKeyDown };
}

/**
 * Keeps the keyboard within the lightbox when the control with the focus goes, such as “Erneut laden” once it was
 * pressed or another picture came: the focus moves to the heading. Otherwise it would be on the page behind, and the
 * lightbox would no longer get its keys.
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
