/**
 * Helper for the tests of the building blocks (`apps/desktop/src/renderer/ui`): mounts an element with the catalog
 * around it into the document and returns its host.
 */
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { I18nRoot } from "../../../src/renderer/i18n/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Mounts `element` into the document; the host is removed again with `unmount`. */
export async function mount(element: ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<I18nRoot>{element}</I18nRoot>));
  return {
    host,
    /** Renders again with new properties. */
    update: (next: ReactNode) => act(async () => root.render(<I18nRoot>{next}</I18nRoot>)),
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** Runs an interaction and lets React settle. */
export async function interact(action: () => void) {
  await act(async () => action());
}
