import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { FilterChips } from "../../../ui/index.ts";
import { filterDecisionPoints, isOpenDecisionPoint, type DecisionPoint } from "./decisionPoints.ts";
import { DECISION_POINT_FILTERS, type DecisionPointFilter } from "./decisionsTaskSearch.ts";
import styles from "./DecisionPointFilters.module.css";

/** The chip without a filter; no kind of decision point is called so. */
const ALL = "all";

/** The filters in the order of their chips. */
const FILTERS = Object.keys(DECISION_POINT_FILTERS) as DecisionPointFilter[];

/**
 * The row above the list of decision points: the filters as chips, each with its count (“Alle 2”, “Widerspruch 1”,
 * “ohne Uhrzeit 1”, “Entschieden 3”), and at the right end how the list is sorted. Choosing a chip writes `?filter=`
 * into the address; “Alle” takes it out. “unsichere Lage” only stands while there is such a decision point (or it is
 * chosen).
 */
export function DecisionPointFilters(props: {
  decisionPoints: readonly DecisionPoint[];
  filter: DecisionPointFilter | undefined;
}) {
  const { decisionPoints, filter } = props;
  const { i18n, t } = useLingui();
  const navigate = useNavigate();
  const openCount = decisionPoints.filter(isOpenDecisionPoint).length;
  const countDecisionPointsOf = (value: DecisionPointFilter) => filterDecisionPoints(decisionPoints, value).length;
  const shownFilters = FILTERS.filter(
    (candidate) => candidate !== "uncertain" || candidate === filter || countDecisionPointsOf(candidate) > 0,
  );
  const chips: { value: DecisionPointFilter | typeof ALL; label: string }[] = [
    {
      value: ALL,
      label: t({
        comment: "Filter mark above the list of decision points: every open decision point; {openCount}: how many",
        message: `Alle ${openCount}`,
      }),
    },
    ...shownFilters.map((value) => ({
      value,
      label: `${i18n._(DECISION_POINT_FILTERS[value])} ${countDecisionPointsOf(value)}`,
    })),
  ];
  return (
    <div className={styles.decisionPointFilters}>
      <FilterChips<DecisionPointFilter | typeof ALL>
        label={t({
          comment: "Name of the group of filter marks above the list of decision points",
          message: "Punkte zeigen",
        })}
        value={filter ?? ALL}
        chips={chips}
        onChange={(value) =>
          void navigate({
            to: ".",
            search: (previous) => ({ ...previous, filter: value === ALL ? undefined : value }),
            replace: true,
          })
        }
      />
      <span className={styles.order}>
        <Trans comment="At the right end above the list of decision points: how the list is sorted">
          Größter Abstand zuerst
        </Trans>
      </span>
    </div>
  );
}
