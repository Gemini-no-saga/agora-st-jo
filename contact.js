// Page « Contact » et lecture des retours par l'administrateur. Utilise les outils définis dans app.js.
const TYPES = {
  bug: 'Signaler un bug',
  suggestion: 'Suggestion',
  experience: 'Retour d’expérience',
  autre: 'Autre',
};
let capture = null;

function contact() {
  capture = null;
  const types = Object.entries(TYPES)
    .map(
      ([k, n], i) =>
        `<label><input type="radio" name="type" value="${k}" ${i ? '' : 'checked'}><span>${n}</span></label>`,
    )
    .join('');
  const image = user
    ? `<div class="capture"><label class="depot" for="fichier">Ajouter une capture d’écran</label><input type="file" id="fichier" accept="image/*" hidden><button class="ghost" data-a="coller" title="Coller une image" aria-label="Coller une image">📋</button></div><div id="apercu"></div>`
    : '<p class="mute">Connectez-vous pour joindre une capture d’écran.</p>';
  return `<h1>Faire un <em>retour</em></h1><div class="box contact"><div class="types">${types}</div><input id="objet" placeholder="Objet" aria-label="Objet" maxlength="150"><textarea id="texte" rows="8" placeholder="Décrire le problème" aria-label="Description" maxlength="4000"></textarea>${image}<div class="anonyme"><label><input type="checkbox" id="anonyme" checked> Rester anonyme</label><input id="courriel" type="email" aria-label="Votre email" placeholder="Votre email" value="${esc(user?.email)}" disabled></div><p class="mute aide">Cela nous permettra de vous contacter pour obtenir plus d’informations.</p><button data-a="envoyer">Envoyer →</button></div>`;
}

// L'image est réduite et convertie en JPEG avant l'envoi
async function montrerCapture(fichier) {
  capture = null;
  if (fichier) {
    const img = await createImageBitmap(fichier),
      k = Math.min(1, 1600 / Math.max(img.width, img.height)),
      cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k);
    cv.height = Math.round(img.height * k);
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(img, 0, 0, cv.width, cv.height);
    capture = cv.toDataURL('image/jpeg', 0.8);
    if (capture.length > 1500000) capture = cv.toDataURL('image/jpeg', 0.5);
  }
  $('apercu').innerHTML = capture
    ? `<img src="${capture}" alt="Capture jointe"><button class="ghost" data-a="retirer">Retirer la capture</button>`
    : '';
  $('fichier').value = '';
}

async function collerCapture() {
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) return await montrerCapture(await item.getType(type));
    }
    alert('Aucune image dans le presse-papiers.');
  } catch (e) {
    alert('Collage impossible ici : utilisez Ctrl+V ou « Ajouter une capture d’écran ».');
  }
}

async function envoyerRetour() {
  if (!val('objet') || !val('texte')) throw Error('Indiquez un objet et une description.');
  const anonyme = $('anonyme').checked;
  if (!anonyme && !/^\S+@\S+\.\S+$/.test(val('courriel'))) throw Error('Saisissez une adresse email valide.');
  ok(
    await db.rpc('envoyer_retour', {
      p_type: document.querySelector('[name=type]:checked').value,
      p_objet: val('objet'),
      p_message: val('texte'),
      p_capture: capture,
      p_email: anonyme ? null : val('courriel'),
    }),
  );
}

const retours = (liste) =>
  `<details><summary>Retours reçus (${liste.length})</summary>${liste
    .map(
      (r) =>
        `<div class="box"><span class="tag">${esc(TYPES[r.type])}</span> <span class="mute">${date(r.cree_le)}</span><h2>${esc(r.objet)}</h2><p class="texte">${esc(r.message)}</p>${r.capture ? `<img class="jointe" src="${esc(r.capture)}" alt="Capture jointe">` : ''}<p>${r.email ? `<a class="lien" href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : 'Anonyme'}</p><button class="ghost" data-a="sret" data-id="${r.id}">Supprimer</button></div>`,
    )
    .join('')}</details>`;

document.addEventListener('change', (e) => {
  if (e.target.id === 'anonyme') $('courriel').disabled = e.target.checked;
  if (e.target.id === 'fichier' && e.target.files[0])
    montrerCapture(e.target.files[0]).catch(() => alert('Ce fichier n’est pas une image lisible.'));
});
document.addEventListener('paste', (e) => {
  const fichier = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
  if (fichier && $('fichier')) {
    e.preventDefault();
    montrerCapture(fichier);
  }
});
