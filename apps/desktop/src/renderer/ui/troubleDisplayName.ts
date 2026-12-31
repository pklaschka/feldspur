/**
 * An easter egg for whoever looks into the developer tools on Halloween: the components named “…Trouble” show up
 * there under a line of the witches in Macbeth (“Double, double toil and trouble”, act 4, scene 1). Only React's
 * `displayName` changes, which the developer tools and React's own messages read; the functions keep their names, and
 * nothing in the UI differs.
 */
import type { FunctionComponent } from "react";

/** The name the developer tools show for a “…Trouble” component on Halloween. */
const HALLOWEEN_TROUBLE_DISPLAY_NAME = "DoubleDoubleToilAndTrouble";
/** Halloween in the calendar: October 31. */
const HALLOWEEN_MONTH = 10;
const HALLOWEEN_DAY_OF_MONTH = 31;

/**
 * Gives a “…Trouble” component its Halloween name for the developer tools, on October 31 only. Called once per
 * component where its module is loaded, so an app that stays open over midnight keeps the name it started with.
 *
 * @param today The date that counts; the computer's own by default.
 */
export function setTroubleDisplayNameOnHalloween<Props>(
  troubleComponent: FunctionComponent<Props>,
  today: Temporal.PlainDate = Temporal.Now.plainDateISO(),
): void {
  if (today.month !== HALLOWEEN_MONTH || today.day !== HALLOWEEN_DAY_OF_MONTH) return;
  troubleComponent.displayName = HALLOWEEN_TROUBLE_DISPLAY_NAME;
}
