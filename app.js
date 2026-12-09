// Revier – Oberfläche
{
  const G = window.RevierGame, S = window.RevierStore, T = window.turf;
  const $ = id => document.getElementById(id);
  const COLORS = ['#e4572e', '#2e86de', '#8e44ad', '#16a085', '#f39c12', '#d63384', '#2c3e50', '#6ab04c'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtArea = m2 => m2 < 10000 ? `${Math.round(m2).toLocaleString('de-CH')} m²` : `${(m2 / 1e6).toFixed(m2 < 1e7 ? 2 : 1)} km²`;
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'gerade eben'; if (m < 60) return `vor ${m} Min`; const h = Math.round(m / 60); if (h < 24) return `vor ${h} Std`; return new Date(t).toLocaleDateString('de-CH', { day: 'numeric', month: 'short' }); };

  let me = null, state = { players: {}, zones: {}, feed: [] }, map = null, zoneLayer = null, trackLayer = null, fitted = false;

  // ---------- Kleine Helfer ----------
  let toastT;
  function toast(msg, ms = 3500) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
  function openSheet(html) { $('sheet').innerHTML = html; $('sheet').classList.add('open'); $('scrim').classList.remove('hidden'); }
  function closeSheet() { $('sheet').classList.remove('open'); $('scrim').classList.add('hidden'); }
  $('scrim').onclick = closeSheet;
  const player = id => state.players[id] || { name: 'Unbekannt', color: '#999' };
  const towers = n => `<div class="towers">${[1, 2, 3].map(i => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div>`;

  function colorPicker(el, current, onPick) {
    el.innerHTML = COLORS.map(c => `<button type="button" style="background:${c}" data-c="${c}" aria-label="Farbe ${c}" aria-pressed="${c === current}"></button>`).join('');
    el.onclick = e => { const b = e.target.closest('button'); if (!b) return; el.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); onPick(b.dataset.c); };
  }

  // ---------- Login ----------
  let newMode = true, pickColor = COLORS[0];
  function setMode(n) {
    newMode = n; $('modeNew').setAttribute('aria-pressed', n); $('modeOld').setAttribute('aria-pressed', !n);
    $('newFields').classList.toggle('hidden', !n);
    $('loginFields').classList.toggle('hidden', S.demo);
    $('authBtn').textContent = n ? "Los geht's" : 'Anmelden';
    $('authErr').textContent = '';
  }
  $('modeNew').onclick = () => setMode(true);
  $('modeOld').onclick = () => setMode(false);
  colorPicker($('colorPick'), pickColor, c => pickColor = c);
  $('authForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('fName').value.trim(), email = $('fMail').value.trim(), pass = $('fPass').value;
    if (newMode && !name) return $('authErr').textContent = 'Bitte gib einen Spielernamen ein.';
    if (!S.demo && (!email || pass.length < 6)) return $('authErr').textContent = 'Bitte E-Mail und ein Passwort mit mind. 6 Zeichen eingeben.';
    $('authBtn').disabled = true; $('authErr').textContent = '';
    try {
      if (newMode) start(await S.signUp({ name, color: pickColor, email, pass }));
      else await S.signIn({ email, pass });
    } catch (err) { $('authErr').textContent = err.message; }
    $('authBtn').disabled = false;
  };
  function showLogin() { $('login').classList.remove('hidden'); setMode(true); if (S.demo) $('modeOld').parentElement.classList.add('hidden'); }

  // ---------- Start ----------
  let started = false;
  function start(p) {
    if (started) return; started = true; me = p;
    $('login').classList.add('hidden');
    if (S.demo) { document.body.classList.add('demo'); $('demo').classList.remove('hidden'); $('demo').style.top = $('top').offsetHeight + 'px'; }
    map = L.map('map', { zoomControl: false, attributionControl: true }).setView([47.509, 7.947], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    zoneLayer = L.layerGroup().addTo(map); trackLayer = L.layerGroup().addTo(map);
    S.listen(s => { state = s; if (state.players[me.id]) me = Object.assign({}, me, state.players[me.id]); render(); });
  }
  S.onAuth(p => p ? start(p) : showLogin());

  // ---------- Darstellung ----------
  function myZones() { return Object.values(state.zones).filter(z => z.owner === me.id); }
  function render() {
    const now = Date.now();
    zoneLayer.clearLayers();
    for (const z of Object.values(state.zones)) {
      let geo; try { geo = JSON.parse(z.geo); } catch (e) { continue; }
      const f = G.effectiveFort(z, now), c = player(z.owner).color, mine = z.owner === me.id;
      L.geoJSON(geo, { style: { color: c, weight: 2 + f * 1.6, fillColor: c, fillOpacity: 0.28 + f * 0.1, dashArray: mine ? null : '6 4' } })
        .on('click', () => zoneSheet(z)).addTo(zoneLayer);
    }
    const mine = myZones(), total = mine.reduce((s, z) => s + (z.area || 0), 0);
    $('myArea').textContent = (total / 1e6).toFixed(2);
    $('myPts').textContent = me.fortPoints || 0;
    $('ptsBig').textContent = me.fortPoints || 0;
    if (!fitted && mine.length) { fitted = true; fitMine(); }
    renderRank(); renderFeed(); renderMe(total, mine.length);
  }
  function fitMine() {
    const mine = myZones(); if (!mine.length) { map.locate({ setView: true, maxZoom: 15 }); return; }
    const b = L.latLngBounds([]); for (const z of mine) try { b.extend(L.geoJSON(JSON.parse(z.geo)).getBounds()); } catch (e) {}
    if (b.isValid()) map.fitBounds(b, { padding: [40, 40] });
  }
  $('locate').onclick = fitMine;

  function renderRank() {
    const sums = {}; for (const z of Object.values(state.zones)) sums[z.owner] = (sums[z.owner] || 0) + (z.area || 0);
    const rows = Object.values(state.players).map(p => ({ p, a: sums[p.id] || 0 })).sort((x, y) => y.a - x.a);
    const max = Math.max(1, ...rows.map(r => r.a));
    $('rankList').innerHTML = rows.map((r, i) => `<div class="rank"><span class="pos">${i + 1}</span><span class="dot" style="background:${esc(r.p.color)}"></span>
      <div><div class="name">${esc(r.p.name)}${r.p.id === me.id ? ' (du)' : ''}</div><div class="sub">${(r.p.km || 0).toFixed(1)} km gelaufen · 🏰 ${r.p.fortPoints || 0}</div>
      <div class="bar"><i style="width:${(r.a / max * 100).toFixed(1)}%;background:${esc(r.p.color)}"></i></div></div><span class="val">${fmtArea(r.a)}</span></div>`).join('') || '<p class="lead">Noch niemand dabei.</p>';
  }
  function feedText(f) {
    const n = `<b>${esc(player(f.owner).name)}</b>`;
    if (f.kind === 'run') {
      let t = `${n} ist ${(+f.km).toFixed(1)} km gelaufen und hat ${fmtArea(f.gain)} erobert`;
      if (f.stolen && f.stolen.length) t += `, davon ${f.stolen.map(s => `${fmtArea(s.m2)} von ${esc(player(s.from).name)}`).join(', ')}`;
      if (f.sieged) t += `. ${f.sieged} Festung${f.sieged > 1 ? 'en' : ''} angegriffen`;
      return t + '.';
    }
    if (f.kind === 'workout') return `${n} hat ${f.min} Min ${esc(f.wtype)} trainiert: +${f.pts} Festungspunkte.`;
    if (f.kind === 'fort') return `${n} hat ein Gebiet auf Stufe ${f.level} befestigt.`;
    return n;
  }
  function renderFeed() {
    $('feed').innerHTML = state.feed.map(f => `<li><span class="dot" style="background:${esc(player(f.owner).color)}"></span><div>${feedText(f)}<time>${ago(f.at)}</time></div></li>`).join('') || '<li><span></span><div class="lead">Noch nichts passiert. Lauf los!</div></li>';
  }
  function renderMe(total, n) {
    $('meName').textContent = me.name; $('meDot').style.background = me.color;
    $('sArea').textContent = (total / 1e6).toFixed(2); $('sKm').textContent = (me.km || 0).toFixed(1); $('sZones').textContent = n;
    if (document.activeElement !== $('pName')) $('pName').value = me.name;
  }

  // ---------- Gebiet antippen ----------
  function zoneSheet(z) {
    const f = G.effectiveFort(z, Date.now()), p = player(z.owner), mine = z.owner === me.id, pts = me.fortPoints || 0;
    let html = `<div class="row"><span class="dot" style="background:${esc(p.color)};width:18px;height:18px"></span><h3>${mine ? 'Dein Gebiet' : 'Gebiet von ' + esc(p.name)}</h3></div>
      <p class="lead" style="margin:6px 0 0">${fmtArea(z.area || 0)} · Festung Stufe ${f} von ${G.RULES.maxFort}</p>${towers(f)}`;
    if (mine) {
      const can = pts > 0 && f < G.RULES.maxFort;
      html += `<p class="lead">${f >= G.RULES.maxFort ? 'Maximal befestigt.' : pts ? 'Befestigen kostet 1 Festungspunkt.' : 'Keine Festungspunkte. Trag ein Krafttraining ein.'}</p>
        <div class="row"><button class="btn gold" id="doFort" ${can ? '' : 'disabled'}>Befestigen (Stufe ${Math.min(f + 1, 3)})</button><button class="btn ghost" id="closeS">Schliessen</button></div>`;
    } else {
      html += `<p class="lead">${f ? `Befestigt: Eine Umrundung senkt die Festung um 1 Stufe. Erst ohne Festung kannst du Fläche klauen.` : 'Ungeschützt: Umrunde es und es gehört dir.'}</p><button class="btn ghost" id="closeS">Schliessen</button>`;
    }
    openSheet(html);
    $('closeS').onclick = closeSheet;
    if ($('doFort')) $('doFort').onclick = async () => {
      $('doFort').disabled = true;
      try {
        await S.commit({ zones: [Object.assign({}, z, { fort: f + 1, fortAt: Date.now() })], player: { fortPoints: pts - 1 }, feed: { kind: 'fort', level: f + 1 } });
        closeSheet(); toast(`Befestigt auf Stufe ${f + 1}.`);
      } catch (e) { toast('Fehler: ' + e.message); $('doFort').disabled = false; }
    };
  }

  // ---------- Lauf hochladen ----------
  $('fab').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const files = [...e.target.files]; e.target.value = '';
    for (const f of files) await upload(f);
  };
  const feat = geo => ({ type: 'Feature', properties: {}, geometry: geo });
  const fc = (...a) => T.featureCollection(a);
  const safe = fn => { try { return fn(); } catch (e) { console.warn(e); return null; } };

  async function upload(file) {
    $('fab').innerHTML = '<span class="busy"></span> Rechne…'; $('fab').disabled = true;
    try {
      const pts = G.parseTrackXML(await file.text());
      const run = G.analyze(pts);
      const runKey = String(Math.round(run.startedAt / 1000));
      if ((me.runs || []).includes(runKey)) throw new Error('Diesen Lauf hast du schon hochgeladen.');
      trackLayer.clearLayers();
      const line = L.polyline(run.line, { color: '#14201a', weight: 3, opacity: .8 }).addTo(trackLayer);
      map.fitBounds(line.getBounds(), { padding: [40, 40] });
      const res = capture(run);
      const runs = (me.runs || []).concat(runKey).slice(-200);
      await S.commit({
        zones: res.zones, deleteZones: res.deleted,
        player: { km: (me.km || 0) + run.lengthKm, runs },
        feed: { kind: 'run', km: +run.lengthKm.toFixed(2), gain: Math.round(res.gain), stolen: res.stolen, sieged: res.sieged }
      });
      showResult(run, res);
    } catch (err) { toast(err.message, 5000); }
    $('fab').disabled = false;
    $('fab').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 16V4M6 10l6-6 6 6M4 20h16"/></svg>Lauf hochladen';
  }

  // Kern der Spielregeln: Fläche erobern, Festungen belagern, Fläche klauen
  function capture(run) {
    const out = { zones: [], deleted: [], stolen: [], sieged: 0, gain: 0, loops: run.polys.length };
    if (!run.polys.length) return out;
    let cap = run.polys.reduce((a, b) => a ? (safe(() => T.union(fc(a, b))) || a) : b, null);
    if (!cap) return out;
    const now = Date.now(), capBox = T.bbox(cap);
    const overl = (a, b) => !(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]);
    const hits = [];
    for (const z of Object.values(state.zones)) {
      let zf; try { zf = feat(JSON.parse(z.geo)); } catch (e) { continue; }
      if (!overl(capBox, T.bbox(zf))) continue;
      const inter = safe(() => T.intersect(fc(zf, cap)));
      if (inter && T.area(inter) > 30) hits.push({ z, zf, interArea: T.area(inter) });
    }
    // 1) Eigene und befestigte Gebiete bleiben unangetastet (Festung verliert 1 Stufe)
    for (const h of hits) {
      const f = G.effectiveFort(h.z, now);
      if (h.z.owner === me.id || f > 0) {
        if (h.z.owner !== me.id) { out.zones.push(Object.assign({}, h.z, { fort: f - 1, fortAt: now })); out.sieged++; }
        cap = cap && safe(() => T.difference(fc(cap, h.zf)));
        h.done = true;
      }
    }
    // 2) Ungeschützte fremde Gebiete: Überschneidung wird geklaut
    const stolen = {};
    for (const h of hits) {
      if (h.done || !cap) continue;
      const inter = safe(() => T.intersect(fc(h.zf, cap))); if (!inter) continue;
      const m2 = T.area(inter); if (m2 < 30) continue;
      stolen[h.z.owner] = (stolen[h.z.owner] || 0) + m2;
      const rest = safe(() => T.difference(fc(h.zf, cap)));
      if (!rest || T.area(rest) < 200) out.deleted.push(h.z.id);
      else out.zones.push(Object.assign({}, h.z, { geo: JSON.stringify(slim(rest).geometry), area: Math.round(T.area(rest)) }));
    }
    out.stolen = Object.entries(stolen).map(([from, m2]) => ({ from, m2: Math.round(m2) }));
    // 3) Neues Gebiet anlegen
    if (cap) {
      const a = T.area(cap);
      if (a >= G.RULES.minLoopArea / 2) {
        out.zones.push({ id: S.newId(), owner: me.id, geo: JSON.stringify(slim(cap).geometry), fort: 0, fortAt: 0, area: Math.round(a), at: now });
        out.gain = a;
      }
    }
    return out;
  }
  const slim = f => safe(() => T.truncate(T.simplify(f, { tolerance: 0.00002, highQuality: false }), { precision: 6 })) || f;

  function showResult(run, res) {
    const stolenTxt = res.stolen.map(s => `${fmtArea(s.m2)} von ${esc(player(s.from).name)}`).join(', ');
    let msg;
    if (!res.loops) msg = 'Keine geschlossene Schlaufe gefunden. Lauf beim nächsten Mal eine Runde, die sich schliesst oder kreuzt.';
    else if (!res.gain && res.sieged) msg = `Du hast ${res.sieged} Festung${res.sieged > 1 ? 'en' : ''} angegriffen. Noch einmal umrunden, dann fällt sie!`;
    else if (!res.gain) msg = 'Diese Fläche gehört dir schon.';
    else msg = `Neues Gebiet erobert!${stolenTxt ? ' Geklaut: ' + stolenTxt + '.' : ''}${res.sieged ? ` ${res.sieged} Festung${res.sieged > 1 ? 'en' : ''} angegriffen.` : ''}`;
    openSheet(`<h3>${res.gain ? 'Erobert!' : 'Lauf gespeichert'}</h3>
      <div class="stat"><div><span class="num">${run.lengthKm.toFixed(1)}</span><small>km</small></div>
      <div><span class="num">${fmtArea(res.gain).replace(' ', '&nbsp;')}</span><small>neu</small></div>
      <div><span class="num">${res.loops}</span><small>Schlaufen</small></div></div>
      <p class="lead">${msg}${run.dropped ? ' Abschnitte mit über 45 km/h wurden nicht gezählt.' : ''}</p>
      <button class="btn" id="closeS" style="width:100%">Weiter</button>`);
    $('closeS').onclick = () => { closeSheet(); setTimeout(() => trackLayer.clearLayers(), 4000); };
  }

  // ---------- Training ----------
  let wType = 'Kraft';
  $('wType').onclick = e => { const b = e.target.closest('button'); if (!b) return; wType = b.dataset.v; $('wType').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
  const wMin = () => Math.max(0, Math.min(120, Math.round(+$('wMin').value || 0)));
  $('wMin').oninput = () => $('wPreview').textContent = G.pointsForWorkout(wMin());
  $('wSave').onclick = async () => {
    const min = wMin(), pts = G.pointsForWorkout(min);
    if (!pts) return $('wErr').textContent = 'Mindestens 15 Minuten für einen Punkt.';
    $('wErr').textContent = ''; $('wSave').disabled = true;
    try {
      await S.commit({ player: { fortPoints: (me.fortPoints || 0) + pts }, feed: { kind: 'workout', wtype: wType, min, pts } });
      toast(`+${pts} Festungspunkte! Tippe auf der Karte auf dein Gebiet, um es zu befestigen.`);
    } catch (e) { $('wErr').textContent = e.message; }
    $('wSave').disabled = false;
  };

  // ---------- Profil ----------
  let profColor = null;
  $('pSave').onclick = async () => {
    const name = $('pName').value.trim(); if (!name) return toast('Bitte einen Namen eingeben.');
    await S.commit({ player: { name, color: profColor || me.color } }); toast('Gespeichert.');
  };
  $('logout').onclick = () => S.signOut();

  // ---------- Tabs ----------
  $('tabs').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    $('tabs').querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b));
    for (const id of ['pageRank', 'pageFort', 'pageMe']) $(id).classList.toggle('hidden', id !== b.dataset.p);
    const onMap = b.dataset.p === 'map';
    $('fab').classList.toggle('hidden', !onMap); $('locate').classList.toggle('hidden', !onMap);
    if (b.dataset.p === 'pageMe') colorPicker($('colorPick2'), me.color, c => profColor = c);
    if (onMap && map) setTimeout(() => map.invalidateSize(), 50);
  };
}
