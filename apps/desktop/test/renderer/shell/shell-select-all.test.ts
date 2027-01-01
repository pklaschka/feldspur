// @vitest-environment happy-dom
/**
 * “Alles auswählen” acts only in text fields (`apps/desktop/src/renderer/shell/selectAll.ts`).
 */
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { keepSelectAllInFields } from "../../../src/renderer/shell/selectAll.ts";

describe("“Alles auswählen”", () => {
  let release: () => void = () => {};
  beforeEach(() => {
    document.body.innerHTML = `<button>Abspielen</button><input value="10:40"><input type="radio" name="mode"><p>C:\\Daten\\Zoo</p>`;
    release = keepSelectAllInFields();
  });
  afterEach(() => {
    release();
    document.body.replaceChildren();
  });

  it.each`
    focused      | selector               | isPrevented
    ${"nothing"} | ${null}                | ${true}
    ${"button"}  | ${"button"}            | ${true}
    ${"choice"}  | ${"[type=radio]"}      | ${true}
    ${"field"}   | ${"input:not([type])"} | ${false}
  `("selects the whole page or not with the focus on $focused: prevented $isPrevented", ({ selector, isPrevented }) => {
    if (selector) document.querySelector<HTMLElement>(selector)!.focus();
    expect(startSelecting(document.body).defaultPrevented).toBe(isPrevented);
  });

  it("leaves selecting text with the pointer alone", () => {
    expect(startSelecting(document.querySelector("p")!.firstChild!).defaultPrevented).toBe(false);
  });
});

/** What the browser sends before it selects: from the page for “Alles auswählen”, from the text under the pointer. */
function startSelecting(target: EventTarget) {
  const selectStart = new Event("selectstart", { bubbles: true, cancelable: true });
  target.dispatchEvent(selectStart);
  return selectStart;
}
