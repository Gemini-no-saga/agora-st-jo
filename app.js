// Agora St-Jo : données, pages et actions.
const db = supabase.createClient(
  'https://yryvhdkvjrqeuoccqafv.supabase.co',
  'sb_publishable_S82AXJ_SPjM9GHMhtzH6ng_aPsjATiB',
);
let user = null,
  me = null,
  admin = false,
  classeGeree = null,
  msg = '';
const $ = (i) => document.getElementById(i),
  val = (i) => $(i).value.trim();
const esc = (t) =>
  String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const date = (d) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' });
const field = (id, l, v = '', type = 'text') =>
  `<label for="${id}">${l}</label><input id="${id}" type="${type}" value="${esc(v)}">`;
const CLASSES = ['2A', '2B', '2C', '2D', '1A', '1B', '1C', 'TA', 'TB', 'TC'];
const M = {
  2: 'Français,Maths,Anglais,Allemand,Espagnol,Histoire-géo,Physique-chimie,EPS,SES,SVT,SNT,EMC,Voltaire,Cambridge,Dual Diploma',
  1: 'Français,Anglais,Allemand,Espagnol,Histoire-géo,EPS,EMC,ES maths,ES PC,ES SVT,maths spé,PC spé,SVT spé,AMC spé,HLP spé,SES spé,HGGSP spé,Japonais,Cambridge,Dual Diploma',
  T: 'Philo,Anglais,Allemand,Espagnol,Histoire-géo,EPS,EMC,ES maths,ES PC,ES SVT,maths spé,PC spé,SVT spé,AMC spé,HLP spé,SES spé,HGGSP spé,Japonais,Dual Diploma,Maths expertes,Maths complémentaires,DGEMC,TOEIC',
};
const split = (t) =>
  (t || '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x && x.toLowerCase() !== 'aucune');
const NIV = { 2: '2nde', 1: '1ère', T: 'Tle' };
const LOWER = { 2: [], 1: ['2'], T: ['1', '2'] };
const HEURES = [
  '8h30',
  '9h25',
  '10h20',
  '10h35',
  '11h30',
  '12h25',
  '12h45',
  '13h40',
  '14h35',
  '15h30',
  '15h45',
  '16h40',
  '17h35',
];
function menu(id, label, classe, value) {
  const sel = split(value),
    all = classe
      ? M[classe[0]]
          .split(',')
          .concat(
            id === 'good'
              ? LOWER[classe[0]].flatMap((n) => M[n].split(',').map((m) => m + ' (' + NIV[n] + ')'))
              : [],
          )
      : [],
    on = all.filter((m) => sel.includes(m));
  return `<label>${label}</label><p class="mute aide">${id === 'good' ? 'Les matières dans lesquelles vous pouvez aider d’autres élèves.' : 'Les matières pour lesquelles vous cherchez un tuteur.'} Ouvrez la liste ci-dessous et cochez une ou plusieurs matières.</p><details id="${id}"><summary>${esc(on.join(', ') || 'Aucune')}</summary>${all.length ? `<label><input type="checkbox" value="" ${on.length ? '' : 'checked'}> Aucune</label>` + all.map((m) => `<label><input type="checkbox" value="${m}" ${on.includes(m) ? 'checked' : ''}> ${m}</label>`).join('') : '<p>Choisissez d’abord votre classe.</p>'}</details>`;
}
const menus = (c, g, n) =>
  menu('good', 'Matières où je suis à l’aise', c, g) + menu('need', 'Matières où j’ai besoin d’aide', c, n);
const picked = (id) =>
  [...document.querySelectorAll('#' + id + ' input:checked')]
    .map((i) => i.value)
    .filter(Boolean)
    .join(', ') || 'Aucune';
const identity = (p) => {
  const c = CLASSES.includes(p.classe) ? p.classe : '';
  return (
    (me
      ? ''
      : '<p class="msg">Attention : le prénom, le nom et la classe seront difficilement modifiables après l’inscription. Pour les modifier, il faudra un code donné par l’administrateur. Vérifiez-les bien.</p>') +
    field('prenom', 'Prénom', p.prenom) +
    field('nom', 'Nom', p.nom) +
    `<label for="classe">Classe</label><select id="classe"><option value="">Choisir…</option>${CLASSES.map((x) => `<option ${x === c ? 'selected' : ''}>${x}</option>`).join('')}</select><div id="menus">${menus(c, p.good, p.need)}</div>`
  );
};
const readIdentity = () => {
  if (!val('prenom') || !val('nom')) throw Error('Prénom et nom obligatoires.');
  if (!val('classe')) throw Error('Choisissez votre classe.');
  const n = picked('need').split(', ');
  if (
    picked('good')
      .split(', ')
      .some((x) => x !== 'Aucune' && n.includes(x))
  )
    throw Error('Une matière ne peut pas être à la fois « à l’aise » et « besoin d’aide ».');
  return {
    prenom: val('prenom'),
    nom: val('nom'),
    classe: val('classe'),
    good: picked('good'),
    need: picked('need'),
  };
};
document.addEventListener('change', (e) => {
  if (e.target.id === 'deep') {
    if (e.target.checked) $('urg').checked = false;
    $('mat').innerHTML = choix(e.target.checked ? me.good : me.need);
    return;
  }
  if (e.target.id === 'urg') {
    if (e.target.checked && $('deep').checked) {
      $('deep').checked = false;
      $('mat').innerHTML = choix(me.need);
    }
    return;
  }
  if (e.target.id === 'classe') {
    $('menus').innerHTML = menus(e.target.value, picked('good'), picked('need'));
    return;
  }
  const d = e.target.closest('details');
  if (!d) return;
  d.querySelectorAll('input').forEach((i) => {
    if (e.target.value ? !i.value : i.value) i.checked = false;
  });
  if (!d.querySelector('input:checked')) d.querySelector('input').checked = true;
  d.querySelector('summary').textContent = picked(d.id);
  if (e.target.checked && e.target.value) {
    const o = $(d.id === 'good' ? 'need' : 'good');
    o.querySelectorAll('input:checked').forEach((i) => {
      if (i.value === e.target.value) i.checked = false;
    });
    if (!o.querySelector('input:checked')) o.querySelector('input').checked = true;
    o.querySelector('summary').textContent = picked(o.id);
  }
});
const ERREURS = [
  [/database error saving new user|code d.acc/i, 'Inscription refusée : vérifiez le code d’accès.'],
  [/invalid login credentials/i, 'Email ou mot de passe incorrect.'],
  [/already (been )?registered|already exists/i, 'Un compte existe déjà avec cet email.'],
  [/email not confirmed/i, 'Confirmez d’abord votre email.'],
  [
    /password should be|weak password|valid password/i,
    'Mot de passe trop court ou trop faible (6 caractères minimum).',
  ],
  [
    /email address.*invalid|invalid.*email|validate email|missing email|anonymous sign/i,
    'Saisissez une adresse email valide.',
  ],
  [/rate limit|security purposes|too many/i, 'Trop de tentatives : réessayez dans quelques minutes.'],
  [/failed to fetch|networkerror|load failed/i, 'Connexion impossible : vérifiez votre réseau.'],
  [
    /profils_matieres_distinctes/i,
    'Une matière ne peut pas être à la fois « à l’aise » et « besoin d’aide ».',
  ],
  [/jwt|session/i, 'Votre session a expiré : reconnectez-vous.'],
];
const fr = (e) => {
  const t = e?.message || '';
  const m = ERREURS.find(([r]) => r.test(t));
  if (m) return m[1];
  return (e instanceof Error && e.name === 'Error') || e?.code === 'P0001'
    ? t
    : 'Une erreur est survenue. Réessayez.';
};
const ok = (r) => {
  if (r.error) throw r.error;
  return r.data;
};

// Jours de cours 2027 (hors week-ends, vacances et fériés)
const JOURS = {
  '2027-1': '4 5 6 7 8 11 12 13 14 15 18 19 20 21 22 25 26 27 28 29',
  '2027-2': '1 2 3 4 5 22 23 24 25 26',
  '2027-3': '1 2 3 4 5 8 9 10 11 12 15 16 17 18 19 22 23 24 25 26 30 31',
  '2027-4': '1 2 19 20 21 22 23 26 27 28 29 30',
  '2027-5': '3 4 5 10 11 12 13 14 18 19 20 21 24 25 26 27 28 31',
  '2027-6': '1 2 3 4 7 8 9 10 11 14 15 16 17 18 21 22 23 24 25 28 29 30',
};
function slot(i) {
  const auj = new Date();
  auj.setHours(23, 59, 59, 999);
  const days = Object.entries(JOURS)
    .map(([cle, liste]) => {
      const [y, m] = cle.split('-').map(Number);
      const opts = liste
        .split(' ')
        .map((j) => new Date(y, m - 1, +j, 12))
        .filter((d) => d > auj)
        .map(
          (d) =>
            `<option value="${y}-${m}-${d.getDate()}">${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</option>`,
        )
        .join('');
      return opts
        ? `<optgroup label="${new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}">${opts}</optgroup>`
        : '';
    })
    .join('');
  const hours = (t, l) =>
    `<select class="${t}" aria-label="${l} ${i}"><option value="">${l}</option>${HEURES.map((h, n) => `<option value="${n}">${h}</option>`).join('')}</select>`;
  return `<div class="slot"><select class="jour" aria-label="Jour ${i}"><option value="">Jour ${i}</option>${days}</select>${hours('debut', 'Début')}${hours('fin', 'Fin')}</div>`;
}
function readSlots() {
  const starts = [],
    ends = [];
  document.querySelectorAll('.slot').forEach((r) => {
    const [j, a, b] = ['jour', 'debut', 'fin'].map((c) => r.querySelector('.' + c).value);
    if (!j && !a && !b) return;
    if (!j || a === '' || b === '') throw Error('Complétez le jour, le début et la fin de chaque créneau.');
    if (+b <= +a) throw Error('La fin doit être après le début.');
    const min = (n) => {
      const [h, mn] = HEURES[n].split('h').map(Number);
      return h * 60 + mn;
    };
    if (min(b) - min(a) > 120) throw Error('Une séance dure 2 heures au maximum.');
    const at = (n) => {
      const [y, m, d] = j.split('-').map(Number),
        [h, mn] = HEURES[n].split('h').map(Number);
      return new Date(y, m - 1, d, h, mn).toISOString();
    };
    starts.push(at(a));
    ends.push(at(b));
  });
  if (!starts.length) throw Error('Indiquez au moins un créneau.');
  return { horaires: starts, fins: ends };
}
const heure = (t) =>
  new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
const creneau = (a, b) => date(a).replace(':', 'h') + (b ? ' à ' + heure(b) : '');
const duree = (m) => Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '');
const matieres = (t) => split(t).map((o) => (o.includes('(') ? o : o + ' (' + NIV[me.classe[0]] + ')'));
const choix = (t) =>
  matieres(t)
    .map((o) => `<option>${esc(o)}</option>`)
    .join('') || '<option value="">Aucune matière dans votre profil</option>';
async function request(kind) {
  const tutor = kind === 'aider';
  let h = `<h1>${tutor ? 'Aider un élève' : 'Trouver un tuteur'}</h1>`;
  if (!split(tutor ? me.good : me.need + ',' + me.good).length)
    return h + '<p>Ajoutez d’abord une matière dans <a href="#profil">Mon profil</a>.</p>';
  h += `<div class="box">${tutor ? '' : '<label><input type="checkbox" id="deep"> Aller plus loin (dans une matière où je suis à l’aise)</label>'}<label for="mat">Matière</label><select id="mat">${choix(tutor ? me.good : me.need)}</select><p>Mes disponibilités (6 au maximum, 2 h chacune au plus)</p>${[1, 2, 3, 4, 5, 6].map(slot).join('')}<label for="lieu">Lieu</label><select id="lieu"><option>Foyer</option><option>CDI</option><option>Salle de permanence</option></select>${tutor ? '' : '<label><input type="checkbox" id="urg"> Besoin urgent (priorité aux tuteurs les plus expérimentés)</label>'}<button data-a="send" data-k="${kind}">Envoyer</button></div>`;
  ok(await db.from('demandes').select('*').eq('kind', kind).order('id')).forEach(
    (d) =>
      (h += `<div class="box">${esc(d.matiere)}, ${esc(d.lieu)}<br>${d.horaires.map((h, i) => creneau(h, d.fins?.[i])).join('<br>')}<br><button data-a="del" data-id="${d.id}">Retirer</button></div>`),
  );
  if (tutor) {
    const l = ok(await db.rpc('demandes_ouvertes'));
    h +=
      '<h2>Ou choisissez un créneau déjà demandé</h2>' +
      (l
        .map(
          (d) =>
            `<div class="box"><span class="tag">${esc(d.matiere)}</span><span class="tag">Élève de ${esc(d.classe)}</span>${d.urgent ? '<span class="tag">Urgent</span>' : ''}<br>${creneau(d.debut, d.fin)}, ${esc(d.lieu)}<br><button data-a="take" data-id="${d.id}" data-d="${esc(d.debut)}">Je m’en charge</button></div>`,
        )
        .join('') || '<p class="mute">Aucune demande dans vos matières pour l’instant.</p>');
  }
  return h;
}
const SPECIMEN = true;
const mins = (s) => (s.fin ? Math.min((new Date(s.fin) - new Date(s.debut)) / 60000, 120) : 60);
async function stats() {
  const all = ok(
    await db.from('seances').select('*').or(`tuteur.eq.${user.id},eleve.eq.${user.id}`).order('debut'),
  );
  const done = all.filter(
    (x) => x.tuteur === user.id && x.tuteur_ok && x.eleve_ok && !x.annulee && !x.suspendue,
  );
  return {
    all,
    m: done.reduce((t, x) => t + mins(x), 0),
    n: new Set(done.map((x) => x.eleve)).size,
    wait: all.filter((x) => !x.annulee && !x.suspendue && !(x.tuteur_ok && x.eleve_ok)).length,
  };
}
const pl = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const figures = (d) =>
  `<div class="three"><div><span class="num">${duree(d.m)}</span>validées</div><div><span class="num">${d.n}</span>${d.n > 1 ? 'élèves accompagnés' : 'élève accompagné'}</div><div><span class="num">${d.wait}</span>${d.wait > 1 ? 'séances' : 'séance'} à valider</div></div>`;
// RÉFÉRENTS : remplacez le nom et la présentation de chaque classe
const REFERENTS = [
  ['Administrateur de la plateforme et référent Seconde A', 'Adam A.', ''],
  ['Seconde B', 'XXXX XXX', ''],
  ['Seconde C', 'XXXX XXX', ''],
  ['Seconde D', 'XXXX XXX', ''],
  ['Première A', 'XXXX XXX', ''],
  ['Première B', 'XXXX XXX', ''],
  ['Première C', 'XXXX XXX', ''],
  ['Terminale A', 'XXXX XXX', ''],
  ['Terminale B', 'XXXX XXX', ''],
  ['Terminale C', 'XXXX XXX', ''],
];
const pages = {
  referents: async () =>
    '<h1>Vos <em>référents</em></h1>' +
    REFERENTS.map(
      ([c, n, t]) =>
        `<div class="box"><h2 style="margin:0">${esc(c)} : ${esc(n)}</h2><p>${esc(t || 'La description de votre référent est en cours d’édition !')}</p></div>`,
    ).join(''),
  mentions:
    async () => `<h1>Qui <em>sommes-nous</em></h1><div class="box"><p>Agora St-Jo est née d’une conviction simple : au sein d’un établissement exigeant comme le Collège Lycée Saint-Joseph, la réussite individuelle gagne en force lorsqu’elle s’appuie sur la solidarité entre pairs. Conçue par des élèves pour les élèves, la plateforme vise à structurer l’entraide quotidienne et à reconnaître officiellement l’engagement bénévole de chacun.</p>
<h2>L’équipe fondatrice</h2>
<h3>Adam A.</h3><p class="mono">Fondateur · Conception, Architecture &amp; Développement</p><p>Élève en classe de Seconde au Collège Lycée Saint-Joseph, passionné par les sciences exactes (mathématiques et physique-chimie), les institutions publiques et la musique classique, Adam a imaginé et vibe-codé l’intégralité de la plateforme Agora St-Jo. Engagé de longue date dans la transmission et l’art oratoire au sein de l’établissement, il pilote la conception technique, la sécurité des données et le déploiement du dispositif auprès de la communauté éducative.</p>
<h3>Reda B.</h3><p class="mono">Cofondateur · Coordination Pédagogique &amp; Vie Lycéenne</p><p>Élève en classe de Seconde au Collège Lycée Saint-Joseph, passionné par les sciences du vivant, la biologie et les enjeux humains contemporains, Reda co-pilote le développement pédagogique d’Agora St-Jo. Partenaire de laboratoire et complice intellectuel d’Adam au quotidien, il veille à l’adéquation de la plateforme avec les besoins concrets des élèves, à l’animation du réseau de tuteurs et à la qualité de l’accompagnement entre pairs.</p>
<h2>Notre démarche</h2><p>Agora St-Jo repose sur une alliance entre rigueur méthodologique et bienveillance : offrir à chaque élève rencontrant une difficulté ponctuelle un relais accessible dans un cadre encadré, tout en permettant aux tuteurs volontaires de valoriser concrètement leur sens des responsabilités et leur esprit de service.</p></div>
<h2>Code source</h2><div class="box"><p>Agora St-Jo est un projet open source, diffusé sous licence MIT.</p><a class="btn" href="https://github.com/Gemini-no-saga/agora-st-jo" target="_blank" rel="noopener">Voir le code sur GitHub ↗</a></div>
<h2>Patch notes</h2><div class="box"><span class="mono acc">XX/01/2027 - v1.0.0 : Lancement officiel de la plateforme Agora St-Jo</span></div><h2>Conditions Générales d’Utilisation (CGU) — Plateforme Agora St-Jo</h2><div class="box cgu"><p class="mute">Dernière mise à jour : 1er janvier 2027</p>
<h3>Article 1 — Objet de la plateforme</h3><p>La plateforme Agora St-Jo (accessible à l’adresse ${location.origin}) est un service numérique non lucratif et entièrement gratuit de mise en relation entre élèves du Collège Lycée Saint-Joseph (ci-après « l’Établissement »), destiné à organiser des séances de tutorat scolaire bénévole par les pairs et à en certifier l’accomplissement.</p>
<h3>Article 2 — Accès au service et inscription</h3><p>1. Public autorisé : L’accès à la plateforme est strictement réservé aux élèves régulièrement inscrits au sein de l’Établissement ainsi qu’aux membres habilités de l’équipe éducative et de direction.</p><p>2. Code d’accès et authentification : L’inscription requiert la saisie d’une adresse électronique valide, la création d’un mot de passe personnel et le renseignement du code d’accès communiqué par l’Établissement. Chaque utilisateur s’engage à fournir des informations exactes (nom, prénom, classe) et à préserver la confidentialité de ses identifiants.</p><p>3. Gratuité absolue : Le tutorat dispensé via Agora St-Jo repose exclusivement sur le bénévolat et l’entraide. Toute forme de rémunération financière ou de contrepartie matérielle entre élèves est strictement prohibée.</p>
<h3>Article 3 — Fonctionnement du tutorat et règles de sécurité</h3><p>1. Propositions et mises en relation : Les élèves volontaires (« Tuteurs ») publient leurs disponibilités par matière et par créneau horaire. Lorsqu’un élève (« Tutoré ») réserve un créneau, un identifiant unique de session à six (6) chiffres est généré automatiquement.</p><p>2. Lieux autorisés : Afin de garantir la sécurité des élèves et le respect du règlement intérieur de l’Établissement, les séances de tutorat doivent obligatoirement se dérouler dans l’enceinte du lycée, sur les heures d’ouverture et dans les espaces dédiés validés par la vie scolaire :</p><ul><li>Le Centre de Documentation et d’Information (CDI) ;</li><li>Le Foyer des lycéens ;</li><li>Les salles de permanence autorisées.</li></ul><p>3. Comportement : Les utilisateurs s’engagent à adopter une attitude respectueuse, bienveillante et studieuse, conforme à la charte de vie de l’Établissement. Tout manquement ou propos inapproprié peut entraîner la suspension ou la suppression du compte, sur décision des administrateurs.</p>
<h3>Article 4 — Validation des séances et délivrance du Certificat Parcoursup</h3><p>1. Double validation anti-fraude : Une séance dure 2 heures au maximum et un élève ne peut pas avoir deux séances en même temps. Elle n’est comptabilisée qu’après sa réalisation effective, au moyen de la saisie croisée de l’identifiant unique à six (6) chiffres par le Tuteur et le Tutoré sur leurs espaces respectifs, ou par le référent de classe ou un administrateur, qui peut aussi suspendre cette validation.</p><p>2. Authenticité et sanctions : Toute tentative de validation fictive, de partage frauduleux de codes ou de falsification des compteurs d’heures peut entraîner l’annulation des certificats émis, la suppression du compte et un signalement auprès de la direction de l’Établissement.</p><p>3. Valeur du certificat : Le certificat généré au format PDF récapitule le volume d’heures certifiées et le nombre d’élèves accompagnés. Il comporte un identifiant unique vérifiable en ligne (${location.host}/#verifier). Sa délivrance officielle sans mention « Spécimen » est soumise à la validation de la direction de l’Établissement.</p><p>4. Vérification : Seule la vérification en ligne fait foi. L’annulation ou la suspension d’une séance validée entraîne l’annulation des certificats qui la comptaient, y compris ceux déjà téléchargés en PDF.</p>
<h3>Article 5 — Propriété intellectuelle</h3><p>L’architecture logicielle, l’interface graphique, les textes et les fonctionnalités de la plateforme Agora St-Jo sont la propriété de son concepteur. Le nom et le logo du Collège Lycée Saint-Joseph demeurent la propriété exclusive de l’Établissement et sont utilisés sous réserve de son autorisation expresse. Le code source est diffusé sous licence MIT, qui en autorise la réutilisation à condition de conserver la mention de droit d’auteur. Cette licence ne couvre ni le nom ni le logo de l’Établissement.</p>
<h3>Article 6 — Protection des données personnelles (RGPD)</h3><p>Conformément au Règlement Général sur la Protection des Données (UE 2016/679) et à la loi « Informatique et Libertés » :</p><ul><li>Données collectées : Seules les données strictement nécessaires au fonctionnement du tutorat sont traitées (identité, classe, adresse électronique, matières, disponibilités et historique des séances validées).</li><li>Hébergement et sécurité : Les données sont hébergées sur des serveurs sécurisés situés au sein de l’Union européenne (infrastructure Supabase) et ne font l’objet d’aucune cession ni exploitation commerciale.</li><li>Droits des utilisateurs : Conformément aux modalités précisées dans l’onglet À propos / Vos données, chaque élève (ou ses représentants légaux pour les mineurs) dispose d’un droit d’accès, de rectification et de suppression intégrale de son compte et de ses données sur simple demande auprès de l’administrateur de la plateforme.</li></ul>
<h3>Article 7 — Limitation de responsabilité et évolution du service</h3><p>Agora St-Jo est un outil de mise en relation mis à disposition en l’état. L’administrateur de la plateforme ne saurait être tenu responsable des absences ponctuelles d’un élève à une séance convenue ni des résultats scolaires obtenus. Les présentes CGU peuvent être adaptées à tout moment en concertation avec la direction de l’Établissement.</p></div><h1 id="donnees">Vos <em>données</em></h1><div class="box"><p><b>Projet en cours de validation par l’établissement.</b></p>
 <p><b>Ce que nous enregistrons :</b> adresse mail, prénom, nom, classe, matières, description, disponibilités, séances et certificats. La page Contact enregistre votre message, la capture éventuelle et, seulement si vous ne restez pas anonyme, votre adresse ; l’administrateur les lit.</p>
 <p><b>Pourquoi :</b> former des binômes de tutorat, compter les heures et délivrer les certificats.</p>
 <p><b>Qui peut les voir :</b> vous et les administrateurs du projet. Votre binôme de séance (tuteur ou élève aidé) voit votre prénom, votre nom, votre classe et votre description ; l’élève que vous aidez voit aussi le total de vos heures de tutorat. Le référent Agora de votre classe voit votre nom, votre classe et vos séances ; il peut les valider, les suspendre ou les annuler, et vous donner un code de mot de passe. Les tuteurs voient la classe, la matière, le lieu et les horaires d’une demande d’aide en attente, sans le nom. La page de vérification affiche le nom, la classe et les heures à toute personne qui a le numéro du certificat.</p>
 <p><b>Hébergement :</b> Supabase (base de données, région européenne) et Cloudflare (site). EmailJS envoie les mails de séance (adresse du destinataire, prénoms, nom du binôme, détails de la séance).</p>
 <p><b>Durée de conservation et responsable :</b> à fixer avec l’établissement.</p>
 <p><b>Vos droits :</b> accès, correction et suppression. Le prénom, le nom et la classe sont verrouillés après l’inscription : leur modification demande un code donné par l’administrateur. Vous pouvez supprimer votre compte dans « Mon profil » ; vos certificats ne seront alors plus vérifiables. Les séances passées restent, sans votre nom. Contact : <a href="mailto:agora.stjo@gmail.com">agora.stjo@gmail.com</a>. Vous pouvez aussi saisir la CNIL.</p></div>`,
  verifier: async () =>
    `<h1>Vérifier un <em>certificat</em></h1><div class="box">${field('num', 'Numéro (AGORA-XXXXXXXX)')}<button data-a="check">Vérifier</button><p id="res" role="status"></p></div>`,
  gestion: async () => {
    const el = ok(await db.rpc('gestion_eleves')),
      se = ok(await db.rpc('gestion_seances')),
      re = admin ? ok(await db.rpc('gestion_retours')) : [];
    const carte = (x) =>
      `<div class="box" data-u="${x.id}"><span class="tag">${esc(x.classe)}</span>${x.referent ? '<span class="tag ok">Référent</span>' : ''}${admin ? `<label>Prénom<input class="p" value="${esc(x.prenom)}"></label><label>Nom<input class="n" value="${esc(x.nom)}"></label><label>Classe<select class="c">${CLASSES.map((c) => `<option ${c === x.classe ? 'selected' : ''}>${c}</option>`).join('')}</select></label><button class="ghost" data-a="rename">Corriger</button>` : `<br>${esc(x.prenom)} ${esc(x.nom)}<br>`}${x.gerable ? '<button class="ghost" data-a="code">Code de mot de passe</button>' : ''}${admin ? `<button class="ghost" data-a="ref" data-v="${x.referent ? '' : '1'}">${x.referent ? 'Retirer le rôle de référent' : 'Nommer référent'}</button>` : ''}<p class="msg" role="status"></p></div>`;
    const etat = (x) =>
      x.annulee ? 'Annulée' : x.suspendue ? 'Validation suspendue' : x.validee ? 'Validée' : 'Non validée';
    const actions = (x) =>
      x.annulee
        ? ''
        : !x.gerable
          ? '<p class="mute">Votre propre séance : un administrateur ou un autre référent doit la gérer.</p>'
          : `<br><button class="vert" data-a="gvalid" data-id="${x.id}" ${x.suspendue || (x.terminee && !x.validee) ? '' : 'disabled'}>${!x.suspendue ? 'Valider' : x.terminee ? 'Revalider' : 'Lever la suspension'}</button><button class="jaune" data-a="gsusp" data-id="${x.id}" ${x.suspendue ? 'disabled' : ''}>Suspendre la validation</button>${admin ? '' : `<input type="password" class="codea" placeholder="Code pour annuler" aria-label="Code pour annuler" autocomplete="off">`}<button class="rouge" data-a="cancel" data-id="${x.id}">Annuler</button>`;
    return (
      `<h1>Gestion <em>${admin ? 'générale' : esc(classeGeree)}</em></h1><details><summary>Élèves (${el.length})</summary>${el.map(carte).join('')}</details>${admin ? retours(re) : ''}<h2>Séances</h2>` +
      (se
        .map(
          (x) =>
            `<div class="box">${creneau(x.debut, x.fin)}, ${esc(x.lieu)}, ${esc(x.matiere)}<br>Tuteur : ${esc(x.tuteur ?? 'Compte supprimé')}<br>Élève : ${esc(x.eleve ?? 'Compte supprimé')}<br><span class="tag ${x.validee && !x.suspendue && !x.annulee ? 'ok' : ''}">${etat(x)}</span>${actions(x)}</div>`,
        )
        .join('') || '<p class="mute">Aucune séance.</p>')
    );
  },
  contact: async () => contact(),
  accueil:
    async () => `<div class="hero"><div><span class="mono acc">LYCÉE SAINT-JOSEPH · TUTORAT ENTRE PAIRS</span><h1>Le premier jour<br>de votre nouvelle<br><em>façon d’apprendre.</em></h1><p class="mute">Le cercle d’entraide du Lycée Saint-Joseph : élèves tuteurs, créneaux flexibles, zéro friction, pour valoriser votre engagement sur Parcoursup.</p><a class="btn" href="#${user ? 'seances' : 'inscription'}">Rejoindre Agora ↗</a><p class="mono">Inscription ouverte aux élèves de St-Jo</p><p class="mono">Projet en cours de validation par l’établissement</p></div>
 <div>${feuille(EXEMPLE, true)}<p class="mono">Aperçu · exemple fictif</p></div></div>
 <div class="split" id="how"><div><span class="mono acc">01 / LE MANIFESTE AGORA</span><h1>Transmettre.<br><em>Progresser.</em><br>Certifier.</h1></div><p class="mute">Trois principes, une seule promesse : vous donner la méthode, l’accompagnement et la reconnaissance officielle de votre engagement, sans aucune démarche complexe.</p></div>
 <div class="three"><div><span class="mono acc">01 / S’inscrire</span><h2>Le réseau des pairs.</h2>Définissez vos matières fortes ou vos besoins de soutien. Rejoignez une communauté d’élèves engagés au CDI, au Foyer ou en permanence.</div><div><span class="mono acc">02 / Matcher</span><h2>Aux meilleurs créneaux.</h2>Réservez une séance en un clic. Recevez immédiatement un identifiant de session unique à 6 chiffres pour verrouiller votre rencontre.</div><div><span class="mono acc">03 / Certifier</span><h2>Gardez la preuve de votre impact.</h2>Validation croisée des codes en fin de séance (durée créditée, 2 h au maximum) et génération instantanée de votre attestation officielle pour Parcoursup.</div></div>
 <div class="split" id="vitrine"><div><span class="mono acc">PLATEFORME · AGORA</span><p class="mono">CERTIFICAT (1 / 2) · VALORISER</p><h1>Accélérer et structurer son dossier.</h1><p class="mute">Agora est une plateforme conçue pour aider chaque élève à monter en niveau et à valoriser son altruisme : un suivi horaire infalsifiable, des codes de validation croisés et un export PDF prêt pour votre dossier d’orientation.</p><a class="btn ghost" href="#certificat">Aperçu du certificat &gt;</a></div>
 <div><div class="box glow"><span class="tag">Mathématiques (2nde)</span><span class="tag ok">Validée</span><br>lundi 4 janvier 2027 à 08h30 à 09h25, CDI<p><span class="mono">VOTRE TUTEUR</span><br><b>Camille Exemple</b> · 2A · 0 h de tutorat dispensées</p><p class="mono">ID 000000</p></div><p class="mono">Aperçu · exemple fictif</p></div></div>`,
  connexion: async () =>
    `<h1>Se <em>connecter</em></h1><div class="box">${field('email', 'Email', '', 'email') + field('pw', 'Mot de passe', '', 'password')}<button data-a="in">Me connecter</button><p><a class="mono" href="#oubli">Mot de passe oublié ?</a></p><p>Pas encore de compte ? <a class="lien" href="#inscription">Rejoindre Agora</a></p></div>`,
  oubli: async () =>
    `<h1>Mot de passe <em>oublié</em></h1><div class="box"><p>Demandez un code de réinitialisation à votre référent Agora, dans votre classe. Il est valable 24 heures et ne sert qu’une fois.</p>${field('email', 'Email de votre compte', '', 'email') + field('rcode', 'Code de réinitialisation') + field('pw', 'Nouveau mot de passe (6 caractères minimum)', '', 'password') + field('pw2', 'Confirmez le mot de passe', '', 'password')}<button data-a="reset">Changer mon mot de passe</button></div>`,
  inscription: async () =>
    `<h1>Créer un <em>compte</em></h1><div class="box">${field('email', 'Email', '', 'email') + field('pw', 'Mot de passe (6 caractères minimum)', '', 'password') + identity({})}${field('codeacc', 'Code d’accès donné en classe')}<p><a class="mono" href="#donnees" target="_blank">Comment vos données sont utilisées ↗</a></p><button data-a="up">Créer mon compte</button><p>Vous avez déjà un compte ? <a class="lien" href="#connexion">Se connecter</a></p></div>`,
  trouver: () => request('trouver'),
  aider: () => request('aider'),
  seances: async () => {
    const d = await stats(),
      bin = ok(await db.rpc('mes_binomes'));
    const avec = (x) => {
      const q = bin.find((y) => y.seance_id === x.id);
      return q
        ? `<p><span class="mono">${x.tuteur === user.id ? 'VOUS AIDEZ' : 'VOTRE TUTEUR'}</span><br><b>${esc(q.prenom)} ${esc(q.nom)}</b> · ${esc(q.classe)} ${x.eleve === user.id ? ` · ${duree(q.minutes)} de tutorat dispensées` : ''}${q.description ? `<br><span class="mute">${esc(q.description)}</span>` : ''}</p>`
        : '<p class="mute">Compte supprimé</p>';
    };
    return (
      '<h1>Mes <em>séances</em></h1>' +
      (d.all
        .map((x) => {
          const v = x.tuteur_ok && x.eleve_ok && !x.suspendue,
            me_ = x.tuteur === user.id ? x.tuteur_ok : x.eleve_ok;
          return `<div class="box"><span class="tag">${esc(x.matiere)}</span><span class="tag ${v ? 'ok' : ''}">${x.annulee ? 'Annulée' : x.suspendue ? 'Validation suspendue' : v ? 'Validée' : me_ ? 'En attente de l’autre élève' : 'À valider'}</span><br>${creneau(x.debut, x.fin)}, ${esc(x.lieu)}<br>${avec(x)}<span class="mono">ID ${esc(x.code)}</span>${x.annulee || (x.tuteur_ok && x.eleve_ok) ? '' : `<br><button class="ghost" data-a="cancel" data-id="${x.id}">Annuler la séance</button>`}</div>`;
        })
        .join('') || '<p class="mute">Aucune séance pour l’instant.</p>') +
      `<div class="box">${field('code', 'Valider une séance : identifiant à 6 chiffres')}<button data-a="valid">Valider ma présence</button></div>`
    );
  },
  certificat: async () => {
    const d = await stats();
    return `<h1>Mon <em>certificat</em></h1>${figures(d)}<button data-a="gen">Générer mon certificat</button>`;
  },
  profil: async () => {
    const tags = (t) =>
      (t || 'Aucune')
        .split(', ')
        .map((x) => `<span class="tag">${esc(x)}</span>`)
        .join('');
    return `<h1>Mon <em>profil</em></h1>${me ? figures(await stats()) + `<p>À l’aise : ${tags(me.good)}<br>Besoin d’aide : ${tags(me.need)}</p>` : ''}<div class="box">${identity(me || {})}${me ? '<p class="mute">Prénom, nom et classe gelés. Pour les modifier, demandez le code à l’administrateur.</p>' : ''}<label for="desc">Description (visible par vos binômes)</label><textarea id="desc" rows="3">${esc(me?.description)}</textarea><button data-a="profile">Enregistrer</button><button class="ghost" data-a="out">Me déconnecter</button></div>${me ? `<details class="box"><summary>Modifier mon prénom, mon nom ou ma classe</summary>${field('p2', 'Prénom', me.prenom)}${field('n2', 'Nom', me.nom)}<label for="c2">Classe</label><select id="c2">${CLASSES.map((c) => `<option ${c === me.classe ? 'selected' : ''}>${c}</option>`).join('')}</select>${field('cadm', 'Code donné par l’administrateur', '', 'password')}<button data-a="identite">Modifier</button></details>` : ''}<details class="danger"><summary>Options du compte</summary><button class="rouge" data-a="delete">Supprimer mon compte</button></details>`;
  },
};
const names = {
  accueil: 'Accueil',
  trouver: 'Trouver un tuteur',
  aider: 'Aider un élève',
  seances: 'Mes séances',
  certificat: 'Mon certificat',
};
function theme(jour) {
  const r = document.documentElement,
    l = typeof jour === 'boolean' ? jour : r.dataset.theme !== 'light';
  r.dataset.theme = l ? 'light' : 'dark';
  try {
    localStorage.setItem('theme', r.dataset.theme);
  } catch (e) {}
  $('theme').setAttribute('aria-checked', l);
}
// On peut cliquer sur l'interrupteur ou le faire glisser
let glisse = null,
  aGlisse = false;
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('#theme');
  aGlisse = false;
  glisse = b ? e.clientX : null;
  b?.setPointerCapture(e.pointerId);
});
document.addEventListener('pointerup', (e) => {
  if (glisse === null) return;
  const d = e.clientX - glisse;
  glisse = null;
  if (Math.abs(d) > 8) {
    aGlisse = true;
    theme(d > 0);
  }
});
async function go(id) {
  if (!$(id)) {
    history.pushState(null, '', '#accueil');
    await render();
  }
  $(id).scrollIntoView({ behavior: 'smooth' });
}
let tour = 0; // ignore un affichage dépassé par un clic plus récent
let affichee = null;
async function render() {
  const ici = ++tour;
  const ancre = location.hash.slice(1);
  let p = ancre === 'donnees' ? 'mentions' : ancre;
  if (!pages[p]) p = 'accueil';
  if (
    !user &&
    p !== 'mentions' &&
    p !== 'accueil' &&
    p !== 'verifier' &&
    p !== 'referents' &&
    p !== 'contact' &&
    p !== 'inscription' &&
    p !== 'oubli'
  )
    p = 'connexion';
  if (
    user &&
    !me &&
    p !== 'mentions' &&
    p !== 'accueil' &&
    p !== 'verifier' &&
    p !== 'referents' &&
    p !== 'contact' &&
    p !== 'gestion'
  )
    p = 'profil';
  if (user && (p === 'connexion' || p === 'inscription' || p === 'oubli')) p = 'profil';
  if (p === 'gestion' && !admin && !classeGeree) p = 'accueil';
  const link = (k, n, c = '') =>
    `<a class="${c}" href="#${k}" ${k === p ? 'aria-current="page"' : ''}>${n}</a>`;
  $('cert')?.remove();
  const light = document.documentElement.dataset.theme === 'light';
  const tog = `<button id="theme" class="switch" role="switch" aria-checked="${light}" aria-label="Mode jour" onclick="if(!aGlisse)theme();aGlisse=false"><span class="nuit">☾ Nuit</span><i></i><span class="jour">☀ Jour</span></button>`;
  $('nav').innerHTML =
    link(
      'accueil',
      '<svg width="28" height="28" viewBox="0 0 64 64" fill="none" aria-hidden="true" style="vertical-align:middle;margin-right:8px"><path d="M12 52L27.5 14C28.3 12 30.2 11 32 11C33.8 11 35.7 12 36.5 14L41 25M46.5 38.5L52 52" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 43L49 18M49 18H36M49 18V31" stroke="#8CE68C" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>AGORA ST-JO',
      'brand',
    ) +
    (user
      ? Object.entries(names)
          .slice(1)
          .map(([k, n]) => link(k, n))
          .join('') +
        link('referents', 'Vos référents') +
        link('verifier', 'Vérifier') +
        link('mentions', 'À propos') +
        link('contact', 'Contact') +
        (admin || classeGeree ? link('gestion', 'Gestion') : '') +
        `<span class="menu end">${link('profil', 'Mon profil')}<div><button data-a="out">Se déconnecter</button></div></span>`
      : `<button onclick="go('how')">Fonctionnement</button><button onclick="go('vitrine')">Certificats</button>` +
        link('referents', 'Vos référents') +
        link('mentions', 'À propos') +
        link('verifier', 'Vérifier') +
        link('contact', 'Contact') +
        link('connexion', 'Mon profil', 'end') +
        link('inscription', 'Rejoindre ↗', 'btn')) +
    tog;
  let h;
  try {
    h = await pages[p]();
  } catch (e) {
    h = '<p class="msg">Erreur : ' + esc(fr(e)) + '</p>';
  }
  if (ici !== tour) return;
  const no = {
    trouver: 'MATCHER',
    aider: 'TRANSMETTRE',
    seances: 'SÉANCES',
    certificat: 'CERTIFIER',
    profil: 'PROFIL',
    connexion: 'CONNEXION',
    inscription: 'S’INSCRIRE',
  }[p];
  h = (no ? `<p class="kicker mono">AGORA / ${no}</p>` : '') + h;
  const meme = affichee === ancre,
    ouverts = meme ? [...$('app').querySelectorAll('details')].map((d) => d.open) : [],
    hauteur = scrollY;
  $('app').innerHTML = (msg ? `<p class="msg" role="status">${esc(msg)}</p>` : '') + h;
  msg = '';
  affichee = ancre;
  $('app')
    .querySelectorAll('details')
    .forEach((d, i) => (d.open = !!ouverts[i]));
  if (ancre === 'donnees') $('donnees').scrollIntoView();
  else scrollTo(0, meme ? hauteur : 0);
  if (p === 'profil' && me) {
    ['prenom', 'nom'].forEach((i) => {
      if ($(i)) $(i).readOnly = true;
    });
    if (CLASSES.includes(me.classe) && $('classe')) $('classe').disabled = true;
  }
}
async function load() {
  user = (await db.auth.getSession()).data.session?.user ?? null;
  me = user ? ok(await db.from('profiles').select('*').eq('id', user.id).maybeSingle()) : null;
  const role = user ? (await db.rpc('mon_role')).data : null;
  admin = !!role?.admin;
  classeGeree = role?.classe ?? null;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b || !b.dataset.a) return;
  const a = b.dataset.a;
  if (a === 'print') return print();
  if (a === 'coller') return collerCapture();
  if (a === 'retirer') return montrerCapture(null);
  if (a === 'pdf') {
    b.disabled = true;
    await telecharger().catch(() => alert('Le PDF n’a pas pu être créé. Utilisez « Imprimer ».'));
    b.disabled = false;
    return;
  }
  if (a === 'close') return $('cert').remove();
  if (a === 'gen') {
    b.disabled = true;
    await certificate().catch((x) => alert('Erreur : ' + fr(x)));
    b.disabled = false;
    return;
  }
  const questions = {
    gvalid: 'Confirmer la validation de cette séance ?',
    sret: 'Supprimer ce retour ?',
    gsusp: 'Suspendre la validation de cette séance ? Les certificats qui la comptent seront annulés.',
    ref: 'Modifier le rôle de référent de cet élève ?',
    take: 'Confirmer que vous aiderez cet élève sur ce créneau ?',
    cancel: 'Annuler cette séance ?',
    code: 'Créer un code de réinitialisation ? Vérifiez que la demande vient bien de cet élève.',
    rename: 'Corriger les informations de cet élève ?',
    delete: 'Supprimer définitivement votre compte et vos certificats ?',
  };
  if (questions[a] && !confirm(questions[a])) return;
  b.disabled = true;
  if (a === 'check') {
    const r = await db.rpc('verifier_certificat', { p_numero: val('num') }),
      c = r.data?.[0];
    $('res').textContent = r.error
      ? 'Erreur : ' + fr(r.error)
      : c?.revoque_le
        ? `Certificat ANNULÉ le ${new Date(c.revoque_le).toLocaleDateString('fr-FR')} : séance annulée ou suspendue. Il n’est plus valable.`
        : c
          ? `Certificat authentique : ${c.prenom} ${c.nom} (${c.classe}), ${duree(c.minutes)} auprès de ${c.eleves} élève${c.eleves > 1 ? 's' : ''}, délivré le ${new Date(c.cree_le).toLocaleDateString('fr-FR')}.${SPECIMEN ? ' Spécimen : sans valeur officielle.' : ''}`
          : 'Aucun certificat avec ce numéro.';
    b.disabled = false;
    return;
  }
  try {
    if (a === 'in') {
      ok(await db.auth.signInWithPassword({ email: val('email'), password: $('pw').value }));
      await load();
      location.hash = 'profil';
    }
    if (a === 'reset') {
      if (!val('email') || !val('rcode')) throw Error('Saisissez votre email et le code.');
      if ($('pw').value !== $('pw2').value) throw Error('Les deux mots de passe sont différents.');
      if (
        !ok(
          await db.rpc('reinitialiser_mot_de_passe', {
            p_email: val('email'),
            p_code: val('rcode'),
            p_mdp: $('pw').value,
          }),
        )
      )
        throw Error(
          'Email ou code incorrect, ou code expiré. Demandez un nouveau code à votre référent Agora.',
        );
      msg = 'Mot de passe modifié : vous pouvez vous connecter.';
      history.pushState(null, '', '#connexion');
    }
    if (a === 'up') {
      const p = readIdentity();
      const d = ok(
        await db.auth.signUp({
          email: val('email'),
          password: $('pw').value,
          options: { data: { code: val('codeacc') } },
        }),
      );
      if (!d.session) throw Error('Compte créé : confirmez votre email puis connectez-vous.');
      ok(await db.from('profiles').insert({ id: d.user.id, ...p }));
      await load();
      location.hash = 'profil';
    }
    if (a === 'out') {
      await db.auth.signOut();
      await load();
      location.hash = 'accueil';
    }
    if (a === 'profile') {
      ok(
        await db.from('profiles').upsert({
          id: user.id,
          ...readIdentity(),
          ...(me
            ? {
                prenom: me.prenom,
                nom: me.nom,
                ...(CLASSES.includes(me.classe) ? { classe: me.classe } : {}),
              }
            : {}),
          description: val('desc'),
        }),
      );
      await load();
      msg = 'Profil enregistré.';
    }
    if (a === 'take')
      msg = ok(await db.rpc('accepter_demande', { p_id: +b.dataset.id, p_debut: b.dataset.d }))
        ? 'Binôme formé : retrouvez-le dans « Mes séances ».'
        : 'Ce créneau n’est plus disponible.';
    if (a === 'send') {
      if (!val('mat')) throw Error('Choisissez une matière.');
      ok(
        await db.from('demandes').insert({
          kind: b.dataset.k,
          matiere: val('mat'),
          lieu: val('lieu'),
          urgent: !!$('urg')?.checked,
          approfondir: !!$('deep')?.checked,
          ...readSlots(),
        }),
      );
      msg = 'Demande envoyée. Si un binôme correspond, il apparaît dans « Mes séances ».';
    }
    if (a === 'code') {
      const c = b.closest('[data-u]'),
        k = ok(await db.rpc('admin_code_reset', { p_id: c.dataset.u }));
      c.querySelector('.msg').textContent = 'Code : ' + k + ' (24 h, à remettre en main propre)';
      b.disabled = false;
      return;
    }
    if (a === 'ref') {
      ok(await db.rpc('nommer_referent', { p_id: b.closest('[data-u]').dataset.u, p_oui: !!b.dataset.v }));
      await load();
      msg = 'Rôle mis à jour.';
    }
    if (a === 'gvalid')
      msg = ok(await db.rpc('gestion_valider', { p_id: +b.dataset.id }))
        ? 'Séance mise à jour.'
        : 'Séance annulée ou pas encore terminée.';
    if (a === 'gsusp') {
      ok(await db.rpc('gestion_suspendre', { p_id: +b.dataset.id }));
      msg = 'Validation suspendue.';
    }
    if (a === 'identite') {
      if (
        !ok(
          await db.rpc('modifier_identite', {
            p_code: val('cadm'),
            p_prenom: val('p2'),
            p_nom: val('n2'),
            p_classe: val('c2'),
          }),
        )
      )
        throw Error('Code incorrect.');
      await load();
      msg = 'Informations modifiées. Vos certificats déjà délivrés ne changent pas.';
    }
    if (a === 'rename') {
      const c = b.closest('[data-u]'),
        v = (s) => c.querySelector(s).value.trim();
      msg = ok(
        await db.rpc('admin_corriger_identite', {
          p_id: c.dataset.u,
          p_prenom: v('.p'),
          p_nom: v('.n'),
          p_classe: v('.c'),
        }),
      )
        ? 'Identité corrigée.'
        : 'Aucun changement.';
      await load();
    }
    if (a === 'envoyer') {
      await envoyerRetour();
      msg = 'Merci, votre retour a bien été envoyé.';
      affichee = null; // formulaire vidé
    }
    if (a === 'sret') ok(await db.rpc('supprimer_retour', { p_id: +b.dataset.id }));
    if (a === 'del') ok(await db.from('demandes').delete().eq('id', b.dataset.id));
    if (a === 'cancel') {
      const champ = b.parentElement.querySelector('.codea');
      if (champ && !champ.value) throw Error('Saisissez le code d’annulation.');
      if (!ok(await db.rpc('annuler_seance', { p_id: +b.dataset.id, p_code: champ?.value ?? null })))
        throw Error(champ ? 'Code incorrect ou annulation non autorisée.' : 'Annulation non autorisée.');
      msg = 'Séance annulée.';
    }
    if (a === 'delete') {
      ok(await db.rpc('supprimer_mon_compte'));
      await db.auth.signOut({ scope: 'local' });
      await load();
      msg = 'Compte supprimé.';
      history.pushState(null, '', '#accueil');
    }
    if (a === 'valid')
      msg = ok(await db.rpc('valider_seance', { p_code: val('code') }))
        ? 'Votre présence est enregistrée.'
        : 'Identifiant inconnu, séance annulée, suspendue ou pas encore terminée.';
    await render();
  } catch (err) {
    let m = $('err');
    if (!m) {
      m = document.createElement('p');
      m.id = 'err';
      m.className = 'msg';
      $('app').prepend(m);
    }
    m.textContent = 'Erreur : ' + fr(err);
    scrollTo(0, 0);
  }
  b.disabled = false;
});
document.addEventListener('keydown', (e) => {
  const auth = $('app').querySelector('[data-a="up"]') ? 'up' : 'in';
  const r = $('rcode') ? 'reset' : auth;
  const a = { email: r, pw: r, pw2: 'reset', rcode: 'reset', codeacc: 'up', num: 'check', code: 'valid' }[
    e.target.id
  ];
  if (e.key === 'Enter' && a) document.querySelector(`button[data-a="${a}"]`).click();
});
addEventListener('hashchange', render);
load()
  .catch((e) => (msg = fr(e)))
  .then(render);
