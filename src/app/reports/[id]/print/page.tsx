import { notFound } from "next/navigation";
import { ReportSheet } from "@/components/reports/sheet";
import { loadReport } from "@/lib/report";
import { createClient, getProfile } from "@/lib/supabase/server";

export default async function Print({ params }: { params: Promise<{ id: string }> }) {
  await getProfile();
  const { id } = await params;
  const bundle = await loadReport(await createClient(), id);
  if (!bundle) notFound();
  return <main className="p-3 sm:p-6"><ReportSheet bundle={bundle} standalone /></main>;
}
