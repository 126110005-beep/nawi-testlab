import { ReportList } from "@/components/reports/list";
import { reportRows } from "@/lib/report-list";
import { createClient, getProfile } from "@/lib/supabase/server";

export default async function Reports({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; result?: string }> }) {
  const me = await getProfile();
  const { q = "", status = "", result = "" } = await searchParams;
  return <ReportList key={[q, status, result].join()} initialStatus={status} initialResult={result} rows={await reportRows(await createClient())} me={me} initialQuery={q} />;
}
