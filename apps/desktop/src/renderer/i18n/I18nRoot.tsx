/** Provides the catalog for the whole UI. `shell/App.tsx` wraps it around everything. */
import { I18nProvider } from "@lingui/react";
import type { ReactNode } from "react";
import { i18n } from "./locale.ts";

/** Provides the texts in the chosen language to everything below; sits once at the root of the app. */
export function I18nRoot(props: { children: ReactNode }) {
  return <I18nProvider i18n={i18n}>{props.children}</I18nProvider>;
}
