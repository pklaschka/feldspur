/**
 * The whole app as a state of the gallery: at one address, with a stand-in instead of the main process, and, for a
 * state that only appears after an action, the steps that lead to it.
 */
import { createMemoryHistory } from "@tanstack/react-router";
import { useLayoutEffect, type ReactNode } from "react";
import {
  createMockPlatform,
  createExportStandIns,
  createTranscriptionStandIns,
  type Platform,
} from "../platform/index.ts";
import { App } from "../shell/index.ts";
import { WindowFrame } from "./stage/index.ts";
import { CITATION, ENVELOPES, OVERVIEW, PROJECT, RECENT, SESSION_ID, SESSION_VIEW } from "./fixtures/index.ts";
import { WAITING_STEP_ATTRIBUTE } from "./waitingStep.ts";

/**
 * One step towards a state that only appears after an action: a click, text typed into a field (or a value chosen in a
 * list), leaving one, the start of a drag that is never dropped, that drag hovering over an element, a hint
 * shown as if the pointer rested on its control, the pointer moved over an element, or a key pressed.
 */
export type GalleryStep =
  | { click: string }
  | { type: string; into: string }
  | { leave: string }
  /** Presses with the pointer at a fraction of the element's width, as on a slider. */
  | { press: string; atWidthFraction: number }
  /** Puts the focus on something the keyboard reaches, which may be out of sight. */
  | { focus: string }
  | { dragStart: string }
  /** Needs a `dragStart` before it: the drag carries what that start put into it. */
  | { dragOver: string }
  /** Opens a popover that otherwise only the pointer resting on its control opens (a hint). */
  | { showPopover: string }
  /** Moves the pointer over an element, to `inlineFraction` of its width from its start (0 to 1). */
  | { pointAt: string; inlineFraction: number }
  /**
   * Presses a key on an element, as the key of a command: `pressKey` is the character it types (“f”), `atKeyPosition`
   * where it is on the keyboard (“KeyF”).
   */
  | { pressKey: string; atKeyPosition: string; on: string };

/**
 * What the smallest window the app allows (`SMALLEST_WINDOW_SIZE_PX` in `src/main/window/window-size.ts`, 1280 × 720) leaves
 * with the app enlarged to 125 % (Ctrl+Plus), in CSS pixels: the narrowest the app has to work in.
 */
const NARROW_WINDOW_SIZE = { width: 1024, height: 576 } as const;

/**
 * The place of a picture under the magnifier while that is switched on, for a step that moves the pointer over it:
 * the element whose last child is the lens, a canvas only for the eye.
 */
export const MAGNIFIED_AREA_SELECTOR = ':has(> canvas[aria-hidden="true"]:last-child)';

/** What the main process answers in every state unless the state says otherwise. */
const REPLIES: Partial<Platform> = {
  ...createExportStandIns(),
  getCurrentProject: async () => PROJECT,
  getRecentProjects: async () => [...RECENT],
  getCitationInfo: async () => CITATION,
  getHistoryState: async () => ({ undo: null, redo: null, serial: 0 }),
  getCollecting: async () => null,
  getAnalysisRun: async () => null,
  getFileCheckRun: async () => null,
  setMenu: async () => {},
  onMenuCommand: () => () => {},
  takePendingExternalOpenError: async () => null,
  setNativeTexts: async () => {},
  rememberUILocale: async () => {},
  setWindowBackgroundColor: async () => {},
  getSession: async () => SESSION_VIEW,
  getEnvelopes: async () => ENVELOPES,
  getProjectOverview: async () => OVERVIEW,
  getResearchers: async () => [],
  getExportStatus: async () => null,
};

/** The whole app at one address, with the replies the main process would give in this state. */
export function showApp(at: string, calls: Partial<Platform> = {}): () => ReactNode {
  const getSession = () => (calls.getSession ?? (async () => SESSION_VIEW))(SESSION_ID);
  return () => (
    <App
      platform={createMockPlatform({ ...REPLIES, ...createTranscriptionStandIns(getSession), ...calls })}
      history={createMemoryHistory({ initialEntries: [at] })}
    />
  );
}

/**
 * A state that only appears after an action: draws `render` and then takes the steps one after the other, each as soon
 * as its element (a CSS selector) is there. Selectors name structure and attributes, not words of the UI, so the steps
 * act alike in German and in English.
 */
export function showAfterSteps(steps: readonly GalleryStep[], render: () => ReactNode): () => ReactNode {
  function Acted() {
    // Before the first paint, so the check never sees the state without the mark of its waiting step.
    useLayoutEffect(() => {
      const root = document.documentElement;
      let nextStepIndex = 0;
      // What the running drag carries: filled by the handler of `dragStart`, read by that of `dragOver`.
      let draggedData = new DataTransfer();
      const markWaitingStep = () => {
        const step = steps[nextStepIndex];
        if (step) root.setAttribute(WAITING_STEP_ATTRIBUTE, getStepSelector(step));
        else root.removeAttribute(WAITING_STEP_ATTRIBUTE);
      };
      markWaitingStep();
      const timer = setInterval(() => {
        const step = steps[nextStepIndex];
        if (!step) return clearInterval(timer);
        const target = document.querySelector<HTMLElement>(getStepSelector(step));
        if (!target) return;
        nextStepIndex += 1;
        markWaitingStep();
        if ("click" in step) return target.click();
        if ("press" in step) return pressAtWidthFraction(target, step.atWidthFraction);
        if ("leave" in step) return void target.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        if ("focus" in step) return target.focus();
        if ("dragStart" in step) {
          draggedData = new DataTransfer();
          return void target.dispatchEvent(createDragEvent("dragstart", target, draggedData));
        }
        if ("showPopover" in step) {
          // Shown from its control, so the hint is anchored to it as when the pointer rests there.
          const control = document.querySelector<HTMLElement>(`[interestfor="${CSS.escape(target.id)}"]`);
          return target.showPopover(control ? { source: control } : undefined);
        }
        if ("pointAt" in step) {
          const box = target.getBoundingClientRect();
          const clientX = box.left + step.inlineFraction * box.width;
          const clientY = box.top + box.height / 2;
          return void target.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX, clientY }));
        }
        if ("pressKey" in step) return pressKey(target, step.pressKey, step.atKeyPosition);
        if ("dragOver" in step) return void target.dispatchEvent(createDragEvent("dragover", target, draggedData));
        // React only notices a value that was set the way typing sets it, or choosing from a list.
        const isSelect = target instanceof HTMLSelectElement;
        const fieldPrototype = isSelect
          ? HTMLSelectElement.prototype
          : target instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(fieldPrototype, "value")?.set?.call(target, step.type);
        target.dispatchEvent(new Event(isSelect ? "change" : "input", { bubbles: true }));
      }, 20);
      return () => {
        clearInterval(timer);
        root.removeAttribute(WAITING_STEP_ATTRIBUTE);
      };
    }, []);
    return render();
  }
  return () => <Acted />;
}

/**
 * A state of the whole app in the smallest window with the app enlarged, so that whatever does not fit there is seen.
 * Not for states with an open dialog or menu, which measure the real window (`WindowFrame`).
 */
export function showInNarrowWindow(render: () => ReactNode): () => ReactNode {
  return showInWindow(NARROW_WINDOW_SIZE, render);
}

/** A state of the whole app in a window of this size; with the same limits as `showInNarrowWindow`. */
export function showInWindow(windowSize: { width: number; height: number }, render: () => ReactNode): () => ReactNode {
  return () => <WindowFrame {...windowSize}>{render()}</WindowFrame>;
}

/**
 * Presses and releases the main button of a pointer at a fraction of an element's width, in the middle of its height.
 */
function pressAtWidthFraction(target: HTMLElement, widthFraction: number): void {
  const box = target.getBoundingClientRect();
  const pointerInit = {
    bubbles: true,
    clientX: box.left + box.width * widthFraction,
    clientY: box.top + box.height / 2,
  };
  // The browser knows no pointer behind a made-up event and would refuse to capture it.
  target.setPointerCapture = () => {};
  target.dispatchEvent(new PointerEvent("pointerdown", pointerInit));
  target.dispatchEvent(new PointerEvent("pointerup", pointerInit));
}

/** Presses a key on an element: `key` is the character it types, `keyPosition` where it is on the keyboard. */
function pressKey(target: HTMLElement, key: string, keyPosition: string): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, code: keyPosition, bubbles: true, cancelable: true }));
}

/** The element a step acts on, by its selector. */
function getStepSelector(step: GalleryStep) {
  if ("click" in step) return step.click;
  if ("press" in step) return step.press;
  if ("leave" in step) return step.leave;
  if ("focus" in step) return step.focus;
  if ("dragStart" in step) return step.dragStart;
  if ("dragOver" in step) return step.dragOver;
  if ("pointAt" in step) return step.pointAt;
  if ("pressKey" in step) return step.on;
  return "showPopover" in step ? step.showPopover : step.into;
}

/** An event of a drag with the pointer in the middle of `target`. */
function createDragEvent(eventType: string, target: HTMLElement, dataTransfer: DataTransfer) {
  const { left, top, width, height } = target.getBoundingClientRect();
  const pointer = { clientX: left + width / 2, clientY: top + height / 2 };
  return new DragEvent(eventType, { bubbles: true, dataTransfer, ...pointer });
}
