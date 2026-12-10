// Revier – Volkszählung: Gebäude im Gebiet aus OpenStreetMap zählen und Einwohner schätzen
(function (root) {
  const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  const ZERO = new Set(['garage', 'garages', 'shed', 'barn', 'farm_auxiliary', 'industrial', 'commercial', 'retail', 'office', 'warehouse', 'church', 'chapel', 'cathedral', 'mosque', 'synagogue', 'temple', 'school', 'kindergarten', 'university', 'college', 'hospital', 'public', 'civic', 'government', 'train_station', 'transportation', 'roof', 'hut', 'greenhouse', 'service', 'transformer_tower', 'carport', 'stable', 'cowshed', 'sty', 'bunker', 'ruins', 'construction', 'parking', 'sports_hall', 'grandstand', 'toilets', 'kiosk', 'supermarket', 'hotel', 'water_tower', 'silo', 'storage_tank', 'boathouse', 'tent', 'container', 'manufacture', 'military']);

  const PER_HOUSE = 4; // Annahme: 4 Personen pro Haus
  // Garagen, Scheunen, Kirchen usw. zählen nicht als Haus
  function persons(tags) {
    const b = (tags.building || 'yes').toLowerCase();
    return ZERO.has(b) ? 0 : PER_HOUSE;
  }

  // Polygon für Overpass: äussere Ringe, auf max. 150 Punkte ausgedünnt
  function polys(geo) {
    const rings = geo.type === 'Polygon' ? [geo.coordinates[0]] : geo.type === 'MultiPolygon' ? geo.coordinates.map(p => p[0]) : [];
    return rings.map(r => {
      const step = Math.max(1, Math.ceil(r.length / 150));
      return r.filter((_, i) => i % step === 0).map(([lo, la]) => `${la.toFixed(6)} ${lo.toFixed(6)}`).join(' ');
    }).filter(s => s.split(' ').length >= 6);
  }

  async function count(geo) {
    const ps = polys(geo);
    if (!ps.length) return { pop: 0, buildings: 0 };
    const q = `[out:json][timeout:25];(${ps.map(p => `way["building"](poly:"${p}");`).join('')});out tags;`;
    let lastErr;
    for (const url of ENDPOINTS) {
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        if (!r.ok) throw new Error('Overpass ' + r.status);
        const j = await r.json();
        let pop = 0, n = 0;
        for (const e of j.elements || []) { const p = persons(e.tags || {}); pop += p; if (p > 0) n++; }
        return { pop: Math.round(pop), buildings: n };
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('Volkszählung nicht erreichbar');
  }

  root.RevierCensus = { count, persons, PER_HOUSE };
})(this);
