/**
 * The decision points of the task “Zu entscheiden”
 * (`apps/desktop/src/renderer/rooms/timeline/model/decisions/decisionPoints.ts`): what counts as a decision point, in which
 * order, what the tab counts and where “Nächster Punkt” leads.
 */
import { describe, expect, it } from "vite-plus/test";
import type { SessionView, SourceView } from "../../../../src/shared/api/index.ts";
import { SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  createSourceView,
  getSessionPlainDateTimeMs,
} from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import {
  countDecidedDecisionPoints,
  countOpenDecisionPoints,
  filterDecisionPoints,
  findAdjacentOpenDecisionPoint,
  findDecisionPointOfFile,
  findFirstOpenDecisionPoint,
  getDecisionPoints,
  getOpenDecisionPointIdsAfter,
} from "../../../../src/renderer/rooms/timeline/model/decisions/decisionPoints.ts";

const PHONE = { deviceId: "phone", deviceLabel: "Handy Testperson A" };

describe("decision points of “Zu entscheiden”", () => {
  it("finds in the sample session the contradiction of V-03, the photo without a time and the photos that wait for their clock", () => {
    // Given: the photos of the unsynced camera have uncertain places, as the main process marks them
    const sessionView = createView(
      SESSION_VIEW.sources.map((source) =>
        source.deviceId === "camera" && source.startPlainDateTimeMs !== null
          ? { ...source, placementStatus: "check" }
          : source,
      ),
    );

    // Then
    expect(getSummary(sessionView)).toEqual(["conflict:v3", "untimed:f14", "waitsForClock:camera"]);
    const waiting = getDecisionPoints(sessionView).find((decisionPoint) => decisionPoint.kind === "waitsForClock")!;
    expect(waiting.kind === "waitsForClock" && waiting.sources).toHaveLength(8);
    // And: what waits for a clock is counted by “Uhren”, not here
    expect(countOpenDecisionPoints(sessionView)).toBe(2);
  });

  it("puts the largest distance first, whatever its sign", () => {
    const sessionView = createView([
      createConflictVideo(1, 60_000),
      createConflictVideo(2, -448_000),
      createConflictVideo(3, 120_000),
    ]);
    expect(getSummary(sessionView)).toEqual(["conflict:c2", "conflict:c3", "conflict:c1"]);
  });

  it("counts similar contradictions of one device as one decision point that opens its first file", () => {
    // Given: 40 videos of the phone with the same contradiction, and one of its own
    const groupVideos = Array.from({ length: 40 }, (_, index) => createConflictVideo(index + 1, 7_200_000));
    const sessionView = createView([...groupVideos, createConflictVideo(50, 30_000)], {
      conflictGroups: [
        {
          key: "phone:metadata:filename",
          deviceId: "phone",
          deviceLabel: "Handy Testperson A",
          placementBasisKind: "metadata",
          otherEvidenceKind: "filename",
          sourceIds: groupVideos.map((video) => video.id),
          differenceMs: 7_200_000,
          severity: "strong",
          cause: "hours",
        },
      ],
    });

    // Then
    expect(getSummary(sessionView)).toEqual(["conflict:c1", "conflict:c50"]);
    expect(countOpenDecisionPoints(sessionView)).toBe(2);
    const groupDecisionPoint = getDecisionPoints(sessionView)[0]!;
    expect(groupDecisionPoint.kind === "conflict" && groupDecisionPoint.sources).toHaveLength(40);
    // And: any file of the group leads to the group's decision point
    expect(findDecisionPointOfFile(getDecisionPoints(sessionView), "c17")?.id).toBe("c1");
  });

  it("keeps a group whose files are decided but one as a single decision point of that file", () => {
    const videos = [
      createConflictVideo(1, 7_200_000, {
        placementStatus: "ok",
        conflict: { state: "decided", severity: "strong", worstDifferenceMs: 7_200_000, count: 1, staleBecause: [] },
        decision: createDecision("2026-09-15T10:00:00"),
      }),
      createConflictVideo(2, 7_200_000),
    ];
    const sessionView = createView(videos, {
      conflictGroups: [
        {
          key: "g",
          deviceId: "phone",
          deviceLabel: "Handy Testperson A",
          placementBasisKind: "metadata",
          otherEvidenceKind: "filename",
          sourceIds: ["c1", "c2"],
          differenceMs: 7_200_000,
          severity: "strong",
          cause: null,
        },
      ],
    });
    const decisionPoints = getDecisionPoints(sessionView);
    expect(getSummary(sessionView)).toEqual(["conflict:c2", "decided:c1"]);
    const first = decisionPoints[0];
    expect(first?.kind === "conflict" && first.group).toBeNull();
  });

  it.each`
    scenario                                 | given                                                                                                                                                                                    | expected
    ${"an uncertain place no clock settles"} | ${{ placementStatus: "check", placementClock: "reference" }}                                                                                                                             | ${["uncertain:x"]}
    ${"a certain place"}                     | ${{ placementStatus: "ok" }}                                                                                                                                                             | ${[]}
    ${"a scan of the diary without a time"}  | ${{ sourceKind: "diary", placementStatus: "unplaced", startPlainDateTimeMs: null }}                                                                                                      | ${[]}
    ${"a further image of a page"}           | ${{ placementStatus: "check", mainImageId: "t1" }}                                                                                                                                       | ${[]}
    ${"a contradiction to check again"}      | ${{ placementStatus: "check", conflict: { state: "stale", severity: "clear", worstDifferenceMs: 90_000, count: 1, staleBecause: [] }, decision: createDecision("2026-09-15T10:00:00") }} | ${["conflict:x"]}
    ${"a confirmed place"}                   | ${{ placementStatus: "ok", decision: createDecision("2026-09-15T10:00:00") }}                                                                                                            | ${["decided:x"]}
    ${"a file kept as context"}              | ${{ placementStatus: "context", startPlainDateTimeMs: null }}                                                                                                                            | ${[]}
  `("$scenario gives $expected", ({ given, expected }) => {
    const source = createSourceView({
      id: "x",
      label: "F-001",
      sourceKind: "photo",
      fileName: "x.jpg",
      startPlainDateTimeMs: getSessionPlainDateTimeMs(11, 0),
      ...given,
    });
    expect(getSummary(createView([source]))).toEqual(expected);
  });

  it("shows under each filter its kind, under “Alle” everything not decided, and counts decisions apart", () => {
    const sessionView = createView([
      createConflictVideo(1, 60_000),
      createSourceView({ id: "u", label: "F-002", sourceKind: "photo", fileName: "u.jpg" }),
      createSourceView({
        id: "d",
        label: "F-003",
        sourceKind: "photo",
        fileName: "d.jpg",
        startPlainDateTimeMs: getSessionPlainDateTimeMs(11, 30),
        decision: createDecision("2026-09-15T10:00:00"),
      }),
    ]);
    const decisionPoints = getDecisionPoints(sessionView);
    const getIds = (filter: Parameters<typeof filterDecisionPoints>[1]) =>
      filterDecisionPoints(decisionPoints, filter).map((decisionPoint) => decisionPoint.id);
    expect(getIds(undefined)).toEqual(["c1", "u"]);
    expect(getIds("conflict")).toEqual(["c1"]);
    expect(getIds("untimed")).toEqual(["u"]);
    expect(getIds("decided")).toEqual(["d"]);
    expect(countDecidedDecisionPoints(sessionView)).toBe(1);
  });
});

describe("“Nächster Punkt”", () => {
  const sessionView = createView([
    createConflictVideo(1, 300_000),
    createConflictVideo(2, 200_000),
    createSourceView({ id: "u", label: "F-002", sourceKind: "photo", fileName: "u.jpg" }),
  ]);
  const decisionPoints = getDecisionPoints(sessionView);

  it.each`
    current | step          | expected
    ${null} | ${"next"}     | ${"c1"}
    ${null} | ${"previous"} | ${"u"}
    ${"c1"} | ${"next"}     | ${"c2"}
    ${"u"}  | ${"next"}     | ${"c1"}
    ${"c1"} | ${"previous"} | ${"u"}
    ${"a1"} | ${"next"}     | ${"c1"}
  `("from $current with step $step leads to $expected", ({ current, step, expected }) => {
    expect(findAdjacentOpenDecisionPoint(decisionPoints, current, step)?.id).toBe(expected);
  });

  it("leads nowhere when nothing is open", () => {
    expect(findAdjacentOpenDecisionPoint([], null, "next")).toBeNull();
  });

  it("moves on after a decision in the order seen before, skipping what is settled meanwhile", () => {
    // Given: the order after c1 as the researcher saw it
    const orderedIds = getOpenDecisionPointIdsAfter(decisionPoints, "c1");
    expect(orderedIds).toEqual(["c2", "u"]);

    // When: the decision settled c1 and, as it was for the whole device, c2 as well
    const decisionPointsAfterwards = getDecisionPoints(
      createView(sessionView.sources.filter((source) => source.id === "u")),
    );

    // Then
    expect(findFirstOpenDecisionPoint(orderedIds, decisionPointsAfterwards)?.id).toBe("u");
    expect(findFirstOpenDecisionPoint(orderedIds, [])).toBeNull();
  });
});

function createConflictVideo(number: number, differenceMs: number, more: Partial<SourceView> = {}) {
  return createSourceView({
    id: `c${number}`,
    label: `V-${10 + number}`,
    sourceKind: "video",
    fileName: `clip${number}.mp4`,
    startPlainDateTimeMs: getSessionPlainDateTimeMs(11, number),
    placementStatus: "check",
    placementClock: "reference",
    conflict: { state: "open", severity: "strong", worstDifferenceMs: differenceMs, count: 1, staleBecause: [] },
    ...PHONE,
    ...more,
  });
}

function createDecision(at: string) {
  return {
    evidenceId: `checked-${at}`,
    at,
    reason: "",
    placementBasisKind: "filename",
    placementBasisId: null,
  };
}

function createView(sources: SourceView[], more: Partial<SessionView> = {}): SessionView {
  return {
    ...SESSION_VIEW,
    sources,
    ...more,
  };
}

function getSummary(sessionView: SessionView) {
  return getDecisionPoints(sessionView).map((decisionPoint) => `${decisionPoint.kind}:${decisionPoint.id}`);
}
