create schema if not exists private;

create type public.user_role as enum ('super_admin','lab_head','engineer','viewer');
create type public.accuracy_class as enum ('I','II','III','IIII');
create type public.report_status as enum ('draft','in_progress','submitted','approved','rejected');
create type public.overall_result as enum ('pending','pass','fail');
create type public.test_result as enum ('pass','fail','pending','na');

create table public.labs (
  id uuid primary key default gen_random_uuid(),
  name text not null, code text not null unique, address text not null default '',
  city text not null default '', state text not null default '', pin text not null default '',
  email text not null default '', phone text not null default '', accreditation_no text not null default '',
  head_name text not null default '', head_designation text not null default '', logo_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.manufacturers (
  id uuid primary key default gen_random_uuid(),
  name text not null, applicant_name text not null default '', address text not null default '',
  city text not null default '', state text not null default '', pin text not null default '',
  email text not null default '', phone text not null default '', gstin text, country text not null default 'India',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.instruments (
  id uuid primary key default gen_random_uuid(),
  manufacturer_id uuid not null references public.manufacturers on delete restrict,
  model_no text not null, serial_no text not null, instrument_type text not null,
  accuracy_class public.accuracy_class not null,
  max_capacity numeric not null check (max_capacity > 0),
  min_capacity numeric not null check (min_capacity >= 0),
  e numeric not null check (e > 0), d numeric not null check (d > 0),
  unit text not null default 'kg' check (unit in ('mg','g','kg','t')),
  n_max numeric generated always as (round(max_capacity / e, 3)) stored,
  load_receptor text not null default '', power_supply text not null default '',
  temp_min numeric not null default -10, temp_max numeric not null default 40,
  manufacturer_country text not null default 'India', marked_info jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (manufacturer_id, model_no, serial_no)
);
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '', email text not null default '',
  role public.user_role not null default 'viewer',
  lab_id uuid references public.labs on delete set null,
  manufacturer_id uuid references public.manufacturers on delete set null,
  phone text not null default '', designation text not null default '',
  avatar_url text, signature_path text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.test_reports (
  id uuid primary key default gen_random_uuid(),
  report_no text not null default '', version int not null default 1,
  parent_id uuid references public.test_reports on delete restrict,
  instrument_id uuid not null references public.instruments on delete restrict,
  manufacturer_id uuid not null references public.manufacturers on delete restrict,
  lab_id uuid not null references public.labs on delete restrict,
  status public.report_status not null default 'draft',
  overall_result public.overall_result not null default 'pending',
  created_by uuid references public.profiles on delete set null,
  submitted_by uuid references public.profiles on delete set null, submitted_at timestamptz,
  approved_by uuid references public.profiles on delete set null, approved_at timestamptz,
  review_note text not null default '',
  test_date_from date, test_date_to date,
  env_temp numeric, env_humidity numeric check (env_humidity between 0 and 100), atmospheric_pressure numeric,
  standard_weights jsonb not null default '[]', remarks text not null default '',
  in_service boolean not null default false,
  completion_percent int not null default 0 check (completion_percent between 0 and 100),
  snapshot jsonb, verify_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (report_no, version)
);
create table public.test_observations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.test_reports on delete cascade,
  test_code text not null check (test_code in ('PRELIMINARY','LINEARITY','REPEATABILITY','ECCENTRIC','HYSTERESIS','CREEP','TEMPERATURE','DAMP_HEAT','VOLTAGE','OTHER')),
  test_title text not null, clause_ref text not null default '',
  observations jsonb not null default '{}', summary jsonb not null default '{}',
  result public.test_result not null default 'pending',
  na_justification text not null default '', engineer_remarks text not null default '', standard_weights text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (report_id, test_code)
);
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.test_reports on delete cascade,
  file_name text not null, file_type text not null, file_size int not null default 0, storage_path text not null unique,
  category text not null check (category in ('photo','document','calibration_certificate')),
  caption text not null default '', uploaded_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.signatures (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.test_reports on delete cascade,
  signed_by uuid not null references public.profiles on delete restrict,
  signer_name text not null, designation text not null default '',
  role text not null check (role in ('tested_by','approved_by')),
  signature_path text not null, signed_at timestamptz not null default now(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (report_id, role)
);
create table public.mpe_tables (
  id uuid primary key default gen_random_uuid(),
  accuracy_class public.accuracy_class not null,
  from_n numeric not null check (from_n >= 0), to_n numeric check (to_n is null or to_n > from_n),
  mpe_e_factor numeric not null check (mpe_e_factor > 0),
  version text not null default 'OIML R 76-1:2006', is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.app_settings (
  key text primary key, value jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid, user_name text not null default '', action text not null,
  entity text not null, entity_id text, report_id uuid, lab_id uuid,
  old_data jsonb, new_data jsonb, created_at timestamptz not null default now()
);

create index on public.instruments (manufacturer_id);
create index on public.instruments (model_no);
create index on public.instruments (serial_no);
create index on public.test_reports (lab_id, status);
create index on public.test_reports (instrument_id);
create index on public.test_reports (manufacturer_id);
create index on public.test_reports (created_at desc);
create index on public.attachments (report_id);
create index on public.audit_logs (report_id);
create index on public.audit_logs (created_at desc);
create index on public.profiles (lab_id);

-- ---------- access helpers ----------
create function private.my_role() returns public.user_role language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() $$;
create function private.my_lab() returns uuid language sql stable security definer set search_path = '' as
$$ select lab_id from public.profiles where id = auth.uid() $$;
create function private.my_manufacturer() returns uuid language sql stable security definer set search_path = '' as
$$ select manufacturer_id from public.profiles where id = auth.uid() $$;

create function private.can_view(_lab uuid, _manufacturer uuid, _status public.report_status)
returns boolean language sql stable security definer set search_path = '' as $$
  select case private.my_role()
    when 'super_admin' then true
    when 'lab_head' then _lab = private.my_lab()
    when 'engineer' then _lab = private.my_lab()
    when 'viewer' then _manufacturer = private.my_manufacturer() and _status in ('approved','rejected')
    else false end
$$;
create function private.can_view_report(_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.test_reports r where r.id = _id and private.can_view(r.lab_id, r.manufacturer_id, r.status))
$$;
create function private.can_edit_report(_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.test_reports r where r.id = _id
    and r.status in ('draft','in_progress','rejected')
    and (private.my_role() = 'super_admin' or (private.my_role() = 'engineer' and r.lab_id = private.my_lab())))
$$;
create function private.can_countersign(_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.test_reports r where r.id = _id and r.status = 'submitted'
    and (private.my_role() = 'super_admin' or (private.my_role() = 'lab_head' and r.lab_id = private.my_lab())))
$$;
create function private.safe_uuid(_t text) returns uuid language sql immutable set search_path = '' as $$
  select case when _t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then _t::uuid end
$$;

-- ---------- triggers ----------
create function private.touch() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['labs','manufacturers','instruments','profiles','test_reports','test_observations','attachments','signatures','mpe_tables','app_settings'] loop
    execute format('create trigger touch before update on public.%I for each row execute function private.touch()', t);
  end loop;
end $$;

create function private.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Role is never taken from user-editable metadata.
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email,''), coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email,''),'@',1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.new_user();

create function private.guard_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and private.my_role() <> 'super_admin'
     and (new.role, new.lab_id, new.manufacturer_id, new.email) is distinct from (old.role, old.lab_id, old.manufacturer_id, old.email) then
    raise exception 'Only a Super Admin can change role or lab assignment';
  end if;
  return new;
end $$;
create trigger guard before update on public.profiles for each row execute function private.guard_profile();

create table private.report_counters (year int primary key, last int not null);
create function private.next_report_no() returns text language plpgsql security definer set search_path = '' as $$
declare y int := extract(year from now() at time zone 'Asia/Kolkata'); n int;
begin
  insert into private.report_counters as c (year, last) values (y, 1)
  on conflict (year) do update set last = c.last + 1 returning last into n;
  return format('LM/NAWI/%s/%s', y, lpad(n::text, 4, '0'));
end $$;

create function private.report_insert() returns trigger language plpgsql set search_path = '' as $$
declare parent public.test_reports;
begin
  new.status := 'draft';
  new.snapshot := null;
  new.submitted_by := null; new.submitted_at := null; new.approved_by := null; new.approved_at := null;
  new.verify_token := gen_random_uuid();
  new.created_by := auth.uid();
  if new.parent_id is null then
    new.report_no := private.next_report_no();
    new.version := 1;
  else
    select * into strict parent from public.test_reports where id = new.parent_id;
    new.report_no := parent.report_no;
    select max(version) + 1 into new.version from public.test_reports where report_no = parent.report_no;
  end if;
  return new;
end $$;
create trigger before_insert before insert on public.test_reports for each row execute function private.report_insert();

create function private.report_update() returns trigger language plpgsql set search_path = '' as $$
declare urole text := coalesce(private.my_role()::text, ''); decision public.report_status; note text;
begin
  if old.status = 'approved' then
    raise exception 'Approved reports are locked. Create a new version instead.';
  end if;
  new.report_no := old.report_no; new.version := old.version; new.parent_id := old.parent_id;
  new.created_by := old.created_by; new.verify_token := old.verify_token; new.lab_id := old.lab_id;

  if old.status = 'submitted' then
    if urole not in ('lab_head','super_admin') or new.status not in ('approved','rejected') then
      raise exception 'A submitted report can only be approved or rejected by the Lab Head';
    end if;
    decision := new.status; note := new.review_note;
    new := old; new.status := decision; new.review_note := note; new.updated_at := now();
    if decision = 'approved' then
      if not exists (select 1 from public.signatures s where s.report_id = old.id and s.role = 'approved_by') then
        raise exception 'Sign the report before approving it';
      end if;
      new.approved_by := auth.uid(); new.approved_at := now();
    elsif coalesce(trim(note),'') = '' then
      raise exception 'Give a reason for rejecting the report';
    end if;
    return new;
  end if;

  if new.status in ('approved','rejected') and new.status <> old.status then
    raise exception 'A report must be submitted before it can be decided';
  end if;
  new.approved_by := null; new.approved_at := null;
  if new.status = 'submitted' then
    if new.overall_result = 'pending' then raise exception 'Complete all mandatory tests before submitting'; end if;
    if not exists (select 1 from public.signatures s where s.report_id = old.id and s.role = 'tested_by') then
      raise exception 'The Test Engineer signature is required before submitting';
    end if;
    new.submitted_by := auth.uid(); new.submitted_at := now();
    select jsonb_build_object(
      'instrument', (select to_jsonb(i) from public.instruments i where i.id = new.instrument_id),
      'manufacturer', (select to_jsonb(m) from public.manufacturers m where m.id = new.manufacturer_id),
      'lab', (select to_jsonb(l) from public.labs l where l.id = new.lab_id),
      'mpe', (select jsonb_agg(to_jsonb(t)) from public.mpe_tables t where t.is_active),
      'settings', (select coalesce(jsonb_object_agg(a.key, a.value), '{}') from public.app_settings a)
    ) into new.snapshot;
  else
    new.submitted_by := old.submitted_by; new.submitted_at := old.submitted_at; new.snapshot := null;
  end if;
  return new;
end $$;
create trigger before_update before update on public.test_reports for each row execute function private.report_update();

create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  rid uuid; lab uuid; act text := lower(tg_op); who text;
begin
  -- Autosaves of observations are only logged when the verdict changes.
  if tg_table_name = 'test_observations' and tg_op = 'UPDATE' and o->>'result' = n->>'result' then return new; end if;
  if tg_table_name = 'test_reports' then
    if tg_op = 'UPDATE' and o->>'status' = n->>'status' and o->>'overall_result' = n->>'overall_result' then return new; end if;
    rid := (r->>'id')::uuid;
    if tg_op = 'INSERT' then act := 'create';
    elsif tg_op = 'UPDATE' and o->>'status' <> n->>'status' then act := n->>'status';
    end if;
  elsif r ? 'report_id' then rid := (r->>'report_id')::uuid;
  end if;
  select lab_id into lab from public.test_reports where id = rid;
  select full_name into who from public.profiles where id = auth.uid();
  insert into public.audit_logs (user_id, user_name, action, entity, entity_id, report_id, lab_id, old_data, new_data)
  values (auth.uid(), coalesce(who,'system'), act, tg_table_name, coalesce(r->>'id', r->>'key'), rid,
          coalesce(lab, private.my_lab()), o - 'snapshot' - 'observations', n - 'snapshot' - 'observations');
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['labs','manufacturers','instruments','profiles','test_reports','test_observations','attachments','signatures','mpe_tables','app_settings'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit()', t);
  end loop;
end $$;

-- ---------- RPCs ----------
create function public.log_export(_report uuid, _format text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_view_report(_report) then raise exception 'Not allowed'; end if;
  insert into public.audit_logs (user_id, user_name, action, entity, entity_id, report_id, lab_id)
  select auth.uid(), p.full_name, 'export_' || left(_format, 10), 'test_reports', _report::text, _report, r.lab_id
  from public.profiles p, public.test_reports r where p.id = auth.uid() and r.id = _report;
end $$;

create function public.new_version(_report uuid) returns uuid language plpgsql security invoker set search_path = '' as $$
declare nid uuid;
begin
  insert into public.test_reports (parent_id, instrument_id, manufacturer_id, lab_id, test_date_from, test_date_to,
    env_temp, env_humidity, atmospheric_pressure, standard_weights, remarks, in_service, completion_percent, overall_result)
  select id, instrument_id, manufacturer_id, lab_id, test_date_from, test_date_to,
    env_temp, env_humidity, atmospheric_pressure, standard_weights, remarks, in_service, completion_percent, overall_result
  from public.test_reports where id = _report returning id into nid;
  if nid is null then raise exception 'Report not found'; end if;
  insert into public.test_observations (report_id, test_code, test_title, clause_ref, observations, summary, result, na_justification, engineer_remarks, standard_weights)
  select nid, test_code, test_title, clause_ref, observations, summary, result, na_justification, engineer_remarks, standard_weights
  from public.test_observations where report_id = _report;
  return nid;
end $$;

-- Public QR verification: deliberately exposes only headline facts for an unguessable token.
create function public.verify_report(_token uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('report_no', r.report_no, 'version', r.version, 'status', r.status, 'result', r.overall_result,
    'approved_at', r.approved_at, 'model_no', i.model_no, 'serial_no', i.serial_no, 'accuracy_class', i.accuracy_class,
    'manufacturer', m.name, 'lab', l.name)
  from public.test_reports r
  join public.instruments i on i.id = r.instrument_id
  join public.manufacturers m on m.id = r.manufacturer_id
  join public.labs l on l.id = r.lab_id
  where r.verify_token = _token
$$;

-- ---------- grants ----------
revoke all on all tables in schema public from anon;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke execute on function public.log_export(uuid, text), public.new_version(uuid) from public, anon;
grant execute on function public.log_export(uuid, text), public.new_version(uuid) to authenticated;
revoke execute on function public.verify_report(uuid) from public;
grant execute on function public.verify_report(uuid) to anon, authenticated;

-- ---------- row level security ----------
do $$ declare t text; begin
  foreach t in array array['labs','manufacturers','instruments','profiles','test_reports','test_observations','attachments','signatures','mpe_tables','app_settings','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy read on public.profiles for select to authenticated using (
  id = (select auth.uid()) or (select private.my_role()) = 'super_admin'
  or ((select private.my_role()) in ('lab_head','engineer') and lab_id = (select private.my_lab())));
create policy own on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy admin on public.profiles for update to authenticated using ((select private.my_role()) = 'super_admin') with check ((select private.my_role()) = 'super_admin');

create policy read on public.labs for select to authenticated using (true);
create policy admin on public.labs for all to authenticated using ((select private.my_role()) = 'super_admin') with check ((select private.my_role()) = 'super_admin');
create policy head on public.labs for update to authenticated
  using ((select private.my_role()) = 'lab_head' and id = (select private.my_lab()))
  with check ((select private.my_role()) = 'lab_head' and id = (select private.my_lab()));

create policy read on public.manufacturers for select to authenticated using (
  (select private.my_role()) <> 'viewer' or id = (select private.my_manufacturer()));
create policy add on public.manufacturers for insert to authenticated with check ((select private.my_role()) in ('engineer','super_admin'));
create policy edit on public.manufacturers for update to authenticated using ((select private.my_role()) in ('engineer','super_admin')) with check ((select private.my_role()) in ('engineer','super_admin'));
create policy remove on public.manufacturers for delete to authenticated using ((select private.my_role()) = 'super_admin');

create policy read on public.instruments for select to authenticated using (
  (select private.my_role()) <> 'viewer' or manufacturer_id = (select private.my_manufacturer()));
create policy add on public.instruments for insert to authenticated with check ((select private.my_role()) in ('engineer','super_admin'));
create policy edit on public.instruments for update to authenticated using ((select private.my_role()) in ('engineer','super_admin')) with check ((select private.my_role()) in ('engineer','super_admin'));
create policy remove on public.instruments for delete to authenticated using ((select private.my_role()) = 'super_admin');

create policy read on public.test_reports for select to authenticated using (private.can_view(lab_id, manufacturer_id, status));
create policy add on public.test_reports for insert to authenticated with check (
  (select private.my_role()) = 'super_admin' or ((select private.my_role()) = 'engineer' and lab_id = (select private.my_lab())));
create policy edit on public.test_reports for update to authenticated
  using (private.can_edit_report(id) or private.can_countersign(id))
  with check ((select private.my_role()) = 'super_admin' or ((select private.my_role()) in ('engineer','lab_head') and lab_id = (select private.my_lab())));
create policy remove on public.test_reports for delete to authenticated using (
  status = 'draft' and ((select private.my_role()) = 'super_admin'
    or ((select private.my_role()) = 'engineer' and created_by = (select auth.uid()))));

create policy read on public.test_observations for select to authenticated using (private.can_view_report(report_id));
create policy write on public.test_observations for all to authenticated using (private.can_edit_report(report_id)) with check (private.can_edit_report(report_id));
create policy read on public.attachments for select to authenticated using (private.can_view_report(report_id));
create policy write on public.attachments for all to authenticated using (private.can_edit_report(report_id)) with check (private.can_edit_report(report_id));
create policy read on public.signatures for select to authenticated using (private.can_view_report(report_id));
create policy tester on public.signatures for all to authenticated
  using (role = 'tested_by' and private.can_edit_report(report_id))
  with check (role = 'tested_by' and signed_by = (select auth.uid()) and private.can_edit_report(report_id));
create policy approver on public.signatures for all to authenticated
  using (role = 'approved_by' and private.can_countersign(report_id))
  with check (role = 'approved_by' and signed_by = (select auth.uid()) and private.can_countersign(report_id));

create policy read on public.mpe_tables for select to authenticated using (true);
create policy admin on public.mpe_tables for all to authenticated using ((select private.my_role()) = 'super_admin') with check ((select private.my_role()) = 'super_admin');
create policy read on public.app_settings for select to authenticated using (true);
create policy admin on public.app_settings for all to authenticated using ((select private.my_role()) = 'super_admin') with check ((select private.my_role()) = 'super_admin');

create policy read on public.audit_logs for select to authenticated using (
  (select private.my_role()) = 'super_admin'
  or ((select private.my_role()) = 'lab_head' and lab_id = (select private.my_lab()))
  or ((select private.my_role()) = 'engineer' and report_id is not null and private.can_view_report(report_id)));

-- ---------- storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('report-attachments','report-attachments', false, 10485760, array['image/jpeg','image/png','application/pdf']),
  ('signatures','signatures', false, 2097152, array['image/jpeg','image/png'])
on conflict (id) do nothing;

create policy report_files_read on storage.objects for select to authenticated
  using (bucket_id in ('report-attachments','signatures') and private.can_view_report(private.safe_uuid((storage.foldername(name))[1])));
create policy attachment_write on storage.objects for insert to authenticated
  with check (bucket_id = 'report-attachments' and private.can_edit_report(private.safe_uuid((storage.foldername(name))[1])));
create policy attachment_delete on storage.objects for delete to authenticated
  using (bucket_id = 'report-attachments' and private.can_edit_report(private.safe_uuid((storage.foldername(name))[1])));
create policy signature_write on storage.objects for insert to authenticated
  with check (bucket_id = 'signatures' and (private.can_edit_report(private.safe_uuid((storage.foldername(name))[1]))
    or private.can_countersign(private.safe_uuid((storage.foldername(name))[1]))));
create policy own_signature on storage.objects for all to authenticated
  using (bucket_id = 'signatures' and (storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = (select auth.uid())::text)
  with check (bucket_id = 'signatures' and (storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = (select auth.uid())::text);
