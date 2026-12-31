-- Allow the tare, tilting, warm-up, span stability, endurance and disturbance tests.
alter table public.test_observations drop constraint test_observations_test_code_check;
alter table public.test_observations add constraint test_observations_test_code_check check (test_code in (
  'PRELIMINARY','LINEARITY','REPEATABILITY','ECCENTRIC','HYSTERESIS','CREEP','TEMPERATURE','DAMP_HEAT','VOLTAGE','OTHER',
  'TARE','TILTING','WARMUP','SPAN_STABILITY','ENDURANCE','DISTURBANCE'));
