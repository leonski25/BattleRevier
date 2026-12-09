// Revier – Spiellogik ohne Abhängigkeiten (läuft im Browser und in Node)
(function (root) {
  const R = 6371000;
  const RULES = {
    minLoopArea: 1500,      // m² – kleinere Schlaufen zählen nicht
    minStep: 8,             // m – Punkte dichter als das werden ausgedünnt
    maxSpeedKmh: { run: 25, bike: 60 }, // schneller = Fahrzeug → Spur wird getrennt
    bikeGuessKmh: 14,       // Durchschnitt darüber → als Velofahrt werten
    maxGapSec: 300,         // Pause länger als 5 Min → Spur wird getrennt
    closeDist: 60,          // m – Ende nah am Start gilt als geschlossen
    maxFort: 3,             // höchste Festungsstufe
    fortDecayDays: 7,       // pro 7 Tage ohne Pflege −1 Stufe
    minutesPerFortPoint: 15 // 15 Min Krafttraining = 1 Festungspunkt
  };

  // ---------- Dateien lesen ----------
  function parseTrackXML(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const pts = readPoints(doc);
    // Sportart aus der Datei lesen (GPX <type>, TCX Sport="Biking")
    const typ = [...doc.getElementsByTagName('type')].map(e => e.textContent).join(' ')
      + ' ' + [...doc.getElementsByTagName('Activity')].map(e => e.getAttribute('Sport')).join(' ');
    let sport = null;
    if (/bik|cycl|ride|velo|rad/i.test(typ)) sport = 'bike';
    else if (/run|walk|hik|lauf|wander/i.test(typ)) sport = 'run';
    return { pts, sport };
  }
  function readPoints(doc) {
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Datei ist kein gültiges GPX/TCX');
    const pts = [];
    const trk = doc.getElementsByTagName('trkpt');
    for (const p of trk) {
      const t = p.getElementsByTagName('time')[0];
      pts.push({ lat: +p.getAttribute('lat'), lon: +p.getAttribute('lon'), t: t ? Date.parse(t.textContent) : NaN });
    }
    if (!pts.length) { // TCX (Garmin)
      for (const tp of doc.getElementsByTagName('Trackpoint')) {
        const la = tp.getElementsByTagName('LatitudeDegrees')[0];
        const lo = tp.getElementsByTagName('LongitudeDegrees')[0];
        if (!la || !lo) continue;
        const t = tp.getElementsByTagName('Time')[0];
        pts.push({ lat: +la.textContent, lon: +lo.textContent, t: t ? Date.parse(t.textContent) : NaN });
      }
    }
    if (!pts.length) { // GPX-Route ohne Zeit
      for (const p of doc.getElementsByTagName('rtept')) pts.push({ lat: +p.getAttribute('lat'), lon: +p.getAttribute('lon'), t: NaN });
    }
    return pts.filter(p => isFinite(p.lat) && isFinite(p.lon));
  }

  // ---------- Geometrie ----------
  function makeProj(lat0, lon0) {
    const k = Math.cos(lat0 * Math.PI / 180);
    return {
      fwd: p => ({ x: (p.lon - lon0) * Math.PI / 180 * R * k, y: (p.lat - lat0) * Math.PI / 180 * R }),
      inv: q => [lon0 + q.x / (R * k) * 180 / Math.PI, lat0 + q.y / R * 180 / Math.PI]
    };
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function ringArea(r) { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; }
  function segX(p, p2, q, q2) {
    const rx = p2.x - p.x, ry = p2.y - p.y, sx = q2.x - q.x, sy = q2.y - q.y;
    const d = rx * sy - ry * sx; if (Math.abs(d) < 1e-9) return null;
    const t = ((q.x - p.x) * sy - (q.y - p.y) * sx) / d, u = ((q.x - p.x) * ry - (q.y - p.y) * rx) / d;
    return (t >= 0 && t < 1 && u >= 0 && u < 1) ?{ x: p.x + t * rx, y: p.y + t * ry } : null;
  }

  // Spur in Abschnitte teilen (Fahrzeug-Tempo oder lange Pausen)
  function splitTrack(pts, proj, maxKmh) {
    const parts = []; let cur = []; let prev = null; let dropped = 0;
    for (const p of pts) {
      const q = Object.assign(proj.fwd(p), { t: p.t });
      if (prev) {
        const dt = (q.t - prev.t) / 1000, d = dist(q, prev);
        if (isFinite(dt) && dt > 0 && (d / dt * 3.6 > maxKmh || dt > RULES.maxGapSec)) {
          if (cur.length > 1) parts.push(cur); cur = []; dropped++;
        } else if (d < RULES.minStep) continue;
      }
      cur.push(q); prev = q;
    }
    if (cur.length > 1) parts.push(cur);
    return { parts, dropped };
  }

  // Loops finden: jede Kreuzung schneidet eine Schlaufe ab („loop erasing")
  function findLoops(path) {
    const loops = []; const active = [path[0]];
    const close = ring => { if (ring.length >= 4 && ringArea(ring) >= RULES.minLoopArea) loops.push(ring); };
    for (let n = 1; n < path.length; n++) {
      const q = path[n], last = active[active.length - 1];
      for (let i = active.length - 3; i >= 0; i--) {
        const X = segX(active[i], active[i + 1], last, q);
        if (X) { close([X, ...active.slice(i + 1)]); active.length = i + 1; active.push(X); break; }
      }
      active.push(q);
    }
    // Ende nahe beim Start → als geschlossen werten
    if (active.length >= 4 && dist(active[0], active[active.length - 1]) <= RULES.closeDist) close(active.slice());
    return loops;
  }

  function trackLength(parts) { let s = 0; for (const p of parts) for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]); return s; }

  // Ganze Analyse: Punkte → Loops als GeoJSON-Polygone (lon/lat)
  // Velo oder Lauf anhand des Durchschnittstempos (nur Bewegungszeit)
  function guessSport(pts) {
    const proj = makeProj(pts[0].lat, pts[0].lon); let d = 0, t = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dt = (b.t - a.t) / 1000;
      if (!isFinite(dt) || dt <= 0 || dt > 60) continue;
      const s = dist(proj.fwd(a), proj.fwd(b)); if (s / dt < 0.5) continue; // Stillstand
      d += s; t += dt;
    }
    return t > 0 && d / t * 3.6 > RULES.bikeGuessKmh ? 'bike' : 'run';
  }

  function analyze(pts, sport) {
    if (pts.length < 4) throw new Error('Zu wenige GPS-Punkte in der Aufzeichnung');
    sport = sport || guessSport(pts);
    const proj = makeProj(pts[0].lat, pts[0].lon);
    const { parts, dropped } = splitTrack(pts, proj, RULES.maxSpeedKmh[sport]);
    const polys = [];
    for (const part of parts) for (const ring of findLoops(part)) {
      const c = ring.map(proj.inv); c.push(c[0]);
      polys.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [c] } });
    }
    const t0 = pts.find(p => isFinite(p.t)), t1 = [...pts].reverse().find(p => isFinite(p.t));
    return {
      polys,
      lengthKm: trackLength(parts) / 1000,
      line: parts.map(p => p.map(q => { const [lo, la] = proj.inv(q); return [la, lo]; })),
      sport,
      startedAt: t0 ? t0.t : Date.now(),
      durationMin: t0 && t1 ? (t1.t - t0.t) / 60000 : 0,
      dropped
    };
  }

  // ---------- Festungen ----------
  function effectiveFort(zone, now) {
    if (!zone.fort) return 0;
    const lost = Math.floor((now - (zone.fortAt || 0)) / (RULES.fortDecayDays * 864e5));
    return Math.max(0, zone.fort - lost);
  }
  const pointsForWorkout = min => Math.floor(min / RULES.minutesPerFortPoint);

  const api = { RULES, parseTrackXML, analyze, guessSport, findLoops, splitTrack, makeProj, ringArea, effectiveFort, pointsForWorkout };
  if (typeof module !== 'undefined') module.exports = api; else root.RevierGame = api;
})(this);
