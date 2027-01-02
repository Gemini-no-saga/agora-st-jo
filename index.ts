// Edge Function "envoyer-mails" : envoie les notifications en attente.
// Secrets à définir dans Supabase : EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY, CRON_SECRET
// et, pour les mails d’annulation, EMAILJS_TEMPLATE_ANNULATION_ID
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

Deno.serve(async (req) => {
  const secret = env("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return new Response("Interdit", { status: 401 });
  }
  if (["EMAILJS_SERVICE_ID", "EMAILJS_TEMPLATE_ID", "EMAILJS_PUBLIC_KEY", "EMAILJS_PRIVATE_KEY"].some((k) => !env(k))) {
    return new Response("Secrets manquants", { status: 500 });
  }

  const depuis = new Date(Date.now() - 2 * 86400000).toISOString();
  const { data: attente, error } = await db.from("notifications").select("*")
    .is("envoye_le", null).gte("cree_le", depuis).order("id").limit(20);
  if (error) return new Response(error.message, { status: 500 });

  let envoyes = 0;
  for (const n of attente ?? []) {
    // Réserver la ligne évite un double envoi si deux exécutions se croisent
    const { data: prise } = await db.from("notifications")
      .update({ envoye_le: new Date().toISOString() })
      .eq("id", n.id).is("envoye_le", null).select("id");
    if (!prise?.length) continue;

    try {
      const { data: s, error: e1 } = await db.from("seances").select("*").eq("id", n.seance_id).single();
      if (e1) throw e1;
      // Pas de confirmation pour une séance annulée ; l'annulation exige son propre modèle
      const match = n.type === "match";
      const modele = env(match ? "EMAILJS_TEMPLATE_ID" : "EMAILJS_TEMPLATE_ANNULATION_ID");
      if ((match && s.annulee) || !modele) continue;

      const { data: u, error: e2 } = await db.auth.admin.getUserById(n.user_id);
      if (e2) throw e2;
      const autre = s.tuteur === n.user_id ? s.eleve : s.tuteur;
      const { data: p } = await db.from("profiles").select("prenom,nom").eq("id", autre).maybeSingle();
      const { data: moi } = await db.from("profiles").select("prenom").eq("id", n.user_id).maybeSingle();

      const quand = new Date(s.debut).toLocaleString("fr-FR", {
        timeZone: "Europe/Paris", dateStyle: "full", timeStyle: "short",
      });
      // EmailJS limite à 1 envoi par seconde
      await new Promise((ok) => setTimeout(ok, 1100));
      const r = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          service_id: env("EMAILJS_SERVICE_ID"),
          template_id: modele,
          user_id: env("EMAILJS_PUBLIC_KEY"),
          accessToken: env("EMAILJS_PRIVATE_KEY"),
          template_params: {
            to_email: u.user.email,
            prenom_destinataire: moi?.prenom ?? "",
            matiere: s.matiere,
            nom_partenaire: p ? `${p.prenom} ${p.nom}` : "",
            creneau: quand,
            lieu: s.lieu,
            code_session: s.code,
          },
        }),
      });
      if (!r.ok) throw new Error(`EmailJS ${r.status} : ${await r.text()}`);
      envoyes++;
    } catch (err) {
      console.error("notification", n.id, err);
      await db.from("notifications").update({ envoye_le: null }).eq("id", n.id);
    }
  }
  return Response.json({ envoyes });
});
