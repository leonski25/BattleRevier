// Revier – Oberfläche
{
  const G = window.RevierGame, S = window.RevierStore, T = window.turf, C = window.RevierCastle;
  const $ = id => document.getElementById(id);
  const COLORS = ['#e4572e', '#2e86de', '#8e44ad', '#16a085', '#f39c12', '#d63384', '#2c3e50', '#6ab04c'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtArea = m2 => m2 < 10000 ? `${Math.round(m2).toLocaleString('de-CH')} m²` : `${(m2 / 1e6).toFixed(m2 < 1e7 ? 2 : 1)} km²`;
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'gerade eben'; if (m < 60) return `vor ${m} Min`; const h = Math.round(m / 60); if (h < 24) return `vor ${h} Std`; return new Date(t).toLocaleDateString('de-CH', { day: 'numeric', month: 'short' }); };

  let me = null, state = { players: {}, zones: {}, feed: [] }, map = null, zoneLayer = null, castleLayer = null, trackLayer = null, fitted = false;
  const SPORT = { run: { verb: 'gelaufen', icon: '🏃' }, bike: { verb: 'gefahren', icon: '🚴' } };
  const kmOf = p => (p.km || 0) + (p.kmBike || 0);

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
    zoneLayer = L.layerGroup().addTo(map); castleLayer = L.layerGroup().addTo(map); trackLayer = L.layerGroup().addTo(map);
    S.listen(s => { state = s; if (state.players[me.id]) me = Object.assign({}, me, state.players[me.id]); render(); checkLosses(); });
    checkRecovery();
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
    renderCastles(); renderRank(); renderFeed(); renderMe(total, mine.length);
    censusQueue(); if (window.RevierKampf) RevierKampf.render();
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
    $('rankList').innerHTML = rows.map((r, i) => `<div class="rank"><span class="pos">${i + 1}</span><span class="mini">${castleHTML(r.p, moodOf(r.p.id), false)}</span>
      <div><div class="name">${esc(r.p.name)}${r.p.id === me.id ? ' (du)' : ''}</div><div class="sub">🏃 ${(r.p.km || 0).toFixed(1)} km · 🚴 ${(r.p.kmBike || 0).toFixed(1)} km · 🏰 ${r.p.fortPoints || 0}</div>
      <div class="bar"><i style="width:${(r.a / max * 100).toFixed(1)}%;background:${esc(r.p.color)}"></i></div></div><span class="val">${fmtArea(r.a)}</span></div>`).join('') || '<p class="lead">Noch niemand dabei.</p>';
  }
  function feedText(f) {
    const n = `<b>${esc(player(f.owner).name)}</b>`;
    if (f.kind === 'run') {
      const sp = SPORT[f.sport] || SPORT.run;
      let t = `${sp.icon} ${n} ist ${(+f.km).toFixed(1)} km ${sp.verb} und hat ${fmtArea(f.gain)} erobert`;
      if (f.stolen && f.stolen.length) t += `, davon ${f.stolen.map(s => `${fmtArea(s.m2)} von ${esc(player(s.from).name)}`).join(', ')}`;
      if (f.sieged) t += `. ${f.sieged} Festung${f.sieged > 1 ? 'en' : ''} angegriffen`;
      return t + '.';
    }
    if (f.kind === 'workout') return `${n} hat ${f.min} Min ${esc(f.wtype)} trainiert: +${f.pts} Festungspunkte.`;
    if (f.kind === 'fort') return `${n} hat ein Gebiet auf Stufe ${f.level} befestigt.`;
    if (f.kind === 'battle') return `⚔️ ${n} hat das Dorf von <b>${esc(player(f.def).name)}</b> angegriffen: ${'⭐'.repeat(f.stars) || 'keine Sterne'} (${f.pct} %)${f.win ? ' und steigt auf Level ' + f.level : ''}.`;
    return n;
  }
  function renderFeed() {
    $('feed').innerHTML = liveFeed().map(f => `<li><span class="dot" style="background:${esc(player(f.owner).color)}"></span><div>${feedText(f)}<time>${ago(f.at)}</time></div></li>`).join('') || '<li><span></span><div class="lead">Noch nichts passiert. Lauf los!</div></li>';
  }
  function renderMe(total, n) {
    $('meName').textContent = me.name; $('meDot').style.background = me.color;
    $('sArea').textContent = (total / 1e6).toFixed(2); $('sKm').textContent = (me.km || 0).toFixed(1); $('sBike').textContent = (me.kmBike || 0).toFixed(1); $('sZones').textContent = n;
    if (document.activeElement !== $('pName')) $('pName').value = me.name;
    $('pushOff').classList.toggle('hidden', !!me.ntfy); $('pushIsOn').classList.toggle('hidden', !me.ntfy);
    $('pushTopic').textContent = me.ntfy || '';
  }


  // ---------- Rückgängig machen: Hilfen ----------
  const newRev = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const stripId = z => { const { id, ...r } = z; return r; };
  // Gelöschte Aktivitäten werden durch einen „undo“-Eintrag markiert und überall ausgeblendet
  function liveFeed() { const gone = new Set(state.feed.filter(f => f.kind === 'undo').map(f => f.ref)); return state.feed.filter(f => f.kind !== 'undo' && !gone.has(f.id)); }

  // ---------- Burgen & Stimmung ----------
  const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  function castleCfg(p) {
    if (p && p.castle) return C.clean(p.castle);
    let h = hash(p && p.id); const pk = a => a[(h = Math.imul(h, 1103515245) + 12345 >>> 0) % a.length];
    return C.clean({ material: pk(Object.keys(C.OPT.material)), towers: pk(C.OPT.towers), roof: pk(C.OPT.roof), flag: pk(C.OPT.flag), skin: pk(C.OPT.skin), hair: pk(C.OPT.hair), hairColor: pk(C.OPT.hairColor), hat: 'keiner' });
  }
  const castleHTML = (p, mood, name) => `<div class="castle m-${mood}">${C.svg(castleCfg(p), mood, p.color)}${name ? `<span class="cname">${esc(p.name)}</span>` : ''}</div>`;
  function areaOf(pid) { let a = 0; for (const z of Object.values(state.zones)) if (z.owner === pid) a += z.area || 0; return a; }
  function moodOf(pid) {
    const now = Date.now(), H = 36e5, p = state.players[pid] || {}, area = areaOf(pid);
    let gainAt = 0, lossAt = 0, lossM2 = 0;
    for (const f of liveFeed()) {
      if (f.owner === pid && f.kind === 'run' && f.gain > 0 && f.at > gainAt) gainAt = f.at;
      const st = (f.stolen || []).find(x => x.from === pid);
      if (f.owner !== pid && (st || (f.siegedFrom || []).includes(pid)) && f.at > lossAt) { lossAt = f.at; lossM2 = st ? st.m2 : 0; }
    }
    if (lossAt > gainAt && now - lossAt < 48 * H) return (area === 0 || lossM2 > 0.3 * (area + lossM2)) ? 'crying' : 'sad';
    if (gainAt && now - gainAt < 24 * H) return 'celebrate';
    if (p.lastActive && now - p.lastActive > 7 * 24 * H) return 'sleepy';
    if (!area) return 'neutral';
    return 'happy';
  }
  function renderCastles() {
    castleLayer.clearLayers();
    const best = {};
    for (const z of Object.values(state.zones)) if (!best[z.owner] || (z.area || 0) > (best[z.owner].area || 0)) best[z.owner] = z;
    for (const [pid, z] of Object.entries(best)) {
      const p = state.players[pid]; if (!p) continue;
      let pt; try { pt = T.pointOnFeature({ type: 'Feature', properties: {}, geometry: JSON.parse(z.geo) }).geometry.coordinates; } catch (e) { continue; }
      const icon = L.divIcon({ className: 'castle-mk', html: castleHTML(p, moodOf(pid), true), iconSize: [64, 64], iconAnchor: [32, 58] });
      L.marker([pt[1], pt[0]], { icon, zIndexOffset: pid === me.id ? 2000 : 1000, keyboard: false }).on('click', () => playerSheet(pid)).addTo(castleLayer);
    }
  }
  function playerSheet(pid) {
    const p = player(pid), mood = moodOf(pid), mine = pid === me.id;
    openSheet(`<div style="max-width:190px;margin:-6px auto 4px">${castleHTML(p, mood, false)}</div>
      <h3 style="text-align:center">${esc(p.name)}${mine ? ' (du)' : ''}</h3>
      <p class="lead" style="text-align:center;margin:4px 0 12px">${fmtArea(areaOf(pid))} · ${C.MOOD_TEXT[mood]}</p>
      <div class="row">${mine ? '<button class="btn gold" id="goEdit" style="flex:1">Burg gestalten</button>' : ''}<button class="btn ghost" id="closeS" style="flex:1">Schliessen</button></div>`);
    $('closeS').onclick = closeSheet;
    if ($('goEdit')) $('goEdit').onclick = () => { closeSheet(); $('tabs').querySelector('[data-p=pageMe]').click(); setTimeout(() => $('cPrev').scrollIntoView({ block: 'center' }), 60); };
  }

  // Editor
  let draft = null, prevMood = 'happy';
  const OPT_ROWS = [['material', 'Mauer'], ['towers', 'Türme'], ['roof', 'Dachfarbe'], ['flag', 'Fahne'], ['skin', 'Hautfarbe'], ['hair', 'Frisur'], ['hairColor', 'Haarfarbe'], ['hat', 'Kopfbedeckung']];
  function drawEditor() {
    if (!draft) draft = castleCfg(me);
    $('cPrev').className = 'castle m-' + prevMood;
    $('cPrev').innerHTML = C.svg(draft, prevMood, me.color);
    $('cOpts').innerHTML = OPT_ROWS.map(([k, label]) => {
      const vals = k === 'material' ? Object.keys(C.OPT.material) : C.OPT[k];
      const isColor = ['roof', 'skin', 'hairColor'].includes(k);
      return `<div class="opt"><span>${label}</span><div class="chips">${vals.map(v => isColor
        ? `<button type="button" class="sw" style="background:${v}" data-k="${k}" data-v="${v}" aria-label="${label} ${v}" aria-pressed="${draft[k] === v}"></button>`
        : `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(draft[k]) === String(v)}">${C.LABEL[k][v]}</button>`).join('')}</div></div>`;
    }).join('');
  }
  $('cOpts').onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; const k = b.dataset.k; draft[k] = k === 'towers' ? +b.dataset.v : b.dataset.v; drawEditor(); };
  $('cMoods').onclick = e => { const b = e.target.closest('button'); if (!b) return; prevMood = b.dataset.m; $('cMoods').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); drawEditor(); };
  $('cRand').onclick = () => { draft = C.clean(C.random()); drawEditor(); };
  $('cSave').onclick = async () => {
    $('cSave').disabled = true;
    try { await S.commit({ player: { castle: Object.assign({}, draft) } }); toast('Burg gespeichert! 🏰'); } catch (e) { toast('Fehler: ' + e.message); }
    $('cSave').disabled = false;
  };

  // ---------- Gebiet antippen ----------
  function zoneSheet(z) {
    const f = G.effectiveFort(z, Date.now()), p = player(z.owner), mine = z.owner === me.id, pts = me.fortPoints || 0;
    let html = `<div class="row"><span class="dot" style="background:${esc(p.color)};width:18px;height:18px"></span><h3>${mine ? 'Dein Gebiet' : 'Gebiet von ' + esc(p.name)}</h3></div>
      <p class="lead" style="margin:6px 0 0">${fmtArea(z.area || 0)} · 👥 ${z.pop != null ? z.pop.toLocaleString('de-CH') + ' Einwohner' + (z.houses != null ? ` (${z.houses} Häuser)` : '') : 'Volkszählung läuft…'} · Festung Stufe ${f} von ${G.RULES.maxFort}</p>${towers(f)}`;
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
        const rv = newRev();
        await S.commit({ zones: [Object.assign({}, z, { fort: f + 1, fortAt: Date.now(), rev: rv })], player: { fortPoints: pts - 1, lastActive: Date.now() }, feed: { kind: 'fort', level: f + 1, undo: { rev: rv, created: [], before: [{ id: z.id, z: JSON.stringify(stripId(z)) }] } } });
        closeSheet(); toast(`Befestigt auf Stufe ${f + 1}.`);
      } catch (e) { toast('Fehler: ' + e.message); $('doFort').disabled = false; }
    };
  }

  // ---------- Lauf hochladen (GPX/TCX) ----------
  const UP_ICON = $('upBtn').innerHTML;
  $('upBtn').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const files = [...e.target.files]; e.target.value = '';
    $('upBtn').innerHTML = '<span class="busy" style="border-color:rgba(18,59,44,.25);border-top-color:#123b2c"></span>'; $('upBtn').disabled = true;
    for (const f of files) {
      try { const { pts, sport } = G.parseTrackXML(await f.text()); await processRun(pts, sport); }
      catch (err) { toast(err.message, 5000); }
    }
    $('upBtn').disabled = false; $('upBtn').innerHTML = UP_ICON;
  };
  const feat = geo => ({ type: 'Feature', properties: {}, geometry: geo });
  const fc = (...a) => T.featureCollection(a);
  const safe = fn => { try { return fn(); } catch (e) { console.warn(e); return null; } };

  // Gemeinsamer Ablauf für Datei und Live-Aufzeichnung
  async function processRun(pts, sport) {
    const run = G.analyze(pts, sport);
    const runKey = String(Math.round(run.startedAt / 1000));
    if ((me.runs || []).includes(runKey)) throw new Error('Diese Aufzeichnung hast du schon hochgeladen.');
    trackLayer.clearLayers();
    const line = L.polyline(run.line, { color: '#14201a', weight: 3, opacity: .8 }).addTo(trackLayer);
    map.fitBounds(line.getBounds(), { padding: [40, 40] });
    const res = capture(run);
    const runs = (me.runs || []).concat(runKey).slice(-200);
    const kmField = run.sport === 'bike' ? 'kmBike' : 'km';
    await S.commit({
      zones: res.zones, deleteZones: res.deleted,
      player: { [kmField]: (me[kmField] || 0) + run.lengthKm, runs, lastActive: Date.now(), coins: (me.coins ?? 300) + Math.round(run.lengthKm * 10) },
      feed: { kind: 'run', sport: run.sport, km: +run.lengthKm.toFixed(2), gain: Math.round(res.gain), stolen: res.stolen, sieged: res.sieged, siegedFrom: res.siegedFrom, runKey, undo: { rev: res.rev, created: res.created, deleted: res.deleted, before: res.before } }
    });
    notifyVictims(run, res);
    for (const z of res.zones) census(z.id, true);
    if (res.gain) celebrate(run, res); else showResult(run, res);
  }

  // Kern der Spielregeln: Fläche erobern, Festungen belagern, Fläche klauen
  function capture(run) {
    const out = { zones: [], deleted: [], stolen: [], sieged: 0, siegedFrom: [], gain: 0, capGeo: null, loops: run.polys.length, rev: newRev(), before: [], created: [] };
    const snap = z => { if (!out.before.some(b => b.id === z.id)) out.before.push({ id: z.id, z: JSON.stringify(stripId(z)) }); };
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
        if (h.z.owner !== me.id) { snap(h.z); out.zones.push(Object.assign({}, h.z, { fort: f - 1, fortAt: now, rev: out.rev })); out.sieged++; if (!out.siegedFrom.includes(h.z.owner)) out.siegedFrom.push(h.z.owner); }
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
      snap(h.z);
      if (!rest || T.area(rest) < 200) out.deleted.push(h.z.id);
      else out.zones.push(Object.assign({}, h.z, { geo: JSON.stringify(slim(rest).geometry), area: Math.round(T.area(rest)), rev: out.rev }));
    }
    out.stolen = Object.entries(stolen).map(([from, m2]) => ({ from, m2: Math.round(m2) }));
    // 3) Neues Gebiet anlegen
    if (cap) {
      const a = T.area(cap);
      if (a >= G.RULES.minLoopArea / 2) {
        out.capGeo = slim(cap).geometry;
        const nid = S.newId(); out.created.push(nid);
        out.zones.push({ id: nid, owner: me.id, geo: JSON.stringify(out.capGeo), fort: 0, fortAt: 0, area: Math.round(a), at: now, rev: out.rev });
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
    openSheet(`<h3>${res.gain ? 'Erobert!' : (run.sport === 'bike' ? 'Fahrt gespeichert' : 'Lauf gespeichert')}</h3>
      <div class="stat"><div><span class="num">${run.lengthKm.toFixed(1)}</span><small>km ${SPORT[run.sport].icon}</small></div>
      <div><span class="num">${fmtArea(res.gain).replace(' ', '&nbsp;')}</span><small>neu</small></div>
      <div><span class="num">${res.loops}</span><small>Schlaufen</small></div></div>
      <p class="lead">${msg}${run.dropped ? ` Abschnitte über ${G.RULES.maxSpeedKmh[run.sport]} km/h oder mit langen Pausen wurden nicht gezählt.` : ''}</p>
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
      await S.commit({ player: { fortPoints: (me.fortPoints || 0) + pts, lastActive: Date.now() }, feed: { kind: 'workout', wtype: wType, min, pts } });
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


  // ---------- Benachrichtigungen: Gebietsverlust ----------
  const hitsMe = f => f.owner !== me.id && ((f.stolen || []).some(x => x.from === me.id) || (f.siegedFrom || []).includes(me.id) || (f.kind === 'battle' && f.def === me.id && f.stars > 0));
  const lossText = f => {
    const n = `<b>${esc(player(f.owner).name)}</b>`, mine = (f.stolen || []).find(x => x.from === me.id);
    const parts = [];
    if (mine) parts.push(`hat dir ${fmtArea(mine.m2)} geklaut`);
    if ((f.siegedFrom || []).includes(me.id)) parts.push('hat eine deiner Festungen angegriffen');
    if (f.kind === 'battle') parts.push(`hat dein Dorf überfallen (${'⭐'.repeat(f.stars)})`);
    return `${n} ${parts.join(' und ')}.`;
  };
  let lossInit = false; const seenFeed = new Set();
  function checkLosses() {
    if (!state.feedReady) return;
    if (!lossInit) {
      lossInit = true;
      const since = me.lastSeen || 0, list = liveFeed().filter(f => f.at > since && hitsMe(f));
      state.feed.forEach(f => seenFeed.add(f.id));
      if (list.length && !$('sheet').classList.contains('open')) {
        openSheet(`<div style="max-width:150px;margin:-6px auto 0">${castleHTML(me, moodOf(me.id), false)}</div><h3>⚔️ Während du weg warst</h3><div style="margin:10px 0 14px">${list.map(f => `<div class="loss"><span class="dot" style="background:${esc(player(f.owner).color)};margin-top:5px"></span><div>${lossText(f)}<time style="display:block;font-size:12px;color:var(--mute)">${ago(f.at)}</time></div></div>`).join('')}</div>
          <p class="lead">Hol es dir zurück – oder trag ein Krafttraining ein und befestige deine Gebiete.</p><button class="btn" id="closeS" style="width:100%">Rache!</button>`);
        $('closeS').onclick = closeSheet;
      }
      S.commit({ player: { lastSeen: Date.now() } }).catch(() => {});
      return;
    }
    for (const f of state.feed) {
      if (seenFeed.has(f.id)) continue; seenFeed.add(f.id);
      if (f.kind !== 'undo' && hitsMe(f)) { toast('⚔️ ' + lossText(f).replace(/<[^>]+>/g, ''), 6000); try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch (e) {} }
    }
  }
  // Push über ntfy.sh (gratis, ohne eigenen Server)
  function ntfy(topic, title, msg) {
    if (!topic) return;
    const q = new URLSearchParams({ title, tags: 'crossed_swords', click: location.origin + location.pathname });
    fetch(`https://ntfy.sh/${encodeURIComponent(topic)}?${q}`, { method: 'POST', body: msg, mode: 'no-cors' }).catch(() => {});
  }
  function notifyVictims(run, res) {
    const ids = new Set([...res.stolen.map(x => x.from), ...res.siegedFrom]);
    for (const id of ids) {
      const v = state.players[id]; if (!v || !v.ntfy) continue;
      const st = res.stolen.find(x => x.from === id);
      const parts = [];
      if (st) parts.push(`hat dir ${fmtArea(st.m2)} geklaut`);
      if (res.siegedFrom.includes(id)) parts.push('hat deine Festung angegriffen');
      ntfy(v.ntfy, 'Revier: Angriff!', `${me.name} ${parts.join(' und ')} (${run.lengthKm.toFixed(1)} km ${SPORT[run.sport].verb}).`);
    }
  }
  $('pushOn').onclick = async () => {
    const rnd = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
    const topic = 'revier-' + rnd;
    await S.commit({ player: { ntfy: topic } });
    ntfy(topic, 'Revier', 'Push ist eingeschaltet. Hier meldet sich Revier, wenn dir jemand ein Gebiet klaut.');
    toast('Push eingeschaltet. Jetzt den Kanal in der ntfy-App abonnieren.', 5000);
  };
  $('pushCopy').onclick = async () => { try { await navigator.clipboard.writeText(me.ntfy); toast('Kanal kopiert.'); } catch (e) { toast('Kopieren ging nicht – bitte den Namen abschreiben.'); } };
  $('pushTest').onclick = () => { ntfy(me.ntfy, 'Revier: Test', 'Es funktioniert! 🎉'); toast('Test gesendet. Kommt er in der ntfy-App an?'); };
  $('pushOffBtn').onclick = () => S.commit({ player: { ntfy: '' } }).then(() => toast('Push ausgeschaltet.'));

  // ---------- Eroberungs-Animation ----------
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function celebrate(run, res) {
    const color = me.color || '#e4572e';
    let shape = null;
    if (res.capGeo) {
      shape = L.geoJSON(res.capGeo, { className: calm ? '' : 'conquer', style: { color, weight: 4, fillColor: color, fillOpacity: calm ? .45 : 0 } }).addTo(trackLayer);
      try { map.flyToBounds(shape.getBounds(), { padding: [60, 60], duration: calm ? 0 : .8 }); } catch (e) {}
    }
    const stolenTxt = res.stolen.map(x => `${fmtArea(x.m2)} von ${esc(player(x.from).name)}`).join(', ');
    const w = $('win');
    w.innerHTML = `<canvas></canvas><div class="badge">
      ${castleHTML(me, 'celebrate', false)}
      <div class="t">Erobert!</div><div class="big" id="winNum">0 m²</div>
      ${stolenTxt ? `<div style="font-size:14px;opacity:.85;margin-top:4px">geklaut: ${stolenTxt}</div>` : ''}</div>`;
    w.classList.remove('hidden');
    try { navigator.vibrate && navigator.vibrate([40, 40, 80]); } catch (e) {}
    const t0 = performance.now(), dur = calm ? 1 : 1200, el = $('winNum');
    const step = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = fmtArea(res.gain * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    if (!calm) confetti(w.querySelector('canvas'), [color, '#f2c14e', '#fff6dd']);
    setTimeout(() => { w.classList.add('hidden'); w.innerHTML = ''; showResult(run, res); }, calm ? 1200 : 2800);
  }
  function confetti(cv, colors) {
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const P = Array.from({ length: 140 }, () => ({ x: W / 2, y: H * .45, vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 4, r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - .5) * .4, col: colors[Math.random() * colors.length | 0] }));
    const t0 = performance.now();
    const tick = t => {
      c.clearRect(0, 0, W, H);
      for (const p of P) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.fillStyle = p.col; c.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); c.restore(); }
      if (t - t0 < 2600) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------- Live-Aufzeichnung ----------
  const REC_KEY = 'revier-rec-v1';
  let rec = null, recSport = 'run', recLine = null, recPreview = null, recTimer = null, wake = null;
  const recSave = () => { try { if (rec) localStorage.setItem(REC_KEY, JSON.stringify({ sport: rec.sport, pts: rec.pts, startedAt: rec.startedAt, pausedMs: rec.pausedMs })); } catch (e) {} };
  const recClear = () => { try { localStorage.removeItem(REC_KEY); } catch (e) {} };
  const fmtTime = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

  $('sportPick').onclick = e => { const b = e.target.closest('button'); if (!b) return; recSport = b.dataset.v; $('sportPick').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
  $('recBtn').onclick = () => {
    if (!('geolocation' in navigator)) return toast('Dieses Gerät kann kein GPS im Browser.');
    $('recSetup').classList.remove('hidden'); $('recLive').classList.add('hidden');
    $('rec').classList.remove('hidden'); document.body.classList.add('recording');
  };
  $('recCancel').onclick = () => { $('rec').classList.add('hidden'); document.body.classList.remove('recording'); };
  $('recStart').onclick = () => beginRec({ sport: recSport, pts: [], startedAt: Date.now(), pausedMs: 0 });

  function beginRec(r) {
    rec = Object.assign(r, { paused: false, pauseAt: 0, loops: 0, lastAcc: null });
    $('recSetup').classList.add('hidden'); $('recLive').classList.remove('hidden');
    $('rec').classList.remove('hidden'); document.body.classList.add('recording');
    $('rSpeedL').textContent = rec.sport === 'bike' ? 'km/h' : 'min/km';
    $('recPause').textContent = 'Pause'; $('recDiscard').classList.add('hidden');
    trackLayer.clearLayers();
    recLine = L.polyline(rec.pts.map(p => [p.lat, p.lon]), { color: me.color, weight: 5, opacity: .9 }).addTo(trackLayer);
    recPreview = L.layerGroup().addTo(trackLayer);
    rec.watch = navigator.geolocation.watchPosition(onPos, onPosErr, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    keepAwake();
    clearInterval(recTimer); recTimer = setInterval(recTick, 1000); recTick();
    updatePreview();
  }
  async function keepAwake() { try { if ('wakeLock' in navigator && rec && !rec.paused) wake = await navigator.wakeLock.request('screen'); } catch (e) {} }
  document.addEventListener('visibilitychange', () => {
    if (!rec) return;
    if (document.visibilityState === 'visible') { keepAwake(); rec.wasHidden && toast('Willkommen zurück. Während das Handy gesperrt war, konnte das GPS pausiert sein.', 5000); rec.wasHidden = false; }
    else rec.wasHidden = true;
  });
  function onPosErr(e) {
    $('rGpsDot').className = 'bad';
    $('rGps').textContent = e.code === 1 ? 'Kein GPS-Zugriff erlaubt' : 'GPS-Signal fehlt';
    if (e.code === 1) toast('Bitte erlaube den Standortzugriff (Einstellungen → Safari/Chrome → Standort).', 7000);
  }
  function onPos(pos) {
    if (!rec) return;
    const acc = pos.coords.accuracy; rec.lastAcc = acc;
    $('rGpsDot').className = acc <= 35 ? 'ok' : 'bad';
    $('rGps').textContent = acc <= 35 ? `GPS ±${Math.round(acc)} m` : `Ungenau (±${Math.round(acc)} m)`;
    if (rec.paused || acc > 35) return;
    const p = { lat: +pos.coords.latitude.toFixed(7), lon: +pos.coords.longitude.toFixed(7), t: pos.timestamp || Date.now() };
    const last = rec.pts[rec.pts.length - 1];
    if (last && map.distance([last.lat, last.lon], [p.lat, p.lon]) < 4) return;
    rec.pts.push(p); recLine.addLatLng([p.lat, p.lon]);
    if (!map.getBounds().pad(-.2).contains([p.lat, p.lon])) map.panTo([p.lat, p.lon]);
    if (rec.pts.length === 1) map.setView([p.lat, p.lon], 16);
    if (rec.pts.length % 3 === 0) recSave();
    if (rec.pts.length % 10 === 0) updatePreview();
  }
  function recDistKm() { let d = 0; for (let i = 1; i < rec.pts.length; i++) d += map.distance([rec.pts[i - 1].lat, rec.pts[i - 1].lon], [rec.pts[i].lat, rec.pts[i].lon]); return d / 1000; }
  function recTick() {
    if (!rec) return;
    const ms = (rec.paused ? rec.pauseAt : Date.now()) - rec.startedAt - rec.pausedMs, km = recDistKm();
    $('rTime').textContent = fmtTime(ms); $('rKm').textContent = km.toFixed(2);
    if (km < .05) $('rSpeed').textContent = '–';
    else if (rec.sport === 'bike') $('rSpeed').textContent = (km / (ms / 3.6e6)).toFixed(1);
    else { const pace = ms / 60000 / km; $('rSpeed').textContent = `${Math.floor(pace)}:${String(Math.round(pace % 1 * 60)).padStart(2, '0')}`; }
  }
  function updatePreview() {
    if (!rec || rec.pts.length < 8) return;
    const r = safe(() => G.analyze(rec.pts, rec.sport)); if (!r) return;
    recPreview.clearLayers();
    let area = 0;
    for (const f of r.polys) { area += T.area(f); L.geoJSON(f, { style: { color: me.color, weight: 2, dashArray: '6 5', fillColor: me.color, fillOpacity: .2 }, interactive: false }).addTo(recPreview); }
    $('rArea').textContent = area < 1e5 ? Math.round(area).toLocaleString('de-CH') : (area / 1e6).toFixed(2) + ' km²';
    if (r.polys.length > rec.loops) {
      rec.loops = r.polys.length;
      const d = document.createElement('div'); d.className = 'loopflash'; d.textContent = `🏰 Schlaufe geschlossen! ${fmtArea(area)}`;
      document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
      try { navigator.vibrate && navigator.vibrate([60, 40, 60]); } catch (e) {}
    }
  }
  $('recPause').onclick = () => {
    if (!rec) return;
    if (rec.paused) { rec.pausedMs += Date.now() - rec.pauseAt; rec.paused = false; $('recPause').textContent = 'Pause'; $('recDiscard').classList.add('hidden'); keepAwake(); }
    else { rec.paused = true; rec.pauseAt = Date.now(); $('recPause').textContent = 'Weiter'; $('recDiscard').classList.remove('hidden'); }
    recSave(); recTick();
  };
  function endRec() {
    if (rec && rec.watch != null) navigator.geolocation.clearWatch(rec.watch);
    clearInterval(recTimer); try { wake && wake.release(); } catch (e) {} wake = null;
    $('rec').classList.add('hidden'); document.body.classList.remove('recording');
    const r = rec; rec = null; recClear(); return r;
  }
  $('recDiscard').onclick = () => {
    openSheet(`<h3>Aufzeichnung verwerfen?</h3><p class="lead">Die Strecke wird gelöscht und zählt nicht.</p><div class="row"><button class="btn" id="dYes" style="background:var(--red)">Verwerfen</button><button class="btn ghost" id="closeS">Zurück</button></div>`);
    $('closeS').onclick = closeSheet;
    $('dYes').onclick = () => { endRec(); trackLayer.clearLayers(); closeSheet(); toast('Aufzeichnung verworfen.'); };
  };
  $('recStop').onclick = async () => {
    if (!rec) return;
    if (rec.pts.length < 8) { toast('Noch zu wenig GPS-Punkte. Lauf noch etwas weiter oder verwirf die Aufzeichnung.', 5000); return; }
    const r = endRec();
    try { await processRun(r.pts, r.sport); }
    catch (err) { toast(err.message, 6000); if (!/schon/.test(err.message)) try { localStorage.setItem(REC_KEY, JSON.stringify(r)); } catch (e) {} }
  };
  // Nach Absturz/Neuladen: angefangene Aufzeichnung wiederherstellen
  function checkRecovery() {
    let r; try { r = JSON.parse(localStorage.getItem(REC_KEY)); } catch (e) {}
    if (!r || !r.pts || !r.pts.length) return;
    openSheet(`<h3>Angefangene Aufzeichnung</h3><p class="lead">${SPORT[r.sport] ? SPORT[r.sport].icon : ''} ${r.pts.length} GPS-Punkte vom ${new Date(r.startedAt).toLocaleString('de-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.</p>
      <div class="row" style="flex-wrap:wrap"><button class="btn gold" id="rcGo">Weiter aufzeichnen</button><button class="btn" id="rcEnd">Beenden &amp; erobern</button><button class="btn ghost" id="rcDel">Löschen</button></div>`);
    $('rcGo').onclick = () => { closeSheet(); beginRec(r); };
    $('rcEnd').onclick = async () => { closeSheet(); recClear(); try { await processRun(r.pts, r.sport); } catch (err) { toast(err.message, 6000); } };
    $('rcDel').onclick = () => { recClear(); closeSheet(); };
  }


  // ---------- Meine Aktivitäten: löschen & zurücksetzen ----------
  let myActs = [];
  const actText = f => {
    if (f.kind === 'run') { const sp = SPORT[f.sport] || SPORT.run; return `${sp.icon} ${(+f.km).toFixed(1)} km ${sp.verb} · ${fmtArea(f.gain || 0)} erobert`; }
    if (f.kind === 'workout') return `💪 ${f.min} Min ${esc(f.wtype)} · +${f.pts} Punkte`;
    if (f.kind === 'fort') return `🏰 Gebiet auf Stufe ${f.level} befestigt`;
    return '';
  };
  async function loadActs() {
    $('actList').innerHTML = '<p class="lead">Lade…</p>';
    try {
      const all = await S.myActivities();
      const gone = new Set(all.filter(f => f.kind === 'undo').map(f => f.ref));
      myActs = all.filter(f => f.kind !== 'undo' && !gone.has(f.id) && actText(f)).sort((a, b) => b.at - a.at);
      $('actList').innerHTML = myActs.map((f, i) => `<div class="act"><div>${actText(f)}<time>${new Date(f.at).toLocaleString('de-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time></div><button class="btn ghost" data-i="${i}">Löschen</button></div>`).join('') || '<p class="lead">Noch keine Aktivitäten.</p>';
    } catch (e) { $('actList').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
  $('actList').onclick = e => { const b = e.target.closest('button[data-i]'); if (b) askUndo(myActs[+b.dataset.i]); };

  // Prüft, ob die Gebiete seit dieser Aktivität unverändert sind, und baut die Rücknahme
  function planUndo(f) {
    const p = { zones: [], deleteZones: [], player: {}, feed: { kind: 'undo', ref: f.id } };
    if (f.kind === 'workout') {
      if ((me.fortPoints || 0) < f.pts) throw new Error(`Die ${f.pts} Festungspunkte sind schon verbaut. Lösche zuerst die Befestigungen, für die du sie gebraucht hast.`);
      p.player.fortPoints = (me.fortPoints || 0) - f.pts; return p;
    }
    if (!f.undo) throw new Error('Diese Aktivität stammt aus einer älteren App-Version und kann nicht automatisch rückgängig gemacht werden. Du kannst aber unten alles zurücksetzen.');
    const u = f.undo;
    for (const id of u.created) {
      const z = state.zones[id];
      if (!z || z.rev !== u.rev) throw new Error('Geht nicht mehr: Seit dieser Aktivität wurde in diesem Gebiet weitergespielt. Lösche zuerst die neueren Aktivitäten.');
      p.deleteZones.push(id);
    }
    for (const b of u.before) {
      const z = state.zones[b.id], wasDeleted = (u.deleted || []).includes(b.id) && !z;
      if (!wasDeleted && (!z || z.rev !== u.rev)) throw new Error('Geht nicht mehr: Jemand hat seither in diesem Gebiet gespielt. Lösche zuerst die neueren Aktivitäten.');
      p.zones.push(Object.assign(JSON.parse(b.z), { id: b.id, rev: newRev() }));
    }
    if (f.kind === 'run') {
      const k = f.sport === 'bike' ? 'kmBike' : 'km';
      p.player[k] = Math.max(0, (me[k] || 0) - (+f.km || 0));
      if (f.runKey) p.player.runs = (me.runs || []).filter(r => r !== f.runKey);
    }
    if (f.kind === 'fort') p.player.fortPoints = (me.fortPoints || 0) + 1;
    return p;
  }
  function askUndo(f) {
    let plan, err = '';
    try { plan = planUndo(f); } catch (e) { err = e.message; }
    openSheet(`<h3>Aktivität löschen?</h3><p class="lead" style="margin:6px 0 10px">${actText(f)}</p>
      ${err ? `<p class="err">${esc(err)}</p><button class="btn ghost" id="closeS" style="width:100%">OK</button>`
        : `<p class="lead">${f.kind === 'run' ? 'Das eroberte Gebiet verschwindet wieder, geklaute Flächen gehen an ihre Besitzer zurück und die Kilometer werden abgezogen.' : f.kind === 'fort' ? 'Die Festung sinkt wieder um eine Stufe, du bekommst den Punkt zurück.' : 'Die Festungspunkte werden wieder abgezogen.'}</p>
        <div class="row"><button class="btn" id="uYes" style="background:var(--red)">Löschen</button><button class="btn ghost" id="closeS">Abbrechen</button></div>`}`);
    $('closeS').onclick = closeSheet;
    if ($('uYes')) $('uYes').onclick = async () => {
      $('uYes').disabled = true;
      try { await S.commit(plan); closeSheet(); toast('Gelöscht und zurückgesetzt.'); loadActs(); }
      catch (e) { toast('Fehler: ' + e.message, 5000); $('uYes').disabled = false; }
    };
  }
  $('resetAll').onclick = () => {
    openSheet(`<h3>Alles zurücksetzen?</h3><p class="lead">Alle deine Gebiete, Kilometer und Festungspunkte werden gelöscht. Dein Konto, Name und deine Burg bleiben. Das kann man nicht rückgängig machen.</p>
      <div class="row"><button class="btn" id="rYes" style="background:var(--red)">Alles zurücksetzen</button><button class="btn ghost" id="closeS">Abbrechen</button></div>`);
    $('closeS').onclick = closeSheet;
    $('rYes').onclick = async () => {
      $('rYes').disabled = true;
      try {
        const all = await S.myActivities(), gone = new Set(all.filter(f => f.kind === 'undo').map(f => f.ref));
        const marks = all.filter(f => f.kind !== 'undo' && !gone.has(f.id)).map(f => ({ kind: 'undo', ref: f.id }));
        await S.commit({ deleteZones: myZones().map(z => z.id), player: { km: 0, kmBike: 0, fortPoints: 0, runs: [] }, feed: marks.slice(0, 400) });
        closeSheet(); toast('Zurückgesetzt. Viel Glück beim Neustart!'); loadActs();
      } catch (e) { toast('Fehler: ' + e.message, 5000); $('rYes').disabled = false; }
    };
  };


  // ---------- Volkszählung (Häuser × 4 Personen) ----------
  const censusBusy = new Set(); let censusRunning = false; const censusFailed = new Set();
  async function census(id, force) {
    if (censusBusy.has(id) || !window.RevierCensus) return; censusBusy.add(id);
    const run = async () => {
      const z = state.zones[id]; if (!z || (!force && z.pop != null)) return;
      try {
        const geo = JSON.parse(z.geo), r = await RevierCensus.count(geo);
        if (state.zones[id] && state.zones[id].geo === z.geo) await S.patchZone(id, { pop: r.pop, houses: Math.round(r.pop / RevierCensus.PER_HOUSE) });
      } catch (e) { censusFailed.add(id); console.warn('Volkszählung', e); }
    };
    // nacheinander, damit der Gratis-Dienst nicht überlastet wird
    const wait = () => new Promise(r => setTimeout(r, 1200));
    while (censusRunning) await wait();
    censusRunning = true; try { await run(); } finally { censusRunning = false; censusBusy.delete(id); }
  }
  function censusQueue() { for (const z of myZones()) if (z.pop == null && !censusFailed.has(z.id)) census(z.id); }
  const popOf = pid => { let n = 0; for (const z of Object.values(state.zones)) if (z.owner === pid) n += z.pop || 0; return n; };

  // Schnittstelle für das Kampf-Modul
  window.Revier = { get me() { return me; }, get state() { return state; }, S, $, toast, openSheet, closeSheet, esc, fmtArea, player, castleHTML, castleCfg, ntfy, popOf, liveFeed };

  // ---------- Tabs ----------
  $('tabs').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    $('tabs').querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b));
    for (const id of ['pageRank', 'pageFort', 'pageKampf', 'pageMe']) $(id).classList.toggle('hidden', id !== b.dataset.p);
    if (b.dataset.p === 'pageKampf' && window.RevierKampf) RevierKampf.open();
    const onMap = b.dataset.p === 'map';
    $('fabs').classList.toggle('hidden', !onMap); $('locate').classList.toggle('hidden', !onMap);
    if (b.dataset.p === 'pageMe') { colorPicker($('colorPick2'), me.color, c => profColor = c); draft = null; drawEditor(); loadActs(); }
    if (onMap && map) setTimeout(() => map.invalidateSize(), 50);
  };
}
