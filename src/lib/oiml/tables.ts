import { mpeFor, tidy } from "./mpe";
import {
  evaluateCreep, evaluateDisturbance, evaluateEccentric, evaluateEndurance, evaluateSpanStability, evaluateTilting, evaluateHysteresis, evaluateInfluence, evaluateLinearity,
  evaluateOther, evaluatePreliminary, evaluateRepeatability, evaluateTemperature,
} from "./tests";
import {
  CREEP_MINUTES, RETURN_MINUTES,
  type CalcContext, type ChecklistRow, type Num, type PointResult, type TestCode, type Verdict,
} from "./types";

export type Cell = string | number | null;
export type DataRow = Record<string, Cell>;
/** The stored shape of `test_observations.observations`, identical for every test. */
export interface TestData { params: Record<string, Num>; rows: DataRow[] }

export interface Column { key: string; label: string; type: "number" | "text" | "answer" | "label" }
export interface ComputedRow { cells: string[]; state: "pass" | "fail" | "" }
export interface Evaluation { verdict: Verdict; computed: ComputedRow[]; notes: string[] }
export interface TestSpec {
  params: { key: string; label: string }[];
  columns: Column[];
  computed: { label: string; formula?: string }[];
  /** Rows may be added and removed by the engineer. */
  dynamic: boolean;
  blank: DataRow;
}

const col = (key: string, label: string, type: Column["type"] = "number"): Column => ({ key, label, type });
const E = { label: "E", formula: "E = I − L, or I + ½e − ΔL − L when ΔL is recorded" };
const Ec = { label: "Ec", formula: "Ec = E − E0" };
const MPE = { label: "MPE", formula: "Table 6: factor × e, by n = L/e" };

const envSpec = (conditionLabel: string, withSetpoint: boolean): TestSpec => ({
  params: [],
  columns: [
    col("condition", conditionLabel, "text"),
    ...(withSetpoint ? [col("setpoint", "Setpoint °C")] : []),
    col("zero", "Zero indication"), col("load", "Load L"), col("indication", "Indication I"),
  ],
  computed: [Ec, MPE, ...(withSetpoint ? [{ label: "Zero drift", formula: "|Δzero| scaled to 5 °C (Class I: 1 °C), limit 1e" }] : [])],
  dynamic: true,
  blank: { condition: "", setpoint: null, zero: null, load: null, indication: null },
});

export const TEST_SPECS: Record<TestCode, TestSpec> = {
  PRELIMINARY: {
    params: [], dynamic: true, computed: [],
    columns: [col("item", "Requirement", "text"), col("answer", "Complies?", "answer"), col("remarks", "Remarks", "text")],
    blank: { item: "", answer: null, remarks: "" },
  },
  LINEARITY: {
    params: [{ key: "zeroError", label: "Zero error E0" }],
    columns: [col("load", "Load L"), col("up", "Indication ↑"), col("deltaUp", "ΔL ↑"), col("down", "Indication ↓"), col("deltaDown", "ΔL ↓")],
    computed: [{ ...Ec, label: "Ec ↑" }, { ...Ec, label: "Ec ↓" }, MPE, { label: "Hysteresis", formula: "E↓ − E↑" }],
    dynamic: true, blank: { load: null, up: null, deltaUp: null, down: null, deltaDown: null },
  },
  REPEATABILITY: {
    params: [{ key: "load", label: "Test load" }, { key: "zeroError", label: "Zero error E0" }],
    columns: [col("indication", "Indication I"), col("delta", "ΔL")],
    computed: [E, Ec, MPE], dynamic: true, blank: { indication: null, delta: null },
  },
  ECCENTRIC: {
    params: [], dynamic: true,
    columns: [col("position", "Position", "text"), col("load", "Load L"), col("zeroError", "E0"), col("indication", "Indication I"), col("delta", "ΔL")],
    computed: [E, Ec, MPE], blank: { position: "", load: null, zeroError: 0, indication: null, delta: null },
  },
  HYSTERESIS: {
    params: [], dynamic: true,
    columns: [col("load", "Load L"), col("up", "Indication ↑"), col("down", "Indication ↓")],
    computed: [{ label: "I↓ − I↑" }, MPE], blank: { load: null, up: null, down: null },
  },
  CREEP: {
    params: [{ key: "load", label: "Test load" }, { key: "zeroBefore", label: "Zero before loading" }, { key: "fourHour", label: "Indication at 4 h (only if asked)" }],
    columns: [col("stage", "Stage", "label"), col("minute", "Minute", "label"), col("indication", "Indication I")],
    computed: [{ label: "Change", formula: "Loaded: I(t) − I(0). Unloaded: zero − zero before" }],
    dynamic: false, blank: { stage: "Loaded", minute: 0, indication: null },
  },
  TEMPERATURE: envSpec("Temperature step", true),
  DAMP_HEAT: envSpec("Stage", false),
  VOLTAGE: envSpec("Supply condition", false),
  TARE: {
    params: [], dynamic: true,
    columns: [col("tare", "Tare value"), col("load", "Net load L"), col("zeroError", "E0"), col("indication", "Net indication I"), col("delta", "ΔL")],
    computed: [E, Ec, MPE], blank: { tare: null, load: null, zeroError: 0, indication: null, delta: null },
  },
  TILTING: {
    params: [], dynamic: true,
    columns: [col("direction", "Tilt direction", "text"), col("load", "Load L"), col("reference", "Level indication"), col("tilted", "Tilted indication")],
    computed: [{ label: "Difference", formula: "Tilted − level" }, { label: "Limit", formula: "No load: 2e (none for class II). Loaded: MPE" }],
    blank: { direction: "", load: null, reference: null, tilted: null },
  },
  WARMUP: {
    params: [], dynamic: false,
    columns: [col("minute", "Minutes after switch-on", "label"), col("zero", "Zero error E0"), col("load", "Load L"), col("indication", "Indication I")],
    computed: [Ec, MPE], blank: { minute: 0, zero: null, load: null, indication: null },
  },
  SPAN_STABILITY: {
    params: [], dynamic: true,
    columns: [col("condition", "Date and time", "text"), col("zero", "Zero error E0"), col("load", "Load L"), col("indication", "Indication I")],
    computed: [Ec, MPE], blank: { condition: "", zero: null, load: null, indication: null },
  },
  ENDURANCE: {
    params: [], dynamic: true,
    columns: [col("load", "Load L"), col("before", "Indication before"), col("after", "Indication after")],
    computed: [{ label: "Durability error", formula: "After − before" }, MPE], blank: { load: null, before: null, after: null },
  },
  DISTURBANCE: {
    params: [], dynamic: true,
    columns: [col("disturbance", "Disturbance", "text"), col("load", "Test load"), col("without", "Without"), col("during", "During"), col("detected", "Fault detected?", "answer"), col("remarks", "Remarks", "text")],
    computed: [{ label: "Difference", formula: "During − without, limit e unless the fault is detected and acted on" }],
    blank: { disturbance: "", load: null, without: null, during: null, detected: null, remarks: "" },
  },
  OTHER: {
    params: [], dynamic: true,
    columns: [col("parameter", "Parameter", "text"), col("measured", "Measured"), col("limit", "Limit (±)"), col("remarks", "Remarks", "text")],
    computed: [], blank: { parameter: "", measured: null, limit: null, remarks: "" },
  },
};

export const toNum = (v: Cell | undefined): Num => {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const decimals = (x: number) => (String(tidy(x)).split(".")[1] ?? "").length;

export function makeFormatter(e: number) {
  const base = Math.min(decimals(e) + 1, 6);
  return (v: Num, signed = false): string => {
    if (v === null) return "—";
    const s = tidy(v).toFixed(Math.max(base, Math.min(decimals(v), base + 2, 6)));
    return signed && v >= 0 ? `+${s}` : s;
  };
}

export function evaluateTest(code: TestCode, data: TestData, ctx: CalcContext): Evaluation {
  const rows = data.rows ?? [];
  const p = data.params ?? {};
  const f = makeFormatter(ctx.instrument.e);
  const state = (pass: boolean | undefined): ComputedRow["state"] => (pass === undefined ? "" : pass ? "pass" : "fail");
  const mpeText = (load: Num) => (load === null ? "—" : `±${f(mpeFor(load, ctx).mpe)}`);
  const point = (r: PointResult | null, load: Num): ComputedRow =>
    ({ cells: [r ? f(r.error, true) : "—", r ? f(r.corrected, true) : "—", mpeText(load)], state: state(r?.pass) });

  const point2 = (r: PointResult | null, load: Num): ComputedRow =>
    ({ cells: [r ? f(r.corrected, true) : "—", mpeText(load)], state: state(r?.pass) });

  switch (code) {
    case "PRELIMINARY": {
      const list = rows.map((r) => ({ item: String(r.item ?? ""), answer: (r.answer || null) as ChecklistRow["answer"] }));
      const res = evaluatePreliminary(list);
      return {
        verdict: res.verdict,
        computed: list.map((r) => ({ cells: [], state: r.answer === "yes" ? "pass" : r.answer === "no" ? "fail" : "" })),
        notes: [`${res.answered} of ${list.length} items answered`],
      };
    }
    case "LINEARITY": {
      const res = evaluateLinearity(rows.map((r) => ({
        load: toNum(r.load), up: toNum(r.up), down: toNum(r.down), deltaUp: toNum(r.deltaUp), deltaDown: toNum(r.deltaDown),
      })), ctx, toNum(p.zeroError) ?? 0);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r, i) => {
          const pts = [r.up, r.down].filter((x): x is PointResult => x !== null);
          return {
            cells: [r.up ? f(r.up.corrected, true) : "—", r.down ? f(r.down.corrected, true) : "—", mpeText(toNum(rows[i].load)), f(r.hysteresis, true)],
            state: pts.length ? state(pts.every((x) => x.pass)) : "",
          };
        }),
        notes: ["Each load read ascending and descending. Type examination needs at least 10 loads for the initial error, other weighing tests at least 5."],
      };
    }
    case "REPEATABILITY": {
      const load = toNum(p.load);
      const res = evaluateRepeatability(load, rows.map((r) => ({ indication: toNum(r.indication), delta: toNum(r.delta) })), ctx, toNum(p.zeroError) ?? 0);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r) => point(r, load)),
        notes: [
          `Spread (max − min) ${f(res.spread)} against limit ${f(res.mpe)}: ${res.spreadPass ? "within" : "exceeds"}`,
          `Standard deviation σ = ${f(res.sigma)} (information only)`,
          `At least ${res.required} weighings required for this capacity (R 76-1, A.4.10)`,
          "Type examination needs a second series near Max: record it in the remarks.",
        ],
      };
    }
    case "ECCENTRIC": {
      const res = evaluateEccentric(rows.map((r) => ({
        position: String(r.position ?? ""), load: toNum(r.load), indication: toNum(r.indication), zeroError: toNum(r.zeroError), delta: toNum(r.delta),
      })), ctx);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r, i) => point(r, toNum(rows[i].load))),
        notes: [`Recommended load ≈ Max/3 = ${f(ctx.instrument.max / 3)} ${ctx.instrument.unit}; at least 4 positions.`],
      };
    }
    case "HYSTERESIS": {
      const res = evaluateHysteresis(rows.map((r) => ({ load: toNum(r.load), up: toNum(r.up), down: toNum(r.down) })), ctx);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r, i) => ({ cells: [r ? f(r.difference, true) : "—", mpeText(toNum(rows[i].load))], state: state(r?.pass) })),
        notes: [],
      };
    }
    case "CREEP": {
      const readings: Record<string, Num> = {};
      const zeroReturn: Record<string, Num> = {};
      rows.forEach((r) => { (r.stage === "Unloaded" ? zeroReturn : readings)[String(r.minute)] = toNum(r.indication); });
      const res = evaluateCreep({ load: toNum(p.load), readings, zeroReturn, zeroBefore: toNum(p.zeroBefore), fourHour: toNum(p.fourHour) }, ctx);
      const { e, unit } = ctx.instrument;
      return {
        verdict: res.verdict,
        computed: rows.map((r) => {
          const i = (r.stage === "Unloaded" ? RETURN_MINUTES : CREEP_MINUTES).findIndex((m) => m === Number(r.minute));
          const v = (r.stage === "Unloaded" ? res.returns : res.drifts)[i] ?? null;
          return { cells: [f(v, true)], state: "" };
        }),
        notes: [
          `Largest change in 30 min ${f(res.maxDrift)} (limit 0.5e = ${f(0.5 * e)} ${unit})`,
          `Change from 15 to 30 min ${f(res.lateDrift)} (limit 0.2e = ${f(0.2 * e)} ${unit})`,
          `Creep: ${res.creep}. Zero return: ${res.zeroReturn} (limit 0.5e)`,
          ...(res.fourHourRequired ? ["The 30-minute limit is exceeded: record the 4-hour indication (limit = MPE)."] : []),
        ],
      };
    }
    case "TEMPERATURE":
    case "DAMP_HEAT":
    case "VOLTAGE": {
      const env = rows.map((r) => ({
        condition: String(r.condition ?? ""), setpoint: toNum(r.setpoint), zero: toNum(r.zero), load: toNum(r.load), indication: toNum(r.indication),
      }));
      const temp = code === "TEMPERATURE" ? evaluateTemperature(env, ctx) : null;
      const res = temp ?? evaluateInfluence(env, ctx);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r, i) => {
          const load = env[i].load;
          const drift = temp?.zeroDrift[i];
          const cells = [r ? f(r.corrected, true) : "—", mpeText(load), ...(temp ? [drift ? `${f(drift.perStep)} / ${drift.step} °C` : "—"] : [])];
          return { cells, state: r ? state(r.pass && drift?.pass !== false) : "" };
        }),
        notes: ["Ec is the error at load less the error at zero."],
      };
    }
    case "TARE": {
      const res = evaluateEccentric(rows.map((r) => ({
        position: "", load: toNum(r.load), indication: toNum(r.indication), zeroError: toNum(r.zeroError), delta: toNum(r.delta),
      })), ctx);
      const complete = res.rows.length >= 5 && res.rows.every(Boolean);
      return {
        verdict: res.verdict === "fail" ? "fail" : complete ? "pass" : "pending",
        computed: res.rows.map((r, i) => point(r, toNum(rows[i].load))),
        notes: ["At least 5 load steps. Subtractive tare: one tare value between 1/3 and 2/3 of maximum; additive: about 1/3 and all of it."],
      };
    }
    case "TILTING": {
      const res = evaluateTilting(rows.map((r) => ({ load: toNum(r.load), reference: toNum(r.reference), tilted: toNum(r.tilted) })), ctx);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r) => ({
          cells: [r ? f(r.difference, true) : "—", r ? (r.limit === null ? "none" : `±${f(r.limit)}`) : "—"], state: state(r?.pass),
        })),
        notes: [
          "Tilt to the level indicator's limit, or 50/1000 if there is none. Zero at no load in each position before loading.",
          "Not applicable to class I, fixed installations or suspended instruments: mark N/A.",
        ],
      };
    }
    case "WARMUP": {
      const res = evaluateInfluence(rows.map((r) => ({ condition: "", zero: toNum(r.zero), load: toNum(r.load), indication: toNum(r.indication) })), ctx, 4);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r, i) => point2(r, toNum(rows[i].load))),
        notes: ["Disconnect for at least 8 hours first. Load close to Max when stable, then after 5, 15 and 30 minutes."],
      };
    }
    case "SPAN_STABILITY": {
      const res = evaluateSpanStability(rows.map((r) => ({ condition: "", zero: toNum(r.zero), load: toNum(r.load), indication: toNum(r.indication) })), ctx);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r, i) => point2(r, toNum(rows[i].load))),
        notes: [
          `Variation of errors ${f(res.variation)} against limit ${f(res.limit)}`,
          "At least 8 measurements near Max, spread over the test period (up to 28 days). Not applicable to class I.",
        ],
      };
    }
    case "ENDURANCE": {
      const res = evaluateEndurance(rows.map((r) => ({ load: toNum(r.load), before: toNum(r.before), after: toNum(r.after) })), ctx);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r, i) => ({ cells: [r ? f(r.durability, true) : "—", mpeText(toNum(rows[i].load))], state: state(r?.pass) })),
        notes: ["Weighing test before and after 100 000 loadings at about 50 % of Max. Classes II to IIII with Max up to 100 kg."],
      };
    }
    case "DISTURBANCE": {
      const res = evaluateDisturbance(rows.map((r) => ({ load: toNum(r.load), without: toNum(r.without), during: toNum(r.during), detected: r.detected === "yes" })), ctx);
      return {
        verdict: res.verdict,
        computed: res.rows.map((r) => ({ cells: [r ? f(r.difference, true) : "—"], state: state(r?.pass) })),
        notes: ["Record the severity levels and equipment used in the remarks. Remove rows that do not apply and say why."],
      };
    }
    case "OTHER": {
      const res = evaluateOther(rows.map((r) => ({ parameter: String(r.parameter ?? ""), measured: toNum(r.measured), limit: toNum(r.limit) })));
      return { verdict: res.verdict, computed: res.rows.map((r) => ({ cells: [], state: state(r?.pass) })), notes: [] };
    }
  }
}

