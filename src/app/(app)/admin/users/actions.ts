"use server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getProfile } from "@/lib/supabase/server";
import { userSchema } from "@/lib/validations";

export async function createUser(input: unknown): Promise<{ error?: string }> {
  const me = await getProfile();
  if (me.role !== "super_admin") return { error: "Only a Super Admin can create users" };
  const parsed = userSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { error: "SUPABASE_SERVICE_ROLE_KEY is not set on the server" };

  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
  const { email, password, full_name, role } = parsed.data;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
  if (error) return { error: error.message };
  const update = await admin.from("profiles").update({ role, lab_id: me.lab_id }).eq("id", data.user.id);
  return update.error ? { error: update.error.message } : {};
}
