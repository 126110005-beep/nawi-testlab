/**
 * Creates the first Super Admin of an installation, or resets that account's password.
 * Usage: npm run create-admin -- you@lab.gov.in "Your Name"
 * The password is written to .env.local, which is never committed or deployed.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, rmSync, writeFileSync } from "node:fs";

const [email, name = "Administrator"] = process.argv.slice(2);
if (!/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]+$/.test(email ?? "")) {
  console.error('Usage: npm run create-admin -- you@lab.gov.in "Your Name"');
  process.exit(1);
}
const password = randomBytes(15).toString("base64url");
const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
const sql = `
do $$
declare uid uuid;
begin
  select id into uid from auth.users where email = lower(${q(email)});
  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
    values ('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',lower(${q(email)}),extensions.crypt('${password}',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}',jsonb_build_object('full_name',${q(name)}),now(),now(),'','','','');
    insert into auth.identities (id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
    values (gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',lower(${q(email)}),'email_verified',true),'email',now(),now(),now());
  else
    update auth.users set encrypted_password = extensions.crypt('${password}',extensions.gen_salt('bf')), updated_at = now() where id = uid;
    delete from auth.sessions where user_id = uid;
  end if;
  update public.profiles set role = 'super_admin' where id = uid;
end $$;
`;

const file = "supabase/.temp-admin.sql";
writeFileSync(file, sql);
try {
  execSync(`npx supabase db query --linked --yes -f ${file}`, { stdio: ["ignore", "pipe", "pipe"] });
  const env = readFileSync(".env.local", "utf8").split("\n").filter((l) => l && !l.startsWith("ADMIN_PASSWORD="));
  writeFileSync(".env.local", [...env, `ADMIN_PASSWORD=${password}`].join("\n") + "\n");
  console.log(`${email} is a Super Admin. The password is ADMIN_PASSWORD in .env.local`);
} finally {
  rmSync(file);
}
