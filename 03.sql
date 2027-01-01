-- Les séances restent (sans le nom) pour ne pas retirer d'heures à l'autre élève
alter table public.seances drop constraint if exists seances_tuteur_fkey;
alter table public.seances drop constraint if exists seances_eleve_fkey;

create or replace function public.supprimer_mon_compte() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.seances set annulee = true
  where auth.uid() in (tuteur, eleve) and not (tuteur_ok and eleve_ok);
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.supprimer_mon_compte() from public, anon;
grant execute on function public.supprimer_mon_compte() to authenticated;
