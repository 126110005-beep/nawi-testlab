"use client";
import { Copy, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Empty, Field, PageHeader, Panel, Pill, Table } from "@/components/common";
import { describeAudit } from "@/components/reports/audit-text";
import { Attachments, SignatureBox } from "@/components/reports/files-panel";
import { ReportSheet } from "@/components/reports/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EDITABLE, fmtDate, fmtDateTime, type AuditRow, type Profile } from "@/lib/db";
import { buildReport, type Bundle } from "@/lib/report";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const TABS = [["overview", "Overview"], ["observations", "Test observations"], ["files", "Photos & docs"], ["preview", "Report preview"], ["history", "History"]] as const;

export function ReportDetail({ bundle, me, history, initialTab }: { bundle: Bundle; me: Profile; history: AuditRow[]; initialTab: string }) {
  const router = useRouter();
  const [tab, setTab] = useState(TABS.some(([k]) => k === initialTab) ? initialTab : "overview");
  const [signatures, setSignatures] = useState(bundle.signatures);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const b = { ...bundle, signatures };
  const r = b.report;
  const m = buildReport(b);
  const writer = me.role === "engineer" || me.role === "super_admin";
  const canEdit = writer && EDITABLE.includes(r.status);
  const canDecide = (me.role === "lab_head" || me.role === "super_admin") && r.status === "submitted";
  const canDelete = r.status === "draft" && (me.role === "super_admin" || (me.role === "engineer" && r.created_by === me.id));

  const decide = async (status: "approved" | "rejected") => {
    if (status === "rejected" && !note.trim()) return void toast.error("Give a reason for returning the report");
    if (status === "approved" && !confirm("Approve and lock this report? Observations cannot be changed afterwards.")) return;
    setBusy(true);
    const { error } = await supabase().from("test_reports").update({ status, review_note: note }).eq("id", r.id);
    setBusy(false);
    if (error) return void toast.error(error.message);
    toast.success(status === "approved" ? "Report approved and locked" : "Report returned to the engineer");
    router.refresh();
  };
  const newVersion = async () => {
    if (!confirm("Create a new version of this report as an editable draft?")) return;
    const { data, error } = await supabase().rpc("new_version", { _report: r.id });
    if (error) return void toast.error(error.message);
    router.push(`/reports/${data}/edit?step=4`);
  };
  const remove = async () => {
    if (!confirm(`Delete draft ${r.report_no}? This cannot be undone.`)) return;
    const { data, error } = await supabase().from("test_reports").delete().eq("id", r.id).select();
    if (error || !data?.length) return void toast.error(error?.message ?? "You do not have permission");
    toast.success("Draft deleted");
    router.push("/reports");
    router.refresh();
  };

  return (
    <>
      <PageHeader title={`${r.report_no}${r.version > 1 ? ` R${r.version}` : ""}`} sub={`${b.manufacturer.name} · ${b.instrument.model_no} · S/N ${b.instrument.serial_no}`}>
        <Pill value={r.status} />
        {canEdit && <Button nativeButton={false} render={<Link href={`/reports/${r.id}/edit?step=4`} />}><Pencil className="size-4" /> Continue editing</Button>}
        {writer && (r.status === "approved" || r.status === "rejected") && <Button variant="outline" onClick={newVersion}><Copy className="size-4" /> New version</Button>}
        {canDelete && <Button variant="destructive" onClick={remove}><Trash2 className="size-4" /> Delete draft</Button>}
      </PageHeader>

      {r.review_note && r.status !== "approved" && <p className="no-print mb-3 border border-destructive bg-red-100 p-3 text-sm">Lab Head note: {r.review_note}</p>}

      <div role="tablist" className="no-print mb-3 flex flex-wrap border-l border-t bg-card">
        {TABS.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={cn("border-b border-r px-4 py-2 text-xs uppercase tracking-wider", tab === key && "bg-graphite text-white")}>{label}</button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-3">
          <p className={cn("p-4 text-lg font-bold uppercase", m.overall.result === "pass" ? "bg-graphite text-readout" : m.overall.result === "fail" ? "bg-destructive text-white" : "bg-amber-200")}>
            {m.conclusion}
            {m.failedClauses.length > 0 && <span className="block text-sm font-normal normal-case">Failed: {m.failedClauses.join("; ")}</span>}
          </p>
          {canDecide && (
            <Panel title="Lab Head review">
              <div className="grid gap-3 md:grid-cols-2">
                <SignatureBox reportId={r.id} role="approved_by" label="Approved by" me={me} enabled current={signatures.find((s) => s.role === "approved_by")}
                  onSaved={(s) => setSignatures((l) => [...l.filter((x) => x.role !== s.role), s])} />
                <div className="flex flex-col gap-3">
                  <Field label="Review note (required to return the report)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
                  <div className="flex gap-2">
                    <Button disabled={busy || !signatures.some((s) => s.role === "approved_by")} onClick={() => decide("approved")}>Approve &amp; lock</Button>
                    <Button variant="destructive" disabled={busy} onClick={() => decide("rejected")}>Return to engineer</Button>
                  </div>
                </div>
              </div>
            </Panel>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {([["Instrument", m.description], ["Applicant", m.applicant], ["Laboratory conditions", m.conditions], ["Report", [
              ["Laboratory", b.lab.name], ["Created", fmtDate(r.created_at)], ["Submitted", fmtDate(r.submitted_at)], ["Approved", fmtDate(r.approved_at)], ["Completion", `${r.completion_percent}%`],
            ]]] as [string, string[][]][]).map(([title, rows]) => (
              <Panel key={title} title={title}>
                <dl className="grid grid-cols-[10rem_1fr] gap-y-1 text-sm">
                  {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
                </dl>
              </Panel>
            ))}
          </div>
        </div>
      )}

      {tab === "observations" && (
        <div className="space-y-3">
          {m.sections.length === 0 && <div className="border bg-card"><Empty title="No observations recorded yet" /></div>}
          {m.sections.map((s) => (
            <Panel key={s.meta.code} title={`${s.meta.title} · cl. ${s.meta.clause}`} action={<Pill value={s.verdict} />}>
              {s.verdict === "na" ? <p className="text-sm">Not applicable: {s.naJustification}</p> : (
                <>
                  {s.params.length > 0 && <p className="mb-2 text-sm">{s.params.map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
                  <Table head={s.head}>
                    {s.rows.map((row, i) => <tr key={i} className={cn(row.state === "fail" && "bg-red-100")}>{row.cells.map((c, j) => <td key={j} className="font-mono text-xs">{c}</td>)}</tr>)}
                  </Table>
                </>
              )}
              {s.remarks && <p className="mt-2 text-sm">Remarks: {s.remarks}</p>}
            </Panel>
          ))}
        </div>
      )}

      {tab === "files" && <Attachments reportId={r.id} items={b.attachments} editable={canEdit} onChange={() => router.refresh()} />}
      {tab === "preview" && <ReportSheet bundle={b} />}
      {tab === "history" && (
        <Panel title="Audit trail">
          {history.length === 0 ? <Empty title="No history visible to your role" /> : (
            <ol className="space-y-2 text-sm">
              {history.map((a) => <li key={a.id} className="flex gap-3 border-b pb-2 last:border-0"><time className="w-32 shrink-0 font-mono text-xs">{fmtDateTime(a.created_at)}</time>{describeAudit(a)}</li>)}
            </ol>
          )}
        </Panel>
      )}
    </>
  );
}
