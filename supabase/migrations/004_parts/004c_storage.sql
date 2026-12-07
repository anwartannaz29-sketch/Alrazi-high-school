-- 004 — الجزء ج (نفّذه كاملًا وحده)
-- ================= الجزء ج: حاوية الصور الخاصة staff-photos =================
-- خاصة (public=false): لا رابط عام دائم. الزائر يحصل على روابط موقّعة قصيرة العمر فقط لصور الملفات المنشورة (سياسة SELECT أدناه).
-- الحاوية تفرض على الخادم: WebP فقط وحدّ 512KB (الهدف 100–180KB). الرفع/الحذف للمسؤول فقط ومسار الملف بنمط {uuid}/profile-{timestamp}.webp.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-photos', 'staff-photos', false, 524288, array['image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = 524288,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists staff_photos_select on storage.objects;
create policy staff_photos_select
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'staff-photos'
    and (
      public.is_admin()
      or exists (
        select 1
        from public.staff_profiles p
        where p.status = 'published'
          and p.consent_confirmed
          and p.photo_path = storage.objects.name
      )
    )
  );

drop policy if exists staff_photos_admin_insert on storage.objects;
create policy staff_photos_admin_insert
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'staff-photos'
    and public.is_admin()
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/profile-[0-9]{10,14}\.webp$'
  );

drop policy if exists staff_photos_admin_delete on storage.objects;
create policy staff_photos_admin_delete
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'staff-photos'
    and public.is_admin()
  );
-- لا سياسة UPDATE عمدًا: الاستبدال = رفع ملف جديد بمسار جديد ثم حذف القديم بعد نجاح الحفظ.
