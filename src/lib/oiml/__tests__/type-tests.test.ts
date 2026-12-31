import { describe, expect, it } from "vitest";
import { evaluateDisturbance, evaluateEndurance, evaluateSpanStability, evaluateTilting } from "../tests";
import { DEFAULT_MPE_BANDS } from "../mpe";
import type { AccuracyClass, CalcContext } from "../types";

// Class III, 30 kg, e = 0.01 kg: MPE is 0.005 up to 5 kg, 0.01 up to 20 kg, 0.015 above.
const ctx = (accuracyClass: AccuracyClass = "III"): CalcContext => ({
  instrument: { accuracyClass, max: 30, min: 0.2, e: 0.01, d: 0.01, unit: "kg" }, bands: DEFAULT_MPE_BANDS,
});

describe("tilting (3.9.1.1)", () => {
  const rows = (tilted: number) => [{ load: 0, reference: 0, tilted }, ...[30, 30, 30, 30].map((load) => ({ load, reference: load, tilted: load }))];
  it("allows 2e at no load and no more", () => {
    expect(evaluateTilting(rows(0.02), ctx()).verdict).toBe("pass");
    expect(evaluateTilting(rows(0.021), ctx()).verdict).toBe("fail");
  });
  it("has no no-load limit for class II", () => expect(evaluateTilting(rows(1), ctx("II")).verdict).toBe("pass"));
  it("holds loaded rows to the MPE", () => {
    const loaded = [30, 30, 30, 30].map((load) => ({ load, reference: load, tilted: load + 0.016 }));
    expect(evaluateTilting(loaded, ctx()).verdict).toBe("fail");
  });
});

describe("span stability (B.4)", () => {
  const rows = (last: number, count = 8) => Array.from({ length: count }, (_, i) => ({
    condition: "", zero: 0, load: 30, indication: 30 + (i === count - 1 ? last : 0),
  }));
  it("limits variation to half the MPE when that exceeds half e", () => {
    expect(evaluateSpanStability(rows(0.0075), ctx()).verdict).toBe("pass");
    expect(evaluateSpanStability(rows(0.008), ctx()).verdict).toBe("fail");
  });
  it("needs 8 measurements", () => expect(evaluateSpanStability(rows(0, 7), ctx()).verdict).toBe("pending"));
});

describe("endurance (A.6)", () => {
  const rows = (change: number) => Array.from({ length: 5 }, () => ({ load: 30, before: 30, after: 30 + change }));
  it("compares the change in error with the MPE", () => {
    expect(evaluateEndurance(rows(0.015), ctx()).verdict).toBe("pass");
    expect(evaluateEndurance(rows(-0.016), ctx()).verdict).toBe("fail");
  });
});

describe("disturbances (B.3)", () => {
  const run = (during: number, detected: boolean) => evaluateDisturbance([{ load: 3, without: 3, during, detected }], ctx()).verdict;
  it("allows a change of up to e", () => expect(run(3.01, false)).toBe("pass"));
  it("fails a larger change that goes unnoticed", () => expect(run(3.02, false)).toBe("fail"));
  it("passes a larger change the instrument detects", () => expect(run(3.5, true)).toBe("pass"));
});
