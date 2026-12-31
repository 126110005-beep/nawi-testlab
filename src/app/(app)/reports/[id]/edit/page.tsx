import { notFound, redirect } from "next/navigation";
import { Wizard } from "@/components/reports/wizard";
import { EDITABLE, type Lab } from "@/lib/db";
import { loadReport } from "@/lib/report";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function EditReport({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> }) {
  const me = await requireRole("super_admin", "engineer");
  const { id } = await params;
  const { step } = await searchParams;
  const db = await createClient();
  const bundle = await loadReport(db, id);
  if (!bundle) notFound();
  if (!EDITABLE.includes(bundle.report.status)) redirect(`/reports/${id}`);
  const [labs, makers] = await Promise.all([db.from("labs").select("*"), db.from("manufacturers").select("id,name").order("name")]);
  return <Wizard bundle={bundle} me={me} labs={(labs.data ?? []) as Lab[]} makers={makers.data ?? []} initialStep={Math.min(6, Math.max(1, Number(step) || 3))} />;
}
