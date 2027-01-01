-- Déjà appliqué à la base actuelle. Aucune adresse ni donnée d'élève ici.
create table if not exists public.admins_prevus (email text primary key);
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  seance_id bigint not null references public.seances(id) on delete cascade,
  type text not null check (type in ('match','annulation')),
  cree_le timestamptz not null default now(),
  envoye_le timestamptz);
alter table public.admins_prevus enable row level security;
alter table public.notifications enable row level security;

create or replace function public.ajouter_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data->>'provider' = 'azure'
     and exists (select 1 from public.admins_prevus where email = lower(new.email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
create or replace trigger admin_auto after insert or update on auth.users
for each row execute function public.ajouter_admin();

create or replace function public.noter_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.annulee or not new.annulee then return null; end if;
  end if;
  insert into public.notifications (user_id, seance_id, type)
  select u.id, new.id, case when tg_op = 'INSERT' then 'match' else 'annulation' end
  from auth.users u where u.id in (new.tuteur, new.eleve);
  return null;
end $$;
create or replace trigger notif_seance after insert or update on public.seances
for each row execute function public.noter_notification();

-- Binômes : la même classe d'abord
create or replace function public.chercher_binome() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m record; ma_classe text;
begin
  perform pg_advisory_xact_lock(1);
  select classe into ma_classe from public.profiles where id = new.user_id;
  select d.id, d.user_id, greatest(a.debut, b.debut) as debut, least(a.fin, b.fin) as fin
  into m
  from public.demandes d
  join public.profiles p on p.id = d.user_id
  cross join lateral unnest(d.horaires, d.fins) as a(debut, fin)
  cross join lateral unnest(new.horaires, new.fins) as b(debut, fin)
  where d.kind <> new.kind and d.user_id <> new.user_id
    and d.matiere = new.matiere and d.lieu = new.lieu
    and greatest(a.debut, b.debut) < least(a.fin, b.fin)
    and greatest(a.debut, b.debut) > now()
  order by
    (p.classe = ma_classe) desc,
    (new.kind = 'aider' and d.urgent) desc,
    case when new.kind = 'trouver' and new.urgent then public.minutes_tutorat(p.id) else 0 end desc,
    case when new.kind = 'trouver' and new.approfondir
      then case left(p.classe, 1) when 'T' then 3 when '1' then 2 else 1 end else 0 end desc,
    d.created_at, 3
  limit 1;
  if found then
    insert into public.seances (tuteur, eleve, matiere, lieu, debut, fin)
    values (
      case when new.kind = 'aider' then new.user_id else m.user_id end,
      case when new.kind = 'trouver' then new.user_id else m.user_id end,
      new.matiere, new.lieu, m.debut, m.fin);
    delete from public.demandes where id in (new.id, m.id);
  end if;
  return null;
end $$;

-- Demandes d'aide ouvertes, sans le nom de l'élève
create or replace function public.demandes_ouvertes()
returns table(id bigint, matiere text, lieu text, debut timestamptz, fin timestamptz, classe text, urgent boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, d.matiere, d.lieu, s.debut, s.fin, p.classe, d.urgent
  from public.profiles moi
  join public.demandes d on d.kind = 'trouver' and d.user_id <> moi.id
  join public.profiles p on p.id = d.user_id
  cross join lateral unnest(d.horaires, d.fins) as s(debut, fin)
  where moi.id = auth.uid() and s.debut > now()
    and d.matiere in (select case when position('(' in g) > 0 then g
          else g || ' (' || case left(moi.classe, 1) when '2' then '2nde' when '1' then '1ère' else 'Tle' end || ')' end
        from unnest(string_to_array(moi.good, ', ')) g)
  order by (p.classe = moi.classe) desc, d.urgent desc, s.debut
  limit 30;
$$;

create or replace function public.accepter_demande(p_id bigint, p_debut timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform pg_advisory_xact_lock(1);
  select * into r from public.demandes_ouvertes() o where o.id = p_id and o.debut = p_debut;
  if not found then return false; end if;
  insert into public.seances (tuteur, eleve, matiere, lieu, debut, fin)
    select auth.uid(), d.user_id, d.matiere, d.lieu, r.debut, r.fin from public.demandes d where d.id = p_id;
  delete from public.demandes where id = p_id;
  return true;
end $$;
revoke execute on function public.demandes_ouvertes(), public.accepter_demande(bigint, timestamptz) from public, anon;
grant execute on function public.demandes_ouvertes(), public.accepter_demande(bigint, timestamptz) to authenticated;

-- Code d'inscription (le code lui-même ne va jamais dans le dépôt)
create schema if not exists prive;
create extension if not exists pgcrypto with schema extensions;
create table if not exists prive.code_inscription (id boolean primary key default true check (id), hash text not null);
revoke all on schema prive from public, anon, authenticated;

create or replace function public.verifier_code_inscription() returns trigger
language plpgsql security definer set search_path = '' as $$
declare h text;
begin
  if coalesce(new.raw_app_meta_data->>'provider', 'email') = 'azure' then return new; end if;
  select hash into h from prive.code_inscription;
  if h is not null and extensions.crypt(lower(trim(coalesce(new.raw_user_meta_data->>'code', ''))), h) <> h then
    raise exception 'Code d''accès incorrect';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'code';
  return new;
end $$;
create or replace trigger code_inscription before insert on auth.users
for each row execute function public.verifier_code_inscription();

alter table public.demandes add constraint urgent_ou_approfondir check (not (urgent and approfondir)) not valid;

create or replace function public.verifier_creneaux() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(cardinality(new.horaires), 0) <> coalesce(cardinality(new.fins), 0) or exists (
    select 1 from unnest(new.horaires, new.fins) as s(debut, fin)
    where s.debut is null or s.fin is null or s.fin <= s.debut or s.fin - s.debut > interval '9 hours 5 minutes')
  then raise exception 'Créneau invalide.'; end if;
  return new;
end $$;
create or replace trigger creneaux_valides before insert or update on public.demandes
for each row execute function public.verifier_creneaux();

revoke execute on function public.ajouter_admin(), public.chercher_binome(), public.noter_notification(),
  public.verifier_code_inscription(), public.verifier_creneaux() from public, anon, authenticated;
