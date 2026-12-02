/** Stellt den Katalog für die ganze Oberfläche bereit. `shell/App.tsx` hängt ihn um alles. */
import { I18nProvider } from "@lingui/react";
import type { ReactNode } from "react";
import { i18n } from "./locale.ts";

export function I18nRoot(props: { children: ReactNode }) {
  return <I18nProvider i18n={i18n}>{props.children}</I18nProvider>;
}
