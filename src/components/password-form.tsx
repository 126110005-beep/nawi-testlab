"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Field, Panel } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase/client";

const schema = z.object({
  current: z.string().min(1, "Enter your current password"),
  next: z.string().min(10, "Use at least 10 characters"),
  confirm: z.string(),
}).refine((v) => v.next === v.confirm, { path: ["confirm"], message: "The two new passwords do not match" });

export function PasswordForm({ email }: { email: string }) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const submit = handleSubmit(async ({ current, next }) => {
    const db = supabase();
    const check = await db.auth.signInWithPassword({ email, password: current });
    if (check.error) return void toast.error("The current password is not correct");
    const { error } = await db.auth.updateUser({ password: next });
    if (error) return void toast.error(error.message);
    await db.auth.signOut({ scope: "others" });
    reset();
    toast.success("Password changed");
  });
  return (
    <Panel title="Change password">
      <form onSubmit={submit} noValidate className="grid gap-3">
        <Field label="Current password" error={errors.current?.message}><Input type="password" autoComplete="current-password" {...register("current")} /></Field>
        <Field label="New password" error={errors.next?.message}><Input type="password" autoComplete="new-password" {...register("next")} /></Field>
        <Field label="Repeat new password" error={errors.confirm?.message}><Input type="password" autoComplete="new-password" {...register("confirm")} /></Field>
        <Button type="submit" disabled={isSubmitting}>Change password</Button>
      </form>
    </Panel>
  );
}
