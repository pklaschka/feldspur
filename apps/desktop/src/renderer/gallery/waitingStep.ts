/**
 * Names on the page's root element the selector of the step of a gallery state that waits for its element
 * (`showAfterSteps`); gone once every step is taken. `test/gallery.a11y.ts` waits for it to go and reports a step whose
 * element never came, so a selector that names words of the UI (which differ in English) cannot slip through.
 */
export const WAITING_STEP_ATTRIBUTE = "data-gallery-waiting-step";
