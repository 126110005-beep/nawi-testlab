import { PageHeader } from "@/components/common";
import { CrudTable } from "@/components/entities";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function MpeTables() {
  await requireRole("super_admin");
  const { data } = await (await createClient()).from("mpe_tables").select("*").order("accuracy_class").order("from_n");
  return (
    <>
      <PageHeader title="MPE tables" sub="Maximum permissible errors for initial verification (R 76-1, Table 6). Changes apply to reports not yet submitted." />
      <CrudTable entity="mpe_tables" rows={data ?? []} canAdd canEdit canDelete />
    </>
  );
}
