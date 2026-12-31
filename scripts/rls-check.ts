/** Proves the database rules with real sessions. Every attempted write must be refused. */
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const client = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const as = async (email: string, password: string) => {
  const db = client();
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return db;
};
let failures = 0;
const check = (name: string, ok: boolean) => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); if (!ok) failures++; };

const anon = client(), engineer = await as("engineer@lab.in", process.env.ENGINEER_PASSWORD!), head = await as("head@lab.in", process.env.HEAD_PASSWORD!);
const reports = (await engineer.from("test_reports").select("id,status,env_temp")).data!;
const approved = reports.find((r) => r.status === "approved")!, submitted = reports.find((r) => r.status === "submitted")!, open = reports.find((r) => r.status === "in_progress")!;

check("signed-out visitors cannot read reports", !(await anon.from("test_reports").select("id")).data?.length);
check("engineer cannot edit an approved report", !(await engineer.from("test_reports").update({ remarks: "x" }).eq("id", approved.id).select()).data?.length);
check("head cannot edit an approved report", !(await head.from("test_reports").update({ remarks: "x" }).eq("id", approved.id).select()).data?.length);
check("engineer cannot change observations of an approved report", !(await engineer.from("test_observations").update({ engineer_remarks: "x" }).eq("report_id", approved.id).select()).data?.length);
check("engineer cannot approve a submitted report", !(await engineer.from("test_reports").update({ status: "approved" }).eq("id", submitted.id).select()).data?.length);
check("an unsubmitted report cannot be approved", !(await engineer.from("test_reports").update({ status: "approved" }).eq("id", open.id).select()).data?.length);
check("engineer cannot edit MPE tables", !!(await engineer.from("mpe_tables").insert({ accuracy_class: "III", from_n: 0, to_n: 1, mpe_e_factor: 9 })).error);
const { data: { user } } = await engineer.auth.getUser();
check("engineer cannot promote themselves", !!(await engineer.from("profiles").update({ role: "super_admin" }).eq("id", user!.id)).error);
check("audit log cannot be deleted", !!(await head.from("audit_logs").delete().not("id", "is", null)).error);
process.exit(failures ? 1 : 0);
