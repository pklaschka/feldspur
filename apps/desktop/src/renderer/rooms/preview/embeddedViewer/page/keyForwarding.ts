/**
 * Keys pressed inside the embedded viewer reach the app's commands: the focus is almost always in the frame, and the
 * window of the app hears nothing of what is pressed there. So the page forwards key presses to the app first and
 * keeps only what the app did not take. The viewer's own key table is switched off in the app
 * (`ViewerHost.handlesShortcuts`), so no key has two meanings.
 */

import { isPlaybackKeyEvent } from "../../../../../shared/playback-keys.ts";

/** The app's window as far as the forwarding needs it: its document's body, and its own class of key events. */
type AppWindow = { document: Pick<Document, "body">; KeyboardEvent: typeof KeyboardEvent };

/** Keys that belong to the text field they are pressed in, with Ctrl or ⌘: undo, redo, select all, clipboard. */
const TEXT_EDITING_KEYS = new Set(["z", "y", "a", "c", "x", "v"]);
/** Keys a slider (`<input type="range">`) moves with. */
const SLIDER_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);
const TEXT_FIELD_SELECTOR =
  "input:not([type='range'], [type='checkbox'], [type='radio'], [type='button']), textarea, select, [contenteditable]:not([contenteditable='false'])";
const PRESSABLE_SELECTOR =
  "button, summary, a[href], [role='button'], [role='switch'], input[type='checkbox'], input[type='radio']";

/**
 * Whether a key press inside the embedded viewer is forwarded to the app's commands, or belongs to the frame alone.
 *
 * Never forwarded: input with a dead key or input method; anything but the keys that play and skip while a dialog of
 * the frame is open (the enlarged picture; Esc closes it there); Esc in full screen, which it leaves; in a text field a
 * key without Ctrl or ⌘ unless it is a function key, and the keys of editing with Ctrl or ⌘ (undo, redo, select all,
 * clipboard); Enter on a button, and space there if the keyboard brought the focus; the moving keys on a slider.
 * Everything else is forwarded: also space on a button that was clicked with the mouse, because then it plays and
 * pauses.
 */
export function shouldForwardKeyToApp(event: KeyboardEvent): boolean {
  if (event.isComposing) return false;
  const target = event.target instanceof Element ? event.target : null;
  const frameDocument = target?.ownerDocument;
  if (frameDocument?.querySelector("dialog[open]")) return isPlaybackKeyEvent(event);
  if (event.key === "Escape" && frameDocument?.fullscreenElement) return false;
  if (target?.closest(TEXT_FIELD_SELECTOR)) {
    if (!event.ctrlKey && !event.metaKey) return isFunctionKey(event.key);
    return !TEXT_EDITING_KEYS.has(event.key.toLowerCase());
  }
  // The viewer's script notes at the root what brought the focus (`noteFocusOrigin` in `viewer/runtime.ts`).
  const hasPointerFocus = frameDocument?.documentElement.dataset.focusOrigin === "pointer";
  const isPressingKey = event.key === "Enter" || (event.key === " " && !hasPointerFocus);
  if (isPressingKey && target?.closest(PRESSABLE_SELECTOR)) return false;
  if (SLIDER_KEYS.has(event.key) && target?.closest("input[type='range']")) return false;
  return true;
}

/**
 * Forwards a key press inside the embedded viewer to the app's commands, before the frame hears it. Only for one that
 * the app may have (`shouldForwardKeyToApp`).
 *
 * @param appWindow The window of the app (the frame's parent, same origin).
 * @returns Whether the app took it (a command ran); the press is then spent: nothing else in the frame hears it.
 */
export function forwardKeyDownToApp(event: KeyboardEvent, appWindow: AppWindow): boolean {
  const appKeyEvent = toAppKeyEvent(appWindow, event);
  appWindow.document.body.dispatchEvent(appKeyEvent);
  if (!appKeyEvent.defaultPrevented) return false;
  event.preventDefault();
  event.stopImmediatePropagation();
  return true;
}

/**
 * Lets the app hear the keys pressed inside the frame, from now on. Call it before the viewer's script attaches
 * (`runViewer`), so the app is asked first. A key going up is passed on when its going down was forwarded: the commands
 * keep track of held keys (a held key fires some commands only once).
 *
 * @param frameWindow The window of the page inside the frame.
 * @param appWindow The window of the app (the frame's parent, same origin).
 */
export function forwardKeysToApp(frameWindow: Window, appWindow: AppWindow): void {
  const forwardedKeyCodes = new Set<string>();
  frameWindow.addEventListener(
    "keydown",
    (event) => {
      if (!shouldForwardKeyToApp(event)) return;
      forwardedKeyCodes.add(event.code);
      forwardKeyDownToApp(event, appWindow);
    },
    { capture: true },
  );
  frameWindow.addEventListener(
    "keyup",
    (event) => {
      if (forwardedKeyCodes.delete(event.code)) appWindow.document.body.dispatchEvent(toAppKeyEvent(appWindow, event));
    },
    { capture: true },
  );
}

/**
 * Lets Esc leave the full screen of the montage. A browser does that by itself, the app's window does not in every
 * case; and the app would take the key to close the context behind the picture. The frame takes the focus with the full
 * screen, so that Esc arrives here also when the command came from the app.
 */
export function leaveFullscreenOnEscape(frameWindow: Window): void {
  const { document } = frameWindow;
  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement) frameWindow.focus();
  });
  frameWindow.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !document.fullscreenElement) return;
    event.preventDefault();
    // Rejected when the full screen has ended in the meantime: then there is nothing left to do.
    void document.exitFullscreen().catch(() => {});
  });
}

function isFunctionKey(key: string) {
  return /^F\d{1,2}$/.test(key);
}

/** The same key event for the app's window: its commands are bound there and judge key, position and modifiers. */
function toAppKeyEvent(appWindow: AppWindow, event: KeyboardEvent): KeyboardEvent {
  return new appWindow.KeyboardEvent(event.type, {
    key: event.key,
    code: event.code,
    location: event.location,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    repeat: event.repeat,
    // AltGr never counts as Ctrl+Alt; the commands decide that from this state.
    modifierAltGraph: event.getModifierState("AltGraph"),
    bubbles: true,
    cancelable: true,
  });
}
