import { Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Empty, PageHeader, Panel, Pill, Table } from "@/components/common";
import { Dashboard } from "@/components/dashboard";
import { describeAudit } from "@/components/reports/audit-text";
import { Button } from "@/components/ui/button";
import { fmtDate, fmtDateTime, type AuditRow } from "@/lib/db";
import { reportRows } from "@/lib/report-list";
import { createClient, getProfile } from "@/lib/supabase/server";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await getProfile();
  if (me.role === "super_admin" && !me.lab_id) redirect("/setup");
  if (me.role === "viewer" && !me.manufacturer_id) {
    return (
      <>
        <PageHeader title="Waiting for approval" sub={`Welcome, ${me.full_name}`} />
        <Panel><Empty title="Your account has no access yet">Ask the laboratory administrator to give you a role, then reload this page.</Empty></Panel>
      </>
    );
  }
  const db = await createClient();
  const [rows, audit, { denied }] = await Promise.all([
    reportRows(db), db.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(8), searchParams,
  ]);
  const writer = me.role === "engineer" || me.role === "super_admin";
  return (
    <>
      <div className="banner no-print">
      <PageHeader title="Dashboard" sub={`Welcome, ${me.full_name}`}>
        {writer && <Button nativeButton={false} render={<Link href="/reports/new" />}><Plus className="size-4" /> New report</Button>}
        <Button nativeButton={false} variant="outline" className="text-foreground" render={<Link href="/reports" />}>Open repository</Button>
        {me.role !== "viewer" && <Button nativeButton={false} variant="outline" className="text-foreground" render={<Link href="/instruments" />}>Instrument history</Button>}
      </PageHeader>
      </div>
      {denied && <p role="alert" className="mb-3 border border-destructive bg-red-100 p-2 text-sm">Your role does not allow that page.</p>}
      {!me.lab_id && me.role !== "viewer" && <p role="alert" className="mb-3 border border-amber-600 bg-amber-100 p-2 text-sm">Your account has no laboratory yet. Ask the administrator to assign one.</p>}
      <Dashboard rows={rows} />
      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <Panel title="Recent reports" className="xl:col-span-2">
          {!rows.length ? <Empty title="No reports yet" /> : (
            <Table head={["Report no", "Manufacturer", "Model", "Date", "Status", "Result"]}>
              {rows.slice(0, 6).map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap font-mono"><Link className="underline" href={`/reports/${r.id}`}>{r.report_no}</Link></td>
                  <td>{r.manufacturer}</td><td>{r.model}</td><td className="whitespace-nowrap">{fmtDate(r.created_at)}</td>
                  <td><Pill value={r.status} /></td><td><Pill value={r.overall_result} /></td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <Panel title="Recent activity">
          {!audit.data?.length ? <Empty title="No activity visible" /> : (
            <ul className="space-y-2 text-sm">
              {(audit.data as AuditRow[]).map((a) => <li key={a.id} className="border-b pb-1 last:border-0">{describeAudit(a)}<span className="block font-mono text-xs text-muted-foreground">{fmtDateTime(a.created_at)}</span></li>)}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
