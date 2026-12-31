import type { TestCode, Verdict } from "./types";

export interface TestMeta {
  code: TestCode;
  title: string;
  clause: string;
  requirement: string;
  mandatory: boolean;
}

/** Default rule set; the settings table may override `mandatory`. Clauses refer to R 76-1:2006. */
export const TEST_CATALOG: TestMeta[] = [
  { code: "PRELIMINARY", title: "Preliminary examination", clause: "7.1, A.1–A.3", requirement: "Markings, construction and sealing as declared", mandatory: true },
  { code: "LINEARITY", title: "Weighing performance", clause: "3.5.1, A.4.4", requirement: "|Ec| ≤ MPE, loading and unloading", mandatory: true },
  { code: "REPEATABILITY", title: "Repeatability", clause: "3.6.1, A.4.10", requirement: "Each |Ec| ≤ MPE and max − min ≤ |MPE|", mandatory: true },
  { code: "ECCENTRIC", title: "Eccentric loading", clause: "3.6.2, A.4.7", requirement: "|Ec| ≤ MPE at every position", mandatory: true },
  { code: "HYSTERESIS", title: "Hysteresis", clause: "A.4.4.1", requirement: "|I down − I up| ≤ MPE", mandatory: false },
  { code: "CREEP", title: "Creep and zero return", clause: "3.9.4, A.4.11", requirement: "Creep ≤ 0.5e in 30 min (≤ 0.2e from 15–30 min); zero return ≤ 0.5e", mandatory: true },
  { code: "TEMPERATURE", title: "Temperature", clause: "3.9.2, A.5.3", requirement: "|Ec| ≤ MPE; zero drift ≤ 1e per 5 °C (Class I: per 1 °C)", mandatory: true },
  { code: "DAMP_HEAT", title: "Damp heat, steady state", clause: "B.2", requirement: "|Ec| ≤ MPE before, during and after exposure", mandatory: false },
  { code: "VOLTAGE", title: "Voltage variation", clause: "3.9.3, A.5.4", requirement: "|Ec| ≤ MPE at supply limits", mandatory: true },
  { code: "TARE", title: "Tare weighing", clause: "3.5.3.3, A.4.6", requirement: "Net |Ec| ≤ MPE at every tare value", mandatory: false },
  { code: "TILTING", title: "Tilting", clause: "3.9.1, A.5.1", requirement: "Change on tilting ≤ 2e at no load, ≤ MPE loaded", mandatory: false },
  { code: "WARMUP", title: "Warm-up time", clause: "5.3.5, A.5.2", requirement: "|Ec| ≤ MPE at 0, 5, 15 and 30 min", mandatory: false },
  { code: "DISTURBANCE", title: "Electromagnetic disturbances", clause: "5.1.1, B.3", requirement: "Change ≤ e, or the fault is detected and acted on", mandatory: false },
  { code: "SPAN_STABILITY", title: "Span stability", clause: "B.4", requirement: "Error variation ≤ half of e or of MPE, whichever is greater", mandatory: false },
  { code: "ENDURANCE", title: "Endurance", clause: "3.9.4.3, A.6", requirement: "Durability error ≤ MPE after 100 000 loadings", mandatory: false },
  { code: "OTHER", title: "Zero-setting and other", clause: "4.5.2, A.4.2.3", requirement: "Measured value within stated limit", mandatory: false },
];

export interface TestOutcome { code: TestCode; verdict: Verdict; naJustification?: string }

export function overallResult(outcomes: TestOutcome[], catalog: TestMeta[] = TEST_CATALOG) {
  const byCode = new Map(outcomes.map((o) => [o.code, o]));
  const failed: TestCode[] = [];
  const outstanding: TestCode[] = [];
  let passed = 0;

  for (const test of catalog) {
    const outcome = byCode.get(test.code);
    // A recorded failure counts even for optional tests.
    if (outcome?.verdict === "fail") { failed.push(test.code); continue; }
    if (outcome?.verdict === "pass") { passed++; continue; }
    if (!test.mandatory) continue;
    if (outcome?.verdict === "na" && outcome.naJustification?.trim()) continue;
    outstanding.push(test.code);
  }

  const result: "pass" | "fail" | "pending" =
    failed.length ? "fail" : outstanding.length === 0 && passed > 0 ? "pass" : "pending";
  return { result, failed, outstanding };
}
