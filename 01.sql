create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  prenom text not null, nom text not null, classe text,
  good text, need text, description text
);
create table if not exists public.demandes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('aider','trouver')),
  matiere text not null, lieu text not null,
  horaires timestamptz[] not null check (cardinality(horaires) between 1 and 6),
  fins timestamptz[],
  created_at timestamptz default now()
);
create table if not exists public.seances (
  id bigint generated always as identity primary key,
  code text unique not null default lpad(floor(random()*1000000)::text,6,'0'),
  tuteur uuid not null references public.profiles on delete cascade,
  eleve uuid not null references public.profiles on delete cascade,
  matiere text not null, lieu text not null,
  debut timestamptz not null, fin timestamptz,
  tuteur_ok boolean not null default false,
  eleve_ok boolean not null default false
);
alter table public.profiles enable row level security;
alter table public.demandes enable row level security;
alter table public.seances enable row level security;
drop policy if exists "mon profil" on public.profiles;
create policy "mon profil" on public.profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "mes demandes" on public.demandes;
create policy "mes demandes" on public.demandes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "mes seances" on public.seances;
create policy "mes seances" on public.seances for select to authenticated
  using (auth.uid() in (tuteur, eleve));
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.demandes to authenticated;
grant select on public.seances to authenticated;
