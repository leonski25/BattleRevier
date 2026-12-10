// Revier – Burg mit Avatar als SVG (Stimmungen: celebrate, happy, neutral, sad, crying, sleepy)
(function (root) {
  const OPT = {
    material: { stein: ['#a7adb3', '#8a9097'], sand: ['#e2c48d', '#c9a86c'], holz: ['#a9714b', '#8a5a3a'], marmor: ['#f1efe9', '#d6d2c8'], obsidian: ['#4a4f5c', '#373b45'] },
    towers: [0, 1, 2],
    roof: ['#c0392b', '#2e86de', '#16a085', '#8e44ad', '#f39c12', '#2c3e50', '#d63384'],
    flag: ['uni', 'streifen', 'kreuz', 'stern'],
    skin: ['#f6d7c3', '#eac4a3', '#d4a07a', '#a8714a', '#6e4630'],
    hair: ['kurz', 'lang', 'irokese', 'locken', 'glatze'],
    hairColor: ['#2b2118', '#6b3e1f', '#c58b3c', '#e8d27a', '#a33a2a', '#7d7d7d'],
    hat: ['keiner', 'krone', 'helm', 'kappe', 'wikinger']
  };
  const LABEL = {
    material: { stein: 'Stein', sand: 'Sandstein', holz: 'Holz', marmor: 'Marmor', obsidian: 'Obsidian' },
    towers: { 0: 'Keine', 1: 'Einer', 2: 'Zwei' },
    flag: { uni: 'Einfarbig', streifen: 'Streifen', kreuz: 'Kreuz', stern: 'Stern' },
    hair: { kurz: 'Kurz', lang: 'Lang', irokese: 'Irokese', locken: 'Locken', glatze: 'Glatze' },
    hat: { keiner: 'Keiner', krone: 'Krone', helm: 'Helm', kappe: 'Kappe', wikinger: 'Wikinger' }
  };
  const DEFAULT = { material: 'stein', towers: 2, roof: '#c0392b', flag: 'uni', skin: '#eac4a3', hair: 'kurz', hairColor: '#6b3e1f', hat: 'keiner' };
  const HEX = /^#[0-9a-f]{6}$/i;

  // Werte von anderen Spielern nie ungeprüft übernehmen
  function clean(c) {
    c = c || {}; const o = {};
    o.material = OPT.material[c.material] ? c.material : DEFAULT.material;
    o.towers = OPT.towers.includes(+c.towers) ? +c.towers : DEFAULT.towers;
    for (const k of ['roof', 'skin', 'hairColor']) o[k] = OPT[k].includes(c[k]) ? c[k] : DEFAULT[k];
    for (const k of ['flag', 'hair', 'hat']) o[k] = OPT[k].includes(c[k]) ? c[k] : DEFAULT[k];
    return o;
  }
  const pick = a => a[Math.random() * a.length | 0];
  function random() {
    return { material: pick(Object.keys(OPT.material)), towers: pick(OPT.towers), roof: pick(OPT.roof), flag: pick(OPT.flag), skin: pick(OPT.skin), hair: pick(OPT.hair), hairColor: pick(OPT.hairColor), hat: pick(OPT.hat) };
  }

  function svg(cfg, mood, color) {
    const c = clean(cfg), m = mood || 'happy', [wall, wallDk] = OPT.material[c.material];
    color = HEX.test(color || '') ? color : '#e4572e';
    const ink = '#2a1f1a', sad = m === 'sad' || m === 'crying', party = m === 'celebrate';
    const out = [];
    out.push(`<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`);
    out.push(`<ellipse cx="60" cy="108" rx="48" ry="7" fill="rgba(0,0,0,.2)"/>`);

    // Türme (hinter der Mauer)
    const tower = x => `<rect x="${x}" y="46" width="22" height="60" fill="${wallDk}"/><rect x="${x}" y="46" width="11" height="60" fill="${wall}"/>
      <path d="M${x - 3} 47 L${x + 11} 20 L${x + 25} 47Z" fill="${c.roof}"/><path d="M${x + 11} 20 L${x + 25} 47 H${x + 11}Z" fill="rgba(0,0,0,.18)"/>
      <rect x="${x + 9}" y="60" width="4" height="9" rx="2" fill="${ink}"/>`;
    if (c.towers >= 1) out.push(tower(90));
    if (c.towers >= 2) out.push(tower(8));

    // Fahne
    const fx = c.towers >= 1 ? 101 : 88, ftop = c.towers >= 1 ? (sad ? 14 : 2) : (sad ? 34 : 22), fBase = c.towers >= 1 ? 21 : 51;
    out.push(`<line x1="${fx}" y1="${ftop}" x2="${fx}" y2="${fBase}" stroke="${ink}" stroke-width="2"/>`);
    const fy = ftop + 1;
    out.push(`<g class="flag"><path d="M${fx + 1} ${fy} h19 l-4 6 l4 6 h-19z" fill="${color}"/>`);
    if (c.flag === 'streifen') out.push(`<rect x="${fx + 1}" y="${fy + 4.5}" width="16" height="3" fill="#fff"/>`);
    if (c.flag === 'kreuz') out.push(`<rect x="${fx + 7}" y="${fy}" width="3" height="12" fill="#fff"/><rect x="${fx + 1}" y="${fy + 4.5}" width="15" height="3" fill="#fff"/>`);
    if (c.flag === 'stern') out.push(`<path d="M${fx + 9} ${fy + 2} l1.3 2.7 3 .4 -2.2 2 .6 3 -2.7-1.5 -2.7 1.5 .6-3 -2.2-2 3-.4z" fill="#fff"/>`);
    out.push(`</g>`);

    // Avatar (schaut über die Mauer)
    const sk = c.skin, hc = c.hairColor;
    out.push(`<g class="av">`);
    if (party) out.push(`<path d="M50 60 L38 34" stroke="${sk}" stroke-width="7" stroke-linecap="round"/><path d="M70 60 L82 34" stroke="${sk}" stroke-width="7" stroke-linecap="round"/><circle cx="38" cy="33" r="5" fill="${sk}"/><circle cx="82" cy="33" r="5" fill="${sk}"/>`);
    if (c.hair === 'lang') out.push(`<path d="M45 40 Q44 58 49 60 H71 Q76 58 75 40Z" fill="${hc}"/>`);
    out.push(`<circle cx="60" cy="44" r="13.5" fill="${sk}"/>`);
    if (c.hair === 'kurz' || c.hair === 'lang') out.push(`<path d="M46.5 43 Q46 29.5 60 29.5 Q74 29.5 73.5 43 Q71 35 60 35.5 Q50 35 46.5 43Z" fill="${hc}"/>`);
    if (c.hair === 'irokese') out.push(`<path d="M56 33 L54 22 L58 27 L60 19 L62 27 L66 22 L64 33Z" fill="${hc}"/>`);
    if (c.hair === 'locken') out.push(['50,34', '55,31', '60,30', '65,31', '70,34', '47,39', '73,39'].map(p => { const [x, y] = p.split(','); return `<circle cx="${x}" cy="${y}" r="4.6" fill="${hc}"/>`; }).join(''));
    // Gesicht
    if (m === 'sleepy') out.push(`<path d="M53 43 h4 M63 43 h4" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`);
    else if (party) out.push(`<path d="M52.5 43 q2.5-3 5 0 M62.5 43 q2.5-3 5 0" stroke="${ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`);
    else out.push(`<circle cx="55" cy="42.5" r="1.9" fill="${ink}"/><circle cx="65" cy="42.5" r="1.9" fill="${ink}"/>`);
    if (sad) out.push(`<path d="M51.5 38.5 l5 1.5 M68.5 38.5 l-5 1.5" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>`);
    const mouth = {
      celebrate: `<path d="M53 47.5 Q60 57 67 47.5Z" fill="${ink}"/><path d="M56 51.5 Q60 54.5 64 51.5" fill="#e06666"/>`,
      happy: `<path d="M54 48 Q60 53 66 48" stroke="${ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
      neutral: `<path d="M55 50 h10" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`,
      sad: `<path d="M54 52 Q60 47 66 52" stroke="${ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
      crying: `<path d="M54 53 Q60 46.5 66 53Z" fill="${ink}"/>`,
      sleepy: `<ellipse cx="60" cy="50.5" rx="2.2" ry="1.6" fill="${ink}"/>`
    }[m] || '';
    out.push(mouth);
    if (party || m === 'happy') out.push(`<circle cx="51" cy="47.5" r="2.4" fill="#f08a8a" opacity=".55"/><circle cx="69" cy="47.5" r="2.4" fill="#f08a8a" opacity=".55"/>`);
    if (m === 'crying') out.push(`<path class="tear" d="M54 45 q-1.6 3 0 4 q1.6-1 0-4z" fill="#5dade2"/><path class="tear t2" d="M66 45 q-1.6 3 0 4 q1.6-1 0-4z" fill="#5dade2"/>`);
    if (m === 'sad') out.push(`<path class="tear" d="M54 45 q-1.4 2.6 0 3.5 q1.4-.9 0-3.5z" fill="#5dade2"/>`);
    // Hüte
    if (c.hat === 'krone') out.push(`<path d="M48 34 L48 23 L54 29 L60 20 L66 29 L72 23 L72 34Z" fill="#f2c14e" stroke="#b8860b" stroke-width="1"/><circle cx="60" cy="29" r="1.8" fill="#c0392b"/>`);
    if (c.hat === 'helm' || c.hat === 'wikinger') out.push(`<path d="M45.5 41 Q45.5 26.5 60 26.5 Q74.5 26.5 74.5 41Z" fill="#9aa3ab"/><path d="M45.5 41 Q45.5 26.5 60 26.5 L60 41Z" fill="#b8c0c7"/><rect x="58.5" y="38" width="3" height="8" fill="#7d868e"/>`);
    if (c.hat === 'wikinger') out.push(`<path d="M46 33 Q36 30 37 18 Q41 28 48 29Z" fill="#f3ead2"/><path d="M74 33 Q84 30 83 18 Q79 28 72 29Z" fill="#f3ead2"/>`);
    if (c.hat === 'kappe') out.push(`<path d="M46 38 Q46 26 60 26 Q74 26 74 38Z" fill="${c.roof}"/><path d="M58 37 H84 Q82 41 72 41 H58Z" fill="${c.roof}"/><path d="M58 37 H84 Q82 41 72 41 H58Z" fill="rgba(0,0,0,.2)"/>`);
    out.push(`</g>`);

    // Hauptmauer mit Zinnen (Lücke in der Mitte für den Avatar)
    out.push(`<path d="M22 58 V50 h10 v6 h4 v-6 h10 v8 h28 v-8 h10 v6 h4 v-6 h10 v8 V106 H22Z" fill="${wall}"/>`);
    out.push(`<path d="M60 58 h38 V106 H60Z" fill="${wallDk}" opacity=".55"/>`);
    out.push(`<path d="M22 72 H98 M22 88 H98 M40 58 V72 M80 58 V72 M31 72 V88 M60 72 V88 M89 72 V88 M44 88 V106 M76 88 V106" stroke="rgba(0,0,0,.12)" stroke-width="1.2"/>`);
    out.push(`<path d="M50 106 V92 a10 10 0 0 1 20 0 V106Z" fill="${ink}"/><path d="M52 106 V92.5 a8 8 0 0 1 16 0 V106" fill="none" stroke="#6b4a2f" stroke-width="2"/>`);
    out.push(`<rect x="34" y="76" width="4.5" height="9" rx="2.2" fill="${ink}"/><rect x="81.5" y="76" width="4.5" height="9" rx="2.2" fill="${ink}"/>`);
    if (sad) out.push(`<path d="M30 60 l5 7 -3 5 5 6 M88 92 l-4-6 3-4 -4-5" stroke="${ink}" stroke-width="1.4" fill="none" stroke-linejoin="round" opacity=".7"/>`);
    if (m === 'crying') out.push(`<path d="M72 62 l-3 6 4 4 -2 6" stroke="${ink}" stroke-width="1.4" fill="none" opacity=".7"/>`);
    if (m === 'sleepy') out.push(`<g class="z" font-family="sans-serif" font-weight="700" fill="${ink}"><text x="76" y="30" font-size="10">z</text><text x="84" y="21" font-size="13">Z</text></g>`);
    if (party) out.push(`<g class="cf">${[[14, 18, '#f2c14e'], [104, 30, color], [24, 6, color], [94, 8, '#2e86de'], [8, 36, '#16a085'], [112, 52, '#f2c14e']].map(([x, y, f], i) => `<rect x="${x}" y="${y}" width="5" height="3" rx="1" fill="${f}" transform="rotate(${i * 37} ${x} ${y})"/>`).join('')}</g>`);
    out.push(`</svg>`);
    return out.join('');
  }

  const MOOD_TEXT = { celebrate: 'feiert gerade 🎉', happy: 'ist zufrieden', neutral: 'wartet auf Abenteuer', sad: 'ist traurig', crying: 'weint – das Reich bröckelt', sleepy: 'schläft – lange nicht trainiert' };
  root.RevierCastle = { OPT, LABEL, DEFAULT, clean, random, svg, MOOD_TEXT };
})(this);
