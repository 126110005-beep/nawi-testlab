import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReportListRow } from "@/components/reports/list";

export async function reportRows(db: SupabaseClient): Promise<ReportListRow[]> {
  const { data, error } = await db.from("test_reports")
    .select("id,report_no,version,status,overall_result,completion_percent,created_at,created_by, manufacturers(name), instruments(model_no,serial_no,accuracy_class), labs(name)")
    .order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  type Joined = Omit<ReportListRow, "manufacturer" | "model" | "serial" | "accuracy_class" | "lab"> & {
    manufacturers: { name: string } | null; instruments: { model_no: string; serial_no: string; accuracy_class: string } | null; labs: { name: string } | null;
  };
  return (data as unknown as Joined[]).map(({ manufacturers, instruments, labs, ...r }) => ({
    ...r, manufacturer: manufacturers?.name ?? "—", model: instruments?.model_no ?? "—", serial: instruments?.serial_no ?? "—",
    accuracy_class: instruments?.accuracy_class ?? "—", lab: labs?.name ?? "—",
  }));
}
