/**
 * Toast (= „Hinweis mit Rückgängig“): the place at the upper edge of the page where a message appears after an
 * action, with an icon that says what it tells and one way to take the action back. Built on the platform (Modern Web
 * Guidance, “persistent-toast-notifications”): one `popover="manual"` as a named region, always the same place; every
 * message is announced through `announce`.
 *
 * Only for what may be missed, because a message goes after a while. What a person needs in order to go on is a
 * `Note` in the page or a `Dialog`. While a dialog is open, messages wait: the page behind it is out of reach.
 *
 * Every message carries a cross that closes it, although the design shows none (screens `einsatz-geloescht`,
 * `zeitachse-uebernommen`): a message stays while focus is in it, and some stay until closed (`persistent`, such as why
 * a project opened from outside did not open). Someone who reaches it with the keyboard (Ctrl+Shift+M, `focusToasts`)
 * must be able to close it there, and a message without “Rückgängig” has no other button to land on.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { announce } from "./announce.ts";
import { Icon } from "./Icon.tsx";
import { getCurrentToasts, dismissToast, subscribeToasts, TOAST_TONE_ICONS, type ToastEntry } from "./toasts.ts";
import styles from "./Toast.module.css";

/** How long a message stays when nobody touches it. Long enough to read a sentence and reach for “Rückgängig”. */
const STAY_DURATION_MS = toMilliseconds({ seconds: 8 });

/** Whether a dialog is open, so messages hold back. A dialog tells of opening and closing with `toggle`. */
function subscribeDialogs(listener: () => void): () => void {
  document.addEventListener("toggle", listener, true);
  document.addEventListener("close", listener, true);
  return () => {
    document.removeEventListener("toggle", listener, true);
    document.removeEventListener("close", listener, true);
  };
}
/** What is shown while a dialog is open; one list, so its identity does not change between renders. */
const NONE: readonly ToastEntry[] = [];
const isDialogOpen = () => document.querySelector("dialog[open]") !== null;

/**
 * Moves focus into the messages, to the first button of the newest one, so a keyboard or screen reader user reaches
 * “Rückgängig” without tabbing through the page. Closing the message returns focus to where it came from.
 *
 * @returns Whether there was a message to go to.
 */
export function focusToasts(): boolean {
  const newest = [...document.querySelectorAll<HTMLElement>("[data-toast]")].at(-1);
  const target = newest?.querySelector("button");
  target?.focus();
  return target !== null && target !== undefined;
}

/** The place for messages. Mounted once, at the end of the app. */
export function ToastRegion() {
  const { t } = useLingui();
  const listed = useSyncExternalStore(subscribeToasts, getCurrentToasts);
  const waiting = useSyncExternalStore(subscribeDialogs, isDialogOpen);
  const toasts = waiting ? NONE : listed;
  const region = useRef<HTMLDivElement>(null);
  const announced = useRef(new Set<number>());
  // Where focus was before it came into the region; it goes back there when the last message is closed.
  const cameFrom = useRef<HTMLElement>(null);
  const actionHint = t({
    comment: "Screen reader: appended to a message that offers a button, such as “Rückgängig”",
    message: "Aktion verfügbar",
  });

  // Syncs the popover and the live region with the messages: shown while there are any, each read out once.
  useEffect(() => {
    const element = region.current;
    if (!element) return;
    const isOpen = element.matches(":popover-open");
    if (toasts.length && !isOpen) element.showPopover();
    if (!toasts.length && isOpen) element.hidePopover();
    for (const toast of toasts) {
      if (announced.current.has(toast.id)) continue;
      announced.current.add(toast.id);
      // Only the sentence, not the names of the buttons.
      const sentences = [toast.lead, toast.text].filter(Boolean).join(" ");
      announce(toast.action || toast.secondary ? `${sentences} ${actionHint}` : sentences);
    }
  }, [toasts, actionHint]);

  /** Closed by its own button: focus moves to the next message or back to where it came from. */
  const closeFromInside = (id: number) => {
    const others = [...(region.current?.querySelectorAll<HTMLElement>(`[data-toast]:not([data-toast="${id}"])`) ?? [])];
    (others.at(-1)?.querySelector("button") ?? cameFrom.current)?.focus();
    dismissToast(id);
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- only notes where the focus came from, to return it there when the last message goes
    <div
      ref={region}
      role="region"
      aria-label={t({ comment: "Name of the area in which short messages appear", message: "Meldungen" })}
      popover="manual"
      className={styles.region}
      onFocus={(event) => {
        const from = event.relatedTarget;
        if (from instanceof HTMLElement && !event.currentTarget.contains(from)) cameFrom.current = from;
      }}
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onClose={() => closeFromInside(toast.id)} />
      ))}
    </div>
  );
}

/** One message: icon, sentence, its buttons and the cross that closes it (see the head of this file for why). */
function ToastCard({ toast, onClose }: { toast: ToastEntry; onClose: () => void }) {
  const { t } = useLingui();
  const textId = useId();
  const tone = toast.tone ?? "good";
  // Pointer or focus on the message: it stays as long as someone is with it.
  const [held, setHeld] = useState(false);
  // Syncs a timer with the message: it closes by itself unless someone is with it.
  useEffect(() => {
    if (held || toast.persistent) return;
    const timer = setTimeout(() => dismissToast(toast.id), STAY_DURATION_MS);
    return () => clearTimeout(timer);
  }, [held, toast.id, toast.persistent]);

  return (
    <div
      data-toast={toast.id}
      data-tone={tone}
      className={styles.toast}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <Icon iconName={TOAST_TONE_ICONS[tone]} />
      <span id={textId} className={styles.text}>
        {toast.lead && <strong className={styles.lead}>{toast.lead}</strong>}
        {toast.lead && toast.text ? " " : null}
        {toast.text}
      </span>
      {[toast.action, toast.secondary].map(
        (action) =>
          action && (
            <button
              key={action.label}
              type="button"
              className={styles.action}
              onClick={() => {
                action.run();
                onClose();
              }}
            >
              {action.label}
            </button>
          ),
      )}
      <button
        type="button"
        className={styles.close}
        aria-label={t({ comment: "Button with a cross on a short message", message: "Meldung schließen" })}
        // With several messages open, says which one this cross closes.
        aria-describedby={textId}
        onClick={onClose}
      >
        <Icon iconName="close" />
      </button>
    </div>
  );
}
