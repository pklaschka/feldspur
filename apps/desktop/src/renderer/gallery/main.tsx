/**
 * Entry point of the state gallery (`gallery.html`): without a parameter the overview, with `?state=<id>` exactly one
 * state on the whole area, with `&lang=en` in English. See `README.md` next to it.
 */
// First, before anything that brings its own CSS Module: this file fixes the order of the layers.
import "../styles.css";
// Second, before any module that reads a stored setting as it loads.
import "./freshStorage.ts";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LOCALES, setLocale, type Locale } from "../i18n/index.ts";
import { MediaAddressProvider } from "../platform/index.ts";
import { Placeholder } from "../ui/index.ts";
import { Index } from "./Index.tsx";
import { STATES } from "./states.tsx";

const searchParams = new URLSearchParams(location.search);
const stateId = searchParams.get("state");
const requestedGalleryState = STATES.find((galleryState) => galleryState.id === stateId);
const requestedLocale = searchParams.get("lang") as Locale | null;
setLocale(requestedLocale && LOCALES.includes(requestedLocale) ? requestedLocale : "de");

/** A drawn market stall in place of every original: the gallery has no files to show. */
const PICTURE = new URL("./picture.svg", import.meta.url).href;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {requestedGalleryState ? (
      <MediaAddressProvider value={() => PICTURE}>{requestedGalleryState.render()}</MediaAddressProvider>
    ) : stateId ? (
      <main>
        <Placeholder title="Zustandsgalerie">Den Zustand „{stateId}“ gibt es nicht.</Placeholder>
      </main>
    ) : (
      <Index />
    )}
  </StrictMode>,
);
