import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, PageHeader, Panel, Pill } from "@/components/common";
import { fmtDate, type InstrumentRow, type Report } from "@/lib/db";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function InstrumentHistory({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("super_admin", "lab_head", "engineer");
  const { id } = await params;
  const db = await createClient();
  const { data } = await db.from("instruments").select("*, manufacturers(name)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const i = data as InstrumentRow & { manufacturers: { name: string } };
  // History covers every unit of the same model, so repeat applications stay visible.
  const { data: siblings } = await db.from("instruments").select("id,serial_no").eq("manufacturer_id", i.manufacturer_id).eq("model_no", i.model_no);
  const { data: reports } = await db.from("test_reports").select("*").in("instrument_id", (siblings ?? []).map((s) => s.id)).order("created_at", { ascending: false });
  const serial = Object.fromEntries((siblings ?? []).map((s) => [s.id, s.serial_no]));

  return (
    <>
      <PageHeader title={i.model_no} sub={`${i.manufacturers.name} · Class ${i.accuracy_class} · Max ${i.max_capacity} ${i.unit} · e = ${i.e} ${i.unit}`} />
      <Panel title="Test history">
        {!reports?.length ? <Empty title="No reports for this model yet" /> : (
          <ol className="border-l-2 border-graphite pl-4">
            {(reports as Report[]).map((r) => (
              <li key={r.id} className="relative pb-4 last:pb-0">
                <span className="absolute -left-[23px] top-1 size-3 bg-primary" aria-hidden />
                <Link href={`/reports/${r.id}`} className="font-mono font-semibold underline">{r.report_no}{r.version > 1 && ` R${r.version}`}</Link>
                <p className="text-sm text-muted-foreground">{fmtDate(r.created_at)} · serial {serial[r.instrument_id]}</p>
                <div className="mt-1 flex gap-1"><Pill value={r.status} /><Pill value={r.overall_result} /></div>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </>
  );
}
