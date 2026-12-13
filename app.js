/* Vestiaire — garde-robe perso
   Données : IndexedDB sur l'appareil + synchro dans un dépôt GitHub privé.
   IA : Gemini (clé stockée sur l'appareil / dans le dépôt privé, jamais dans ce code). */
'use strict';

/* ---------- constantes ---------- */
const CATS = [
  {k:'Haut', e:'👕'}, {k:'Bas', e:'👖'}, {k:'Veste', e:'🧥'},
  {k:'Chaussures', e:'👟'}, {k:'Accessoire', e:'🧢'}, {k:'Tenue', e:'🥋'}
];
const IC = d => `<svg class="ico" viewBox="0 0 24 24">${d}</svg>`;
const ICONS = {
  Haut: IC('<path d="M8 3l4 2 4-2 5 3-2 5h-3v10H8V11H5L3 6z"/>'),
  Bas: IC('<path d="M7 3h10l1 18h-4l-2-11-2 11H6z"/>'),
  Veste: IC('<path d="M8 3l4 3 4-3 5 4v14h-5v-9h-8v9H3V7z"/><path d="M12 6v15"/>'),
  Chaussures: IC('<path d="M3 15c0-3 1-6 2-8l4 2c1 1 3 2 6 2.5 3 .5 6 1.5 6 4v1.5H3z"/><path d="M3 17.5h18"/>'),
  Accessoire: IC('<path d="M4 15a8 8 0 0 1 16 0z"/><path d="M2 15h20"/>'),
  Tenue: IC('<path d="M9 3h6l1 4-2 2v12h-4V9L8 7z"/>'),
  back: IC('<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>'),
  label: IC('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>'),
  hanger: IC('<path d="M12 6a2 2 0 1 1 2-2"/><path d="M12 6v1.5L3 14a1.5 1.5 0 0 0 .9 2.7h16.2A1.5 1.5 0 0 0 21 14l-9-6.5"/>'),
  plus: IC('<path d="M12 5v14M5 12h14"/>'),
  camera: IC('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  send: IC('<path d="M5 12h14M13 6l6 6-6 6"/>')
};
const CAT_EMOJI = Object.fromEntries(CATS.map(c => [c.k, ICONS[c.k]]));
const SEASONS = ['Printemps', 'Été', 'Automne', 'Hiver'];
const FITS = ['Slim', 'Regular', 'Droit', 'Oversize', 'Boxy', 'Large', 'Cropped', 'Ajusté'];
const SLOTS = {front: 'Face', back: 'Dos', label: 'Étiquette', detail: 'Détail', detail2: 'Détail 2'};
const MORPHOS = ['Fin', 'Athlétique', 'Musclé', 'Moyen', 'Fort'];
const STYLE_TAGS = ['Streetwear', 'Casual', 'Chic', 'Old money', 'Sport', 'Techwear', 'Minimal', 'Vintage', 'Workwear'];
const OCCASIONS = ['Cours', 'Week-end', 'Soirée', 'Date', 'Sport', 'Pro / entretien', 'Cérémonie'];
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const TABS = {
  wardrobe: ['Garde-robe', 'Ta collection'],
  outfits: ['Tenues', 'Du jour'],
  stylist: ['Styliste', 'Conseils perso'],
  recos: ['Shopping', 'Envies & recos'],
  mail: ['Mails', 'Boîte de réception']
};
const DEFAULT_SETTINGS = {
  geminiKey: '', googleClientId: '', ghToken: '', ghOwner: 'thomasdossantos20-coder', ghRepo: 'garde-robe-data',
  place: 'La Défense', lat: 48.892, lon: 2.236, srcBrand: true, srcZalando: true, srcVinted: true, syncKeys: true, cutout: true
};

/* ---------- utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => Date.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arr = v => Array.isArray(v) ? v : (v ? String(v).split(/[,/]/).map(s => s.trim()).filter(Boolean) : []);
const daysAgo = ts => ts ? Math.floor((now() - ts) / 864e5) : null;

function toast(msg, ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

/* ---------- IndexedDB (clé/valeur) ---------- */
const idb = (() => {
  let dbp;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('vestiaire', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('kv', mode);
      const req = fn(t.objectStore('kv'));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    get: k => tx('readonly', s => s.get(k)),
    set: (k, v) => tx('readwrite', s => s.put(v, k)),
    del: k => tx('readwrite', s => s.delete(k)),
  };
})();

/* ---------- réglages ---------- */
let S = loadSettings();
function loadSettings() {
  try { return {...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('vs_settings') || '{}')}; }
  catch { return {...DEFAULT_SETTINGS}; }
}
function saveSettings() {
  try { localStorage.setItem('vs_settings', JSON.stringify(S)); } catch {}
}

/* ---------- état ---------- */
let state = {items: [], outfits: [], wish: [], trips: [], plan: null, tomb: {}, gmailSeen: [], config: null, updatedAt: 0};
const imgCache = new Map(); // id -> dataURL
const ui = {tab: 'wardrobe', cat: 'Tous', q: '', anchor: null, occasion: 'Cours', context: '',
  outfitsResult: null, recos: null, mail: {}, busy: {}};
try { ui.recos = JSON.parse(localStorage.getItem('vs_recos') || 'null'); } catch {}

async function loadState() {
  const s = await idb.get('state').catch(() => null);
  if (s) state = {...state, ...s};
  localRev = (await idb.get('revs').catch(() => null)) || {};
}
let saveTimer;
async function saveState({sync = true} = {}) {
  state.updatedAt = now();
  await idb.set('state', state);
  if (sync) { clearTimeout(saveTimer); saveTimer = setTimeout(() => syncNow(), 3500); }
}
async function getImg(id) {
  if (imgCache.has(id)) return imgCache.get(id);
  const v = await idb.get('img:' + id).catch(() => null);
  if (v) imgCache.set(id, v);
  return v || null;
}
async function setImg(id, dataUrl) {
  imgCache.set(id, dataUrl);
  await idb.set('img:' + id, dataUrl);
}
const itemById = id => state.items.find(i => i.id === id);
const slotKey = (id, slot) => slot === 'front' ? id : `${id}:${slot}`;
let localRev = {};
async function setPhoto(it, slot, dataUrl) {
  const key = slotKey(it.id, slot), t = now();
  await setImg(key, dataUrl);
  it.rev = {...(it.rev || {}), [slot]: t};
  localRev[key] = t; await idb.set('revs', localRev);
  if (slot === 'front') { it.hasImg = true; delete it.imgUrl; }
  it.updatedAt = t;
}

/* ---------- images ---------- */
function fileToImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error("Impossible de lire l'image"));
    im.src = url;
  });
}
function scaled(img, max) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function crop(src, box, pad = 0.04, max = 700) {
  let [y0, x0, y1, x1] = (box || [0, 0, 1000, 1000]).map(Number);
  if (![y0, x0, y1, x1].every(Number.isFinite) || y1 <= y0 || x1 <= x0) [y0, x0, y1, x1] = [0, 0, 1000, 1000];
  const W = src.width, H = src.height;
  let px = (x1 - x0) * pad, py = (y1 - y0) * pad;
  const sx = Math.max(0, (x0 - px) / 1000 * W), sy = Math.max(0, (y0 - py) / 1000 * H);
  const ex = Math.min(W, (x1 + px) / 1000 * W), ey = Math.min(H, (y1 + py) / 1000 * H);
  const cw = ex - sx, ch = ey - sy;
  const s = Math.min(1, max / Math.max(cw, ch));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(cw * s)); c.height = Math.max(1, Math.round(ch * s));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, sx, sy, cw, ch, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
async function urlToDataUrl(url) {
  try {
    const r = await fetch(url, {mode: 'cors'});
    if (!r.ok) return null;
    const b = await r.blob();
    const im = await createImageBitmap(b);
    const c = scaled(im, 700);
    return c.toDataURL('image/jpeg', 0.82);
  } catch { return null; }
}

/* ---------- Gemini ---------- */
function parseJSON(t) {
  t = String(t || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error('Réponse IA illisible');
}
async function gemini(parts, {json = true, temperature = 0.4, tools} = {}) {
  if (!S.geminiKey) throw new Error('Ajoute ta clé Gemini dans les réglages ⚙️');
  let lastErr;
  for (const model of MODELS) {
    let r;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'x-goog-api-key': S.geminiKey},
        body: JSON.stringify({
          contents: [{role: 'user', parts}], ...(tools ? {tools} : {}),
          generationConfig: {temperature, ...(json && !tools ? {responseMimeType: 'application/json'} : {})}
        })
      });
    } catch (e) { lastErr = new Error('Réseau indisponible'); continue; }
    if ([404, 429, 500, 502, 503, 504].includes(r.status)) {
      lastErr = new Error(r.status === 429 ? 'Quota Gemini atteint, réessaie plus tard' : `Gemini ${r.status} (${model})`);
      continue;
    }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d?.error?.message || `Erreur Gemini ${r.status}`);
    const text = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    if (!text) { lastErr = new Error('Réponse vide'); continue; }
    return json ? parseJSON(text) : text;
  }
  throw lastErr || new Error('Gemini indisponible');
}
const imgPart = dataUrl => ({inline_data: {mime_type: 'image/jpeg', data: dataUrl.split(',')[1]}});

function wardrobeBrief() {
  return state.items.map(i => ({
    id: i.id, n: i.name, c: i.cat, s: i.sub || undefined, col: (i.colors || []).join('/'),
    b: i.brand || undefined, m: i.model || undefined, fit: i.fit || undefined,
    pat: i.pattern || undefined, dos: i.backNote || (i.rev?.back ? undefined : 'uni'), det: i.detailNote || undefined, st: (i.styles || []).join(',') || undefined,
    sea: (i.seasons || []).join(',') || undefined, w: i.worn || 0,
    lw: i.lastWorn ? daysAgo(i.lastWorn) : undefined
  }));
}
function normItem(o) {
  const cat = CATS.find(c => c.k.toLowerCase() === String(o.cat || o.c || '').toLowerCase())?.k || 'Haut';
  return {
    name: String(o.name || o.n || 'Pièce').slice(0, 60), cat, sub: o.sub || '',
    colors: arr(o.colors), brand: o.brand || '', material: o.material || '',
    seasons: arr(o.seasons).filter(s => SEASONS.includes(s)), styles: arr(o.styles),
    model: o.model || '', colorway: o.colorway || '', fit: FITS.find(f => f.toLowerCase() === String(o.fit || '').toLowerCase()) || '',
    pattern: o.pattern || ''
  };
}
const ITEM_SCHEMA = `name (court, ex "Hoodie gris chiné"), model (modèle exact si reconnaissable, surtout pour les sneakers : ex "Nike Air Force 1 '07", "New Balance 550", "Jordan 1 Mid", sinon ""), colorway (nom du coloris si connu, sinon ""), fit (coupe parmi ${FITS.join(', ')}, ou "" pour chaussures/accessoires), pattern (motif ou imprimé visible, sinon "uni"), cat (une valeur parmi ${CATS.map(c => c.k).join(', ')}), sub (sous-type ex "jean slim"), colors (liste), brand (seulement si logo ou étiquette lisible, sinon ""), material, seasons (parmi ${SEASONS.join(', ')}), styles (ex streetwear, casual, chic, sport, techwear, minimal)`;

function profileBrief() {
  const p = state.profile || {};
  const bits = [
    `${p.name || 'L\'utilisateur'} (${p.gender || 'homme'}${p.age ? ', ' + p.age + ' ans' : ''})`,
    p.height && `taille ${p.height} cm`, p.morpho && `morphologie ${p.morpho}`,
    (p.sizeTop || p.sizeBottom || p.shoe) && `tailles : haut ${p.sizeTop || '?'}, bas ${p.sizeBottom || '?'}, pointure ${p.shoe || '?'}`,
    p.fits?.length && `coupes préférées : ${p.fits.join(', ')}`, p.styles?.length && `styles : ${p.styles.join(', ')}`,
    p.likeColors && `couleurs aimées : ${p.likeColors}`, p.avoid && `à éviter : ${p.avoid}`,
    p.budget && `budget par pièce : ${p.budget}`, p.lifestyle && `quotidien : ${p.lifestyle}`
  ].filter(Boolean);
  return 'Profil : ' + bits.join(' ; ') + '.';
}

/* ---------- météo (Open-Meteo, gratuit) ---------- */
let weather = null;
async function loadWeather(force) {
  if (weather && !force && now() - weather.at < 30 * 60e3) return weather;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${S.lat}&longitude=${S.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FParis&forecast_days=1`;
    const d = await (await fetch(u)).json();
    weather = {at: now(), t: Math.round(d.current.temperature_2m), code: d.current.weather_code,
      max: Math.round(d.daily.temperature_2m_max[0]), min: Math.round(d.daily.temperature_2m_min[0]),
      rain: d.daily.precipitation_probability_max[0]};
  } catch { weather = null; }
  return weather;
}
function wIcon(c) {
  if (c == null) return '🌡️';
  if (c === 0) return '☀️'; if (c <= 3) return '⛅'; if (c <= 48) return '🌫️';
  if (c <= 67) return '🌧️'; if (c <= 77) return '❄️'; if (c <= 82) return '🌦️'; return '⛈️';
}

/* ---------- sheet (fenêtre du bas) ---------- */
function openSheet(html) {
  closeSheet(true);
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet"><button class="icon-btn x" data-close>✕</button>${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) closeSheet(); });
  $('#sheetRoot').appendChild(bg);
  return bg.querySelector('.sheet');
}
function closeSheet(instant) {
  const bg = $('#sheetRoot .sheet-bg:not(.closing)');
  if (!bg) return;
  if (instant === true) { $('#sheetRoot').innerHTML = ''; return; }
  bg.classList.add('closing');
  setTimeout(() => bg.remove(), 260);
}

/* ---------- rendu ---------- */
function setTab(t) {
  ui.tab = t;
  $$('nav.tabs button').forEach((b, k) => { b.classList.toggle('on', b.dataset.tab === t); if (b.dataset.tab === t) $('nav.tabs').style.setProperty('--idx', k); });
  $('#title').textContent = TABS[t][0];
  $('#subtitle').textContent = TABS[t][1];
  $('#fab').hidden = t !== 'wardrobe';
  render();
  window.scrollTo(0, 0);
}
function render() {
  const m = $('#main');
  m.innerHTML = `<div class="view">${({wardrobe: vWardrobe, outfits: vOutfits, stylist: vStylist, recos: vShop, mail: vMail})[ui.tab]()}</div>`;
  $('#composer')?.remove();
  if (ui.tab === 'stylist') mountComposer();
  hydrateImages(m);
  if (ui.tab === 'outfits') paintWeather();
}
async function hydrateImages(root) {
  for (const el of $$('[data-img]', root)) {
    const it = anyById(el.dataset.img);
    const src = (it?.officialImg && !it.officialLocal ? it.officialImg : null) || (await getImg(el.dataset.img)) || it?.imgUrl;
    if (src) { el.classList.toggle('official', !!(it?.officialImg && src === it.officialImg)); el.style.backgroundImage = `url("${src}")`; el.querySelectorAll('svg').forEach(x => x.remove()); if (!el.querySelector('.lbl')) el.textContent = ''; }
  }
}
const thumb = (it, cls = 'ph') => `<div class="${cls}" data-img="${it.id}">${CAT_EMOJI[it.cat] || '👕'}</div>`;

/* ---- Garde-robe ---- */
function vWardrobe() {
  const items = state.items;
  if (!items.length) return `
    <div class="empty"><div class="big">${ICONS.hanger}</div>
      <h2>Ta garde-robe est vide</h2>
      <p>Étale 4 ou 5 pièces côté face sur ton lit (ou tes sneakers de profil), une seule photo. L'IA crée une fiche par pièce. Dos et étiquette s'ajoutent ensuite dans chaque fiche.</p>
      <button class="btn" data-act="add">${ICONS.camera} Ajouter mes premières pièces</button>
      <p class="muted" style="margin-top:14px">Tu as déjà acheté en ligne ? Onglet Mails → Importer mes achats.</p>
      ${!S.geminiKey ? '<p class="muted">Commence par ta clé Gemini dans ⚙️.</p>' : ''}
    </div>`;
  const brands = new Set(items.map(i => i.brand).filter(Boolean));
  const never = items.filter(i => !i.worn).length;
  const counts = items.reduce((m, i) => (m[i.cat] = (m[i.cat] || 0) + 1, m), {});
  const favs = items.filter(i => i.fav).length;
  const todo = items.filter(needsInfo).length;
  const cats = [['Tous', items.length], ...(favs ? [['★', favs]] : []), ...CATS.filter(c => counts[c.k]).map(c => [c.k, counts[c.k]])];
  if (ui.cat !== 'todo' && !cats.some(([c]) => c === ui.cat)) ui.cat = 'Tous';
  return `
    <button class="summary" data-act="stats">
      <span><b>${items.length}</b> pièces</span><i></i><span><b>${brands.size}</b> marques</span><i></i><span><b>${never}</b> jamais portées</span>
      <em>Statistiques →</em>
    </button>
    ${todo ? `<button class="todo-bar" data-cat-todo="1"><span class="dot"></span>${ui.cat === 'todo' ? 'Afficher toutes les pièces' : `${todo} pièce${todo > 1 ? 's' : ''} à compléter (taille, photo officielle…)`}</button>` : ''}
    <div class="toolbar">
      <input class="i" id="q" placeholder="Chercher une pièce, une marque, une couleur…" value="${esc(ui.q)}">
      <div class="chips">${cats.map(([c, n]) => `<button class="chip ${ui.cat === c ? 'on' : ''}" data-cat="${c}">${c === '★' ? '★ Favoris' : c}<span class="cnt">${n}</span></button>`).join('')}</div>
    </div>
    <div id="grid">${gridHTML()}</div>`;
}
function needsInfo(i) { return (!i.size && i.cat !== 'Accessoire') || !(i.officialImg || i.cut); }
function gridHTML() {
  const q = ui.q.toLowerCase();
  const list = state.items
    .filter(i => ui.cat === 'Tous' || (ui.cat === '★' ? i.fav : ui.cat === 'todo' ? needsInfo(i) : i.cat === ui.cat))
    .filter(i => !q || [i.name, i.brand, i.sub, i.model, ...(i.colors || []), ...(i.styles || [])].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (!list.length) return '<p class="empty">Rien ici.</p>';
  return `<div class="items">${list.map((i, k) => `<div class="item tilt" style="--i:${Math.min(k, 16)}" data-item="${i.id}">${thumb(i)}
      ${i.fav ? '<span class="fav">★</span>' : ''}${needsInfo(i) ? '<span class="flag" title="À compléter"></span>' : ''}
      <div class="nm"><small class="br">${esc(i.brand || i.cat)}</small><span class="t">${esc(i.name.replace(new RegExp('^' + (i.brand || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i'), ''))}</span>
      <small class="mt">${esc([i.size && (i.cat === 'Chaussures' ? 'Pointure ' : 'Taille ') + i.size, i.worn ? i.worn + '× portée' : ''].filter(Boolean).join(' · '))}</small></div></div>`).join('')}
    ${ui.cat === 'Tous' && !q ? `<button class="item add-tile" data-act="add"><div class="ph">${ICONS.plus}<span>Ajouter des pièces</span></div></button>` : ''}</div>`;
}

/* ---- Tenues ---- */
function vOutfits() {
  const anchor = ui.anchor && itemById(ui.anchor);
  const res = ui.outfitsResult;
  const saved = state.outfits.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return `
    <div class="weather" id="weather"><span class="t">…</span><span class="muted">Météo ${esc(S.place)}</span></div>
    <div class="card">
      <h2>Nouvelle tenue</h2>
      <div class="chips">${OCCASIONS.map(o => `<button class="chip ${ui.occasion === o ? 'on' : ''}" data-occ="${o}">${o}</button>`).join('')}</div>
      ${anchor ? `<div class="row" style="margin:4px 0 8px"><span class="badge o">Avec : ${esc(anchor.name)}</span><button class="btn ghost sm" data-act="clear-anchor">✕</button></div>` : '<p class="muted" style="margin:0 0 8px">Astuce : ouvre une pièce dans la garde-robe → « Créer une tenue avec ».</p>'}
      <input class="i" id="ctx" placeholder="Précision (optionnel) : dîner chic, il pleut, look tout noir…" value="${esc(ui.context)}">
      <button class="btn wide" style="margin-top:10px" data-act="gen-outfits" ${state.items.length < 3 ? 'disabled' : ''}>Composer 3 tenues</button>
      ${state.items.length < 3 ? '<p class="muted">Ajoute au moins 3 pièces.</p>' : ''}
    </div>
    ${ui.busy.outfits ? '<div class="loader">Le styliste réfléchit…</div>' : ''}
    ${res ? res.map((o, k) => outfitCard(o, k, false)).join('') : ''}
    ${plannerHTML()}
    ${saved.length ? `<h2 style="font-size:30px;margin-top:26px">Tenues sauvegardées</h2>${saved.map((o, k) => outfitCard(o, k, true)).join('')}` : ''}`;
}
function outfitCard(o, k, saved) {
  const its = (o.itemIds || []).map(itemById).filter(Boolean);
  return `<div class="outfit">
    <h3>${esc(o.title)}</h3>
    <div class="collage">${its.map(i => `<div class="pc">${thumb(i, '')}<small>${esc(i.name)}</small></div>`).join('')}</div>
    <div class="why">${esc(o.why)}</div>
    ${o.tip ? `<div class="tip">${esc(o.tip)}</div>` : ''}
    ${o.missing ? `<div class="tip">Il manque : ${esc(o.missing)}</div>` : ''}
    ${wishNote(wishById(o.wishId))}
    ${o.wornDates?.length ? `<p class="muted">Portée ${o.wornDates.length}× · dernière fois il y a ${daysAgo(o.wornDates.at(-1))} j</p>` : ''}
    <div class="row" style="margin-top:10px">
      ${saved ? `<button class="btn sm" data-act="wear-outfit" data-id="${o.id}">Portée aujourd'hui</button>
                 <button class="btn ghost sm" data-act="share-outfit" data-id="${o.id}">Partager</button>
                 <button class="btn ghost sm" data-act="del-outfit" data-id="${o.id}">Supprimer</button>`
              : `<button class="btn sm" data-act="save-outfit" data-k="${k}">Sauvegarder</button>
                 <button class="btn ghost sm" data-act="wear-new" data-k="${k}">Je la porte</button>
                 <button class="btn ghost sm" data-act="share-outfit" data-k="${k}">Partager</button>`}
    </div></div>`;
}
async function paintWeather() {
  const w = await loadWeather();
  const el = $('#weather'); if (!el) return;
  el.innerHTML = w
    ? `<span style="font-size:28px">${wIcon(w.code)}</span><span class="t">${w.t}°</span><span class="muted">${esc(S.place)} · ${w.min}° / ${w.max}° · pluie ${w.rain ?? 0}%</span>`
    : `<span class="muted">Météo indisponible</span>`;
}
async function genOutfits() {
  ui.context = $('#ctx')?.value || '';
  ui.busy.outfits = true; ui.outfitsResult = null; render();
  try {
    const w = await loadWeather();
    const prompt = `Tu es son styliste perso. ${profileBrief()} Compose 3 tenues différentes avec SA garde-robe, adaptées à sa morphologie et à ses coupes préférées.
Garde-robe (JSON, w = nb de fois portée, lw = portée il y a N jours) :
${JSON.stringify(wardrobeBrief())}
Sa liste d'envies (pièces vues qu'il veut acheter, ago = ajoutée il y a N jours) : ${JSON.stringify(wishBrief())}
Occasion : ${ui.occasion}
${ui.context ? 'Précision : ' + ui.context : ''}
Météo du jour : ${w ? `${w.min}° à ${w.max}°C, actuel ${w.t}°C, risque de pluie ${w.rain}%` : 'inconnue'}
${ui.anchor ? 'Pièce imposée dans chaque tenue : id ' + ui.anchor : ''}
Règles :
- Utilise UNIQUEMENT des id présents dans la liste.
- Une tenue = un haut + un bas (ou une pièce "Tenue"), plus chaussures et veste si disponibles et utiles avec la météo.
- Couleurs et styles cohérents. Tiens compte des couleurs du dos (dos) et des détails (det, ex broderie, poche) pour créer des rappels de couleur entre les pièces. Une pièce sans photo du dos a un dos uni.
- Évite de reposer des pièces portées il y a moins de 3 jours. Fais sortir les pièces peu portées.
- Si une pièce absente rendrait la tenue nettement meilleure, nomme-la dans "missing" (sinon ""). Si une pièce de sa liste d'envies fait l'affaire, mets son id dans "wishId" et nomme-la dans "missing".
- Ton direct, phrases courtes, en français. Pas de superlatifs creux.
Réponds en JSON : {"outfits":[{"title":"nom court","itemIds":["id"],"why":"1-2 phrases","tip":"conseil de portée (rentrer, retrousser, accessoire)","missing":"","wishId":""}]}`;
    const d = await gemini([{text: prompt}], {temperature: 0.8});
    ui.outfitsResult = (d.outfits || []).map(o => ({...o, itemIds: (o.itemIds || []).filter(itemById), wishId: wishById(o.wishId) ? o.wishId : ''})).filter(o => o.itemIds.length);
    if (!ui.outfitsResult.length) toast("L'IA n'a rien proposé de valable, réessaie");
  } catch (e) { toast(e.message, 4000); }
  ui.busy.outfits = false; render();
}
function markWorn(ids) {
  const t = now();
  ids.forEach(id => { const it = itemById(id); if (it) { it.worn = (it.worn || 0) + 1; it.lastWorn = t; it.updatedAt = t; } });
}

/* ---- Styliste (chat + fit check) ---- */
try { ui.chat = JSON.parse(localStorage.getItem('vs_chat') || '[]'); } catch { ui.chat = []; }
ui.chatImg = null;
const QUICK = [
  ['Note ma tenue', 'photo', 'Note ma tenue sur 10 et dis-moi quoi changer avec mes pièces.'],
  ['Je l\'achète ?', 'photo', 'Je pense acheter cette pièce. Elle complète ma garde-robe ou c\'est un doublon ?'],
  ['Coupes pour ma morpho', '', 'Quelles coupes me vont le mieux vu ma morphologie, et lesquelles éviter ?'],
  ['Mes sneakers', '', 'Avec quoi porter chacune de mes paires de sneakers ?'],
];
function vStylist() {
  return `
    ${!state.profile ? `<div class="card"><h2>Ton profil d'abord</h2><p class="muted" style="margin-top:0">Morpho, tailles, coupes préférées : 1 minute, et toutes les tenues et recos en tiennent compte.</p><button class="btn wide" data-act="profile">Remplir mon profil</button></div>` : ''}
    ${!ui.chat.length ? `<div class="card"><h2>Ton styliste</h2><p class="muted" style="margin-top:0">Pose une question, envoie une photo de ta tenue pour une note, ou une pièce vue en magasin pour savoir si elle va avec ce que tu as.</p>
      <div class="q-chips">${QUICK.map((q, k) => `<button class="chip" data-quick="${k}">${q[0]}</button>`).join('')}</div></div>` : `
      <div class="row" style="justify-content:space-between"><div class="q-chips">${QUICK.slice(0, 2).map((q, k) => `<button class="chip" data-quick="${k}">${q[0]}</button>`).join('')}</div><button class="btn ghost sm" data-act="clear-chat">Effacer</button></div>`}
    <div class="chat">${ui.chat.map(m => `<div class="msg ${m.r}">${m.img ? `<img src="${m.img}" alt="">` : ''}${esc(m.t)}</div>`).join('')}
      ${ui.busy.chat ? '<div class="loader">Le styliste regarde…</div>' : ''}</div>`;
}
function mountComposer() {
  const c = document.createElement('div');
  c.className = 'composer'; c.id = 'composer';
  c.innerHTML = `<label class="icon-btn">${ICONS.camera}<input type="file" accept="image/*" id="chatFile" hidden></label>
    ${ui.chatImg ? `<img class="thumb" src="${ui.chatImg}" alt="">` : ''}
    <input class="i" id="chatIn" placeholder="${ui.chatImg ? 'Ajoute une question (optionnel)' : 'Demande au styliste…'}" value="${esc(ui.chatDraft || '')}">
    <button class="btn sm" id="chatSend">${ICONS.send}</button>`;
  document.body.appendChild(c);
  $('#chatFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    ui.chatDraft = $('#chatIn').value;
    ui.chatImg = scaled(await fileToImage(f), 900).toDataURL('image/jpeg', 0.82); render(); $('#chatIn')?.focus();
  };
  const send = () => { const t = $('#chatIn').value.trim(); if (!t && !ui.chatImg) return; ui.chatDraft = ''; sendChat(t); };
  $('#chatSend').onclick = send;
  $('#chatIn').onkeydown = e => { if (e.key === 'Enter') send(); };
  if (ui.chat.length) setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 50);
}
async function sendChat(text) {
  const img = ui.chatImg; ui.chatImg = null;
  const small = img ? scaled(await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = img; }), 360).toDataURL('image/jpeg', 0.7) : null;
  ui.chat.push({r: 'me', t: text || (img ? 'Qu\'en penses-tu ?' : ''), img: small});
  ui.busy.chat = true; render();
  try {
    const hist = ui.chat.slice(-9, -1).map(m => `${m.r === 'me' ? 'MOI' : 'TOI'}: ${m.t}`).join('\n');
    const prompt = `Tu es son styliste perso, franc et précis, jamais flatteur. ${profileBrief()}
Sa garde-robe (JSON, m = modèle, fit = coupe, pat = motif face/dos) : ${JSON.stringify(wardrobeBrief())}
Sa liste d'envies (pièces qu'il veut acheter, ago = ajoutée il y a N jours) : ${JSON.stringify(wishBrief())}
Si une de ses envies répond à sa question ou compléterait la tenue, rappelle-la-lui en premier (par son nom), même ajoutée il y a longtemps.
Règles : réponds en français, 120 mots max, phrases courtes. Cite ses pièces par leur nom quand tu proposes des associations. Si la photo montre une tenue portée : note sur 10 (coupe et proportions, couleurs, adéquation à sa morpho), puis 2 changements concrets avec SES pièces. Si la photo montre une pièce à acheter : dis si elle fait doublon, avec combien de ses pièces elle s'associe, et ton verdict (oui / non / seulement si). Pas de markdown, pas d'astérisques.
${hist ? 'Conversation récente :\n' + hist : ''}
MOI: ${text || 'Qu\'en penses-tu ?'}`;
    const parts = img ? [imgPart(img), {text: prompt}] : [{text: prompt}];
    const r = await gemini(parts, {json: false, temperature: 0.6});
    ui.chat.push({r: 'ai', t: r.replace(/\*\*?/g, '').trim()});
  } catch (e) { ui.chat.push({r: 'ai', t: '⚠️ ' + e.message}); }
  ui.busy.chat = false;
  try { localStorage.setItem('vs_chat', JSON.stringify(ui.chat.slice(-40))); } catch { ui.chat = ui.chat.slice(-10); }
  render();
}

/* ---- Profil de style ---- */
function openProfile(first) {
  const p = state.profile || {};
  const chipsHTML = (list, sel, attr) => list.map(x => `<button class="chip ${(sel || []).includes(x) ? 'on' : ''}" data-${attr}="${x}">${x}</button>`).join('');
  const sh = openSheet(`
    <h2>${first ? 'Ton profil (1 min)' : 'Profil de style'}</h2>
    <p class="muted" style="margin-top:0">L'IA s'en sert pour chaque tenue, reco et note. Tout est modifiable plus tard dans ⚙️.</p>
    <div class="grid2">
      <div><label class="f">Prénom</label><input class="i" id="p_name" value="${esc(p.name || '')}"></div>
      <div><label class="f">Genre</label><select class="i" id="p_gender">${['homme', 'femme'].map(g => `<option ${p.gender === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
      <div><label class="f">Âge</label><input class="i" id="p_age" inputmode="numeric" value="${esc(p.age || '')}"></div>
      <div><label class="f">Taille (cm)</label><input class="i" id="p_height" inputmode="numeric" value="${esc(p.height || '')}"></div>
    </div>
    <label class="f">Morphologie</label><div class="chips">${chipsHTML(MORPHOS, [p.morpho], 'pm')}</div>
    <div class="grid2" style="grid-template-columns:1fr 1fr 1fr">
      <div><label class="f">Taille haut</label><input class="i" id="p_st" value="${esc(p.sizeTop || '')}" placeholder="M"></div>
      <div><label class="f">Taille bas</label><input class="i" id="p_sb" value="${esc(p.sizeBottom || '')}" placeholder="32"></div>
      <div><label class="f">Pointure</label><input class="i" id="p_sh" value="${esc(p.shoe || '')}" placeholder="43"></div>
    </div>
    <label class="f">Coupes que tu aimes</label><div class="chips" style="flex-wrap:wrap">${chipsHTML(FITS, p.fits, 'pf')}</div>
    <label class="f">Styles</label><div class="chips" style="flex-wrap:wrap">${chipsHTML(STYLE_TAGS, p.styles, 'ps')}</div>
    <label class="f">Couleurs que tu portes le plus</label><input class="i" id="p_like" value="${esc(p.likeColors || '')}" placeholder="noir, gris, beige…">
    <label class="f">À éviter</label><input class="i" id="p_avoid" value="${esc(p.avoid || '')}" placeholder="jaune, slim trop serré…">
    <div class="grid2">
      <div><label class="f">Budget par pièce</label><input class="i" id="p_budget" value="${esc(p.budget || '')}" placeholder="30-100 €"></div>
      <div><label class="f">Ton quotidien</label><input class="i" id="p_life" value="${esc(p.lifestyle || '')}" placeholder="école, salle, soirées"></div>
    </div>
    <button class="btn wide" style="margin-top:14px" id="p_save">Enregistrer</button>`);
  sh.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { sh.querySelectorAll('[data-pm]').forEach(x => x.classList.remove('on')); b.classList.add('on'); });
  sh.querySelectorAll('[data-pf],[data-ps]').forEach(b => b.onclick = () => b.classList.toggle('on'));
  $('#p_save', sh).onclick = async () => {
    const v = id => $(id, sh).value.trim();
    state.profile = {name: v('#p_name'), gender: $('#p_gender', sh).value, age: v('#p_age'), height: v('#p_height'),
      morpho: $('[data-pm].on', sh)?.dataset.pm || '', sizeTop: v('#p_st'), sizeBottom: v('#p_sb'), shoe: v('#p_sh'),
      fits: $$('[data-pf].on', sh).map(b => b.dataset.pf), styles: $$('[data-ps].on', sh).map(b => b.dataset.ps),
      likeColors: v('#p_like'), avoid: v('#p_avoid'), budget: v('#p_budget'), lifestyle: v('#p_life')};
    state.profileAt = now();
    await saveState(); closeSheet(); toast('Profil enregistré'); render();
  };
}

/* ---- Recos ---- */
function srcLinks(q, brand) {
  const e = encodeURIComponent;
  const l = [];
  if (S.srcBrand) l.push(`<a target="_blank" rel="noopener" href="https://www.google.com/search?q=${e((brand ? brand + ' ' : '') + q + ' site officiel')}">🏷️ Marque</a>`);
  if (S.srcZalando) l.push(`<a target="_blank" rel="noopener" href="https://www.zalando.fr/homme/?q=${e((brand ? brand + ' ' : '') + q)}">🛍️ Zalando</a>`);
  if (S.srcVinted) l.push(`<a target="_blank" rel="noopener" href="https://www.vinted.fr/catalog?search_text=${e((brand ? brand + ' ' : '') + q)}">♻️ Vinted</a>`);
  return `<div class="links">${l.join('')}</div>`;
}
function recosHTML() {
  const r = ui.recos;
  return `
    <div class="card">
      <h2>Recommandations</h2>
      <p class="muted" style="margin-top:0">Analyse tes marques, couleurs et trous de garde-robe, puis propose les pièces qui débloquent le plus de tenues.</p>
      <input class="i" id="recoFocus" placeholder="Optionnel : je cherche une veste d'hiver, budget 150 €…">
      <button class="btn wide" style="margin-top:10px" data-act="gen-recos" ${state.items.length < 3 ? 'disabled' : ''}>Analyser ma garde-robe</button>
    </div>
    ${ui.busy.recos ? '<div class="loader">Analyse en cours…</div>' : ''}
    ${r ? `
      <div class="card"><h3>Ton style</h3><p style="margin:4px 0 0">${esc(r.profile)}</p>
        ${r.colors ? `<p class="muted">Palette : ${esc(r.colors)}</p>` : ''}</div>
      ${(r.gaps || []).map(g => {
        const pairs = (g.pairsWith || []).map(itemById).filter(Boolean);
        const wi = wishById(g.wishId);
        return `<div class="reco ${wi ? 'is-wish' : ''}">${wi ? wishNote(wi) : ''}<div class="hd"><h3>${esc(g.name)}</h3><span class="badge o">${esc(g.price || '')}</span></div>
          <div class="row" style="margin:4px 0">${g.brand ? `<span class="badge">${esc(g.brand)}</span>` : ''}${g.category ? `<span class="badge">${esc(g.category)}</span>` : ''}${g.unlocks ? `<span class="badge">+${esc(g.unlocks)} tenues</span>` : ''}</div>
          <div class="why">${esc(g.why)}</div>
          ${pairs.length ? `<div class="collage">${pairs.map(i => `<div class="pc">${thumb(i, '')}<small>${esc(i.name)}</small></div>`).join('')}</div>` : ''}
          ${srcLinks(g.query || g.name, g.brand)}</div>`;
      }).join('')}
      <p class="muted">Analyse du ${new Date(r.at).toLocaleDateString('fr-FR')}. Les liens ouvrent une recherche, les prix sont des estimations de l'IA.</p>` : ''}`;
}
async function genRecos() {
  const focus = $('#recoFocus')?.value || '';
  ui.busy.recos = true; render();
  try {
    const prompt = `Tu es son conseiller style et acheteur. ${profileBrief()} Voici sa garde-robe (JSON) :
${JSON.stringify(wardrobeBrief())}
Sa liste d'envies (pièces déjà repérées, ago = ajoutée il y a N jours) : ${JSON.stringify(wishBrief())}
${focus ? 'Demande précise : ' + focus : ''}
1) Résume son style réel en 2 phrases franches (ce qui domine, ce qui manque, ce qui ne colle pas).
2) Propose 6 pièces à acheter qui augmentent le plus le nombre de tenues possibles. Privilégie les marques qu'il porte déjà ou des marques proches en gamme. Sois précis (modèle, coupe, couleur).
Si une pièce de sa liste d'envies répond à la demande ou comble un manque, recommande-la EN PREMIER avec son wishId (même ajoutée il y a des mois), puis complète avec d'autres pièces.
Pour chaque pièce : name, brand, category, price (fourchette estimée en €, ou le prix noté dans l'envie), why (1 phrase), pairsWith (ids de ses pièces qui iront avec, max 4), unlocks (nb estimé de nouvelles tenues), query (mots de recherche boutique, sans la marque), wishId ("" si ce n'est pas une envie).
JSON : {"profile":"","colors":"palette dominante","gaps":[{...}]}`;
    const d = await gemini([{text: prompt}], {temperature: 0.6});
    d.at = now();
    d.gaps = (d.gaps || []).map(g => ({...g, pairsWith: (g.pairsWith || []).filter(itemById), wishId: wishById(g.wishId) ? g.wishId : ''}));
    ui.recos = d;
    try { localStorage.setItem('vs_recos', JSON.stringify(d)); } catch {}
  } catch (e) { toast(e.message, 4000); }
  ui.busy.recos = false; render();
}

/* ---- Mails (Gmail, lecture seule) ---- */
let gToken = null, gExp = 0;
try { const t = JSON.parse(sessionStorage.getItem('vs_gtok') || 'null'); if (t && t.exp > now()) { gToken = t.tok; gExp = t.exp; } } catch {}
function gmailConnect() {
  return new Promise((res, rej) => {
    if (!S.googleClientId) return rej(new Error('Ajoute ton Client ID Google dans ⚙️'));
    if (!window.google?.accounts?.oauth2) return rej(new Error('Connexion Google pas encore chargée, réessaie dans 2 s'));
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: S.googleClientId,
      scope: 'https://www.googleapis.com/auth/gmail.readonly',
      callback: r => {
        if (r.error) return rej(new Error(r.error_description || r.error));
        gToken = r.access_token; gExp = now() + (Number(r.expires_in || 3600) - 60) * 1000;
        try { sessionStorage.setItem('vs_gtok', JSON.stringify({tok: gToken, exp: gExp})); } catch {}
        res(gToken);
      },
      error_callback: e => rej(new Error(e?.type === 'popup_closed' ? 'Fenêtre Google fermée' : (e?.message || 'Connexion Google refusée')))
    });
    tc.requestAccessToken();
  });
}
const gReady = () => gToken && now() < gExp;
async function gapi(path) {
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/' + path, {headers: {Authorization: 'Bearer ' + gToken}});
  if (r.status === 401) { gToken = null; throw new Error('Session Google expirée, reconnecte-toi'); }
  if (!r.ok) throw new Error('Gmail ' + r.status);
  return r.json();
}
function b64urlToText(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}
function walkParts(p, out) {
  if (!p) return;
  if (p.body?.data && /text\/(html|plain)/.test(p.mimeType)) out.push({type: p.mimeType, data: b64urlToText(p.body.data)});
  (p.parts || []).forEach(x => walkParts(x, out));
}
async function gmailGet(id, maxText = 4000) {
  const m = await gapi(`messages/${id}?format=full`);
  const h = n => (m.payload.headers || []).find(x => x.name.toLowerCase() === n)?.value || '';
  const parts = []; walkParts(m.payload, parts);
  const html = parts.find(p => p.type === 'text/html')?.data;
  let text = parts.find(p => p.type === 'text/plain')?.data || '', imgs = [];
  if (html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('style,script,head').forEach(n => n.remove());
    imgs = [...doc.querySelectorAll('img')].map(im => ({src: im.getAttribute('src') || '', alt: (im.getAttribute('alt') || '').slice(0, 80),
      w: Number(im.getAttribute('width') || 0)}))
      .filter(x => /^https:/.test(x.src) && !(x.w && x.w < 60) && !/pixel|track|open\.|beacon|spacer|logo|icon|facebook|instagram|twitter|tiktok|youtube/i.test(x.src))
      .slice(0, 25);
    text = (doc.body?.innerText || doc.body?.textContent || text);
  }
  text = text.replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, maxText);
  return {id, subject: h('subject'), from: h('from'), date: h('date'), text, imgs};
}
async function gmailFetch(q, max, maxText, skipSeen) {
  const l = await gapi(`messages?maxResults=${max}&q=${encodeURIComponent(q)}`);
  let ids = (l.messages || []).map(m => m.id);
  if (skipSeen) ids = ids.filter(id => !state.gmailSeen.includes(id));
  const out = [];
  for (let i = 0; i < ids.length; i += 4) {
    const batch = await Promise.all(ids.slice(i, i + 4).map(id => gmailGet(id, maxText).catch(() => null)));
    out.push(...batch.filter(Boolean));
  }
  return out;
}
const mailLink = id => `https://mail.google.com/mail/#all/${id}`;
const emailsForPrompt = mails => mails.map((m, k) => `### EMAIL ${k}\nDe: ${m.from}\nObjet: ${m.subject}\nDate: ${m.date}\nImages: ${JSON.stringify(m.imgs.map((x, j) => `${j}:${x.alt}`))}\n${m.text}`).join('\n\n');

function vMail() {
  const R = ui.mail;
  if (!S.googleClientId) return `
    <div class="card"><h2>Gmail</h2>
      <p>Connecte ton Gmail en lecture seule pour :</p>
      <ul><li>ajouter tout seul les vêtements que tu achètes en ligne,</li><li>repérer les promos des marques que tu portes,</li><li>trier les newsletters et ne garder que ce qui va avec ta garde-robe.</li></ul>
      <p class="muted">Il faut d'abord créer un Client ID Google (10 min, une seule fois).</p>
      <button class="btn wide" data-act="settings">Ouvrir les réglages</button></div>`;
  return `
    <div class="card"><div class="row"><h2 style="flex:1">Gmail</h2>
      ${gReady() ? '<span class="badge o">Connecté</span>' : '<button class="btn sm" data-act="g-connect">Se connecter</button>'}</div>
      <p class="muted" style="margin:4px 0 0">Lecture seule. Rien n'est envoyé ni supprimé. Les mails sont lus sur ton appareil puis résumés par Gemini.</p></div>

    <div class="card"><h3>Importer mes achats</h3>
      <div class="row"><select class="i" id="pPeriod" style="flex:1"><option value="3m">3 derniers mois</option><option value="6m">6 derniers mois</option><option value="1y" selected>12 derniers mois</option><option value="2y">2 ans</option></select>
      <button class="btn" data-act="m-purchases" ${ui.busy.m ? 'disabled' : ''}>Lancer</button></div>
      ${mailBlock('purchases')}</div>

    <div class="card"><h3>Promos de mes marques</h3>
      <p class="muted" style="margin:0 0 8px">${brandsList().length ? 'Marques suivies : ' + esc(brandsList().join(', ')) : 'Ajoute des marques à tes pièces pour activer cette option.'}</p>
      <button class="btn wide" data-act="m-promos" ${ui.busy.m || !brandsList().length ? 'disabled' : ''}>Chercher les promos (21 derniers jours)</button>
      ${mailBlock('promos')}</div>

    <div class="card"><h3>Nouveautés à mon style</h3>
      <button class="btn wide" data-act="m-news" ${ui.busy.m || state.items.length < 3 ? 'disabled' : ''}>Trier mes newsletters (10 derniers jours)</button>
      ${mailBlock('news')}</div>`;
}
function brandsList() {
  const c = {};
  state.items.forEach(i => { if (i.brand) c[i.brand] = (c[i.brand] || 0) + 1; });
  return Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 15);
}
function mailBlock(k) {
  const R = ui.mail[k];
  if (ui.busy.m === k) return `<div class="loader">${esc(ui.mail.progress || 'Lecture des mails…')}</div>`;
  if (!R) return '';
  if (R.error) return `<p class="err-t">${esc(R.error)}</p>`;
  if (k === 'purchases') {
    if (!R.found.length) return `<p class="muted">Aucun nouvel achat de vêtement trouvé (${R.scanned} mails lus).</p>`;
    return `<p class="muted">${R.found.length} pièce(s) trouvée(s) dans ${R.scanned} mails. Décoche ce que tu ne veux pas.</p>
      <div class="pick-list">${R.found.map((f, j) => `<label class="det"><input type="checkbox" data-pick="${j}" ${f.dupe ? '' : 'checked'}>
        ${f.img ? `<img src="${esc(f.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<img alt="">`}
        <div class="g"><b>${esc(f.name)}</b><div class="muted">${esc([f.brand, f.cat, (f.colors || []).join('/'), f.size && 'T.' + f.size, f.price].filter(Boolean).join(' · '))}</div>
        ${f.dupe ? '<div class="muted">⚠️ Déjà dans ta garde-robe ?</div>' : ''}</div></label>`).join('')}</div>
      <button class="btn wide" style="margin-top:10px" data-act="m-import">Ajouter la sélection</button>`;
  }
  if (k === 'promos') {
    if (!R.list.length) return `<p class="muted">Pas de promo trouvée pour tes marques (${R.scanned} mails lus).</p>`;
    return R.list.map(p => `<div class="reco promo"><div class="hd"><h3>${esc(p.brand)}</h3>${p.expires ? `<span class="badge">jusqu'au ${esc(p.expires)}</span>` : ''}</div>
      <div class="why">${esc(p.offer)}</div>${p.code ? `<p>Code : <span class="code">${esc(p.code)}</span></p>` : ''}
      <div class="links">${p.id ? `<a target="_blank" rel="noopener" href="${mailLink(p.id)}">Voir le mail</a>` : ''}</div></div>`).join('');
  }
  if (k === 'news') {
    if (!R.list.length) return `<p class="muted">Rien qui colle vraiment à ta garde-robe (${R.scanned} mails lus). C'est aussi une info.</p>`;
    return R.list.map(p => {
      const pairs = (p.pairsWith || []).map(itemById).filter(Boolean);
      return `<div class="reco"><div class="det" style="border:0;padding:0;background:none">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
        <div class="g"><h3>${esc(p.name)}</h3><div class="row">${p.brand ? `<span class="badge">${esc(p.brand)}</span>` : ''}${p.price ? `<span class="badge o">${esc(p.price)}</span>` : ''}</div>
        <div class="why">${esc(p.why)}</div></div></div>
        ${pairs.length ? `<div class="collage">${pairs.map(i => `<div class="pc">${thumb(i, '')}<small>${esc(i.name)}</small></div>`).join('')}</div>` : ''}
        <div class="links">${p.id ? `<a target="_blank" rel="noopener" href="${mailLink(p.id)}">Voir le mail</a>` : ''}</div>${srcLinks(p.name, p.brand)}</div>`;
    }).join('');
  }
  return '';
}
async function mailRun(kind, fn) {
  if (!gReady()) { try { await gmailConnect(); } catch (e) { toast(e.message, 4000); return; } }
  ui.busy.m = kind; ui.mail[kind] = null; ui.mail.progress = 'Lecture des mails…'; render();
  try { ui.mail[kind] = await fn(); }
  catch (e) { ui.mail[kind] = {error: e.message}; }
  ui.busy.m = null; render();
}
function progress(t) { ui.mail.progress = t; const l = $('.loader'); if (l) l.textContent = t; }

async function mPurchases() {
  const per = $('#pPeriod')?.value || '1y';
  return mailRun('purchases', async () => {
    const q = `newer_than:${per} -category:promotions -category:social (subject:commande OR subject:order OR subject:confirmation OR subject:achat OR subject:expédi OR subject:shipped OR subject:livraison OR subject:reçu OR subject:receipt)`;
    const mails = await gmailFetch(q, 40, 3500, true);
    const found = [];
    for (let i = 0; i < mails.length; i += 6) {
      progress(`Analyse ${Math.min(i + 6, mails.length)}/${mails.length} mails…`);
      const chunk = mails.slice(i, i + 6);
      const prompt = `Voici des emails. Extrais UNIQUEMENT les vêtements, chaussures et accessoires de mode qui ont été ACHETÉS (confirmation de commande, facture ou expédition). Ignore les pubs, les retours remboursés, les produits non-mode.
Pour chaque article : email (index de l'email), image (index dans la liste "Images" de cet email qui montre ce produit, sinon -1), ${ITEM_SCHEMA}, size, price (avec €).
JSON : {"items":[...]}
${emailsForPrompt(chunk)}`;
      const d = await gemini([{text: prompt}], {temperature: 0.1});
      (d.items || []).forEach(x => {
        const m = chunk[x.email]; if (!m) return;
        const n = normItem(x);
        const img = x.image >= 0 ? m.imgs[x.image]?.src : '';
        const dupe = state.items.some(it => it.name.toLowerCase() === n.name.toLowerCase() && (it.brand || '').toLowerCase() === n.brand.toLowerCase());
        found.push({...n, size: x.size || '', price: x.price || '', img, mailId: m.id, dupe});
      });
    }
    return {found, scanned: mails.length, mailIds: mails.map(m => m.id)};
  });
}
async function mImport() {
  const R = ui.mail.purchases; if (!R) return;
  const picks = $$('[data-pick]').filter(c => c.checked).map(c => R.found[+c.dataset.pick]);
  const btn = $('[data-act="m-import"]'); if (btn) { btn.disabled = true; btn.textContent = 'Ajout…'; }
  const t = now();
  for (const f of picks) {
    const id = uid();
    const it = {id, name: f.name, cat: f.cat, sub: f.sub, colors: f.colors, brand: f.brand, material: f.material,
      model: f.model, colorway: f.colorway, fit: f.fit, pattern: f.pattern,
      seasons: f.seasons, styles: f.styles, size: f.size, price: f.price, notes: '', fav: false, worn: 0,
      source: 'gmail', createdAt: t, updatedAt: t};
    if (f.img) {
      const du = await urlToDataUrl(f.img);
      if (du) await setPhoto(it, 'front', du); else it.imgUrl = f.img;
    }
    state.items.push(it);
  }
  state.gmailSeen = [...new Set([...state.gmailSeen, ...R.mailIds])].slice(-3000);
  await saveState();
  ui.mail.purchases = null;
  toast(`${picks.length} pièce(s) ajoutée(s)`);
  render();
}
async function mPromos() {
  const brands = brandsList();
  return mailRun('promos', async () => {
    const q = `newer_than:21d (${brands.map(b => `"${b.replace(/"/g, '')}"`).join(' OR ')})`;
    const mails = await gmailFetch(q, 25, 2000, false);
    if (!mails.length) return {list: [], scanned: 0};
    progress(`Analyse de ${mails.length} mails…`);
    const prompt = `Marques suivies : ${brands.join(', ')}.
Dans ces emails, repère les promotions ACTIVES de ces marques (soldes, % de réduction, code promo, ventes privées). Ignore les confirmations de commande et les marques non suivies. Une entrée par promo, la plus avantageuse d'abord.
JSON : {"promos":[{"email":index,"brand":"","offer":"1 phrase claire","code":"ou vide","expires":"date lisible ou vide"}]}
${emailsForPrompt(mails)}`;
    const d = await gemini([{text: prompt}], {temperature: 0.1});
    return {scanned: mails.length, list: (d.promos || []).map(p => ({...p, id: mails[p.email]?.id}))};
  });
}
async function mNews() {
  return mailRun('news', async () => {
    const mails = await gmailFetch('category:promotions newer_than:10d', 20, 2500, false);
    if (!mails.length) return {list: [], scanned: 0};
    progress(`Tri de ${mails.length} newsletters…`);
    const prompt = `${profileBrief()} Sa garde-robe (JSON) : ${JSON.stringify(wardrobeBrief())}
Voici des newsletters mode reçues. Sélectionne au maximum 6 produits précis mis en avant dans ces mails qui collent à son style ET complètent sa garde-robe (pas de doublon de ce qu'il a déjà). Sois exigeant : si rien ne colle, renvoie une liste vide.
Pour chaque : email (index), image (index dans "Images" de cet email, sinon -1), name, brand, price, why (1 phrase franche), pairsWith (ids de ses pièces, max 4).
JSON : {"picks":[...]}
${emailsForPrompt(mails)}`;
    const d = await gemini([{text: prompt}], {temperature: 0.3});
    return {scanned: mails.length, list: (d.picks || []).map(p => {
      const m = mails[p.email];
      return {...p, id: m?.id, img: p.image >= 0 ? m?.imgs[p.image]?.src : '', pairsWith: (p.pairsWith || []).filter(itemById)};
    })};
  });
}

/* ---------- ajout par photo ---------- */
async function onPhoto(file) {
  let img;
  try { img = await fileToImage(file); } catch (e) { return toast(e.message); }
  const big = scaled(img, 1400);
  const forAI = scaled(img, 1024).toDataURL('image/jpeg', 0.85);
  const sh = openSheet(`<h2>Analyse de la photo</h2><img class="big-ph" src="${forAI}"><div class="loader">L'IA repère chaque pièce…</div>`);
  if (!S.geminiKey) {
    renderDetections(sh, big, [{...normItem({name: 'Nouvelle pièce'}), box_2d: [0, 0, 1000, 1000]}], true);
    return;
  }
  try {
    const prompt = `Photo de vêtements ou de chaussures (posés à plat, portés ou sur cintre). Détecte CHAQUE pièce distincte (vêtement, chaussures, accessoire de mode). Ignore le décor.
Pour chaque pièce : box_2d [ymin, xmin, ymax, xmax] normalisé 0-1000, ${ITEM_SCHEMA}.
JSON : {"items":[...]}`;
    const d = await gemini([imgPart(forAI), {text: prompt}], {temperature: 0.1});
    const items = (d.items || []).map(x => ({...normItem(x), box_2d: x.box_2d}));
    if (!items.length) items.push({...normItem({name: 'Nouvelle pièce'}), box_2d: [0, 0, 1000, 1000]});
    renderDetections(sh, big, items, false);
  } catch (e) {
    toast(e.message, 4000);
    renderDetections(sh, big, [{...normItem({name: 'Nouvelle pièce'}), box_2d: [0, 0, 1000, 1000]}], true);
  }
}
function renderDetections(sh, canvas, items, manual) {
  items.forEach(it => { it.crop = crop(canvas, it.box_2d); });
  sh.innerHTML = `<button class="icon-btn x" data-close>✕</button>
    <h2>${manual ? 'Ajout manuel' : items.length + ' pièce(s) trouvée(s)'}</h2>
    <p class="muted">Corrige le nom, la catégorie ou la marque si besoin.</p>
    <div class="pick-list">${items.map((it, j) => `<div class="det"><input type="checkbox" data-d="${j}" checked>
      <img src="${it.crop}" alt="">
      <div class="g"><input class="i" data-dn="${j}" value="${esc(it.name)}" style="padding:8px">
        <div class="grid2" style="margin-top:6px"><select class="i" data-dc="${j}" style="padding:8px">${CATS.map(c => `<option ${c.k === it.cat ? 'selected' : ''}>${c.k}</option>`).join('')}</select>
        <input class="i" data-db="${j}" value="${esc(it.brand)}" placeholder="Marque" style="padding:8px"></div>
        <div class="grid2" style="margin-top:6px"><input class="i" data-ds="${j}" value="${esc(it.size || '')}" placeholder="Taille ${esc(sizeHint(it.cat))}" style="padding:8px">
        ${it.cat === 'Chaussures' || it.cat === 'Accessoire' ? '<span></span>' : `<select class="i" data-df="${j}" style="padding:8px"><option value="">Coupe</option>${FITS.map(f => `<option ${f === it.fit ? 'selected' : ''}>${f}</option>`).join('')}</select>`}</div>
        <div class="muted" style="margin-top:4px">${esc([it.model, (it.colors || []).join('/'), it.fit, it.pattern !== 'uni' && it.pattern, it.material].filter(Boolean).join(' · '))}</div></div></div>`).join('')}</div>
    <p class="muted">Ensuite, ouvre chaque pièce pour ajouter le dos si elle a un motif derrière, et l'étiquette. Sans photo du dos, il est considéré uni.</p>
    <div class="status-line" id="detStatus"></div>
    <button class="btn wide" style="margin-top:12px" id="addDet">Ajouter à la garde-robe</button>`;
  sh.querySelector('[data-close]').onclick = closeSheet;
  sh.querySelector('#addDet').onclick = async () => {
    const t = now(); let n = 0;
    const btn = sh.querySelector('#addDet'), st = sh.querySelector('#detStatus');
    btn.disabled = true;
    const picked = [...items.entries()].filter(([j]) => sh.querySelector(`[data-d="${j}"]`).checked);
    for (const [j, it] of picked) {
      const ni = {id: uid(), name: sh.querySelector(`[data-dn="${j}"]`).value.trim() || it.name,
        cat: sh.querySelector(`[data-dc="${j}"]`).value, sub: it.sub, colors: it.colors,
        brand: sh.querySelector(`[data-db="${j}"]`).value.trim(), material: it.material, seasons: it.seasons,
        styles: it.styles, model: it.model, colorway: it.colorway, pattern: it.pattern,
        size: sh.querySelector(`[data-ds="${j}"]`).value.trim(), fit: sh.querySelector(`[data-df="${j}"]`)?.value ?? it.fit,
        notes: '', fav: false, worn: 0, source: 'photo', createdAt: t + j, updatedAt: t};
      let ph = it.crop;
      if (S.cutout) ph = await cutoutSafe(it.crop, m => { st.textContent = `${n + 1}/${picked.length} · ${m}`; });
      await setPhoto(ni, 'front', ph);
      state.items.push(ni);
      n++;
    }
    await saveState(); closeSheet(); toast(`${n} pièce(s) ajoutée(s)`); render();
    // une seule pièce : on cherche directement sa photo officielle
    if (n === 1 && S.geminiKey) { const last = state.items[state.items.length - 1]; setTimeout(() => openOfficial(last, 'item'), 400); }
  };
}

/* ---------- fiche pièce ---------- */
async function analyzeSlot(it, slot, dataUrl) {
  const front = await getImg(it.id);
  const parts = [];
  if (front && slot !== 'front') parts.push({text: 'Photo de face de la pièce :'}, imgPart(front));
  parts.push({text: slot === 'back' ? 'Photo du DOS de la même pièce :' : slot === 'label' ? "Photo de l'ÉTIQUETTE (col, languette ou intérieur) :" : 'Photo de la pièce :'}, imgPart(dataUrl));
  const ask = slot === 'back'
    ? `Décris le dos. JSON : {"backNote":"motif/imprimé/texte du dos en quelques mots, ou \"uni\"","colors":["toutes les couleurs de la pièce, face et dos"],"pattern":"motif global"}`
    : slot === 'detail' || slot === 'detail2'
    ? `Photo d'un DÉTAIL de la pièce (broderie, poche, logo, bouton, couture…). JSON : {"detailNote":"description courte avec emplacement et couleur, ex \"broderie bleue sur la poche arrière\"","colors":["couleurs visibles sur ce détail"]}`
    : slot === 'label'
    ? `Lis l'étiquette. JSON : {"brand":"","model":"modèle ou référence si lisible (ex code style sneakers)","size":"","material":"composition (ex 100% coton)","care":"entretien court si lisible"} — laisse "" ce qui n'est pas lisible.`
    : `JSON : {${ITEM_SCHEMA}}`;
  parts.push({text: `Pièce actuelle : ${JSON.stringify({name: it.name, cat: it.cat, brand: it.brand, model: it.model})}\n${ask}`});
  return gemini(parts, {temperature: 0.1});
}
function openItem(id) {
  const it = itemById(id); if (!it) return;
  const slots = Object.keys(SLOTS);
  const isShoe = it.cat === 'Chaussures';
  const sh = openSheet(`
    <div class="sub-eyebrow">${esc([it.brand, it.sub || it.cat].filter(Boolean).join(' · '))}</div>
    <h2>${esc(it.name)}</h2>
    ${it.productUrl ? `<a class="srclink" href="${esc(it.productUrl)}" target="_blank" rel="noopener">${esc(it.officialName || 'Fiche produit')} · ${esc(new URL(it.productUrl).hostname.replace('www.', ''))} ↗</a>` : ''}
    <div class="stage"><div class="flip tilt" id="flip">
      <div class="face f" data-img="${slotKey(it.id, 'front')}" ${it.imgUrl ? `style="background-image:url('${esc(it.imgUrl)}')"` : ''}>${CAT_EMOJI[it.cat] || ICONS.Haut}<span class="lbl">Face</span></div>
      <div class="face b" data-img="${slotKey(it.id, 'back')}">${ICONS.back}<span class="hint">Ajoute la photo du dos ci-dessous</span><span class="lbl">Dos</span></div>
    </div><div class="stage-hint">Touche pour retourner · glisse pour incliner</div></div>
    <div class="slots">${slots.map(sl => `<label class="slot" ${sl === 'back' ? 'id="backslot" tabindex="-1"' : ''}>
      <div class="ph" data-img="${slotKey(it.id, sl)}" ${sl === 'front' && it.imgUrl ? `style="background-image:url('${esc(it.imgUrl)}')"` : ''}>${sl === 'front' ? (CAT_EMOJI[it.cat] || ICONS.Haut) : sl === 'back' ? ICONS.back : sl === 'label' ? ICONS.label : ICONS.plus}</div>
      <span>${sl === 'back' && isShoe ? 'Arrière / semelle' : SLOTS[sl]}</span>
      <input type="file" accept="image/*" data-slot="${sl}" hidden></label>`).join('')}</div>
    <p class="muted" style="margin:4px 0 0">Dos : seulement s'il y a un motif ou une couleur derrière, sinon il est considéré uni. Détail : broderie, poche, logo… L'IA complète la fiche.</p>
    ${missingHTML(it)}
    <div class="status-line" id="slotStatus"></div>
    <div class="row" style="margin-top:10px">
      <button class="btn sm" data-a="outfit">Créer une tenue avec</button>
      <button class="btn ghost sm" data-a="worn">Portée aujourd'hui</button>
      <button class="btn ghost sm" data-a="fav">${it.fav ? '★ Favori' : '☆ Favori'}</button>
      <button class="btn ghost sm" data-a="vinted">Vendre sur Vinted</button>
      <button class="btn ghost sm" data-a="official">Photo officielle</button>
      <button class="btn ghost sm" data-a="cutout">Fond blanc</button>
      ${it.officialImg ? '<button class="btn ghost sm" data-a="unofficial">Reprendre ma photo</button>' : ''}
    </div>
    <p class="muted">Portée ${it.worn || 0}×${it.lastWorn ? ' · dernière fois il y a ' + daysAgo(it.lastWorn) + ' j' : ''}${it.source === 'gmail' ? ' · importée de Gmail' : ''}</p>
    <label class="f">Nom</label><input class="i" id="e_name" value="${esc(it.name)}">
    <div class="grid2">
      <div><label class="f">Catégorie</label><select class="i" id="e_cat">${CATS.map(c => `<option ${c.k === it.cat ? 'selected' : ''}>${c.k}</option>`).join('')}</select></div>
      <div><label class="f">Type</label><input class="i" id="e_sub" value="${esc(it.sub)}"></div>
      <div><label class="f">Marque</label><input class="i" id="e_brand" value="${esc(it.brand)}"></div>
      <div><label class="f">Modèle</label><input class="i" id="e_model" value="${esc(it.model)}" placeholder="${isShoe ? 'Air Force 1 \'07' : ''}"></div>
      <div><label class="f">Couleurs</label><input class="i" id="e_colors" value="${esc((it.colors || []).join(', '))}"></div>
      <div><label class="f">${isShoe ? 'Coloris' : 'Motif'}</label><input class="i" id="e_pat" value="${esc(isShoe ? it.colorway : it.pattern)}"></div>
      <div><label class="f">Matière</label><input class="i" id="e_mat" value="${esc(it.material)}"></div>
      <div><label class="f">${isShoe ? 'Pointure' : 'Taille'}</label><input class="i" id="e_size" value="${esc(it.size)}"></div>
      <div><label class="f">Prix d'achat</label><input class="i" id="e_price" value="${esc(it.price)}" placeholder="49 €"></div>
    </div>
    <label class="f">Dos</label><input class="i" id="e_back" value="${esc(it.backNote)}" placeholder="Uni, logo, imprimé…">
    <label class="f">Détails</label><input class="i" id="e_detail" value="${esc(it.detailNote)}" placeholder="Broderie bleue poche arrière, logo brodé…">
    ${isShoe ? '' : `<label class="f">Coupe</label>
    <div class="chips" id="fitchips">${FITS.map(f => `<button class="chip ${it.fit === f ? 'on' : ''}" data-fit="${f}">${f}</button>`).join('')}</div>`}
    <label class="f">Styles</label><input class="i" id="e_styles" value="${esc((it.styles || []).join(', '))}">
    <label class="f">Saisons</label>
    <div class="chips">${SEASONS.map(x => `<button class="chip ${(it.seasons || []).includes(x) ? 'on' : ''}" data-season="${x}">${x}</button>`).join('')}</div>
    <label class="f">Notes</label><textarea class="i" id="e_notes">${esc(it.notes)}</textarea>
    <div class="row" style="margin-top:14px"><button class="btn" style="flex:1" data-a="save">Enregistrer</button><button class="btn danger" data-a="del">Supprimer</button></div>`);
  hydrateImages(sh);
  const flip = $('#flip', sh);
  flip.addEventListener('click', () => { if (!flip.dataset.dragged) flip.classList.toggle('back'); });
  sh.querySelectorAll('[data-season]').forEach(b => b.onclick = () => b.classList.toggle('on'));
  sh.querySelectorAll('[data-fit]').forEach(b => b.onclick = () => { const on = b.classList.contains('on'); sh.querySelectorAll('[data-fit]').forEach(x => x.classList.remove('on')); if (!on) b.classList.add('on'); });
  const fill = (sel, v) => { const el = $(sel, sh); if (el && v && (!el.value || el.dataset.ai)) { el.value = v; el.dataset.ai = 1; el.style.borderColor = 'var(--accent)'; } };
  sh.querySelectorAll('[data-slot]').forEach(inp => inp.onchange = async () => {
    const f = inp.files[0]; inp.value = ''; if (!f) return;
    const slot = inp.dataset.slot, st = $('#slotStatus', sh);
    const im = await fileToImage(f);
    let du = slot === 'label' ? scaled(im, 1400).toDataURL('image/jpeg', 0.85) : crop(scaled(im, 1400), null, 0);
    const raw = du;
    if (slot !== 'label' && S.cutout) { st.textContent = 'Cadrage…'; st.className = 'status-line'; du = await cutoutSafe(await focusCrop(du, it.name), m => { st.textContent = m; st.className = 'status-line'; }); }
    await setPhoto(it, slot, du); await saveState({sync: false});
    sh.querySelectorAll(`[data-img="${slotKey(it.id, slot)}"]`).forEach(ph => { ph.style.backgroundImage = `url("${du}")`; ph.querySelectorAll('svg').forEach(x => x.remove()); });
    if (slot !== 'label') $('#flip', sh)?.classList.toggle('back', slot === 'back');
    if (!S.geminiKey) return;
    st.textContent = 'Analyse de la photo…'; st.className = 'status-line';
    try {
      const d = await analyzeSlot(it, slot, raw);
      if (slot === 'back') { fill('#e_back', d.backNote); if (d.colors?.length) { $('#e_colors', sh).value = arr(d.colors).join(', '); } }
      if (slot === 'detail' || slot === 'detail2') { const v = $('#e_detail', sh); v.value = [v.value, d.detailNote].filter(Boolean).join(' ; '); v.dataset.ai = 1; v.style.borderColor = 'var(--accent)'; if (d.colors?.length) { const c = $('#e_colors', sh); c.value = [...new Set([...arr(c.value), ...arr(d.colors)])].join(', '); } }
      if (slot === 'label') { fill('#e_brand', d.brand); fill('#e_model', d.model); fill('#e_size', d.size); fill('#e_mat', d.material); if (d.care) fill('#e_notes', 'Entretien : ' + d.care); }
      st.textContent = '✓ Fiche complétée (champs surlignés). Vérifie puis Enregistrer.'; st.className = 'status-line ok-t';
    } catch (e) { st.textContent = e.message; st.className = 'status-line err-t'; }
    saveState();
  });
  sh.onclick = async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'outfit') { ui.anchor = id; closeSheet(); setTab('outfits'); return; }
    if (a === 'vinted') { openVinted(it); return; }
    if (a === 'cutout') { await cutoutItem(it, sh); return; }
    if (a === 'official') { openOfficial(it, 'item'); return; }
    if (a === 'unofficial') { await restoreOwn(it); await saveState(); closeSheet(); render(); openItem(id); return; }
    const sz = a === 'sz' && e.target.closest('[data-sz]'); if (sz) { $('#e_size', sh).value = sz.dataset.sz; sh.querySelectorAll('[data-sz]').forEach(x => x.classList.toggle('on', x === sz)); return; }
    const go = a === 'goto' && e.target.closest('[data-goto]'); if (go) { const el = $('#' + go.dataset.goto, sh); el?.scrollIntoView({behavior: 'smooth', block: 'center'}); setTimeout(() => el?.focus(), 400); return; }
    if (a === 'worn') { markWorn([id]); await saveState(); toast('Noté'); closeSheet(); render(); return; }
    if (a === 'fav') { it.fav = !it.fav; it.updatedAt = now(); await saveState(); e.target.textContent = it.fav ? '★ Favori' : '☆ Favori'; render(); return; }
    if (a === 'del') {
      if (!confirm(`Supprimer « ${it.name} » ?`)) return;
      state.items = state.items.filter(x => x.id !== id);
      state.tomb[id] = now();
      state.outfits.forEach(o => o.itemIds = o.itemIds.filter(x => x !== id));
      for (const sl of slots) { const k = slotKey(id, sl); await idb.del('img:' + k); imgCache.delete(k); }
      await saveState(); closeSheet(); render(); return;
    }
    if (a === 'save') {
      const pat = $('#e_pat', sh).value.trim();
      Object.assign(it, {
        name: $('#e_name', sh).value.trim() || it.name, cat: $('#e_cat', sh).value, sub: $('#e_sub', sh).value.trim(),
        brand: $('#e_brand', sh).value.trim(), model: $('#e_model', sh).value.trim(), colors: arr($('#e_colors', sh).value),
        material: $('#e_mat', sh).value.trim(), size: $('#e_size', sh).value.trim(), backNote: $('#e_back', sh).value.trim(),
        styles: arr($('#e_styles', sh).value), notes: $('#e_notes', sh).value, price: $('#e_price', sh).value.trim(), detailNote: $('#e_detail', sh).value.trim(),
        fit: $('[data-fit].on', sh)?.dataset.fit || (isShoe ? '' : it.fit || ''),
        seasons: $$('[data-season].on', sh).map(b => b.dataset.season), updatedAt: now()
      }, isShoe ? {colorway: pat} : {pattern: pat});
      await saveState(); closeSheet(); toast('Enregistré'); render();
    }
  };
}

/* ---------- synchro GitHub (dépôt privé) ---------- */
let syncing = false;
function setDot(c) { const d = $('#syncDot'); d.className = 'sync-dot ' + (c || ''); }
async function gh(path, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${S.ghOwner}/${S.ghRepo}/contents/${path}`, {
    method: opts.method || 'GET',
    headers: {Authorization: 'Bearer ' + S.ghToken, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? {'Content-Type': 'application/json'} : {})},
    body: opts.body ? JSON.stringify(opts.body) : undefined, cache: 'no-store'
  });
  if (r.status === 404 && !opts.method) return null;
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.message || 'GitHub ' + r.status); e.status = r.status; throw e; }
  return d;
}
const utf8ToB64 = s => { const b = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(bin); };
const b64ToUtf8 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
async function ghPutFile(path, b64, message) {
  const ex = await gh(path).catch(() => null);
  return gh(path, {method: 'PUT', body: {message, content: b64, ...(ex?.sha ? {sha: ex.sha} : {})}});
}
function mergeList(a = [], b = [], tomb) {
  // garde les objets locaux (une fiche ouverte pendant la synchro reste valable), mis à jour sur place si la version distante est plus récente
  const m = new Map();
  a.forEach(x => m.set(x.id, x));
  b.forEach(x => {
    const o = m.get(x.id);
    if (!o) { m.set(x.id, {...x}); return; }
    if (o === x) return;
    const up = {...(o.up || {})}; Object.entries(x.up || {}).forEach(([k, v]) => { up[k] = Math.max(up[k] || 0, v); });
    if ((x.updatedAt || 0) > (o.updatedAt || 0)) { Object.keys(o).forEach(k => { if (!(k in x)) delete o[k]; }); Object.assign(o, x); }
    o.up = up;
  });
  return [...m.values()].filter(x => !(tomb[x.id] && tomb[x.id] >= (x.updatedAt || 0)));
}
function mergeState(local, remote) {
  const tomb = {...(remote.tomb || {})};
  Object.entries(local.tomb || {}).forEach(([k, v]) => { tomb[k] = Math.max(tomb[k] || 0, v); });
  return {
    ...local, tomb,
    items: mergeList(local.items, remote.items, tomb),
    outfits: mergeList(local.outfits, remote.outfits, tomb),
    wish: mergeList(local.wish, remote.wish, tomb),
    trips: mergeList(local.trips, remote.trips, tomb),
    plan: (local.planAt || 0) >= (remote.planAt || 0) ? local.plan : remote.plan,
    planAt: Math.max(local.planAt || 0, remote.planAt || 0),
    gmailSeen: [...new Set([...(remote.gmailSeen || []), ...(local.gmailSeen || [])])].slice(-3000),
    config: (local.configAt || 0) >= (remote.configAt || 0) ? local.config : remote.config,
    profile: (local.profileAt || 0) >= (remote.profileAt || 0) ? local.profile : remote.profile,
    profileAt: Math.max(local.profileAt || 0, remote.profileAt || 0),
    configAt: Math.max(local.configAt || 0, remote.configAt || 0)
  };
}
const SYNCED_KEYS = ['geminiKey', 'googleClientId', 'place', 'lat', 'lon', 'srcBrand', 'srcZalando', 'srcVinted'];
function pushConfigToState() {
  if (!S.syncKeys) { state.config = null; return; }
  const prev = state.config || {};
  state.config = Object.fromEntries(SYNCED_KEYS.map(k => [k, S[k] === '' && prev[k] ? prev[k] : S[k]]));
  state.configAt = now();
}
function applyConfigFromState() {
  if (!S.syncKeys || !state.config) return;
  let changed = false;
  SYNCED_KEYS.forEach(k => { if (state.config[k] !== undefined && state.config[k] !== '' && state.config[k] !== S[k]) { S[k] = state.config[k]; changed = true; } });
  if (changed) saveSettings();
}
async function syncNow({manual = false} = {}) {
  if (!S.ghToken || !S.ghRepo || syncing) { if (manual && !S.ghToken) toast('Ajoute ton token GitHub dans ⚙️'); return; }
  syncing = true; setDot('busy');
  try {
    const remoteFile = await gh('data.json');
    let remote = null;
    if (remoteFile) {
      if (remoteFile.content) remote = JSON.parse(b64ToUtf8(remoteFile.content));
      else if (remoteFile.download_url) remote = await (await fetch(remoteFile.download_url, {cache: 'no-store'})).json();
    }
    if (remote) { state = mergeState(state, remote); applyConfigFromState(); }
    // photos : récupérer les nouvelles versions, envoyer celles pas encore en ligne
    let revDirty = false;
    for (const it of [...state.items, ...(state.wish || [])]) {
      if (it.hasImg && !it.rev) it.rev = {front: 1};
      for (const [slot, rv] of Object.entries(it.rev || {})) {
        const key = slotKey(it.id, slot), path = `img/${it.id}_${slot}.jpg`;
        if ((it.up || {})[slot] === rv && localRev[key] !== rv) {
          const f = await gh(path).catch(() => null);
          if (f?.content) { await setImg(key, 'data:image/jpeg;base64,' + f.content.replace(/\s/g, '')); localRev[key] = rv; revDirty = true; }
        } else if ((it.up || {})[slot] !== rv && (localRev[key] === rv || (rv === 1 && await getImg(key)))) {
          const du = await getImg(key);
          if (du) { await ghPutFile(path, du.split(',')[1], `photo ${slot} ${it.name}`); it.up = {...(it.up || {}), [slot]: rv}; localRev[key] = rv; revDirty = true; }
        }
      }
    }
    if (revDirty) await idb.set('revs', localRev);
    const out = JSON.stringify({...state, v: 1}, null, 0);
    const remoteStr = remote ? JSON.stringify({...remote, v: 1}, null, 0) : '';
    if (out !== remoteStr) {
      try { await gh('data.json', {method: 'PUT', body: {message: 'synchro', content: utf8ToB64(out), ...(remoteFile?.sha ? {sha: remoteFile.sha} : {})}}); }
      catch (e) { if (e.status === 409 || e.status === 422) { syncing = false; return syncNow({manual}); } throw e; }
    }
    await idb.set('state', state);
    setDot('ok');
    if (manual) toast('Synchronisé');
    if (ui.tab === 'wardrobe' && !$('.sheet-bg')) render();
  } catch (e) {
    setDot('err');
    if (manual || e.status === 401 || e.status === 404) toast('Synchro : ' + (e.status === 404 ? `dépôt ${S.ghRepo} introuvable` : e.status === 401 ? 'token GitHub invalide' : e.message), 4500);
  }
  syncing = false;
}

/* ---------- réglages ---------- */
function openSettings() {
  const sh = openSheet(`
    <h2>Réglages</h2>
    <button class="btn wide ghost" data-a="profile" style="margin-bottom:10px">Profil de style</button>
    <div class="card" style="margin-top:0"><h3>Clé Gemini</h3>
      <input class="i" type="password" id="s_gem" value="${esc(S.geminiKey)}" placeholder="AIza…" autocomplete="off">
      <div class="row" style="margin-top:8px"><button class="btn sm ghost" data-a="test-gem">Tester</button><span class="status-line" id="gemStatus"></span></div>
      <details class="help"><summary>Créer la clé</summary><ol>
        <li>aistudio.google.com → Get API key → Create API key.</li>
        <li>Crée un projet dédié « GARDE-ROBE » pour ne pas manger le quota de PDM ou Hammerspoon.</li>
        <li>Colle la clé ici.</li></ol></details></div>

    <div class="card"><h3>Synchro entre appareils</h3>
      <label class="f">Token GitHub</label><input class="i" type="password" id="s_tok" value="${esc(S.ghToken)}" placeholder="github_pat_…" autocomplete="off">
      <div class="grid2"><div><label class="f">Compte</label><input class="i" id="s_own" value="${esc(S.ghOwner)}"></div>
      <div><label class="f">Dépôt privé</label><input class="i" id="s_repo" value="${esc(S.ghRepo)}"></div></div>
      <label class="row" style="margin-top:10px;font-size:13px;flex-wrap:nowrap"><input type="checkbox" id="s_sk" ${S.syncKeys ? 'checked' : ''} style="accent-color:var(--ink);width:18px;height:18px">Synchroniser aussi la clé Gemini et le Client ID (sur un nouvel appareil, seul le token suffit)</label>
      <button class="btn sm" style="margin-top:8px" data-a="sync">Synchroniser maintenant</button>
      <details class="help"><summary>Créer le dépôt et le token (une fois)</summary><ol>
        <li>github.com/new → nom <b>garde-robe-data</b> → <b>Private</b> → Create.</li>
        <li>github.com/settings/personal-access-tokens/new (Fine-grained).</li>
        <li>Repository access : Only select → garde-robe-data. Permissions → Contents : <b>Read and write</b>. Expiration : 1 an.</li>
        <li>Generate, copie, colle ici. Fais pareil sur ton Mac avec le même token.</li></ol></details></div>

    <div class="card"><h3>Gmail · Client ID Google</h3>
      <input class="i" id="s_cid" value="${esc(S.googleClientId)}" placeholder="xxxx.apps.googleusercontent.com">
      <details class="help"><summary>Créer le Client ID (10 min)</summary><ol>
        <li>console.cloud.google.com → projet GARDE-ROBE (le même que la clé Gemini).</li>
        <li>APIs & Services → Library → <b>Gmail API</b> → Enable.</li>
        <li>OAuth consent screen (Google Auth Platform) : External, nom « Vestiaire », ton mail. Audience → Test users → ajoute l'adresse Gmail à lire.</li>
        <li>Data access → Add scope → <code>gmail.readonly</code>.</li>
        <li>Clients → Create client → Web application. Authorized JavaScript origins : <code>${esc(location.origin)}</code></li>
        <li>Copie le Client ID ici.</li></ol>
        <p>En mode test, Google redemande la connexion environ toutes les heures. Normal.</p></details></div>

    <div class="card"><h3>Météo</h3>
      <div class="row"><input class="i" id="s_place" value="${esc(S.place)}" style="flex:1"><button class="btn sm ghost" data-a="geo">Ma position</button></div>
      <p class="status-line" id="geoStatus">${S.lat.toFixed(3)}, ${S.lon.toFixed(3)}</p></div>

    <div class="card"><h3>Sources des recos</h3>
      ${[['srcBrand', 'Sites des marques'], ['srcZalando', 'Zalando'], ['srcVinted', 'Vinted']].map(([k, l]) => `<label class="row" style="margin:6px 0"><input type="checkbox" id="s_${k}" ${S[k] ? 'checked' : ''} style="accent-color:var(--ink);width:18px;height:18px">${l}</label>`).join('')}</div>

    <div class="card"><h3>Photos</h3>
      <label class="row" style="margin:6px 0;flex-wrap:nowrap"><input type="checkbox" id="s_cutout" ${S.cutout ? 'checked' : ''} style="width:18px;height:18px">Fond blanc automatique (détourage sur l'appareil, rien n'est envoyé)</label>
      <p class="muted" style="margin:4px 0 8px">Au premier détourage, l'app télécharge le modèle (environ 65 Mo, de préférence en wifi), puis le garde.</p>
      <button class="btn sm ghost" data-a="cutout-all">Détourer toutes mes photos</button><span class="status-line" id="cutStatus"></span></div>

    <div class="card"><h3>Sauvegarde</h3>
      <div class="row"><button class="btn sm ghost" data-a="export">Exporter (JSON)</button><label class="btn sm ghost">Importer<input type="file" accept="application/json" id="s_imp" hidden></label></div></div>

    <button class="btn wide" data-a="save">Enregistrer</button>`);
  const read = () => {
    S.geminiKey = $('#s_gem', sh).value.trim(); S.ghToken = $('#s_tok', sh).value.trim();
    S.ghOwner = $('#s_own', sh).value.trim(); S.ghRepo = $('#s_repo', sh).value.trim();
    S.googleClientId = $('#s_cid', sh).value.trim(); S.place = $('#s_place', sh).value.trim() || S.place;
    S.syncKeys = $('#s_sk', sh).checked; S.cutout = $('#s_cutout', sh).checked;
    ['srcBrand', 'srcZalando', 'srcVinted'].forEach(k => S[k] = $('#s_' + k, sh).checked);
    saveSettings(); pushConfigToState();
  };
  $('#s_imp', sh).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      for (const [id, du] of Object.entries(d.images || {})) { await setImg(id, du); localRev[id] = 1; }
      await idb.set('revs', localRev);
      state = mergeState(state, d.state || d); await saveState(); toast('Import OK'); closeSheet(); render();
    } catch { toast('Fichier invalide'); }
  };
  sh.onclick = async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'profile') { openProfile(false); return; }
    if (a === 'test-gem') {
      read(); const st = $('#gemStatus', sh); st.textContent = 'Test…'; st.className = 'status-line';
      try { const r = await gemini([{text: 'Réponds juste: OK'}], {json: false}); st.textContent = '✓ ' + r.trim().slice(0, 20); st.className = 'status-line ok-t'; }
      catch (err) { st.textContent = err.message; st.className = 'status-line err-t'; }
    }
    if (a === 'sync') { read(); await saveState({sync: false}); syncNow({manual: true}); }
    if (a === 'geo') {
      const st = $('#geoStatus', sh);
      if (!navigator.geolocation) { st.textContent = 'Géolocalisation indisponible'; return; }
      st.textContent = 'Localisation…';
      navigator.geolocation.getCurrentPosition(p => {
        S.lat = +p.coords.latitude.toFixed(3); S.lon = +p.coords.longitude.toFixed(3);
        $('#s_place', sh).value = 'Ma position'; st.textContent = `${S.lat}, ${S.lon}`; weather = null; saveSettings();
      }, () => { st.textContent = 'Refusé'; }, {timeout: 10000});
    }
    if (a === 'export') {
      const images = {};
      for (const it of state.items) for (const slot of Object.keys(it.rev || {front: 1})) { const k = slotKey(it.id, slot); const du = await getImg(k); if (du) images[k] = du; }
      const blob = new Blob([JSON.stringify({state, images})], {type: 'application/json'});
      const u = URL.createObjectURL(blob); const l = document.createElement('a');
      l.href = u; l.download = `garde-robe-${new Date().toISOString().slice(0, 10)}.json`; l.click();
      setTimeout(() => URL.revokeObjectURL(u), 2000);
    }
    if (a === 'save') { read(); await saveState(); weather = null; closeSheet(); toast('Réglages enregistrés'); render(); }
    if (a === 'cutout-all') { await cutoutAll($('#cutStatus', sh), e.target.closest('button')); }
  };
}

/* ---------- événements ---------- */
document.addEventListener('click', e => {
  const t = e.target;
  const tab = t.closest('nav.tabs button'); if (tab) return setTab(tab.dataset.tab);
  const item = t.closest('[data-item]'); if (item) return openItem(item.dataset.item);
  const td = t.closest('[data-cat-todo]'); if (td) { ui.cat = ui.cat === 'todo' ? 'Tous' : 'todo'; return render(); }
  const cat = t.closest('[data-cat]'); if (cat) { ui.cat = cat.dataset.cat; return render(); }
  const qk = t.closest('[data-quick]');
  if (qk) { const q = QUICK[+qk.dataset.quick]; if (q[1] === 'photo') { ui.chatDraft = q[2]; $('#chatFile')?.click(); const ci = $('#chatIn'); if (ci) ci.value = q[2]; } else sendChat(q[2]); return; }
  const occ = t.closest('[data-occ]'); if (occ) { ui.context = $('#ctx')?.value || ''; ui.occasion = occ.dataset.occ; return render(); }
  const act = t.closest('[data-act]')?.dataset.act; if (!act || t.closest('.sheet')) return;
  if (FEATURE_ACTS[act]) return FEATURE_ACTS[act](t.closest('[data-act]'));
  const k = +t.closest('[data-act]').dataset.k, oid = t.closest('[data-act]').dataset.id;
  ({
    'add': () => $('#filePick').click(),
    'settings': openSettings,
    'profile': () => openProfile(false),
    'clear-chat': () => { ui.chat = []; try { localStorage.removeItem('vs_chat'); } catch {} render(); },
    'clear-anchor': () => { ui.anchor = null; render(); },
    'gen-outfits': genOutfits,
    'save-outfit': async () => { const o = ui.outfitsResult[k]; state.outfits.push({...o, id: uid(), occasion: ui.occasion, createdAt: now(), updatedAt: now(), wornDates: []}); ui.outfitsResult.splice(k, 1); await saveState(); toast('Tenue sauvegardée'); render(); },
    'wear-new': async () => { const o = ui.outfitsResult[k]; markWorn(o.itemIds); state.outfits.push({...o, id: uid(), occasion: ui.occasion, createdAt: now(), updatedAt: now(), wornDates: [now()]}); ui.outfitsResult.splice(k, 1); await saveState(); toast('Bonne journée'); render(); },
    'wear-outfit': async () => { const o = state.outfits.find(x => x.id === oid); if (!o) return; markWorn(o.itemIds); o.wornDates = [...(o.wornDates || []), now()]; o.updatedAt = now(); await saveState(); toast('Noté'); render(); },
    'del-outfit': async () => { if (!confirm('Supprimer cette tenue ?')) return; state.outfits = state.outfits.filter(x => x.id !== oid); state.tomb[oid] = now(); await saveState(); render(); },
    'gen-recos': genRecos,
    'g-connect': async () => { try { await gmailConnect(); toast('Gmail connecté'); render(); } catch (err) { toast(err.message, 4000); } },
    'm-purchases': mPurchases, 'm-import': mImport, 'm-promos': mPromos, 'm-news': mNews,
  })[act]?.();
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') {
    ui.q = e.target.value;
    const g = $('#grid'); if (g) { g.innerHTML = gridHTML(); hydrateImages(g); }
  }
});
$('#fab').onclick = () => $('#filePick').click();
$('#filePick').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) onPhoto(f); };
$('#btnSettings').onclick = openSettings;
$('#syncDot').onclick = () => syncNow({manual: true});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });

/* ---------- inclinaison 3D au toucher ---------- */
(() => {
  let el = null, sx = 0, sy = 0, moved = false;
  const max = () => el?.classList.contains('flip') ? 18 : 10;
  const set = (x, y) => {
    const r = el.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (x - r.left) / r.width)), py = Math.min(1, Math.max(0, (y - r.top) / r.height));
    const t = el.classList.contains('flip') ? el : el.querySelector('.ph') || el;
    t.style.setProperty('--ry', ((px - .5) * 2 * max()).toFixed(2) + 'deg');
    t.style.setProperty('--rx', ((.5 - py) * 2 * max()).toFixed(2) + 'deg');
    t.style.setProperty('--gx', (px * 100) + '%'); t.style.setProperty('--gy', (py * 100) + '%');
  };
  const reset = () => {
    if (!el) return;
    const t = el.classList.contains('flip') ? el : el.querySelector('.ph') || el;
    el.classList.remove('tilting'); t.style.removeProperty('--rx'); t.style.removeProperty('--ry');
    const e = el; setTimeout(() => delete e.dataset.dragged, 50); el = null;
  };
  document.addEventListener('pointerdown', e => {
    const t = e.target.closest('.tilt'); if (!t) return;
    el = t; sx = e.clientX; sy = e.clientY; moved = false; el.classList.add('tilting'); set(e.clientX, e.clientY);
  }, {passive: true});
  document.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && !(el && el.classList.contains('flip') && e.buttons)) {
      // à la souris : une seule carte inclinée, celle sous le curseur
      const t = e.target.closest('.item.tilt');
      if (t !== el) { reset(); if (!t) return; el = t; el.classList.add('tilting'); }
    }
    if (!el) return;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 12 && el.classList.contains('flip')) { moved = true; el.dataset.dragged = 1; }
    set(e.clientX, e.clientY);
  }, {passive: true});
  ['pointerup', 'pointercancel'].forEach(n => document.addEventListener(n, reset, {passive: true}));
  document.addEventListener('pointerout', e => { if (el && e.pointerType === 'mouse' && !el.contains(e.relatedTarget)) reset(); }, {passive: true});
})();

/* ---------- démarrage ---------- */
(async () => {
  // attend que tous les scripts de la page (dont features.js) soient chargés
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, {once: true}));
  await loadState();
  applyConfigFromState();
  if (S.syncKeys && ((S.geminiKey && !state.config?.geminiKey) || (S.googleClientId && !state.config?.googleClientId))) pushConfigToState();
  setTab('wardrobe');
  if (S.ghToken) syncNow();
  else if (!state.profile && !state.items.length) setTimeout(() => openProfile(true), 400);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
