"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { createUser } from "@/app/(app)/admin/users/actions";
import { Empty, Field, Panel, Table } from "@/components/common";
import { describeAudit } from "@/components/reports/audit-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ROLE_LABEL, fmtDateTime, type AuditRow, type Profile, type ReportTemplate, type Role } from "@/lib/db";
import { TEST_CATALOG, type TestCode } from "@/lib/oiml";
import { supabase } from "@/lib/supabase/client";
import { userSchema } from "@/lib/validations";

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  const [q, setQ] = useState("");
  const shown = rows.filter((a) => `${describeAudit(a)} ${a.entity}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <Input aria-label="Filter audit log" placeholder="Filter by person, action or record…" className="mb-3 max-w-sm bg-card" value={q} onChange={(e) => setQ(e.target.value)} />
      {!shown.length ? <div className="border bg-card"><Empty title="No entries" /></div> : (
        <Table head={["When", "Activity", "Record", "Changed values"]}>
          {shown.map((a) => {
            const changed = a.old_data && a.new_data ? Object.keys(a.new_data).filter((k) => k !== "updated_at" && JSON.stringify(a.new_data![k]) !== JSON.stringify(a.old_data![k])) : [];
            return (
              <tr key={a.id}>
                <td className="whitespace-nowrap font-mono text-xs">{fmtDateTime(a.created_at)}</td>
                <td>{describeAudit(a)}</td>
                <td className="font-mono text-xs">{a.report_id ? <a className="underline" href={`/reports/${a.report_id}`}>report</a> : a.entity}</td>
                <td className="max-w-md text-xs">{changed.map((k) => `${k}: ${JSON.stringify(a.old_data![k])} → ${JSON.stringify(a.new_data![k])}`).join("; ").slice(0, 200)}</td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}

export function TemplateForm({ template, mandatory }: { template: ReportTemplate; mandatory: TestCode[] }) {
  const router = useRouter();
  const [t, setT] = useState(template);
  const [codes, setCodes] = useState(mandatory);
  const save = async () => {
    if (!t.title.trim()) return void toast.error("The report title is required");
    if (!codes.length) return void toast.error("Keep at least one mandatory test");
    const { error } = await supabase().from("app_settings").upsert([{ key: "report_template", value: t }, { key: "mandatory_tests", value: codes }]);
    if (error) return void toast.error(error.message);
    toast.success("Template saved");
    router.refresh();
  };
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Wording">
        <Field label="Report title" className="mb-3"><Input value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} /></Field>
        <Field label="Footer note"><Textarea value={t.footerNote} onChange={(e) => setT({ ...t, footerNote: e.target.value })} /></Field>
      </Panel>
      <Panel title="Mandatory tests">
        {TEST_CATALOG.map((x) => (
          <label key={x.code} className="flex gap-2 py-1 text-sm">
            <input type="checkbox" checked={codes.includes(x.code)} onChange={(e) => setCodes(e.target.checked ? [...codes, x.code] : codes.filter((c) => c !== x.code))} />
            {x.title} <span className="font-mono text-xs text-muted-foreground">cl. {x.clause}</span>
          </label>
        ))}
      </Panel>
      <div><Button size="lg" onClick={save}>Save template</Button></div>
    </div>
  );
}

type NamedId = { id: string; name: string };

export function UserAdmin({ users, labs, makers, canCreate }: { users: Profile[]; labs: NamedId[]; makers: NamedId[]; canCreate: boolean }) {
  const router = useRouter();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof userSchema>>({
    resolver: zodResolver(userSchema), defaultValues: { role: "engineer" },
  });
  const change = async (id: string, patch: Partial<Profile>) => {
    const { error } = await supabase().from("profiles").update(patch).eq("id", id);
    if (error) return void toast.error(error.message);
    toast.success("User updated");
    router.refresh();
  };
  const add = handleSubmit(async (values) => {
    const { error } = await createUser(values);
    if (error) return void toast.error(error);
    toast.success("User created");
    reset();
    router.refresh();
  });
  const picker = (u: Profile, key: "lab_id" | "manufacturer_id", list: NamedId[]) => (
    <NativeSelect aria-label={`${key === "lab_id" ? "Laboratory" : "Manufacturer"} of ${u.full_name}`} value={u[key] ?? ""} onChange={(e) => change(u.id, { [key]: e.target.value || null })}>
      <option value="">None</option>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </NativeSelect>
  );
  return (
    <div className="space-y-3">
      <Table head={["Name", "Email", "Role", "Laboratory", "Linked manufacturer"]}>
        {users.map((u) => (
          <tr key={u.id}>
            <td>{u.full_name}</td><td className="font-mono text-xs">{u.email}</td>
            <td>
              <NativeSelect aria-label={`Role of ${u.full_name}`} value={u.role} onChange={(e) => change(u.id, { role: e.target.value as Role })}>
                {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </NativeSelect>
            </td>
            <td className="max-w-56">{picker(u, "lab_id", labs)}</td>
            <td className="max-w-56">{picker(u, "manufacturer_id", makers)}</td>
          </tr>
        ))}
      </Table>
      <Panel title="Add a user">
        {canCreate ? (
          <form onSubmit={add} noValidate className="grid gap-3 sm:grid-cols-5">
            <Field label="Full name" error={errors.full_name?.message}><Input {...register("full_name")} /></Field>
            <Field label="Email" error={errors.email?.message}><Input type="email" {...register("email")} /></Field>
            <Field label="Temporary password" error={errors.password?.message}><Input type="password" autoComplete="new-password" {...register("password")} /></Field>
            <Field label="Role"><NativeSelect {...register("role")}>{Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect></Field>
            <Button type="submit" className="self-end" disabled={isSubmitting}>Create user</Button>
          </form>
        ) : <p className="text-sm">Creating accounts from here needs <code>SUPABASE_SERVICE_ROLE_KEY</code> on the server. Until it is set, add users under Authentication in the Supabase dashboard; they appear here as Viewers.</p>}
      </Panel>
    </div>
  );
}
