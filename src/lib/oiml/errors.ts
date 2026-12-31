import { mpeFor, tidy, within } from "./mpe";
import type { CalcContext, Num, PointResult } from "./types";

/**
 * E = I − L. When the changeover-point load ΔL is recorded for a digital
 * indication (R 76-1, A.4.4.3): E = I + ½e − ΔL − L.
 */
export function errorOfIndication(indication: number, load: number, e: number, delta?: Num): number {
  const p = delta === undefined || delta === null ? indication : indication + 0.5 * e - delta;
  return tidy(p - load);
}

/** Ec = E − E0 */
export const correctedError = (error: number, zeroError = 0): number => tidy(error - zeroError);

export function evaluatePoint(
  load: number, indication: number, ctx: CalcContext, zeroError = 0, delta?: Num,
): PointResult {
  const { n, mpe } = mpeFor(load, ctx);
  const error = errorOfIndication(indication, load, ctx.instrument.e, delta);
  const corrected = correctedError(error, zeroError);
  return { load, n, mpe, error, corrected, pass: within(corrected, mpe) };
}

export function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return tidy(Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (values.length - 1)));
}
