import { PageHeader } from "@/components/common";
import { CrudTable } from "@/components/entities";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function Instruments() {
  const me = await requireRole("super_admin", "lab_head", "engineer");
  const db = await createClient();
  const [instruments, makers] = await Promise.all([
    db.from("instruments").select("*").order("model_no"),
    db.from("manufacturers").select("id,name").order("name"),
  ]);
  const writer = me.role === "engineer" || me.role === "super_admin";
  return (
    <>
      <PageHeader title="Instruments" sub="Select a model to see its test history" />
      <CrudTable entity="instruments" rows={instruments.data ?? []} linkBase="/instruments"
        options={{ manufacturer_id: (makers.data ?? []).map((m) => ({ value: m.id, label: m.name })) }}
        canAdd={writer} canEdit={writer} canDelete={me.role === "super_admin"} />
    </>
  );
}
