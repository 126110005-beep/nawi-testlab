"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Field } from "@/components/common";
import { ScaleReadout } from "@/components/scale-readout";
import { ScaleScene } from "@/components/scale-scene";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase/client";

const tagline = "Automated test reports for non-automatic weighing instruments, evaluated as per OIML R\u00a076.";

const email = z.string().email("Enter your official email");
const signIn = z.object({ name: z.string().optional(), email, password: z.string().min(1, "Enter your password") });
const signUp = z.object({ name: z.string().trim().min(2, "Enter your full name"), email, password: z.string().min(8, "Use at least 8 characters") });

export default function Login() {
  const router = useRouter();
  const [run, setRun] = useState(0);
  const weighAgain = () => setRun((n) => n + 1);
  const [joining, setJoining] = useState(false);
  const { register, handleSubmit, clearErrors, formState: { errors, isSubmitting } } = useForm<z.infer<typeof signIn>>({ resolver: zodResolver(joining ? signUp : signIn) });

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "no-profile")
      toast.error("This account has no profile. Ask your administrator to restore it.");
  }, []);

  const submit = handleSubmit(async (values) => {
    const { email, password, name } = values;
    if (joining) {
      // The database gives every new account the Viewer role with no access until an administrator changes it.
      const { data, error } = await supabase().auth.signUp({ email, password, options: { data: { full_name: name } } });
      if (error) return void toast.error(error.message);
      if (!data.session) return void toast.success("Check your email to confirm the account, then sign in.");
    } else {
      const { error } = await supabase().auth.signInWithPassword({ email, password });
      if (error) return void toast.error("Sign in failed. Check the email and password.");
    }
    router.replace("/dashboard");
    router.refresh();
  });

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
      <div className="flex flex-col justify-between gap-4 ruler bg-graphite p-5 text-[#aab0b3] lg:p-10">
        <p className="font-mono text-2xl font-semibold text-primary">N/T</p>
        <ScaleScene run={run} onTap={weighAgain} className="h-44 w-full lg:h-auto lg:min-h-72 lg:flex-1 [&>canvas]:size-full" />
        <div>
          <ScaleReadout key={run} />
          <button type="button" onClick={weighAgain} className="mt-2 text-xs underline underline-offset-4 transition-colors hover:text-white motion-reduce:hidden">
            Weigh again
          </button>
          <h1 className="mt-8 text-3xl font-bold text-white">NAWI TestLab</h1>
          <p className="mt-2 max-w-md">
            {tagline.split(" ").map((word, i) => (
              <span key={i}><span className="word" style={{ animationDelay: `${300 + i * 45}ms` }}>{word}</span>{" "}</span>
            ))}
          </p>
        </div>
        <p className="hidden pb-12 text-xs lg:block">Legal Metrology model-approval testing</p>
      </div>
      <div className="flex items-start justify-center p-6 lg:items-center">
        <div className="rise w-full max-w-sm">
          <h2 className="mb-6 text-xl font-bold">{joining ? "Create account" : "Sign in"}</h2>
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            {joining && <Field label="Full name" error={errors.name?.message}><Input autoComplete="name" {...register("name")} /></Field>}
            <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register("email")} /></Field>
            <Field label="Password" error={errors.password?.message}><Input type="password" autoComplete={joining ? "new-password" : "current-password"} {...register("password")} /></Field>
            <Button type="submit" size="lg" disabled={isSubmitting}>{joining ? (isSubmitting ? "Creating account…" : "Create account") : isSubmitting ? "Signing in…" : "Sign in"}</Button>
            <p className="text-xs text-muted-foreground">
              {joining ? "An administrator must approve your account before you can see any records." : "Forgotten your password? Ask your laboratory administrator to reset it."}
            </p>
            <button type="button" className="text-sm underline underline-offset-4" onClick={() => { clearErrors(); setJoining(!joining); }}>
              {joining ? "I already have an account" : "Create an account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
