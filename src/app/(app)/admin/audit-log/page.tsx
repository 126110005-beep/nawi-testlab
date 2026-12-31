import { PageHeader } from "@/components/common";
import { AuditTable } from "@/components/admin";
import type { AuditRow } from "@/lib/db";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function AuditLog() {
  await requireRole("super_admin", "lab_head");
  const { data } = await (await createClient()).from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500);
  return (
    <>
      <PageHeader title="Audit log" sub="Latest 500 entries. Entries cannot be edited or deleted." />
      <AuditTable rows={(data ?? []) as AuditRow[]} />
    </>
  );
}
