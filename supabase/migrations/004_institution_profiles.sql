-- 004_institution_profiles.sql — إحصائيات المؤسسة + الأقسام والمسالك + فئات وملفات الأطر + حاوية صور خاصة.
-- ينفَّذ يدويًا في Supabase → SQL Editor. هذه النسخة بأوامر SQL عادية كاملة (بلا DO ولا SQL ديناميكي).
-- إن واجهت خطأ فنفّذ الأجزاء الثلاثة بالترتيب كلًا على حدة (الملفات في supabase/migrations/004_parts/) وأخبرني برقم الجزء ونص الخطأ.
-- آمن لإعادة التشغيل. لا يعدّل 001/002/003 ولا يحذف بيانات. يعتمد على public.is_admin() و public.tg_base_defaults().

-- ================= الجزء أ: الجداول =================
-- ================= إحصائيات المؤسسة (أرقام رسمية يدخلها المسؤول؛ لا تُحسب آليًا) =================
create table if not exists public.school_statistics (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'custom' check (kind in ('students','classes','staff','custom')),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  label_fr text check (char_length(label_fr) <= 80),
  value integer not null check (value between 0 and 100000),
  as_of date check (as_of is null or as_of between date '2000-01-01' and date '2100-01-01'),
  official_confirmed boolean not null default false,
  sort_order int not null default 0 check (sort_order between -9999 and 9999),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint school_statistics_published_confirmed check (status <> 'published' or official_confirmed)
);
create unique index if not exists school_statistics_kind_uidx on public.school_statistics (kind) where kind <> 'custom' and status <> 'archived';

-- ================= الأقسام والمسالك =================
create table if not exists public.school_classes (
  id uuid primary key default gen_random_uuid(),
  level text not null check (char_length(btrim(level)) between 1 and 60),
  level_fr text check (char_length(level_fr) <= 60),
  track text check (char_length(track) <= 80),
  track_fr text check (char_length(track_fr) <= 80),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  name_fr text check (char_length(name_fr) <= 80),
  code text check (char_length(code) <= 20),
  description text check (char_length(description) <= 600),
  description_fr text check (char_length(description_fr) <= 600),
  students_count integer check (students_count is null or students_count between 0 and 500),
  sort_order int not null default 0 check (sort_order between -9999 and 9999),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create unique index if not exists school_classes_level_name_uidx on public.school_classes (lower(btrim(level)), lower(btrim(name))) where status <> 'archived';

-- ================= فئات الأطر =================
create table if not exists public.staff_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  name_fr text check (char_length(name_fr) <= 60),
  sort_order int not null default 0 check (sort_order between -9999 and 9999),
  status text not null default 'published' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create unique index if not exists staff_categories_name_uidx on public.staff_categories (lower(btrim(name))) where status <> 'archived';
-- فئات هيكلية ذكرها طلب المشروع (ليست بيانات أشخاص). تُضاف مرة واحدة فقط إذا كان الجدول فارغًا، ويعدّلها المسؤول بحرية.
insert into public.staff_categories (name, name_fr, sort_order, status)
select v.n, v.f, v.o, 'published' from (values
  ('الإدارة التربوية','Administration pédagogique',10), ('الأطر التربوية','Personnel pédagogique',20),
  ('الأطر الإدارية','Personnel administratif',30), ('أطر الدعم','Personnel de soutien',40)) v(n,f,o)
where not exists (select 1 from public.staff_categories);

-- ================= ملفات الأطر =================
-- الصورة: مسار داخل الحاوية الخاصة staff-photos فقط ({id}/profile-{timestamp}.webp) — لا صور مضمّنة داخل القاعدة ولا رابط عام دائم.
create table if not exists public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  job_title text check (char_length(job_title) <= 100), job_title_fr text check (char_length(job_title_fr) <= 100),
  specialty text check (char_length(specialty) <= 100), specialty_fr text check (char_length(specialty_fr) <= 100),
  category_id uuid references public.staff_categories(id) on delete restrict,
  department text check (char_length(department) <= 100), department_fr text check (char_length(department_fr) <= 100),
  bio text check (char_length(bio) <= 1200), bio_fr text check (char_length(bio_fr) <= 1200),
  photo_path text,
  consent_confirmed boolean not null default false,
  sort_order int not null default 0 check (sort_order between -9999 and 9999),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint staff_photo_path_shape check (photo_path is null or photo_path ~ ('^' || id::text || '/profile-[0-9]{10,14}\.webp$')),
  constraint staff_published_consent check (status <> 'published' or consent_confirmed),
  constraint staff_published_has_category check (status <> 'published' or category_id is not null)
);
create index if not exists staff_profiles_category_idx on public.staff_profiles (category_id);

-- ================= الجزء ب: طوابع + فهارس + صلاحيات + RLS (كل أمر كامل ومستقل) =================

-- ---- school_statistics
drop trigger if exists school_statistics_defaults on public.school_statistics;
create trigger school_statistics_defaults
  before insert or update on public.school_statistics
  for each row execute function public.tg_base_defaults();

create index if not exists school_statistics_status_sort_idx
  on public.school_statistics (status, sort_order);

revoke all on public.school_statistics from anon, authenticated;
grant select on public.school_statistics to anon;
grant select, insert, update, delete on public.school_statistics to authenticated;

alter table public.school_statistics enable row level security;

drop policy if exists school_statistics_admin_all on public.school_statistics;
create policy school_statistics_admin_all
  on public.school_statistics
  for all
  to authenticated
  using ( public.is_admin() )
  with check ( public.is_admin() );

drop policy if exists school_statistics_public_read on public.school_statistics;
create policy school_statistics_public_read
  on public.school_statistics
  for select
  to anon, authenticated
  using ( status = 'published' );

-- ---- school_classes
drop trigger if exists school_classes_defaults on public.school_classes;
create trigger school_classes_defaults
  before insert or update on public.school_classes
  for each row execute function public.tg_base_defaults();

create index if not exists school_classes_status_sort_idx
  on public.school_classes (status, sort_order);

revoke all on public.school_classes from anon, authenticated;
grant select on public.school_classes to anon;
grant select, insert, update, delete on public.school_classes to authenticated;

alter table public.school_classes enable row level security;

drop policy if exists school_classes_admin_all on public.school_classes;
create policy school_classes_admin_all
  on public.school_classes
  for all
  to authenticated
  using ( public.is_admin() )
  with check ( public.is_admin() );

drop policy if exists school_classes_public_read on public.school_classes;
create policy school_classes_public_read
  on public.school_classes
  for select
  to anon, authenticated
  using ( status = 'published' );

-- ---- staff_categories
drop trigger if exists staff_categories_defaults on public.staff_categories;
create trigger staff_categories_defaults
  before insert or update on public.staff_categories
  for each row execute function public.tg_base_defaults();

create index if not exists staff_categories_status_sort_idx
  on public.staff_categories (status, sort_order);

revoke all on public.staff_categories from anon, authenticated;
grant select on public.staff_categories to anon;
grant select, insert, update, delete on public.staff_categories to authenticated;

alter table public.staff_categories enable row level security;

drop policy if exists staff_categories_admin_all on public.staff_categories;
create policy staff_categories_admin_all
  on public.staff_categories
  for all
  to authenticated
  using ( public.is_admin() )
  with check ( public.is_admin() );

drop policy if exists staff_categories_public_read on public.staff_categories;
create policy staff_categories_public_read
  on public.staff_categories
  for select
  to anon, authenticated
  using ( status = 'published' );

-- ---- staff_profiles
drop trigger if exists staff_profiles_defaults on public.staff_profiles;
create trigger staff_profiles_defaults
  before insert or update on public.staff_profiles
  for each row execute function public.tg_base_defaults();

create index if not exists staff_profiles_status_sort_idx
  on public.staff_profiles (status, sort_order);

revoke all on public.staff_profiles from anon, authenticated;
grant select on public.staff_profiles to anon;
grant select, insert, update, delete on public.staff_profiles to authenticated;

alter table public.staff_profiles enable row level security;

drop policy if exists staff_profiles_admin_all on public.staff_profiles;
create policy staff_profiles_admin_all
  on public.staff_profiles
  for all
  to authenticated
  using ( public.is_admin() )
  with check ( public.is_admin() );

drop policy if exists staff_profiles_public_read on public.staff_profiles;
create policy staff_profiles_public_read
  on public.staff_profiles
  for select
  to anon, authenticated
  using ( status = 'published' );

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
