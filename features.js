/* Vestiaire — fonctions complémentaires : envies, semaine, valise, stats, partage, Vinted. */
'use strict';

/* ---------- utilitaires ---------- */
const wishById = id => (state.wish || []).find(w => w.id === id);
const anyById = id => itemById(id) || wishById(id);
const tripById = id => (state.trips || []).find(t => t.id === id);
const priceNum = p => { const m = String(p || '').replace(/\s/g, '').replace(',', '.').match(/\d+(\.\d+)?/); return m ? +m[0] : 0; };
const DAYS_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const isoDay = d => d.toISOString().slice(0, 10);
function pickImage() {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = () => res(i.files[0] || null); i.click();
  });
}
function wishBrief() {
  return (state.wish || []).map(w => ({id: w.id, n: w.name, b: w.brand || undefined, m: w.model || undefined, c: w.cat,
    col: (w.colors || []).join('/') || undefined, p: w.price || undefined, prio: w.prio || undefined, ago: daysAgo(w.createdAt)}));
}
async function copyText(t, btn) {
  try { await navigator.clipboard.writeText(t); } catch {
    const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove();
  }
  if (btn) { const o = btn.textContent; btn.textContent = 'Copié'; setTimeout(() => btn.textContent = o, 1200); }
}
const wishNote = w => w ? `<div class="wishnote" data-wish="${w.id}">${thumb(w, 'wt')}<div><b>Dans tes envies</b><span>${esc([w.name, w.brand, w.price].filter(Boolean).join(' · '))}</span></div></div>` : '';

/* ---------- Shopping : envies + recos ---------- */
ui.shop = ui.shop || 'wish';
function vShop() {
  const n = (state.wish || []).length;
  return `<div class="seg" style="--seg:${ui.shop === 'recos' ? 1 : 0}">
      <button class="${ui.shop === 'wish' ? 'on' : ''}" data-shop="wish">Envies${n ? ` <span class="n">${n}</span>` : ''}</button>
      <button class="${ui.shop === 'recos' ? 'on' : ''}" data-shop="recos">Recos</button></div>
    ${ui.shop === 'recos' ? recosHTML() : wishHTML()}`;
}
function wishHTML() {
  const list = (state.wish || []).slice().sort((a, b) => (b.prio ? 1 : 0) - (a.prio ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
  return `<div class="card">
      <h2>Ajouter une envie</h2>
      <p class="muted" style="margin-top:0">Photo en magasin, étiquette, code-barres ou capture d'écran d'un site : l'IA reconnaît la pièce exacte et la garde ici. Les tenues, le styliste et les recos te la reproposent.</p>
      <div class="row"><button class="btn" style="flex:1" data-act="wish-scan">${ICONS.camera} Scanner</button><button class="btn ghost" data-act="wish-text">Écrire</button></div>
    </div>
    ${ui.busy.wish ? '<div class="loader">Reconnaissance de la pièce…</div>' : ''}
    ${list.length ? `<div class="items">${list.map((w, k) => `<div class="item tilt" style="--i:${Math.min(k, 16)}" data-wish="${w.id}">${thumb(w)}${w.prio ? '<span class="fav">★</span>' : ''}
      <div class="nm">${esc(w.name)}<small>${esc([w.brand, w.price].filter(Boolean).join(' · ') || w.cat)}</small></div></div>`).join('')}</div>`
      : '<p class="empty">Aucune envie pour l\'instant.</p>'}`;
}
const WISH_SCHEMA = `name (court et précis, ex "Pull col rond Nike Club"), brand, model (nom exact du modèle), ref (référence ou code article si lisible), barcode (chiffres du code-barres si lisibles, sinon ""), cat (une valeur parmi ${CATS.map(c => c.k).join(', ')}), sub, colors (liste), colorway, material, fit (parmi ${FITS.join(', ')} ou ""), price (prix affiché avec €, sinon ""), store (magasin ou site si identifiable), size (taille si visible), seasons, styles, box_2d (cadre [ymin,xmin,ymax,xmax] sur 0-1000 autour du produit s'il est visible sur la photo, sinon null)`;
async function addWish({file, text}) {
  ui.busy.wish = true; render();
  try {
    const parts = []; let big = null, im = null;
    if (file) { im = await fileToImage(file); big = scaled(im, 1400); parts.push(imgPart(big.toDataURL('image/jpeg', 0.85))); }
    parts.push({text: `Identifie le vêtement, la paire ou l'accessoire EXACT (photo en magasin, étiquette, code-barres, fiche produit ou capture d'écran d'un site). Lis la marque, le modèle, la référence et le prix s'ils sont visibles. Si plusieurs produits, prends le principal. N'invente pas de référence.
${text ? 'Indication de l\'utilisateur : ' + text : ''}
JSON : {${WISH_SCHEMA}}`});
    const d = await gemini(parts, {temperature: 0.1});
    const t = now();
    const w = {...normItem(d), id: uid(), ref: d.ref || d.barcode || '', price: d.price || '', store: d.store || '', size: d.size || '',
      target: '', notes: text && !file ? text : '', prio: false, createdAt: t, updatedAt: t};
    if (big) {
      let ph = Array.isArray(d.box_2d) ? crop(big, d.box_2d, 0.04, 900) : scaled(im, 900).toDataURL('image/jpeg', 0.82);
      if (S.cutout) ph = await cutoutSafe(ph, m => { const l = $('.loader'); if (l) l.textContent = m; });
      await setPhoto(w, 'front', ph);
    }
    state.wish = [...(state.wish || []), w];
    await saveState(); ui.busy.wish = false; render(); toast('Ajouté à tes envies');
    openWish(w.id);
  } catch (e) { ui.busy.wish = false; render(); toast(e.message, 4000); }
}
function openWishText() {
  const sh = openSheet(`<h2>Nouvelle envie</h2>
    <p class="muted" style="margin-top:0">Décris la pièce ou colle un lien produit.</p>
    <textarea class="i" id="w_txt" placeholder="Pull Nike Club rouge, col rond, taille M"></textarea>
    <button class="btn wide" style="margin-top:12px" id="w_go">Ajouter</button>`);
  $('#w_go', sh).onclick = () => { const v = $('#w_txt', sh).value.trim(); if (!v) return; closeSheet(); addWish({text: v}); };
  setTimeout(() => $('#w_txt', sh)?.focus(), 350);
}
function openWish(id) {
  const w = wishById(id); if (!w) return;
  const sh = openSheet(`
    <div class="sub-eyebrow">${esc([w.brand, w.store].filter(Boolean).join(' · ') || 'Envie')}</div>
    <h2>${esc(w.name)}</h2>
    <div class="stage"><div class="flip tilt solo" id="flip"><div class="face f" data-img="${w.id}">${CAT_EMOJI[w.cat] || ICONS.Haut}</div></div></div>
    <div class="row" style="margin:-4px 0 4px">${w.price ? `<span class="badge o">${esc(w.price)}</span>` : ''}${w.target ? `<span class="badge">visé ${esc(w.target)}</span>` : ''}${w.ref ? `<span class="badge">Réf. ${esc(w.ref)}</span>` : ''}<span class="badge">ajoutée il y a ${daysAgo(w.createdAt)} j</span></div>
    ${srcLinks([w.model || w.name, (w.colors || [])[0]].filter(Boolean).join(' '), w.brand)}
    <div class="row" style="margin-top:12px">
      <button class="btn sm" data-a="match">Avec quoi le porter ?</button>
      <button class="btn ghost sm" data-a="prio">${w.prio ? '★ Priorité' : '☆ Priorité'}</button>
      <button class="btn ghost sm" data-a="photo">${ICONS.camera} Photo</button>
      <button class="btn ghost sm" data-a="official">Photo officielle</button>
    </div>
    <label class="f">Nom</label><input class="i" id="w_name" value="${esc(w.name)}">
    <div class="grid2">
      <div><label class="f">Marque</label><input class="i" id="w_brand" value="${esc(w.brand)}"></div>
      <div><label class="f">Modèle</label><input class="i" id="w_model" value="${esc(w.model)}"></div>
      <div><label class="f">Prix vu</label><input class="i" id="w_price" value="${esc(w.price)}" placeholder="59,99 €"></div>
      <div><label class="f">Prix visé</label><input class="i" id="w_target" value="${esc(w.target)}" placeholder="40 €"></div>
      <div><label class="f">Catégorie</label><select class="i" id="w_cat">${CATS.map(c => `<option ${c.k === w.cat ? 'selected' : ''}>${c.k}</option>`).join('')}</select></div>
      <div><label class="f">Taille</label><input class="i" id="w_size" value="${esc(w.size)}"></div>
    </div>
    <label class="f">Couleurs</label><input class="i" id="w_colors" value="${esc((w.colors || []).join(', '))}">
    <label class="f">Notes</label><textarea class="i" id="w_notes" placeholder="Vu chez…, attendre les soldes…">${esc(w.notes)}</textarea>
    <div class="row" style="margin-top:14px"><button class="btn" style="flex:1" data-a="save">Enregistrer</button><button class="btn ghost" data-a="bought">Je l'ai acheté</button></div>
    <button class="btn danger wide" style="margin-top:10px" data-a="del">Retirer des envies</button>`);
  hydrateImages(sh);
  const read = () => Object.assign(w, {
    name: $('#w_name', sh).value.trim() || w.name, brand: $('#w_brand', sh).value.trim(), model: $('#w_model', sh).value.trim(),
    price: $('#w_price', sh).value.trim(), target: $('#w_target', sh).value.trim(), cat: $('#w_cat', sh).value,
    size: $('#w_size', sh).value.trim(), colors: arr($('#w_colors', sh).value), notes: $('#w_notes', sh).value, updatedAt: now()});
  sh.onclick = async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'save') { read(); await saveState(); closeSheet(); toast('Enregistré'); render(); }
    if (a === 'official') { read(); await saveState(); openOfficial(w, 'wish'); }
    if (a === 'prio') { w.prio = !w.prio; w.updatedAt = now(); await saveState(); e.target.closest('button').textContent = w.prio ? '★ Priorité' : '☆ Priorité'; render(); }
    if (a === 'photo') {
      const f = await pickImage(); if (!f) return;
      let du = scaled(await fileToImage(f), 900).toDataURL('image/jpeg', 0.82);
      if (S.cutout) du = await cutoutSafe(du, m => toast(m, 1500));
      await setPhoto(w, 'front', du); await saveState();
      const ph = $('[data-img]', sh); ph.style.backgroundImage = `url("${du}")`; ph.querySelectorAll('svg').forEach(x => x.remove()); render();
    }
    if (a === 'match') {
      read(); closeSheet(); setTab('stylist');
      sendChat(`J'ai dans mes envies : ${[w.name, w.brand, w.model, (w.colors || []).join('/'), w.price].filter(Boolean).join(', ')}. Avec quelles pièces de ma garde-robe ça irait, combien de tenues ça débloque, et est-ce que ça fait doublon ?`);
    }
    if (a === 'bought') {
      read();
      const t = now();
      const it = {id: uid(), name: w.name, cat: w.cat, sub: w.sub, colors: w.colors, brand: w.brand, material: w.material, model: w.model,
        colorway: w.colorway, fit: w.fit, pattern: w.pattern, seasons: w.seasons, styles: w.styles, size: w.size, price: w.price,
        notes: w.notes, fav: false, worn: 0, source: 'wish', createdAt: t, updatedAt: t};
      const du = await getImg(w.id); if (du) await setPhoto(it, 'front', du);
      state.items.push(it);
      state.wish = state.wish.filter(x => x.id !== w.id); state.tomb[w.id] = t;
      await saveState(); closeSheet(); toast('Ajouté à ta garde-robe'); render();
    }
    if (a === 'del') {
      if (!confirm(`Retirer « ${w.name} » ?`)) return;
      state.wish = state.wish.filter(x => x.id !== w.id); state.tomb[w.id] = now();
      await idb.del('img:' + w.id); imgCache.delete(w.id);
      await saveState(); closeSheet(); render();
    }
  };
}

/* ---------- météo sur plusieurs jours ---------- */
async function forecastDays(lat, lon, start, end) {
  const range = start ? `&start_date=${start}&end_date=${end}` : '&forecast_days=7';
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto${range}`;
  const d = await (await fetch(u)).json();
  if (!d.daily) throw new Error('Pas de prévision');
  return d.daily.time.map((t, k) => ({date: t, code: d.daily.weather_code[k], max: Math.round(d.daily.temperature_2m_max[k]),
    min: Math.round(d.daily.temperature_2m_min[k]), rain: d.daily.precipitation_probability_max[k] ?? 0}));
}

/* ---------- Tenues : semaine + valises ---------- */
function plannerHTML() {
  const p = state.plan, today = isoDay(new Date());
  const days = (p?.days || []).filter(d => d.date >= today);
  const trips = (state.trips || []).slice().sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  return `<div class="card">
      <div class="row" style="justify-content:space-between;align-items:baseline"><h2>Ta semaine</h2>${days.length ? '<button class="btn ghost sm" data-act="week">Refaire</button>' : ''}</div>
      ${days.length ? `<div class="week">${days.map(d => {
        const its = (d.itemIds || []).map(itemById).filter(Boolean).slice(0, 4);
        const dt = new Date(d.date + 'T12:00');
        return `<button class="day ${d.date === today ? 'today' : ''}" data-day="${d.date}">
          <span class="dn">${d.date === today ? 'Auj.' : DAYS_FR[dt.getDay()]} <small>${dt.getDate()}</small></span>
          <span class="dw">${d.code != null ? wIcon(d.code) : ''} ${d.max != null ? d.min + '°/' + d.max + '°' : ''}</span>
          <span class="mini">${its.map(i => thumb(i, '')).join('')}</span>
          <span class="dt">${esc(d.title || d.occasion || '')}</span></button>`;
      }).join('')}</div>` : `<p class="muted" style="margin-top:0">7 tenues, une par jour, selon la météo et ton emploi du temps. Pas deux fois la même pièce deux jours de suite.</p>
        <button class="btn wide" data-act="week" ${state.items.length < 3 ? 'disabled' : ''}>Planifier ma semaine</button>`}
    </div>
    <div class="card">
      <h2>Valises</h2>
      ${trips.length ? `<div class="trips">${trips.map(tr => {
        const tot = (tr.result?.sections || []).reduce((s, x) => s + x.items.length, 0);
        const ok = Object.values(tr.checked || {}).filter(Boolean).length;
        return `<button class="trip" data-trip="${tr.id}"><span class="tt">${esc(tr.dest)}</span><span class="muted">${tr.start ? new Date(tr.start + 'T12:00').toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'}) + ' · ' : ''}${tr.days} jours</span>
          <span class="prog"><i style="width:${tot ? Math.round(ok / tot * 100) : 0}%"></i></span><span class="muted">${ok}/${tot} prêts</span></button>`;
      }).join('')}</div>` : '<p class="muted" style="margin-top:0">Destination et dates : la liste complète, de tes pièces aux chaussettes, à la crème solaire et aux papiers.</p>'}
      <button class="btn ${trips.length ? 'ghost' : ''} wide" data-act="trip-new" style="margin-top:${trips.length ? 12 : 0}px">Préparer une valise</button>
    </div>
    ${ui.busy.week ? '<div class="loader">Planification de la semaine…</div>' : ''}
    ${ui.busy.trip ? `<div class="loader">${esc(ui.busy.trip)}</div>` : ''}`;
}
function openWeekForm() {
  const sh = openSheet(`<h2>Ta semaine</h2>
    <p class="muted" style="margin-top:0">Dis ce que tu fais chaque jour, l'IA s'adapte (optionnel).</p>
    <textarea class="i" id="wk_ctx" placeholder="Lun-mer cours, jeu entretien, ven salle puis soirée, week-end tranquille">${esc(state.plan?.context || state.profile?.lifestyle || '')}</textarea>
    <button class="btn wide" style="margin-top:12px" id="wk_go">Composer 7 tenues</button>`);
  $('#wk_go', sh).onclick = () => { const c = $('#wk_ctx', sh).value.trim(); closeSheet(); genWeek(c); };
}
async function genWeek(context) {
  ui.busy.week = true; render();
  try {
    let fc = null; try { fc = await forecastDays(S.lat, S.lon); } catch {}
    const start = new Date();
    const dates = fc ? fc.map(f => f.date) : [...Array(7)].map((_, k) => isoDay(new Date(start.getTime() + k * 864e5)));
    const prompt = `Tu es son styliste perso. ${profileBrief()}
Planifie 7 tenues, une par jour, avec UNIQUEMENT sa garde-robe (JSON, w = nb de ports, lw = porté il y a N jours) :
${JSON.stringify(wardrobeBrief())}
Sa liste d'envies (pièces qu'il veut acheter) : ${JSON.stringify(wishBrief())}
Jours et météo à ${S.place} : ${JSON.stringify(fc || dates.map(d => ({date: d})))}
${context ? 'Son emploi du temps : ' + context : ''}
Règles :
- Une tenue = haut + bas (ou pièce "Tenue") + chaussures + veste si la météo le demande. Ids présents dans la liste uniquement.
- Jamais la même pièce de haut ou de bas deux jours de suite. Les chaussures et vestes peuvent revenir.
- Fais tourner toute la garde-robe, sors les pièces peu portées. Adapte à l'occasion de chaque jour.
- Si une pièce de ses envies compléterait nettement une tenue, mets son id dans wishId (sinon "").
JSON : {"days":[{"date":"YYYY-MM-DD","occasion":"","title":"nom court","itemIds":[],"tip":"1 phrase","wishId":""}]}`;
    const d = await gemini([{text: prompt}], {temperature: 0.7});
    const days = (d.days || []).map((x, k) => ({...(fc?.[k] || {}), ...x, date: x.date || dates[k],
      itemIds: (x.itemIds || []).filter(itemById), wishId: wishById(x.wishId) ? x.wishId : ''}))
      .map(x => ({...x, ...(fc?.find(f => f.date === x.date) || {})})).filter(x => x.itemIds.length);
    if (!days.length) throw new Error("L'IA n'a rien proposé de valable, réessaie");
    state.plan = {at: now(), context, days}; state.planAt = now();
    await saveState(); toast('Semaine prête');
  } catch (e) { toast(e.message, 4000); }
  ui.busy.week = false; render();
}
function openDay(date) {
  const d = (state.plan?.days || []).find(x => x.date === date); if (!d) return;
  const dt = new Date(date + 'T12:00');
  const o = {title: d.title, itemIds: d.itemIds, why: d.occasion ? `Pour : ${d.occasion}` : '', tip: d.tip, wishId: d.wishId};
  const sh = openSheet(`<div class="sub-eyebrow">${dt.toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'})}${d.max != null ? ` · ${wIcon(d.code)} ${d.min}° / ${d.max}° · pluie ${d.rain}%` : ''}</div>
    <h2>${esc(d.title || 'Tenue')}</h2>
    <div class="collage big">${o.itemIds.map(itemById).filter(Boolean).map(i => `<div class="pc">${thumb(i, '')}<small>${esc(i.name)}</small></div>`).join('')}</div>
    ${o.why ? `<div class="why">${esc(o.why)}</div>` : ''}${o.tip ? `<div class="tip">${esc(o.tip)}</div>` : ''}
    ${wishNote(wishById(o.wishId))}
    <div class="row" style="margin-top:14px"><button class="btn sm" data-a="wear">Je la porte</button><button class="btn ghost sm" data-a="share">Partager</button><button class="btn ghost sm" data-a="save">Sauvegarder</button></div>`);
  hydrateImages(sh);
  sh.onclick = async e => {
    const w = e.target.closest('[data-wish]'); if (w) { openWish(w.dataset.wish); return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'wear') { markWorn(o.itemIds); await saveState(); toast('Noté'); closeSheet(); render(); }
    if (a === 'share') shareOutfit(o);
    if (a === 'save') { state.outfits.push({...o, id: uid(), createdAt: now(), updatedAt: now(), wornDates: []}); await saveState(); toast('Tenue sauvegardée'); }
  };
}

const TRIP_ACTS = ['Plage', 'Piscine', 'Soirées', 'Restaurant chic', 'Sport', 'Randonnée', 'Visites en ville', 'Business', 'Montagne / ski'];
function openTripForm() {
  const tomorrow = isoDay(new Date(Date.now() + 864e5));
  const sh = openSheet(`<h2>Préparer une valise</h2>
    <label class="f">Destination</label><input class="i" id="t_dest" placeholder="Saint-Martin (Antilles)">
    <div class="grid2">
      <div><label class="f">Départ</label><input class="i" type="date" id="t_start" value="${tomorrow}"></div>
      <div><label class="f">Nombre de jours</label><input class="i" id="t_days" inputmode="numeric" value="8"></div>
    </div>
    <label class="f">Au programme</label><div class="chips" style="flex-wrap:wrap">${TRIP_ACTS.map(x => `<button class="chip" data-ta="${x}">${x}</button>`).join('')}</div>
    <div class="grid2">
      <div><label class="f">Lessive sur place</label><div class="chips"><button class="chip" data-tl="oui">Oui</button><button class="chip on" data-tl="non">Non</button></div></div>
      <div><label class="f">Bagage</label><div class="chips"><button class="chip" data-tb="cabine">Cabine</button><button class="chip on" data-tb="soute">Soute</button></div></div>
    </div>
    <label class="f">Précision (optionnel)</label><input class="i" id="t_note" placeholder="Mariage le samedi, location de bateau…">
    <button class="btn wide" style="margin-top:16px" id="t_go">Préparer ma valise</button>`);
  sh.querySelectorAll('[data-ta]').forEach(b => b.onclick = () => b.classList.toggle('on'));
  ['tl', 'tb'].forEach(k => sh.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => { sh.querySelectorAll(`[data-${k}]`).forEach(x => x.classList.remove('on')); b.classList.add('on'); }));
  $('#t_go', sh).onclick = () => {
    const f = {dest: $('#t_dest', sh).value.trim(), start: $('#t_start', sh).value, days: Math.max(1, Math.min(30, parseInt($('#t_days', sh).value) || 7)),
      acts: $$('[data-ta].on', sh).map(b => b.dataset.ta), laundry: $('[data-tl].on', sh).dataset.tl === 'oui',
      bag: $('[data-tb].on', sh).dataset.tb, note: $('#t_note', sh).value.trim()};
    if (!f.dest) return toast('Indique la destination');
    closeSheet(); genTrip(f);
  };
  setTimeout(() => $('#t_dest', sh)?.focus(), 350);
}
async function genTrip(f) {
  ui.busy.trip = 'Recherche de la destination…'; setTab('outfits');
  try {
    const geo = await gemini([{text: `Destination de voyage : "${f.dest}". Donne ses coordonnées et son contexte. JSON : {"place":"nom clair","country":"","lat":0,"lon":0,"plugs":"type de prises électriques","currency":"","notes":"spécificités utiles pour faire sa valise (climat habituel, saison des pluies, code vestimentaire, moustiques…)"}`}], {temperature: 0.1});
    let fc = null;
    const end = isoDay(new Date(new Date(f.start + 'T12:00').getTime() + (f.days - 1) * 864e5));
    const ahead = (new Date(f.start + 'T12:00') - Date.now()) / 864e5;
    if (Number.isFinite(+geo.lat) && ahead < 14) {
      ui.busy.trip = 'Prévisions météo…'; render();
      const lastOk = isoDay(new Date(Date.now() + 15 * 864e5));
      try { fc = await forecastDays(geo.lat, geo.lon, f.start, end < lastOk ? end : lastOk); } catch {}
    }
    ui.busy.trip = 'Préparation de la liste…'; render();
    const prompt = `Prépare sa valise. ${profileBrief()}
Voyage : ${geo.place || f.dest}${geo.country ? ', ' + geo.country : ''}, du ${f.start} au ${end} (${f.days} jours, ${f.days - 1} nuits).
Infos destination : ${geo.notes || ''} Prises : ${geo.plugs || '?'}. Monnaie : ${geo.currency || '?'}.
Météo : ${fc ? JSON.stringify(fc) + ' (prévisions réelles)' : 'pas de prévision disponible, base-toi sur le climat habituel à cette période et écris-le dans "climate" en précisant que c\'est une estimation'}.
Au programme : ${f.acts.join(', ') || 'non précisé'}. ${f.note ? 'Précision : ' + f.note + '.' : ''}
Lessive sur place : ${f.laundry ? 'oui' : 'non'}. Bagage : ${f.bag}${f.bag === 'cabine' ? ' (liquides 100 ml max, poids limité : réduis le nombre de pièces)' : ''}.
Sa garde-robe (JSON) : ${JSON.stringify(wardrobeBrief())}
Ses envies (pièces qu'il veut acheter) : ${JSON.stringify(wishBrief())}
Règles :
- Section "Vêtements" : UNIQUEMENT ses pièces, avec itemId. Choisis des pièces qui se combinent entre elles, adaptées au climat et au programme.
- Calcule les quantités : sous-vêtements et chaussettes = nombre de jours + 1 sans lessive, environ la moitié avec lessive. Maillots, tenues de sport, pyjama selon le programme.
- Couvre tout : sous-vêtements et chaussettes, chaussures (ses paires avec itemId + tongs/claquettes si plage), plage/activités, trousse de toilette, santé (crème solaire indice adapté, anti-moustique, pharmacie de base), documents (pièce d'identité ou passeport selon la destination, carte bancaire, assurance), tech (chargeurs, adaptateur si les prises diffèrent de la France, batterie).
- "buy" : ce qui lui manque pour ce voyage. Si une pièce de ses envies convient, mets son wishId.
- "days" : une tenue par jour avec ses itemIds.
- Libellés courts, en français, pas de markdown.
JSON : {"climate":"","summary":"1-2 phrases","sections":[{"title":"","items":[{"label":"","qty":1,"itemId":"","note":""}]}],"buy":[{"label":"","why":"","wishId":""}],"days":[{"day":1,"title":"","itemIds":[]}],"tips":[""]}`;
    const r = await gemini([{text: prompt}], {temperature: 0.4});
    r.sections = (r.sections || []).map(s => ({title: s.title, items: (s.items || []).map(x => ({...x, itemId: itemById(x.itemId) ? x.itemId : ''}))})).filter(s => s.items.length);
    r.days = (r.days || []).map(d => ({...d, itemIds: (d.itemIds || []).filter(itemById)}));
    r.buy = (r.buy || []).map(b => ({...b, wishId: wishById(b.wishId) ? b.wishId : ''}));
    if (!r.sections.length) throw new Error("L'IA n'a pas produit de liste, réessaie");
    const t = now();
    const trip = {id: uid(), dest: geo.place || f.dest, country: geo.country || '', start: f.start, days: f.days, form: f,
      forecast: !!fc, result: r, checked: {}, createdAt: t, updatedAt: t};
    state.trips = [...(state.trips || []), trip];
    await saveState(); ui.busy.trip = false; render(); openTrip(trip.id);
  } catch (e) { ui.busy.trip = false; render(); toast(e.message, 4500); }
}
function openTrip(id) {
  const tr = tripById(id); if (!tr) return;
  const r = tr.result || {};
  const tot = (r.sections || []).reduce((s, x) => s + x.items.length, 0);
  const sh = openSheet(`
    <div class="sub-eyebrow">${tr.start ? new Date(tr.start + 'T12:00').toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'}) + ' · ' : ''}${tr.days} jours${tr.country ? ' · ' + esc(tr.country) : ''}</div>
    <h2>${esc(tr.dest)}</h2>
    ${r.climate ? `<div class="weather small"><span class="muted">${esc(r.climate)}${tr.forecast ? '' : ''}</span></div>` : ''}
    ${r.summary ? `<p class="why">${esc(r.summary)}</p>` : ''}
    <div class="prog big"><i id="tp" style="width:0%"></i></div><p class="muted" id="tpl" style="margin:6px 0 0"></p>
    ${(r.sections || []).map((s, si) => `<div class="card list"><h3>${esc(s.title)}</h3>
      ${s.items.map((x, xi) => {
        const key = si + ':' + xi, it = x.itemId && itemById(x.itemId);
        return `<label class="chk ${tr.checked?.[key] ? 'on' : ''}"><input type="checkbox" data-k="${key}" ${tr.checked?.[key] ? 'checked' : ''}>
          ${it ? thumb(it, 'ct') : ''}<span class="lb">${esc(it ? it.name : x.label)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span>${x.qty > 1 ? `<span class="q">×${x.qty}</span>` : ''}</label>`;
      }).join('')}</div>`).join('')}
    ${(r.buy || []).length ? `<div class="card list"><h3>À acheter avant de partir</h3>${r.buy.map(b => {
      const w = wishById(b.wishId);
      return w ? wishNote(w) : `<div class="buy"><b>${esc(b.label)}</b>${b.why ? `<small>${esc(b.why)}</small>` : ''}${srcLinks(b.label, '')}</div>`;
    }).join('')}</div>` : ''}
    ${(r.days || []).length ? `<details class="card list"><summary><h3 style="display:inline">Tenues jour par jour</h3></summary>${r.days.map(d => `<div class="tday"><b>Jour ${d.day}</b> ${esc(d.title || '')}
      <div class="collage">${d.itemIds.map(itemById).filter(Boolean).map(i => `<div class="pc">${thumb(i, '')}<small>${esc(i.name)}</small></div>`).join('')}</div></div>`).join('')}</details>` : ''}
    ${(r.tips || []).length ? `<div class="card list"><h3>Conseils</h3>${r.tips.map(t => `<p class="why" style="margin:6px 0">${esc(t)}</p>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:6px"><button class="btn ghost sm" data-a="reset">Tout décocher</button><button class="btn danger sm" data-a="del">Supprimer la valise</button></div>`);
  hydrateImages(sh);
  const paint = () => {
    const ok = Object.values(tr.checked || {}).filter(Boolean).length;
    $('#tp', sh).style.width = (tot ? ok / tot * 100 : 0) + '%';
    $('#tpl', sh).textContent = ok === tot && tot ? 'Valise bouclée' : `${ok} / ${tot} prêts`;
  };
  setTimeout(paint, 80);
  let tm;
  sh.onchange = e => {
    const k = e.target.dataset?.k; if (k == null) return;
    tr.checked = {...(tr.checked || {}), [k]: e.target.checked}; tr.updatedAt = now();
    e.target.closest('.chk').classList.toggle('on', e.target.checked); paint();
    clearTimeout(tm); tm = setTimeout(() => saveState(), 800);
  };
  sh.onclick = async e => {
    const w = e.target.closest('[data-wish]'); if (w) { openWish(w.dataset.wish); return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'reset') { tr.checked = {}; tr.updatedAt = now(); await saveState(); openTrip(id); }
    if (a === 'del') { if (!confirm('Supprimer cette valise ?')) return; state.trips = state.trips.filter(x => x.id !== id); state.tomb[id] = now(); await saveState(); closeSheet(); render(); }
  };
}

/* ---------- statistiques ---------- */
function bars(map, max = 8) {
  const e = Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, max);
  const top = e[0]?.[1] || 1;
  return e.map(([k, v], i) => `<div class="bar" style="--d:${i * 50}ms"><span>${esc(k)}</span><i><b style="--w:${Math.max(4, v / top * 100)}%"></b></i><em>${v}</em></div>`).join('') || '<p class="muted">Pas encore de données.</p>';
}
function openStats() {
  const its = state.items;
  const count = f => its.reduce((m, i) => { [].concat(f(i) || []).forEach(k => { if (k) { k = String(k).trim(); k = k[0].toUpperCase() + k.slice(1).toLowerCase(); m[k] = (m[k] || 0) + 1; } }); return m; }, {});
  const wornList = its.filter(i => i.worn).sort((a, b) => b.worn - a.worn).slice(0, 5);
  const priced = its.filter(i => priceNum(i.price));
  const value = priced.reduce((s, i) => s + priceNum(i.price), 0);
  const cpw = priced.map(i => ({i, c: priceNum(i.price) / Math.max(1, i.worn || 0)})).sort((a, b) => b.c - a.c);
  const sleeping = its.filter(i => !i.worn && daysAgo(i.createdAt) >= 30 || (i.lastWorn && daysAgo(i.lastWorn) >= 120));
  const totalWorn = its.reduce((s, i) => s + (i.worn || 0), 0);
  const row = (i, right) => `<div class="srow" data-open="${i.id}">${thumb(i, 'ct')}<span class="lb">${esc(i.name)}<small>${esc(i.brand || i.cat)}</small></span><span class="q">${right}</span></div>`;
  const sh = openSheet(`<h2>Statistiques</h2>
    <div class="stats">
      <div class="stat"><b>${its.length}</b><span>pièces</span></div>
      <div class="stat"><b>${totalWorn}</b><span>ports notés</span></div>
      <div class="stat"><b>${value ? Math.round(value) + '€' : '—'}</b><span>valeur${priced.length < its.length ? ' (partielle)' : ''}</span></div>
    </div>
    <div class="card list"><h3>Les plus portées</h3>${wornList.length ? wornList.map(i => row(i, i.worn + '×')).join('') : '<p class="muted">Touche « Portée aujourd\'hui » sur une pièce ou une tenue pour alimenter les stats.</p>'}</div>
    <div class="card list"><h3>Couleurs</h3>${bars(count(i => (i.colors || []).slice(0, 2)))}</div>
    <div class="card list"><h3>Marques</h3>${bars(count(i => i.brand), 6)}</div>
    <div class="card list"><h3>Catégories</h3>${bars(count(i => i.cat), 6)}</div>
    <div class="card list"><h3>Coût par port</h3><p class="muted" style="margin-top:0">Prix ÷ nombre de ports. Plus c'est haut, moins la pièce est rentabilisée.</p>
      ${cpw.length ? cpw.slice(0, 6).map(x => row(x.i, x.c.toFixed(x.c < 10 ? 1 : 0) + ' €')).join('') : '<p class="muted">Ajoute le prix dans la fiche des pièces (les achats importés de Gmail l\'ont déjà).</p>'}</div>
    <div class="card list"><h3>Qui dorment</h3><p class="muted" style="margin-top:0">Jamais portées depuis 30 jours, ou pas sorties depuis 4 mois.</p>
      ${sleeping.length ? sleeping.slice(0, 10).map(i => row(i, `<button class="btn ghost sm" data-vinted="${i.id}">Vendre</button>`)).join('') : '<p class="muted">Rien qui dort. Bien.</p>'}</div>`);
  hydrateImages(sh);
  sh.onclick = e => {
    const v = e.target.closest('[data-vinted]'); if (v) { openVinted(itemById(v.dataset.vinted)); return; }
    const o = e.target.closest('[data-open]'); if (o) openItem(o.dataset.open);
  };
}

/* ---------- partage d'une tenue en image ---------- */
async function shareOutfit(o) {
  const its = (o.itemIds || []).map(itemById).filter(Boolean);
  if (!its.length) return;
  toast('Préparation de l\'image…', 1500);
  try { await document.fonts.load('80px "Instrument Serif"'); await document.fonts.load('600 28px Inter'); } catch {}
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#F5F2EC'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#8C877D'; x.font = '600 26px Inter, sans-serif'; x.letterSpacing = '4px';
  x.fillText((o.occasion || 'TENUE DU JOUR').toUpperCase(), 80, 120);
  x.letterSpacing = '0px';
  x.fillStyle = '#16150F'; x.font = '84px "Instrument Serif", Georgia, serif';
  x.fillText(String(o.title || 'Ma tenue').slice(0, 26), 80, 210);
  const n = its.length, cols = n <= 1 ? 1 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const gx = 80, gy = 270, gw = W - 160, gh = H - gy - 150, gap = 28;
  const cw = (gw - gap * (cols - 1)) / cols, ch = Math.min((gh - gap * (rows - 1)) / rows, cw * 1.25);
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
  for (let k = 0; k < n; k++) {
    const it = its[k], cx = gx + (k % cols) * (cw + gap), cy = gy + Math.floor(k / cols) * (ch + gap);
    x.save(); x.shadowColor = 'rgba(22,21,15,.14)'; x.shadowBlur = 40; x.shadowOffsetY = 16;
    x.fillStyle = '#FFFFFF'; rr(cx, cy, cw, ch, 32); x.fill(); x.restore();
    const src = await getImg(it.id);
    if (src) {
      const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
      if (im) {
        const pad = 30, bw = cw - pad * 2, bh = ch - pad * 2 - 50, s = Math.min(bw / im.width, bh / im.height);
        x.save(); rr(cx, cy, cw, ch, 32); x.clip();
        x.drawImage(im, cx + pad + (bw - im.width * s) / 2, cy + pad + (bh - im.height * s) / 2, im.width * s, im.height * s); x.restore();
      }
    }
    x.fillStyle = '#16150F'; x.font = '600 24px Inter, sans-serif';
    x.fillText(String(it.brand || it.name).slice(0, 28), cx + 26, cy + ch - 30);
  }
  x.fillStyle = '#8C877D'; x.font = '500 24px Inter, sans-serif';
  x.fillText('Vestiaire · ' + new Date().toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'}), 80, H - 70);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
  const file = new File([blob], 'tenue.jpg', {type: 'image/jpeg'});
  try {
    if (navigator.canShare?.({files: [file]})) { await navigator.share({files: [file], title: o.title || 'Ma tenue'}); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'tenue.jpg'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- annonce Vinted ---------- */
async function openVinted(it) {
  if (!it) return;
  const sh = openSheet(`<div class="sub-eyebrow">Vinted</div><h2>Annonce</h2><div class="loader">Rédaction de l'annonce…</div>`);
  try {
    const parts = [];
    for (const sl of ['front', 'back', 'label']) { const du = await getImg(slotKey(it.id, sl)); if (du) parts.push({text: `Photo ${SLOTS[sl]} :`}, imgPart(du)); }
    parts.push({text: `Rédige une annonce Vinted en français pour cette pièce.
Fiche : ${JSON.stringify({nom: it.name, marque: it.brand, modele: it.model, type: it.sub || it.cat, couleurs: it.colors, coupe: it.fit, matiere: it.material, taille: it.size, dos: it.backNote, prix_achat: it.price, nb_ports: it.worn || 0})}
Règles : titre de 60 caractères max (marque + type + couleur + taille). Description de 4 à 6 lignes : état, coupe et conseil de taille, matière, détails visibles (dos, motif). Ton simple, pas de superlatifs, pas d'emoji. État parmi : Neuf avec étiquette, Neuf sans étiquette, Très bon état, Bon état, Satisfaisant (déduis-le des photos et du nombre de ports). Prix conseillé pour vendre en moins de 2 semaines, avec une fourchette, en tenant compte de la marque et du prix d'achat s'il est connu. Catégorie Vinted (chemin). 3 conseils photo courts.
JSON : {"title":"","description":"","condition":"","price":"","range":"","category":"","tips":[""]}`});
    const d = await gemini(parts, {temperature: 0.4});
    sh.innerHTML = `<button class="icon-btn x" data-close>✕</button>
      <div class="sub-eyebrow">Vinted</div><h2>Annonce</h2>
      <div class="copy"><label class="f">Titre</label><div class="cbox" id="v_t">${esc(d.title)}</div><button class="btn ghost sm" data-copy="v_t">Copier</button></div>
      <div class="copy"><label class="f">Description</label><div class="cbox" id="v_d">${esc(d.description)}</div><button class="btn ghost sm" data-copy="v_d">Copier</button></div>
      <div class="grid2">
        <div><label class="f">État</label><div class="cbox">${esc(d.condition)}</div></div>
        <div><label class="f">Prix conseillé</label><div class="cbox"><b>${esc(d.price)}</b> <span class="muted">${esc(d.range || '')}</span></div></div>
      </div>
      <label class="f">Catégorie</label><div class="cbox">${esc(d.category)}</div>
      ${(d.tips || []).length ? `<div class="tip" style="margin-top:14px">${d.tips.map(esc).join('<br>')}</div>` : ''}
      <p class="muted">Le prix est une estimation de l'IA, compare avec des annonces similaires.</p>
      <a class="btn wide" style="margin-top:8px;text-decoration:none" target="_blank" rel="noopener" href="https://www.vinted.fr/items/new">Ouvrir Vinted</a>`;
    sh.onclick = e => { const b = e.target.closest('[data-copy]'); if (b) copyText($('#' + b.dataset.copy, sh).textContent, b); };
  } catch (e) { $('.loader', sh).outerHTML = `<p class="err-t">${esc(e.message)}</p>`; }
}

/* ---------- fond blanc (détourage sur l'appareil) ---------- */
let bgLib = null;
const bgLoad = () => bgLib || (bgLib = import('./lib/bg.mjs').catch(e => { bgLib = null; throw e; }));
async function cutout(dataUrl, onMsg) {
  onMsg?.('Préparation du détourage…');
  const {removeBackground} = await bgLoad();
  const blob = await (await fetch(dataUrl)).blob();
  let dl = false;
  const out = await removeBackground(blob, {publicPath: new URL('bgdata/', location.href).href, model: 'small', output: {format: 'image/png'},
    progress: (k, a, b) => { if (String(k).startsWith('fetch') && b > 2e6) { dl = true; onMsg?.(`Téléchargement du modèle (une seule fois) ${Math.round(a / b * 100)} %`); } else if (!dl || a >= b) onMsg?.('Détourage…'); }});
  const im = await createImageBitmap(out);
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1, on = 0, tot = 0;
  for (let y = 0; y < c.height; y += 2) for (let xx = 0; xx < c.width; xx += 2) {
    tot++; if (d[(y * c.width + xx) * 4 + 3] > 60) { on++; if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0 || on / tot < 0.03) throw new Error('Aucune pièce détectée sur la photo');
  const bw = x1 - x0 + 2, bh = y1 - y0 + 2, W = 900, H = 1125, pad = 0.09;
  const s = Math.min(W * (1 - 2 * pad) / bw, H * (1 - 2 * pad) / bh);
  const o = document.createElement('canvas'); o.width = W; o.height = H;
  const ox = o.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, W, H);
  ox.shadowColor = 'rgba(22,21,15,.13)'; ox.shadowBlur = 36; ox.shadowOffsetY = 16;
  ox.drawImage(c, x0, y0, bw, bh, (W - bw * s) / 2, (H - bh * s) / 2, bw * s, bh * s);
  return o.toDataURL('image/jpeg', 0.88);
}
async function cutoutSafe(dataUrl, onMsg) {
  try { return await cutout(dataUrl, onMsg); }
  catch (e) { console.warn('cutout', e); onMsg?.('Fond blanc impossible sur cette photo, photo d\'origine gardée'); return dataUrl; }
}
async function focusCrop(dataUrl, name) {
  // recadre sur la pièce avant le détourage, pour écarter le décor (affiche, meuble, autre vêtement)
  if (!S.geminiKey) return dataUrl;
  try {
    const d = await gemini([imgPart(dataUrl), {text: `Cadre uniquement la pièce principale${name ? ' (' + name + ')' : ''}, sans le décor ni les autres objets. JSON : {"box_2d":[ymin,xmin,ymax,xmax]} sur 0-1000.`}], {temperature: 0});
    const b = d.box_2d || d[0]?.box_2d;
    if (!Array.isArray(b) || (b[2] - b[0]) * (b[3] - b[1]) > 960000) return dataUrl;
    const im = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = dataUrl; });
    return crop(scaled(im, 1400), b, 0.05, 1000);
  } catch { return dataUrl; }
}
async function cutoutItem(it, sh) {
  const st = $('#slotStatus', sh); let n = 0;
  for (const sl of ['front', 'back', 'detail', 'detail2']) {
    const key = slotKey(it.id, sl), du = await getImg(key); if (!du) continue;
    try {
      st.textContent = `${SLOTS[sl]} · cadrage…`; st.className = 'status-line';
      const out = await cutout(await focusCrop(du, it.name), m => { st.textContent = `${SLOTS[sl]} · ${m}`; st.className = 'status-line'; });
      await setPhoto(it, sl, out); n++;
      sh.querySelectorAll(`[data-img="${key}"]`).forEach(ph => { ph.style.backgroundImage = `url("${out}")`; });
    } catch (e) { st.textContent = `${SLOTS[sl]} : ${e.message}`; st.className = 'status-line err-t'; }
  }
  if (n) { await saveState(); st.textContent = `✓ ${n} photo(s) sur fond blanc`; st.className = 'status-line ok-t'; render(); }
}
async function cutoutAll(st, btn) {
  if (btn) btn.disabled = true;
  const list = [...state.items, ...(state.wish || [])].filter(i => !i.cut);
  let k = 0;
  for (const it of list) {
    k++;
    for (const sl of ['front', 'back', 'detail', 'detail2']) {
      const key = slotKey(it.id, sl), du = await getImg(key); if (!du) continue;
      try { const out = await cutout(await focusCrop(du, it.name), m => { st.textContent = `${k}/${list.length} ${it.name} · ${m}`; }); await setPhoto(it, sl, out); } catch {}
    }
    it.cut = true;
  }
  await saveState(); st.textContent = `✓ ${list.length} pièce(s) traitée(s)`; st.className = 'status-line ok-t';
  if (btn) btn.disabled = false; render();
}
function sizeHint(cat) {
  const p = state.profile || {};
  return cat === 'Bas' ? (p.sizeBottom || '') : cat === 'Chaussures' ? (p.shoe || '') : (p.sizeTop || '');
}
function missingHTML(it) {
  const isShoe = it.cat === 'Chaussures', acc = it.cat === 'Accessoire';
  const miss = [];
  if (!it.size && !acc) miss.push(['e_size', isShoe ? 'pointure' : 'taille']);
  if (!it.fit && !isShoe && !acc) miss.push(['fitchips', 'coupe']);
  if (!it.material) miss.push(['e_mat', 'matière']);
  if (!it.rev?.back && !it.backNote) miss.push(['backslot', 'dos (photo seulement s\'il y a un motif)']);
  if (!it.officialImg) miss.push(['official', 'photo officielle']);
  if (!miss.length) return '';
  const opts = isShoe ? ['39', '40', '41', '42', '43', '44', '45'] : it.cat === 'Bas' ? ['XS', 'S', 'M', 'L', 'XL', '28', '30', '32', '34'] : ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  return `<div class="todo"><b>À compléter</b>
    <div class="todo-l">${miss.map(([id, l]) => id === 'official' ? `<button class="chip on" data-a="official">${l}</button>` : `<button class="chip" data-a="goto" data-goto="${id}">${l}</button>`).join('')}</div>
    ${!it.size && !acc ? `<div class="todo-sz"><span class="muted">${isShoe ? 'Pointure' : 'Taille'} :</span>${opts.map(o => `<button class="chip" data-a="sz" data-sz="${o}">${o}</button>`).join('')}</div>` : ''}
  </div>`;
}

/* ---------- photo officielle (page produit de la marque ou d'un revendeur) ---------- */
const BAD_HOSTS = /ebay|vinted|leboncoin|dealabs|reddit|pinterest|instagram|facebook|tiktok|youtube|amazon\.[a-z]+\/s\?|wikipedia/i;
async function readPage(url) {
  const r = await fetch('https://r.jina.ai/' + url, {headers: {'X-Return-Format': 'html'}});
  if (!r.ok) throw new Error('Page illisible (' + r.status + ')');
  return r.text();
}
function pageImages(html, pageUrl) {
  html = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/(["'(\s])\/\/([a-z0-9.-]+\.[a-z]{2,}\/)/gi, '$1https://$2');
  const dec = u => u.replace(/&amp;/g, '&').replace(/\\u002F/g, '/').replace(/\\\//g, '/');
  const og = [...html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image)["'][^>]*content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/gi)].map(m => dec(m[1] || m[2]));
  const all = [...html.matchAll(/https?:(?:\/|\\\/){2}[^"'\s<>()]+?\.(?:jpe?g|png|webp|avif)(?:\?[^"'\s<>()]*)?/gi)].map(m => dec(m[0]));
  const idTok = (pageUrl.match(/\d{5,}/) || [])[0];
  // photos produit à plat : chaque vignette de coloris (".../chip/xxx_chip.jpg") a une version grand format (".../item/xxx.jpg" ou "_3x4.jpg")
  const packs = all.filter(u => /\/chip\/[^/]+_chip\.(jpe?g|png|webp)/i.test(u))
    .flatMap(u => { const b = u.replace('/chip/', '/item/'); return [b.replace(/_chip(\.\w+)/, '$1'), b.replace(/_chip(\.\w+)/, '_3x4$1')]; });
  const bad = /chip|logo|icon|sprite|banner|flag|payment|avatar|badge|placeholder|swatch|favicon|social|footer|header|promo|cms|_xs\.|50x50|32x32|1x1/i;
  const worn = /model|look|lifestyle|editorial|worn|campaign|\/sub\/|_sub\d|feature/i;
  const withId = all.filter(u => idTok && u.includes(idTok) && !bad.test(u));
  // sans identifiant produit dans les URL (ex Zalando), la galerie est en haut de page : on garde les premières images, pas les suggestions plus bas
  const rest = withId.length ? [] : [...og, ...all.filter(u => !bad.test(u)).slice(0, 10)];
  const seen = new Set(), list = [];
  [...packs, ...withId.filter(u => !worn.test(u)), ...withId.filter(u => worn.test(u)), ...rest].forEach(u => {
    const k = u.split('?')[0]; if (!seen.has(k)) { seen.add(k); list.push(u); }
  });
  return list.slice(0, 40);
}
// garde une seule photo par coloris quand les deux formats existent
function dedupeFormats(urls) {
  const keys = new Set(urls.map(u => u.split('?')[0]));
  return urls.filter(u => !(/_3x4\./.test(u) && keys.has(u.split('?')[0].replace('_3x4.', '.'))));
}
const BRAND_SITES = {uniqlo: 'uniqlo.com', nike: 'nike.com', jordan: 'nike.com', adidas: 'adidas.fr', 'new balance': 'newbalance.fr', zara: 'zara.com',
  'h&m': 'hm.com', hm: 'hm.com', carhartt: 'carhartt-wip.com', "levi's": 'levi.com', levis: 'levi.com', lacoste: 'lacoste.com', 'ralph lauren': 'ralphlauren.fr',
  cos: 'cos.com', 'arket': 'arket.com', mango: 'mango.com', 'massimo dutti': 'massimodutti.com', 'pull&bear': 'pullandbear.com', bershka: 'bershka.com',
  'the north face': 'thenorthface.fr', patagonia: 'patagonia.com', asics: 'asics.com', puma: 'puma.com', converse: 'converse.com', vans: 'vans.fr',
  'stone island': 'stoneisland.com', 'ami': 'amiparis.com', 'sandro': 'sandro-paris.com', 'jacquemus': 'jacquemus.com', 'dickies': 'dickieslife.com',
  'stussy': 'stussy.com', 'salomon': 'salomon.com', 'reebok': 'reebok.fr', 'tommy hilfiger': 'tommy.com', 'calvin klein': 'calvinklein.fr', 'celio': 'celio.com', 'jules': 'jules.com'};
async function ddgPages(query, want) {
  const d = await gemini([{text: `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}
Lis cette page de résultats. Garde uniquement les pages PRODUIT (une fiche article, pas une catégorie ni une recherche) qui correspondent à : "${want}". Le nom peut être mal orthographié (ex "Barel" pour "Barrel") : accepte le modèle le plus proche. Exclus eBay, Vinted, Leboncoin, forums, bons plans, comparateurs. Copie les URL exactement telles qu'elles apparaissent dans les résultats (décode les liens de redirection uddg). JSON : {"pages":[{"title":"","url":""}]} (3 maximum).`}], {temperature: 0, tools: [{url_context: {}}]});
  return (d.pages || (Array.isArray(d) ? d : [])).filter(p => /^https?:\/\//.test(p.url || '') && !BAD_HOSTS.test(p.url) && !/[?&](q|search|s)=/i.test(p.url));
}
// identifie le modèle exact à partir de la photo (ex "New Balance 2002R Protection Pack Rain Cloud")
async function identifyExact(it, onMsg) {
  if (it.lookup?.v === 2) return it.lookup;
  const du = await getImg(it.id);
  if (!du || !S.geminiKey) return null;
  onMsg?.('Identification du modèle exact…');
  try {
    const d = await gemini([imgPart(du), {text: `Fiche actuelle : ${JSON.stringify({nom: it.name, marque: it.brand, modele: it.model, couleurs: it.colors})}.
Identifie le produit EXACT sur la photo, comme le ferait une recherche Google Lens : marque, modèle, version, collaboration ou pack, nom du coloris officiel. N'invente pas : si tu n'es pas sûr d'un élément, laisse-le vide.
JSON : {"brand":"","model":"","colorway":"","query":"requête de recherche la plus précise, ex: New Balance 2002R Protection Pack Rain Cloud","alternatives":["2 ou 3 autres versions ou coloris plausibles du même modèle, même format que query"],"colorways":["pour une chaussure : tous les coloris officiels de ce modèle que tu connais (noms anglais officiels, 12 maximum)"],"confidence":0}`}], {temperature: 0});
    if (d.query) { d.v = 2; it.lookup = d; return d; }
  } catch {}
  return null;
}
// StockX nomme ses photos d'après le modèle : "New-Balance-2002R-Protection-Pack-Dark-Moss-Product.jpg"
function stockxBlocks(names) {
  const seen = new Set();
  return names.filter(Boolean).map(n => {
    const words = n.replace(/['’"()]/g, '').replace(/&/g, 'and').split(/[\s\-/]+/).filter(Boolean);
    const tc = words.map(w => /\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()).join('-');
    const tc2 = words.map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('-');
    if (seen.has(tc)) return null; seen.add(tc);
    const q = '?fit=fill&bg=FFFFFF&w=1000&h=700&fm=jpg&auto=compress';
    const imgs = [...new Set([tc, tc2])].flatMap(b => [`https://images.stockx.com/images/${b}-Product.jpg${q}`, `https://images.stockx.com/images/${b}.jpg${q}`]);
    return {title: 'StockX · ' + n, url: 'https://stockx.com/' + tc.toLowerCase(), imgs};
  }).filter(Boolean);
}
async function findOfficial(it, onMsg) {
  const ex = await identifyExact(it, onMsg);
  const want = ex?.query || [it.brand, it.model || it.name, (it.colors || [])[0]].filter(Boolean).join(' ');
  const b = (ex?.brand || it.brand || '').toLowerCase().trim();
  const site = BRAND_SITES[b] || Object.entries(BRAND_SITES).find(([k]) => b && b.includes(k))?.[1];
  const tries = [
    site && {q: `${want} site:${site}`, label: site, max: 3},
    {q: want, label: 'le web', max: 6, multi: true},
    {q: `${want} site:zalando.fr`, label: 'Zalando', max: 2}
  ].filter(Boolean);
  let found = false;
  const sx = [];
  if (it.cat === 'Chaussures' && ex?.query) {
    const model = [ex.brand && !String(ex.model || '').toLowerCase().startsWith(ex.brand.toLowerCase()) ? ex.brand : '', ex.model].filter(Boolean).join(' ');
    const names = [ex.query, ...(ex.alternatives || []), ...(ex.colorways || []).map(c => model + ' ' + c)];
    const bl = stockxBlocks(names);
    if (bl.length) sx.push({title: `StockX · coloris de la ${model || ex.query}`, url: bl[0].url, groups: bl.map(b => ({label: b.title.replace('StockX · ', '').replace(model, '').trim() || b.title, imgs: b.imgs}))});
  }
  for (const t of tries) {
    onMsg?.(`Recherche sur ${t.label} : ${want}`);
    let pages = [];
    try { pages = (await ddgPages(t.q, want)).slice(0, t.max); } catch {}
    if (!pages.length) continue;
    found = true;
    const res = [];
    await Promise.all(pages.map(async p => {
      try {
        const html = await readPage(p.url);
        let imgs = pageImages(html, p.url);
        if (t.multi) imgs = imgs.slice(0, 4); // plusieurs boutiques : les premières photos de chacune
        if (imgs.length) res.push({...p, imgs});
      } catch {}
    }));
    onMsg?.(`${res.length} boutique(s) lue(s)…`);
    // pages StockX trouvées : on en déduit aussi la photo
    if (res.length) return {pages: [...sx, ...res], query: want};
  }
  if (sx.length) return {pages: sx, query: want};
  throw new Error(found ? 'Pages trouvées mais aucune photo lisible. Vérifie le nom du modèle dans la fiche.' : 'Aucune page produit trouvée. Précise la marque et le modèle exact dans la fiche.');
}
function loadsBig(u) {
  return new Promise(r => { const i = new Image(); i.referrerPolicy = 'no-referrer'; i.onload = () => r(i.naturalWidth >= 300 && i.naturalHeight >= 300 ? i : null); i.onerror = () => r(null); i.src = u; setTimeout(() => r(null), 9000); });
}
async function openOfficial(it, kind) {
  const sh = openSheet(`<div class="sub-eyebrow">Photo officielle</div><h2>${esc(it.name)}</h2><div class="loader" id="ofl">Recherche…</div><div id="ofr"></div>`);
  const msg = m => { const l = $('#ofl', sh); if (l) l.textContent = m; };
  try {
    const {pages, query} = await findOfficial(it, msg);
    msg('Vérification des photos…');
    const blocks = [];
    for (const p of pages) {
      if (p.groups) {
        const ok = (await Promise.all(p.groups.map(async g => { for (const u of g.imgs) if (await loadsBig(u)) return {u, label: g.label}; return null; }))).filter(Boolean);
        if (ok.length) blocks.push({...p, ok: ok.map(x => x.u), labels: ok.map(x => x.label)});
        continue;
      }
      const ok = (await Promise.all(p.imgs.map(async u => (await loadsBig(u)) ? u : null))).filter(Boolean);
      const okD = dedupeFormats(ok).slice(0, 24); ok.length = 0; ok.push(...okD);
      if (ok.length) blocks.push({...p, ok});
    }
    $('#ofl', sh)?.remove();
    if (!blocks.length) { $('#ofr', sh).innerHTML = '<p class="err-t">Aucune photo exploitable sur les pages trouvées.</p>'; return; }
    $('#ofr', sh).innerHTML = `<p class="muted" style="margin-top:0">Recherche : <b>${esc(query)}</b>. Touche la photo qui correspond à ta pièce (bon coloris).</p>` + blocks.map(b => `
      <div class="ofsrc"><b>${esc(b.title || new URL(b.url).hostname)}</b> <a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(new URL(b.url).hostname.replace('www.', ''))} ↗</a></div>
      <div class="ofgrid">${b.ok.map((u, k) => `<button class="ofimg" data-u="${esc(u)}" data-p="${esc(b.url)}" data-t="${esc(b.labels ? b.title.replace(/^StockX · coloris de la /, '') + ' ' + b.labels[k] : b.title || '')}"><img src="${esc(u)}" referrerpolicy="no-referrer" loading="lazy" alt="">${b.labels ? `<span class="oflbl">${esc(b.labels[k])}</span>` : ''}</button>`).join('')}</div>`).join('');
    sh.onclick = async e => {
      const b = e.target.closest('.ofimg'); if (!b) return;
      const target = kind === 'wish' ? wishById(it.id) : itemById(it.id); if (!target) return;
      Object.assign(target, {officialImg: b.dataset.u, productUrl: b.dataset.p, officialName: b.dataset.t, officialLocal: false, updatedAt: now()});
      if (it.lookup) { target.lookup = it.lookup; if (!target.model && it.lookup.model) target.model = [it.lookup.model, it.lookup.colorway].filter(Boolean).join(' '); }
      sh.querySelectorAll('.ofimg').forEach(x => x.style.opacity = x === b ? 1 : .3);
      const st = document.createElement('div'); st.className = 'loader'; sh.querySelector('#ofr').prepend(st);
      try { await importOfficial(target, b.dataset.u, m => st.textContent = m); } catch (er) { console.warn(er); }
      await saveState(); closeSheet(); toast('Photo officielle enregistrée'); render();
      kind === 'wish' ? openWish(target.id) : openItem(target.id);
    };
  } catch (e) { $('#ofl', sh)?.remove(); $('#ofr', sh).innerHTML = `<p class="err-t">${esc(e.message)}</p>`; }
}

/* ---------- photo officielle importée : même fond et même ombre pour toutes les pièces ---------- */
const blobToDataURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
async function importOfficial(target, url, onMsg) {
  onMsg?.('Téléchargement de la photo…');
  // wsrv.nl : proxy d'images public qui autorise la lecture des pixels (les boutiques l'interdisent)
  const r = await fetch('https://wsrv.nl/?url=' + encodeURIComponent(url) + '&w=1400&output=jpg&q=92', {mode: 'cors'});
  if (!r.ok) throw new Error('Photo inaccessible (' + r.status + ')');
  const du = await blobToDataURL(await r.blob());
  const out = await cutout(du, onMsg);
  const own = await getImg(target.id);
  if (own && !target.officialLocal && !(await getImg(slotKey(target.id, 'own')))) await setPhoto(target, 'own', own);
  await setPhoto(target, 'front', out);
  Object.assign(target, {officialLocal: true, cut: true, updatedAt: now()});
}
async function restoreOwn(target) {
  const own = await getImg(slotKey(target.id, 'own'));
  if (own) await setPhoto(target, 'front', own);
  delete target.officialImg; delete target.officialLocal; target.updatedAt = now();
}
// pièces dont la photo officielle n'est encore qu'un lien : on l'importe une fois
async function migrateOfficial() {
  const list = [...state.items, ...(state.wish || [])].filter(i => i.officialImg && !i.officialLocal);
  for (const it of list) { try { await importOfficial(it, it.officialImg); await saveState(); render(); } catch (e) { console.warn('import', e); } }
}
setTimeout(() => { if (S.cutout !== false) migrateOfficial(); }, 4000);

/* ---------- actions (appelées par le gestionnaire de clics principal) ---------- */
const FEATURE_ACTS = {
  'wish-scan': async () => { const f = await pickImage(); if (f) addWish({file: f}); },
  'wish-text': openWishText,
  'week': openWeekForm,
  'trip-new': openTripForm,
  'stats': openStats,
  'share-outfit': el => {
    const o = el.dataset.id ? state.outfits.find(x => x.id === el.dataset.id) : ui.outfitsResult?.[+el.dataset.k];
    if (o) shareOutfit({...o, occasion: o.occasion || ui.occasion});
  }
};
document.addEventListener('click', e => {
  if (e.target.closest('.sheet')) return;
  const w = e.target.closest('[data-wish]'); if (w) return openWish(w.dataset.wish);
  const s = e.target.closest('[data-shop]'); if (s) { ui.shop = s.dataset.shop; return render(); }
  const d = e.target.closest('[data-day]'); if (d) return openDay(d.dataset.day);
  const t = e.target.closest('[data-trip]'); if (t) return openTrip(t.dataset.trip);
}, true);
