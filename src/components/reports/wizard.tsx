"use client";
import { Check, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Field, PageHeader, Panel, Pill, Table } from "@/components/common";
import { EntityForm, type Values } from "@/components/entities";
import { Attachments, SignatureBox } from "@/components/reports/files-panel";
import { TestEditor, newObservation } from "@/components/reports/test-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { TEST_CATALOG, evaluateTest, type TestCode } from "@/lib/oiml";
import { buildReport, type Bundle } from "@/lib/report";
import type { Lab, Observation, Profile, Report, StandardWeight } from "@/lib/db";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export const STEPS = ["Manufacturer", "Instrument", "Laboratory", "Test observations", "Files & signatures", "Review & submit"];

export function Stepper({ step, onStep }: { step: number; onStep?: (n: number) => void }) {
  return (
    <ol className="mb-4 grid grid-cols-6 border bg-card">
      {STEPS.map((label, i) => (
        <li key={label} className="border-r last:border-0">
          <button type="button" disabled={!onStep} onClick={() => onStep?.(i + 1)} aria-current={step === i + 1 ? "step" : undefined}
            className={cn("flex w-full items-center justify-center gap-2 px-1 py-2 text-xs uppercase tracking-wider transition-colors duration-200", step === i + 1 ? "bg-graphite text-white" : "enabled:hover:bg-muted")}>
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border font-mono", step === i + 1 && "border-primary bg-primary text-black")}>
              {step > i + 1 ? <Check className="size-3" /> : i + 1}
            </span>
            <span className="hidden lg:inline">{label}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export function Wizard({ bundle, me, labs, makers, initialStep }: {
  bundle: Bundle; me: Profile; labs: Lab[]; makers: { id: string; name: string }[]; initialStep: number;
}) {
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const [report, setReport] = useState<Report>(bundle.report);
  const [observations, setObservations] = useState<Observation[]>(bundle.observations);
  const [attachments, setAttachments] = useState(bundle.attachments);
  const [signatures, setSignatures] = useState(bundle.signatures);
  const [test, setTest] = useState<TestCode>("PRELIMINARY");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const dirty = useRef({ report: false, tests: new Set<TestCode>() });
  const saveQueue = useRef<Promise<boolean>>(Promise.resolve(true));
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tick, setTick] = useState(0);

  const live: Bundle = useMemo(() => ({ ...bundle, report, observations, attachments, signatures }), [bundle, report, observations, attachments, signatures]);
  const model = useMemo(() => buildReport(live), [live]);

  // Sections 1–3, each test decided, files and the engineer's signature.
  const percent = useMemo(() => {
    const done = model.catalog.filter((t) => t.mandatory && !model.overall.outstanding.includes(t.code)).length;
    const total = model.catalog.filter((t) => t.mandatory).length;
    const env = report.test_date_from && report.env_temp !== null && report.env_humidity !== null ? 1 : 0;
    const extras = (attachments.length ? 1 : 0) + (signatures.some((s) => s.role === "tested_by") ? 1 : 0);
    return Math.round(((2 + env + done + extras) / (2 + 1 + total + 2)) * 100);
  }, [model, report, attachments, signatures]);

  const save = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const pending = { report: dirty.current.report, tests: [...dirty.current.tests] };
    dirty.current = { report: false, tests: new Set() };
    const persist = async () => {
    const db = supabase();
    const rows = observations.filter((o) => pending.tests.includes(o.test_code)).map((o) => ({
      report_id: o.report_id, test_code: o.test_code, test_title: o.test_title, clause_ref: o.clause_ref, observations: o.observations,
      summary: o.summary, result: o.result, na_justification: o.na_justification, engineer_remarks: o.engineer_remarks, standard_weights: o.standard_weights,
    }));
    const results = [];
    if (rows.length) results.push(await db.from("test_observations").upsert(rows, { onConflict: "report_id,test_code" }));
    results.push(await db.from("test_reports").update({
      lab_id: report.lab_id, test_date_from: report.test_date_from, test_date_to: report.test_date_to, env_temp: report.env_temp,
      env_humidity: report.env_humidity, atmospheric_pressure: report.atmospheric_pressure, standard_weights: report.standard_weights,
      remarks: report.remarks, in_service: report.in_service, completion_percent: percent, overall_result: model.overall.result,
      status: report.status === "draft" && observations.length ? "in_progress" : report.status,
    }).eq("id", report.id).select("id").single());
    const error = results.find((r) => r.error)?.error;
    if (error) {
      dirty.current.report ||= pending.report;
      pending.tests.forEach((code) => dirty.current.tests.add(code));
      setSaved("Not saved");
      toast.error(error.message);
      return false;
    }
    setSaved(`Saved ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`);
    return true;
    };
    const operation = saveQueue.current.then(persist).catch((error: unknown) => {
      dirty.current.report ||= pending.report;
      pending.tests.forEach((code) => dirty.current.tests.add(code));
      setSaved("Not saved");
      toast.error(error instanceof Error ? error.message : "Could not save the draft");
      return false;
    });
    saveQueue.current = operation;
    return operation;
  }, [observations, report, percent, model.overall.result]);

  // Debounced autosave after any edit.
  useEffect(() => {
    if (!tick) return;
    const timer = setTimeout(save, 1200);
    saveTimer.current = timer;
    return () => clearTimeout(timer);
  }, [tick, save]);

  const patch = (p: Partial<Report>) => { setReport((r) => ({ ...r, ...p })); dirty.current.report = true; setSaved("Unsaved changes"); setTick((t) => t + 1); };
  const setObservation = (next: Observation) => {
    setObservations((list) => [...list.filter((o) => o.test_code !== next.test_code), next]);
    dirty.current.tests.add(next.test_code); setSaved("Unsaved changes"); setTick((t) => t + 1);
  };

  const go = async (n: number) => {
    if (step === 3 && n > 3) {
      if (!report.test_date_from || !report.test_date_to) return void toast.error("Enter the test period");
      if (report.test_date_to < report.test_date_from) return void toast.error("The end date is before the start date");
      if (report.env_temp === null || report.env_humidity === null) return void toast.error("Enter ambient temperature and humidity");
      if (report.env_humidity < 0 || report.env_humidity > 100) return void toast.error("Humidity must be between 0 and 100 %RH");
    }
    if (dirty.current.report || dirty.current.tests.size) { if (!(await save())) return; }
    else if (!(await saveQueue.current)) return;
    setStep(n);
    window.history.replaceState(null, "", `?step=${n}`);
  };

  const submit = async () => {
    if (!report.test_date_from || !report.test_date_to || report.test_date_to < report.test_date_from ||
      report.env_temp === null || report.env_humidity === null || report.env_humidity < 0 || report.env_humidity > 100) {
      return void toast.error("Complete the test period and environment in step 3");
    }
    if (model.overall.outstanding.length) return void toast.error("Complete all mandatory tests before submitting");
    setBusy(true);
    model.sections.forEach((s) => dirty.current.tests.add(s.meta.code));
    if (await save()) {
      const { error } = await supabase().from("test_reports").update({ status: "submitted" }).eq("id", report.id);
      if (error) toast.error(error.message);
      else { toast.success("Submitted for approval"); router.push(`/reports/${report.id}`); router.refresh(); }
    }
    setBusy(false);
  };

  const meta = model.catalog.find((t) => t.code === test)!;
  const current = observations.find((o) => o.test_code === test) ?? newObservation(report.id, meta, model.ctx);
  const verdictOf = (code: TestCode) => {
    const o = observations.find((x) => x.test_code === code);
    return !o ? "pending" : o.result === "na" ? "na" : evaluateTest(code, o.observations, model.ctx).verdict;
  };
  const afterEntity = (n: number) => (saved_: Values) => {
    toast.success("Updated");
    if (saved_) router.refresh();
    setStep(n);
  };
  const setWeights = (w: StandardWeight[]) => patch({ standard_weights: w });
  const tested = signatures.find((s) => s.role === "tested_by");

  return (
    <>
      <PageHeader title={report.report_no} sub={`${bundle.instrument.model_no} · S/N ${bundle.instrument.serial_no} · Class ${bundle.instrument.accuracy_class}`}>
        <span role="status" className="self-center font-mono text-xs text-muted-foreground">{saved}</span>
        <div className="flex items-center gap-2 bg-graphite px-3 py-1 font-mono text-readout" title="Completion">
          <svg viewBox="0 0 36 36" className="size-8 -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15" fill="none" stroke="#33383c" strokeWidth="5" />
            <circle cx="18" cy="18" r="15" fill="none" stroke="#c9f2a8" strokeWidth="5" pathLength="100" strokeDasharray={`${percent} 100`} className="transition-[stroke-dasharray] duration-500 ease-out" />
          </svg>
          {percent}%
        </div>
        <Button variant="outline" onClick={save}>Save draft</Button>
      </PageHeader>
      {report.status === "rejected" && report.review_note && <p className="mb-3 border border-destructive bg-red-100 p-3 text-sm">Returned by Lab Head: {report.review_note}</p>}
      <Stepper step={step} onStep={go} />

      <div key={step} className="page-in">

      {step === 1 && (
        <Panel title="Manufacturer and applicant">
          <EntityForm entity="manufacturers" row={bundle.manufacturer as unknown as Values} submitLabel="Save & continue" onSaved={afterEntity(2)} />
        </Panel>
      )}
      {step === 2 && (
        <Panel title="Instrument specifications">
          <EntityForm entity="instruments" row={bundle.instrument as unknown as Values} submitLabel="Save & continue" onSaved={afterEntity(3)}
            options={{ manufacturer_id: makers.map((m) => ({ value: m.id, label: m.name })) }} />
        </Panel>
      )}
      {step === 3 && (
        <Panel title="Laboratory and environment">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Laboratory" className="sm:col-span-3">
              <NativeSelect className="w-full" value={report.lab_id} disabled><option value={report.lab_id}>{labs.find((l) => l.id === report.lab_id)?.name}</option></NativeSelect>
            </Field>
            <Field label="Test start date"><Input type="date" value={report.test_date_from ?? ""} onChange={(e) => patch({ test_date_from: e.target.value || null })} /></Field>
            <Field label="Test end date"><Input type="date" value={report.test_date_to ?? ""} onChange={(e) => patch({ test_date_to: e.target.value || null })} /></Field>
            <Field label="Ambient temperature °C"><Input type="number" step="any" defaultValue={report.env_temp ?? ""} onChange={(e) => patch({ env_temp: num(e.target.value) })} /></Field>
            <Field label="Relative humidity %RH"><Input type="number" step="any" defaultValue={report.env_humidity ?? ""} onChange={(e) => patch({ env_humidity: num(e.target.value) })} /></Field>
            <Field label="Pressure hPa"><Input type="number" step="any" defaultValue={report.atmospheric_pressure ?? ""} onChange={(e) => patch({ atmospheric_pressure: num(e.target.value) })} /></Field>
            <Field label="Which MPE applies">
              <NativeSelect className="w-full" value={report.in_service ? "1" : "0"} onChange={(e) => patch({ in_service: e.target.value === "1" })}>
                <option value="0">Initial verification / type evaluation</option><option value="1">In-service inspection (MPE doubled)</option>
              </NativeSelect>
            </Field>
          </div>
          <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-widest">Standard weights used</h3>
          {report.standard_weights.map((w, i) => (
            <div key={i} className="mb-2 flex flex-wrap gap-2">
              {(["denomination", "accuracy", "certificate"] as const).map((k) => (
                <Input key={k} aria-label={`${k} ${i + 1}`} placeholder={{ denomination: "Denomination, e.g. 20 kg × 2", accuracy: "Class, e.g. F1 or M1", certificate: "Calibration certificate no" }[k]}
                  className="w-56" value={w[k]} onChange={(e) => setWeights(report.standard_weights.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />
              ))}
              <Button variant="ghost" size="icon" aria-label={`Remove weight ${i + 1}`} onClick={() => setWeights(report.standard_weights.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setWeights([...report.standard_weights, { denomination: "", accuracy: "M1", certificate: "" }])}><Plus className="size-3.5" /> Add weight</Button>
        </Panel>
      )}
      {step === 4 && (
        <>
          <div role="tablist" aria-label="Tests" className="mb-3 flex flex-wrap border-l border-t bg-card">
            {TEST_CATALOG.map((t) => {
              const v = verdictOf(t.code);
              return (
                <button key={t.code} role="tab" aria-selected={test === t.code} onClick={() => setTest(t.code)}
                  className={cn("flex items-center gap-1.5 border-b border-r px-2.5 py-2 text-[11px] uppercase tracking-wider", test === t.code && "bg-graphite text-white")}>
                  <span className={cn("size-2", v === "pass" ? "bg-green-500" : v === "fail" ? "bg-red-500" : v === "na" ? "bg-slate-400" : "border border-current")} aria-label={v} />
                  {t.title}
                </button>
              );
            })}
          </div>
          <TestEditor key={test} meta={meta} obs={current} ctx={model.ctx} onChange={setObservation}
            linearity={observations.find((o) => o.test_code === "LINEARITY")?.observations} />
        </>
      )}
      {step === 5 && (
        <div className="space-y-3">
          <Attachments reportId={report.id} items={attachments} editable onChange={setAttachments} />
          <div className="grid gap-3 md:grid-cols-2">
            <SignatureBox reportId={report.id} role="tested_by" label="Tested by" me={me} current={tested} enabled={me.role === "engineer" || me.role === "super_admin"}
              onSaved={(s) => setSignatures((list) => [...list.filter((x) => x.role !== s.role), s])} />
            <div className="border bg-card p-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-widest">Approved by</p>
              <p className="mt-2 text-muted-foreground">The Lab Head signs after you submit the report, from the report page.</p>
            </div>
          </div>
        </div>
      )}
      {step === 6 && (
        <div className="space-y-3">
          <p role="status" className={cn("p-4 text-lg font-bold uppercase", model.overall.result === "pass" ? "bg-graphite text-readout" : model.overall.result === "fail" ? "bg-destructive text-white" : "bg-amber-200")}>
            {model.conclusion}
            {model.failedClauses.length > 0 && <span className="block text-sm font-normal normal-case">Failed: {model.failedClauses.join("; ")}</span>}
          </p>
          <Table head={["Clause", "Test", "Requirement", "Result"]}>
            {model.summary.map((s) => (
              <tr key={s.title} className={cn(s.verdict === "fail" && "bg-red-100")}>
                <td className="font-mono">{s.clause}</td><td>{s.title}{!s.mandatory && <span className="text-muted-foreground"> (optional)</span>}</td><td>{s.requirement}</td><td><Pill value={s.verdict} /></td>
              </tr>
            ))}
          </Table>
          <Panel title="Conclusion remarks">
            <Textarea aria-label="Conclusion remarks" value={report.remarks} onChange={(e) => patch({ remarks: e.target.value })} />
          </Panel>
          {model.overall.outstanding.length > 0 && <p className="text-sm">Still outstanding: {model.overall.outstanding.map((c) => model.catalog.find((t) => t.code === c)!.title).join(", ")}.</p>}
          {!tested && <p className="text-sm">Add your signature in step 5 before submitting.</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="outline" onClick={async () => { if (await save()) { router.push(`/reports/${report.id}?tab=preview`); router.refresh(); } }}>Generate report</Button>
            {(me.role === "engineer" || me.role === "super_admin") && (
              <Button size="lg" disabled={busy || model.overall.result === "pending" || model.overall.outstanding.length > 0 || !tested} onClick={submit}>{busy ? "Submitting…" : "Submit for approval"}</Button>
            )}
          </div>
        </div>
      )}

      </div>

      <div className="mt-4 flex justify-between">
        <Button variant="outline" disabled={step === 1} onClick={() => go(step - 1)}>Back</Button>
        {step < 6 && step > 2 && <Button onClick={() => go(step + 1)}>Save &amp; continue</Button>}
        {step <= 2 && <Button variant="outline" onClick={() => go(step + 1)}>Next without changes</Button>}
        {step === 6 && <Link className="self-center text-sm underline" href={`/reports/${report.id}`}>Open report page</Link>}
      </div>
    </>
  );
}
