import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_MPE_BANDS, TEST_CATALOG, TEST_SPECS, evaluateTest, overallResult, toNum,
  type CalcContext, type ComputedRow, type TestMeta, type Verdict,
} from "@/lib/oiml";
import {
  DEFAULT_TEMPLATE, fmtDate, toBands, toInstrument,
  type Attachment, type InstrumentRow, type Lab, type Manufacturer, type MpeRow, type Observation,
  type Report, type ReportTemplate, type Settings, type Signature,
} from "@/lib/db";

export interface Bundle {
  report: Report; instrument: InstrumentRow; manufacturer: Manufacturer; lab: Lab;
  observations: Observation[]; attachments: Attachment[]; signatures: Signature[]; mpe: MpeRow[]; settings: Settings;
}

/** Everything needed to show a report. Submitted reports use the frozen snapshot. */
export async function loadReport(db: SupabaseClient, id: string): Promise<Bundle | null> {
  const { data } = await db.from("test_reports")
    .select("*, instruments(*), manufacturers(*), labs(*), test_observations(*), attachments(*), signatures(*)")
    .eq("id", id).maybeSingle();
  if (!data) return null;
  const { instruments, manufacturers, labs, test_observations, attachments, signatures, ...report } = data;
  const snap = (report as Report).snapshot;
  let mpe: MpeRow[] = snap?.mpe ?? [];
  let settings: Settings = snap?.settings ?? {};
  if (!snap) {
    const [m, s] = await Promise.all([db.from("mpe_tables").select("*").eq("is_active", true), db.from("app_settings").select("key,value")]);
    mpe = (m.data ?? []) as MpeRow[];
    settings = Object.fromEntries((s.data ?? []).map((r) => [r.key, r.value])) as Settings;
  }
  return {
    report: report as Report,
    instrument: snap?.instrument ?? instruments,
    manufacturer: snap?.manufacturer ?? manufacturers,
    lab: snap?.lab ?? labs,
    observations: test_observations, attachments, signatures, mpe, settings,
  };
}

export const catalogFor = (settings: Settings): TestMeta[] =>
  settings.mandatory_tests
    ? TEST_CATALOG.map((t) => ({ ...t, mandatory: settings.mandatory_tests!.includes(t.code) }))
    : TEST_CATALOG;

export function contextFor(instrument: InstrumentRow, mpe: MpeRow[], inService: boolean): CalcContext {
  const bands = toBands(mpe);
  return { instrument: toInstrument(instrument), bands: bands.length ? bands : DEFAULT_MPE_BANDS, inService };
}

export interface Section {
  meta: TestMeta; verdict: Verdict; head: string[]; rows: { cells: string[]; state: ComputedRow["state"] }[];
  params: [string, string][]; notes: string[]; remarks: string; naJustification: string; weights: string;
}

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

/** One description of the report that the screen, PDF, Word and Excel outputs all render. */
export function buildReport(b: Bundle) {
  const ctx = contextFor(b.instrument, b.mpe, b.report.in_service);
  const catalog = catalogFor(b.settings);
  const sections: Section[] = [];
  const outcomes = [];

  for (const meta of catalog) {
    const obs = b.observations.find((o) => o.test_code === meta.code);
    if (!obs) continue;
    const spec = TEST_SPECS[meta.code];
    const data = obs.observations;
    const evaluation = evaluateTest(meta.code, data, ctx);
    const verdict: Verdict = obs.result === "na" ? "na" : evaluation.verdict;
    outcomes.push({ code: meta.code, verdict, naJustification: obs.na_justification });
    const isAnswer = meta.code === "PRELIMINARY";
    sections.push({
      meta, verdict,
      head: [...spec.columns.map((c) => c.label), ...spec.computed.map((c) => c.label), "Verdict"],
      rows: verdict === "na" ? [] : (data.rows ?? []).map((row, i) => ({
        cells: [
          ...spec.columns.map((c) => (c.type === "answer" ? show(row[c.key]).toUpperCase() : show(row[c.key]))),
          ...(evaluation.computed[i]?.cells ?? []),
          evaluation.computed[i]?.state ? (isAnswer ? (evaluation.computed[i].state === "pass" ? "OK" : "NOT OK") : evaluation.computed[i].state.toUpperCase()) : "—",
        ],
        state: evaluation.computed[i]?.state ?? "",
      })),
      params: spec.params.map((p) => [p.label, show(toNum(data.params?.[p.key]))]),
      notes: verdict === "na" ? [] : evaluation.notes,
      remarks: obs.engineer_remarks, naJustification: obs.na_justification, weights: obs.standard_weights,
    });
  }

  const overall = overallResult(outcomes, catalog);
  const failedClauses = overall.failed.map((c) => {
    const t = catalog.find((x) => x.code === c)!;
    return `${t.title} (cl. ${t.clause})`;
  });
  const conclusion = overall.result === "pass" ? "PASS — Recommended for Model Approval"
    : overall.result === "fail" ? "FAIL — Not recommended for Model Approval"
    : "INCOMPLETE — Testing not finished";
  const template: ReportTemplate = b.settings.report_template ?? DEFAULT_TEMPLATE;
  const i = b.instrument;

  return {
    ctx, catalog, sections, overall, failedClauses, conclusion, template,
    summary: catalog.map((t) => {
      const s = sections.find((x) => x.meta.code === t.code);
      return { clause: t.clause, title: t.title, requirement: t.requirement, verdict: (s?.verdict ?? (t.mandatory ? "pending" : "skipped")) as Verdict | "skipped", mandatory: t.mandatory };
    }),
    applicant: [
      ["Manufacturer", b.manufacturer.name],
      ["Applicant", show(b.manufacturer.applicant_name)],
      ["Address", [b.manufacturer.address, b.manufacturer.city, b.manufacturer.state, b.manufacturer.pin, b.manufacturer.country].filter(Boolean).join(", ")],
      ["Contact", [b.manufacturer.email, b.manufacturer.phone].filter(Boolean).join(" · ") || "—"],
      ["GSTIN", show(b.manufacturer.gstin)],
    ] as [string, string][],
    description: [
      ["Instrument type", i.instrument_type], ["Model", i.model_no], ["Serial number", i.serial_no],
      ["Accuracy class", i.accuracy_class], ["Max", `${i.max_capacity} ${i.unit}`], ["Min", `${i.min_capacity} ${i.unit}`],
      ["e", `${i.e} ${i.unit}`], ["d", `${i.d} ${i.unit}`], ["n = Max / e", String(Number(i.n_max))],
      ["Load receptor", show(i.load_receptor)], ["Power supply", show(i.power_supply)],
      ["Temperature range", `${i.temp_min} °C to ${i.temp_max} °C`], ["Country of manufacture", i.manufacturer_country],
    ] as [string, string][],
    conditions: [
      ["Test period", `${fmtDate(b.report.test_date_from)} to ${fmtDate(b.report.test_date_to)}`],
      ["Ambient temperature", b.report.env_temp === null ? "—" : `${b.report.env_temp} °C`],
      ["Relative humidity", b.report.env_humidity === null ? "—" : `${b.report.env_humidity} %RH`],
      ["Atmospheric pressure", b.report.atmospheric_pressure === null ? "—" : `${b.report.atmospheric_pressure} hPa`],
      ["MPE basis", b.report.in_service ? "In-service inspection (2 × initial MPE)" : "Initial verification"],
    ] as [string, string][],
    weights: b.report.standard_weights.map((w) => [w.denomination, w.accuracy, w.certificate]),
  };
}
export type ReportModel = ReturnType<typeof buildReport>;
