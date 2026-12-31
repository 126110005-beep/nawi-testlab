import { PageHeader } from "@/components/common";
import { CrudTable } from "@/components/entities";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function Manufacturers() {
  const me = await requireRole("super_admin", "lab_head", "engineer");
  const { data } = await (await createClient()).from("manufacturers").select("*").order("name");
  const writer = me.role === "engineer" || me.role === "super_admin";
  return (
    <>
      <PageHeader title="Manufacturers" sub="Applicants and manufacturers registered with the laboratory" />
      <CrudTable entity="manufacturers" rows={data ?? []} canAdd={writer} canEdit={writer} canDelete={me.role === "super_admin"} />
    </>
  );
}
