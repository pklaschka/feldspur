/**
 * The mark “Gespeichert” of a form that saves by itself (“Projekt und Datensatz”, the dialog “Einsatzdaten”). The same
 * word is announced to screen readers after each save (`SAVED`), so what is seen and what is heard agree.
 */
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Icon, useSettle } from "../ui/index.ts";

/** “Gespeichert”, after a form saved by itself; shown by `SavedMark` and announced. */
export const SAVED = msg({
  comment: "Status after a form saved by itself; shown next to it and announced",
  message: "Gespeichert",
});

/**
 * The word “Gespeichert” with a tick; it settles anew with every save.
 *
 * @param props.count Changes with every save (the time it was sent).
 * @param props.shown Whether the last save has arrived.
 * @param props.className Where the mark sits in its form.
 */
export function SavedMark(props: { count: number; shown: boolean; className?: string }) {
  const { t } = useLingui();
  const element = useSettle<HTMLSpanElement>(props.shown ? props.count : 0);
  return (
    <span
      ref={element}
      className={`flex items-center gap-1 rounded-md px-1.5 text-[13px] text-good ${props.className ?? ""}`}
    >
      {props.shown && (
        <>
          <Icon name="check" className="size-3.5" />
          {t(SAVED)}
        </>
      )}
    </span>
  );
}
