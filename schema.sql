-- Agora St-Jo : toute la base dans un seul fichier.
-- Nouveau projet Supabase ou base actuelle : on peut le relancer sans perdre de données.
-- Aucun code secret ni adresse ici. Réglages à faire à la main : voir la fin du fichier.
begin;

-- ============ 1. Tables ============
create schema if not exists prive;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  prenom text not null, nom text not null, classe text,
  good text, need text, description text,
  constraint profils_matieres_distinctes check (
    not (array_remove(string_to_array(good, ', '), 'Aucune') && array_remove(string_to_array(need, ', '), 'Aucune')))
);
create table if not exists public.demandes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('aider','trouver')),
  matiere text not null, lieu text not null,
  horaires timestamptz[] not null check (cardinality(horaires) between 1 and 6),
  fins timestamptz[],
  created_at timestamptz default now(),
  urgent boolean not null default false,
  approfondir boolean not null default false,
  constraint urgent_ou_approfondir check (not (urgent and approfondir))
);
-- tuteur et eleve sans clé étrangère : une séance reste quand un compte est supprimé
create table if not exists public.seances (
  id bigint generated always as identity primary key,
  code text unique not null default lpad(floor(random()*1000000)::text,6,'0'),
  tuteur uuid not null, eleve uuid not null,
  matiere text not null, lieu text not null,
  debut timestamptz not null, fin timestamptz,
  tuteur_ok boolean not null default false,
  eleve_ok boolean not null default false,
  annulee boolean not null default false,
  suspendue boolean not null default false
);
create table if not exists public.certificats (
  numero text primary key,
  user_id uuid not null references auth.users on delete cascade,
  prenom text, nom text, classe text,
  minutes int not null, eleves int not null,
  cree_le timestamptz not null default now(),
  seances bigint[], revoque_le timestamptz
);
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  seance_id bigint not null references public.seances on delete cascade,
  type text not null check (type in ('match','annulation')),
  cree_le timestamptz not null default now(),
  envoye_le timestamptz
);
create table if not exists public.admins (user_id uuid primary key references auth.users on delete cascade);
-- Comptes Microsoft de l'école qui deviennent administrateurs à leur première connexion
create table if not exists public.admins_prevus (email text primary key);
create table if not exists public.enseignants_prevus (email text primary key);
create table if not exists prive.code_annulation (id boolean primary key default true check (id), hash text not null);
create table if not exists public.referents (
  user_id uuid primary key references auth.users on delete cascade, classe text not null);
create table if not exists public.retours (
  id bigint generated always as identity primary key,
  type text not null check (type in ('bug','suggestion','experience','autre')),
  objet text not null check (length(objet) between 1 and 150),
  message text not null check (length(message) between 1 and 4000),
  capture text check (length(capture) <= 2000000 and capture ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),
  email text check (length(email) <= 254),
  cree_le timestamptz not null default now()
);
create table if not exists prive.essais_annulation (
  user_id uuid primary key references auth.users on delete cascade,
  essais int not null, depuis timestamptz not null);

-- Hors de portée du site : codes (empreintes uniquement)
create table if not exists prive.code_inscription (id boolean primary key default true check (id), hash text not null);
create table if not exists prive.code_identite (id boolean primary key default true check (id), hash text not null);
create table if not exists prive.codes_reset (
  user_id uuid primary key references auth.users on delete cascade,
  hash text not null, expire_le timestamptz not null, essais int not null default 0);
create table if not exists prive.essais_identite (
  user_id uuid primary key references auth.users on delete cascade,
  essais int not null, depuis timestamptz not null);

-- ============ 2. Fonctions ============
-- mes_binomes a changé de colonnes : il faut la supprimer avant de la recréer
drop function if exists public.mes_binomes();
drop function if exists public.annuler_seance(bigint);
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.ma_classe_geree() returns text
language sql stable security definer set search_path = '' as $$
  select classe from public.referents where user_id = auth.uid();
$$;

-- 2. Séances de 2 h maximum, jamais deux en même temps pour une même personne
create or replace function public.est_occupe(p uuid, d timestamptz, f timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.seances
    where not annulee and p in (tuteur, eleve)
      and debut < f and coalesce(fin, debut + interval '1 hour') > d);
$$;

-- Les heures comptées sont plafonnées à 2 h, y compris pour les anciennes séances
create or replace function public.minutes_tutorat(p uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(least(extract(epoch from coalesce(fin - debut, interval '1 hour')), 7200) / 60), 0)::int
  from public.seances where tuteur = p and tuteur_ok and eleve_ok and not annulee and not suspendue;
$$;

-- Un admin gère tout le monde. Un référent gère les élèves de sa classe,
-- mais ni lui-même, ni un autre référent, ni un admin.
create or replace function public.peut_gerer(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.referents r join public.profiles e on e.classe = r.classe
    where r.user_id = auth.uid() and e.id = p and p <> auth.uid()
      and not exists (select 1 from public.referents x where x.user_id = p)
      and not exists (select 1 from public.admins a where a.user_id = p));
$$;

-- Séance d'une classe gérée ; un référent n'agit jamais sur ses propres séances
create or replace function public.peut_gerer_seance(p_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.seances s join public.profiles p on p.id in (s.tuteur, s.eleve)
    where s.id = p_id and p.classe = public.ma_classe_geree()
      and auth.uid() not in (s.tuteur, s.eleve));
$$;

create or replace function public.ajouter_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data->>'provider' = 'azure'
     and exists (select 1 from public.admins_prevus where email = lower(new.email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;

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

create or replace function public.verrouiller_identite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if ((new.id, new.prenom, new.nom) is distinct from (old.id, old.prenom, old.nom)
      or (old.classe is not null and new.classe is distinct from old.classe))
     and auth.uid() is not null and not public.is_admin()
     and current_setting('agora.code_ok', true) is distinct from old.id::text then
    raise exception 'Le prénom, le nom et la classe sont gelés : il faut le code de l’administrateur.';
  end if;
  return new;
end $$;

create or replace function public.verifier_creneaux() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(cardinality(new.horaires), 0) <> coalesce(cardinality(new.fins), 0) or exists (
    select 1 from unnest(new.horaires, new.fins) as s(debut, fin)
    where s.debut is null or s.fin is null or s.fin <= s.debut or s.fin - s.debut > interval '2 hours')
  then raise exception 'Créneau invalide : 2 heures au maximum.'; end if;
  return new;
end $$;

create or replace function public.verifier_seance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.annulee then return new; end if;
  perform pg_advisory_xact_lock(1);
  if new.fin is null or new.fin <= new.debut or new.fin - new.debut > interval '2 hours' then
    raise exception 'Une séance dure 2 heures au maximum.';
  end if;
  if exists (select 1 from public.seances s
    where s.id is distinct from new.id and not s.annulee
      and (new.tuteur in (s.tuteur, s.eleve) or new.eleve in (s.tuteur, s.eleve))
      and s.debut < new.fin and coalesce(s.fin, s.debut + interval '1 hour') > new.debut) then
    raise exception 'Une séance existe déjà sur ce créneau.';
  end if;
  return new;
end $$;

-- Binômes : on ignore les créneaux déjà pris
create or replace function public.chercher_binome() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m record; ma_classe text;
begin
  perform pg_advisory_xact_lock(1);
  select classe into ma_classe from public.profiles where id = new.user_id;
  select d.id, d.user_id, c.debut, c.fin
  into m
  from public.demandes d
  join public.profiles p on p.id = d.user_id
  cross join lateral unnest(d.horaires, d.fins) as a(debut, fin)
  cross join lateral unnest(new.horaires, new.fins) as b(debut, fin)
  cross join lateral (select greatest(a.debut, b.debut) as debut,
    least(a.fin, b.fin, greatest(a.debut, b.debut) + interval '2 hours') as fin) c
  where d.kind <> new.kind and d.user_id <> new.user_id
    and d.matiere = new.matiere and d.lieu = new.lieu
    and c.debut < c.fin and c.debut > now()
    and not public.est_occupe(d.user_id, c.debut, c.fin)
    and not public.est_occupe(new.user_id, c.debut, c.fin)
  order by
    (p.classe = ma_classe) desc,
    (new.kind = 'aider' and d.urgent) desc,
    case when new.kind = 'trouver' and new.urgent then public.minutes_tutorat(p.id) else 0 end desc,
    case when new.kind = 'trouver' and new.approfondir
      then case left(p.classe, 1) when 'T' then 3 when '1' then 2 else 1 end else 0 end desc,
    d.created_at, c.debut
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

create or replace function public.revoquer_certificats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.certificats set revoque_le = now()
  where user_id = new.tuteur and revoque_le is null
    and (new.id = any(seances) or (seances is null and coalesce(new.fin, new.debut) <= cree_le));
  return new;
end $$;

-- Demandes d'aide ouvertes, sans le nom de l'élève
create or replace function public.demandes_ouvertes()
returns table(id bigint, matiere text, lieu text, debut timestamptz, fin timestamptz, classe text, urgent boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, d.matiere, d.lieu, s.debut, c.fin, p.classe, d.urgent
  from public.profiles moi
  join public.demandes d on d.kind = 'trouver' and d.user_id <> moi.id
  join public.profiles p on p.id = d.user_id
  cross join lateral unnest(d.horaires, d.fins) as s(debut, fin)
  cross join lateral (select least(s.fin, s.debut + interval '2 hours') as fin) c
  where moi.id = auth.uid() and s.debut > now()
    and not public.est_occupe(moi.id, s.debut, c.fin)
    and not public.est_occupe(d.user_id, s.debut, c.fin)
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

create or replace function public.mes_binomes()
returns table (seance_id bigint, prenom text, nom text, classe text, minutes int, description text)
language sql stable security definer set search_path = '' as $$
  select s.id, p.prenom, p.nom, p.classe,
    case when s.eleve = auth.uid() then public.minutes_tutorat(p.id) end, p.description
  from public.seances s
  join public.profiles p on p.id = case when s.tuteur = auth.uid() then s.eleve else s.tuteur end
  where auth.uid() in (s.tuteur, s.eleve);
$$;

-- Une séance suspendue ne se valide pas, ne compte pas, et annule les certificats qui la comptaient
create or replace function public.valider_seance(p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.seances set
    tuteur_ok = tuteur_ok or tuteur = auth.uid(),
    eleve_ok = eleve_ok or eleve = auth.uid()
  where code = p_code and auth.uid() in (tuteur, eleve)
    and not annulee and not suspendue and now() >= coalesce(fin, debut + interval '1 hour');
  return found;
end $$;

-- Un référent doit saisir le code de l'administrateur. false = refusé (5 essais par heure)
create or replace function public.annuler_seance(p_id bigint, p_code text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int; h text;
begin
  -- Administrateur, ou participant à une séance pas encore validée : sans code
  if public.is_admin() or exists (select 1 from public.seances
      where id = p_id and auth.uid() in (tuteur, eleve) and not (tuteur_ok and eleve_ok)) then
    update public.seances set annulee = true where id = p_id;
    return found;
  end if;
  if not public.peut_gerer_seance(p_id) then return false; end if;
  insert into prive.essais_annulation as e values (auth.uid(), 1, now())
  on conflict (user_id) do update set
    essais = case when e.depuis < now() - interval '1 hour' then 1 else e.essais + 1 end,
    depuis = case when e.depuis < now() - interval '1 hour' then now() else e.depuis end
  returning essais into n;
  if n > 5 then raise exception 'Trop de tentatives : réessayez dans une heure.'; end if;
  select hash into h from prive.code_annulation;
  if h is null or extensions.crypt(rtrim(trim(coalesce(p_code, '')), '.'), h) <> h then return false; end if;
  delete from prive.essais_annulation where user_id = auth.uid();
  update public.seances set annulee = true where id = p_id;
  return found;
end $$;

create or replace function public.creer_certificat()
returns public.certificats language plpgsql security definer set search_path = '' as $$
declare c public.certificats;
begin
  insert into public.certificats (numero, user_id, prenom, nom, classe, minutes, eleves, seances)
  select 'AGORA-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)),
    p.id, p.prenom, p.nom, p.classe,
    public.minutes_tutorat(p.id),
    greatest(count(distinct s.eleve), 1)::int, array_agg(s.id)
  from public.profiles p
  join public.seances s on s.tuteur = p.id and s.tuteur_ok and s.eleve_ok and not s.annulee and not s.suspendue
  where p.id = auth.uid()
  group by p.id
  returning * into c;
  return c;
end $$;

create or replace function public.verifier_certificat(p_numero text)
returns table(prenom text, nom text, classe text, minutes integer, eleves integer, cree_le timestamptz, revoque_le timestamptz)
language sql stable security definer set search_path = '' as $$
  select prenom, nom, classe, minutes, eleves, cree_le, revoque_le
  from public.certificats where numero = upper(trim(p_numero));
$$;

create or replace function public.supprimer_mon_compte() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.seances set annulee = true
  where auth.uid() in (tuteur, eleve) and not (tuteur_ok and eleve_ok);
  delete from public.retours where email = (select lower(email) from auth.users where id = auth.uid());
  delete from auth.users where id = auth.uid();
end $$;

-- false = code incorrect (5 essais par heure)
create or replace function public.modifier_identite(p_code text, p_prenom text, p_nom text, p_classe text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int; h text;
begin
  if auth.uid() is null then raise exception 'Reconnectez-vous.'; end if;
  if coalesce(trim(p_prenom), '') = '' or coalesce(trim(p_nom), '') = '' then
    raise exception 'Prénom et nom obligatoires.';
  end if;
  if coalesce(p_classe, '') not in ('2A','2B','2C','2D','1A','1B','1C','TA','TB','TC') then
    raise exception 'Choisissez votre classe.';
  end if;
  insert into prive.essais_identite as e values (auth.uid(), 1, now())
  on conflict (user_id) do update set
    essais = case when e.depuis < now() - interval '1 hour' then 1 else e.essais + 1 end,
    depuis = case when e.depuis < now() - interval '1 hour' then now() else e.depuis end
  returning essais into n;
  if n > 5 then raise exception 'Trop de tentatives : réessayez dans une heure.'; end if;
  select hash into h from prive.code_identite;
  if h is null or extensions.crypt(trim(coalesce(p_code, '')), h) <> h then return false; end if;
  delete from prive.essais_identite where user_id = auth.uid();
  perform set_config('agora.code_ok', auth.uid()::text, true);
  update public.profiles set prenom = trim(p_prenom), nom = trim(p_nom), classe = p_classe where id = auth.uid();
  perform set_config('agora.code_ok', '', true);
  return true;
end $$;

-- Renvoie false (sans préciser pourquoi) si l'email ou le code ne convient pas. 5 essais au maximum.
create or replace function public.reinitialiser_mot_de_passe(p_email text, p_code text, p_mdp text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r prive.codes_reset;
begin
  if length(coalesce(p_mdp, '')) < 6 or octet_length(p_mdp) > 72 then
    raise exception 'Le mot de passe doit faire entre 6 et 72 caractères.';
  end if;
  select c.* into r from prive.codes_reset c join auth.users u on u.id = c.user_id
  where lower(u.email) = lower(trim(p_email)) for update of c;
  if not found or r.expire_le < now() or r.essais >= 5 then return false; end if;
  if extensions.crypt(upper(trim(coalesce(p_code, ''))), r.hash) <> r.hash then
    update prive.codes_reset set essais = essais + 1 where user_id = r.user_id;
    return false;
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_mdp, extensions.gen_salt('bf', 10)), updated_at = now()
  where id = r.user_id;
  delete from auth.sessions where user_id = r.user_id;
  delete from prive.codes_reset where user_id = r.user_id;
  return true;
end $$;

create or replace function public.mon_role() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('admin', public.is_admin(), 'classe', public.ma_classe_geree());
$$;

create or replace function public.gestion_eleves()
returns table(id uuid, prenom text, nom text, classe text, referent boolean, gerable boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.prenom, p.nom, p.classe,
    exists (select 1 from public.referents r where r.user_id = p.id), public.peut_gerer(p.id)
  from public.profiles p
  where public.is_admin() or p.classe = public.ma_classe_geree()
  order by p.classe, p.nom, p.prenom;
$$;

-- Sans l'identifiant à 6 chiffres
create or replace function public.gestion_seances()
returns table(id bigint, matiere text, lieu text, debut timestamptz, fin timestamptz,
  validee boolean, suspendue boolean, annulee boolean, terminee boolean, gerable boolean, tuteur text, eleve text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.matiere, s.lieu, s.debut, s.fin, s.tuteur_ok and s.eleve_ok, s.suspendue, s.annulee,
    now() >= coalesce(s.fin, s.debut + interval '1 hour'), public.peut_gerer_seance(s.id),
    t.prenom || ' ' || t.nom || ' (' || coalesce(t.classe, '?') || ')',
    e.prenom || ' ' || e.nom || ' (' || coalesce(e.classe, '?') || ')'
  from public.seances s
  left join public.profiles t on t.id = s.tuteur
  left join public.profiles e on e.id = s.eleve
  where public.is_admin() or public.ma_classe_geree() in (t.classe, e.classe)
  order by s.debut desc;
$$;

-- Lève une suspension ; valide en plus la séance si elle est terminée
create or replace function public.gestion_valider(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.peut_gerer_seance(p_id) then raise exception 'Cette séance n’est pas sous votre gestion.'; end if;
  update public.seances set
    suspendue = false,
    tuteur_ok = tuteur_ok or now() >= coalesce(fin, debut + interval '1 hour'),
    eleve_ok = eleve_ok or now() >= coalesce(fin, debut + interval '1 hour')
  where id = p_id and not annulee and (suspendue or now() >= coalesce(fin, debut + interval '1 hour'));
  return found;
end $$;

create or replace function public.gestion_suspendre(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.peut_gerer_seance(p_id) then raise exception 'Cette séance n’est pas sous votre gestion.'; end if;
  update public.seances set suspendue = true where id = p_id and not annulee;
  return found;
end $$;

-- Correction directe : administrateur seulement, sans toucher aux certificats
create or replace function public.admin_corriger_identite(p_id uuid, p_prenom text, p_nom text, p_classe text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l’administrateur.'; end if;
  if coalesce(trim(p_prenom), '') = '' or coalesce(trim(p_nom), '') = '' then
    raise exception 'Prénom et nom obligatoires.';
  end if;
  if p_classe not in ('2A','2B','2C','2D','1A','1B','1C','TA','TB','TC') then raise exception 'Classe inconnue.'; end if;
  update public.profiles set prenom = trim(p_prenom), nom = trim(p_nom), classe = coalesce(p_classe, classe)
  where id = p_id;
  return found;
end $$;

-- Un code par élève, valable 24 h, affiché une seule fois à l'administrateur
create or replace function public.admin_code_reset(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare code text := upper(encode(extensions.gen_random_bytes(4), 'hex'));
begin
  if not public.peut_gerer(p_id) then raise exception 'Cet élève n’est pas sous votre gestion.'; end if;
  if exists (select 1 from public.admins where user_id = p_id) then
    raise exception 'Impossible pour un compte administrateur.';
  end if;
  insert into prive.codes_reset (user_id, hash, expire_le)
  values (p_id, extensions.crypt(code, extensions.gen_salt('bf')), now() + interval '24 hours')
  on conflict (user_id) do update set hash = excluded.hash, expire_le = excluded.expire_le, essais = 0;
  return code;
end $$;

create or replace function public.nommer_referent(p_id uuid, p_oui boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé aux administrateurs.'; end if;
  if p_oui then
    insert into public.referents (user_id, classe)
    select id, classe from public.profiles where id = p_id and classe is not null
    on conflict (user_id) do update set classe = excluded.classe;
  else
    delete from public.referents where user_id = p_id;
  end if;
end $$;

create or replace function public.envoyer_retour(p_type text, p_objet text, p_message text, p_capture text, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_capture is not null and auth.uid() is null then
    raise exception 'Connectez-vous pour joindre une capture.';
  end if;
  -- Frein au spam : 30 retours et 10 captures par heure pour tout le site
  perform pg_advisory_xact_lock(2);
  if (select count(*) >= 30 or (p_capture is not null and count(capture) >= 10)
      from public.retours where cree_le > now() - interval '1 hour') then
    raise exception 'Trop de retours reçus : réessayez dans une heure.';
  end if;
  insert into public.retours (type, objet, message, capture, email)
  values (p_type, trim(p_objet), trim(p_message), p_capture, nullif(lower(trim(p_email)), ''));
end $$;

create or replace function public.gestion_retours() returns setof public.retours
language sql stable security definer set search_path = '' as $$
  select * from public.retours where public.is_admin() order by cree_le desc limit 100;
$$;

create or replace function public.supprimer_retour(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l’administrateur.'; end if;
  delete from public.retours where id = p_id;
end $$;

-- ============ 3. Déclencheurs ============
create or replace trigger match_auto after insert on public.demandes
  for each row execute function public.chercher_binome();
create or replace trigger creneaux_valides before insert or update on public.demandes
  for each row execute function public.verifier_creneaux();
create or replace trigger seance_valide before insert or update of debut, fin, tuteur, eleve, annulee on public.seances
  for each row execute function public.verifier_seance();
create or replace trigger notif_seance after insert or update on public.seances
  for each row execute function public.noter_notification();
create or replace trigger identite_verrouillee before update on public.profiles
  for each row execute function public.verrouiller_identite();
create or replace trigger code_inscription before insert on auth.users
  for each row execute function public.verifier_code_inscription();
create or replace trigger admin_auto after insert or update on auth.users
  for each row execute function public.ajouter_admin();
create or replace trigger revoquer_apres_annulation after update of annulee on public.seances
  for each row when (new.annulee and not old.annulee and new.tuteur_ok and new.eleve_ok)
  execute function public.revoquer_certificats();
create or replace trigger revoquer_apres_suspension after update of suspendue on public.seances
  for each row when (new.suspendue and not old.suspendue and new.tuteur_ok and new.eleve_ok)
  execute function public.revoquer_certificats();

-- ============ 4. Droits ============
alter table public.profiles enable row level security;
alter table public.demandes enable row level security;
alter table public.seances enable row level security;
alter table public.certificats enable row level security;
alter table public.notifications enable row level security;
alter table public.admins enable row level security;
alter table public.admins_prevus enable row level security;
alter table public.referents enable row level security;
alter table public.retours enable row level security;
alter table public.enseignants_prevus enable row level security;

drop policy if exists "mon profil" on public.profiles;
drop policy if exists "mon profil lecture" on public.profiles;
create policy "mon profil lecture" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "mon profil creation" on public.profiles;
create policy "mon profil creation" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "mon profil modification" on public.profiles;
create policy "mon profil modification" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "admin profils" on public.profiles;
create policy "admin profils" on public.profiles for select to authenticated using (public.is_admin());
drop policy if exists "mes demandes" on public.demandes;
create policy "mes demandes" on public.demandes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "mes seances" on public.seances;
create policy "mes seances" on public.seances for select to authenticated using (auth.uid() in (tuteur, eleve));
drop policy if exists "admin seances" on public.seances;
create policy "admin seances" on public.seances for select to authenticated using (public.is_admin());

revoke all on schema prive from public, anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.demandes to authenticated;
grant select on public.seances to authenticated;
-- Envoi des mails (Edge Function)
grant usage on schema public to service_role;
grant select, update on public.notifications to service_role;
grant select on public.seances, public.profiles to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.verifier_certificat(text), public.reinitialiser_mot_de_passe(text, text, text), public.envoyer_retour(text, text, text, text, text) to anon, authenticated;
grant execute on function public.is_admin(), public.demandes_ouvertes(), public.accepter_demande(bigint, timestamptz), public.mes_binomes(), public.valider_seance(text), public.annuler_seance(bigint, text), public.creer_certificat(), public.supprimer_mon_compte(), public.modifier_identite(text, text, text, text), public.mon_role(), public.gestion_eleves(), public.gestion_seances(), public.gestion_valider(bigint), public.gestion_suspendre(bigint), public.admin_corriger_identite(uuid, text, text, text), public.admin_code_reset(uuid), public.nommer_referent(uuid, boolean), public.gestion_retours(), public.supprimer_retour(bigint) to authenticated;
commit;

-- ============ 5. Réglages à la main (ne jamais publier les valeurs) ============
-- Code d'inscription (insensible à la casse) :
--   insert into prive.code_inscription (hash) values (extensions.crypt(lower('MON_CODE'), extensions.gen_salt('bf')))
--   on conflict (id) do update set hash = excluded.hash;
-- Code pour modifier un prénom, un nom ou une classe (sensible à la casse) :
--   insert into prive.code_identite (hash) values (extensions.crypt('MON_CODE', extensions.gen_salt('bf')))
--   on conflict (id) do update set hash = excluded.hash;
-- Code que les référents saisissent pour annuler une séance :
--   insert into prive.code_annulation (hash) values (extensions.crypt('MON_CODE', extensions.gen_salt('bf')))
--   on conflict (id) do update set hash = excluded.hash;
-- Premier administrateur, après création de son compte :
--   insert into public.admins select id from auth.users where email = 'ADRESSE';
-- Envoi des mails, après déploiement de la fonction et de ses secrets :
--   create extension if not exists pg_cron;
--   create extension if not exists pg_net;
--   select vault.create_secret('LE_CRON_SECRET', 'cron_secret');
--   select cron.schedule('envoyer-mails', '* * * * *', $$
--     select net.http_post(
--       url := 'https://VOTRE_PROJET.supabase.co/functions/v1/envoyer-mails',
--       headers := jsonb_build_object('x-cron-secret',
--         (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')))
--     where exists (select 1 from public.notifications where envoye_le is null and cree_le > now() - interval '2 days');
--   $$);
