import { minimumRuns } from "./tests";
import { tidy } from "./mpe";
import { TEST_SPECS, type TestData } from "./tables";
import { CREEP_MINUTES, RETURN_MINUTES, type CalcContext, type TestCode } from "./types";

export const CHECKLIST = [
  "Max, Min, e and d marked", "Accuracy class marked", "Serial number marked", "Manufacturer name / trade mark marked",
  "Space for model approval mark", "Sealing prevents access to adjustable parts", "Level indicator and levelling feet provided",
  "Indication clear and unambiguous", "Zero-setting device within limits",
];

const creepRows = (load: number | null, zero: number | null) => [
  ...CREEP_MINUTES.map((minute) => ({ stage: "Loaded", minute, indication: load })),
  ...RETURN_MINUTES.map((minute) => ({ stage: "Unloaded", minute, indication: zero })),
];

/** Loads rounded to a whole number of e. */
function loadsFor(ctx: CalcContext) {
  const { max, e } = ctx.instrument;
  const at = (fraction: number) => tidy(Math.round((max * fraction) / e) * e);
  const { min, accuracyClass } = ctx.instrument;
  // A.4.4.1: at least 10 loads for the initial intrinsic error, with Max, Min and the MPE change points.
  const changes = ctx.bands.filter((b) => b.accuracyClass === accuracyClass && b.toN !== null).map((b) => tidy(b.toN! * e))
    .filter((load) => load > min && load < max);
  const wanted = [min, at(1), ...changes, ...[0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 0.05, 0.8, 0.3].map(at)];
  const weighing = [...new Set(wanted)].slice(0, 10).sort((a, b) => a - b);
  return { at, weighing, standard: [min, at(0.1), at(0.25), at(0.5), at(0.75), at(1)], five: [min, at(0.25), at(0.5), at(0.75), at(1)] };
}

export function blankData(code: TestCode, ctx: CalcContext): TestData {
  const { at, standard, weighing, five } = loadsFor(ctx);
  const spec = TEST_SPECS[code];
  const params = Object.fromEntries(spec.params.map((p) => [p.key, p.key === "zeroError" || p.key === "zeroBefore" ? 0 : null]));
  const row = (patch: TestData["rows"][number]) => ({ ...spec.blank, ...patch });
  switch (code) {
    case "PRELIMINARY": return { params, rows: CHECKLIST.map((item) => row({ item })) };
    case "LINEARITY": return { params, rows: weighing.map((load) => row({ load })) };
    case "HYSTERESIS": return { params, rows: standard.map((load) => row({ load })) };
    case "REPEATABILITY": return { params: { ...params, load: at(0.5) }, rows: Array.from({ length: minimumRuns(ctx) }, () => row({})) };
    case "ECCENTRIC": return { params, rows: ["1 Centre", "2 Front left", "3 Back left", "4 Back right", "5 Front right"].map((position) => row({ position, load: at(1 / 3) })) };
    case "CREEP": return { params: { ...params, load: at(1) }, rows: creepRows(null, null) };
    case "TEMPERATURE": return { params, rows: [20, 40, -10, 5, 20].flatMap((t) => five.map((load) => row({ condition: `${t} °C`, setpoint: t, load }))) };
    case "DAMP_HEAT": return { params, rows: ["Initial 20 °C / 50 %RH", "Exposed 40 °C / 85 %RH", "Recovery 20 °C / 50 %RH"].flatMap((condition) => five.map((load) => row({ condition, load }))) };
    case "VOLTAGE": return { params, rows: ["Nominal 230 V", "Low 195.5 V (−15 %)", "High 253 V (+10 %)"].flatMap((condition) => [tidy(10 * ctx.instrument.e), at(0.75)].map((load) => row({ condition, load }))) };
    case "TARE": return { params, rows: standard.slice(0, 5).map((load) => row({ tare: at(0.25), load })) };
    case "TILTING": return { params, rows: ["Forward", "Backward", "Left", "Right"].flatMap((direction) => [0, at(0.25), at(1)].map((load) => row({ direction, load }))) };
    case "WARMUP": return { params, rows: [0, 5, 15, 30].map((minute) => row({ minute, load: at(1) })) };
    case "SPAN_STABILITY": return { params, rows: Array.from({ length: 8 }, () => row({ load: at(1) })) };
    case "ENDURANCE": return { params, rows: standard.slice(1).map((load) => row({ load })) };
    case "DISTURBANCE": return { params, rows: ["AC mains dips and interruptions", "Bursts, power lines", "Bursts, signal lines", "Surge", "Electrostatic discharge", "Radiated RF fields", "Conducted RF fields"].map((disturbance) => row({ disturbance, load: at(0.1) })) };
    case "OTHER": return { params, rows: [row({ parameter: `Zero-setting accuracy (≤ 0.25e), ${ctx.instrument.unit}`, limit: tidy(0.25 * ctx.instrument.e) })] };
  }
}

/** Realistic passing observations for demonstrations and seed data. */
export function exampleData(code: TestCode, ctx: CalcContext): TestData {
  const data = blankData(code, ctx);
  const { e } = ctx.instrument;
  const { at } = loadsFor(ctx);
  // Offsets stay below 0.5e, the tightest MPE.
  const offset = (i: number) => tidy([0, 0.2, 0, 0.4, 0.2, 0][i % 6] * e);
  const add = (a: unknown, b: number) => tidy(Number(a) + b);
  switch (code) {
    case "PRELIMINARY": data.rows.forEach((r) => (r.answer = "yes")); break;
    case "LINEARITY":
    case "HYSTERESIS": data.rows.forEach((r, i) => { r.up = add(r.load, offset(i)); r.down = add(r.load, offset(i + 1)); }); break;
    case "REPEATABILITY": data.rows.forEach((r, i) => (r.indication = add(data.params.load, offset(i)))); break;
    case "ECCENTRIC": data.rows.forEach((r, i) => (r.indication = add(r.load, offset(i)))); break;
    case "CREEP": data.rows = creepRows(at(1), 0); break;
    case "TEMPERATURE":
    case "DAMP_HEAT":
    case "VOLTAGE": data.rows.forEach((r, i) => { r.zero = 0; r.indication = add(r.load, offset(i)); }); break;
    case "TARE": data.rows.forEach((r, i) => (r.indication = add(r.load, offset(i)))); break;
    case "TILTING": data.rows.forEach((r) => { r.reference = Number(r.load); r.tilted = add(r.load, tidy(0.2 * e)); }); break;
    case "WARMUP":
    case "SPAN_STABILITY": data.rows.forEach((r, i) => { r.zero = 0; r.indication = add(r.load, tidy([0, 0.2][i % 2] * e)); }); break;
    case "ENDURANCE": data.rows.forEach((r) => { r.before = Number(r.load); r.after = add(r.load, tidy(0.2 * e)); }); break;
    case "DISTURBANCE": data.rows.forEach((r) => { r.without = Number(r.load); r.during = Number(r.load); }); break;
    case "OTHER": data.rows.forEach((r) => (r.measured = tidy(0.1 * e))); break;
  }
  return data;
}
