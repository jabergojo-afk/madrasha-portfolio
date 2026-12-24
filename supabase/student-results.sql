-- Student Result Management System — Supabase setup
-- Run this whole script in Supabase SQL Editor after creating your Supabase project.
-- Frontend uses only the anon/public key. NEVER put service_role in the website.

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique check (email = lower(email) and email ~ '^[a-z0-9._%+-]+@gmail[.]com$'),
  username text not null unique check (length(trim(username)) between 2 and 60),
  role text not null check (role in ('main','regular')),
  created_at timestamptz not null default now()
);
create unique index if not exists admins_one_main_only
  on public.admins(role) where role = 'main';

create table if not exists public.results (
  id bigint generated always as identity primary key,
  student text not null check (length(trim(student)) between 2 and 100),
  roll text not null check (length(trim(roll)) between 1 and 40),
  class text not null check (length(trim(class)) between 1 and 80),
  exam text not null check (length(trim(exam)) between 1 and 100),
  marks jsonb not null check (jsonb_typeof(marks) = 'object'),
  total numeric(8,2) not null default 0 check (total >= 0),
  grade text not null check (length(trim(grade)) between 1 and 10),
  gpa numeric(3,2) not null check (gpa between 0 and 5),
  passed boolean not null default false,
  published boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(roll, class, exam)
);

create or replace function public.current_admin_role()
returns text
language sql stable security definer
set search_path = ''
as $$
  select a.role from public.admins a where a.user_id = auth.uid() limit 1;
$$;

create or replace function public.validate_result_marks()
returns trigger language plpgsql
set search_path = ''
as $$
declare
  item record;
  sum_marks numeric := 0;
  subject_count integer := 0;
begin
  if jsonb_typeof(new.marks) <> 'object' then
    raise exception 'Marks must be a JSON object';
  end if;
  for item in select key, value from jsonb_each(new.marks) loop
    if length(trim(item.key)) = 0 or jsonb_typeof(item.value) not in ('number','string')
       or trim(both '"' from item.value::text) !~ '^[0-9]+([.][0-9]+)?$' then
      raise exception 'Invalid mark for subject %', item.key;
    end if;
    if trim(both '"' from item.value::text)::numeric < 0
       or trim(both '"' from item.value::text)::numeric > 100 then
      raise exception 'Marks must be between 0 and 100';
    end if;
    sum_marks := sum_marks + trim(both '"' from item.value::text)::numeric;
    subject_count := subject_count + 1;
  end loop;
  if subject_count = 0 then raise exception 'At least one subject is required'; end if;
  new.total := sum_marks;
  new.updated_at := now();
  if new.created_by is null then new.created_by := auth.uid(); end if;
  return new;
end;
$$;

drop trigger if exists results_validate_marks on public.results;
create trigger results_validate_marks
before insert or update on public.results
for each row execute function public.validate_result_marks();

create or replace function public.admin_add_regular(p_email text, p_username text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  target_id uuid;
  normalized_email text := lower(trim(p_email));
begin
  if public.current_admin_role() <> 'main' then
    raise exception 'Only the Main Admin can add administrators';
  end if;
  if normalized_email !~ '^[a-z0-9._%+-]+@gmail[.]com$'
     or length(trim(p_username)) not between 2 and 60 then
    raise exception 'A valid Gmail address and username are required';
  end if;
  perform pg_advisory_xact_lock(481516);
  select u.id into target_id from auth.users u
    where lower(u.email) = normalized_email and u.email_confirmed_at is not null;
  if target_id is null then
    raise exception 'This user must create an account and verify their email first';
  end if;
  if exists(select 1 from public.admins where user_id = target_id) then
    raise exception 'This user is already an administrator';
  end if;
  if (select count(*) from public.admins where role = 'regular') >= 5 then
    raise exception 'Admin limit reached: five Regular Admins maximum';
  end if;
  insert into public.admins(user_id,email,username,role)
  values(target_id,normalized_email,trim(p_username),'regular');
end;
$$;

create or replace function public.admin_remove_regular(p_user_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if public.current_admin_role() <> 'main' then
    raise exception 'Only the Main Admin can remove administrators';
  end if;
  delete from public.admins where user_id = p_user_id and role = 'regular';
  if not found then raise exception 'Regular Admin not found'; end if;
end;
$$;

create or replace function public.admin_leave_team()
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if public.current_admin_role() <> 'regular' then
    raise exception 'Only a Regular Admin can leave the team';
  end if;
  delete from public.admins where user_id = auth.uid() and role = 'regular';
end;
$$;

create or replace function public.get_published_results(p_roll text)
returns table (
  student text, roll text, class text, exam text, marks jsonb,
  total numeric, grade text, gpa numeric, passed boolean, created_at timestamptz
)
language sql stable security definer
set search_path = ''
as $$
  select r.student,r.roll,r.class,r.exam,r.marks,r.total,r.grade,r.gpa,r.passed,r.created_at
  from public.results r
  where r.published = true and r.roll = trim(p_roll)
  order by r.created_at desc;
$$;

alter table public.admins enable row level security;
alter table public.results enable row level security;

drop policy if exists admins_read_self_or_main on public.admins;
create policy admins_read_self_or_main on public.admins
  for select to authenticated
  using (user_id = auth.uid() or public.current_admin_role() = 'main');

drop policy if exists results_admin_select on public.results;
create policy results_admin_select on public.results
  for select to authenticated using (public.current_admin_role() in ('main','regular'));

drop policy if exists results_admin_insert on public.results;
create policy results_admin_insert on public.results
  for insert to authenticated with check (public.current_admin_role() in ('main','regular'));

drop policy if exists results_admin_update on public.results;
create policy results_admin_update on public.results
  for update to authenticated
  using (public.current_admin_role() in ('main','regular'))
  with check (public.current_admin_role() in ('main','regular'));

drop policy if exists results_admin_delete on public.results;
create policy results_admin_delete on public.results
  for delete to authenticated using (public.current_admin_role() in ('main','regular'));

revoke all on function public.current_admin_role() from public, anon;
grant execute on function public.current_admin_role() to authenticated;
revoke all on function public.admin_add_regular(text,text) from public, anon;
grant execute on function public.admin_add_regular(text,text) to authenticated;
revoke all on function public.admin_remove_regular(uuid) from public, anon;
grant execute on function public.admin_remove_regular(uuid) to authenticated;
revoke all on function public.admin_leave_team() from public, anon;
grant execute on function public.admin_leave_team() to authenticated;
revoke all on function public.get_published_results(text) from public;
grant execute on function public.get_published_results(text) to anon, authenticated;

-- Remove default broad grants, then grant only what the frontend needs.
revoke all on table public.admins from anon, authenticated;
grant select on table public.admins to authenticated;
revoke all on table public.results from anon, authenticated;
grant select, insert, update, delete on table public.results to authenticated;
grant usage, select on sequence public.results_id_seq to authenticated;

-- IMPORTANT: Bootstrap Main Admin manually only after creating the user's Auth account
-- and verifying its Gmail address in Supabase Authentication > Users.
-- Replace the email and username below, then run this statement separately:
--
-- insert into public.admins(user_id,email,username,role)
-- select id, lower(email), 'Main Admin', 'main'
-- from auth.users
-- where lower(email) = lower('yourname@gmail.com')
--   and email_confirmed_at is not null
-- on conflict (user_id) do nothing;
--
-- Do NOT add a public signup-to-admin policy. New signups are ordinary users
-- until the Main Admin adds their verified email with admin_add_regular().
