-- Part 8: receipt pictures

-- A PUBLIC bucket called "receipts": anyone with a picture's link can open it.
-- Only images, up to 5 MB. Supabase itself refuses anything else.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', true, 5242880, array['image/*'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- For now, anyone can add pictures to the bucket.
-- There is no delete or update rule, so nobody can delete them from the website.
drop policy if exists "Anyone can add receipts" on storage.objects;
create policy "Anyone can add receipts" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'receipts');

-- Optional link to the picture. Rows without a picture leave it empty.
alter table public.expenses add column if not exists receipt_url text;
