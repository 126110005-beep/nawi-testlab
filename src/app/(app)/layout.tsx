import { Shell, type Notice } from "@/components/layout/shell";
import { createClient, getProfile } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  const db = await createClient();
  const [lab, waiting] = await Promise.all([
    profile.lab_id ? db.from("labs").select("name").eq("id", profile.lab_id).maybeSingle() : Promise.resolve({ data: null }),
    profile.role === "viewer"
      ? Promise.resolve({ data: [] })
      : db.from("test_reports").select("id,report_no").eq("status", profile.role === "engineer" ? "rejected" : "submitted").limit(10),
  ]);
  const notices: Notice[] = (waiting.data ?? []).map((r: { id: string; report_no: string }) => ({
    id: r.id, text: `${r.report_no} ${profile.role === "engineer" ? "was returned" : "awaits approval"}`,
  }));
  return <Shell profile={profile} labName={lab.data?.name ?? "NAWI TestLab"} notices={notices}>{children}</Shell>;
}
