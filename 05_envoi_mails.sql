-- À lancer APRÈS avoir déployé la fonction et défini ses secrets.
-- Remplacer COLLER_ICI_LE_CRON_SECRET (ne pas publier la version remplie).
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Ne pas envoyer les anciennes notifications d'essai
update public.notifications set envoye_le = now() where envoye_le is null;

select vault.create_secret('COLLER_ICI_LE_CRON_SECRET', 'cron_secret');

-- Vérifie chaque minute s'il y a des mails à envoyer
select cron.schedule('envoyer-mails', '* * * * *', $$
  select net.http_post(
    url := 'https://yryvhdkvjrqeuoccqafv.supabase.co/functions/v1/envoyer-mails',
    headers := jsonb_build_object(
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
  )
  where exists (select 1 from public.notifications
    where envoye_le is null and cree_le > now() - interval '2 days');
$$);
