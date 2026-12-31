import { notFound } from "next/navigation";
import { ReportDetail } from "@/components/reports/detail";
import type { AuditRow } from "@/lib/db";
import { loadReport } from "@/lib/report";
import { createClient, getProfile } from "@/lib/supabase/server";

export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const me = await getProfile();
  const { id } = await params;
  const { tab } = await searchParams;
  const db = await createClient();
  const bundle = await loadReport(db, id);
  if (!bundle) notFound();
  const { data } = await db.from("audit_logs").select("*").eq("report_id", id).order("created_at", { ascending: false }).limit(200);
  // A new version of the data remounts the view, so local state never goes stale.
  return <ReportDetail key={bundle.report.updated_at + bundle.attachments.length} bundle={bundle} me={me} history={(data ?? []) as AuditRow[]} initialTab={tab ?? "overview"} />;
}
