/** The dash where a value is missing (`NoValue`). */
import type { ReactNode } from "react";

/**
 * A dash where there is no value to show, such as in a cell of a table. The dash is for the eye only: screen readers
 * skip it or read out its name, neither of which says that something is missing, so they get `children` instead.
 *
 * @param props.children What the dash means here, in words (“Abweichung unbekannt”).
 */
export function NoValue(props: { children: ReactNode }) {
  return (
    <>
      <span aria-hidden="true">–</span>
      <span data-visually-hidden>{props.children}</span>
    </>
  );
}
