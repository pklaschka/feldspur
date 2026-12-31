/**
 * The band „Nicht gespeichert“ (design screens `speichern-fehler` and `speichern-wieder`): a strip across the page
 * between its header and its main area, in every room and on every page of an open project. Red while changes the
 * project file did not take wait for „Erneut versuchen“, green once they are saved again, until its cross closes it.
 *
 * Built on `Note` (icon, bold first sentence, sentence, buttons at the end), stretched to the width of the page. It
 * announces nothing itself: `useUnsavedChanges` tells screen readers through `announce` (Modern Web Guidance,
 * “persistent-toast-notifications”), so the band needs no live region of its own.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type ComponentProps } from "react";
import { Button, IconButton, Note } from "../../ui/index.ts";
import type { UnsavedChangesBand as UnsavedChangesBandState } from "./unsavedChanges.ts";
import { formatUnsavedChangesBandTexts, type UnsavedChanges } from "./useUnsavedChanges.ts";
import styles from "./UnsavedChangesBand.module.css";

/** The tone of the band per what it says: red for changes that were not saved, green once they are saved again. */
const BAND_TONES = {
  unsaved: "bad",
  savedAgain: "good",
} as const satisfies Record<UnsavedChangesBandState["kind"], ComponentProps<typeof Note>["tone"]>;

/**
 * The band „Nicht gespeichert“ of the open project, or nothing while there is nothing to say. Place it once per page,
 * between the header and the main area (`AppPage` does that).
 *
 * @param props.unsavedChanges What `useUnsavedChanges` in the frame holds.
 * @param props.onClosed Called after the green band was closed with its cross, which took the focus with it.
 */
export function UnsavedChangesBand(props: { unsavedChanges: UnsavedChanges; onClosed: () => void }) {
  const { i18n, t } = useLingui();
  const { band, retryUnsavedChanges, closeSavedAgainBand } = props.unsavedChanges;
  const bandRef = useRef<HTMLElement>(null);
  const bandKind = band?.kind;
  // „Erneut versuchen“ goes away with the red band; whoever pressed it lands on the cross of the green one.
  useEffect(() => {
    if (bandKind === "savedAgain" && document.activeElement === document.body)
      bandRef.current?.querySelector("button")?.focus();
  }, [bandKind]);
  if (!band) return null;
  const { lead, text } = formatUnsavedChangesBandTexts(band, i18n);
  return (
    <section
      ref={bandRef}
      // Found by the gallery and the tests, in either language.
      data-unsaved-changes-band
      aria-label={t({
        comment: "Name of the band that says whether changes were saved",
        message: "Stand des Speicherns",
      })}
    >
      <Note
        tone={BAND_TONES[band.kind]}
        className={styles.unsavedChangesBand}
        actions={
          band.kind === "unsaved" ? (
            <Button size="sm" onClick={retryUnsavedChanges}>
              {t({
                comment: "Button in the band: writes the changes that were not saved into the project file again",
                message: "Erneut versuchen",
              })}
            </Button>
          ) : (
            <IconButton
              icon="close"
              size="sm"
              label={t({ comment: "Button with a cross that closes the green band", message: "Hinweis schließen" })}
              onClick={() => {
                closeSavedAgainBand();
                props.onClosed();
              }}
            />
          )
        }
      >
        <p>
          <strong className={styles.lead}>{lead}</strong> {text}
        </p>
      </Note>
    </section>
  );
}
