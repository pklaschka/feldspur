/**
 * “Verweist auf” in the diary transcription sheet: the context items a diary entry refers to, and the menu that adds
 * one.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { ContextView, DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { IconButton, MenuButton, MenuItem, MenuSeparator } from "../../../ui/index.ts";
import { useGetContextNameFunction } from "../list/ContextSection.tsx";
import { getContextLabel, getContextSubjectSearch } from "../subject/subject.ts";
import { ReferenceChip, ReferenceLine } from "./ReferenceLine.tsx";
import { useDiaryEntryRefChanges } from "./useDiaryEntryRefChanges.ts";
import type { SessionSaveQueue } from "./diaryEntryText/useSessionSaveQueue.ts";

/** Properties of `DiaryEntryRefs`. */
export interface DiaryEntryRefsProps {
  sessionView: SessionView;
  diaryEntry: DiaryEntryView;
  /** The sheet's queue of saves: a changed reference waits for the text before it. */
  saveQueue: SessionSaveQueue;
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
  const { sessionView, diaryEntry } = props;
  const sessionId = sessionView.session.id;
  const getContextName = useGetContextNameFunction(sessionView);
  const { addRef, removeRef, writeNewContext } = useDiaryEntryRefChanges(sessionId, diaryEntry, props.saveQueue);
  const referredContextItems = sessionView.context.filter((context) => diaryEntry.refs.includes(context.key));
  const otherContextItems = sessionView.context.filter((context) => !diaryEntry.refs.includes(context.key));
  return (
    <ReferenceLine
      label={t({
        comment:
          "Label before the context items a diary entry refers to, below its text in the diary transcription sheet; followed by chips like “K 2 Lageplan”",
        message: "Verweist auf",
      })}
    >
      {referredContextItems.map((context) => (
        <RefChip
          key={context.key}
          sessionId={sessionId}
          context={context}
          contextName={getContextName(context)}
          onRemove={() => removeRef(context.key)}
        />
      ))}
      <MenuButton
        icon="plus"
        variant="ghost"
        size="sm"
        label={t({
          comment:
            "Button with a menu below the text of a diary entry in the diary transcription sheet: adds a reference to a context item",
          message: "Verweis auf Kontext",
        })}
      >
        {otherContextItems.map((context) => (
          <MenuItem key={context.key} onSelect={() => addRef(context.key)}>
            {getContextLabel(context)} {getContextName(context)}
          </MenuItem>
        ))}
        {otherContextItems.length > 0 && <MenuSeparator />}
        <MenuItem onSelect={writeNewContext}>
          <Trans comment="Last entry of the menu “Verweis auf Kontext” in the diary transcription sheet: makes a new context item that is only a text and refers to it">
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
      sessionId={props.sessionId}
      subjectSearch={getContextSubjectSearch(props.context)}
      label={contextLabel}
      subjectName={props.contextName}
    >
      <IconButton
        icon="close"
        size="sm"
        variant="ghost"
        label={t({
          comment:
            "Name of the cross on a chip under “Verweist auf” in the diary transcription sheet; {contextLabel}: the context item's short label like K 2",
          message: `Verweis auf ${contextLabel} entfernen`,
        })}
        onClick={props.onRemove}
      />
    </ReferenceChip>
  );
}
