-- Changements déjà appliqués à la base actuelle (ne pas relancer dessus).
alter table public.profiles add constraint profils_matieres_distinctes check (
  not (array_remove(string_to_array(good, ', '), 'Aucune') && array_remove(string_to_array(need, ', '), 'Aucune'))
) not valid;

grant usage on schema public to service_role;
grant select, update on public.notifications to service_role;
grant select on public.seances, public.profiles to service_role;

alter table public.certificats add column seances bigint[], add column revoque_le timestamptz;

create or replace function public.creer_certificat()
returns public.certificats language plpgsql security definer set search_path = '' as $$
declare c public.certificats;
begin
  insert into public.certificats (numero, user_id, prenom, nom, classe, minutes, eleves, seances)
  select 'AGORA-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)),
    p.id, p.prenom, p.nom, p.classe,
    sum(extract(epoch from coalesce(s.fin - s.debut, interval '1 hour')) / 60)::int,
    greatest(count(distinct s.eleve), 1)::int, array_agg(s.id)
  from public.profiles p
  join public.seances s on s.tuteur = p.id and s.tuteur_ok and s.eleve_ok and not s.annulee
  where p.id = auth.uid()
  group by p.id
  returning * into c;
  return c;
end $$;

create function public.revoquer_certificats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.certificats set revoque_le = now()
  where user_id = new.tuteur and revoque_le is null
    and (new.id = any(seances) or (seances is null and coalesce(new.fin, new.debut) <= cree_le));
  return new;
end $$;
revoke execute on function public.revoquer_certificats() from public, anon, authenticated;

create trigger revoquer_apres_annulation after update of annulee on public.seances
for each row when (new.annulee and not old.annulee and new.tuteur_ok and new.eleve_ok)
execute function public.revoquer_certificats();

drop function public.verifier_certificat(text);
create function public.verifier_certificat(p_numero text)
returns table(prenom text, nom text, classe text, minutes integer, eleves integer, cree_le timestamptz, revoque_le timestamptz)
language sql stable security definer set search_path = '' as $$
  select prenom, nom, classe, minutes, eleves, cree_le, revoque_le
  from public.certificats where numero = upper(trim(p_numero));
$$;
grant execute on function public.verifier_certificat(text) to anon, authenticated;
