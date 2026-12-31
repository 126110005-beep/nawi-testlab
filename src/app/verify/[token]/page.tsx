import { Pill } from "@/components/common";
import { STATUS_LABEL, fmtDate, type ReportStatus } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";

export default async function Verify({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data } = await (await createClient()).rpc("verify_report", { _token: token });
  const r = data as Record<string, string | number | null> | null;
  return (
    <main className="mx-auto max-w-md p-4">
      <h1 className="mb-3 text-xl font-bold">Report verification</h1>
      {!r ? <p className="border border-destructive bg-card p-4">No report matches this code. Treat the document as unverified.</p> : (
        <div className="border bg-card p-4">
          <p className="mb-3 flex gap-2"><Pill value={r.status as ReportStatus} /><Pill value={r.result as "pass"} /></p>
          {r.status !== "approved" && <p className="mb-3 bg-amber-200 p-2 text-sm">This report is not approved. Any printed copy is provisional.</p>}
          <dl className="grid grid-cols-[9rem_1fr] gap-y-1 text-sm">
            {([["Report no", `${r.report_no} (v${r.version})`], ["Status", STATUS_LABEL[r.status as ReportStatus]], ["Manufacturer", r.manufacturer], ["Model", r.model_no],
              ["Serial no", r.serial_no], ["Accuracy class", r.accuracy_class], ["Laboratory", r.lab], ["Approved on", fmtDate(r.approved_at as string | null)]] as const).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </div>
      )}
    </main>
  );
}
