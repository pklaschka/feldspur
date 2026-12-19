/**
 * Toast (= „Hinweis mit Rückgängig“): the place at the lower edge where a message appears after an action, with one
 * way to take the action back. Built on the platform (Modern Web Guidance, “persistent-toast-notifications”): one
 * `popover="manual"` as a named region, always the same place; every message is announced through `announce`.
 *
 * Only for what may be missed, because a message goes after a while. What a person needs in order to go on is a
 * `Note` in the page or a `Dialog`. While a dialog is open, messages wait: the page behind it is out of reach.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { announce } from "./announce.ts";
import { Icon } from "./Icon.tsx";
import { getCurrentToasts, dismissToast, subscribeToasts, type ToastEntry } from "./toasts.ts";
import styles from "./Toast.module.css";

/** How long a message stays when nobody touches it. Long enough to read a sentence and reach for “Rückgängig”. */
const STAY_MS = 8000;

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

function ToastCard({ toast, onClose }: { toast: ToastEntry; onClose: () => void }) {
  const { t } = useLingui();
  const textId = useId();
  // Pointer or focus on the message: it stays as long as someone is with it.
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || toast.persistent) return;
    const timer = setTimeout(() => dismissToast(toast.id), STAY_MS);
    return () => clearTimeout(timer);
  }, [held, toast.id, toast.persistent]);

  return (
    <div
      data-toast={toast.id}
      className={styles.toast}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span id={textId} className={styles.text}>
        {toast.lead && <strong className={styles.lead}>{toast.lead}</strong>}
        {toast.lead && toast.text ? " " : null}
        {toast.text}
      </span>
      {toast.action && (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            toast.action?.run();
            onClose();
          }}
        >
          {toast.action.label}
        </button>
      )}
      {toast.secondary && (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            toast.secondary?.run();
            onClose();
          }}
        >
          {toast.secondary.label}
        </button>
      )}
      <button
        type="button"
        className={styles.close}
        aria-label={t({ comment: "Button with a cross on a short message", message: "Meldung schließen" })}
        // With several messages open, says which one this cross closes.
        aria-describedby={textId}
        onClick={onClose}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
