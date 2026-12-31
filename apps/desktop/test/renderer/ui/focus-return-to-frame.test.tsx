// @vitest-environment happy-dom
/**
 * The way back of the focus into the frame of the room “Vorschau” after a dialog of the app
 * (`rooms/preview/embeddedViewer/useFocusReturnToFrame.ts`). The DOM stand-in moves no focus between documents, so the
 * events the browser sends are sent by hand; the real thing is walked through in `preview-resilience.e2e.ts`.
 */
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useFocusReturnToFrame } from "../../../src/renderer/rooms/preview/embeddedViewer/useFocusReturnToFrame.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("focus after a dialog over the frame", () => {
  let root: Root;
  let focusFrame: ReturnType<typeof vi.fn>;
  const closeDialog = () => document.querySelector("dialog")!.dispatchEvent(new Event("close"));
  /** The focus goes into the frame: the window of the app loses it, and the frame is its active element. */
  const enterFrame = () => {
    document.querySelector("iframe")!.focus();
    window.dispatchEvent(new Event("blur"));
  };
  const loseFocus = () => (document.activeElement as HTMLElement).blur();

  beforeEach(() => {
    const container = document.body.appendChild(document.createElement("div"));
    root = createRoot(container);
    act(() => root.render(<FrameWithDialog />));
    focusFrame = vi.fn();
    const contentWindow = { focus: focusFrame };
    Object.defineProperty(document.querySelector("iframe")!, "contentWindow", { value: contentWindow });
  });
  afterEach(() => {
    act(() => root.unmount());
    document.body.innerHTML = "";
  });

  it("goes back into the frame it came from", () => {
    enterFrame();
    loseFocus();
    closeDialog();
    expect(focusFrame).toHaveBeenCalledOnce();
  });

  it("stays where the app has it, and does not go to a frame that never had it", () => {
    closeDialog();
    enterFrame();
    document.querySelector("button")!.focus();
    closeDialog();
    loseFocus();
    closeDialog();
    expect(focusFrame).not.toHaveBeenCalled();
  });
});

/** A frame, a button and a dialog of the app. */
function FrameWithDialog() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  useFocusReturnToFrame(frameRef);
  return (
    <>
      <iframe ref={frameRef} title="Vorschau" tabIndex={0} />
      <button type="button">Knopf</button>
      <dialog />
    </>
  );
}
