/** What an entry of the state gallery is: every list of states names it, and `states.tsx` names every list. */
import type { ReactNode } from "react";

/** A building block on its own sits in `main`, so the page has a main area as in the app. */
export interface GalleryState {
  /** Part of the address: `gallery.html?state=<id>`. */
  id: string;
  /** Module the state belongs to; structures the list. */
  group: string;
  title: string;
  /**
   * The screen of the approved design this state implements: `docs/redesign/entwurf/mock.html?s=<design>`. The check
   * run with `FELDSPUR_DESIGN_COMPARE` puts both side by side; layout and controls must match (see AGENTS.md).
   */
  design?: string;
  /**
   * The state is the loading placeholder “Lädt …” itself, because its data never comes. The check run then waits for
   * the placeholder; in every other state it waits for it to go, and reports one that stays.
   */
  showsLoadingPlaceholder?: boolean;
  render: () => ReactNode;
}
