"use client";
import { Plus, Trash2 } from "lucide-react";
import { Field, Panel, Pill } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { TEST_SPECS, blankData, evaluateTest, toNum, type CalcContext, type Cell, type TestMeta, type TestData, type Verdict } from "@/lib/oiml";
import type { Observation } from "@/lib/db";
import { cn } from "@/lib/utils";

export const newObservation = (reportId: string, meta: TestMeta, ctx: CalcContext): Observation => ({
  report_id: reportId, test_code: meta.code, test_title: meta.title, clause_ref: meta.clause,
  observations: blankData(meta.code, ctx), summary: {}, result: "pending", na_justification: "", engineer_remarks: "", standard_weights: "",
});

function PlatformDiagram() {
  const spots = [[60, 40], [22, 62], [22, 18], [98, 18], [98, 62]];
  return (
    <svg viewBox="0 0 120 80" className="w-40" role="img" aria-label="Load receptor with positions: 1 centre, 2 front left, 3 back left, 4 back right, 5 front right">
      <rect x="2" y="2" width="116" height="76" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M60 2V78M2 40H118" stroke="currentColor" strokeDasharray="3 3" opacity=".4" />
      {spots.map(([x, y], i) => (
        <g key={i}><circle cx={x} cy={y} r="9" fill="#1b1e21" /><text x={x} y={y + 4} textAnchor="middle" fontSize="11" fill="#c9f2a8">{i + 1}</text></g>
      ))}
    </svg>
  );
}

export function TestEditor({ meta, obs, ctx, onChange, linearity }: {
  meta: TestMeta; obs: Observation; ctx: CalcContext; onChange: (next: Observation) => void; linearity?: TestData;
}) {
  const spec = TEST_SPECS[meta.code];
  const data = obs.observations;
  const evaluation = evaluateTest(meta.code, data, ctx);
  const na = obs.result === "na";
  const verdict: Verdict = na ? "na" : evaluation.verdict;
  const unit = ctx.instrument.unit;

  const update = (patch: Partial<Observation>) => {
    const next = { ...obs, ...patch };
    const result = evaluateTest(meta.code, next.observations, ctx);
    next.result = next.result === "na" ? "na" : result.verdict;
    next.summary = { verdict: next.result, notes: result.notes, rows: result.computed };
    onChange(next);
  };
  const setData = (patch: Partial<TestData>) => update({ observations: { ...data, ...patch } });
  const setCell = (i: number, key: string, value: Cell) => setData({ rows: data.rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)) });

  return (
    <Panel title={`${meta.title} · R 76-1 cl. ${meta.clause}`} action={<Pill value={verdict} />}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{meta.requirement}{meta.mandatory ? "" : " · optional"} · masses in {unit}</p>
        <div className="flex flex-wrap gap-2">
          {!na && meta.code === "HYSTERESIS" && linearity && (
            <Button type="button" variant="outline" size="sm" onClick={() => setData({ rows: linearity.rows.map((r) => ({ load: r.load, up: r.up, down: r.down })) })}>Copy from weighing test</Button>
          )}
          <Button type="button" variant={na ? "secondary" : "outline"} size="sm" aria-pressed={na} onClick={() => update({ result: na ? "pending" : "na" })}>
            {na ? "Make applicable" : "Mark N/A"}
          </Button>
        </div>
      </div>

      {na ? (
        <Field label="Why does this test not apply?" error={obs.na_justification.trim() ? undefined : "A justification is required"}>
          <Textarea value={obs.na_justification} onChange={(e) => update({ na_justification: e.target.value })} />
        </Field>
      ) : (
        <>
          {spec.params.length > 0 && (
            <div className="mb-3 grid gap-3 sm:grid-cols-3">
              {spec.params.map((p) => (
                <Field key={p.key} label={`${p.label} (${unit})`}>
                  <Input type="number" step="any" className="font-mono" value={data.params[p.key] ?? ""} onChange={(e) => setData({ params: { ...data.params, [p.key]: toNum(e.target.value) } })} />
                </Field>
              ))}
            </div>
          )}
          {meta.code === "ECCENTRIC" && <div className="mb-3"><PlatformDiagram /></div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm [&_td]:border [&_th]:border">
              <thead className="bg-secondary text-[11px] uppercase tracking-wider">
                <tr>
                  {spec.columns.map((c) => <th key={c.key} className="px-1.5 py-2 text-left">{c.label}</th>)}
                  {spec.computed.map((c) => <th key={c.label} title={c.formula} className="px-1.5 py-2 text-right underline decoration-dotted">{c.label}</th>)}
                  <th className="px-2 py-2">Verdict</th>
                  {spec.dynamic && <th><span className="sr-only">Remove row</span></th>}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => {
                  const result = evaluation.computed[i];
                  return (
                    <tr key={i} className={cn(result?.state === "fail" && "bg-red-100")}>
                      {spec.columns.map((c) => (
                        <td key={c.key} className={cn("p-0", c.type === "text" && (meta.code === "PRELIMINARY" && c.key === "item" ? "min-w-72" : "min-w-36"), c.type === "number" && "min-w-16")}>
                          {c.type === "label" ? <span className="block px-2 py-1.5">{row[c.key]}</span>
                            : c.type === "answer" ? (
                              <NativeSelect aria-label={`${c.label} row ${i + 1}`} value={String(row[c.key] ?? "")} onChange={(e) => setCell(i, c.key, e.target.value || null)}>
                                <option value="">—</option><option value="yes">Yes</option><option value="no">No</option><option value="na">N/A</option>
                              </NativeSelect>
                            ) : (
                              <input aria-label={`${c.label} row ${i + 1}`} type={c.type} step="any" size={1} value={row[c.key] ?? ""}
                                onChange={(e) => setCell(i, c.key, c.type === "number" ? toNum(e.target.value) : e.target.value)}
                                className={cn("w-full bg-transparent px-1.5 py-1.5 outline-none focus:bg-amber-50 focus:ring-2 focus:ring-inset focus:ring-ring", c.type === "number" && "text-right font-mono")} />
                            )}
                        </td>
                      ))}
                      {result?.cells.map((cell, j) => <td key={j} className="whitespace-nowrap px-1.5 text-right font-mono text-xs">{cell}</td>)}
                      <td className="px-2 text-center">{result?.state ? <Pill value={result.state} /> : "—"}</td>
                      {spec.dynamic && (
                        <td className="px-1 text-center">
                          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove row ${i + 1}`} onClick={() => setData({ rows: data.rows.filter((_, j) => j !== i) })}><Trash2 className="size-3.5" /></Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {spec.dynamic && <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setData({ rows: [...data.rows, { ...spec.blank }] })}><Plus className="size-3.5" /> Add row</Button>}
          {evaluation.notes.length > 0 && <ul className="mt-3 list-inside list-disc text-xs text-muted-foreground">{evaluation.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Engineer remarks"><Textarea value={obs.engineer_remarks} onChange={(e) => update({ engineer_remarks: e.target.value })} /></Field>
        <Field label="Standard weights used"><Textarea value={obs.standard_weights} placeholder="e.g. Class M1 set, 1 g to 20 kg" onChange={(e) => update({ standard_weights: e.target.value })} /></Field>
      </div>
    </Panel>
  );
}
