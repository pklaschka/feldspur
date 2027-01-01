import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api/index.ts";
import { Badge, type BadgeTone, Icon, LinkButton } from "../../../ui/index.ts";
import styles from "./OriginalState.module.css";
import { needsRelink } from "../model/index.ts";
import { useRelink } from "./relink.ts";

/**
 * The state of an original, in words, and whether that is worth a badge. The quick check knows no more than this; the
 * full check with checksums is the button “Originale prüfen”.
 */
const ORIGINAL_STATE = {
  // lingui-set comment="Column “Original” of the files' table: how the original file stands"
  /** There, and size and checksum are those from collecting. */
  ok: { text: msg`unverändert`, tone: undefined },
  /** There with the right size; the checksum has not been computed again. */
  unchecked: { text: msg`da, noch nicht geprüft`, tone: undefined },
  /** There, but no longer the file that was collected. */
  changed: { text: msg`verändert`, tone: "warn" },
  /** Not at its place; often only the disk is not attached. */
  missing: { text: msg`fehlt`, tone: "bad" },
  /** At its place, but Feldspur may not read it. */
  unreadable: { text: msg`nicht lesbar`, tone: "bad" },
  // lingui-reset
} as const satisfies Record<SourceView["file"], { text: MessageDescriptor; tone: BadgeTone | undefined }>;

/**
 * The state of a file's original (“unverändert”, “fehlt”), as a badge when that needs a look, and then with the link
 * that chooses the file: the column “Original” of the files' table and the file's details. In a narrow table the badge
 * is shown alone.
 */
export function OriginalState(props: { source: SourceView; sessionId: string }) {
  const { i18n } = useLingui();
  const { file } = props.source;
  const originalState = ORIGINAL_STATE[file];
  if (needsRelink(props.source)) {
    return (
      <RelinkableState
        source={props.source}
        sessionId={props.sessionId}
        stateText={i18n._(originalState.text)}
        stateTone={originalState.tone}
      />
    );
  }
  if (originalState.tone) return <Badge tone={originalState.tone}>{i18n._(originalState.text)}</Badge>;
  return (
    <p className={styles.originalState}>
      {file === "ok" && <Icon name="check" />}
      {i18n._(originalState.text)}
    </p>
  );
}

/**
 * The state of an original that is not at its place, and beside it the way to choose the file. Only such rows draw it,
 * so only they carry the call.
 */
function RelinkableState(props: {
  source: SourceView;
  sessionId: string;
  stateText: string;
  stateTone: BadgeTone | undefined;
}) {
  const { t } = useLingui();
  const { relink, isPending } = useRelink(props.sessionId);
  const fileLabel = props.source.label;
  return (
    <span className={styles.relinkableState}>
      <Badge tone={props.stateTone}>{props.stateText}</Badge>
      <LinkButton
        disabled={isPending}
        onClick={() => relink(props.source)}
        aria-label={t({
          comment:
            "Name of the link “Datei wählen…” for screen readers; {fileLabel}: the file's short label. Keep the link's text in it",
          message: `${fileLabel}: Datei wählen…`,
        })}
      >
        <Trans comment="Link beside the state of an original that is missing or changed: choose the file in the system's dialog">
          Datei wählen…
        </Trans>
      </LinkButton>
    </span>
  );
}
