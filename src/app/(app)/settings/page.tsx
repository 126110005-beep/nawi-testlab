import Link from "next/link";
import { PageHeader } from "@/components/common";
import { SettingsForm } from "@/components/settings-form";
import { getProfile } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const me = await getProfile();
  return (
    <>
      <PageHeader title="Settings" sub={me.role === "lab_head" || me.role === "super_admin" ? <>Organisation details are on the <Link href="/labs" className="underline">Laboratory page</Link>.</> : "Your profile and signature"} />
      <SettingsForm me={me} />
    </>
  );
}
