import { TemplateForm } from "@/components/admin";
import { PageHeader } from "@/components/common";
import { DEFAULT_TEMPLATE, type Settings } from "@/lib/db";
import { TEST_CATALOG } from "@/lib/oiml";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function Templates() {
  await requireRole("super_admin");
  const { data } = await (await createClient()).from("app_settings").select("key,value");
  const s = Object.fromEntries((data ?? []).map((r) => [r.key, r.value])) as Settings;
  return (
    <>
      <PageHeader title="Report template" sub="Wording and compliance rules for reports not yet submitted" />
      <TemplateForm template={s.report_template ?? DEFAULT_TEMPLATE} mandatory={s.mandatory_tests ?? TEST_CATALOG.filter((t) => t.mandatory).map((t) => t.code)} />
    </>
  );
}
