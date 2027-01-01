alter table public.demandes add column if not exists urgent boolean not null default false;
alter table public.demandes add column if not exists approfondir boolean not null default false;

create or replace function public.minutes_tutorat(p uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(extract(epoch from coalesce(fin - debut, interval '1 hour')) / 60), 0)::int
  from public.seances where tuteur = p and tuteur_ok and eleve_ok and not annulee;
$$;
revoke execute on function public.minutes_tutorat(uuid) from public, anon, authenticated;

create or replace function public.mes_binomes()
returns table (seance_id bigint, prenom text, nom text, classe text, minutes int)
language sql stable security definer set search_path = '' as $$
  select s.id, p.prenom, p.nom, p.classe, public.minutes_tutorat(p.id)
  from public.seances s
  join public.profiles p on p.id = case when s.tuteur = auth.uid() then s.eleve else s.tuteur end
  where auth.uid() in (s.tuteur, s.eleve);
$$;
revoke execute on function public.mes_binomes() from public, anon;
grant execute on function public.mes_binomes() to authenticated;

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
    (new.kind = 'aider' and d.urgent) desc,
    case when new.kind = 'trouver' and new.urgent then public.minutes_tutorat(p.id) else 0 end desc,
    case when new.kind = 'trouver' and new.approfondir
      then case left(p.classe, 1) when 'T' then 3 when '1' then 2 else 1 end else 0 end desc,
    (p.classe = ma_classe) desc,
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

drop trigger if exists match_auto on public.demandes;
create trigger match_auto after insert on public.demandes
for each row execute function public.chercher_binome();
