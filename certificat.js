// Certificat : mise en page, ouverture et export PDF. Utilise les outils définis dans app.js.
// Date affichée sur le certificat : remplacer XX
const LANCEMENT = 'XX janvier 2027';
const mono = (f) =>
  `<svg viewBox="0 0 64 64" fill="none" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 52L27.5 14Q32 8 36.5 14L41 25M46.5 38.5L52 52" stroke="#0D1B17"/><path d="M21 43L49 18M36 18H49V31" stroke="${f}"/></svg>`;
function feuille(c, spec) {
  const h = Math.floor(c.minutes / 60),
    m = c.minutes % 60,
    jour = new Date(c.cree_le).toLocaleDateString('fr-FR');
  const duree = [h ? pl(h, 'heure') : '', m ? pl(m, 'minute') : ''].filter(Boolean).join(' et ');
  const sign = (n, r) => `<div><b>${n}</b><span>${r}</span></div>`;
  return `<div class="sheet"><div class="pg"><div class="f1"></div><div class="f2"></div><span class="tagc">AGORA · DOCUMENT VÉRIFIABLE</span><div class="in">
 <div class="co"><img src="logo.png" alt="Collège Lycée Saint-Joseph — Pour s’épanouir et s’accomplir"><span class="sep"></span>${mono('#8CE68C')}<b>AGORA ST-JO<small>Plateforme de Tutorat</small></b></div>
 <p class="lab">ATTESTATION OFFICIELLE · TUTORAT SOLIDAIRE PAR LES PAIRS</p><h3>Certificat d’engagement citoyen &amp; de tutorat.</h3><hr>
 <p class="intro">La direction du Collège Lycée Saint-Joseph et la plateforme Agora St-Jo certifient que l’élève :</p><p class="name">${esc(c.prenom)} ${esc(c.nom)} — ${esc(c.classe)}</p>
 <p class="txt">a dispensé bénévolement <b>${duree}</b> de tutorat scolaire ${!m && h === 1 ? 'certifiée' : 'certifiées'} auprès de <b>${pl(c.eleves, 'élève')}</b> au sein de l’établissement depuis le ${LANCEMENT}, contribuant ainsi activement à la réussite et à l’entraide entre pairs.</p>
 <div class="signs">${sign('Cécile Meunier', 'CHEF D’ÉTABLISSEMENT') + sign('Sébastien Coursière', 'DIRECTEUR DU LYCÉE')}</div>
 <p class="foot">${mono('#0D1B17')}Délivré le ${jour} · Identifiant unique d’authenticité : <strong>${esc(c.numero)}</strong><br>Vérifiable sur agora-st-jo.pages.dev/#verifier</p></div>${spec ? '<div class="spec">SPÉCIMEN</div>' : ''}</div></div>`;
}
const cadre = new ResizeObserver((l) =>
  l.forEach(({ target: t }) => {
    if (t.clientWidth)
      t.firstElementChild.style.transform = `scale(${t.clientWidth / t.firstElementChild.offsetWidth})`;
  }),
);
const ajuster = () => document.querySelectorAll('.sheet').forEach((x) => cadre.observe(x));
new MutationObserver(ajuster).observe(document.body, { childList: true, subtree: true });
const EXEMPLE = {
  prenom: 'Camille',
  nom: 'Exemple',
  classe: 'Terminale A',
  minutes: 720,
  eleves: 4,
  numero: 'AGORA-000000',
  cree_le: '2027-01-04',
};
async function certificate() {
  const c = ok(await db.rpc('creer_certificat'));
  if (!c?.numero)
    throw Error('Aucune heure validée : le certificat sera disponible après votre première séance.');
  const el = document.createElement('div');
  el.id = 'cert';
  el.innerHTML =
    `<button data-a="pdf">Télécharger en PDF</button><button data-a="print">Imprimer</button><button class="ghost" data-a="close">Fermer</button>` +
    feuille(c, SPECIMEN);
  document.body.append(el);
}
// PDF : on recopie le certificat affiché sur un canvas, puis on l'enferme dans une page A4
async function telecharger() {
  const src = document.querySelector('#cert .pg'),
    pg = src.cloneNode(true);
  const hote = document.createElement('div');
  hote.style.cssText = 'position:fixed;left:-10000px;top:0';
  pg.style.transform = 'none';
  hote.append(pg);
  $('cert').append(hote);
  try {
    await document.fonts.ready;
    const o = pg.getBoundingClientRect(),
      K = 3,
      cv = document.createElement('canvas');
    cv.width = Math.round(o.width * K);
    cv.height = Math.round(o.height * K);
    const g = cv.getContext('2d');
    g.scale(K, K);
    const boite = (e) => {
      const r = e.getBoundingClientRect();
      return [r.left - o.left, r.top - o.top, r.width, r.height];
    };
    const image = (u) =>
      new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = u;
      });
    const police = (s) => {
      g.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      g.fillStyle = s.color;
    };
    async function dessiner(e) {
      const s = getComputedStyle(e),
        [x, y, w, h] = boite(e);
      if (e.classList.contains('spec')) {
        g.save();
        police(s);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.translate(e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2);
        g.rotate((-20 * Math.PI) / 180);
        g.fillText(e.textContent, 0, 0);
        g.restore();
        return;
      }
      if (e.tagName === 'IMG') {
        await e.decode();
        g.save();
        g.globalCompositeOperation = 'multiply';
        g.drawImage(e, x, y, w, h);
        g.restore();
        return;
      }
      if (e.tagName.toLowerCase() === 'svg') {
        const c = e.cloneNode(true);
        c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        c.setAttribute('width', w * K);
        c.setAttribute('height', h * K);
        c.removeAttribute('style');
        const i = await image(
          'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c)),
        );
        g.save();
        g.globalAlpha = +s.opacity;
        g.drawImage(i, x, y, w, h);
        g.restore();
        return;
      }
      const rayon = parseFloat(s.borderTopLeftRadius) || 0,
        trace = () => {
          g.beginPath();
          g.roundRect ? g.roundRect(x, y, w, h, rayon) : g.rect(x, y, w, h);
        };
      if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        g.fillStyle = s.backgroundColor;
        trace();
        g.fill();
      }
      const bords = ['Top', 'Right', 'Bottom', 'Left'].map((c) => [
        parseFloat(s['border' + c + 'Width']) || 0,
        s['border' + c + 'Color'],
      ]);
      if (bords.every((b) => b[0])) {
        g.lineWidth = bords[0][0];
        g.strokeStyle = bords[0][1];
        trace();
        g.stroke();
      } else
        bords.forEach(([t, c], n) => {
          if (t) {
            g.fillStyle = c;
            g.fillRect(n === 1 ? x + w - t : x, n === 2 ? y + h - t : y, n % 2 ? t : w, n % 2 ? h : t);
          }
        });
      for (const n of e.childNodes) {
        if (n.nodeType === 1) {
          await dessiner(n);
          continue;
        }
        if (n.nodeType !== 3) continue;
        police(s);
        g.textAlign = 'left';
        g.textBaseline = 'alphabetic';
        const m = g.measureText('Mg'),
          asc = m.fontBoundingBoxAscent,
          desc = m.fontBoundingBoxDescent;
        const r = document.createRange();
        let i = 0;
        for (const car of n.textContent) {
          r.setStart(n, i);
          r.setEnd(n, (i += car.length));
          const b = r.getClientRects()[0];
          if (b && car.trim()) g.fillText(car, b.left - o.left, b.top - o.top + (b.height + asc - desc) / 2);
        }
      }
    }
    g.fillStyle = '#F7F7F5';
    g.fillRect(0, 0, o.width, o.height);
    await dessiner(pg);
    const jpg = atob(cv.toDataURL('image/jpeg', 0.95).split(',')[1]);
    const flux = 'q 841.89 0 0 595.28 0 0 cm /I Do Q';
    const objets = [
      '<</Type/Catalog/Pages 2 0 R>>',
      '<</Type/Pages/Kids[3 0 R]/Count 1>>',
      '<</Type/Page/Parent 2 0 R/MediaBox[0 0 841.89 595.28]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>',
      `<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n${jpg}\nendstream`,
      `<</Length ${flux.length}>>\nstream\n${flux}\nendstream`,
    ];
    let pdf = '%PDF-1.4\n';
    const pos = objets.map((t, i) => {
      const p = pdf.length;
      pdf += `${i + 1} 0 obj\n${t}\nendobj\n`;
      return p;
    });
    const xref = pdf.length;
    pdf += `xref\n0 6\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([Uint8Array.from(pdf, (c) => c.charCodeAt(0))], { type: 'application/pdf' }),
    );
    a.download = 'certificat-agora.pdf';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } finally {
    hote.remove();
  }
}
