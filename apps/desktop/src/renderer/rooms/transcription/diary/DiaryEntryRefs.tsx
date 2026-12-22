/**
 * “Verweist auf” in the typing-up sheet: the context items a diary entry refers to, and the menu that adds one.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { ContextView, DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { usePlatform } from "../../../platform/index.ts";
import { IconButton, MenuButton, MenuItem, MenuSeparator, showToast } from "../../../ui/index.ts";
import { useGetContextName } from "../list/ContextSection.tsx";
import { getContextLabel, getContextSubjectSearch } from "../list/items.ts";
import { ReferenceChip, ReferenceLine } from "./ReferenceLine.tsx";
import type { SerialSaving } from "./useSerialSaving.ts";

/** Properties of `DiaryEntryRefs`. */
export interface DiaryEntryRefsProps {
  sessionView: SessionView;
  diaryEntry: DiaryEntryView;
  /** The sheet's queue of saves: a changed reference waits for the text before it. */
  saving: SerialSaving;
}

/**
 * The line “Verweist auf” below the text of a diary entry: a chip per context item it refers to (“K 2 Lageplan der
 * Stände”; the chip opens the item, its cross removes the reference) and the menu “Verweis auf Kontext” with every
 * context item not referred to yet and, last, “Neuen Kontext schreiben…”, which makes an empty context text, refers
 * to it and offers “Öffnen” in a toast instead of leaving the entry. References the entry keeps to things that are no
 * context right now stay untouched.
 */
export function DiaryEntryRefs(props: DiaryEntryRefsProps) {
  const { t } = useLingui();
  const platform = usePlatform();
  const navigate = useNavigate();
  const { sessionView, diaryEntry, saving } = props;
  const sessionId = sessionView.session.id;
  const getContextName = useGetContextName(sessionView);
  const referredContextItems = sessionView.context.filter((context) => diaryEntry.refs.includes(context.key));
  const otherContextItems = sessionView.context.filter((context) => !diaryEntry.refs.includes(context.key));
  const saveRefs = (refs: string[]) => saving.run(() => platform.setDiaryEntryRefs(diaryEntry.id, refs));
  const openContext = (context: ContextView) =>
    void navigate({
      to: "/session/$sessionId/$room",
      params: { sessionId, room: "transcription" },
      search: getContextSubjectSearch(context),
    });
  const writeNewContext = async () => {
    // Two saves, so the new item is in the cache even if referring to it fails.
    let newContextKey: string | null = null;
    await saving.run(async () => {
      const created = await platform.createContextText(sessionId, { title: "", text: "" });
      newContextKey = created.key;
      return created.sessionView;
    });
    if (newContextKey === null) return;
    const contextKey: string = newContextKey;
    await saving.run(async () => {
      const sessionViewWithRef = await platform.setDiaryEntryRefs(diaryEntry.id, [...diaryEntry.refs, contextKey]);
      const newContext = sessionViewWithRef.context.find((context) => context.key === contextKey);
      if (newContext) showNewContextToast(newContext);
      return sessionViewWithRef;
    });
  };
  const showNewContextToast = (newContext: ContextView) => {
    const contextLabel = getContextLabel(newContext);
    showToast({
      tone: "good",
      text: t({
        comment:
          "Toast after “Neuen Kontext schreiben…” in the typing-up sheet; {contextLabel}: the new context item's short label like K 3",
        message: `${contextLabel} ist angelegt und verwiesen.`,
      }),
      action: {
        label: t({ comment: "Action of the toast after a new context item was made: opens it", message: "Öffnen" }),
        run: () => openContext(newContext),
      },
    });
  };
  return (
    <ReferenceLine
      label={t({
        comment:
          "Label before the context items a diary entry refers to, below its text in the typing-up sheet; followed by chips like “K 2 Lageplan”",
        message: "Verweist auf",
      })}
    >
      {referredContextItems.map((context) => (
        <RefChip
          key={context.key}
          sessionId={sessionId}
          context={context}
          contextName={getContextName(context)}
          onRemove={() => void saveRefs(diaryEntry.refs.filter((ref) => ref !== context.key))}
        />
      ))}
      <MenuButton
        icon="plus"
        variant="ghost"
        size="sm"
        label={t({
          comment:
            "Button with a menu below the text of a diary entry in the typing-up sheet: adds a reference to a context item",
          message: "Verweis auf Kontext",
        })}
      >
        {otherContextItems.map((context) => (
          <MenuItem key={context.key} onSelect={() => void saveRefs([...diaryEntry.refs, context.key])}>
            {getContextLabel(context)} {getContextName(context)}
          </MenuItem>
        ))}
        {otherContextItems.length > 0 && <MenuSeparator />}
        <MenuItem onSelect={() => void writeNewContext()}>
          <Trans comment="Last entry of the menu “Verweis auf Kontext” in the typing-up sheet: makes a new context item that is only a text and refers to it">
            Neuen Kontext schreiben…
          </Trans>
        </MenuItem>
      </MenuButton>
    </ReferenceLine>
  );
}

/** One reference as a chip: the link that opens the context item, and the cross that removes the reference. */
function RefChip(props: { sessionId: string; context: ContextView; contextName: string; onRemove: () => void }) {
  const { t } = useLingui();
  const contextLabel = getContextLabel(props.context);
  return (
    <ReferenceChip
      to="/session/$sessionId/$room"
      params={{ sessionId: props.sessionId, room: "transcription" }}
      search={getContextSubjectSearch(props.context)}
      label={contextLabel}
      name={props.contextName}
      isContext
    >
      <IconButton
        icon="close"
        size="sm"
        variant="ghost"
        label={t({
          comment:
            "Name of the cross on a chip under “Verweist auf” in the typing-up sheet; {contextLabel}: the context item's short label like K 2",
          message: `Verweis auf ${contextLabel} entfernen`,
        })}
        onClick={props.onRemove}
      />
    </ReferenceChip>
  );
}
