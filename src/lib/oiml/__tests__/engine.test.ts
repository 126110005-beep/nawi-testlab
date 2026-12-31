import { describe, expect, it } from "vitest";
import {
  DEFAULT_MPE_BANDS, checkInstrument, evaluateCreep, evaluateLinearity, evaluatePoint,
  evaluateRepeatability, evaluateTemperature, mpeFactor, mpeFor, overallResult, toNum,
  type AccuracyClass, type CalcContext, type CreepData, type Instrument,
} from "..";

const instrument: Instrument = { accuracyClass: "III", max: 30, min: 0.2, e: 0.01, d: 0.01, unit: "kg" };
const ctx: CalcContext = { instrument, bands: DEFAULT_MPE_BANDS };

describe("MPE bands (R 76-1 Table 6)", () => {
  it.each<[AccuracyClass, number, number]>([
    ["I", 50000, 0.5], ["I", 50001, 1], ["I", 200000, 1], ["I", 200001, 1.5],
    ["II", 5000, 0.5], ["II", 5001, 1], ["II", 20000, 1], ["II", 20001, 1.5],
    ["III", 500, 0.5], ["III", 501, 1], ["III", 2000, 1], ["III", 2001, 1.5],
    ["IIII", 50, 0.5], ["IIII", 51, 1], ["IIII", 200, 1], ["IIII", 201, 1.5],
  ])("class %s at %i e is %f e", (cls, n, factor) => {
    expect(mpeFactor(n, cls)).toBe(factor);
  });

  it("doubles in service", () => {
    expect(mpeFor(10, { ...ctx, inService: true }).mpe).toBe(0.02);
  });
});

describe("worked example: 30 kg, e = 10 g, Class III", () => {
  it("has n = 3000 and no problems", () => {
    const check = checkInstrument(instrument);
    expect(check.n).toBe(3000);
    expect(check.errors).toEqual([]);
    expect(check.warnings).toEqual([]);
  });

  it("passes 10.008 kg", () => {
    const p = evaluatePoint(10, 10.008, ctx);
    expect(p).toMatchObject({ n: 1000, mpe: 0.01, error: 0.008, pass: true });
  });

  it("fails 10.015 kg", () => {
    expect(evaluatePoint(10, 10.015, ctx)).toMatchObject({ error: 0.015, pass: false });
  });

  it("passes exactly on the limit despite floating point", () => {
    expect(evaluatePoint(10, 10.01, ctx).pass).toBe(true);
  });

  it("uses the changeover load when recorded", () => {
    // E = I + e/2 − ΔL − L = 10.000 + 0.005 − 0.002 − 10
    expect(evaluatePoint(10, 10, ctx, 0, 0.002).error).toBe(0.003);
  });

  it("judges the corrected error", () => {
    expect(evaluatePoint(10, 10.015, ctx, 0.005)).toMatchObject({ corrected: 0.01, pass: true });
  });
});

describe("instrument checks", () => {
  it("rejects Max that e does not divide", () => {
    expect(checkInstrument({ ...instrument, max: 30.005 }).errors).toHaveLength(1);
  });
  it("warns when n exceeds the class limit", () => {
    expect(checkInstrument({ ...instrument, max: 150 }).warnings.join()).toContain("exceeds");
  });
});

describe("weighing performance", () => {
  const loads = [0.2, 3, 7.5, 15, 30];
  const rows = loads.map((load) => ({ load, up: load, down: load }));
  it("passes a clean series", () => {
    expect(evaluateLinearity(rows, ctx).verdict).toBe("pass");
  });
  it("fails on one bad unloading point", () => {
    const bad = rows.map((r, i) => (i === 3 ? { ...r, down: 15.03 } : r));
    expect(evaluateLinearity(bad, ctx).verdict).toBe("fail");
  });
  it("stays pending when a reading is missing", () => {
    expect(evaluateLinearity([...rows.slice(1), { load: 30, up: 30, down: null }], ctx).verdict).toBe("pending");
  });
});

describe("repeatability", () => {
  const runs = (values: number[]) => values.map((indication) => ({ indication }));
  it("passes a tight series and reports spread", () => {
    const r = evaluateRepeatability(15, runs([15, 15, 15.01, 15, 15, 15, 15.01, 15, 15, 15]), ctx);
    expect(r).toMatchObject({ spread: 0.01, verdict: "pass", required: 10 });
  });
  it("fails on spread even when every run is within MPE", () => {
    const r = evaluateRepeatability(25, runs([24.985, 25.015, 25]), ctx);
    expect(r.rows.every((p) => p?.pass)).toBe(true);
    expect(r).toMatchObject({ spread: 0.03, spreadPass: false, verdict: "fail" });
  });
});

describe("creep and zero return", () => {
  const data = (readings: number[], back = 0): CreepData => ({
    load: 30,
    readings: Object.fromEntries([0, 1, 2, 5, 10, 15, 20, 30].map((m, i) => [String(m), readings[i]])),
    zeroBefore: 0,
    zeroReturn: { "1": back },
  });
  it("passes a stable instrument", () => {
    expect(evaluateCreep(data([30, 30, 30, 30, 30.005, 30.005, 30.005, 30.005]), ctx).verdict).toBe("pass");
  });
  it("asks for the 4 h reading on excessive drift", () => {
    const r = evaluateCreep(data([30, 30, 30, 30, 30, 30, 30.005, 30.01]), ctx);
    expect(r).toMatchObject({ verdict: "pending", fourHourRequired: true });
  });
  it("fails excessive 4 h creep", () => {
    const r = evaluateCreep({ ...data([30, 30, 30, 30, 30, 30, 30.01, 30.02]), fourHour: 30.02 }, ctx);
    expect(r.verdict).toBe("fail");
  });
  it("fails a poor zero return", () => {
    expect(evaluateCreep(data([30, 30, 30, 30, 30, 30, 30, 30], 0.01), ctx).zeroReturn).toBe("fail");
  });
});

describe("temperature", () => {
  const row = (setpoint: number, zero: number) =>
    ({ condition: `${setpoint} °C`, setpoint, zero, load: 15, indication: 15 + zero });
  it("passes a stable zero", () => {
    expect(evaluateTemperature([row(20, 0), row(40, 0.005), row(-10, 0)], ctx).verdict).toBe("pass");
  });
  it("fails zero drift above 1e per 5 °C", () => {
    expect(evaluateTemperature([row(20, 0), row(25, 0.02), row(30, 0.02)], ctx).verdict).toBe("fail");
  });
  it("requires three distinct recorded setpoints", () => {
    expect(evaluateTemperature([row(20, 0), row(20, 0), row(20, 0)], ctx).verdict).toBe("pending");
    expect(evaluateTemperature([row(20, 0), row(25, 0), { ...row(30, 0), setpoint: null }], ctx).verdict).toBe("pending");
  });
});

describe("numeric input", () => {
  it("treats whitespace as missing and preserves zero", () => {
    expect(toNum("  ")).toBeNull();
    expect(toNum("0")).toBe(0);
    expect(toNum("Infinity")).toBeNull();
  });
});

describe("overall result", () => {
  const mandatory = ["PRELIMINARY", "LINEARITY", "REPEATABILITY", "ECCENTRIC", "CREEP", "TEMPERATURE", "VOLTAGE"] as const;
  const all = mandatory.map((code) => ({ code, verdict: "pass" as const }));
  it("passes only when every mandatory test passes", () => {
    expect(overallResult(all).result).toBe("pass");
    expect(overallResult(all.slice(1)).result).toBe("pending");
  });
  it("fails on any failure", () => {
    expect(overallResult([...all, { code: "DAMP_HEAT", verdict: "fail" }]).result).toBe("fail");
  });
  it("reports outstanding mandatory tests even when a failure is recorded", () => {
    expect(overallResult([{ code: "LINEARITY", verdict: "fail" }]))
      .toMatchObject({ result: "fail", outstanding: expect.arrayContaining(["PRELIMINARY", "CREEP"]) });
  });
  it("needs a justification for N/A", () => {
    const na = [...all.slice(0, -1), { code: "VOLTAGE" as const, verdict: "na" as const }];
    expect(overallResult(na).result).toBe("pending");
    expect(overallResult([...na.slice(0, -1), { ...na[na.length - 1], naJustification: "Battery only" }]).result).toBe("pass");
  });
});
