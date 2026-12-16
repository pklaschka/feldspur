/**
 * Entry point of the state gallery (`gallery.html`): without a parameter the overview, with `?state=<id>` exactly one
 * state on the whole area, with `&lang=en` in English. See `README.md` next to it.
 */
// First, before anything that brings its own CSS Module: this file fixes the order of the layers.
import "../styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LOCALES, setLocale, type Locale } from "../i18n/index.ts";
import { MediaAddressProvider } from "../platform/index.ts";
import { Placeholder } from "../ui/index.ts";
import { Index } from "./Index.tsx";
import { STATES } from "./states.tsx";

const params = new URLSearchParams(location.search);
const id = params.get("state");
const state = STATES.find((galleryState) => galleryState.id === id);
const lang = params.get("lang") as Locale | null;
setLocale(lang && LOCALES.includes(lang) ? lang : "de");

/** A drawn market stall in place of every original: the gallery has no files to show. */
const PICTURE = new URL("./picture.svg", import.meta.url).href;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {state ? (
      <MediaAddressProvider value={() => PICTURE}>{state.render()}</MediaAddressProvider>
    ) : id ? (
      <main>
        <Placeholder title="Zustandsgalerie">Den Zustand „{id}“ gibt es nicht.</Placeholder>
      </main>
    ) : (
      <Index />
    )}
  </StrictMode>,
);
