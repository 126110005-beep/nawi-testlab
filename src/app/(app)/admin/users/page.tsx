import { UserAdmin } from "@/components/admin";
import { PageHeader } from "@/components/common";
import type { Profile } from "@/lib/db";
import { createClient, requireRole } from "@/lib/supabase/server";

export default async function Users() {
  await requireRole("super_admin");
  const db = await createClient();
  const [users, labs, makers] = await Promise.all([
    db.from("profiles").select("*").order("full_name"), db.from("labs").select("id,name"), db.from("manufacturers").select("id,name").order("name"),
  ]);
  return (
    <>
      <PageHeader title="Users" sub="Assign roles. Link a Viewer to a manufacturer to share that manufacturer's decided reports." />
      <UserAdmin users={(users.data ?? []) as Profile[]} labs={labs.data ?? []} makers={makers.data ?? []} canCreate={!!process.env.SUPABASE_SERVICE_ROLE_KEY} />
    </>
  );
}
