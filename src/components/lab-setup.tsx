"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { EntityForm, type Values } from "@/components/entities";
import { supabase } from "@/lib/supabase/client";

/** Saves the laboratory and attaches every unassigned staff account to it. */
export function LabSetup({ existing }: { existing: Values | null }) {
  const router = useRouter();
  const assign = async (lab: Values) => {
    const { error } = await supabase().from("profiles").update({ lab_id: lab.id as string }).is("lab_id", null).neq("role", "viewer");
    if (error) return void toast.error(error.message);
    router.push("/dashboard");
    router.refresh();
  };
  return <EntityForm entity="labs" row={existing} submitLabel="Save and continue" onSaved={assign} />;
}
