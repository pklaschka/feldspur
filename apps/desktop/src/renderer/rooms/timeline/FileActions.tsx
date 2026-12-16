import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { SourceView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { playback } from "../../platform/index.ts";
import { Button, MenuButton, MenuItem, MenuSeparator, showToast } from "../../ui/index.ts";
import { isRecording } from "./anchorPoints.ts";
import { getTranscriptionOpenTarget } from "./open.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./FileActions.module.css";

/** Properties of `FileActions`. */
export interface FileActionsProps {
  source: SourceView;
  sessionId: string;
  /** Called once the file is out of the session: the sidebar closes and the focus needs a new place. */
  onRemoved: () => void;
}

/**
 * What can be done with the file in the sidebar, under its picture: “Mitschreiben” opens a recording in
 * “Transkription” at the point under the playhead (as a double click on the axis does), and “⋯” leads to the file
 * in “Material” or takes it out of the session. Taking out does not ask first; it can be undone. Should it fail,
 * the sidebar stays and a message says why.
 */
export function FileActions({ source, sessionId, onRemoved }: FileActionsProps) {
  const { t, i18n } = useLingui();
  const navigate = useNavigate();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const { label } = source;
  const transcribe = () => {
    const { room, search } = getTranscriptionOpenTarget(source, playback.get().positionPlainDateTimeMs);
    void navigate({ to: "/session/$sessionId/$room", params: { sessionId, room }, search });
  };
  const showInMaterial = () =>
    void navigate({
      to: "/session/$sessionId/$room",
      params: { sessionId, room: "material" },
      search: { source: source.id },
    });
  const removeFromSession = () => {
    // A second choice while the first runs would take out a file that is about to be gone, and fail.
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate((platform) => platform.removeSource(source.id), {
      onSuccess: onRemoved,
      onError: (error) => showToast({ tone: "bad", text: formatErrorLine(error, i18n) }),
    });
  };
  return (
    <div className={styles.fileActions}>
      {isRecording(source) && (
        <Button variant="primary" size="sm" icon="pen" onClick={transcribe}>
          <Trans comment="Button in the sidebar of a recording on the time axis: opens it in the room “Transkription”">
            Mitschreiben
          </Trans>
        </Button>
      )}
      <MenuButton
        iconOnly
        variant="ghost"
        size="sm"
        align="end"
        label={t({
          comment: "Name of the button with three dots in the sidebar of a file; {label}: the file's short label",
          message: `Mehr zu ${label}`,
        })}
      >
        {/* lingui-set comment="Entry in the menu “⋯” in the sidebar of a file on the time axis" */}
        <MenuItem onSelect={showInMaterial}>{t`Im Material zeigen`}</MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={removeFromSession}>{t`Aus dem Einsatz nehmen`}</MenuItem>
        {/* lingui-reset */}
      </MenuButton>
    </div>
  );
}
