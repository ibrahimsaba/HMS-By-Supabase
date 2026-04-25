-- سماح للمستخدم يرفع في folder باسمه بس
create policy "Users can upload their own avatar"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'avatars' and
  (storage.foldername(name))[1] = auth.uid()::text
);

-- سماح للكل يقرأ
create policy "Avatars are publicly accessible"
on storage.objects for select
to public
using (bucket_id = 'avatars');

-- سماح للمستخدم يحذف صورته
create policy "Users can delete their own avatar"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'avatars' and
  (storage.foldername(name))[1] = auth.uid()::text
);

-- سماح للمستخدم يعدّل صورته
create policy "Users can update their own avatar"
on storage.objects for update
to authenticated
using (
  bucket_id = 'avatars' and
  (storage.foldername(name))[1] = auth.uid()::text
);