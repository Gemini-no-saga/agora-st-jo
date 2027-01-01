alter table public.seances add column if not exists annulee boolean not null default false;

create table if not exists public.admins (user_id uuid primary key references auth.users on delete cascade);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

drop policy if exists "admin seances" on public.seances;
create policy "admin seances" on public.seances for select to authenticated using (public.is_admin());
drop policy if exists "admin profils" on public.profiles;
create policy "admin profils" on public.profiles for select to authenticated using (public.is_admin());

create or replace function public.valider_seance(p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.seances set
    tuteur_ok = tuteur_ok or tuteur = auth.uid(),
    eleve_ok = eleve_ok or eleve = auth.uid()
  where code = p_code and auth.uid() in (tuteur, eleve)
    and not annulee and now() >= coalesce(fin, debut + interval '1 hour');
  return found;
end $$;

create or replace function public.annuler_seance(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.seances set annulee = true
  where id = p_id and (public.is_admin()
    or (auth.uid() in (tuteur, eleve) and not (tuteur_ok and eleve_ok)));
  return found;
end $$;

create table if not exists public.certificats (
  numero text primary key,
  user_id uuid not null references auth.users on delete cascade,
  prenom text, nom text, classe text,
  minutes int not null, eleves int not null,
  cree_le timestamptz not null default now()
);
alter table public.certificats enable row level security;

create or replace function public.creer_certificat() returns public.certificats
language plpgsql security definer set search_path = '' as $$
declare c public.certificats;
begin
  insert into public.certificats (numero, user_id, prenom, nom, classe, minutes, eleves)
  select 'AGORA-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)),
    p.id, p.prenom, p.nom, p.classe,
    coalesce(sum(extract(epoch from coalesce(s.fin - s.debut, interval '1 hour')) / 60), 0)::int,
    count(distinct s.eleve)::int
  from public.profiles p
  left join public.seances s on s.tuteur = p.id and s.tuteur_ok and s.eleve_ok and not s.annulee
  where p.id = auth.uid()
  group by p.id
  returning * into c;
  return c;
end $$;

create or replace function public.verifier_certificat(p_numero text)
returns table (prenom text, nom text, classe text, minutes int, eleves int, cree_le timestamptz)
language sql stable security definer set search_path = '' as $$
  select prenom, nom, classe, minutes, eleves, cree_le
  from public.certificats where numero = upper(trim(p_numero));
$$;

revoke execute on function public.is_admin(), public.annuler_seance(bigint), public.creer_certificat() from public, anon;
grant execute on function public.is_admin(), public.annuler_seance(bigint), public.creer_certificat() to authenticated;
grant execute on function public.verifier_certificat(text) to anon, authenticated;

revoke execute on function public.valider_seance(text) from public, anon;
grant execute on function public.valider_seance(text) to authenticated;
