-- Recreates the two private buckets if they have been removed. Access policies are defined in 0001.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('report-attachments','report-attachments', false, 10485760, array['image/jpeg','image/png','application/pdf']),
  ('signatures','signatures', false, 2097152, array['image/jpeg','image/png'])
on conflict (id) do nothing;
