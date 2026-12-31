import { evaluatePoint, stdDev } from "./errors";
import { UNIT_IN_GRAMS, mpeFor, tidy, within } from "./mpe";
import {
  CREEP_MINUTES, RETURN_MINUTES,
  type CalcContext, type ChecklistRow, type CreepData, type EccentricRow, type EnvRow,
  type DisturbanceRow, type EnduranceRow, type HysteresisRow, type LinearityRow, type TiltRow, type Num, type OtherRow, type PointResult,
  type RepeatabilityRow, type Verdict,
} from "./types";

const has = (v: Num | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/** Any failure decides the test; otherwise it passes only when everything required is filled. */
function decide(checks: boolean[], complete: boolean): Verdict {
  if (checks.some((ok) => !ok)) return "fail";
  return complete && checks.length > 0 ? "pass" : "pending";
}

export function evaluatePreliminary(rows: ChecklistRow[]) {
  const answered = rows.filter((r) => r.answer !== null);
  const checks = answered.filter((r) => r.answer !== "na").map((r) => r.answer === "yes");
  return { verdict: decide(checks, answered.length === rows.length), answered: answered.length };
}

export function evaluateLinearity(rows: LinearityRow[], ctx: CalcContext, zeroError = 0) {
  const results = rows.map((r) => {
    if (!has(r.load)) return { up: null, down: null, hysteresis: null };
    const up = has(r.up) ? evaluatePoint(r.load, r.up, ctx, zeroError, r.deltaUp) : null;
    const down = has(r.down) ? evaluatePoint(r.load, r.down, ctx, zeroError, r.deltaDown) : null;
    return { up, down, hysteresis: up && down ? tidy(down.error - up.error) : null };
  });
  const points = results.flatMap((r) => [r.up, r.down]).filter((p): p is PointResult => p !== null);
  const complete = results.length >= 5 && results.every((r) => r.up && r.down);
  return { rows: results, verdict: decide(points.map((p) => p.pass), complete) };
}

/** R 76-1, A.4.10: 10 weighings per series when Max < 1000 kg, otherwise at least 3. */
export function minimumRuns(ctx: CalcContext): number {
  const maxKg = (ctx.instrument.max * UNIT_IN_GRAMS[ctx.instrument.unit]) / 1000;
  return maxKg < 1000 ? 10 : 3;
}

export function evaluateRepeatability(load: Num, runs: RepeatabilityRow[], ctx: CalcContext, zeroError = 0) {
  const results = runs.map((r) =>
    has(load) && has(r.indication) ? evaluatePoint(load, r.indication, ctx, zeroError, r.delta) : null);
  const points = results.filter((p): p is PointResult => p !== null);
  const errors = points.map((p) => p.error);
  const spread = errors.length ? tidy(Math.max(...errors) - Math.min(...errors)) : 0;
  const limit = has(load) ? mpeFor(load, ctx).mpe : 0;
  const spreadPass = within(spread, limit);
  const checks = points.map((p) => p.pass);
  if (points.length > 1) checks.push(spreadPass);
  const required = minimumRuns(ctx);
  return {
    rows: results, spread, sigma: stdDev(errors), mpe: limit, spreadPass, required,
    verdict: decide(checks, points.length >= required && points.length === runs.length),
  };
}

export function evaluateEccentric(rows: EccentricRow[], ctx: CalcContext) {
  const results = rows.map((r) =>
    has(r.load) && has(r.indication)
      ? evaluatePoint(r.load, r.indication, ctx, has(r.zeroError) ? r.zeroError : 0, r.delta)
      : null);
  const points = results.filter((p): p is PointResult => p !== null);
  return { rows: results, verdict: decide(points.map((p) => p.pass), points.length >= 4 && points.length === rows.length) };
}

export function evaluateHysteresis(rows: HysteresisRow[], ctx: CalcContext) {
  const results = rows.map((r) => {
    if (!has(r.load) || !has(r.up) || !has(r.down)) return null;
    const { mpe } = mpeFor(r.load, ctx);
    const difference = tidy(r.down - r.up);
    return { difference, mpe, pass: within(difference, mpe) };
  });
  const done = results.filter((x): x is NonNullable<typeof x> => x !== null);
  return { rows: results, verdict: decide(done.map((x) => x.pass), done.length > 0 && done.length === rows.length) };
}

/** R 76-1, 3.9.4.1 (creep) and 3.9.4.2 (zero return). */
export function evaluateCreep(data: CreepData, ctx: CalcContext) {
  const { e } = ctx.instrument;
  const at = (m: number) => data.readings[String(m)] ?? null;
  const first = at(0);
  const i15 = at(15);
  const i30 = at(30);

  const drifts = CREEP_MINUTES.map((m) => (has(first) && has(at(m)) ? tidy((at(m) as number) - first) : null));
  const measured = drifts.filter(has);
  const maxDrift = measured.length ? Math.max(...measured.map(Math.abs)) : 0;
  const lateDrift = has(i15) && has(i30) ? tidy(i30 - i15) : null;
  const thirtyComplete = measured.length === CREEP_MINUTES.length;
  const shortPass = within(maxDrift, 0.5 * e) && (lateDrift === null || within(lateDrift, 0.2 * e));

  let creep: Verdict = "pending";
  let fourHourRequired = false;
  if (shortPass) creep = thirtyComplete ? "pass" : "pending";
  else if (has(data.fourHour) && has(first) && has(data.load)) {
    creep = within(data.fourHour - first, mpeFor(data.load, ctx).mpe) ? "pass" : "fail";
  } else fourHourRequired = true;

  const returns = RETURN_MINUTES.map((m) => {
    const v = data.zeroReturn[String(m)];
    return has(v) && has(data.zeroBefore) ? tidy(v - data.zeroBefore) : null;
  });
  // The criterion applies to the first stabilised reading after unloading.
  const firstReturn = returns.find(has);
  const zeroReturn: Verdict = firstReturn === undefined ? "pending" : within(firstReturn, 0.5 * e) ? "pass" : "fail";

  const verdict: Verdict = creep === "fail" || zeroReturn === "fail" ? "fail"
    : creep === "pass" && zeroReturn === "pass" ? "pass" : "pending";
  return { drifts, maxDrift, lateDrift, returns, creep, zeroReturn, fourHourRequired, verdict };
}

/** Zero and span error under an influence factor (temperature, damp heat, supply voltage). */
export function evaluateInfluence(rows: EnvRow[], ctx: CalcContext, minRows = 2) {
  const results = rows.map((r) =>
    has(r.load) && has(r.indication) && has(r.zero)
      ? evaluatePoint(r.load, r.indication, ctx, r.zero)
      : null);
  const points = results.filter((p): p is PointResult => p !== null);
  return {
    rows: results,
    verdict: decide(points.map((p) => p.pass), points.length >= minRows && points.length === rows.length),
  };
}

/**
 * R 76-1, 3.9.2.3: zero must not move by more than 1e per 5 °C
 * (1e per 1 °C for Class I).
 */
export function evaluateTemperature(rows: EnvRow[], ctx: CalcContext) {
  const span = evaluateInfluence(rows, ctx, 3);
  const step = ctx.instrument.accuracyClass === "I" ? 1 : 5;
  const zeroDrift = rows.map((r, i) => {
    const prev = rows[i - 1];
    if (!prev || !has(r.setpoint) || !has(prev.setpoint) || !has(r.zero) || !has(prev.zero)) return null;
    const dT = Math.abs(r.setpoint - prev.setpoint);
    if (dT === 0) return null;
    const perStep = tidy((Math.abs(r.zero - prev.zero) * step) / dT);
    return { perStep, step, pass: within(perStep, ctx.instrument.e) };
  });
  const driftFail = zeroDrift.some((z) => z && !z.pass);
  const setpoints = rows.map((r) => r.setpoint);
  const complete = setpoints.every(has) && new Set(setpoints).size >= 3;
  return {
    ...span, zeroDrift,
    verdict: driftFail ? ("fail" as Verdict) : span.verdict === "pass" && !complete ? ("pending" as Verdict) : span.verdict,
  };
}

/**
 * R 76-1, 3.9.1.1: tilted minus reference indication. At no load at most 2e (no limit for class II);
 * loaded at most the MPE, with zero reset in both positions.
 */
export function evaluateTilting(rows: TiltRow[], ctx: CalcContext) {
  const { e, accuracyClass } = ctx.instrument;
  const results = rows.map((r) => {
    if (!has(r.load) || !has(r.reference) || !has(r.tilted)) return null;
    const limit = r.load > 0 ? mpeFor(r.load, ctx).mpe : accuracyClass === "II" ? null : tidy(2 * e);
    const difference = tidy(r.tilted - r.reference);
    return { difference, limit, pass: limit === null || within(difference, limit) };
  });
  const done = results.filter((x): x is NonNullable<typeof x> => x !== null);
  const loaded = rows.filter((r, i) => results[i] && (r.load as number) > 0).length;
  return { rows: results, verdict: decide(done.map((x) => x.pass), loaded >= 4 && done.length === rows.length) };
}

/**
 * R 76-1, B.4: at least 8 measurements, each within MPE, and the errors may not vary by more than
 * half of e or half of the MPE, whichever is greater.
 */
export function evaluateSpanStability(rows: EnvRow[], ctx: CalcContext) {
  const base = evaluateInfluence(rows, ctx, 8);
  const points = base.rows.filter((p): p is PointResult => p !== null);
  const errors = points.map((p) => p.corrected);
  const variation = errors.length ? tidy(Math.max(...errors) - Math.min(...errors)) : 0;
  const limit = points.length
    ? tidy(Math.max(0.5 * ctx.instrument.e, 0.5 * Math.min(...points.map((p) => p.mpe))))
    : tidy(0.5 * ctx.instrument.e);
  const variationPass = within(variation, limit);
  return { ...base, variation, limit, verdict: variationPass ? base.verdict : ("fail" as Verdict) };
}

/** R 76-1, 3.9.4.3 and A.6: the change in error caused by 100 000 loadings stays within the MPE. */
export function evaluateEndurance(rows: EnduranceRow[], ctx: CalcContext) {
  const results = rows.map((r) => {
    if (!has(r.load) || !has(r.before) || !has(r.after)) return null;
    const { mpe } = mpeFor(r.load, ctx);
    const durability = tidy(r.after - r.before);
    return { durability, mpe, pass: within(durability, mpe) };
  });
  const done = results.filter((x): x is NonNullable<typeof x> => x !== null);
  return { rows: results, verdict: decide(done.map((x) => x.pass), done.length >= 5 && done.length === rows.length) };
}

/** R 76-1, B.3 and T.5.5.6: a change above e passes only if the instrument detects and reacts to it. */
export function evaluateDisturbance(rows: DisturbanceRow[], ctx: CalcContext) {
  const results = rows.map((r) => {
    if (!has(r.without) || !has(r.during)) return null;
    const difference = tidy(r.during - r.without);
    return { difference, pass: within(difference, ctx.instrument.e) || r.detected };
  });
  const done = results.filter((x): x is NonNullable<typeof x> => x !== null);
  return { rows: results, verdict: decide(done.map((x) => x.pass), done.length > 0 && done.length === rows.length) };
}

export function evaluateOther(rows: OtherRow[]) {
  const results = rows.map((r) =>
    has(r.measured) && has(r.limit) ? { pass: within(r.measured, r.limit) } : null);
  const done = results.filter((x): x is { pass: boolean } => x !== null);
  return { rows: results, verdict: decide(done.map((x) => x.pass), done.length > 0 && done.length === rows.length) };
}
