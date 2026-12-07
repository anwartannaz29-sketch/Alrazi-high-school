-- 004 — الجزء ب (نفّذه كاملًا وحده)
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
