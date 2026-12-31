export type AccuracyClass = "I" | "II" | "III" | "IIII";
export type MassUnit = "mg" | "g" | "kg" | "t";
export type Verdict = "pass" | "fail" | "pending" | "na";

export type TestCode =
  | "PRELIMINARY" | "LINEARITY" | "REPEATABILITY" | "ECCENTRIC" | "HYSTERESIS"
  | "CREEP" | "TEMPERATURE" | "DAMP_HEAT" | "VOLTAGE" | "OTHER"
  | "TARE" | "TILTING" | "WARMUP" | "SPAN_STABILITY" | "ENDURANCE" | "DISTURBANCE";

/** One band of the maximum-permissible-error table (mirrors the `mpe_tables` rows). */
export interface MpeBand {
  accuracyClass: AccuracyClass;
  /** Exclusive lower bound in e, except for the first band which includes zero. */
  fromN: number;
  /** Inclusive upper bound in e; null = no upper limit. */
  toN: number | null;
  factor: number;
}

/** All masses are expressed in `unit`. */
export interface Instrument {
  accuracyClass: AccuracyClass;
  max: number;
  min: number;
  e: number;
  d: number;
  unit: MassUnit;
}

export interface CalcContext {
  instrument: Instrument;
  bands: MpeBand[];
  /** In-service inspection doubles the initial-verification MPE (R 76-1, 3.5.2). */
  inService?: boolean;
}

export type Num = number | null;

export interface PointResult {
  load: number;
  n: number;
  mpe: number;
  error: number;
  corrected: number;
  pass: boolean;
}

export interface ChecklistRow { item: string; answer: "yes" | "no" | "na" | null; remarks?: string }
export interface LinearityRow { load: Num; up: Num; down: Num; deltaUp?: Num; deltaDown?: Num }
export interface RepeatabilityRow { indication: Num; delta?: Num }
export interface EccentricRow { position: string; load: Num; indication: Num; zeroError?: Num; delta?: Num }
export interface HysteresisRow { load: Num; up: Num; down: Num }
export interface EnvRow {
  /** Temperature in °C, voltage in V, or a stage label. */
  condition: string;
  setpoint?: Num;
  zero: Num;
  load: Num;
  indication: Num;
}
export interface TiltRow { load: Num; reference: Num; tilted: Num }
export interface EnduranceRow { load: Num; before: Num; after: Num }
export interface DisturbanceRow { load: Num; without: Num; during: Num; detected: boolean }
export interface OtherRow { parameter: string; measured: Num; limit: Num; remarks?: string }

export const CREEP_MINUTES = [0, 1, 2, 5, 10, 15, 20, 30] as const;
export const RETURN_MINUTES = [1, 2, 5, 10] as const;

export interface CreepData {
  load: Num;
  /** Indications keyed by minute after loading. */
  readings: Record<string, Num>;
  /** Only needed when the 30-minute criteria are not met. */
  fourHour?: Num;
  zeroBefore: Num;
  zeroReturn: Record<string, Num>;
}
