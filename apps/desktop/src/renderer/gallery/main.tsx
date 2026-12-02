/**
 * Einstieg der Zustandsgalerie (`gallery.html`): ohne Angabe die Übersicht, mit `?state=<Kennung>` genau ein
 * Zustand auf der ganzen Fläche, mit `&lang=en` auf Englisch. Siehe `README.md` daneben.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LOCALES, setLocale, type Locale } from "../i18n/index.ts";
import { Placeholder } from "../ui/index.ts";
import { Index } from "./Index.tsx";
import { STATES } from "./states.tsx";
import "../styles.css";

const params = new URLSearchParams(location.search);
const id = params.get("state");
const state = STATES.find((s) => s.id === id);
const lang = params.get("lang") as Locale | null;
setLocale(lang && LOCALES.includes(lang) ? lang : "de");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {state ? (
      state.render()
    ) : id ? (
      <main>
        <Placeholder title="Zustandsgalerie">Den Zustand „{id}“ gibt es nicht.</Placeholder>
      </main>
    ) : (
      <Index />
    )}
  </StrictMode>,
);
