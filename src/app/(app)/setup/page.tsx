import { redirect } from "next/navigation";
import { PageHeader, Panel } from "@/components/common";
import { LabSetup } from "@/components/lab-setup";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function Setup() {
  const me = await requireRole("super_admin");
  if (me.lab_id) redirect("/dashboard");
  const { data } = await (await createClient()).from("labs").select("*").order("created_at").limit(1);
  return (
    <>
      <PageHeader title="Set up your laboratory" sub="These details are printed at the head of every test report" />
      <Panel title="Laboratory"><LabSetup existing={data?.[0] ?? null} /></Panel>
    </>
  );
}
