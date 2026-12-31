"use client";
/* eslint-disable @next/next/no-img-element */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, Panel } from "@/components/common";
import { PasswordForm } from "@/components/password-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Profile } from "@/lib/db";
import { signedUrls } from "@/lib/files";
import { supabase } from "@/lib/supabase/client";

export function SettingsForm({ me }: { me: Profile }) {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: me.full_name, designation: me.designation, phone: me.phone });
  const [url, setUrl] = useState<string>();

  useEffect(() => { if (me.signature_path) signedUrls("signatures", [me.signature_path]).then((u) => setUrl(u[me.signature_path!])); }, [me.signature_path]);

  const save = async () => {
    if (!form.full_name.trim()) return void toast.error("Name is required");
    const { error } = await supabase().from("profiles").update(form).eq("id", me.id);
    if (error) return void toast.error(error.message);
    toast.success("Profile saved");
    router.refresh();
  };
  const upload = async (file: File) => {
    if (file.type !== "image/png" || file.size > 2 * 1024 * 1024) return void toast.error("Upload a PNG under 2 MB");
    const db = supabase();
    const path = `users/${me.id}/${crypto.randomUUID()}.png`;
    const up = await db.storage.from("signatures").upload(path, file, { contentType: "image/png" });
    if (up.error) return void toast.error(up.error.message);
    const { error } = await db.from("profiles").update({ signature_path: path }).eq("id", me.id);
    if (error) return void toast.error(error.message);
    toast.success("Signature stored");
    router.refresh();
  };

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Profile">
        <div className="grid gap-3">
          <Field label="Full name"><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
          <Field label="Designation"><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Button onClick={save}>Save profile</Button>
        </div>
      </Panel>
      <Panel title="Saved signature">
        {url ? <img src={url} alt="Your saved signature" className="mb-3 h-20 border bg-white p-1" /> : <p className="mb-3 text-sm text-muted-foreground">No signature stored yet.</p>}
        <Field label="Upload signature (PNG, max 2 MB)"><Input type="file" accept="image/png" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></Field>
        <p className="mt-2 text-xs text-muted-foreground">You can apply this to a report with one click when signing.</p>
      </Panel>
      <PasswordForm email={me.email} />
    </div>
  );
}
