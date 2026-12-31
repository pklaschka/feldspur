import { useLingui } from "@lingui/react/macro";
import type { KeyboardEvent } from "react";
import { useCommand, useCommandInfo } from "../../../commands/index.ts";
import { Icon, TextInput } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { focusByAttribute, TRANSCRIPT_SEARCH_FIELD_ATTRIBUTE } from "../textFields/focusTargets.ts";
import { transcription } from "../store.ts";
import { LIST_ROW_ATTRIBUTE } from "./ListRowLink.tsx";
import styles from "./TranscriptSearchField.module.css";

/**
 * The field “Im Transkript suchen” above the list on the left of the room “Transkription”. What is typed lives in the
 * room's store, so the hits stay while one goes through them. Mod + F leads into the field (it attaches the command
 * `focusSearch`), Esc in it empties it (and only then reaches the line being edited), ↓ goes on into the rows below.
 */
export function TranscriptSearchField() {
  const { i18n } = useLingui();
  const transcriptSearchQuery = transcription.useValue((state) => state.transcriptSearchQuery);
  useCommand(TRANSCRIPTION_COMMANDS.focusSearch, () => focusByAttribute(TRANSCRIPT_SEARCH_FIELD_ATTRIBUTE));
  const commandInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.focusSearch);
  const label = i18n._(TRANSCRIPTION_COMMANDS.focusSearch.label);
  const handleKeys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" && transcriptSearchQuery !== "") {
      // One press does one thing: it empties the search and does not also finish the line being edited.
      event.stopPropagation();
      event.preventDefault();
      transcription.send({ type: "setTranscriptSearchQuery", transcriptSearchQuery: "" });
    }
    if (event.key === "ArrowDown" && !event.altKey) {
      const firstRow = event.currentTarget.closest("nav")?.querySelector<HTMLElement>(`[${LIST_ROW_ATTRIBUTE}]`);
      if (!firstRow) return;
      event.preventDefault();
      firstRow.focus();
    }
  };
  return (
    <div className={styles.transcriptSearchField}>
      <Icon name="search" className={styles.icon} />
      <TextInput
        type="search"
        className={styles.input}
        {...{ [TRANSCRIPT_SEARCH_FIELD_ATTRIBUTE]: "" }}
        aria-label={label}
        aria-keyshortcuts={commandInfo.ariaKeys}
        placeholder={label}
        value={transcriptSearchQuery}
        onChange={(event) =>
          transcription.send({ type: "setTranscriptSearchQuery", transcriptSearchQuery: event.target.value })
        }
        onKeyDown={handleKeys}
      />
    </div>
  );
}
