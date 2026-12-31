import { describe, expect, it } from "vitest";
import { DEFAULT_MPE_BANDS, TEST_CATALOG, evaluateTest, exampleData, type CalcContext, type Instrument } from "..";

const instruments: Instrument[] = [
  { accuracyClass: "I", max: 220, min: 0.1, e: 0.001, d: 0.0001, unit: "g" },
  { accuracyClass: "II", max: 600, min: 0.5, e: 0.01, d: 0.01, unit: "g" },
  { accuracyClass: "III", max: 30, min: 0.2, e: 0.01, d: 0.01, unit: "kg" },
  { accuracyClass: "III", max: 50000, min: 200, e: 10, d: 10, unit: "kg" },
  { accuracyClass: "IIII", max: 500, min: 10, e: 1, d: 1, unit: "kg" },
];

describe.each(instruments)("example data for class $accuracyClass, Max $max $unit", (instrument) => {
  const ctx: CalcContext = { instrument, bands: DEFAULT_MPE_BANDS };
  it.each(TEST_CATALOG.map((t) => t.code))("%s passes", (code) => {
    expect(evaluateTest(code, exampleData(code, ctx), ctx).verdict).toBe("pass");
  });
});
