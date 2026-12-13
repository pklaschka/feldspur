import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { SourceRow } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { playback } from "../../platform/index.ts";
import { Button, MenuButton, MenuItem, MenuSeparator, showToast } from "../../ui/index.ts";
import { isRecording } from "./anchorPoints.ts";
import { getTranscribeTarget } from "./open.ts";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./FileActions.module.css";

/**
 * What can be done with the file in the sidebar, under its picture: “Mitschreiben” opens a recording in
 * “Transkription” at the point under the playhead (as a double click on the axis does), and “⋯” leads to the file
 * in “Material” or takes it out of the session. Taking out does not ask first; it can be undone.
 */
export function FileActions({ row, sessionId }: { row: SourceRow; sessionId: string }) {
  const { t, i18n } = useLingui();
  const navigate = useNavigate();
  const sessionChangeMutation = useSessionChange(sessionId);
  const { label } = row;
  const transcribe = () => {
    const { room, search } = getTranscribeTarget(row, playback.get().positionPlainDateTimeMs);
    void navigate({ to: "/session/$sessionId/$room", params: { sessionId, room }, search });
  };
  const showInMaterial = () =>
    void navigate({
      to: "/session/$sessionId/$room",
      params: { sessionId, room: "material" },
      search: { source: row.id },
    });
  const removeFromSession = () =>
    sessionChangeMutation.mutate((platform) => platform.removeSource(row.id), {
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  return (
    <div className={styles.fileActions}>
      {isRecording(row) && (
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
