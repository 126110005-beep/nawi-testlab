import type { AccuracyClass, CalcContext, Instrument, MpeBand } from "./types";

const band = (accuracyClass: AccuracyClass, fromN: number, toN: number | null, factor: number): MpeBand =>
  ({ accuracyClass, fromN, toN, factor });

/** R 76-1:2006 Table 6, initial verification. Fallback for the `mpe_tables` database rows. */
export const DEFAULT_MPE_BANDS: MpeBand[] = [
  band("I", 0, 50000, 0.5), band("I", 50000, 200000, 1), band("I", 200000, null, 1.5),
  band("II", 0, 5000, 0.5), band("II", 5000, 20000, 1), band("II", 20000, 100000, 1.5),
  band("III", 0, 500, 0.5), band("III", 500, 2000, 1), band("III", 2000, 10000, 1.5),
  band("IIII", 0, 50, 0.5), band("IIII", 50, 200, 1), band("IIII", 200, 1000, 1.5),
];

/** Removes binary floating-point noise (0.008000000000000895 -> 0.008). */
export const tidy = (x: number): number => Number(x.toPrecision(12));

/** Comparison tolerance, far below any weighing resolution. */
export const within = (value: number, limit: number): boolean =>
  Math.abs(value) <= Math.abs(limit) * (1 + 1e-9) + 1e-12;

export function mpeFactor(n: number, accuracyClass: AccuracyClass, bands: MpeBand[] = DEFAULT_MPE_BANDS): number {
  const rows = bands.filter((b) => b.accuracyClass === accuracyClass).sort((a, b) => a.fromN - b.fromN);
  if (rows.length === 0) throw new Error(`No MPE bands configured for class ${accuracyClass}`);
  const hit = rows.find((b) => b.toN === null || tidy(n) <= b.toN);
  // Loads beyond the last band are judged with the widest band.
  return (hit ?? rows[rows.length - 1]).factor;
}

/** MPE for a load, in the instrument's mass unit. */
export function mpeFor(load: number, ctx: CalcContext): { n: number; factor: number; mpe: number } {
  const { instrument, bands, inService } = ctx;
  const n = tidy(Math.abs(load) / instrument.e);
  const factor = mpeFactor(n, instrument.accuracyClass, bands);
  return { n, factor, mpe: tidy(factor * instrument.e * (inService ? 2 : 1)) };
}

export const UNIT_IN_GRAMS = { mg: 0.001, g: 1, kg: 1000, t: 1_000_000 } as const;

export interface ClassLimits { nMin: number; nMax: number | null; minCapacityE: number }

/** R 76-1:2006 Table 3. */
export function classLimits(accuracyClass: AccuracyClass, eInGrams: number): ClassLimits {
  switch (accuracyClass) {
    case "I": return { nMin: 50000, nMax: null, minCapacityE: 100 };
    case "II": return eInGrams <= 0.05
      ? { nMin: 100, nMax: 100000, minCapacityE: 20 }
      : { nMin: 5000, nMax: 100000, minCapacityE: 50 };
    case "III": return eInGrams <= 2
      ? { nMin: 100, nMax: 10000, minCapacityE: 20 }
      : { nMin: 500, nMax: 10000, minCapacityE: 20 };
    case "IIII": return { nMin: 100, nMax: 1000, minCapacityE: 10 };
  }
}

const isInteger = (x: number) => Math.abs(x - Math.round(x)) < 1e-6;

/** e must be 1, 2 or 5 × 10^k (R 76-1, 4.2.2.1). */
export function isStandardInterval(e: number): boolean {
  if (!(e > 0)) return false;
  const mantissa = tidy(e / 10 ** Math.floor(Math.log10(e) + 1e-9));
  return [1, 2, 5].includes(mantissa);
}

export interface InstrumentCheck { n: number; limits: ClassLimits; errors: string[]; warnings: string[] }

export function checkInstrument(i: Instrument): InstrumentCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const limits = classLimits(i.accuracyClass, i.e * UNIT_IN_GRAMS[i.unit]);
  if (!(i.max > 0 && i.e > 0 && i.d > 0)) {
    return { n: 0, limits, errors: ["Max, e and d must all be greater than zero"], warnings };
  }
  const n = tidy(i.max / i.e);
  if (!isInteger(n)) errors.push(`Max (${i.max} ${i.unit}) is not a whole multiple of e (${i.e} ${i.unit})`);
  if (i.min < 0 || i.min >= i.max) errors.push("Min must be zero or more and less than Max");
  if (i.d > i.e) errors.push("d cannot be larger than e");
  if (i.e > tidy(i.d * 10)) errors.push("e cannot be more than 10 × d");
  if (!isStandardInterval(i.e)) warnings.push("e should be 1, 2 or 5 × 10^k");
  if (limits.nMax !== null && n > limits.nMax) {
    warnings.push(`n = ${n} exceeds the Class ${i.accuracyClass} limit of ${limits.nMax}`);
  }
  if (n < limits.nMin) warnings.push(`n = ${n} is below the Class ${i.accuracyClass} minimum of ${limits.nMin}`);
  if (i.min < tidy(limits.minCapacityE * i.e)) {
    warnings.push(`Min should be at least ${limits.minCapacityE}e (${tidy(limits.minCapacityE * i.e)} ${i.unit})`);
  }
  return { n, limits, errors, warnings };
}
