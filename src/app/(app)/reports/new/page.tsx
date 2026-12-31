import { NewReport } from "@/components/reports/new-report";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function New() {
  const me = await requireRole("super_admin", "engineer");
  const db = await createClient();
  const [makers, instruments, labs] = await Promise.all([
    db.from("manufacturers").select("*").order("name"),
    db.from("instruments").select("*").order("model_no"),
    db.from("labs").select("id").order("name"),
  ]);
  return <NewReport makers={makers.data ?? []} instruments={instruments.data ?? []} labId={me.lab_id ?? labs.data?.[0]?.id ?? null} />;
}
