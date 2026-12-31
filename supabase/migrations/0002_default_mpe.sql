-- A new installation needs the R 76-1 Table 6 bands; no other data is preloaded.
insert into public.mpe_tables (accuracy_class, from_n, to_n, mpe_e_factor)
select c::public.accuracy_class, f, t, m from (values
  ('I',0,50000,0.5), ('I',50000,200000,1), ('I',200000,null,1.5),
  ('II',0,5000,0.5), ('II',5000,20000,1), ('II',20000,100000,1.5),
  ('III',0,500,0.5), ('III',500,2000,1), ('III',2000,10000,1.5),
  ('IIII',0,50,0.5), ('IIII',50,200,1), ('IIII',200,1000,1.5)
) as v(c, f, t, m)
where not exists (select 1 from public.mpe_tables);
