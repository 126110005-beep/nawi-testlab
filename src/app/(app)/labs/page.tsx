import { PageHeader } from "@/components/common";
import { CrudTable } from "@/components/entities";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function Labs() {
  const me = await requireRole("super_admin", "lab_head", "engineer");
  const { data } = await (await createClient()).from("labs").select("*").order("name");
  const admin = me.role === "super_admin";
  return (
    <>
      <PageHeader title="Laboratory" sub="These details fill the header of every test report" />
      <CrudTable entity="labs" rows={data ?? []} canAdd={admin} canEdit={admin || me.role === "lab_head"} canDelete={admin} />
    </>
  );
}
