/**
 * The mask of the time-of-day field (`apps/desktop/src/renderer/ui/fields/plainTimeString.ts`): what stands in the field while typing, where
 * the caret stays during a correction, what a finished entry becomes and how the arrow keys step.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  maskPlainTimeString,
  normalizePlainTimeString,
  stepPlainTimeString,
} from "../../../src/renderer/ui/fields/plainTimeString.ts";

describe("time-of-day field as a mask", () => {
  it.each`
    typed       | field      | scenario
    ${"1"}      | ${"1"}     | ${"one digit"}
    ${"10"}     | ${"10"}    | ${"hours"}
    ${"103"}    | ${"10:3"}  | ${"the colon comes by itself"}
    ${"1030"}   | ${"10:30"} | ${"a whole time"}
    ${"10:30"}  | ${"10:30"} | ${"colon typed by hand"}
    ${"10:305"} | ${"10:30"} | ${"more digits than room"}
    ${"10:"}    | ${"10:"}   | ${"after the colon"}
    ${"10.3"}   | ${"10:3"}  | ${"a dot becomes a colon"}
    ${"9"}      | ${"09"}    | ${"single-digit hour"}
    ${"93"}     | ${"09:3"}  | ${"single-digit hour, then minutes"}
    ${"9:"}     | ${"09:"}   | ${"single-digit hour with colon"}
    ${"9:15"}   | ${"09:15"} | ${"single-digit hour, whole time"}
  `("“$typed” shows “$field”: $scenario", ({ typed, field }) => {
    expect(maskPlainTimeString(typed).value).toBe(field);
  });

  it.each`
    field       | caret | result                          | scenario
    ${"1:00"}   | ${1}  | ${{ value: "1:00", caret: 1 }}  | ${"the 5 deleted from “15:00”"}
    ${"16:00"}  | ${2}  | ${{ value: "16:00", caret: 2 }} | ${"then 6 typed"}
    ${"165:00"} | ${2}  | ${{ value: "16:00", caret: 2 }} | ${"a digit in a full hour overwrites the next"}
    ${"10:0"}   | ${3}  | ${{ value: "10:0", caret: 3 }}  | ${"the 3 deleted from “10:30”"}
    ${"10:40"}  | ${4}  | ${{ value: "10:40", caret: 4 }} | ${"then 4 typed"}
    ${"10:430"} | ${4}  | ${{ value: "10:40", caret: 4 }} | ${"4 behind the colon overwrites the 3"}
    ${"1500"}   | ${2}  | ${{ value: "15:00", caret: 2 }} | ${"colon deleted: digits flow as when typing"}
    ${"103"}    | ${3}  | ${{ value: "10:3", caret: 4 }}  | ${"typing at the end as before"}
  `("corrects in the middle of the time: $scenario", ({ field, caret, result }) => {
    expect(maskPlainTimeString(field, caret)).toEqual(result);
  });

  it.each`
    field      | result     | scenario
    ${""}      | ${""}      | ${"empty stays empty"}
    ${"10"}    | ${"10:00"} | ${"full hour"}
    ${"930"}   | ${"09:30"} | ${"single-digit hour"}
    ${"10:5"}  | ${"10:05"} | ${"single-digit minute"}
    ${"10:30"} | ${"10:30"} | ${"complete"}
    ${"25:00"} | ${null}    | ${"hour too large"}
    ${"10:75"} | ${null}    | ${"minute too large"}
    ${"ab"}    | ${null}    | ${"letters"}
  `("on leaving, “$field” becomes $result: $scenario", ({ field, result }) => {
    expect(normalizePlainTimeString(field)).toBe(result);
  });

  it("with seconds: hh:mm:ss without typing colons", () => {
    const seconds = { seconds: true };
    // When: digits are typed, then the mask sets both colons
    expect(maskPlainTimeString("103045", undefined, seconds).value).toBe("10:30:45");
    expect(maskPlainTimeString("10304", undefined, seconds).value).toBe("10:30:4");
    expect(maskPlainTimeString("1030:", undefined, seconds).value).toBe("10:30:");
    expect(maskPlainTimeString("93045", undefined, seconds).value).toBe("09:30:45");
    // When: the field has no seconds, then it stays at hh:mm
    expect(maskPlainTimeString("103045").value).toBe("10:30");
    // When: the 4 in the seconds of “10:30:45” is overwritten, then the mask stays intact
    expect(maskPlainTimeString("10:30:745", 7, seconds)).toEqual({ value: "10:30:75", caret: 7 });
    expect(maskPlainTimeString("10304", 5, seconds)).toEqual({ value: "10:30:4", caret: 7 });
    // When: the field is left, then the entry is completed and checked
    expect(normalizePlainTimeString("103045", seconds)).toBe("10:30:45");
    expect(normalizePlainTimeString("10:30:5", seconds)).toBe("10:30:05");
    expect(normalizePlainTimeString("10:30:75", seconds)).toBeNull();
    expect(normalizePlainTimeString("10:30:45")).toBeNull();
  });

  it.each`
    value         | minutes | result        | scenario
    ${"10:30"}    | ${1}    | ${"10:31"}    | ${"one minute on"}
    ${"10:30"}    | ${-10}  | ${"10:20"}    | ${"ten minutes back"}
    ${"23:59"}    | ${1}    | ${"00:00"}    | ${"across midnight"}
    ${"00:05"}    | ${-10}  | ${"23:55"}    | ${"back across midnight"}
    ${"10:59:30"} | ${1}    | ${"11:00:30"} | ${"seconds stay"}
    ${"ab"}       | ${1}    | ${"ab"}       | ${"what is no time stays as it is"}
  `("arrow keys: $scenario", ({ value, minutes, result }) => {
    expect(stepPlainTimeString(value, minutes, { seconds: true })).toBe(result);
  });
});
