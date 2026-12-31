-- Validate report relationships and submission even when using the API directly.
create function private.check_report_integrity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mandatory jsonb;
  expected text;
  has_failure boolean;
  has_pass boolean;
begin
  if tg_op = 'UPDATE' and
     (new.instrument_id, new.manufacturer_id) is distinct from (old.instrument_id, old.manufacturer_id) then
    raise exception 'The instrument and manufacturer cannot be changed after report creation';
  end if;
  if not exists (select 1 from public.instruments i
                 where i.id = new.instrument_id and i.manufacturer_id = new.manufacturer_id) then
    raise exception 'The instrument must belong to the report manufacturer';
  end if;
  if tg_op = 'UPDATE' and new.status = 'submitted' and old.status <> 'submitted' then
    if new.test_date_from is null or new.test_date_to is null
       or new.test_date_to < new.test_date_from or new.env_temp is null or new.env_humidity is null then
      raise exception 'Complete the test period and environment before submitting';
    end if;
    select value into mandatory from public.app_settings where key = 'mandatory_tests';
    if mandatory is null then
      mandatory := '["PRELIMINARY","LINEARITY","REPEATABILITY","ECCENTRIC","CREEP","TEMPERATURE","VOLTAGE"]'::jsonb;
    end if;
    if jsonb_typeof(mandatory) <> 'array' or jsonb_array_length(mandatory) = 0 then
      raise exception 'Configure mandatory tests before submitting';
    end if;
    if exists (
      select 1 from jsonb_array_elements_text(mandatory) as m(code)
      left join public.test_observations o on o.report_id = new.id and o.test_code = m.code
      where o.id is null or o.result = 'pending'
         or (o.result = 'na' and coalesce(trim(o.na_justification), '') = '')
    ) then
      raise exception 'Complete all mandatory tests before submitting';
    end if;
    select exists(select 1 from public.test_observations where report_id = new.id and result = 'fail'),
           exists(select 1 from public.test_observations where report_id = new.id and result = 'pass')
      into has_failure, has_pass;
    expected := case when has_failure then 'fail' when has_pass then 'pass' else 'pending' end;
    if new.overall_result::text <> expected or expected = 'pending' then
      raise exception 'The overall result does not match the recorded tests';
    end if;
  end if;
  return new;
end $$;
create trigger zz_report_integrity before insert or update on public.test_reports
for each row execute function private.check_report_integrity();

create function private.guard_instrument_manufacturer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.manufacturer_id is distinct from old.manufacturer_id and
     exists (select 1 from public.test_reports where instrument_id = old.id) then
    raise exception 'An instrument used in a report cannot be moved to another manufacturer';
  end if;
  return new;
end $$;
create trigger guard_manufacturer before update on public.instruments
for each row execute function private.guard_instrument_manufacturer();

revoke execute on function private.check_report_integrity(), private.guard_instrument_manufacturer() from public, anon;
grant execute on function private.check_report_integrity(), private.guard_instrument_manufacturer() to authenticated;

-- PostgreSQL lpad truncates strings longer than its requested width.
create or replace function private.next_report_no() returns text
language plpgsql security definer set search_path = '' as $$
declare y int := extract(year from now() at time zone 'Asia/Kolkata'); n int;
begin
  insert into private.report_counters as c (year, last) values (y, 1)
  on conflict (year) do update set last = c.last + 1 returning last into n;
  return format('LM/NAWI/%s/%s', y, lpad(n::text, greatest(4, length(n::text)), '0'));
end $$;

-- Verification should identify the instrument as it appeared at submission.
create or replace function public.verify_report(_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('report_no', r.report_no, 'version', r.version, 'status', r.status,
    'result', r.overall_result, 'approved_at', r.approved_at,
    'model_no', coalesce(r.snapshot->'instrument'->>'model_no', i.model_no),
    'serial_no', coalesce(r.snapshot->'instrument'->>'serial_no', i.serial_no),
    'accuracy_class', coalesce(r.snapshot->'instrument'->>'accuracy_class', i.accuracy_class::text),
    'manufacturer', coalesce(r.snapshot->'manufacturer'->>'name', m.name),
    'lab', coalesce(r.snapshot->'lab'->>'name', l.name))
  from public.test_reports r
  join public.instruments i on i.id = r.instrument_id
  join public.manufacturers m on m.id = r.manufacturer_id
  join public.labs l on l.id = r.lab_id
  where r.verify_token = _token
$$;
