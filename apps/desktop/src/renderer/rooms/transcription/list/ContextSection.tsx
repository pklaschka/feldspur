import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef } from "react";
import type { ContextView, SessionView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { setSessionView, usePlatform } from "../../../platform/index.ts";
import { getSharedTooltipProps, Icon, LinkButton, toCSSVars } from "../../../ui/index.ts";
import type { TranscriptionSubject } from "../subject/subject.ts";
import { getContextLabel, getContextSubjectSearch, isOpenContext } from "../subject/subject.ts";
import { useShowSubjectFunction } from "../subject/useShowSubjectFunction.ts";
import { SourceKindMark } from "./SourceKindMark.tsx";
import { ListRowLink } from "./ListRowLink.tsx";
import { ListSectionHeader } from "./ListSectionHeader.tsx";
import { CONTEXT_KEY_ATTRIBUTE, useContextDrag } from "./useContextDrag.ts";
import { useContextOrder } from "./useContextOrder.ts";
import styles from "./ContextSection.module.css";

/** The prefix of a context item's key that is a diary entry (`ContextView.key`, stored that way). */
const DIARY_ENTRY_CONTEXT_KEY_PREFIX = "entry:";

/**
 * The section “Kontext” of the list on the left of the room “Transkription”: the context items in the order of the
 * session transcript (“K 1 Zwischenstand”, “K 2 Lageplan”), each a link that opens it, with a handle at its right end
 * to drag it to another place (Alt + ↑/↓ on the focused row does the same); “Nach Seite ordnen” in the heading from
 * two items on; and below the rows “Kontext schreiben, ohne Scan”, which makes an empty item and opens it.
 *
 * @param props.subject What the room shows, to mark the open item.
 */
export function ContextSection(props: { sessionView: SessionView; subject: TranscriptionSubject }) {
  const { t } = useLingui();
  const headingId = useId();
  const sessionId = props.sessionView.session.id;
  const contextItems = props.sessionView.context;
  const getContextName = useGetContextNameFunction(props.sessionView);
  const { moveContextTo, sortContextByPage, sessionChangeMutation } = useContextOrder(
    sessionId,
    contextItems,
    getContextName,
  );
  return (
    <section className={styles.contextSection} aria-labelledby={headingId}>
      <ListSectionHeader
        id={headingId}
        title={t({ comment: "Heading in the list of the room “Transkription”", message: "Kontext" })}
      >
        {contextItems.length > 1 && (
          <LinkButton onClick={sortContextByPage}>
            <Trans comment="Link above the context items in the list of the room “Transkription”: sorts them once by the page of the diary they lie on">
              Nach Seite ordnen
            </Trans>
          </LinkButton>
        )}
      </ListSectionHeader>
      {contextItems.length === 0 && (
        <p className={styles.emptyNote}>
          <Trans comment="List of the room “Transkription”, section “Kontext”, while the session has no context item">
            Noch kein Kontext.
          </Trans>
        </p>
      )}
      <ContextRows
        sessionId={sessionId}
        contextItems={contextItems}
        subject={props.subject}
        getContextName={getContextName}
        onMove={moveContextTo}
      />
      <NewContextTextLink sessionId={sessionId} />
      {sessionChangeMutation.error !== null && <ErrorNote error={sessionChangeMutation.error} />}
    </section>
  );
}

/** How a context item is called in its row: its title, for a file without one its file name, else “ohne Titel”. */
export function useGetContextNameFunction(sessionView: SessionView): (context: ContextView) => string {
  const { t } = useLingui();
  return (context) =>
    context.title ||
    sessionView.sources.find((source) => source.id === context.sourceId)?.fileName ||
    t({
      comment: "Name of a context item without a title in the list of the room “Transkription”",
      message: "ohne Titel",
    });
}

/**
 * The rows of the context items, each a link with a handle at its right end (from two items on), and, while a row is
 * dragged by its handle, the line that shows where it would land.
 *
 * @param props.onMove Called on a drop that changes the order, with the item's key and its new position (1 … n).
 */
function ContextRows(props: {
  sessionId: string;
  contextItems: readonly ContextView[];
  subject: TranscriptionSubject;
  getContextName: (context: ContextView) => string;
  onMove: (contextKey: string, contextPosition: number) => void;
}) {
  const { t } = useLingui();
  const dragHintId = useId();
  const rowsRef = useRef<HTMLDivElement>(null);
  const { contextItems } = props;
  const { getHandleProps, draggedContextKey, dropMarkerTop } = useContextDrag(
    rowsRef,
    contextItems.map((context) => context.key),
    props.onMove,
  );
  const canReorder = contextItems.length > 1;
  const dragHint = t({
    comment:
      "Tooltip of the handle at a context item in the list of the room “Transkription”, also read out for its row",
    message: "Ziehen oder Alt + Pfeil: Reihenfolge ändern",
  });
  return (
    <div ref={rowsRef} className={styles.rows} data-dragging={draggedContextKey !== null || undefined}>
      {contextItems.map((context) => (
        <div
          key={context.key}
          className={styles.row}
          {...{ [CONTEXT_KEY_ATTRIBUTE]: context.key }}
          data-dragged={context.key === draggedContextKey || undefined}
        >
          <ListRowLink
            to="/session/$sessionId/$room"
            params={{ sessionId: props.sessionId, room: "transcription" }}
            search={getContextSubjectSearch(context)}
            isOpen={isOpenContext(context, props.subject)}
            className={canReorder ? styles.link : undefined}
            aria-describedby={canReorder ? dragHintId : undefined}
          >
            <SourceKindMark sourceKind="other" />
            <b className={styles.label}>{getContextLabel(context)}</b>
            <span className={styles.name}>{props.getContextName(context)}</span>
          </ListRowLink>
          {canReorder && (
            <span className={styles.handle} {...getSharedTooltipProps(dragHint)} {...getHandleProps(context.key)}>
              <Icon name="grip" />
            </span>
          )}
        </div>
      ))}
      {dropMarkerTop !== null && (
        <div className={styles.dropMarker} style={toCSSVars({ "drop-marker-top": `${dropMarkerTop}px` })} />
      )}
      <p id={dragHintId} hidden>
        {dragHint}
      </p>
    </div>
  );
}

/**
 * “+ Kontext schreiben, ohne Scan” below the context items: makes a context item of title and text only, empty at
 * first, and opens it in the diary transcription sheet. If that fails, the error stands below the link.
 */
function NewContextTextLink(props: { sessionId: string }) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showSubject = useShowSubjectFunction(props.sessionId);
  const createMutation = useMutation({
    mutationFn: () => platform.createContextText(props.sessionId, { title: "", text: "" }),
    onSuccess: ({ sessionView, key }) => {
      setSessionView(queryClient, props.sessionId, sessionView);
      showSubject({ diaryEntry: key.slice(DIARY_ENTRY_CONTEXT_KEY_PREFIX.length) });
    },
  });
  return (
    <>
      <LinkButton
        className={styles.newContextText}
        disabled={createMutation.isPending}
        onClick={() => createMutation.mutate()}
      >
        <Icon name="plus" />
        <Trans comment="Link below the context items in the list of the room “Transkription”: makes a new context item that is only a title and a text, without a scan, and opens it">
          Kontext schreiben, ohne Scan
        </Trans>
      </LinkButton>
      {createMutation.error !== null && <ErrorNote error={createMutation.error} />}
    </>
  );
}
